"""Dựng 17 bài Ngày 4 (Pancake) từ pancake_noi_dung.py.

python3 slide/kiem/pancake.py          ghi JSON bài, danh mục, ảnh đại diện, lộ trình, 4 sơ đồ màn hình
python3 slide/kiem/pancake.py --kiem   chỉ kiểm: tệp đã ghi khớp nội dung, câu hỏi hợp lệ
"""
import json
import re
import sys
from pathlib import Path

from pancake_noi_dung import BAI

SLIDE = Path(__file__).resolve().parents[1]
DU_LIEU = SLIDE / 'du-lieu'
LO_TRINH = SLIDE.parent / 'src' / 'lo-trinh.json'
CHU_XANH, CHU_MO, VIEN = '#163528', '#5b7265', '#cfdccf'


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
                cau_hoi=[cau_hoi(b['ma'], i, q) for i, q in enumerate(b['cau'])])


# ---- Sơ đồ màn hình -------------------------------------------------------
def o(x, y, w, h, nen='#fff', vien=VIEN, bo=5):
    return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{bo}" fill="{nen}" stroke="{vien}"/>'


def chu(x, y, text, co=11, mau=CHU_XANH, dam=400, giua=False):
    neo = ' text-anchor="middle"' if giua else ''
    return f'<text x="{x}" y="{y}" font-size="{co}" font-weight="{dam}" fill="{mau}"{neo}>{text}</text>'


def nut(x, y, w, text, nen='#eef4ea', mau=CHU_XANH, h=20):
    return o(x, y, w, h, nen, nen if nen != '#eef4ea' else VIEN) + chu(x + w / 2, y + h / 2 + 4, text, 10.5, mau, 650, True)


def svg(ten, than):
    return ('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 360" role="img" aria-labelledby="t" '
            'font-family="system-ui, sans-serif">\n'
            f'  <title id="t">{ten}</title>\n  <rect width="640" height="360" rx="14" fill="#f3f7f0"/>\n  '
            + '\n  '.join(than) + '\n</svg>\n')


