"""Xuất DUYET-ANH.md: mọi ảnh ca thật theo bài, để người duyệt chuyên môn xem một lượt."""
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
dong = ['# Duyệt ảnh ca thật', '',
        'Mỗi ảnh có mã riêng. Ảnh nào sai bệnh, sai chú thích hoặc muốn thay thì ghi mã ảnh và lý do, ví dụ: `L05-1 sai, thay ảnh khác`.',
        'Trên web, các ảnh này đang ghi "Chờ duyệt chuyên môn". Ảnh mổ khám được làm mờ, bấm mới hiện.', '']
thieu = []
for file in sorted((ROOT / 'du-lieu').glob('*.json')):
    if not re.fullmatch(r'[LG]\d\d', file.stem):
        continue
    bai = json.loads(file.read_text())
    anh = [(slide['tieu_de'], a) for slide in bai['slide'] for a in slide.get('anh', [])]
    if not anh:
        thieu.append(f'{file.stem} {bai["ten"]}')
        continue
    dong += [f'## {file.stem}. {bai["ten"]}', '', '| Mã | Ảnh | Chú thích trên web | Slide | Nguồn |', '|---|---|---|---|---|']
    for slide, a in anh:
        nguon, _, url = a['nguon'].rpartition(' · ')
        dong.append(f'| {Path(a["tep"]).stem} | <img src="{file.stem}/{a["tep"]}" width="300"> | {a["dau_hieu"]} | {slide} | [{nguon}]({url}), {a["giay_phep"]} |')
    dong.append('')
dong += ['## Bài chưa có ảnh ca thật', '', *(f'- {ten}' for ten in thieu), '']
(ROOT / 'anh-that' / 'DUYET-ANH.md').write_text('\n'.join(dong))
print(f'Đã ghi DUYET-ANH.md, bài chưa có ảnh: {", ".join(thieu)}')
