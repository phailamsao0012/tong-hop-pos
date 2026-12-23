#!/usr/bin/env python3
"""Dựng bộ icon Solar cho app: icon-solar.json -> <Assets.xcassets>/Solar/so_*.imageset. Chạy: python3 dung-icon.py <đường dẫn Assets.xcassets>
so_<tên> = nét một màu, so_<tên>_dac = đặc một màu.
Hai màu tách hai lớp để tô riêng: so_<tên>_net_a, _net_b (nét), so_<tên>_dac_a, _dac_b (đặc). Vẽ b trước, a đè lên. Hình nào không có lớp b thì không có tệp _b."""
import copy, json, os, sys
import xml.etree.ElementTree as ET

day = os.path.dirname(os.path.abspath(__file__))


def lop(than, phu):
    """Tách một lớp: phu=True lấy phần mờ (opacity .5), False lấy phần còn lại. Trả None nếu lớp rỗng."""
    goc = ET.fromstring(f'<g>{than}</g>')

    def loc(e, mo):
        mo = mo or 'opacity' in e.attrib
        e.attrib.pop('opacity', None)
        if e.tag != 'g':
            return mo == phu
        for c in list(e):
            if not loc(c, mo):
                e.remove(c)
        return len(e) > 0

    e = copy.deepcopy(goc)
    if not loc(e, False):
        return None
    return ''.join(ET.tostring(c, encoding='unicode') for c in e)


def moi_hinh(bo):
    for ten, h in bo.items():
        ma = 'so_' + ten.replace('-', '_')
        yield ma, h['net']
        yield ma + '_dac', h['dac']
        for k, d in (('net-hai-mau', '_net'), ('dac-hai-mau', '_dac')):
            for phu, x in ((False, '_a'), (True, '_b')):
                v = lop(h[k], phu)
                if v:
                    yield ma + d + x, v


def main():
    goc = os.path.join(sys.argv[1], 'Solar')
    os.makedirs(goc, exist_ok=True)
    tt = {'author': 'xcode', 'version': 1}
    json.dump({'info': tt}, open(os.path.join(goc, 'Contents.json'), 'w'), indent=2)
    n = 0
    for ma, v in moi_hinh(json.load(open(os.path.join(day, 'icon-solar.json'), encoding='utf-8'))):
        thu = os.path.join(goc, ma + '.imageset')
        os.makedirs(thu, exist_ok=True)
        with open(os.path.join(thu, ma + '.svg'), 'w', encoding='utf-8') as f:
            f.write(f'<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24">{v.replace("currentColor", "#000")}</svg>\n')
        json.dump({'images': [{'filename': ma + '.svg', 'idiom': 'universal'}], 'info': tt,
                   'properties': {'preserves-vector-representation': True, 'template-rendering-intent': 'template'}}, open(os.path.join(thu, 'Contents.json'), 'w'), indent=2)
        n += 1
    print(n, 'icon')


if __name__ == '__main__':
    main()
