import os
import cv2
import numpy as np
from PIL import Image

repo_3d = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
nhan_phang = os.path.join(repo_3d, 'nhan-phang')
pbr_dir = os.environ.get('PBR_DIR', '/Users/namdepchai/.gemini/antigravity/brain/e778e39c-919d-47f2-b545-f9422821b35c/scratch/pbr_maps')
os.makedirs(pbr_dir, exist_ok=True)

def height_to_normal(height_map: np.ndarray, strength: float = 1.0) -> np.ndarray:
    """Convert float32 height map [0..1] into tangent-space OpenGL normal map uint8 RGB."""
    height_map = np.asarray(height_map, dtype=np.float32)
    dx = cv2.Sobel(height_map, cv2.CV_32F, 1, 0, ksize=3) * (strength / 8.0)
    dy = cv2.Sobel(height_map, cv2.CV_32F, 0, 1, ksize=3) * (strength / 8.0)
    nx = -dx
    ny = dy  # OpenGL +Y up (glTF tangent normal convention: +X right, +Y up, +Z out)
    nz = np.ones_like(height_map, dtype=np.float32)
    norm = np.sqrt(nx * nx + ny * ny + nz * nz)
    nx /= norm
    ny /= norm
    nz /= norm
    rgb = np.stack([(nx * 0.5 + 0.5) * 255.0, (ny * 0.5 + 0.5) * 255.0, (nz * 0.5 + 0.5) * 255.0], axis=-1)
    return np.clip(np.round(rgb), 0, 255).astype(np.uint8)

def make_paper_fiber(h: int, w: int, seed: int = 42) -> np.ndarray:
    rng = np.random.default_rng(seed)
    n1 = rng.normal(0.0, 1.0, (h, w)).astype(np.float32)
    n2 = cv2.GaussianBlur(n1, (0, 0), 1.1)
    n3 = cv2.GaussianBlur(n1, (0, 0), 3.5)
    fiber = 0.6 * n2 + 0.4 * n3
    fiber = (fiber - fiber.min()) / max(1e-6, (fiber.max() - fiber.min()))
    return fiber

# ==============================================================================
# 1. Carton Box PBR Maps (ORM + Normal with subtle paper grain & lid tuck seam)
# ==============================================================================
def build_box_maps(prefix: str, base_png_path: str, w: int, h: int,
                   holo_rect=None, gold_circle=None, lid_seam_top=True, lid_seam_bot=False):
    base = np.array(Image.open(base_png_path).convert('RGB').resize((w, h), Image.Resampling.BOX)).astype(np.float32)
    fiber = make_paper_fiber(h, w, seed=abs(hash(prefix)) % 10000)

    # Height map: ultra-subtle coated paperboard micro-texture + lid tuck seam groove
    hmap = fiber * 0.08
    ao = np.ones((h, w), dtype=np.float32)
    rough = np.full((h, w), 0.32, dtype=np.float32) + (fiber - 0.5) * 0.025
    metal = np.zeros((h, w), dtype=np.float32)

    yy, xx = np.meshgrid(np.linspace(0, 1, h, dtype=np.float32), np.linspace(0, 1, w, dtype=np.float32), indexing='ij')

    # Folded edge subtle sheen (Bước 2A: "cạnh gấp hơi sáng hơn")
    edge_dist = np.minimum(np.minimum(xx, 1.0 - xx), np.minimum(yy, 1.0 - yy))
    fold_highlight = np.exp(- (edge_dist / 0.012) ** 2)
    rough -= fold_highlight * 0.045

    if lid_seam_top:
        # Subtle tuck-flap seam groove near top lid line (y ~ 0.009)
        groove = np.exp(- ((yy - 0.009) / 0.0028) ** 2)
        hmap -= groove * 0.55
        ao -= groove * 0.14
    if lid_seam_bot:
        groove = np.exp(- ((yy - 0.991) / 0.0028) ** 2)
        hmap -= groove * 0.55
        ao -= groove * 0.14

    if holo_rect is not None:
        x0, y0, x1, y1 = holo_rect
        in_rect = (xx >= x0) & (xx <= x1) & (yy >= y0) & (yy <= y1)
        # Only golden/metallic pixels (not white QR background paper) get high metallic
        lum = base.mean(axis=2)
        sat = base.max(axis=2) - base.min(axis=2)
        holo_mask = in_rect & ((sat > 18.0) | (lum < 225.0))
        holo_f = cv2.GaussianBlur(holo_mask.astype(np.float32), (5, 5), 1.0)
        metal = np.maximum(metal, holo_f * 0.92)
        rough = rough * (1.0 - holo_f) + 0.23 * holo_f
        hmap += holo_f * 0.12  # thin sticker step

    if gold_circle is not None:
        cx, cy, rad = gold_circle
        aspect = w / float(h)
        dist = np.sqrt(((xx - cx) * aspect) ** 2 + (yy - cy) ** 2)
        in_circ = dist <= rad
        # Gold starburst pixels: R > B + 25 and not pure white letters
        is_gold = in_circ & ((base[:, :, 0] - base[:, :, 2]) > 22.0) & (base.mean(axis=2) < 232.0)
        gold_f = cv2.GaussianBlur(is_gold.astype(np.float32), (3, 3), 0.8)
        metal = np.maximum(metal, gold_f * 1.0)
        rough = rough * (1.0 - gold_f) + 0.24 * gold_f

    orm = np.stack([
        np.clip(ao * 255.0, 0, 255),
        np.clip(rough * 255.0, 0, 255),
        np.clip(metal * 255.0, 0, 255),
    ], axis=-1).astype(np.uint8)
    nrm = height_to_normal(hmap, strength=1.4)

    orm_p = os.path.join(pbr_dir, f'{prefix}_orm.png')
    nrm_p = os.path.join(pbr_dir, f'{prefix}_normal.png')
    Image.fromarray(orm).save(orm_p)
    Image.fromarray(nrm).save(nrm_p)
    print(f'Generated {prefix} ORM + Normal ({w}x{h})')