def so_do():
    ht = [o(14, 14, 612, 332), '<path d="M206 14v332M452 14v332" stroke="#cfdccf"/>',
          nut(24, 24, 78, 'Bộ lọc'), nut(108, 24, 88, 'Tìm kiếm')]
    khach = [('Khách A', 'Heo nhà em bị ho…', True), ('Khách B', 'Gà 2.000 con tiêu chảy', True),
             ('Khách C', 'Ok em, chiều gọi nhé', False), ('Khách D', 'Bình luận: xin giá', True), ('Khách E', 'Đã nhận hàng rồi', False)]
    for i, (t, n, moi) in enumerate(khach):
        y = 54 + i * 56
        if i == 0: ht.append(o(16, y, 188, 54, '#e8f2e2', '#e8f2e2', 0))
        ht += [f'<circle cx="38" cy="{y+27}" r="12" fill="{"#7dbe34" if moi else "#d3ddd1"}"/>',
               chu(58, y + 23, t, 12, CHU_XANH, 750 if moi else 450), chu(58, y + 39, n, 10, CHU_MO, 650 if moi else 400)]
    ht += [chu(218, 38, 'Khách A', 13, CHU_XANH, 750), nut(352, 24, 90, 'Chưa đọc'),
           '<path d="M206 54h246" stroke="#cfdccf"/>',
           o(218, 70, 150, 34, '#eef1ee', '#eef1ee', 10), chu(228, 91, 'Heo nhà em bị ho, 60 con', 10.5),
           o(284, 116, 158, 34, '#dcefd0', '#dcefd0', 10), chu(294, 137, 'Bị mấy ngày rồi anh ơi?', 10.5),
           o(218, 162, 118, 34, '#eef1ee', '#eef1ee', 10), chu(228, 183, 'Ba hôm nay em ạ', 10.5),
           nut(216, 268, 82, 'Mẫu nhanh'), nut(304, 268, 58, 'Ảnh'),
           o(216, 296, 166, 38, '#fff'), chu(226, 319, 'Nhập tin nhắn…', 10.5, CHU_MO), nut(390, 304, 52, 'Gửi', '#186932', '#fff', 24),
           chu(464, 38, 'Thông tin khách', 12.5, CHU_XANH, 750), chu(464, 60, 'Khách A', 11), chu(464, 76, 'Số điện thoại: ••• ••• •••', 10, CHU_MO),
           chu(464, 104, 'Ghi chú', 11.5, CHU_XANH, 700), o(464, 112, 152, 66, '#fffbe9', '#eadfae'),
           chu(472, 130, 'Heo thịt 60 con, ho', 10), chu(472, 146, '3 ngày, còn ăn được', 10), chu(472, 166, 'Nhập ghi chú, nhấn Enter', 9.5, CHU_MO),
           chu(464, 206, 'Đơn hàng', 11.5, CHU_XANH, 700), o(464, 214, 152, 62), chu(472, 232, 'Đơn cũ · Đã nhận', 10), chu(472, 248, '1 sản phẩm', 10, CHU_MO),
           nut(464, 288, 152, 'Tạo đơn', '#186932', '#fff', 26)]

    td = [o(14, 14, 612, 332), chu(28, 38, 'Tạo đơn', 14, CHU_XANH, 750), nut(96, 24, 58, 'Online', '#186932', '#fff'), nut(160, 24, 70, 'Tại quầy'),
          '<path d="M14 54h612M376 54v292" stroke="#cfdccf"/>',
          chu(28, 76, 'Sản phẩm', 11.5, CHU_XANH, 700), o(28, 84, 250, 24), chu(38, 100, 'Tìm sản phẩm, combo…', 10.5, CHU_MO), nut(286, 86, 78, '☑ Còn hàng'),
          o(28, 116, 336, 30, '#f8faf6'), chu(38, 135, 'Sản phẩm 1', 10.5), chu(300, 135, 'SL: 2', 10.5),
          o(28, 150, 336, 30, '#f8faf6'), chu(38, 169, 'Quà theo chương trình', 10.5), chu(300, 169, 'SL: 1', 10.5),
          chu(28, 206, 'Thanh toán', 11.5, CHU_XANH, 700), o(28, 214, 336, 82),
          chu(38, 232, 'Phí vận chuyển', 10.5), chu(38, 250, 'Giảm giá', 10.5), chu(38, 268, 'Đã chuyển khoản', 10.5), chu(38, 287, 'Tổng tiền', 11.5, CHU_XANH, 750),
          chu(330, 232, '•••', 10.5, CHU_MO), chu(330, 250, '•••', 10.5, CHU_MO), chu(330, 268, '•••', 10.5, CHU_MO), chu(330, 287, '•••', 11.5, CHU_XANH, 750),
          nut(236, 308, 128, 'Lưu  ▾', '#186932', '#fff', 28)]
    for y, t, d in [(76, 'Nhân viên phụ trách', 'Tên của bạn'), (124, 'Nguồn đơn', 'Trang khách nhắn'), (172, 'Khách hàng', 'Tên, số điện thoại'),
                    (220, 'Địa chỉ', 'Tỉnh, xã, thôn'), (288, 'Vận chuyển', 'Đơn vị giao hàng')]:
        td += [chu(390, y, t, 11.5, CHU_XANH, 700), o(390, y + 6, 222, 38 if t == 'Địa chỉ' else 24), chu(400, y + 22, d, 10.5, CHU_MO)]

    hs = [o(14, 14, 612, 332), chu(28, 40, 'Khách A', 15, CHU_XANH, 750), nut(100, 26, 66, 'Tiềm năng', '#dcefd0'), nut(520, 24, 94, 'Tạo đơn', '#186932', '#fff', 24),
          '<path d="M14 58h612M250 58v288" stroke="#cfdccf"/>',
          chu(28, 82, 'Thông tin cơ bản', 11.5, CHU_XANH, 700), o(28, 90, 208, 58), chu(38, 109, 'Số điện thoại 1: •••', 10.5), chu(38, 127, 'Số điện thoại 2: •••', 10.5),
          chu(28, 176, 'Địa chỉ', 11.5, CHU_XANH, 700), o(28, 184, 208, 50), chu(38, 203, 'Trại: xã…, tỉnh…', 10.5), chu(38, 221, 'Nhà: xã…, tỉnh…', 10.5),
          chu(28, 262, 'Phân công cho', 11.5, CHU_XANH, 700), o(28, 270, 208, 28), chu(38, 288, 'Nhân viên đang chăm sóc', 10.5),
          chu(264, 82, 'Lịch sử mua hàng, cuộc gọi', 11.5, CHU_XANH, 700)]
    for i, (a, b) in enumerate([('Đơn 2', 'Đã gửi hàng'), ('Đơn 1', 'Đã thu tiền')]):
        hs += [o(264, 90 + i * 34, 350, 30, '#f8faf6'), chu(274, 109 + i * 34, a, 10.5), chu(500, 109 + i * 34, b, 10.5, '#186932', 650)]
    hs += [chu(264, 184, 'Trao đổi', 11.5, CHU_XANH, 700), o(264, 192, 350, 140, '#fffbe9', '#eadfae'),
           chu(274, 211, 'Sáng nay · Gà 2.000 con, phân đã khô, còn 1 gói', 10.5), chu(274, 231, 'Thứ Hai · Dặn pha đủ liều, gọi lại thứ Năm', 10.5),
           o(274, 296, 330, 26), chu(284, 313, 'Viết ghi chú sau cuộc gọi…', 10.5, CHU_MO)]

    def tt(x, y, t, nen, mau='#fff', w=96):
        return o(x, y, w, 36, nen, nen, 18) + chu(x + w / 2, y + 22, t, 10.5, mau, 700, True)
    mui = 'fill="none" stroke="#8aa292" stroke-width="2" marker-end="url(#m)"'
    st = ['<defs><marker id="m" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0l8 4-8 4z" fill="#8aa292"/></marker></defs>',
          chu(28, 38, 'Trước khi gửi', 11, CHU_MO, 650), chu(94, 154, 'Đang giao', 11, CHU_MO, 650), chu(94, 262, 'Không thành', 11, CHU_MO, 650),
          f'<path d="M128 80h28M280 80h28M432 80h28" {mui}/>',
          f'<path d="M514 100v22q0 12-12 12H92q-12 0-12 12v12" {mui}/>',
          f'<path d="M128 184h76M320 184h76" {mui}/>', f'<path d="M80 204v68" {mui}/>', f'<path d="M128 296h76" {mui}/>',
          tt(32, 62, 'Mới', '#5b7265'), tt(160, 62, 'Chờ xác nhận', '#186932', w=120), tt(312, 62, 'Đã xác nhận', '#186932', w=120), tt(464, 62, 'Chờ chuyển hàng', '#186932', w=132),
          tt(32, 166, 'Đã gửi hàng', '#28638b'), tt(208, 166, 'Đã nhận', '#28638b', w=112), tt(400, 166, 'Đã thu tiền', '#1f6c37', w=120),
          tt(32, 278, 'Đang hoàn', '#a35b12'), tt(208, 278, 'Đã hoàn', '#a32332', w=112), tt(400, 278, 'Đã huỷ', '#a32332', w=120),
          chu(400, 332, 'Khách đổi ý trước khi gửi hàng', 10.5, CHU_MO)]
    return {
        'pancake-hoi-thoai.svg': svg('Sơ đồ màn hội thoại Pancake, vẽ lại để học', ht),
        'pancake-tao-don.svg': svg('Sơ đồ màn tạo đơn Pancake POS, vẽ lại để học', td),
        'pancake-khach.svg': svg('Sơ đồ hồ sơ khách Pancake POS, vẽ lại để học', hs),
        'pancake-trang-thai.svg': svg('Sơ đồ đường đi của một đơn hàng', st),
    }


