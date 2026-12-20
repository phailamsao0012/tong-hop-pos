"""Regroup the reviewed lesson copy, retaining provenance for a reversible comparison."""
import argparse
from collections import defaultdict
from copy import deepcopy
import json
from pathlib import Path
import re
import subprocess

ROOT = Path(__file__).resolve().parents[1]
BASE = '3a5e94ff566220e69f9d67328c204769df46ce4d'
SAMPLES = {'L01', 'SP05', 'N1'}
NOTE = re.compile(r'\[(?:kiến thức chung|sheet|dòng\b|lịch gà|phác đồ gà|plan\.md)[^\[\]\n]*\]', re.I)
REGIONS = {
    'tai': r'\btai\b', 'mat': r'\bmắt\b|kết mạc', 'da': r'\bda\b|lông|\bmào\b|\btích\b',
    'ho-hap': r'\bthở\b|\bho\b|khẹc|phổi|mũi|mỏ|hen',
    'tieu-hoa': r'phân|tiêu chảy|\bruột\b|hậu môn|\bdiều\b|nôn',
    'chan': r'\bchân\b|móng|\bkhớp\b|đi lại|què|liệt', 'sinh-san': r'\bvú\b|tử cung|sảy thai|thai chết|mất sữa',
}


def baseline(ma):
    path = f'dao-tao/slide/du-lieu/{ma}.json'
    return json.loads(subprocess.check_output(['git', 'show', f'{BASE}:{path}']))


def clean(value, notes):
    if isinstance(value, str):
        def remove(match):
            if match[0] not in notes:
                notes.append(match[0])
            return ''
        text = NOTE.sub(remove, value)
        return re.sub(r'[ \t]+([,.;:!?])', r'\1', re.sub(r' {2,}', ' ', text)).strip() if text != value else value
    if isinstance(value, list):
        return [clean(item, notes) for item in value]
    if isinstance(value, dict):
        return {key: clean(item, notes) for key, item in value.items()}
    return value


def reviewed(notes):
    return any('kiến thức chung' in note.casefold() for note in notes)


def old_block(slide, index):
    notes = []
    block = clean(deepcopy(slide), notes)
    block['goc'] = index + 1
    if notes:
        block['nguon'] = notes
    if reviewed(notes):
        block['cho_duyet'] = True
    return block


def body_text(block):
    if block.get('the'):
        return [item['mo_ta'] for item in block['the']]
    if block.get('cot'):
        return [' '.join(row) for row in block.get('dong', [])]
    return [item for item in block.get('dong', []) if isinstance(item, str)]


def add_group(kieu, title, blocks, **extra):
    result = dict(kieu=kieu, tieu_de=title, khoi=blocks, **extra)
    notes = list(dict.fromkeys(note for block in blocks for note in block.get('nguon', [])))
    if notes:
        result['nguon'] = notes
    if any(block.get('cho_duyet') for block in blocks):
        result['cho_duyet'] = True
    assets = [asset for block in blocks for asset in block.get('anh', [])]
    if assets:
        result['anh'] = assets
        result['anh_goc'] = [block['goc'] for block in blocks for _ in block.get('anh', [])]
        result['khoi'] = [{key: value for key, value in block.items() if key != 'anh'} for block in blocks]
    if any(block.get('anh_trieu_chung') for block in blocks):
        result['anh_trieu_chung'] = True
    return result


def vung_ngan(blocks):
    # Only whole source clauses assigned unambiguously to one region. Full prose remains under the tabs.
    positions = {}
    for block in blocks:
        for para in body_text(block):
            clauses = re.split(r'(?<=[;.!?])\s+', para)
            for text in clauses:
                regions = [key for key, pattern in REGIONS.items() if re.search(pattern, text, re.I)]
                if len(regions) == 1 and 0 < len(text.split()) < 30:
                    positions.setdefault(regions[0], dict(ma=regions[0], mo_ta=text))
    return list(positions.values()) if len(positions) >= 3 else []


def benh_bucket(block):
    title = block['tieu_de'].casefold()
    if title.startswith(('tên thường', 'tên quốc', 'viết tắt', 'tác nhân', 'tên gọi')):
        return 'identity'
    if title.startswith(('lứa tuổi', 'lây', 'đường lây', 'thời điểm')):
        return 'spread'
    if title.startswith(('dấu hiệu khách', 'khách nói')):
        return 'customer'
    if title.startswith(('triệu chứng', 'dấu hiệu theo thể', 'bảng phân loại')):
        return 'symptom'
    if title.startswith('bệnh tích') or block['kieu'] == 'anh-lien-quan':
        return 'lesion'
    if title.startswith(('dễ nhầm', 'chẩn đoán')):
        return 'compare'
    if title.startswith(('phác đồ',)):
        return 'protocol'
    if title.startswith(('khi nào chuyển bác sĩ', 'đèn đỏ', 'an toàn cho người')):
        return 'urgent'
    if title.startswith(('hướng xử lý', 'kháng sinh theo nhãn', 'hồi phục', 'việc ở chuồng')):
        return 'action'
    if title.startswith(('liên kết bệnh', 'sản phẩm')):
        return 'product'
    if title.startswith('tóm tắt'):
        return 'summary'
    if block['kieu'] == 'kiem-tra':
        return 'quiz'
    return 'context'