# ==============================================================================
# 2. Foil Sachet 100g & Laminated Pouch 1KG PBR Maps (Heat-seal crimp + soft flex)
# ==============================================================================
def build_flexible_bag_maps(prefix: str, w: int, h: int,
                            seal_x: float = 0.04, seal_top: float = 0.04, seal_bot: float = 0.04,
                            crimp_mode: str = 'waffle', base_rough: float = 0.27,
                            gold_shield_png: str = None,
                            seal_bounds=None,
                            ink_metal: float = 0.0,
                            rim_metal: float = 0.02,
                            rim_rough_add: float = 0.11):
    fiber = make_paper_fiber(h, w, seed=abs(hash(prefix)) % 10000)
    yy, xx = np.meshgrid(np.linspace(0, 1, h, dtype=np.float32), np.linspace(0, 1, w, dtype=np.float32), indexing='ij')

    if seal_bounds is not None:
        s_left, s_right, s_top, s_bot = seal_bounds
    else:
        s_left, s_right, s_top, s_bot = seal_x, seal_x, seal_top, seal_bot

    # Smooth mask strictly outside printed ink frame for heat-sealed rim
    in_seal_x = np.maximum(np.clip((s_left - xx) / 0.005, 0, 1), np.clip((xx - (1.0 - s_right)) / 0.005, 0, 1))
    in_seal_y = np.maximum(np.clip((s_top - yy) / 0.005, 0, 1), np.clip((yy - (1.0 - s_bot)) / 0.005, 0, 1))
    seal_mask = np.maximum(in_seal_x, in_seal_y)

    # Heat-seal embossing texture (Bước 2A: "mép hàn có vân ép")
    px = np.arange(w, dtype=np.float32)[None, :]
    py = np.arange(h, dtype=np.float32)[:, None]
    if crimp_mode == 'waffle':
        # Fine diagonal cross-hatch knurling on 4-side sachet seal
        crimp = 0.5 * (np.sin((px + py) * (2.0 * np.pi / 7.5)) * np.sin((px - py) * (2.0 * np.pi / 7.5)))
    else:
        # Horizontal heat-bar ribs on top/bottom seals + subtle vertical seal line on side seams
        horiz_rib = np.sin(py * (2.0 * np.pi / 8.0))
        vert_rib = np.sin(px * (2.0 * np.pi / 8.0))
        crimp = np.where(in_seal_y >= in_seal_x, horiz_rib, vert_rib) * 0.45

    # Soft natural film-flex ripples ONLY near the seal-to-belly transition
    s_side_avg = 0.5 * (s_left + s_right)
    dx_edge = np.minimum(xx, 1.0 - xx)
    edge_band = np.exp(- ((dx_edge - s_side_avg - 0.045) / 0.045) ** 2) * (1.0 - seal_mask)
    flex_wave = (
        0.55 * np.sin(yy * 17.0 + 0.6) * np.cos(xx * 9.0) +
        0.45 * np.sin(yy * 29.0 - 1.1)
    ) * edge_band

    # Seam step groove right at inner weld boundary
    weld_line = (
        np.exp(- ((xx - s_left) / 0.0035) ** 2) * (1.0 - in_seal_y)
        + np.exp(- ((xx - (1.0 - s_right)) / 0.0035) ** 2) * (1.0 - in_seal_y)
        + np.exp(- ((yy - s_top) / 0.0035) ** 2) * (1.0 - in_seal_x)
        + np.exp(- ((yy - (1.0 - s_bot)) / 0.0035) ** 2) * (1.0 - in_seal_x)
    )
    weld_line = np.clip(weld_line, 0.0, 1.0)

    hmap = fiber * 0.03 + seal_mask * crimp * 0.42 + flex_wave * 0.14 - weld_line * 0.35
    ao = 1.0 - seal_mask * (0.05 + 0.05 * np.maximum(0.0, -crimp)) - weld_line * 0.10
    rough = base_rough + (fiber - 0.5) * 0.02 + seal_mask * rim_rough_add
    # Strict Metallic=0 in printed ink zone when ink_metal==0; light aluminum sheen (<=0.3) ONLY on outer seal rim
    metal = np.where(seal_mask > 0.01, seal_mask * rim_metal, ink_metal).astype(np.float32)

    if gold_shield_png is not None:
        base = np.array(Image.open(gold_shield_png).convert('RGB').resize((w, h), Image.Resampling.BOX)).astype(np.float32)
        in_gold_zone = (yy > 0.28) & (yy < 0.96) & (xx < 0.85)
        is_gold = in_gold_zone & (base[:, :, 0] > 175.0) & (base[:, :, 1] > 135.0) & (base[:, :, 2] < 85.0)
        gf = cv2.GaussianBlur(is_gold.astype(np.float32), (5, 5), 1.0)
        metal = np.maximum(metal, gf * 0.35)
        rough = rough * (1.0 - gf) + 0.23 * gf

    orm = np.stack([
        np.clip(ao * 255.0, 0, 255),
        np.clip(rough * 255.0, 0, 255),
        np.clip(metal * 255.0, 0, 255),
    ], axis=-1).astype(np.uint8)
    nrm = height_to_normal(hmap, strength=1.50)

    Image.fromarray(orm).save(os.path.join(pbr_dir, f'{prefix}_orm.png'))
    Image.fromarray(nrm).save(os.path.join(pbr_dir, f'{prefix}_normal.png'))
    print(f'Generated {prefix} ORM + Normal ({w}x{h})')


