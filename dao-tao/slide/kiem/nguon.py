"""Read the approved Markdown and build slides without rewriting its text."""
import json
import re
import subprocess
import unicodedata
from collections import defaultdict
from pathlib import Path
from urllib.parse import unquote

ROOT = Path(__file__).resolve().parents[1]
REV = '4bf72c1f37a5ef04dff3dd58f3536ebce88f7c8b'
BASE = 'docs/plans/2026-12-19-ruot-dao-tao/'
FILES = [
    'nen-N1-N4-va-K01-K04.md', 'benh-lon-L02-L09.md', 'benh-lon-L10-L16.md',
    'benh-ga-G01-G12.md', 'san-pham.md',
]
HEAD = re.compile(r'^## (N\d|[LGK]\d{2}|SP\d{2})\. (.+)$', re.M)
REVIEW = re.compile(r'chờ (?:sếp|duyệt|xác nhận|bổ sung|chốt)|kiến thức chung|không khớp|chưa thống nhất|ghi khác|lỗi sheet|chưa duyệt', re.I)
VET = re.compile(r'phác đồ|thủ thuật|thuốc tiêm|\btiêm\b.*(?:mg|ml|cc|%|kháng sinh)|cắt (?:tai|tĩnh mạch)', re.I)
FORBIDDEN = re.compile(r'giá bán|combo|quà tặng', re.I)
REGIONS = {
    'tai': r'\btai\b', 'mat': r'\bmắt\b|kết mạc',
    'da': r'\bda\b|lông|\bmào\b|\btích\b',
    'ho-hap': r'\bthở\b|\bho\b|khẹc|phổi|mũi|mỏ|hen',
    'tieu-hoa': r'phân|tiêu chảy|\bruột\b|hậu môn|\bdiều\b|nôn',
    'chan': r'\bchân\b|móng|\bkhớp\b|đi lại|què|liệt',
    'sinh-san': r'\bvú\b|tử cung|sảy thai|thai chết|mất sữa',
}
MEDIA = {
    'SP01':'sp01-gentadox','SP03':'sp03-flodoxy','SP07':'sp07-bogaru','SP08':'sp08-detox-power',
    'SP10':'sp10-nutrimax','SP12':'sp12-bo-dam-dac','SP14':'sp14-gluco-k-c',
    'SP15':'sp15-canxi-khoang','SP17':'sp17-allzyme','SP18':'sp18-bencid-100','SP20':'sp20-good-kill',
}


def source(name):
    return subprocess.check_output(['git', 'show', f'{REV}:{BASE}{name}'], encoding='utf-8')


def read_sources():
    result = {}
    for file in FILES:
        text = source('bai/' + file)
        for match in HEAD.finditer(text):
            end = re.search(r'^#{1,2} ', text[match.end():], re.M)
            body = text[match.end():match.end() + end.start()] if end else text[match.end():]
            result[match[1]] = (file, clear(match[2]), body.strip())
    return result


def clear(text):
    text = re.sub(r'\*\*|(?<!\w)\*(?=\S)|(?<=\S)\*(?!\w)|`', '', text)
    return text.strip()


def normalize(text):
    return ' '.join(re.findall(r'[\w°]+', unicodedata.normalize('NFC', clear(text)).casefold()))


def lesson_sections(body):
    sections = []
    section = ['', []]
    for line in body.splitlines():
        if not line.strip() or re.fullmatch(r'\s*---+\s*', line):
            continue
        head = re.match(r'^\*\*(.+?)\*\*(.*)$', line)
        sub = re.match(r'^###\s+(.+)$', line)
        if head or sub:
            if section[1] or section[0]:
                sections.append(section)
            if sub:
                section = [clear(sub[1]), []]
            else:
                name, remainder = (clear(head[1]), clear(head[2]))
                if name.endswith(':'):
                    section = [name[:-1], [remainder] if remainder else []]
                elif remainder.startswith(':'):
                    section = [name, [remainder[1:].strip()]]
                elif re.match(r'^\[[^\]]+\]:', remainder):
                    mark, paragraph = remainder.split(':', 1)
                    section = [name + ' ' + mark, [paragraph.strip()]]
                else:
                    section = [' '.join(filter(None, (name, remainder))), []]
        else:
            section[1].append(line)
    if section[1] or section[0]:
        sections.append(section)
    return sections


def chunks(lines, size):
    for i in range(0, len(lines), size):
        yield lines[i:i+size]


def table_row(line):
    return [clear(x) for x in line.strip().strip('|').split('|')]


