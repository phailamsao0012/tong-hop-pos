import os
import sys
import cv2
import numpy as np
from PIL import Image

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from label_utils import (
    warp_quad,
    flatten_paper_illumination,
    gentle_optical_sharpen,
)

repo_3d = '/Users/namdepchai/Downloads/tong-hop-pos-dao-tao/dao-tao/3d'
anh_goc = os.path.join(repo_3d, 'anh-goc')
nhan_phang = os.path.join(repo_3d, 'nhan-phang')

def load_rgb(rel_path: str) -> np.ndarray:
    return np.array(Image.open(os.path.join(anh_goc, rel_path)).convert('RGB'))

def save_png(arr: np.ndarray, out_path: str):
    os.makedirs(os.path.dirname(out_path), exist_ok=True)
    Image.fromarray(arr).save(out_path, format='PNG', optimize=True)
    sz = os.path.getsize(out_path) / 1024.0
    print(f'Saved {os.path.relpath(out_path, repo_3d)} ({arr.shape[1]}x{arr.shape[0]}, {sz:.1f} KB)')

def make_plain_face(w: int, h: int, rgb=(246, 248, 245)) -> np.ndarray:
    arr = np.empty((h, w, 3), dtype=np.uint8)
    arr[:, :, 0] = rgb[0]
    arr[:, :, 1] = rgb[1]
    arr[:, :, 2] = rgb[2]
    return arr

def warp_coons_patch(img_rgb: np.ndarray, top_pts, right_pts, bottom_pts, left_pts, out_w: int, out_h: int) -> np.ndarray:
    """
    Smooth Coons-patch remap from 4 boundary polylines:
      top_pts:    left -> right  (N points)
      bottom_pts: left -> right  (N points)
      left_pts:   top  -> bottom (M points, endpoints match top_pts[0], bottom_pts[0])
      right_pts:  top  -> bottom (M points, endpoints match top_pts[-1], bottom_pts[-1])
    Maps bowed soft-pouch boundaries cleanly to a rectangle without distorting interior text.
    """
    u = np.linspace(0.0, 1.0, out_w, dtype=np.float32)
    v = np.linspace(0.0, 1.0, out_h, dtype=np.float32)

    def interp_curve(pts, t):
        pts = np.asarray(pts, dtype=np.float32)
        ts = np.linspace(0.0, 1.0, len(pts), dtype=np.float32)
        x = np.interp(t, ts, pts[:, 0])
        y = np.interp(t, ts, pts[:, 1])
        return np.stack([x, y], axis=-1)  # (len(t), 2)

    C_top = interp_curve(top_pts, u)       # (W, 2)
    C_bot = interp_curve(bottom_pts, u)    # (W, 2)
    C_left = interp_curve(left_pts, v)     # (H, 2)
    C_right = interp_curve(right_pts, v)   # (H, 2)

    P00 = C_top[0]
    P10 = C_top[-1]
    P01 = C_bot[0]
    P11 = C_bot[-1]

    U, V = np.meshgrid(u, v)  # (H, W)
    # Coons bilinear blend
    Lc = (1.0 - V)[:, :, None] * C_top[None, :, :] + V[:, :, None] * C_bot[None, :, :]
    Ld = (1.0 - U)[:, :, None] * C_left[:, None, :] + U[:, :, None] * C_right[:, None, :]
    B = (
        (1.0 - U) * (1.0 - V)
    )[:, :, None] * P00 + (
        U * (1.0 - V)
    )[:, :, None] * P10 + (
        (1.0 - U) * V
    )[:, :, None] * P01 + (
        U * V
    )[:, :, None] * P11

    grid = Lc + Ld - B
    map_x = grid[:, :, 0].astype(np.float32)
    map_y = grid[:, :, 1].astype(np.float32)
    return cv2.remap(img_rgb, map_x, map_y, interpolation=cv2.INTER_LANCZOS4, borderMode=cv2.BORDER_REPLICATE)


def extract_oxytetra_front(photo: np.ndarray) -> np.ndarray:
    # Front photographed from the same KLT 500g print batch as the top and left faces.
    def paper_mask(rgb):
        lum = rgb.mean(axis=2)
        return (
            (lum > 162.0)
            & (lum < 252.0)
            & ((rgb[:, :, 0] - rgb[:, :, 1]) < 38.0)
            & ((rgb[:, :, 2] - rgb[:, :, 0]) < 25.0)
            & (np.ptp(rgb, axis=2) < 42.0)
        )

    front = warp_quad(photo, [(3574.0, 1983.0), (5028.0, 2000.0), (4926.5, 3926.0), (3594.5, 3828.0)], 1438, 2048)
    front = flatten_paper_illumination(front, target_white=(245.0, 247.0, 250.0), white_mask_fn=paper_mask, poly_order=2)
    return gentle_optical_sharpen(front, amount=0.22, sigma=0.85)