# ==============================================================================
# 3. HDPE Bottle Plastic, Ribbed Cap & Partial-Arc Bottle Label PBR Maps
# ==============================================================================
def build_hdpe_bottle_maps(prefix: str, body_rgb, cap_rgb, label_w: int = 768, label_h: int = 1024):
    # 1. Solid sRGB color textures (64x64) + ORM + micro-grain/mold-seam Normal for HDPE body & cap
    for part, rgb_val, rough_val, seam in [
        ('body', body_rgb, 0.42, True),
        ('cap', cap_rgb, 0.40, False),
    ]:
        h_s, w_s = (256, 512) if seam else (128, 128)
        col = np.empty((h_s, w_s, 3), dtype=np.uint8)
        col[:, :] = rgb_val
        Image.fromarray(col).save(os.path.join(pbr_dir, f'{prefix}_{part}_base.png'))

        fib = make_paper_fiber(h_s, w_s, seed=abs(hash(prefix + part)) % 10000)
        hmap = fib * 0.05
        ao = np.ones((h_s, w_s), dtype=np.float32)
        rough = np.full((h_s, w_s), rough_val, dtype=np.float32) + (fib - 0.5) * 0.02
        if seam:
            # Subtle vertical HDPE blow-mold parting line at u=0.25 and u=0.75 (sides +/-X)
            xx = np.linspace(0, 1, w_s, dtype=np.float32)[None, :]
            mold = np.exp(-((xx - 0.25) / 0.003) ** 2) + np.exp(-((xx - 0.75) / 0.003) ** 2)
            hmap += mold * 0.28
            rough -= mold * 0.03
        orm = np.stack([
            np.clip(ao * 255.0, 0, 255),
            np.clip(rough * 255.0, 0, 255),
            np.zeros((h_s, w_s), dtype=np.float32),
        ], axis=-1).astype(np.uint8)
        nrm = height_to_normal(hmap, strength=1.1)
        Image.fromarray(orm).save(os.path.join(pbr_dir, f'{prefix}_{part}_orm.png'))
        Image.fromarray(nrm).save(os.path.join(pbr_dir, f'{prefix}_{part}_normal.png'))

    # 2. Bottle Label ORM + Normal (Bước 2A: Roughness 0.30..0.45 -> 0.38, Metallic = 0)
    fib_l = make_paper_fiber(label_h, label_w, seed=abs(hash(prefix + '_lbl')) % 10000)
    yy, xx = np.meshgrid(
        np.linspace(0, 1, label_h, dtype=np.float32),
        np.linspace(0, 1, label_w, dtype=np.float32),
        indexing='ij',
    )
    edge_d = np.minimum(np.minimum(xx, 1.0 - xx), np.minimum(yy, 1.0 - yy))
    bevel_step = np.clip(edge_d / 0.008, 0.0, 1.0)
    hmap_l = fib_l * 0.04 + bevel_step * 0.22
    ao_l = np.full((label_h, label_w), 1.0, dtype=np.float32)
    rough_l = np.full((label_h, label_w), 0.38, dtype=np.float32) + (fib_l - 0.5) * 0.02
    orm_l = np.stack([
        np.clip(ao_l * 255.0, 0, 255),
        np.clip(rough_l * 255.0, 0, 255),
        np.zeros((label_h, label_w), dtype=np.float32),
    ], axis=-1).astype(np.uint8)
    nrm_l = height_to_normal(hmap_l, strength=1.2)
    Image.fromarray(orm_l).save(os.path.join(pbr_dir, f'{prefix}_lbl_orm.png'))
    Image.fromarray(nrm_l).save(os.path.join(pbr_dir, f'{prefix}_lbl_normal.png'))
    print(f'Generated {prefix} HDPE bottle + cap + label PBR maps')