def body_slides(sections, ma, ten):
    slides = []
    for title, raw in sections:
        title = title or ten
        kept = [line for line in raw if not FORBIDDEN.search(line)]
        table = [line for line in kept if line.startswith('|')]
        lines = [clear(re.sub(r'^(?:-\s+|\d+\.\s+)', '', line))
                 for line in kept if not line.startswith('|')]
        all_text = ' '.join([title] + kept)
        advice = bool(VET.search(all_text))
        sign = bool(re.search(r'triệu chứng|dấu hiệu|bệnh tích|dễ nhầm|đèn đỏ|khi nào chuyển', title, re.I))
        if sign and ma.startswith(('G','L')) and lines and re.search(r'triệu chứng|dấu hiệu', title, re.I):
            for batch in chunks(lines, 4):
                rows = [dict(ma=code, the=title, mo_ta=text)
                        for text in batch for code, pattern in REGIONS.items() if re.search(pattern,text,re.I)]
                slides.append(dict(kieu='dau-hieu-theo-vung',tieu_de=title,con='ga' if ma[0]=='G' else 'lon',
                                   vung=rows,the=[dict(ten=title,mo_ta=' '.join(batch))],
                                   cho_duyet=bool(REVIEW.search(all_text) or advice), chuyen_bac_si=advice))
        else:
            for batch in chunks(lines,3):
                slides.append(dict(kieu='noi-dung',tieu_de=title,dong=batch,
                                   cho_duyet=bool(REVIEW.search(' '.join([title,*batch])) or advice),
                                   chuyen_bac_si=advice, anh_trieu_chung=sign))
        if len(table) >= 3:
            for batch in chunks([table_row(row) for row in table[2:]],4):
                slides.append(dict(kieu='bang-noi-dung',tieu_de=title,cot=table_row(table[0]),dong=batch,
                                   cho_duyet=bool(REVIEW.search(' '.join([title,*sum(batch,[])])) or advice),
                                   chuyen_bac_si=advice, anh_trieu_chung=sign))
        if not raw and title != ten:
            slides.append(dict(kieu='noi-dung', tieu_de=title, dong=[], cho_duyet=bool(REVIEW.search(title))))
    return slides


def questions(block, slides):
    result=[]
    slide_text = [(slide.get('cho_duyet'), normalize(' '.join(str(slide.get(key, ''))
                   for key in ('tieu_de', 'dong', 'the', 'vung')))) for slide in slides]
    for raw in re.split(r'(?m)^(?=\d+\. )', '\n'.join(block)):
        match = re.match(r'^\d+\.\s+\*([^*]+)\*\s+([\s\S]+)', raw.strip())
        if not match:
            continue
        kind, content = match.groups()
        if FORBIDDEN.search(content):
            continue
        parts = list(re.finditer(r'\*\*([^*]+)\*\*',content))
        pending = bool(REVIEW.search(content) or VET.search(content))
        text = clear(content)
        q = dict(kieu='tinh-huong', de=text, slide_lien_quan=1, cho_duyet=pending)
        options = list(re.finditer(r'(?<!\w)([A-D])\.\s+',text))
        if len(options)>1:
            choices = [text[m.end():options[i+1].start() if i+1<len(options) else len(text)].strip()
                       for i,m in enumerate(options)]
            marked = {p[1][0] for p in parts if re.match(r'^[A-D]\. ',p[1])}
            explicit = re.search(r'Đáp án\s+([A-D](?:\s*,\s*[A-D])*)',text,re.I)
            if explicit:
                marked.update(re.findall(r'[A-D]',explicit[1]))
                if explicit.start() >= options[-1].end():
                    choices[-1] = text[options[-1].end():explicit.start()].strip()
            explain = re.search(r'Giải thích:\s*(.+)',text,re.I)
            if explain and explain.start() >= options[-1].end():
                choices[-1]=text[options[-1].end():explain.start()].strip()
                q['giai_thich']=explain[1].strip()
            q.update(de=text[:options[0].start()].strip(),lua_chon=choices,
                     dap_an=[i for i,m in enumerate(options) if m[1] in marked])
            if len(q['dap_an'])>1: q['nhieu']=True
            if not q['dap_an']: q['on_tap']=True
        elif parts and re.match(r'^(đúng|sai)\b', parts[-1][1],re.I) and re.search(r'đúng|sai',kind,re.I):
            answer=parts[-1]
            q.update(kieu='dung-sai',de=clear(content[:answer.start()]),dap_an=[int(answer[1].casefold().startswith('sai'))],
                     giai_thich=clear(content[answer.start():]))
        elif '↔' in text and re.search(r'ghép|xếp',kind,re.I):
            entries=text.split(';')
            lead=entries[0].split('↔')[0]
            if '?' in lead or ':' in lead:
                limit=max(lead.rfind('?'),lead.rfind(':')) + 1
                q['de']=lead[:limit].strip()
                entries[0]=entries[0][limit:].strip()
            else:
                q['de']=kind.rstrip('.')
            if all(entry.count('↔')==1 for entry in entries):
                q.update(kieu='ghep-cap',cap=[[x.strip() for x in entry.split('↔')] for entry in entries],giai_thich=';'.join(entries))
            else:
                q.update(de=text,on_tap=True)
        elif parts and parts[-1].start()>0:
            answer=parts[-1]
            q.update(kieu='tinh-lieu' if 'tính liều' in kind.casefold() else 'tinh-huong',
                     de=clear(content[:answer.start()]),dap_an_chu=clear(answer[1]),
                     giai_thich=clear(content[answer.start():]))
        else:
            q['on_tap']=True
        # Route the review button to the closest relevant source slide; never generate an answer.
        tokens=set(normalize(q['de']).split())
        if slides:
            q['slide_lien_quan']=max(range(len(slides)), key=lambda i: len(tokens & set(normalize(
                slides[i]['tieu_de']+' '+' '.join(str(slides[i].get(k,'')) for k in ('dong','the','vung'))).split())))+1
            if slides[q['slide_lien_quan']-1].get('chuyen_bac_si') and VET.search(text):
                q['cho_duyet']=True
        # A literal answer supported only by a review-marked passage is practice only.
        claims = [q.get('dap_an_chu','')]
        if q['kieu'] == 'dung-sai' and q.get('dap_an') == [0]:
            claims.append(q['de'])
        for claim in (normalize(item) for item in claims):
            if len(claim.split()) < 4:
                continue
            matches = [pending for pending, text in slide_text if claim in text]
            if matches and all(matches):
                q['cho_duyet'] = True
        result.append(q)
    return result