def tinh_huong_goc(block):
    paragraph = body_text(block)[0]
    first_quote = re.match(r'^"[^"]+"', paragraph)
    return first_quote[0] if first_quote else paragraph


def disease(blocks, ma):
    groups = defaultdict(list)
    for block in blocks:
        groups[benh_bucket(block)].append(block)
    panel = []
    if groups['customer']:
        first = groups['customer'][0]
        if body_text(first):
            opening = dict(kieu='tinh-huong', tieu_de='Tình huống', tin_khach=tinh_huong_goc(first),
                           trich_tu=first['goc'])
            if first.get('cho_duyet'):
                opening['cho_duyet'] = True
            if first.get('nguon'):
                opening['nguon'] = first['nguon']
            panel.append(opening)
    # Keep consultation separate from clinician-only protocols and linked product labels.
    order = [
        ('identity','ten-goi','Tên gọi và tác nhân'), ('spread','cac-phan','Lứa tuổi và đường lây'),
        ('customer','khach-noi','Khách nói, nghĩa là'), ('symptom','cac-phan','Triệu chứng theo thể'),
        ('lesion','cac-phan','Bệnh tích và tư liệu'), ('compare','so-sanh','Dễ nhầm với'),
        ('context','cac-phan','Trao đổi với khách'), ('action','huong-xu-ly','Hướng xử lý'),
        ('protocol','huong-xu-ly','Phác đồ của bác sĩ công ty'), ('product','huong-xu-ly','Sản phẩm liên quan'),
        ('urgent','den-do','Khi nào chuyển bác sĩ'), ('summary','tom-tat','Tóm tắt'),
        ('quiz','kiem-tra','Câu hỏi tương tác'),
    ]
    for key, kind, title in order:
        group = groups[key]
        if not group:
            continue
        if key == 'symptom':
            pins = vung_ngan(group)
            if pins:
                panel.append(add_group('dau-hieu-theo-vung', title, group, vung=pins, con='ga' if ma[0]=='G' else 'lon'))
                continue
        if key == 'context' and len(group) == 1:
            title = group[0]['tieu_de']
        panel.append(add_group(kind, title, group))
    if ma == 'L13':
        index = next(i for i, s in enumerate(panel) if s['tieu_de'] == 'Triệu chứng theo thể')
        group = panel[index]['khoi']
        panel[index:index+1] = [
            add_group('cac-phan', 'Triệu chứng chi tiết', group[:1]),
            add_group('cac-phan', 'Diễn tiến triệu chứng', group[1:]),
        ]
    if ma == 'L15':
        for title, first, second in (
            ('Triệu chứng theo thể', 'Bảng phân loại nhanh', 'Mẩn đỏ và ban tím'),
            ('Phác đồ của bác sĩ công ty', 'Phác đồ của bác sĩ công ty', 'Điểm chờ duyệt'),
        ):
            index = next(i for i, s in enumerate(panel) if s['tieu_de'] == title)
            group = panel[index]['khoi']
            kind = 'cac-phan' if title == 'Triệu chứng theo thể' else panel[index]['kieu']
            panel[index:index+1] = [add_group(kind, first, group[:1]), add_group(kind, second, group[1:])]
    return panel


def sp_table_bucket(row):
    label = row[0].casefold()
    if label.startswith(('quy cách', 'loại', 'dạng', 'khối lượng')):
        return 'presentation'
    if 'thành phần' in label or 'chỉ tiêu' in label or 'hoạt chất' in label:
        return 'composition'
    if label.startswith(('công dụng', 'chỉ định', 'đối tượng')):
        return 'application'
    if label.startswith(('liều', 'cách pha', 'cách dùng', 'hướng dẫn')):
        return 'dose'
    return 'safety'


def product_blocks(block, groups):
    buckets = defaultdict(list)
    for index, row in enumerate(block['dong']):
        buckets[sp_table_bucket(row)].append((index, row))
    for target, entries in buckets.items():
        groups[target].append(dict(block, hang=[i for i,_ in entries], dong=[row for _,row in entries]))