def balance_oxytetra_front(front: np.ndarray) -> np.ndarray:
    # Interpolate the photographed white reference down the face to remove the
    # vertical light falloff. Apply the same tonal correction across each row.
    rows = np.linspace(0, 1, front.shape[0], dtype=np.float32)
    reference_rows = [0, .23, .36, .46, .51, .55, .59, .62, .65, .71, .83, 1]
    paper_rgb = np.array([
        (245, 248, 252), (246, 247, 249), (244, 246, 248), (247, 250, 252),
        (250, 253, 255), (247, 242, 251), (227, 205, 215), (211, 182, 189),
        (205, 172, 178), (203, 169, 176), (198, 164, 175), (188, 155, 170),
    ])
    paper = np.column_stack([np.interp(rows, reference_rows, channel) for channel in paper_rgb.T])[:, None, :]
    rgb = front.astype(np.float32)
    target_white = 246.0
    # Keep a monotonic highlight shoulder above paper white to retain bright detail.
    balanced = np.where(
        rgb <= paper,
        rgb * target_white / paper,
        target_white + (rgb - paper) * (255.0 - target_white) / np.maximum(255.0 - paper, 1.0),
    )

    # Restore green in the blue-to-green balance, with a stronger correction
    # near the base. Neutral colors are unchanged by this channel mix.
    green_mix = np.interp(rows, [0, .13, .22, .42, .58, .75, 1], [.02, .04, .21, .21, .22, .34, .34])
    balanced[:, :, 1] += green_mix[:, None] * (balanced[:, :, 2] - balanced[:, :, 1])
    midtone_offset = np.interp(rows, [0, .19, .26, .29, .37, .43, 1], [0, 0, 6, 6, -5, 0, 0])
    midtone_weight = balanced * (255.0 - balanced) / (127.5 ** 2)
    balanced += midtone_offset[:, None, None] * midtone_weight
    return np.clip(np.rint(balanced), 0, 255).astype(np.uint8)


if sys.argv[1:] == ['--oxytetra-front-only']:
    front = extract_oxytetra_front(load_rgb('sp05-oxytetra-50/hop-mat-truoc-lo-500g.jpg'))
    save_png(balance_oxytetra_front(front), os.path.join(nhan_phang, 'sp05-oxytetra-50/truoc.png'))
    sys.exit(0)


# ==============================================================================
# 1. sp01-gentadox — GENTADOX (Hop giay 500g)
# ==============================================================================
print('--- Extracting sp01-gentadox ---')
g1 = load_rgb('sp01-gentadox/mat-truoc-1.jpg')
g2 = load_rgb('sp01-gentadox/mat-phai-2.jpg')
g3 = load_rgb('sp01-gentadox/mat-trai-3.jpg')

g_truoc = warp_quad(g1, [(1658, 696), (2966, 692), (2944, 2478), (1678, 2474)], 1480, 2048)
g_truoc = flatten_paper_illumination(g_truoc, target_white=(246.0, 248.0, 245.0), poly_order=2)
g_truoc = gentle_optical_sharpen(g_truoc, amount=0.22, sigma=0.85)
save_png(g_truoc, os.path.join(nhan_phang, 'sp01-gentadox/truoc.png'))

g_phai = warp_quad(g2, [(1330, 376), (3108, 380), (3082, 2966), (1310, 2952)], 1406, 2048)
g_phai = flatten_paper_illumination(g_phai, target_white=(246.0, 248.0, 245.0), poly_order=2)
g_phai = gentle_optical_sharpen(g_phai, amount=0.20, sigma=0.85)
save_png(g_phai, os.path.join(nhan_phang, 'sp01-gentadox/phai.png'))

g_trai = warp_quad(g3, [(1384, 566), (2944, 574), (2916, 2848), (1382, 2844)], 1406, 2048)
g_trai = flatten_paper_illumination(g_trai, target_white=(246.0, 248.0, 245.0), poly_order=2)
g_trai = gentle_optical_sharpen(g_trai, amount=0.20, sigma=0.85)
save_png(g_trai, os.path.join(nhan_phang, 'sp01-gentadox/trai.png'))

