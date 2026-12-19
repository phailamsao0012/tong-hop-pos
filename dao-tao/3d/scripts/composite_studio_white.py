import os
import numpy as np
from PIL import Image

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
_default_raw = '/Users/namdepchai/.gemini/antigravity/brain/1dd79034-ee47-4e5d-8947-b68eebbccb15/scratch/raw_renders'
if not os.path.isdir(_default_raw):
    _default_raw = '/Users/namdepchai/.gemini/antigravity/brain/7bb6d3bc-8c1c-4e67-9fce-0cc613200160/scratch/raw_renders'
raw_dir = os.environ.get('RAW_RENDERS_DIR', _default_raw)
out_dir = os.path.abspath(os.path.join(SCRIPT_DIR, '..', 'anh-studio'))
os.makedirs(out_dir, exist_ok=True)

def srgb_to_linear(s):
    return np.where(s <= 0.04045, s / 12.92, ((s + 0.055) / 1.055) ** 2.4)

def linear_to_srgb(l):
    l = np.clip(l, 0.0, 1.0)
    return np.where(l <= 0.0031308, l * 12.92, 1.055 * (l ** (1.0 / 2.4)) - 0.055)

# Pure linear camera exposure multiplier (+0.55 EV) so sRGB ~246 white paperboard renders at ~245-247
# (crisp studio white, neither gray nor clipped 255) and brand colors match ground-truth labels (K12)
LINEAR_EXPOSURE = 1.46

for fname in sorted(os.listdir(raw_dir)):
    if not fname.endswith('.png'):
        continue
    im = Image.open(os.path.join(raw_dir, fname)).convert('RGBA')
    arr = np.array(im, dtype=np.float32) / 255.0
    alpha = arr[:, :, 3:4]

    # Unpremultiply straight RGBA where alpha > 0, apply exact linear exposure, and composite over pure linear white (1.0)
    lin_rgb = srgb_to_linear(arr[:, :, :3])
    # Soft highlight rolloff above 0.94 linear so specular glints never hard-clip text
    lin_exposed = lin_rgb * LINEAR_EXPOSURE
    lin_exposed = np.where(lin_exposed > 0.92, 0.92 + 0.08 * np.tanh((lin_exposed - 0.92) / 0.08), lin_exposed)

    # Composite in linear space over pure white backdrop (1.0), keeping natural soft ground shadow (where rgb~0, alpha=shadow)
    # Note: in Blender transparent RGBA output, arr[:,:,:3] is straight color (shadow has rgb=0, product has rgb>0)
    lin_comp = lin_exposed * alpha + 1.0 * (1.0 - alpha)
    srgb_comp = linear_to_srgb(lin_comp)
    rgb_u8 = np.clip(np.round(srgb_comp * 255.0), 0, 255).astype(np.uint8)

    out_p = os.path.join(out_dir, fname)
    Image.fromarray(rgb_u8, mode='RGB').save(out_p, format='PNG', optimize=True)
    sz = os.path.getsize(out_p) / 1024.0
    prod_mask = arr[:, :, 3] > 0.98
    p95 = np.percentile(rgb_u8[prod_mask], 95, axis=0)
    print(f'Saved anh-studio/{fname:34s} ({rgb_u8.shape[1]}x{rgb_u8.shape[0]}, {sz:6.1f} KB, paper_p95={np.round(p95,0)})')
