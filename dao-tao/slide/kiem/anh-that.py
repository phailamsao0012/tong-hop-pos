"""Check the clinical photos supplied with the lesson data."""
import json
import re
from pathlib import Path
from nguon import allowlist

ROOT = Path(__file__).resolve().parents[1]
PHOTO_ROOT = ROOT / 'anh-that'
FORMATS = {'.jpg': 'JPEG', '.jpeg': 'JPEG', '.png': 'PNG', '.webp': 'WEBP'}


def check():
    photos = set()
    licensed = allowlist() | {('https://pmc.ncbi.nlm.nih.gov/articles/PMC11736365/', 'CC BY 4.0')}
    assert len(licensed) == 32, len(licensed)
    for lesson in (ROOT / 'du-lieu').glob('*.json'):
        if not re.fullmatch(r'(?:[NLKG]|SP)\d{1,2}', lesson.stem):
            continue
        data = json.loads(lesson.read_text())
        for slide in data['slide']:
            for photo in slide.get('anh', []):
                for key in ('tep', 'dau_hieu', 'nguon', 'giay_phep'):
                    assert isinstance(photo.get(key), str) and photo[key].strip(), (lesson.name, key)
                assert photo.get('duyet') is False, lesson.name
                url = photo['nguon'].rsplit(' · ', 1)[-1]
                license_name = photo['giay_phep']
                if license_name.startswith('CC0'):
                    license_name = 'CC0'
                if license_name == 'PDM':
                    license_name = 'Public domain'
                assert (url, license_name) in licensed, (url, license_name)
                name = photo['tep']
                assert Path(name).name == name and not any(c in name for c in '\\?#'), name
                file = PHOTO_ROOT / data['ma'] / name
                assert file.suffix.lower() in FORMATS, file
                assert file.is_file() and (file.parent / 'NGUON.md').is_file(), file
                assert file.stat().st_size < 300_000, file
                from PIL import Image
                with Image.open(file) as image:
                    assert image.format == FORMATS[file.suffix.lower()] and max(image.size) <= 1600, file
                    image.verify()
                photos.add(file)

    bundled = {file for file in PHOTO_ROOT.rglob('*') if file.is_file() and file.suffix.lower() in FORMATS}
    assert photos == bundled, bundled - photos
    print(f'PASS {len(photos)} ảnh ca thật, đủ chú thích, nguồn, giấy phép và giới hạn kích thước')


if __name__ == '__main__':
    check()
