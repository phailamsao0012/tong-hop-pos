import os
import cv2
import numpy as np
from PIL import Image

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
NEW_RAW_DIR = os.environ.get(
    'RAW_RENDERS_DIR',
    '/Users/namdepchai/.gemini/antigravity/brain/e778e39c-919d-47f2-b545-f9422821b35c/scratch/raw_renders',
)
PREV_RAW_DIR = '/Users/namdepchai/.gemini/antigravity/brain/7bb6d3bc-8c1c-4e67-9fce-0cc613200160/scratch/raw_renders'
ONLY_FILES = [x.strip() for x in os.environ.get('ONLY_FILES', '').split(',') if x.strip()]
OUT_DIR = os.path.abspath(os.path.join(SCRIPT_DIR, '..', 'anh-studio'))
os.makedirs(OUT_DIR, exist_ok=True)


def srgb_to_linear(s):
    return np.where(s <= 0.04045, s / 12.92, ((s + 0.055) / 1.055) ** 2.4)


def linear_to_srgb(l):
    l = np.clip(l, 0.0, 1.0)
    return np.where(l <= 0.0031308, l * 12.92, 1.055 * (l ** (1.0 / 2.4)) - 0.055)


# Pure linear camera exposure multiplier (+0.55 EV) so sRGB ~246 white paperboard renders at ~245-248
# (crisp studio white, neither gray nor clipped 255) and brand colors match ground-truth labels (K12)
LINEAR_EXPOSURE = 1.46

all_names = set()
if ONLY_FILES:
    all_names.update(ONLY_FILES)
else:
    if os.path.isdir(PREV_RAW_DIR):
        all_names.update(f for f in os.listdir(PREV_RAW_DIR) if f.endswith('.png'))
    if os.path.isdir(NEW_RAW_DIR):
        all_names.update(f for f in os.listdir(NEW_RAW_DIR) if f.endswith('.png'))

yy, xx = np.mgrid[0:2000, 0:2000].astype(np.float32)

for fname in sorted(all_names):
    cand_new = os.path.join(NEW_RAW_DIR, fname)
    raw_path = cand_new if os.path.exists(cand_new) else os.path.join(PREV_RAW_DIR, fname)

    im = Image.open(raw_path).convert('RGBA')
    arr = np.array(im, dtype=np.float32) / 255.0
    rgb = arr[:, :, :3]
    alpha = arr[:, :, 3]

    # Separate opaque/anti-aliased product silhouette from shadow-catcher ground plane (where rgb == 0)
    prod_core = alpha > 0.92
    prod_edge_or_body = (alpha > 0.85) | (np.max(rgb, axis=2) > 0.015)
    kernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (5, 5))
    prod_protect = cv2.dilate(prod_edge_or_body.astype(np.uint8), kernel, iterations=1) > 0

    ys, xs = np.where(prod_core)
    px0, px1 = float(xs.min()), float(xs.max())
    py0, py1 = float(ys.min()), float(ys.max())
    pw, ph = px1 - px0, py1 - py0

    # Restrict prod_protect strictly within product bounding box (+12px AA margin) so stray shadow-catcher noise pixels near canvas edges are never protected
    in_prod_bbox = (xx >= px0 - 12) & (xx <= px1 + 12) & (yy >= py0 - 12) & (yy <= py1 + 12)
    prod_protect = prod_protect & in_prod_bbox

    # Elliptical studio-sweep shadow falloff centered at product contact footprint,
    # guaranteed to reach 0.0 at least 70 px inside all 4 canvas borders -> pure #FFFFFF (255,255,255) background
    MARGIN = 70.0
    cx = 0.5 * (px0 + px1)
    cy = py1 - 0.06 * ph
    rx = max(40.0, min(0.78 * pw, cx - MARGIN, 2000.0 - MARGIN - cx))
    ry_down = max(30.0, min(0.34 * ph, 2000.0 - MARGIN - cy))
    ry_up = max(40.0, min(0.50 * ph, cy - MARGIN))

    dx = (xx - cx) / rx
    dy = np.where(yy >= cy, (yy - cy) / ry_down, (cy - yy) / ry_up)
    r = np.sqrt(dx * dx + dy * dy)
    t = np.clip((r - 0.28) / 0.72, 0.0, 1.0)
    shadow_weight = 1.0 - (t * t * (3.0 - 2.0 * t))

    # Subtract faint uniform sky-occlusion bias (~0.03) on shadow catcher so flat sweep around shadow is pure white
    shadow_alpha = np.clip((alpha - 0.03) / 0.97, 0.0, 1.0) * shadow_weight
    eff_alpha = np.where(prod_protect, alpha, shadow_alpha)[:, :, None]

    lin_rgb = srgb_to_linear(rgb)
    lin_exposed = lin_rgb * LINEAR_EXPOSURE
    lin_exposed = np.where(
        lin_exposed > 0.92,
        0.92 + 0.08 * np.tanh((lin_exposed - 0.92) / 0.08),
        lin_exposed,
    )

    lin_comp = lin_exposed * eff_alpha + 1.0 * (1.0 - eff_alpha)
    srgb_comp = linear_to_srgb(lin_comp)
    rgb_u8 = np.clip(np.round(srgb_comp * 255.0), 0, 255).astype(np.uint8)

    out_p = os.path.join(OUT_DIR, fname)
    Image.fromarray(rgb_u8).save(out_p, format='PNG', compress_level=6)
    sz = os.path.getsize(out_p) / 1024.0
    p95 = np.percentile(rgb_u8[prod_core], 95, axis=0)
    bmin = min(
        int(rgb_u8[:25, :, :].min()),
        int(rgb_u8[-25:, :, :].min()),
        int(rgb_u8[:, :25, :].min()),
        int(rgb_u8[:, -25:, :].min()),
    )
    print(f'Saved anh-studio/{fname:34s} ({rgb_u8.shape[1]}x{rgb_u8.shape[0]}, {sz:6.1f} KB, border_min={bmin}, paper_p95={np.round(p95,0)})')