def product_bucket(block):
    title = block['tieu_de'].casefold()
    if block['kieu'] in ('xem-san-pham','anh-san-pham-thieu'):
        return 'presentation'
    if block['kieu'] in ('tinh-lieu-nhan','tinh-lieu') or title.startswith(('đổi liều','bảng pha','liều')):
        return 'dose'
    if title.startswith(('hoạt chất','thành phần','khác gentadox','so với bogaru')):
        return 'composition'
    if title.startswith(('dùng trong','liên kết','dùng cho','sản phẩm','vì sao đi cặp')):
        return 'related'
    if title.startswith(('chờ sếp','không được','lưu ý','phải nhớ','an toàn','thời gian','tình trạng')):
        return 'safety'
    if title.startswith(('khi nào','thời điểm','điểm bán','vì sao liên quan','công dụng')):
        return 'application'
    if block['kieu']=='kiem-tra':
        return 'quiz'
    return 'faq'


def product(blocks):
    groups = defaultdict(list)
    for block in blocks:
        if block['tieu_de'].casefold().startswith('thẻ nhãn') and block.get('cot'):
            product_blocks(block, groups)
        elif block['tieu_de'] == 'Thông tin tạm có trong sheet' and block['dong']:
            # The provisional record contains explicit identity, use and dose sentences on one line.
            fragments = re.split(r' (?=Công dụng:|Liều:)', block['dong'][0])
            for i, (key, text) in enumerate(zip(('composition','application','dose'), fragments)):
                groups[key].append(dict(block, doan=i, dong=[text], cho_duyet=True))
            if len(block['dong']) > 1:
                groups['faq'].append(dict(block, doan='con-lai', dong=block['dong'][1:], cho_duyet=True))
        else:
            groups[product_bucket(block)].append(block)
    order = [
        ('presentation','xem-san-pham','Ảnh và quy cách'), ('composition','cac-phan','Thành phần'),
        ('application','huong-xu-ly','Dùng cho'), ('dose','bang-lieu','Thông tin tạm về liều' if any('doan' in x for x in groups['dose']) else 'Liều theo nhãn'),
        ('safety','cac-phan','An toàn và lưu ý'), ('related','huong-xu-ly','Liên kết bài học'),
        ('faq','cac-phan','Thông tin tư vấn'), ('quiz','kiem-tra','Câu hỏi tương tác'),
    ]
    return [add_group(kieu,title,groups[key]) for key,kieu,title in order if groups[key]]


def foundation(blocks):
    panel=[]
    group=[]
    for block in blocks:
        if group and group[-1]['tieu_de'] != block['tieu_de']:
            panel.append(group)
            group=[]
        group.append(block)
    if group: panel.append(group)
    output=[]
    for group in panel:
        first=group[0]
        kind='cac-phan'
        if first['kieu']=='kiem-tra': kind='kiem-tra'
        if first['tieu_de'].casefold().startswith(('đèn đỏ','khi nào chuyển')): kind='den-do'
        if first.get('lien_ket'): kind='huong-xu-ly'
        output.append(add_group(kind,first['tieu_de'],group))
    return output


def lay_out(old):
    ma=old['ma']
    blocks=[old_block(slide,i) for i,slide in enumerate(old['slide'])]
    if ma=='L01':
        moved={8:7,12:11}
        slides=[]
        for block in blocks:
            if block['goc'] in moved: continue
            extras=[item for item in blocks if moved.get(item['goc'])==block['goc']]
            slides.append(add_group(block['kieu'],block['tieu_de'],[block,*extras]) if extras else block)
    elif ma in SAMPLES:
        slides=blocks
    elif ma[0] in 'LG':
        slides=disease(blocks,ma)
    elif ma.startswith('SP'):
        slides=product(blocks)
    else:
        slides=foundation(blocks)

    destinations={}
    for i,slide in enumerate(slides,1):
        for block in slide.get('khoi',[slide]):
            if 'goc' in block:
                destinations.setdefault(block['goc'],i)

    result=deepcopy(old)
    result['trinh_bay']=3
    result['slide']=slides
    notes=[]
    result['cau_hoi']=[]
    for original in old['cau_hoi']:
        source=[]
        item=clean(original,source)
        item['slide_lien_quan']=destinations[original['slide_lien_quan']]
        if reviewed(source):
            item['cho_duyet']=True
        notes.extend(source)
        result['cau_hoi'].append(item)
    if notes:
        quiz=next(slide for slide in slides if slide['kieu']=='kiem-tra')
        quiz['nguon']=list(dict.fromkeys([*quiz.get('nguon',[]),*notes]))
    return result


def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('codes',nargs='+')
    parser.add_argument('--ghi',action='store_true')
    args=parser.parse_args()
    for ma in args.codes:
        old=baseline(ma)
        result=lay_out(old)
        if args.ghi:
            (ROOT/'du-lieu'/f'{ma}.json').write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n')
        print(ma,len(old['slide']),'→',len(result['slide']))


if __name__=='__main__':
    main()