def media_for(ma):
    name=MEDIA.get(ma)
    if not name: return None
    return {
        'mo_hinh':'../3d/mo-hinh/'+name+'.glb',
        'anh':[dict(ten=label,tep=f'../3d/anh-studio/{name}-{view}.png',orbit=orbit)
               for label, view, orbit in [('Mặt trước','truoc','0deg 86deg auto'),
                                           ('Mặt sau','sau','180deg 86deg auto'),
                                           ('Góc nghiêng','nghieng','-35deg 70deg auto')]],
    }


def allowlist():
    return {(row[1], re.sub(r'\s+', ' ', row[2]).strip()) for row in re.findall(
        r'^\| ([LG]\d{2})[^|]*\| \[[^]]*\]\((https://commons\.wikimedia\.org/wiki/File:[^ )]+)\) \| ([^|]+) \|',
        source('plan.md').split('## 11.',1)[1],re.M)}


def read_plan_links():
    products=['OXYTETRA 50','BỔ ĐẬM ĐẶC','BOGARU','DETOX POWER','BENCID 100','GENTADOX MAX','GENTADOX','FLODOXY','MONOCOX','ALLZYME','GLUCO K C','DOXY TYLO','GLUCAN IMMUNO','AN THAI BỔ NÁI','CANXI KHOÁNG','GANMAX PRO','NUTRIMAX','Bio-Nano Growth','SUPER BIO-100','GOOD KILL']
    ids=[5,12,7,8,18,2,1,3,6,17,14,4,13,16,15,9,10,11,19,20]
    aliases=dict(zip(products,('SP%02d'%i for i in ids)))
    rows=[]
    plan=source('plan.md').split('## 4.',1)[1].split('## 5.',1)[0]
    for line in plan.splitlines():
        if not re.match(r'\| [LGK]\d\d',line): continue
        label, text=table_row(line)[:2]
        codes=re.findall(r'[LGK]\d\d',label)
        if ' đến ' in label:
            codes=[codes[0][0]+f'{i:02d}' for i in range(int(codes[0][1:]),int(codes[-1][1:])+1)]
        used=[]
        for part in text.split(';'):
            if label.startswith('K'):
                found=[name for name in aliases if name in part]
                used.extend(dict(ma=aliases[name],vai=None,nhan=name) for name in found)
            else:
                role=re.search(r'\(([THM])(?:[,)]|\s)',part)
                if not role: continue
                names=re.split(r':|\.\s+', part[:role.start()])[-1].strip()
                used.extend(dict(ma=aliases[n],vai=role[1],nhan=n) for n in re.split(r', | hoặc ',names) if n in aliases)
        rows.extend(dict(benh=code,**link) for code in codes for link in used)
    return rows

# Only weight-based ratios that are explicit in the label and not reported as conflicting.
LABEL_DOSES = {
    'SP02': [('Bê, dê, cừu',20,20,1,'g'), ('Lợn, gia cầm',8,10,1,'g')],
    'SP03': [('Gà, vịt, cút',8,10,1,'g'), ('Heo, bê, nghé, cừu, dê',10,15,1,'g')],
    'SP04': [('Bê và cừu',100,100,2.5,'g')],
    'SP06': [('Gia cầm, thỏ',10,10,2.5,'g'), ('Lợn, trâu, bò, dê, cừu',10,10,5,'g')],
    'SP07': [('Gà, vịt, ngan, cút, bồ câu',10,10,1,'ml'), ('Trâu, bò, lợn, dê',20,20,1,'ml')],
    'SP11': [('',15,20,1,'ml')],
    'SP14': [('',3,5,1,'g')],
}

def label_doses(ma, text):
    if ma not in LABEL_DOSES: return None
    line=next(row for row in text.splitlines() if row.startswith('| Liều |'))
    return dict(nhan=table_row(line)[1], nhom=[dict(ten=ten,kg_min=min_kg,kg_max=max_kg,luong=quantity,don_vi=unit)
            for ten,min_kg,max_kg,quantity,unit in LABEL_DOSES[ma]])
