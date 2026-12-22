"""Dựng 9 bài gọi điện (KB, SM, CG) từ goi_dien_noi_dung.py.

python3 slide/kiem/goi_dien.py          ghi JSON bài, danh mục, ảnh đại diện, lộ trình
python3 slide/kiem/goi_dien.py --kiem   chỉ kiểm: tệp đã ghi khớp nội dung, câu hỏi và lượt gọi thử hợp lệ
"""
import json
import re
import sys

from goi_dien_noi_dung import BAI
from pancake import DU_LIEU, LO_TRINH, dung_bai, ghi_json, kiem_cau, viet_lo_trinh

CUA_MINH = re.compile(r'(KB|SM|CG)\d')
NGAY_TRUOC = {2: 'L01', 3: 'PK01'}  # chèn trước mã này để thứ tự trong ngày đúng như trang Ngày


def chen(rows, moi):
    """Bỏ dòng cũ của mình rồi chèn dòng mới, giữ nguyên thứ tự các bài khác."""
    out = [r for r in rows if not CUA_MINH.match(r['ma'])]
    for ngay, moc in NGAY_TRUOC.items():
        i = next(i for i, r in enumerate(out) if r['ma'] == moc)
        out[i:i] = moi(ngay)
    return out


def tep():
    out = {DU_LIEU / f"{b['ma']}.json": ghi_json(dung_bai(b, 'goi-dien', 'slide/kiem/goi_dien_noi_dung.py')) for b in BAI}
    dm = DU_LIEU / 'danh-muc.json'
    out[dm] = ghi_json(chen(json.loads(dm.read_text()), lambda n: [dict(ma=b['ma'], ten=b['ten'], phut=b['phut']) for b in BAI if b['ngay'] == n]))
    dd = DU_LIEU / 'anh-dai-dien.json'
    cu = {k: v for k, v in json.loads(dd.read_text()).items() if not CUA_MINH.match(k)}
    p = {k: cu.pop(k) for k in list(cu) if re.match(r'P[KSC]\d', k)}
    out[dd] = ghi_json({**cu, **{b['ma']: dict(tep=f"./hinh/bia/{b['ma']}.webp", loai='anh', nhom='goi-dien') for b in BAI}, **p})
    out[LO_TRINH] = viet_lo_trinh(chen(json.loads(LO_TRINH.read_text()),
        lambda n: [dict(ma=b['ma'], ngay=n, bo_phan=b['bo_phan'], bat_buoc=True) for b in BAI if b['ngay'] == n]))
    return out


def kiem():
    loi = kiem_cau(BAI)
    for b in BAI:
        khoi = [k for s in b['slide'] for k in s['khoi']]
        if not any(k['kieu'] == 'luyen-goi' for k in khoi): loi.append(f"{b['ma']}: thiếu phần gọi thử")
        for k in khoi:
            if k['kieu'] != 'luyen-goi': continue
            for i, buoc in enumerate(k['buoc'], 1):
                c = buoc['chon']
                if sum(bool(x.get('dung')) for x in c) != 1 or len({x['loi'] for x in c}) != 3 or not all(x['vi_sao'] for x in c):
                    loi.append(f"{b['ma']} lượt {i}: cần 3 câu khác nhau, đúng 1, câu nào cũng có vì sao")
        luot = [[len(x['loi']) for x in sorted(buoc['chon'], key=lambda x: not x.get('dung'))]
                for k in khoi if k['kieu'] == 'luyen-goi' for buoc in k['buoc']]
        if sum(d[0] > max(d[1:]) for d in luot) > len(luot) / 2: loi.append(f"{b['ma']}: lượt gọi thử có câu hợp nhất gần như luôn dài nhất")
        if not (DU_LIEU.parent / 'hinh' / 'bia' / f"{b['ma']}.webp").exists(): loi.append(f"{b['ma']}: thiếu ảnh bìa")
    for path, text in tep().items():
        if not path.exists() or path.read_text() != text: loi.append(f'{path.name}: chưa ghi hoặc đã lệch')
    return loi


if __name__ == '__main__':
    if '--kiem' not in sys.argv:
        for path, text in tep().items(): path.write_text(text)
    loi = kiem()
    print('\n'.join(loi) if loi else f"PASS {len(BAI)} bài, {sum(len(b['cau']) for b in BAI)} câu hỏi, "
          f"{sum(len(k['buoc']) for b in BAI for s in b['slide'] for k in s['khoi'] if k['kieu'] == 'luyen-goi')} lượt gọi thử")
    sys.exit(bool(loi))
