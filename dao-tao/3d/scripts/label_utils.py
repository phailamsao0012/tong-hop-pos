import cv2
import numpy as np
from PIL import Image

def warp_quad(img_rgb: np.ndarray, quad_pts, out_w: int, out_h: int) -> np.ndarray:
    """Perspective warp [TL, TR, BR, BL] to (out_w, out_h) with Lanczos4."""
    src = np.array(quad_pts, dtype=np.float32)
    dst = np.array([
        [0, 0],
        [out_w - 1, 0],
        [out_w - 1, out_h - 1],
        [0, out_h - 1],
    ], dtype=np.float32)
    M = cv2.getPerspectiveTransform(src, dst)
    warped = cv2.warpPerspective(
        img_rgb, M, (out_w, out_h),
        flags=cv2.INTER_LANCZOS4,
        borderMode=cv2.BORDER_REPLICATE
    )
    return warped

def flatten_paper_illumination(
    img_rgb: np.ndarray,
    target_white=(246.0, 248.0, 246.0),
    white_mask_fn=None,
    poly_order: int = 2
) -> np.ndarray:
    """
    Fit a smooth 2D polynomial illumination surface exclusively on neutral white background
    pixels so shadows/vignetting/color-casts are gently removed without touching text strokes
    or hallucinating any detail.
    """
    img_f = img_rgb.astype(np.float32)
    h, w, _ = img_f.shape
    if white_mask_fn is not None:
        mask = white_mask_fn(img_f)
    else:
        mx = np.max(img_f, axis=2)
        mn = np.min(img_f, axis=2)
        lum = np.mean(img_f, axis=2)
        # Neutral bright paper pixels (not saturated, reasonably bright, not specular clipped)
        mask = (lum > 165.0) & (lum < 252.0) & ((mx - mn) < 32.0)

    ys, xs = np.where(mask)
    if len(xs) < 500:
        return img_rgb

    # Subsample evenly for fast, stable polynomial regression
    step = max(1, len(xs) // 12000)
    xs_s = xs[::step].astype(np.float64) / w - 0.5
    ys_s = ys[::step].astype(np.float64) / h - 0.5

    def build_design(x, y):
        if poly_order == 1:
            return np.column_stack([np.ones_like(x), x, y])
        return np.column_stack([np.ones_like(x), x, y, x * x, x * y, y * y])

    A = build_design(xs_s, ys_s)
    gx, gy = np.meshgrid(
        np.linspace(-0.5, 0.5, w, dtype=np.float64),
        np.linspace(-0.5, 0.5, h, dtype=np.float64),
    )
    A_full = build_design(gx.ravel(), gy.ravel())

    out = np.empty_like(img_f)
    for c in range(3):
        vals = img_f[ys[::step], xs[::step], c].astype(np.float64)
        coef, _, _, _ = np.linalg.lstsq(A, vals, rcond=None)
        illum = (A_full @ coef).reshape(h, w).astype(np.float32)
        illum = np.clip(illum, 90.0, 255.0)
        gain = float(target_white[c]) / illum
        # Clamp gain conservatively so dark ink / saturated graphics never clip unnaturally
        gain = np.clip(gain, 0.85, 1.32)
        out[:, :, c] = np.clip(img_f[:, :, c] * gain, 0.0, 255.0)

    return np.round(out).astype(np.uint8)

def gentle_optical_sharpen(img_rgb: np.ndarray, amount: float = 0.25, sigma: float = 0.9) -> np.ndarray:
    """Classical mild unsharp mask (non-AI) for crisp print typography."""
    f = img_rgb.astype(np.float32)
    blur = cv2.GaussianBlur(f, (0, 0), sigmaX=sigma, sigmaY=sigma)
    sharp = np.clip(f + amount * (f - blur), 0.0, 255.0)
    return np.round(sharp).astype(np.uint8)

def fit_linear_color_matrix(src_rgb: np.ndarray, ref_rgb: np.ndarray) -> np.ndarray:
    """
    Fit a 3x4 affine RGB color-calibration matrix mapping src_rgb -> ref_rgb
    (both aligned to the same label face, blurred slightly to ignore subpixel registration).
    """
    s = cv2.GaussianBlur(cv2.resize(src_rgb, (256, 360), interpolation=cv2.INTER_AREA), (9, 9), 2.5).astype(np.float64)
    r = cv2.GaussianBlur(cv2.resize(ref_rgb, (256, 360), interpolation=cv2.INTER_AREA), (9, 9), 2.5).astype(np.float64)
    X = np.column_stack([s.reshape(-1, 3), np.ones((s.shape[0] * s.shape[1], 1))])
    Y = r.reshape(-1, 3)
    M, _, _, _ = np.linalg.lstsq(X, Y, rcond=None)  # 4x3
    return M

def apply_color_matrix(img_rgb: np.ndarray, M: np.ndarray) -> np.ndarray:
    h, w, _ = img_rgb.shape
    X = np.column_stack([img_rgb.reshape(-1, 3).astype(np.float64), np.ones((h * w, 1))])
    Y = np.clip(X @ M, 0.0, 255.0)
    return np.round(Y.reshape(h, w, 3)).astype(np.uint8)
