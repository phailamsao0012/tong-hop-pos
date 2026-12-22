"""Cắt ảnh bìa nhỏ của 17 bài Pancake từ ảnh màn hình thật, khoanh đỏ nút chính của bài.

/đường/dẫn/python-có-Pillow slide/kiem/bia_pancake.py   ghi slide/hinh/bia/P*.webp
"""

import sys
from pathlib import Path

from PIL import Image, ImageDraw

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).parent))
from pancake_man import MAN  # noqa: E402

HINH = Path(__file__).resolve().parents[1] / 'hinh'
BIA = {
    'PK01': 'cua-hang.truy_cap', 'PK02': 'ds-don.muc', 'PK03': 'web-chat.dang_nhap', 'PK04': 'ds-khach.ten', 'PK05': 'khach-duoi.o_viet',
    'PK06': 'don-luu.luu', 'PK07': 'don-luu.xac_nhan', 'PK08': 'ds-trang-thai.dang_hoan', 'PK09': 'ds-moi.o_tt', 'PK10': 'khach-tren.goi',
    'PS01': 'ds-loc.nhan_vien', 'PS02': 'don-moi.trang_thai', 'PS03': 'hen-goi.tao',
    'PC01': 'ds-khach-loc.nhan_vien', 'PC02': 'khach-tren.mua_hang', 'PC03': 'khach-tren.tao_don', 'PC04': 'tra-hang.tra_cho',
}
TI_LE, LON = 104 / 72, 3

for ma, noi in BIA.items():
    anh, o = noi.split('.')
    x, y, w, h = MAN[anh]['o'][o]
    kho_w, kho_h = MAN[anh]['kho']
    rong = min(max(w + 46, 210), 420)
    cao = rong / TI_LE
    trai = max(0, min(kho_w - rong, x + w / 2 - rong / 2))
    tren = max(0, min(kho_h - cao, y + h / 2 - cao / 2))
    m = Image.open(HINH / 'pancake' / f'{anh}.webp').convert('RGB')
    ti = m.width / kho_w
    m = m.crop(tuple(round(v * ti) for v in (trai, tren, trai + rong, tren + cao))).resize((104 * LON, 72 * LON), Image.LANCZOS)
    s = 104 * LON / rong
    k = tuple(v * s for v in (x - trai - 3, y - tren - 3, x + w - trai + 3, y + h - tren + 3))
    ImageDraw.Draw(m).rounded_rectangle(k, radius=12, outline='#e5342b', width=6)
    m.save(HINH / 'bia' / f'{ma}.webp', quality=86, method=6)
print(f'Đã ghi {len(BIA)} ảnh bìa')
