"""Sửa câu hỏi 22/12: bỏ dấu chấm lộ đáp án, thay ý sai quá ngắn, thêm lời câu đứng một mình cho ôn nhanh và bài thi.

Chạy `python3 slide/kiem/cau-hoi-lan-4.py --ghi` để ghi, không có `--ghi` thì chỉ kiểm.
"""
from collections import Counter
import json
from pathlib import Path
import random
import sys

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent / 'du-lieu'
SPEC = json.loads((HERE / 'cau-hoi-lan-4.json').read_text())
SAI = {(x['ma'], x['de']): x for x in SPEC['sai']}


def bo_cham(text):
    return text[:-1] if text.endswith('.') and not text.endswith('..') else text


def sua(ma, questions, rng):
    for i, q in enumerate(questions, 1):
        key = f'{ma}-{i}'
        for field, value in (('de_rieng', SPEC['de_rieng'].get(key)), ('nhom_cau', SPEC['nhom'].get(key)),
                             ('chi_trong_bai', key in SPEC['chi_trong_bai'] or None)):
            if value:
                q[field] = value
        choices = q.get('lua_chon')
        if not choices:
            continue
        choices = [bo_cham(x) for x in choices]
        dung = [choices[j] for j in q['dap_an']]
        thay = SAI.get((ma, q['de']))
        if thay:
            assert dung == [thay['dung']], key
            choices = [dung[0], *thay['sai']]
        if len(dung) == 1 and len(choices) >= 3 and (set(choices) != set(q['lua_chon']) or thay):
            rest = [x for x in choices if x != dung[0]]
            rng.shuffle(rest)
            position = next(VI_TRI) % len(choices)
            choices = [*rest[:position], dung[0], *rest[position:]]
        q['lua_chon'] = choices
        q['dap_an'] = [choices.index(x) for x in dung]


def vi_tri():
    rng = random.Random(2212)
    while True:
        block = [0, 1, 2, 3]
        rng.shuffle(block)
        yield from block


VI_TRI = vi_tri()


def main():
    rng = random.Random(2212)
    ghi = '--ghi' in sys.argv
    positions, thay, tong = Counter(), 0, 0
    keys = set()
    for path in sorted(ROOT.glob('*.json')):
        lesson = json.loads(path.read_text())
        if not isinstance(lesson, dict) or 'cau_hoi' not in lesson:
            continue
        ma, questions = lesson['ma'], lesson['cau_hoi']
        if ghi:
            sua(ma, questions, rng)
            path.write_text(json.dumps(lesson, ensure_ascii=False, indent=2) + '\n')
        for i, q in enumerate(questions, 1):
            key = f'{ma}-{i}'
            keys.add(key)
            tong += 1
            assert q.get('de_rieng') == SPEC['de_rieng'].get(key), key
            assert q.get('nhom_cau') == SPEC['nhom'].get(key), key
            assert bool(q.get('chi_trong_bai')) == (key in SPEC['chi_trong_bai']), key
            choices = q.get('lua_chon') or []
            assert not any(x.endswith('.') for x in choices), key
            assert len(set(choices)) == len(choices), key
            item = SAI.get((ma, q['de']))
            if item:
                thay += 1
                assert [choices[j] for j in q['dap_an']] == [item['dung']], key
                assert Counter(choices) == Counter([item['dung'], *item['sai']]), key
            if len(choices) == 4 and len(q['dap_an']) == 1 and not (q.get('cho_duyet') or q.get('on_tap')):
                positions[q['dap_an'][0]] += 1
    lost = {*SPEC['de_rieng'], *SPEC['nhom'], *SPEC['chi_trong_bai']} - keys
    assert not lost, lost
    assert thay == len(SAI) == 59, thay
    total = sum(positions.values())
    assert all(.2 <= n / total <= .3 for n in positions.values()), positions
    print(f'PASS · {tong} câu, thay ý sai {thay}, lời riêng {len(SPEC["de_rieng"])}, vị trí', sorted(positions.items()))


if __name__ == '__main__':
    main()
