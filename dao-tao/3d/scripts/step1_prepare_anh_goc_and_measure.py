import os
import shutil
import unicodedata
from PIL import Image, ImageOps
import numpy as np
import cv2

def find_src_dir():
    base = '/Users/namdepchai/Downloads'
    for d in os.listdir(base):
        if unicodedata.normalize('NFC', d) == 'NÔNG NGHIỆP':
            p1 = os.path.join(base, d)
            for d2 in os.listdir(p1):
                if unicodedata.normalize('NFC', d2) == 'Ảnh sp':
                    return os.path.join(p1, d2)
    raise RuntimeError('Source dir not found')

def find_file(src_dir, target_nfc):
    for f in os.listdir(src_dir):
        if unicodedata.normalize('NFC', f) == unicodedata.normalize('NFC', target_nfc):
            return os.path.join(src_dir, f)
    raise FileNotFoundError(target_nfc)

src_dir = find_src_dir()
repo_3d = '/Users/namdepchai/Downloads/tong-hop-pos-dao-tao/dao-tao/3d'
anh_goc = os.path.join(repo_3d, 'anh-goc')

mapping = {
    'sp01-gentadox': [
        ('1.JPG', 'mat-truoc-1.jpg'),
        ('2.JPG', 'mat-phai-2.jpg'),
        ('3.JPG', 'mat-trai-3.jpg'),
        ('hop va goi genta.JPG', 'nghieng-34-hop-va-goi.jpg'),
        ('Gentadox.png', 'mat-truoc-phu.jpg'),
    ],
    'sp05-oxytetra-50': [
        ('DSC01495.JPG', 'hop-mat-truoc-dsc01495.jpg'),
        ('oxytera.JPG', 'hop-nghieng-34-oxytera.jpg'),
        ('combo.JPG', 'hop-mat-truoc-lo-500g.jpg'),
        ('oxytera goi.jpeg', 'goi-100g-mat-truoc.jpg'),
    ],
    'sp12-bo-dam-dac': [
        ('bổ đậm đặc neww.jpg', 'tui-in-tran-mat-truoc.jpg'),
        ('bổ đậm đặc new.jpg', 'tui-in-tran-mat-sau.jpg'),
        ('DSC01495.JPG', 'tui-in-tran-dung-dsc01495.jpg'),
        ('bổ đậm đặc.JPG', 'tui-zip-trang-cu-mat-truoc.jpg'),
    ],
}

shared_cache = {}
total_bytes = 0
for code, items in mapping.items():
    out_folder = os.path.join(anh_goc, code)
    os.makedirs(out_folder, exist_ok=True)
    for src_name, dst_name in items:
        src_path = find_file(src_dir, src_name)
        dst_path = os.path.join(out_folder, dst_name)
        if src_name in shared_cache:
            shutil.copyfile(shared_cache[src_name], dst_path)
        else:
            im = Image.open(src_path)
            im = ImageOps.exif_transpose(im).convert('RGB')
            # Save clean RGB JPEG without EXIF/GPS at full native resolution, quality=92
            im.save(dst_path, format='JPEG', quality=92, optimize=True, subsampling=0)
            shared_cache[src_name] = dst_path
        sz = os.path.getsize(dst_path)
        total_bytes += sz
        print(f'{code}/{dst_name}: {sz/1024:.1f} KB')

print(f'Total anh-goc size on disk: {total_bytes/1024/1024:.2f} MB')
