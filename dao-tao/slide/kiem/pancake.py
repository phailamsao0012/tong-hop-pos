"""Dựng 16 bài Ngày 4 (Pancake) từ pancake_noi_dung.py.

python3 slide/kiem/pancake.py          ghi JSON bài, danh mục, ảnh đại diện, lộ trình
python3 slide/kiem/pancake.py --kiem   chỉ kiểm: tệp đã ghi khớp nội dung, câu hỏi hợp lệ

Ảnh chụp màn hình nằm ở slide/hinh/pancake/, vị trí từng ô ở pancake_man.py.
"""
import json
import re
import sys
from pathlib import Path

from pancake_man import MAN
from pancake_noi_dung import BAI

SLIDE = Path(__file__).resolve().parents[1]
DU_LIEU = SLIDE / 'du-lieu'
LO_TRINH = SLIDE.parent / 'src' / 'lo-trinh.json'
ANH = SLIDE / 'hinh' / 'pancake'


def cau_hoi(ma, i, q):
    q = dict(q)
    if 'dung' in q:
        # Đặt đáp án đúng xoay vòng để không dồn vào một vị trí khi xem bằng file.
        dung, sai = q.pop('dung'), q.pop('sai')
        cho = (i * 3 + sum(map(ord, ma))) % 4
        q['lua_chon'] = sai[:cho] + [dung] + sai[cho:]
        q['dap_an'] = [cho]
    q.setdefault('cho_duyet', False)
    return q


def dung_bai(b, loai='pancake', nguon='slide/kiem/pancake_noi_dung.py'):
    slides = []
    goc = 0
    for s in b['slide']:
        s = json.loads(json.dumps(s))
        for k in s['khoi']:
            goc += 1
            k.update(cho_duyet=s['cho_duyet'], chuyen_bac_si=False, anh_trieu_chung=False, goc=goc)
        slides.append(s)
    slides.append(dict(kieu='kiem-tra', tieu_de='Câu hỏi tương tác',
                       khoi=[dict(kieu='kiem-tra', tieu_de='Câu hỏi tương tác', goc=goc + 1)]))
    return dict(ma=b['ma'], ten=b['ten'], loai=loai, nhom_mau=loai, phut=b['phut'],
                nguon_bai=nguon, slide=slides,
                cau_hoi=[cau_hoi(b['ma'], i, q) for i, q in enumerate(b['cau'])],
                **(dict(anh_bia=b['anh']) if 'anh' in b else {}))


def ghi_json(data):
    return json.dumps(data, ensure_ascii=False, indent=2) + '\n'


def lo_trinh():
    cu = [r for r in json.loads(LO_TRINH.read_text()) if not re.match(r'P[KSC]\d', r['ma'])]
    return cu + [dict(ma=b['ma'], ngay=4, bo_phan=b['bo_phan'], bat_buoc=True) for b in BAI]


def viet_lo_trinh(rows):
    return '[\n' + ',\n'.join('  ' + json.dumps(r, ensure_ascii=False) for r in rows) + '\n]\n'


def duyet_md():
    dong = ['# Bài Pancake Ngày 4: những chỗ cần sếp duyệt', '',
            'Tên nút và vị trí bấm lấy từ ảnh chụp Pancake của công ty ngày 22/12/2026. Phần dưới đây là **cách làm của công ty**, em soạn đề xuất, chưa ai duyệt.',
            'Sếp thấy chỗ nào khác thực tế thì ghi: mã bài, tên mục, sửa thành gì. Ví dụ: "PK07, Ai làm bước nào: CSKH được tự hủy đơn".', '',
            '## Hỏi sếp trước', '',
            '1. Sale và CSKH có được tự hủy đơn đã xác nhận không? Bài PK07 đang ghi là báo Vận đơn hủy.',
            '2. Khách muốn trả hàng thì ai duyệt? Bài PC04 đang ghi là quản lý.',
            '3. Đơn đang hoàn thì ai gọi khách? Bài PK08 đang ghi là người bán gọi, Vận đơn giao lại.',
            '4. Thẻ lý do trên Pancake của công ty có đúng bốn tên này không: Không nghe máy, Hẹn gọi lại, Giá đắt, Chưa tiếp cận?',
            '5. Sale và CSKH có phải chọn đơn vị vận chuyển khi lên đơn không? Bài PK06 đang ghi là chưa rõ thì để trống.', '',
            '## Nội dung cần đọc', '']
    for b in BAI:
        ds = [x for x in b['slide'] if x['cho_duyet']]
        if not ds: continue
        dong += [f"### {b['ma']}. {b['ten']}", '']
        for x in ds:
            dong += [f"**{x['tieu_de']}**", '']
            for k in x['khoi']:
                if k.get('cot'):
                    dong += ['| ' + ' | '.join(r) + ' |' for r in (k['cot'], ['---'] * len(k['cot']), *k['dong'])] + ['']
                else: dong += ['- ' + r for r in k.get('dong', [])] + ['']
    return '\n'.join(dong)


