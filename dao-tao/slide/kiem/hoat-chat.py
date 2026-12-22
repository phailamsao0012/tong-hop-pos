"""Ghi phần "Từng hoạt chất" vào slide Thành phần của 19 bài sản phẩm.

  python3 kiem/hoat-chat.py         ghi vào du-lieu/SPxx.json
  python3 kiem/hoat-chat.py --kiem  chỉ kiểm: bài đã khớp nội dung, lượng khớp thẻ nhãn
"""
import json
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from hoat_chat_noi_dung import KC, NGUON, SAN_PHAM, THU_VIEN

DATA = Path(__file__).resolve().parents[1] / 'du-lieu'
CU = {'Hoạt chất làm gì', 'Hoạt chất đáng nhớ', 'Từng hoạt chất'}
SP05_NHAN = [['Thành phần mỗi g', 'Oxytetracycline HCl 500 mg']]


def khoi(ma):
    sp = SAN_PHAM[ma]
    chat = []
    for key, luong, rieng in sp['chat']:
        muc = {**THU_VIEN[key], **rieng}
        nguon = [dict(zip(('ten', 'url'), NGUON[n])) for n in muc.pop('nguon')]
        if muc.pop('chung', False):
            nguon.append({'ten': KC.lower()})
        muc.pop('ma', None)
        chat.append({'ten': muc.pop('ten'), 'luong': luong, **{k: v for k, v in muc.items() if v}, 'nguon': nguon})
    return {'kieu': 'hoat-chat', 'tieu_de': 'Từng hoạt chất', 'don_vi': sp['don_vi'], 'chat': chat,
            'ghep': sp['ghep'], **({'noi': sp['noi']} if sp['noi'] else {}), 'nho': sp['nho'],
            'cho_duyet': True, 'nguon': sorted({n['ten'] for c in chat for n in c['nguon']})}


def lam(ma):
    path = DATA / f'{ma}.json'
    bai = json.loads(path.read_text())
    vi_tri = next(i for i, s in enumerate(bai['slide']) if s['tieu_de'] == 'Thành phần')
    slide = bai['slide'][vi_tri]
    if 'khoi' not in slide:
        slide = {'kieu': 'cac-phan', 'tieu_de': 'Thành phần', 'khoi': [
            {'kieu': 'bang-noi-dung', 'tieu_de': 'Thẻ nhãn', 'cot': ['Mục', 'Nội dung'], 'dong': SP05_NHAN,
             'cho_duyet': False, 'chuyen_bac_si': False, 'anh_trieu_chung': False}]}
    giu = [b for b in slide['khoi'] if b['tieu_de'] not in CU]
    moi = khoi(ma)
    nhan = re.sub(r'\s+', ' ', json.dumps(giu, ensure_ascii=False)).replace('–', '-')
    thieu = [c['ten'] for c in moi['chat'] if re.match(r'[\d.,]+', c['luong']) and '⁷' not in c['luong'] and 'CFU' not in c['luong']
             and re.match(r'[\d.,]+(?:[–-][\d.,]+)?', c['luong'])[0].replace('–', '-') not in nhan]
    assert not thieu, (ma, 'lượng không khớp thẻ nhãn', thieu)
    slide.update(khoi=[moi, *giu], cho_duyet=True, nguon=moi['nguon'])
    bai['slide'][vi_tri] = slide
    return path, json.dumps(bai, ensure_ascii=False, indent=2) + '\n'


kiem = '--kiem' in sys.argv
tat_ca = ' '.join(json.dumps([THU_VIEN, SAN_PHAM], ensure_ascii=False).split())
assert '—' not in tat_ca and set(k for sp in SAN_PHAM.values() for k, *_ in sp['chat']) == set(THU_VIEN), 'thư viện thừa hoặc thiếu chất'
for ma in SAN_PHAM:
    path, text = lam(ma)
    if kiem:
        assert path.read_text() == text, f'{ma}: chưa ghi nội dung mới, chạy lại hoat-chat.py'
    else:
        path.write_text(text)
print(f'PASS · {len(SAN_PHAM)} sản phẩm, {len(THU_VIEN)} hoạt chất, lượng khớp thẻ nhãn')
