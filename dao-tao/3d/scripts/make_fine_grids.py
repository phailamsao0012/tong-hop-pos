import os
import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFont

anh_goc = '/Users/namdepchai/Downloads/tong-hop-pos-dao-tao/dao-tao/3d/anh-goc'
out_dir = os.environ.get('CORNERS_DIR', '/Users/namdepchai/.gemini/antigravity/brain/1dd79034-ee47-4e5d-8947-b68eebbccb15/scratch/corners')
os.makedirs(out_dir, exist_ok=True)

def save_fine_grid(rel_path, out_name, crop_box=None, step=50):
    p = os.path.join(anh_goc, rel_path)
    im = Image.open(p).convert('RGB')
    w, h = im.size
    if crop_box:
        x0, y0, x1, y1 = crop_box
    else:
        x0, y0, x1, y1 = 0, 0, w, h
    sub = im.crop((x0, y0, x1, y1))
    # Scale down max 1800px for visual reading while drawing original coordinates
    sw, sh = sub.size
    scale = min(1.0, 1800.0 / max(sw, sh))
    disp = sub.resize((int(sw * scale), int(sh * scale)), Image.Resampling.LANCZOS)
    draw = ImageDraw.Draw(disp)
    for x in range(((x0 // step) + 1) * step, x1, step):
        dx = int((x - x0) * scale)
        col = (255, 40, 40) if x % (step * 2) == 0 else (80, 200, 255)
        draw.line([(dx, 0), (dx, disp.height)], fill=col, width=1)
        if x % (step * 2) == 0:
            draw.text((dx + 2, 4), str(x), fill=(255, 255, 0))
            draw.text((dx + 2, disp.height - 18), str(x), fill=(255, 255, 0))
    for y in range(((y0 // step) + 1) * step, y1, step):
        dy = int((y - y0) * scale)
        col = (255, 40, 40) if y % (step * 2) == 0 else (80, 200, 255)
        draw.line([(0, dy), (disp.width, dy)], fill=col, width=1)
        if y % (step * 2) == 0:
            draw.text((4, dy + 2), str(y), fill=(255, 255, 0))
            draw.text((disp.width - 48, dy + 2), str(y), fill=(255, 255, 0))
    disp.save(os.path.join(out_dir, out_name), quality=90)
    print(out_name, 'from', (w, h), 'crop', (x0, y0, x1, y1))

save_fine_grid('sp01-gentadox/mat-truoc-1.jpg', 'genta_1_fine.jpg', (1550, 300, 3050, 2560), step=50)
save_fine_grid('sp01-gentadox/mat-phai-2.jpg', 'genta_2_fine.jpg', (1250, 280, 3200, 3040), step=50)
save_fine_grid('sp01-gentadox/mat-trai-3.jpg', 'genta_3_fine.jpg', (1300, 500, 3050, 2930), step=50)
save_fine_grid('sp05-oxytetra-50/hop-mat-truoc-dsc01495.jpg', 'oxy_front_fine.jpg', (1050, 1750, 2850, 4200), step=50)
save_fine_grid('sp05-oxytetra-50/hop-nghieng-34-oxytera.jpg', 'oxy_34_fine.jpg', (1650, 280, 4450, 3850), step=100)
save_fine_grid('sp05-oxytetra-50/goi-100g-mat-truoc.jpg', 'oxy_goi_fine.jpg', (480, 580, 3620, 4680), step=100)
save_fine_grid('sp12-bo-dam-dac/tui-in-tran-mat-truoc.jpg', 'bdd_front_fine.jpg', (680, 50, 1920, 1680), step=50)
save_fine_grid('sp12-bo-dam-dac/tui-in-tran-mat-sau.jpg', 'bdd_back_fine.jpg', (680, 50, 1900, 1680), step=50)