def tep():
    out = {DU_LIEU / f"{b['ma']}.json": ghi_json(dung_bai(b)) for b in BAI}
    dm_cu = DU_LIEU / 'danh-muc.json'
    dm = [r for r in json.loads(dm_cu.read_text()) if not re.match(r'P[KSC]\d', r['ma'])]
    out[dm_cu] = ghi_json(dm + [dict(ma=b['ma'], ten=b['ten'], phut=b['phut']) for b in BAI])
    dd_cu = DU_LIEU / 'anh-dai-dien.json'
    dd = {k: v for k, v in json.loads(dd_cu.read_text()).items() if not re.match(r'P[KSC]\d', k)}
    dd.update({b['ma']: dict(tep=f"./hinh/pancake/{b['anh']}.webp", loai='hinh', nhom='pancake') for b in BAI})
    out[dd_cu] = ghi_json(dd)
    out[LO_TRINH] = viet_lo_trinh(lo_trinh())
    out[SLIDE / 'DUYET-PANCAKE.md'] = duyet_md()
    return out


def kiem_o(anh, kho, o):
    """Ảnh phải có, ô khoanh phải nằm gọn trong ảnh và đúng số đã đo ở pancake_man.py."""
    loi = []
    if not (ANH / f'{anh}.webp').exists(): loi.append(f'thiếu ảnh {anh}.webp')
    x, y, w, h = o
    if x < 0 or y < 0 or w < 8 or h < 8 or x + w > kho[0] or y + h > kho[1]: loi.append(f'ô {o} lọt ra ngoài ảnh {anh}')
    if tuple(o) not in [tuple(v) for v in MAN[anh]['o'].values()]: loi.append(f'ô {o} không có trong pancake_man.py')
    return loi


def kiem_cau(ds):
    """Luật chung cho câu hỏi của mọi bài dựng bằng tệp nội dung."""
    loi = []
    vung = (SLIDE / 'khung' / 'benh.js').read_text()
    for b in ds:
        bai = dung_bai(b)
        n = len(bai['slide']) - 1
        diem = [q for q in bai['cau_hoi'] if not q['cho_duyet']]
        if len(diem) < 6: loi.append(f"{b['ma']}: chỉ có {len(diem)} câu chấm điểm")
        chon = [q for q in bai['cau_hoi'] if q['kieu'] == 'tinh-huong']
        dai_nhat = [len(q['lua_chon'][q['dap_an'][0]]) > sorted(map(len, q['lua_chon']))[-2] for q in chon]
        if sum(dai_nhat) > len(chon) / 2: loi.append(f"{b['ma']}: {sum(dai_nhat)}/{len(chon)} câu có đáp án đúng dài nhất")
        for i, q in enumerate(bai['cau_hoi'], 1):
            vi_tri = f"{b['ma']} câu {i}"
            if not 1 <= q['slide_lien_quan'] <= n: loi.append(vi_tri + ': slide liên quan sai')
            if q['kieu'] == 'tinh-huong':
                lc = q['lua_chon']
                if len(lc) != 4 or len(set(lc)) != 4: loi.append(vi_tri + ': cần 4 lựa chọn khác nhau')
                dai = [len(x) for x in lc]
                if any(x.endswith('.') for x in lc): loi.append(vi_tri + ': lựa chọn có dấu chấm cuối')
                d = dai[q['dap_an'][0]]
                if d > 24 and d > 1.6 * sorted(dai)[-2]: loi.append(vi_tri + ': đáp án đúng dài hơn hẳn')
            if q['kieu'] == 'bam-hinh' and 'man' in q:
                m = q['man']
                loi += [f'{vi_tri}: {x}' for v in m['vung'] for x in kiem_o(m['anh'], m['kho'], v['o'])]
                if q['dap_an'][0] not in [v['ma'] for v in m['vung']]: loi.append(vi_tri + ': đáp án không nằm trên ảnh')
            elif q['kieu'] == 'bam-hinh':
                khoi = re.search(rf"'{q['con']}': \[(.*?)\n  \],", vung, re.S)
                if not khoi or any(f"['{v}'," not in khoi[1] for v in q['dap_an']): loi.append(vi_tri + ': vùng bấm không có')
        for s in bai['slide']:
            for k in s['khoi']:
                for r in k.get('dong', []):
                    if isinstance(r, list) and (len(r) != len(k['cot']) or not all(r)): loi.append(f"{b['ma']} {k['tieu_de']}: dòng thiếu ô")
                if k['kieu'] == 'chup-man':
                    if not k['buoc']: loi.append(f"{b['ma']} {k['tieu_de']}: chưa có bước nào")
                    for t in k['buoc']:
                        loi += [f"{b['ma']} {t['nut']}: {x}" for x in kiem_o(t['anh'], t['kho'], t['o'])]
                        if not t['nut'] or not t['lam']: loi.append(f"{b['ma']} {k['tieu_de']}: bước thiếu chữ")
    return loi


def kiem():
    loi = kiem_cau(BAI)
    for path, text in tep().items():
        if not path.exists() or path.read_text() != text: loi.append(f'{path.name}: chưa ghi hoặc đã lệch')
    return loi


if __name__ == '__main__':
    if '--kiem' not in sys.argv:
        for path, text in tep().items(): path.write_text(text)
    loi = kiem()
    print('\n'.join(loi) if loi else f"PASS {len(BAI)} bài, {sum(len(b['cau']) for b in BAI)} câu hỏi")
    sys.exit(bool(loi))
