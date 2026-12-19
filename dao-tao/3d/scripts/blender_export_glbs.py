import os
import sys
import math
import bpy

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, SCRIPT_DIR)
from blender_scene_lib import (
    REPO_3D,
    clear_scene,
    create_gentadox_box,
    create_oxytetra_box,
    create_oxytetra_sachet,
    create_bo_dam_dac_pouch,
    _IMG_CACHE,
)

MO_HINH_DIR = os.path.join(REPO_3D, 'mo-hinh')
RAW_GLB_DIR = os.environ.get('RAW_GLB_DIR', '/Users/namdepchai/.gemini/antigravity/brain/1dd79034-ee47-4e5d-8947-b68eebbccb15/scratch/raw_glbs')
os.makedirs(MO_HINH_DIR, exist_ok=True)
os.makedirs(RAW_GLB_DIR, exist_ok=True)

def count_triangles():
    depsgraph = bpy.context.evaluated_depsgraph_get()
    total = 0
    for obj in bpy.context.scene.objects:
        if obj.type == 'MESH':
            eval_obj = obj.evaluated_get(depsgraph)
            m = eval_obj.to_mesh()
            m.calc_loop_triangles()
            total += len(m.loop_triangles)
            eval_obj.to_mesh_clear()
    return total

def export_glb(filename: str):
    out_path = os.path.join(RAW_GLB_DIR, filename)
    tris = count_triangles()
    bpy.ops.export_scene.gltf(
        filepath=out_path,
        export_format='GLB',
        export_yup=True,
        export_apply=True,
        export_texcoords=True,
        export_normals=True,
        export_tangents=True,
        export_materials='EXPORT',
        export_image_format='AUTO',
    )
    sz = os.path.getsize(out_path) / 1024.0 / 1024.0
    print(f'Exported raw {filename}: {tris} triangles, {sz:.2f} MB')

# 1. sp01-gentadox.glb
_IMG_CACHE.clear()
clear_scene()
create_gentadox_box()
export_glb('sp01-gentadox.glb')

# 2. sp05-oxytetra-50.glb (Combo Hop 500g + Goi 100g placed side-by-side at true relative scale!)
_IMG_CACHE.clear()
clear_scene()
hop = create_oxytetra_box()
goi = create_oxytetra_sachet()
# Place Hop on the left (-0.068m) so its printed Left panel (-X), Front (-Y), and Top (+Z) are 100% unobstructed,
# and Goi on the right (+0.072m, slightly forward -0.012m, tilted back 4 deg smoothly resting on Z=0)
hop.location = (-0.068, 0.005, 0.0)
goi.location = (0.072, -0.018, 0.0)
goi.rotation_euler = (math.radians(4.0), 0.0, 0.0)
export_glb('sp05-oxytetra-50.glb')

# 2b. sp05-oxytetra-50-hop.glb (Standalone Box 500g centered)
_IMG_CACHE.clear()
clear_scene()
create_oxytetra_box()
export_glb('sp05-oxytetra-50-hop.glb')

# 2c. sp05-oxytetra-50-goi.glb (Standalone Sachet 100g centered)
_IMG_CACHE.clear()
clear_scene()
create_oxytetra_sachet()
export_glb('sp05-oxytetra-50-goi.glb')

# 3. sp12-bo-dam-dac.glb
_IMG_CACHE.clear()
clear_scene()
create_bo_dam_dac_pouch()
export_glb('sp12-bo-dam-dac.glb')