g_tren = warp_quad(g1, [(1742, 378), (2878, 374), (2966, 686), (1658, 690)], 2048, 1946)
# Match green gradient exposure along top/bottom smoothly so overhead haze is neutralized
top_strip_ref = g_truoc[25:95, :, :].astype(np.float32).mean(axis=(0, 1))
# Row-wise smooth haze removal (back edge of top lid had slightly more softbox reflection than front edge)
h_tr, w_tr, _ = g_tren.shape
v_prof = np.linspace(1.0, 0.0, h_tr, dtype=np.float32).reshape(h_tr, 1, 1)
g_tren_f = g_tren.astype(np.float32)
# Subtract subtle overhead veil at back (top of image) and match front edge gain
g_tren_f = np.clip((g_tren_f - v_prof * 24.0) * 1.06, 0, 255)
bot_strip_tren = g_tren_f[-80:, :, :].mean(axis=(0, 1))
gain_tren = np.clip(top_strip_ref / np.maximum(bot_strip_tren, 1.0), 0.75, 1.15)
g_tren = np.clip(g_tren_f * gain_tren.reshape(1, 1, 3), 0, 255).astype(np.uint8)
g_tren = gentle_optical_sharpen(g_tren, amount=0.26, sigma=0.95)
save_png(g_tren, os.path.join(nhan_phang, 'sp01-gentadox/tren.png'))

save_png(make_plain_face(1480, 2048, (246, 248, 245)), os.path.join(nhan_phang, 'sp01-gentadox/sau.png'))
save_png(make_plain_face(2048, 1946, (246, 248, 245)), os.path.join(nhan_phang, 'sp01-gentadox/duoi.png'))


# ==============================================================================
# 2. sp05-oxytetra-50 — OXYTETRA 50 (Hop giay 500g & Goi mang nhom 100g)
# ==============================================================================
print('--- Extracting sp05-oxytetra-50 ---')
oxy_dsc = load_rgb('sp05-oxytetra-50/hop-mat-truoc-dsc01495.jpg')
oxy_combo = load_rgb('sp05-oxytetra-50/hop-mat-truoc-lo-500g.jpg')
oxy_34 = load_rgb('sp05-oxytetra-50/hop-nghieng-34-oxytera.jpg')
oxy_goi_src = load_rgb('sp05-oxytetra-50/goi-100g-mat-truoc.jpg')

# Retain the old front calibration as the reference for the existing lid extraction.
o_truoc = extract_oxytetra_front(oxy_combo)
save_png(balance_oxytetra_front(o_truoc), os.path.join(nhan_phang, 'sp05-oxytetra-50/truoc.png'))

# Top lid from oxy_34: tighten left & top edges so zero white side edge or pink backdrop enters!
o_tren_raw = warp_quad(oxy_34, [(1812, 756), (3296, 378), (4324, 1022), (2576, 1444)], 2048, 1961)
# Remove pink backdrop bounce from royal-blue top lid:
# In neutral DSC01495 royal blue, R is ~0.24*B and G is ~0.48*B (for dark/mid royal blue), while white text has R~G~B.
# Fit smooth 2D additive/multiplicative pink cast from back-left (top-left of o_tren_raw) to front-right:
ht, wt, _ = o_tren_raw.shape
ot_f = o_tren_raw.astype(np.float32)
# Measure excess Red & deficit Green on the blue background (exclude white text & yellow QR stamp)
is_blue_bg = (ot_f[:, :, 2] > 110.0) & (ot_f[:, :, 1] < 165.0) & ((ot_f[:, :, 2] - ot_f[:, :, 1]) > 30.0)
# Reference neutral blue ratio from top of o_truoc (neutral DSC01495):
otruoc_top = o_truoc[60:320, :, :].astype(np.float32)
ref_blue_mask = (otruoc_top[:, :, 2] > 110.0) & (otruoc_top[:, :, 1] < 165.0) & ((otruoc_top[:, :, 2] - otruoc_top[:, :, 1]) > 30.0)
ref_r_over_b = np.median(otruoc_top[:, :, 0][ref_blue_mask] / otruoc_top[:, :, 2][ref_blue_mask])
ref_g_over_b = np.median(otruoc_top[:, :, 1][ref_blue_mask] / otruoc_top[:, :, 2][ref_blue_mask])

