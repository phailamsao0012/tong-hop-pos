"""Apply or verify the exact question appendix from the approved source."""
from collections import Counter
import json
from pathlib import Path
import re
import subprocess

ROOT = Path(__file__).resolve().parents[1] / 'du-lieu'
SOURCE = 'ece4163c5b6c4eaa64ee747a0ed70626d3d182d2'
DOC = 'docs/plans/2026-12-19-ruot-dao-tao/bo-sung-cau-hoi-dot-3.md'
SLIDE = {'N3':[3,4],'N4':[4],'L11':[10],'K03':[5,5],'G01':[8],'G03':[8],'G04':[10],
         'G06':[10,10,10],'G07':[10],'G08':[10,8],'G10':[8],'G12':[8],
         'SP05':[1,2],'SP06':[4],'SP14':[4],'SP17':[4]}


def appendices():
    text = subprocess.check_output(['git','show',f'{SOURCE}:{DOC}'], encoding='utf8')
    a,b = [json.loads(s) for s in re.findall(r'```json\s*([\s\S]+?)```', text)]
    return a,b


def converted(baseline, ma, a, b, rotation):
    questions = []
    for q in baseline:
        if 'dap_an_chu' not in q:
            questions.append(q)
            continue
        item = next(x for x in a[ma] if x['de'] == q['de'])
        assert q['dap_an_chu'] == item['dung'], (ma, q['de'])
        q = {k:v for k,v in q.items() if k not in ('dap_an_chu','nhieu')}
        choices = item['sai'].copy()
        position = rotation[ma,item['de']]
        choices.insert(position, item['dung'])
        questions.append(dict(q,lua_chon=choices,dap_an=[position]))
    for item, slide in zip(b.get(ma, []), SLIDE.get(ma, [])):
        if any(q['de'] == item['de'] for q in questions):
            continue
        choices = item['sai'].copy()
        position = rotation[ma,item['de']]
        choices.insert(position,item['dung'])
        questions.append(dict(kieu='tinh-huong',de=item['de'],lua_chon=choices,dap_an=[position],
                              giai_thich=item['dung'],cho_duyet=False,slide_lien_quan=slide))
    return questions


def rotation_for(a, b):
    return {key:i%4 for i,key in enumerate((ma,q['de']) for appendix in (a,b)
                                          for ma, rows in appendix.items() for q in rows)}


def main():
    import sys
    a,b = appendices()
    rotation = rotation_for(a,b)
    counts = Counter()
    ready=[]
    for path in sorted(ROOT.glob('*.json')):
        lesson=json.loads(path.read_text())
        if not isinstance(lesson,dict) or 'cau_hoi' not in lesson:
            continue
        ma=lesson['ma']
        if '--ghi' in sys.argv:
            current=converted(lesson['cau_hoi'],ma,a,b,rotation)
            if current!=lesson['cau_hoi']:
                lesson['cau_hoi']=current
                path.write_text(json.dumps(lesson,ensure_ascii=False,indent=2)+'\n')
        current = lesson['cau_hoi']
        assert not any('dap_an_chu' in q for q in current), ma
        for expected in a.get(ma, [])+b.get(ma, []):
            (item,) = [q for q in current if q['de']==expected['de']]
            assert len(item['lua_chon'])==4
            position, = item['dap_an']
            assert item['lua_chon'][position] == expected['dung'], ma
            assert Counter(item['lua_chon']) == Counter([expected['dung'],*expected['sai']]), ma
            counts[position]+=1
        if sum(not(q.get('cho_duyet') or q.get('on_tap')) for q in current)>=5:
            ready.append(ma)
    assert len(ready)==54 and not {'N1','SP09'}.intersection(ready)
    assert (sum(map(len,a.values())),sum(map(len,b.values())))==(222,22)
    assert sum(counts.values())==244 and all(.15<=x/244<=.35 for x in counts.values())
    print('PASS C1–C4 · 222 đổi, 22 thêm, 54 bài đủ câu, vị trí', sorted(counts.items()))


if __name__=='__main__':
    main()