if __name__ == '__main__':
    # Build Gentadox PBR maps
    build_box_maps('genta_truoc', os.path.join(nhan_phang, 'sp01-gentadox/truoc.png'), 740, 1024,
                   holo_rect=(0.422, 0.000, 0.532, 0.088), lid_seam_top=True)
    build_box_maps('genta_phai', os.path.join(nhan_phang, 'sp01-gentadox/phai.png'), 703, 1024,
                   gold_circle=(0.852, 0.070, 0.062), lid_seam_top=True)
    build_box_maps('genta_trai', os.path.join(nhan_phang, 'sp01-gentadox/trai.png'), 703, 1024,
                   gold_circle=(0.856, 0.072, 0.062), lid_seam_top=True)
    build_box_maps('genta_tren', os.path.join(nhan_phang, 'sp01-gentadox/tren.png'), 1024, 973,
                   holo_rect=(0.415, 0.865, 0.530, 1.000), lid_seam_top=False, lid_seam_bot=True)
    build_box_maps('genta_plain', os.path.join(nhan_phang, 'sp01-gentadox/sau.png'), 512, 512,
                   lid_seam_top=True, lid_seam_bot=True)

    # Build Oxytetra 50 Box PBR maps (unified KLT 500g batch)
    build_box_maps('oxy_truoc', os.path.join(nhan_phang, 'sp05-oxytetra-50/truoc.png'), 719, 1024,
                   holo_rect=(0.495, 0.000, 0.610, 0.072), lid_seam_top=True)
    build_box_maps('oxy_tren', os.path.join(nhan_phang, 'sp05-oxytetra-50/tren.png'), 1024, 980,
                   holo_rect=(0.520, 0.850, 0.665, 1.000), lid_seam_top=False, lid_seam_bot=True)
    build_box_maps('oxy_trai', os.path.join(nhan_phang, 'sp05-oxytetra-50/trai.png'), 689, 1024,
                   gold_circle=(0.915, 0.066, 0.070), lid_seam_top=True)
    build_box_maps('oxy_plain', os.path.join(nhan_phang, 'sp05-oxytetra-50/sau.png'), 512, 512,
                   lid_seam_top=True, lid_seam_bot=True)

    # Oxytetra 50 100g sachet: ink Metallic=0, Roughness ~0.41 (in 0.35..0.45), outer rim Metallic=0.22 (<=0.3)
    build_flexible_bag_maps('oxy_goi', 896, 1180,
                            seal_bounds=(0.048, 0.033, 0.055, 0.053),
                            crimp_mode='waffle', base_rough=0.41,
                            ink_metal=0.0, rim_metal=0.22, rim_rough_add=0.03)
    build_flexible_bag_maps('bdd_front', 864, 1200, seal_x=0.026, seal_top=0.042, seal_bot=0.035,
                            crimp_mode='ribs', base_rough=0.28,
                            gold_shield_png=os.path.join(nhan_phang, 'sp12-bo-dam-dac/truoc.png'))
    build_flexible_bag_maps('bdd_back', 864, 1200, seal_x=0.026, seal_top=0.042, seal_bot=0.035,
                            crimp_mode='ribs', base_rough=0.28)
