"""Compare slide data with the approved handoff's source revision."""
import json
import re
import subprocess
from pathlib import Path

SOURCE = 'de483104be0a8f70e2c590d3d583ecc18cd39a27'
PREFIX = 'docs/plans/2026-12-19-ruot-dao-tao/'
DATA = Path(__file__).resolve().parents[1] / 'du-lieu'


def source(name):
    return subprocess.check_output(
        ['git', 'show', f'{SOURCE}:{PREFIX}{name}'], encoding='utf-8',
    )


def normalized(text):
    return ' '.join(re.findall(r'[\w°]+', text.casefold()))


def strings(value):
    if isinstance(value, str):
        yield value
    elif isinstance(value, list):
        for item in value:
            yield from strings(item)


def body(slide):
    for key in ('dong', 'tin_khach', 'cau_hoi_mo', 'dau_hieu', 'thuong_goi', 'quoc_te', 'tac_nhan', 'viet_tat'):
        yield from strings(slide.get(key))
    for field in ('phan', 'vung', 'the', 'benh'):
        for section in slide.get(field, []):
            for key in ('dong', 'mo_ta', 'giong', 'khac', 'cau_hoi'):
                yield from strings(section.get(key))
    if slide['kieu'] == 'khach-noi':
        for row in slide['dong']:
            yield row['noi']
            yield row['nghia']


def main():
    plan = source('plan.md')
    ly_thuyet = source('bai/nen-N1-N4-va-K01-K04.md')
    san_pham = source('bai/san-pham.md')
    n1 = ly_thuyet.split('## N1. ', 1)[1].split('## N2. ', 1)[0]
    l01 = plan.split('### 6.1 ', 1)[1].split('### 6.2 ', 1)[0]
    sp05 = plan.split('### 6.2 ', 1)[1].split('## 7. ', 1)[0]
    nhan = san_pham.split('## SP05. ', 1)[1].split('## SP06. ', 1)[0]
    bieu_mau = {
        'N1': (n1, 12, 5, 11),
        'L01': (l01, 16, 7, 0),
        'SP05': (sp05 + nhan, 10, 5, 1),
    }

    checked = 0
    for ma, (ref, slide_count, question_count, review_count) in bieu_mau.items():
        bai = json.loads((DATA / (ma + '.json')).read_text())
        assert bai['ma'] == ma
        assert len(bai['slide']) == slide_count and len(bai['cau_hoi']) == question_count
        assert sum(bool(slide.get('cho_duyet')) for slide in bai['slide']) == review_count
        for slide in bai['slide']:
            for text in body(slide):
                if not text or text in ('Lợn', 'Gà') or text == 'IAP':
                    continue
                assert normalized(text) in normalized(ref), (ma, slide['tieu_de'], text)
                checked += 1
        for question in bai['cau_hoi']:
            assert 1 <= question['slide_lien_quan'] < slide_count
            assert not (ma == 'SP05' and '7–10' in json.dumps(question, ensure_ascii=False))
        if ma == 'N1':
            assert 'chờ sếp duyệt' in ly_thuyet
            assert all(question['cho_duyet'] for question in bai['cau_hoi'])

    product = json.loads((DATA / 'SP05.json').read_text())
    formula = product['tinh_lieu']
    table = product['slide'][3]['phan'][0]['dong']
    assert formula['nhom'] == [
        {'ten': ten, 'gam': [int(n) for n in re.findall(r'\d+', text)[:2]]}
        for ten, _, text in table
    ]
    assert all(f'{formula["moc_kg"]} kg' in text for _, _, text in table)
    assert f'{formula["goi_g"]} g cho cả liệu trình {formula["ngay"][0]} và {formula["ngay"][1]} ngày' in sp05
    assert 'Chờ sếp chốt' in nhan and product['slide'][6]['cho_duyet']
    assert (
        re.search(r'nhãn ghi điều trị[^\n]+', nhan).group() == product['slide'][6]['dong'][0]
    )
    print(f'PASS {checked} mẩu chữ trên 38 slide, đối chiếu nguồn {SOURCE[:8]}')
    print('PASS 12 slide có nhãn chờ duyệt và công thức SP05 theo bảng liều nguồn')


if __name__ == '__main__':
    main()