ys_b, xs_b = np.where(is_blue_bg)
step_b = max(1, len(xs_b) // 10000)
xb = xs_b[::step_b].astype(np.float64) / wt - 0.5
yb = ys_b[::step_b].astype(np.float64) / ht - 0.5
Ab = np.column_stack([np.ones_like(xb), xb, yb, xb*xb, xb*yb, yb*yb])
gxb, gyb = np.meshgrid(np.linspace(-0.5, 0.5, wt), np.linspace(-0.5, 0.5, ht))
Ab_full = np.column_stack([np.ones(wt*ht), gxb.ravel(), gyb.ravel(), (gxb*gxb).ravel(), (gxb*gyb).ravel(), (gyb*gyb).ravel()])

# Smooth ratio field of actual R/B and G/B on blue background -> correct R and G smoothly while keeping white text neutral!
cur_r_ratio = (ot_f[ys_b[::step_b], xs_b[::step_b], 0] / ot_f[ys_b[::step_b], xs_b[::step_b], 2]).astype(np.float64)
cur_g_ratio = (ot_f[ys_b[::step_b], xs_b[::step_b], 1] / ot_f[ys_b[::step_b], xs_b[::step_b], 2]).astype(np.float64)
coef_r, _, _, _ = np.linalg.lstsq(Ab, cur_r_ratio, rcond=None)
coef_g, _, _, _ = np.linalg.lstsq(Ab, cur_g_ratio, rcond=None)
field_r = np.clip((Ab_full @ coef_r).reshape(ht, wt).astype(np.float32), 0.15, 1.5)
field_g = np.clip((Ab_full @ coef_g).reshape(ht, wt).astype(np.float32), 0.20, 1.5)

# Blend correction proportionally to "blueness" (B - G), so white letters (R~G~B) and yellow QR stay pure white/gold!
blue_weight = np.clip((ot_f[:, :, 2] - np.minimum(ot_f[:, :, 0], ot_f[:, :, 1])) / 75.0, 0.0, 1.0)
# Also remove global pink cast on white letters at top of lid
ot_corr = ot_f.copy()
ot_corr[:, :, 0] = ot_f[:, :, 0] * (1.0 - blue_weight) * 0.94 + (ot_f[:, :, 2] * ref_r_over_b) * blue_weight
ot_corr[:, :, 1] = ot_f[:, :, 1] * (1.0 - blue_weight) * 1.03 + (ot_f[:, :, 2] * ref_g_over_b) * blue_weight
o_tren = np.clip(ot_corr, 0, 255).astype(np.uint8)
o_tren = gentle_optical_sharpen(o_tren, amount=0.25, sigma=0.9)
save_png(o_tren, os.path.join(nhan_phang, 'sp05-oxytetra-50/tren.png'))

# Left face from oxy_34: full height including entire bottom blue footer ("Hotline: 0968 68 1302")!
o_trai_raw = warp_quad(oxy_34, [(1762, 756), (2554, 1462), (2694, 3812), (1948, 2940)], 1378, 2048)
# True 2D white-balance illumination normalization on pink-lit white paperboard pixels:
# On o_trai_raw, white paperboard pixels have R > 180 and R > B (whereas blue header bars have B > R + 25,
# dark text has R < 155, and gold GMP seal is in top-right x>1050, y<320).
def oxy_raw_paper_mask(im_f):
    h_l, w_l, _ = im_f.shape
    yy, xx = np.meshgrid(np.arange(h_l), np.arange(w_l), indexing='ij')
    not_seal = ~((xx > int(0.74 * w_l)) & (yy < int(0.18 * h_l)))
    is_paper = (im_f[:, :, 0] > 182.0) & ((im_f[:, :, 0] - im_f[:, :, 2]) > -8.0) & (im_f[:, :, 1] > 125.0)
    return is_paper & not_seal

hl, wl, _ = o_trai_raw.shape
ol_f = o_trai_raw.astype(np.float32)
pmask = oxy_raw_paper_mask(ol_f)
ys_p, xs_p = np.where(pmask)
step_p = max(1, len(xs_p) // 12000)
xp = xs_p[::step_p].astype(np.float64) / wl - 0.5
yp = ys_p[::step_p].astype(np.float64) / hl - 0.5
Ap = np.column_stack([np.ones_like(xp), xp, yp, xp*xp, xp*yp, yp*yp])
gxl, gyl = np.meshgrid(np.linspace(-0.5, 0.5, wl), np.linspace(-0.5, 0.5, hl))
Ap_full = np.column_stack([np.ones(wl*hl), gxl.ravel(), gyl.ravel(), (gxl*gxl).ravel(), (gxl*gyl).ravel(), (gyl*gyl).ravel()])

target_w_oxy = (245.0, 247.0, 250.0)
ol_corr = np.empty_like(ol_f)
for c in range(3):
    vals = ol_f[ys_p[::step_p], xs_p[::step_p], c].astype(np.float64)
    coef, _, _, _ = np.linalg.lstsq(Ap, vals, rcond=None)
    illum = np.clip((Ap_full @ coef).reshape(hl, wl).astype(np.float32), 80.0, 255.0)
    gain = np.clip(target_w_oxy[c] / illum, 0.70, 1.85)
    ol_corr[:, :, c] = np.clip(ol_f[:, :, c] * gain, 0.0, 255.0)

o_trai = np.round(ol_corr).astype(np.uint8)
o_trai = gentle_optical_sharpen(o_trai, amount=0.26, sigma=0.9)
save_png(o_trai, os.path.join(nhan_phang, 'sp05-oxytetra-50/trai.png'))

save_png(make_plain_face(1378, 2048, (245, 247, 250)), os.path.join(nhan_phang, 'sp05-oxytetra-50/phai.png'))
save_png(make_plain_face(1438, 2048, (245, 247, 250)), os.path.join(nhan_phang, 'sp05-oxytetra-50/sau.png'))
save_png(make_plain_face(2048, 1961, (245, 247, 250)), os.path.join(nhan_phang, 'sp05-oxytetra-50/duoi.png'))

# Sachet 100g front (trim tiny 12px dark top-right corner!) & back
o_goi_truoc = warp_quad(oxy_goi_src, [(618, 1012), (3206, 862), (3395, 4390), (758, 4465)], 1556, 2048)
o_goi_truoc = flatten_paper_illumination(o_goi_truoc, target_white=(244.0, 246.0, 249.0), poly_order=2)
o_goi_truoc = gentle_optical_sharpen(o_goi_truoc, amount=0.20, sigma=0.85)
save_png(o_goi_truoc, os.path.join(nhan_phang, 'sp05-oxytetra-50/goi-truoc.png'))

save_png(make_plain_face(1556, 2048, (244, 246, 249)), os.path.join(nhan_phang, 'sp05-oxytetra-50/goi-sau.png'))


# ==============================================================================
# 3. sp12-bo-dam-dac — BO DAM DAC (Tui mang ghep in tran 1KG)
#    Coons-patch boundary curve unwrap -> ZERO cardboard slivers on bowed edges!
# ==============================================================================
print('--- Extracting sp12-bo-dam-dac ---')
bdd_f_src = load_rgb('sp12-bo-dam-dac/tui-in-tran-mat-truoc.jpg')
bdd_b_src = load_rgb('sp12-bo-dam-dac/tui-in-tran-mat-sau.jpg')

# Exact boundary curves measured from bdd_front_fine.jpg (inset ~5px inside physical bag edge)
bdd_f_top = [(754, 100), (1020, 103), (1290, 106), (1560, 103), (1828, 99)]
bdd_f_bot = [(746, 1618), (1020, 1614), (1295, 1616), (1575, 1622), (1848, 1624)]
bdd_f_left = [(754, 100), (767, 450), (768, 860), (760, 1250), (746, 1618)]
bdd_f_right = [(1828, 99), (1832, 450), (1838, 860), (1846, 1250), (1848, 1624)]

bdd_truoc = warp_coons_patch(bdd_f_src, bdd_f_top, bdd_f_right, bdd_f_bot, bdd_f_left, 1474, 2048)
bdd_truoc = flatten_paper_illumination(bdd_truoc, target_white=(245.0, 246.0, 246.0), poly_order=2)
bdd_truoc = gentle_optical_sharpen(bdd_truoc, amount=0.28, sigma=0.9)
save_png(bdd_truoc, os.path.join(nhan_phang, 'sp12-bo-dam-dac/truoc.png'))

# Exact boundary curves measured from bdd_back_fine.jpg (inset ~5px inside physical bag edge)
bdd_b_top = [(744, 83), (1010, 91), (1280, 94), (1550, 92), (1812, 90)]
bdd_b_bot = [(708, 1600), (985, 1604), (1265, 1610), (1545, 1618), (1816, 1622)]
bdd_b_left = [(744, 83), (754, 430), (736, 850), (722, 1230), (708, 1600)]
bdd_b_right = [(1812, 90), (1792, 430), (1794, 850), (1806, 1230), (1816, 1622)]

bdd_sau = warp_coons_patch(bdd_b_src, bdd_b_top, bdd_b_right, bdd_b_bot, bdd_b_left, 1474, 2048)
bdd_sau = flatten_paper_illumination(bdd_sau, target_white=(245.0, 246.0, 246.0), poly_order=2)
bdd_sau = gentle_optical_sharpen(bdd_sau, amount=0.28, sigma=0.9)
save_png(bdd_sau, os.path.join(nhan_phang, 'sp12-bo-dam-dac/sau.png'))
