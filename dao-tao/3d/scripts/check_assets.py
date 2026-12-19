import os
import sys
import cv2
import numpy as np
from PIL import Image

REPO_3D = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
STUDIO_DIR = os.path.join(REPO_3D, 'anh-studio')
NHAN_DIR = os.path.join(REPO_3D, 'nhan-phang')
GOC_DIR = os.path.join(REPO_3D, 'anh-goc')

EXPECTED_STUDIO = [
    'sp01-gentadox-truoc.png',
    'sp01-gentadox-sau.png',
    'sp01-gentadox-nghieng.png',
    'sp05-oxytetra-50-truoc.png',
    'sp05-oxytetra-50-sau.png',
    'sp05-oxytetra-50-nghieng.png',
    'sp05-oxytetra-50-hop-truoc.png',
    'sp05-oxytetra-50-hop-sau.png',
    'sp05-oxytetra-50-hop-nghieng.png',
    'sp05-oxytetra-50-goi-truoc.png',
    'sp05-oxytetra-50-goi-sau.png',
    'sp05-oxytetra-50-goi-nghieng.png',
    'sp12-bo-dam-dac-truoc.png',
    'sp12-bo-dam-dac-sau.png',
    'sp12-bo-dam-dac-nghieng.png',
]

def check_exif_clean():
    print('=== 1. KIEM EXIF ANH GOC ===')
    bad = 0
    count = 0
    for root, _, files in os.walk(GOC_DIR):
        for f in sorted(files):
            if not f.lower().endswith(('.jpg', '.jpeg', '.png')):
                continue
            count += 1
            p = os.path.join(root, f)
            im = Image.open(p)
            exif = im.getexif()
            if exif and len(exif) > 0:
                print(f'[FAIL] EXIF remaining in {os.path.relpath(p, REPO_3D)}: {len(exif)} tags')
                bad += 1
    print(f"[{'PASS' if bad == 0 else 'FAIL'}] Checked {count} anh-goc files, EXIF_remaining={bad}")
    return bad == 0

def check_flat_labels():
    print('\n=== 2. KIEM NHAN PHANG (KICH THUOC, DO SANG NEN, DO NET) ===')
    ok_all = True
    for sp in sorted(os.listdir(NHAN_DIR)):
        sp_dir = os.path.join(NHAN_DIR, sp)
        if not os.path.isdir(sp_dir):
            continue
        for f in sorted(os.listdir(sp_dir)):
            if not f.endswith('.png'):
                continue
            p = os.path.join(sp_dir, f)
            im = Image.open(p).convert('RGB')
            w, h = im.size
            arr = np.array(im)
            gray = cv2.cvtColor(arr, cv2.COLOR_RGB2GRAY)
            lap_var = float(cv2.Laplacian(gray, cv2.CV_64F).var())
            p95 = np.percentile(arr.reshape(-1, 3), 95, axis=0)
            dim_ok = max(w, h) <= 2048
            if not dim_ok:
                ok_all = False
            print(f"[{'PASS' if dim_ok else 'FAIL'}] {sp}/{f:14s} | {w:4d}x{h:<4d} | p95_rgb=({p95[0]:5.1f},{p95[1]:5.1f},{p95[2]:5.1f}) | lap_var={lap_var:7.1f}")
    return ok_all

def check_studio_renders():
    print('\n=== 3. KIEM 15 ANH STUDIO (2000x2000, NEN TRANG, TONG TRANG NHAN, DO NET) ===')
    ok_all = True
    for fname in EXPECTED_STUDIO:
        p = os.path.join(STUDIO_DIR, fname)
        if not os.path.exists(p):
            print(f'[FAIL] MISSING {fname}')
            ok_all = False
            continue
        im = Image.open(p)
        mode = im.mode
        w, h = im.size
        arr = np.array(im.convert('RGB'))

        # Check outer 25px border for pure white (255,255,255)
        top = arr[:25, :, :]
        bot = arr[-25:, :, :]
        lft = arr[:, :25, :]
        rgt = arr[:, -25:, :]
        border = np.concatenate([top.reshape(-1, 3), bot.reshape(-1, 3), lft.reshape(-1, 3), rgt.reshape(-1, 3)], axis=0)
        border_min = border.min(axis=0)
        border_mean = border.mean(axis=0)
        bg_white_ok = bool(np.all(border_mean >= 254.9) and np.all(border_min >= 253))

        # Distinguish actual product pixels from soft gray ground shadow (ground shadow is neutral gray 215..254 near bottom)
        # Estimate product mask using non-white pixels above the bottom contact shadow strip or strong color/dark contrast
        fg_mask = np.any(arr < 254, axis=2)
        ys, xs = np.where(fg_mask)
        if len(xs) == 0:
            print(f'[FAIL] {fname}: blank image!')
            ok_all = False
            continue
        x0, x1 = int(xs.min()), int(xs.max())
        y0, y1 = int(ys.min()), int(ys.max())

        # Product body upper-middle 78% (strictly above ground contact shadow apron)
        y_core_end = y0 + int(0.78 * (y1 - y0))
        x_core0 = x0 + int(0.12 * (x1 - x0))
        x_core1 = x1 - int(0.12 * (x1 - x0))
        core = arr[y0:y_core_end, x_core0:x_core1]
        core_fg = core[np.any(core < 254, axis=2)]
        p95 = np.percentile(core_fg, 95, axis=0) if len(core_fg) > 0 else np.array([255, 255, 255])
        clipped_pct = float(np.mean(np.all(core_fg >= 255, axis=1)) * 100.0) if len(core_fg) > 0 else 0.0

        # Check soft ground shadow presence below product body
        bottom_zone = arr[y_core_end:y1 + 1, x0:x1 + 1]
        shadow_pixels = np.sum((bottom_zone.mean(axis=2) >= 180) & (bottom_zone.mean(axis=2) <= 252))
        shadow_ok = shadow_pixels > 1000

        gray_core = cv2.cvtColor(core, cv2.COLOR_RGB2GRAY)
        lap_var = float(cv2.Laplacian(gray_core, cv2.CV_64F).var())

        size_ok = (w == 2000 and h == 2000 and mode == 'RGB')
        # White paper/film on product should render crisp white (>= 236) and outer border pure white (255,255,255)
        bg_white_ok = bool(np.all(border_min == 255))
        tone_ok = bool(np.mean(p95) >= 236.0)
        item_ok = size_ok and bg_white_ok and tone_ok and shadow_ok
        if not item_ok:
            ok_all = False

        print(
            f"[{'PASS' if item_ok else 'FAIL'}] {fname:34s} | {w}x{h} {mode} | "
            f"bg_min={tuple(int(x) for x in border_min)} | "
            f"label_p95=({p95[0]:.0f},{p95[1]:.0f},{p95[2]:.0f}) clip255={clipped_pct:.2f}% | "
            f"shadow_px={shadow_pixels} | bbox=({x1-x0}x{y1-y0}) lap_var={lap_var:6.1f}"
        )
    return ok_all

if __name__ == '__main__':
    ok1 = check_exif_clean()
    ok2 = check_flat_labels()
    ok3 = check_studio_renders()
    if not (ok1 and ok2 and ok3):
        sys.exit(1)
    print('\nALL IMAGE CHECKS PASSED!')
