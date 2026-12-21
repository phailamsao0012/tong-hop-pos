"""Check imported slide sections, excluded draft questions and the sample amendments."""
import json
import re
import sys
from pathlib import Path
from collections import defaultdict
from copy import deepcopy
from importlib.util import module_from_spec, spec_from_file_location
from nguon import ROOT, REV, source, read_sources, lesson_sections, body_slides, questions, normalize, read_plan_links, label_doses

D = ROOT / 'du-lieu'
spec = spec_from_file_location('trinh_bay', Path(__file__).with_name('trinh-bay.py'))
presentation = module_from_spec(spec)
spec.loader.exec_module(presentation)
BASE_FIELDS = ['kieu','tieu_de','dong','cot','the','vung','con','cho_duyet','chuyen_bac_si','anh_trieu_chung']

def raw(ma):
    return json.loads((D/(ma+'.json')).read_text())


def read(ma):
    current = raw(ma)
    old = presentation.baseline(ma)
    if current.get('trinh_bay') != 3:
        assert current == dict(old, cau_hoi=approved_questions(old['cau_hoi'], ma)), ma
        return old
    assert {k: v for k, v in current.items() if k not in ('slide', 'cau_hoi', 'trinh_bay')} == {
        k: v for k, v in old.items() if k not in ('slide', 'cau_hoi')}, ma
    found = defaultdict(list)
    assets = defaultdict(list)
    references = {}
    question_notes = []
    for i, slide in enumerate(current['slide'], 1):
        if slide.get('trich_tu'):
            original = presentation.old_block(old['slide'][slide['trich_tu'] - 1], slide['trich_tu'] - 1)
            assert slide['tin_khach'] == presentation.tinh_huong_goc(original), ma
            continue
        for block in slide.get('khoi', [slide]):
            index = block['goc']
            references.setdefault(index, i)
            found[index].append(deepcopy(block))
        if 'anh_goc' in slide:
            assert len(slide['anh']) == len(slide['anh_goc']), ma
            for key, asset in zip(slide['anh_goc'], slide['anh']):
                assets[key].append(asset)
    assert sorted(found) == list(range(1, len(old['slide']) + 1)), ma
    for index, original in enumerate(old['slide'], 1):
        expected = presentation.old_block(original, index - 1)
        actual = found[index]
        if all('hang' in part for part in actual):
            rows = {}
            for part in actual:
                assert {k: v for k, v in part.items() if k not in ('hang','dong')} == {
                    k: v for k, v in expected.items() if k not in ('anh','dong')}, (ma, index)
                assert len(part['hang']) == len(part['dong']), (ma,index)
                for row, text in zip(part['hang'], part['dong']):
                    assert row not in rows, (ma,index,row)
                    rows[row] = text
            assert sorted(rows) == list(range(len(expected['dong']))), (ma,index)
            reconstructed = dict(actual[0], dong=[rows[j] for j in range(len(rows))])
            reconstructed.pop('hang')
        elif len(actual) > 1 and all('doan' in part for part in actual):
            split = sorted((part for part in actual if part['doan']!='con-lai'), key=lambda part: part['doan'])
            tail = [part for part in actual if part['doan']=='con-lai']
            for part in actual:
                assert {k: v for k, v in part.items() if k not in ('doan','dong','cho_duyet')} == {
                    k: v for k, v in expected.items() if k not in ('dong','cho_duyet','anh')}, (ma,index)
                assert part['cho_duyet'] is True, (ma,index)
            reconstructed = dict(expected,
                dong=[' '.join(part['dong'][0] for part in split)] + [row for part in tail for row in part['dong']])
        else:
            assert len(actual) == 1, (ma,index)
            reconstructed = actual[0]
        if assets[index]:
            assert 'anh' not in reconstructed, (ma,index)
            reconstructed['anh'] = assets[index]
        if reconstructed['kieu']=='kiem-tra' and 'khoi' not in current['slide'][references[index]-1]:
            reconstructed.pop('nguon',None)
        assert reconstructed == expected, (ma,index,expected.get('tieu_de'))
    expected_questions = []
    for question in old['cau_hoi']:
        notes = []
        expected = presentation.clean(question, notes)
        question_notes.extend(notes)
        expected['slide_lien_quan'] = references[question['slide_lien_quan']]
        if presentation.reviewed(notes):
            expected['cho_duyet'] = True
        expected_questions.append(expected)
    assert current['cau_hoi'] == approved_questions(expected_questions, ma), ma
    quiz=next(slide for slide in current['slide'] if slide['kieu']=='kiem-tra')
    assert set(question_notes).issubset(quiz.get('nguon', [])), ma
    return old