def ghi_json(data):
    return json.dumps(data, ensure_ascii=False, indent=2) + '\n'


def lo_trinh():
    cu = [r for r in json.loads(LO_TRINH.read_text()) if not re.match(r'P[KSC]\d', r['ma'])]
    return cu + [dict(ma=b['ma'], ngay=4, bo_phan=b['bo_phan'], bat_buoc=True) for b in BAI]


def viet_lo_trinh(rows):
    return '[\n' + ',\n'.join('  ' + json.dumps(r, ensure_ascii=False) for r in rows) + '\n]\n'


def duyet_md():
    dong = ['# Bài Pancake Ngày 4: những chỗ cần sếp duyệt', '',
            'Tên nút và đường đi trong bài lấy từ tài liệu Pancake. Phần dưới đây là **cách làm của công ty**, em soạn đề xuất, chưa ai duyệt.',
            'Sếp thấy chỗ nào khác thực tế thì ghi: mã bài, tên mục, sửa thành gì. Ví dụ: "PK07, Ai đổi trạng thái nào: CSKH không được huỷ đơn".', '',
            '## Hỏi sếp trước', '',
            '1. Sale và CSKH được tự huỷ đơn khi khách đổi ý (lúc Vận đơn chưa xác nhận) không? Bài PK07 đang ghi là được.',
            '2. Khách muốn trả hàng thì ai duyệt? Bài PC04 đang ghi là quản lý.',
            '3. Đơn đang hoàn thì Sale, CSKH hay Vận đơn gọi khách? Bài PK08 đang ghi là người bán gọi, Vận đơn giao lại.',
            '4. Thẻ lý do trên Pancake của công ty có đúng bốn tên này không: Không nghe máy, Hẹn gọi lại, Giá đắt, Chưa tiếp cận?', '',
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
    dd.update({b['ma']: dict(tep=f"./hinh/{b['anh']}.svg", loai='hinh', nhom='pancake') for b in BAI})
    out[dd_cu] = ghi_json(dd)
    out[LO_TRINH] = viet_lo_trinh(lo_trinh())
    out[SLIDE / 'DUYET-PANCAKE.md'] = duyet_md()
    out.update({SLIDE / 'hinh' / k: v for k, v in so_do().items()})
    return out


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
            if q['kieu'] == 'bam-hinh':
                khoi = re.search(rf"'{q['con']}': \[(.*?)\n  \],", vung, re.S)
                if not khoi or any(f"['{v}'," not in khoi[1] for v in q['dap_an']): loi.append(vi_tri + ': vùng bấm không có')
        for s in bai['slide']:
            for k in s['khoi']:
                for r in k.get('dong', []):
                    if isinstance(r, list) and (len(r) != len(k['cot']) or not all(r)): loi.append(f"{b['ma']} {k['tieu_de']}: dòng thiếu ô")
                if k['kieu'] == 'man-hinh':
                    khoi = re.search(rf"'{k['man']}': \[(.*?)\n  \],", vung, re.S)
                    if not khoi or any(f"['{d['ma']}'," not in khoi[1] for d in k['diem']): loi.append(f"{b['ma']}: vùng {k['tieu_de']} không khớp benh.js")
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
