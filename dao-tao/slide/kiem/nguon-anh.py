"""Gom nguồn ảnh ca bệnh trong anh-that/DUYET-ANH.md thành src/nguon-anh.json cho trang /nguon-anh."""
import json
import re
from pathlib import Path

GOC = Path(__file__).resolve().parents[2]
CHUNG = [
    {'ten': 'Understanding antibiotic use for pig farming in Thailand, 2021, Hình 1', 'url': 'https://pmc.ncbi.nlm.nih.gov/articles/PMC7789695/', 'giay_phep': 'CC BY 4.0', 'dung': 'Ảnh trại lợn ở trang chủ, đầu trang và bìa bài'},
    {'ten': 'Local Chicken Breeds of Africa, 2020, Hình 1–5', 'url': 'https://pmc.ncbi.nlm.nih.gov/articles/PMC7760642/', 'giay_phep': 'CC BY 4.0', 'dung': 'Ảnh gà ở đầu trang và bìa bài'},
]
theo = {}
for dong in (GOC / 'slide/anh-that/DUYET-ANH.md').read_text('utf-8').splitlines():
    m = re.match(r'\| ([A-Z]+\d+-\d+) \|.*\| \[(.+)\]\((https?://.+?)\), ([^|]+?) \|$', dong)
    if not m:
        continue
    ma, ten, url, phep = m.groups()
    muc = theo.setdefault(url, {'ten': ten, 'url': url, 'giay_phep': phep.strip(), 'bai': []})
    bai = ma.split('-')[0]
    if bai not in muc['bai']:
        muc['bai'].append(bai)
kq = CHUNG + [{'ten': m['ten'], 'url': m['url'], 'giay_phep': m['giay_phep'], 'dung': 'Ảnh ca bệnh trong bài ' + ', '.join(m['bai'])} for m in theo.values()]
(GOC / 'src/nguon-anh.json').write_text(json.dumps(kq, ensure_ascii=False, indent=1) + '\n', 'utf-8')
print(len(kq), 'nguồn')
