"""Check imported slide sections, excluded draft questions and the sample amendments."""
import json
import re
import sys
from pathlib import Path
from nguon import ROOT, source, read_sources, lesson_sections, body_slides, questions, normalize, read_plan_links

D = ROOT / 'du-lieu'
BASE_FIELDS = ['kieu','tieu_de','dong','cot','the','vung','con','cho_duyet','chuyen_bac_si','anh_trieu_chung']

def read(ma):
    return json.loads((D/(ma+'.json')).read_text())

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
        nslides+=len(lesson['slide'])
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
    assert all(q['cho_duyet'] and normalize(q['de']) in normalize(sup) for b in (n1,sp) for q in b['cau_hoi'][5:])
    print(f'PASS đối chiếu {len(cases)} bài, {nslides} slide với nguồn {source.__module__}')

if __name__=='__main__':
    main()