spec_c = spec_from_file_location('cau_hoi_dot_3', Path(__file__).with_name('cau-hoi-dot-3.py'))
question_appendix = module_from_spec(spec_c)
spec_c.loader.exec_module(question_appendix)


a, b = question_appendix.appendices()
rotation = question_appendix.rotation_for(a, b)

def approved_questions(questions, ma):
    return question_appendix.converted(questions, ma, a, b, rotation)

def equivalent(left,right):
    return all(left.get(k)==right.get(k) for k in BASE_FIELDS)

def main():
    catalog=json.loads((D/'danh-muc.json').read_text())
    ids=[x['ma'] for x in catalog]
    assert len(ids)==len(set(ids))
    assert json.loads((D/'lien-ket.json').read_text())==read_plan_links()
    sources=read_sources()
    cases=sys.argv[1:] or ids
    nslides=0
    for ma in cases:
        lesson=read(ma)
        assert lesson['ma']==ma
        assert not re.search(r'giá bán|combo|quà tặng', json.dumps(lesson,ensure_ascii=False),re.I),ma
        nslides+=len(raw(ma)['slide'])
        assert all(1<=q['slide_lien_quan']<=len(lesson['slide']) for q in lesson['cau_hoi'])
        if ma in ('N1','L01','SP05'):
            continue
        file,name,text=sources[ma]
        assert name==lesson['ten'] and lesson['nguon_bai']==file
        before=[]; after=[]; quiz=False
        for title,rows in lesson_sections(text):
            if title.casefold().startswith('câu hỏi'): quiz=True
            if quiz: after+=rows
            else: before.append((title,rows))
        expected=body_slides(before,ma,name)
        assert lesson.get('tinh_lieu_nhan')==label_doses(ma,text),ma
        actual=[sl for sl in lesson['slide'] if sl['kieu'] not in
                ('kiem-tra','anh-san-pham-thieu','anh-lien-quan','xem-san-pham','tinh-lieu-nhan') and 'lien_ket' not in sl]
        assert len(actual)==len(expected),ma
        assert all(equivalent(a,b) for a,b in zip(actual,expected)),ma
        expected_quiz=questions(after,lesson['slide'][:-1])
        assert expected_quiz==lesson['cau_hoi'],ma
        assert all(not x.get('chuyen_bac_si') or x.get('cho_duyet') for x in lesson['slide']),ma
    sup=source('bo-sung-noi-dung-3-bai-mau.md')
    n1,l01,sp=[read(ma) for ma in ('N1','L01','SP05')]
    assert all(normalize(v) in normalize(sup) for row in n1['slide'][7]['dong'] for v in row)
    assert sup.split('**Ví dụ:',1)[1].split('**',1)[0].strip() in sp['slide'][5]['dong'][-1]
    assert l01['cau_hoi'][1]['dap_an']==['tai','da'] and l01['cau_hoi'][1]['cho_duyet']
    assert len(n1['cau_hoi'])==8 and len(sp['cau_hoi'])==8
    plan=source('plan.md')
    plan_l01=plan.split('### 6.1 ',1)[1].split('### 6.2 ',1)[0]
    plan_sp=plan.split('### 6.2 ',1)[1].split('## 7. ',1)[0]
    ref_n=source('bai/nen-N1-N4-va-K01-K04.md').split('## N1. ',1)[1].split('## N2. ',1)[0]
    ref_sp=source('bai/san-pham.md').split('## SP05. ',1)[1].split('## SP06. ',1)[0]
    for b,ref in [(n1,ref_n),(l01,plan_l01),(sp,plan_sp+ref_sp)]:
        ref=normalize(ref+sup)
        for slide in b['slide']:
            for key in ('dong','tin_khach','dau_hieu'):
                parts=slide.get(key, [])
                if isinstance(parts,str): parts=[parts]
                for value in parts:
                    if isinstance(value,dict): fields=list(value.values())
                    elif isinstance(value,list): fields=value[1:]
                    else: fields=[value]
                    for phrase in fields:
                        assert normalize(phrase) in ref,(b['ma'],slide['tieu_de'],phrase)

    assert all(q['cho_duyet'] and normalize(q['de']) in normalize(sup) for b in (n1,sp) for q in b['cau_hoi'][5:])
    print(f'PASS đối chiếu {len(cases)} bài, {nslides} slide với nguồn {REV[:8]}')

if __name__=='__main__':
    main()
