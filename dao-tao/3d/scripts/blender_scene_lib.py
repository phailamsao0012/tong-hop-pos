import os
import math
import bpy
import bmesh
from mathutils import Vector

REPO_3D = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
NHAN_DIR = os.path.join(REPO_3D, 'nhan-phang')
PBR_DIR = os.environ.get('PBR_DIR', '/Users/namdepchai/.gemini/antigravity/brain/e778e39c-919d-47f2-b545-f9422821b35c/scratch/pbr_maps')

def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.unit_settings.system = 'METRIC'
    scene.unit_settings.scale_length = 1.0

def get_or_create_gltf_occlusion_group():
    ng_name = 'glTF Material Output'
    if ng_name in bpy.data.node_groups:
        return bpy.data.node_groups[ng_name]
    ng = bpy.data.node_groups.new(ng_name, 'ShaderNodeTree')
    ng.interface.new_socket('Occlusion', in_out='INPUT', socket_type='NodeSocketFloat')
    return ng

_IMG_CACHE = {}
def load_image_cached(path: str, non_color: bool = False):
    key = (path, non_color)
    if key in _IMG_CACHE and _IMG_CACHE[key].name in bpy.data.images:
        return _IMG_CACHE[key]
    img = bpy.data.images.load(path, check_existing=True)
    img.colorspace_settings.name = 'Non-Color' if non_color else 'sRGB'
    _IMG_CACHE[key] = img
    return img

def create_pbr_material(
    name: str,
    base_png: str,
    orm_png: str,
    normal_png: str,
    coat_weight: float = 0.14,
    coat_roughness: float = 0.26,
    normal_strength: float = 0.65,
    ior: float = 1.48,
    specular_ior_level: float = 0.5,
    sheen_weight: float = 0.0,
):
    mat = bpy.data.materials.new(name=name)
    nt = mat.node_tree
    nt.nodes.clear()

    out_node = nt.nodes.new('ShaderNodeOutputMaterial')
    out_node.location = (500, 0)

    bsdf = nt.nodes.new('ShaderNodeBsdfPrincipled')
    bsdf.location = (180, 0)
    bsdf.inputs['IOR'].default_value = ior
    if 'Specular IOR Level' in bsdf.inputs:
        bsdf.inputs['Specular IOR Level'].default_value = specular_ior_level
    bsdf.inputs['Coat Weight'].default_value = coat_weight
    bsdf.inputs['Coat Roughness'].default_value = coat_roughness
    if 'Sheen Weight' in bsdf.inputs:
        bsdf.inputs['Sheen Weight'].default_value = sheen_weight
    nt.links.new(bsdf.outputs['BSDF'], out_node.inputs['Surface'])

    # Base Color (sRGB)
    tex_base = nt.nodes.new('ShaderNodeTexImage')
    tex_base.location = (-460, 260)
    tex_base.image = load_image_cached(base_png, non_color=False)
    tex_base.interpolation = 'Linear'
    nt.links.new(tex_base.outputs['Color'], bsdf.inputs['Base Color'])

    # ORM (Non-Color: R=Occlusion, G=Roughness, B=Metallic)
    tex_orm = nt.nodes.new('ShaderNodeTexImage')
    tex_orm.location = (-460, -20)
    tex_orm.image = load_image_cached(orm_png, non_color=True)
    tex_orm.interpolation = 'Linear'

    sep = nt.nodes.new('ShaderNodeSeparateColor')
    sep.location = (-160, -20)
    sep.mode = 'RGB'
    nt.links.new(tex_orm.outputs['Color'], sep.inputs['Color'])
    nt.links.new(sep.outputs['Green'], bsdf.inputs['Roughness'])
    nt.links.new(sep.outputs['Blue'], bsdf.inputs['Metallic'])

    gltf_ng = get_or_create_gltf_occlusion_group()
    occ_node = nt.nodes.new('ShaderNodeGroup')
    occ_node.node_tree = gltf_ng
    occ_node.location = (180, -320)
    nt.links.new(sep.outputs['Red'], occ_node.inputs['Occlusion'])

    # Normal Map (Non-Color)
    tex_nrm = nt.nodes.new('ShaderNodeTexImage')
    tex_nrm.location = (-460, -320)
    tex_nrm.image = load_image_cached(normal_png, non_color=True)
    tex_nrm.interpolation = 'Linear'

    nrm_node = nt.nodes.new('ShaderNodeNormalMap')
    nrm_node.location = (-160, -320)
    nrm_node.inputs['Strength'].default_value = normal_strength
    nt.links.new(tex_nrm.outputs['Color'], nrm_node.inputs['Color'])
    nt.links.new(nrm_node.outputs['Normal'], bsdf.inputs['Normal'])

    return mat

def build_beveled_carton_box(
    obj_name: str,
    width_mm: float,
    height_mm: float,
    depth_mm: float,
    bevel_mm: float,
    mats_dict: dict,
):
    """
    Build a carton box resting on Z = 0, centered on X=0, Y=0:
      Front  = -Y (faces glTF +Z) -> mats_dict['truoc']
      Back   = +Y (faces glTF -Z) -> mats_dict['sau']
      Left   = -X (viewer's left) -> mats_dict['trai']
      Right  = +X (viewer's right)-> mats_dict['phai']
      Top    = +Z                 -> mats_dict['tren']
      Bottom = -Z (Z = 0)         -> mats_dict['duoi']
    """
    W = width_mm * 0.001
    H = height_mm * 0.001
    D = depth_mm * 0.001
    B = bevel_mm * 0.001

    mesh = bpy.data.meshes.new(obj_name + '_mesh')
    obj = bpy.data.objects.new(obj_name, mesh)
    bpy.context.collection.objects.link(obj)

    face_order = ['truoc', 'sau', 'trai', 'phai', 'tren', 'duoi']
    for key in face_order:
        obj.data.materials.append(mats_dict[key])

    bm = bmesh.new()
    # 8 corners
    v_fbl = bm.verts.new((-W/2, -D/2, 0.0))
    v_fbr = bm.verts.new((+W/2, -D/2, 0.0))
    v_ftr = bm.verts.new((+W/2, -D/2, H))
    v_ftl = bm.verts.new((-W/2, -D/2, H))

    v_bbl = bm.verts.new((-W/2, +D/2, 0.0))
    v_bbr = bm.verts.new((+W/2, +D/2, 0.0))
    v_btr = bm.verts.new((+W/2, +D/2, H))
    v_btl = bm.verts.new((-W/2, +D/2, H))

    uv_layer = bm.loops.layers.uv.new('UVMap')

    def add_quad(verts, mat_idx, uvs):
        f = bm.faces.new(verts)
        f.material_index = mat_idx
        f.smooth = True
        for loop, uv in zip(f.loops, uvs):
            loop[uv_layer].uv = uv
        return f

    std_uv = [(0.0, 0.0), (1.0, 0.0), (1.0, 1.0), (0.0, 1.0)]
    # Ensure outward CCW winding from outside view!
    # 0. Front (-Y, viewed from -Y looking +Y: left=-X, right=+X, up=+Z): CCW = fbl -> fbr -> ftr -> ftl
    add_quad([v_fbl, v_fbr, v_ftr, v_ftl], 0, std_uv)
    # 1. Back (+Y, viewed from +Y looking -Y: left=+X, right=-X, up=+Z): CCW = bbr -> bbl -> btl -> btr
    add_quad([v_bbr, v_bbl, v_btl, v_btr], 1, std_uv)
    # 2. Left (-X, viewed from -X looking +X: left=+Y, right=-Y, up=+Z): CCW = bbl -> fbl -> ftl -> btl
    add_quad([v_bbl, v_fbl, v_ftl, v_btl], 2, std_uv)
    # 3. Right (+X, viewed from +X looking -X: left=-Y, right=+Y, up=+Z): CCW = fbr -> bbr -> btr -> ftr
    add_quad([v_fbr, v_bbr, v_btr, v_ftr], 3, std_uv)
    # 4. Top (+Z, viewed from +Z looking -Z with Front -Y at bottom): CCW = ftl -> ftr -> btr -> btl
    add_quad([v_ftl, v_ftr, v_btr, v_btl], 4, std_uv)
    # 5. Bottom (-Z, viewed from -Z looking +Z): CCW = bbl -> bbr -> fbr -> fbl
    add_quad([v_bbl, v_bbr, v_fbr, v_fbl], 5, std_uv)

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()

    # Apply 0.8 mm Bevel modifier with hardened normals so flat carton faces stay perfectly flat
    bev = obj.modifiers.new(name='Bevel', type='BEVEL')
    bev.width = B
    bev.segments = 3
    bev.limit_method = 'ANGLE'
    bev.angle_limit = math.radians(30.0)
    bev.harden_normals = True

    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.modifier_apply(modifier=bev.name)
    return obj

def build_foil_sachet(
    obj_name: str,
    width_mm: float,
    height_mm: float,
    thickness_mm: float,
    mat_front,
    mat_back,
    nu: int = 64,
    nv: int = 84,
):
    """
    Build a 4-side heat-sealed foil sachet (100g) resting on Z=0, facing -Y (glTF +Z).
    Includes thin flat crimped outer rim, subtle V-shaped tear notches, and pillowed body.
    """
    W = width_mm * 0.001
    H = height_mm * 0.001
    T = thickness_mm * 0.001

    seal_u = 0.062
    seal_v = 0.060
    rim_half_t = 0.00032  # 0.64 mm total flat foil rim thickness

    def smooth01(t):
        t = max(0.0, min(1.0, t))
        return t * t * (3.0 - 2.0 * t)

    def profile(u, v):
        # Tear notch indentation on left & right seals at v = 0.885
        notch_dv = abs(v - 0.885)
        notch_indent = 0.0
        if notch_dv < 0.012:
            notch_indent = (1.0 - notch_dv / 0.012) * 0.018  # ~2mm V-notch

        u_eff = u
        if u < notch_indent:
            u_eff = notch_indent
        elif u > 1.0 - notch_indent:
            u_eff = 1.0 - notch_indent

        # Inner normalized coordinates inside heat-seal border
        su = smooth01((min(u_eff, 1.0 - u_eff) - seal_u) / (0.5 - seal_u)) if min(u_eff, 1.0 - u_eff) > seal_u else 0.0
        sv = smooth01((min(v, 1.0 - v) - seal_v) / (0.5 - seal_v)) if min(v, 1.0 - v) > seal_v else 0.0

        # Plump pillow dome (fuller slightly lower due to powder settling)
        u_in = max(0.0, min(1.0, (u_eff - seal_u) / (1.0 - 2.0 * seal_u)))
        v_in = max(0.0, min(1.0, (v - seal_v) / (1.0 - 2.0 * seal_v)))
        dome_u = math.sin(math.pi * u_in) ** 0.72 if 0.0 < u_in < 1.0 else 0.0
        dome_v = math.sin(math.pi * v_in) ** 0.72 if 0.0 < v_in < 1.0 else 0.0
        gravity_bias = 1.0 + 0.14 * (0.5 - v_in)
        half_y = rim_half_t + (0.5 * T - rim_half_t) * (dome_u * dome_v) * gravity_bias

        # Slight realistic horizontal cinch where belly inflates
        cinch = 1.0 - 0.018 * (dome_u * dome_v)
        x = (u_eff - 0.5) * W * cinch
        z = v * H
        return x, half_y, z

    mesh = bpy.data.meshes.new(obj_name + '_mesh')
    obj = bpy.data.objects.new(obj_name, mesh)
    bpy.context.collection.objects.link(obj)
    obj.data.materials.append(mat_front)
    obj.data.materials.append(mat_back)

    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.new('UVMap')

    front_grid = [[None] * (nu + 1) for _ in range(nv + 1)]
    back_grid = [[None] * (nu + 1) for _ in range(nv + 1)]

    for j in range(nv + 1):
        v = j / float(nv)
        for i in range(nu + 1):
            u = i / float(nu)
            x, hy, z = profile(u, v)
            vf = bm.verts.new((x, -hy, z))
            front_grid[j][i] = vf
            if i == 0 or i == nu or j == 0 or j == nv:
                # Share outer edge vertices? No, keeping thin 0.64mm rim edge quads looks super crisp!
                vb = bm.verts.new((x, +hy, z))
            else:
                vb = bm.verts.new((x, +hy, z))
            back_grid[j][i] = vb

    # Front faces (-Y normal: CCW viewed from -Y is (i,j) -> (i+1,j) -> (i+1,j+1) -> (i,j+1))
    for j in range(nv):
        v0, v1 = j / float(nv), (j + 1) / float(nv)
        for i in range(nu):
            u0, u1 = i / float(nu), (i + 1) / float(nu)
            f = bm.faces.new([front_grid[j][i], front_grid[j][i+1], front_grid[j+1][i+1], front_grid[j+1][i]])
            f.material_index = 0
            f.smooth = True
            for loop, uv in zip(f.loops, [(u0, v0), (u1, v0), (u1, v1), (u0, v1)]):
                loop[uv_layer].uv = uv

    # Back faces (+Y normal: CCW viewed from +Y is (i+1,j) -> (i,j) -> (i,j+1) -> (i+1,j+1))
    for j in range(nv):
        v0, v1 = j / float(nv), (j + 1) / float(nv)
        for i in range(nu):
            u0, u1 = i / float(nu), (i + 1) / float(nu)
            # Back UV horizontally flipped so back image reads upright left-to-right when viewed from back!
            bu0, bu1 = 1.0 - u1, 1.0 - u0
            f = bm.faces.new([back_grid[j][i+1], back_grid[j][i], back_grid[j+1][i], back_grid[j+1][i+1]])
            f.material_index = 1
            f.smooth = True
            for loop, uv in zip(f.loops, [(bu0, v0), (bu1, v0), (bu1, v1), (bu0, v1)]):
                loop[uv_layer].uv = uv

    # Stitch thin 0.64 mm perimeter rim edge so mesh is 100% watertight manifold!
    def add_rim_quad(v_a, v_b, v_c, v_d):
        f = bm.faces.new([v_a, v_b, v_c, v_d])
        f.material_index = 1
        f.smooth = False
        for loop in f.loops:
            loop[uv_layer].uv = (0.02, 0.5)

    for i in range(nu):
        # Bottom (j=0)
        add_rim_quad(back_grid[0][i], back_grid[0][i+1], front_grid[0][i+1], front_grid[0][i])
        # Top (j=nv)
        add_rim_quad(front_grid[nv][i], front_grid[nv][i+1], back_grid[nv][i+1], back_grid[nv][i])
    for j in range(nv):
        # Left (i=0)
        add_rim_quad(back_grid[j][0], front_grid[j][0], front_grid[j+1][0], back_grid[j+1][0])
        # Right (i=nu)
        add_rim_quad(front_grid[j][nu], back_grid[j][nu], back_grid[j+1][nu], front_grid[j+1][nu])

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()
    return obj

def build_standing_pouch_1kg(
    obj_name: str,
    width_mm: float,
    height_mm: float,
    thickness_mm: float,
    mat_front,
    mat_back,
    nu: int = 72,
    nv: int = 96,
):
    """
    Build the 1KG full-print standing laminated pouch (BO DAM DAC: 200 x 278 x 58 mm)
    matching DSC01495.JPG: flat top heat-seal with side tear notches, thin side seams,
    plump powder-filled lower body resting stably on Z = 0.
    """
    W = width_mm * 0.001
    H = height_mm * 0.001
    T = thickness_mm * 0.001

    seal_u = 0.026
    seal_top = 0.042
    seal_bot = 0.032
    rim_half_t = 0.00045  # 0.9 mm laminated film seal

    def profile(u, v):
        # Side tear notches near top (v = 0.925)
        notch_dv = abs(v - 0.925)
        notch_indent = (1.0 - notch_dv / 0.010) * 0.014 if notch_dv < 0.010 else 0.0
        u_eff = max(notch_indent, min(1.0 - notch_indent, u))

        u_in = max(0.0, min(1.0, (u_eff - seal_u) / (1.0 - 2.0 * seal_u)))
        v_in = max(0.0, min(1.0, (v - seal_bot) / (1.0 - seal_top - seal_bot)))

        # Horizontal puff profile (broad full belly across width)
        dome_u = math.sin(math.pi * u_in) ** 0.58 if 0.0 < u_in < 1.0 else 0.0
        # Vertical puff profile: fuller in lower third (powder weight), tapering cleanly to top heat-seal
        if 0.0 < v_in < 1.0:
            # Asymmetric beta-like curve peaking around v_in = 0.30
            dome_v = (math.sin(math.pi * (v_in ** 0.72))) ** 0.68
            lower_boost = 1.0 + 0.22 * math.exp(-((v_in - 0.24) / 0.22) ** 2)
        else:
            dome_v = 0.0
            lower_boost = 1.0

        puff = min(1.0, dome_u * dome_v * lower_boost)
        half_y = rim_half_t + (0.5 * T - rim_half_t) * puff

        # Standing base contact flatten so the plump lower belly sits naturally on Z = 0
        cinch = 1.0 - 0.032 * puff
        x = (u_eff - 0.5) * W * cinch
        # Slight vertical foreshortening from belly curve so height matches standing pouch
        z = v * H
        if v < 0.05 and puff > 0.15:
            z = max(0.0, z)
        return x, half_y, z

    mesh = bpy.data.meshes.new(obj_name + '_mesh')
    obj = bpy.data.objects.new(obj_name, mesh)
    bpy.context.collection.objects.link(obj)
    obj.data.materials.append(mat_front)
    obj.data.materials.append(mat_back)

    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.new('UVMap')

    front_grid = [[None] * (nu + 1) for _ in range(nv + 1)]
    back_grid = [[None] * (nu + 1) for _ in range(nv + 1)]

    for j in range(nv + 1):
        v = j / float(nv)
        for i in range(nu + 1):
            u = i / float(nu)
            x, hy, z = profile(u, v)
            front_grid[j][i] = bm.verts.new((x, -hy, z))
            back_grid[j][i] = bm.verts.new((x, +hy, z))

    for j in range(nv):
        v0, v1 = j / float(nv), (j + 1) / float(nv)
        for i in range(nu):
            u0, u1 = i / float(nu), (i + 1) / float(nu)
            f = bm.faces.new([front_grid[j][i], front_grid[j][i+1], front_grid[j+1][i+1], front_grid[j+1][i]])
            f.material_index = 0
            f.smooth = True
            for loop, uv in zip(f.loops, [(u0, v0), (u1, v0), (u1, v1), (u0, v1)]):
                loop[uv_layer].uv = uv

            bu0, bu1 = 1.0 - u1, 1.0 - u0
            fb = bm.faces.new([back_grid[j][i+1], back_grid[j][i], back_grid[j+1][i], back_grid[j+1][i+1]])
            fb.material_index = 1
            fb.smooth = True
            for loop, uv in zip(fb.loops, [(bu0, v0), (bu1, v0), (bu1, v1), (bu0, v1)]):
                loop[uv_layer].uv = uv

    def add_rim_quad(v_a, v_b, v_c, v_d, uv_pt):
        f = bm.faces.new([v_a, v_b, v_c, v_d])
        f.material_index = 0
        f.smooth = False
        for loop in f.loops:
            loop[uv_layer].uv = uv_pt

    for i in range(nu):
        u_mid = (i + 0.5) / float(nu)
        add_rim_quad(back_grid[0][i], back_grid[0][i+1], front_grid[0][i+1], front_grid[0][i], (u_mid, 0.005))
        add_rim_quad(front_grid[nv][i], front_grid[nv][i+1], back_grid[nv][i+1], back_grid[nv][i], (u_mid, 0.995))
    for j in range(nv):
        v_mid = (j + 0.5) / float(nv)
        add_rim_quad(back_grid[j][0], front_grid[j][0], front_grid[j+1][0], back_grid[j+1][0], (0.005, v_mid))
        add_rim_quad(front_grid[j][nu], back_grid[j][nu], back_grid[j+1][nu], front_grid[j+1][nu], (0.995, v_mid))

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()
    return obj

# ==============================================================================
# Product Builders
# ==============================================================================
def create_gentadox_box():
    mats = {
        'truoc': create_pbr_material('Genta_Truoc',
            os.path.join(NHAN_DIR, 'sp01-gentadox/truoc.png'),
            os.path.join(PBR_DIR, 'genta_truoc_orm.png'),
            os.path.join(PBR_DIR, 'genta_truoc_normal.png'),
            coat_weight=0.14, coat_roughness=0.26, normal_strength=0.45),
        'phai': create_pbr_material('Genta_Phai',
            os.path.join(NHAN_DIR, 'sp01-gentadox/phai.png'),
            os.path.join(PBR_DIR, 'genta_phai_orm.png'),
            os.path.join(PBR_DIR, 'genta_phai_normal.png'),
            coat_weight=0.14, coat_roughness=0.26, normal_strength=0.45),
        'trai': create_pbr_material('Genta_Trai',
            os.path.join(NHAN_DIR, 'sp01-gentadox/trai.png'),
            os.path.join(PBR_DIR, 'genta_trai_orm.png'),
            os.path.join(PBR_DIR, 'genta_trai_normal.png'),
            coat_weight=0.14, coat_roughness=0.26, normal_strength=0.45),
        'tren': create_pbr_material('Genta_Tren',
            os.path.join(NHAN_DIR, 'sp01-gentadox/tren.png'),
            os.path.join(PBR_DIR, 'genta_tren_orm.png'),
            os.path.join(PBR_DIR, 'genta_tren_normal.png'),
            coat_weight=0.14, coat_roughness=0.26, normal_strength=0.45),
    }
    plain_mat = create_pbr_material('Genta_Plain',
        os.path.join(NHAN_DIR, 'sp01-gentadox/sau.png'),
        os.path.join(PBR_DIR, 'genta_plain_orm.png'),
        os.path.join(PBR_DIR, 'genta_plain_normal.png'),
        coat_weight=0.12, coat_roughness=0.28, normal_strength=0.40)
    mats['sau'] = plain_mat
    mats['duoi'] = plain_mat
    return build_beveled_carton_box('sp01_gentadox_hop', 120.0, 166.0, 114.0, 0.8, mats)

def create_oxytetra_box():
    mats = {
        'truoc': create_pbr_material('Oxy_Hop_Truoc',
            os.path.join(NHAN_DIR, 'sp05-oxytetra-50/truoc.png'),
            os.path.join(PBR_DIR, 'oxy_truoc_orm.png'),
            os.path.join(PBR_DIR, 'oxy_truoc_normal.png'),
            coat_weight=0.15, coat_roughness=0.25, normal_strength=0.45),
        'tren': create_pbr_material('Oxy_Hop_Tren',
            os.path.join(NHAN_DIR, 'sp05-oxytetra-50/tren.png'),
            os.path.join(PBR_DIR, 'oxy_tren_orm.png'),
            os.path.join(PBR_DIR, 'oxy_tren_normal.png'),
            coat_weight=0.15, coat_roughness=0.25, normal_strength=0.45),
        'trai': create_pbr_material('Oxy_Hop_Trai',
            os.path.join(NHAN_DIR, 'sp05-oxytetra-50/trai.png'),
            os.path.join(PBR_DIR, 'oxy_trai_orm.png'),
            os.path.join(PBR_DIR, 'oxy_trai_normal.png'),
            coat_weight=0.15, coat_roughness=0.25, normal_strength=0.45),
    }
    plain_mat = create_pbr_material('Oxy_Hop_Plain',
        os.path.join(NHAN_DIR, 'sp05-oxytetra-50/sau.png'),
        os.path.join(PBR_DIR, 'oxy_plain_orm.png'),
        os.path.join(PBR_DIR, 'oxy_plain_normal.png'),
        coat_weight=0.12, coat_roughness=0.28, normal_strength=0.40)
    mats['phai'] = plain_mat
    mats['sau'] = plain_mat
    mats['duoi'] = plain_mat
    return build_beveled_carton_box('sp05_oxytetra_50_hop', 118.0, 168.0, 113.0, 0.8, mats)

def create_oxytetra_sachet():
    # Printed ink zone: Metallic=0, Roughness=0.41 (0.35..0.45), Specular IOR Level=0.04 (<=0.4), Coat=0, Sheen=0;
    # Outer heat-seal rim only: Metallic=0.22 (<=0.3) via oxy_goi_orm.png
    mat_f = create_pbr_material('Oxy_Goi_Truoc',
        os.path.join(NHAN_DIR, 'sp05-oxytetra-50/goi-truoc.png'),
        os.path.join(PBR_DIR, 'oxy_goi_orm.png'),
        os.path.join(PBR_DIR, 'oxy_goi_normal.png'),
        coat_weight=0.0, coat_roughness=0.40, normal_strength=0.38,
        ior=1.38, specular_ior_level=0.04, sheen_weight=0.0)
    mat_b = create_pbr_material('Oxy_Goi_Sau',
        os.path.join(NHAN_DIR, 'sp05-oxytetra-50/goi-sau.png'),
        os.path.join(PBR_DIR, 'oxy_goi_orm.png'),
        os.path.join(PBR_DIR, 'oxy_goi_normal.png'),
        coat_weight=0.0, coat_roughness=0.40, normal_strength=0.38,
        ior=1.38, specular_ior_level=0.04, sheen_weight=0.0)
    return build_foil_sachet('sp05_oxytetra_50_goi', 114.0, 150.0, 16.0, mat_f, mat_b, nu=46, nv=60)

def create_bo_dam_dac_pouch():
    mat_f = create_pbr_material('BDD_Truoc',
        os.path.join(NHAN_DIR, 'sp12-bo-dam-dac/truoc.png'),
        os.path.join(PBR_DIR, 'bdd_front_orm.png'),
        os.path.join(PBR_DIR, 'bdd_front_normal.png'),
        coat_weight=0.14, coat_roughness=0.24, normal_strength=0.65)
    mat_b = create_pbr_material('BDD_Sau',
        os.path.join(NHAN_DIR, 'sp12-bo-dam-dac/sau.png'),
        os.path.join(PBR_DIR, 'bdd_back_orm.png'),
        os.path.join(PBR_DIR, 'bdd_back_normal.png'),
        coat_weight=0.14, coat_roughness=0.24, normal_strength=0.65)
    return build_standing_pouch_1kg('sp12_bo_dam_dac_tui', 200.0, 278.0, 58.0, mat_f, mat_b, nu=52, nv=68)

def create_flodoxy_box():
    mats = {
        'truoc': create_pbr_material('Flo_Hop_Truoc',
            os.path.join(NHAN_DIR, 'sp03-flodoxy/truoc.png'),
            os.path.join(PBR_DIR, 'flo_truoc_orm.png'),
            os.path.join(PBR_DIR, 'flo_truoc_normal.png'),
            coat_weight=0.14, coat_roughness=0.26, normal_strength=0.45),
        'trai': create_pbr_material('Flo_Hop_Trai',
            os.path.join(NHAN_DIR, 'sp03-flodoxy/trai.png'),
            os.path.join(PBR_DIR, 'flo_trai_orm.png'),
            os.path.join(PBR_DIR, 'flo_trai_normal.png'),
            coat_weight=0.14, coat_roughness=0.26, normal_strength=0.45),
    }
    plain_mat = create_pbr_material('Flo_Hop_Plain',
        os.path.join(NHAN_DIR, 'sp03-flodoxy/sau.png'),
        os.path.join(PBR_DIR, 'flo_plain_orm.png'),
        os.path.join(PBR_DIR, 'flo_plain_normal.png'),
        coat_weight=0.12, coat_roughness=0.28, normal_strength=0.40)
    mats['phai'] = plain_mat
    mats['sau'] = plain_mat
    mats['tren'] = plain_mat
    mats['duoi'] = plain_mat
    return build_beveled_carton_box('sp03_flodoxy_hop', 122.0, 166.0, 114.0, 0.8, mats)

def create_flodoxy_sachet():
    mat_f = create_pbr_material('Flo_Goi_Truoc',
        os.path.join(NHAN_DIR, 'sp03-flodoxy/goi-truoc.png'),
        os.path.join(PBR_DIR, 'flo_goi_orm.png'),
        os.path.join(PBR_DIR, 'flo_goi_normal.png'),
        coat_weight=0.0, coat_roughness=0.40, normal_strength=0.38,
        ior=1.38, specular_ior_level=0.04, sheen_weight=0.0)
    mat_b = create_pbr_material('Flo_Goi_Sau',
        os.path.join(NHAN_DIR, 'sp03-flodoxy/goi-sau.png'),
        os.path.join(PBR_DIR, 'flo_goi_orm.png'),
        os.path.join(PBR_DIR, 'flo_goi_normal.png'),
        coat_weight=0.0, coat_roughness=0.40, normal_strength=0.38,
        ior=1.38, specular_ior_level=0.04, sheen_weight=0.0)
    return build_foil_sachet('sp03_flodoxy_goi', 118.0, 147.0, 16.0, mat_f, mat_b, nu=46, nv=60)

def create_detox_power_pouch():
    mat_f = create_pbr_material('Detox_Truoc',
        os.path.join(NHAN_DIR, 'sp08-detox-power/truoc.png'),
        os.path.join(PBR_DIR, 'detox_front_orm.png'),
        os.path.join(PBR_DIR, 'detox_front_normal.png'),
        coat_weight=0.04, coat_roughness=0.32, normal_strength=0.50,
        ior=1.42, specular_ior_level=0.10, sheen_weight=0.0)
    mat_b = create_pbr_material('Detox_Sau',
        os.path.join(NHAN_DIR, 'sp08-detox-power/sau.png'),
        os.path.join(PBR_DIR, 'detox_back_orm.png'),
        os.path.join(PBR_DIR, 'detox_back_normal.png'),
        coat_weight=0.04, coat_roughness=0.32, normal_strength=0.50,
        ior=1.42, specular_ior_level=0.10, sheen_weight=0.0)
    return build_standing_pouch_1kg('sp08_detox_power_tui', 204.0, 276.0, 58.0, mat_f, mat_b, nu=52, nv=68)

def create_nutrimax_pouch():
    mat_f = create_pbr_material('Nutri_Truoc',
        os.path.join(NHAN_DIR, 'sp10-nutrimax/truoc.png'),
        os.path.join(PBR_DIR, 'nutri_front_orm.png'),
        os.path.join(PBR_DIR, 'nutri_front_normal.png'),
        coat_weight=0.05, coat_roughness=0.32, normal_strength=0.48,
        ior=1.42, specular_ior_level=0.10, sheen_weight=0.0)
    mat_b = create_pbr_material('Nutri_Sau',
        os.path.join(NHAN_DIR, 'sp10-nutrimax/sau.png'),
        os.path.join(PBR_DIR, 'nutri_back_orm.png'),
        os.path.join(PBR_DIR, 'nutri_back_normal.png'),
        coat_weight=0.05, coat_roughness=0.32, normal_strength=0.48,
        ior=1.42, specular_ior_level=0.10, sheen_weight=0.0)
    return build_standing_pouch_1kg('sp10_nutrimax_tui', 162.0, 241.0, 52.0, mat_f, mat_b, nu=50, nv=66)

def create_gluco_kc_pouch():
    mat_f = create_pbr_material('Gluco_Truoc',
        os.path.join(NHAN_DIR, 'sp14-gluco-k-c/truoc.png'),
        os.path.join(PBR_DIR, 'gluco_front_orm.png'),
        os.path.join(PBR_DIR, 'gluco_front_normal.png'),
        coat_weight=0.04, coat_roughness=0.32, normal_strength=0.50,
        ior=1.42, specular_ior_level=0.10, sheen_weight=0.0)
    mat_b = create_pbr_material('Gluco_Sau',
        os.path.join(NHAN_DIR, 'sp14-gluco-k-c/sau.png'),
        os.path.join(PBR_DIR, 'gluco_back_orm.png'),
        os.path.join(PBR_DIR, 'gluco_back_normal.png'),
        coat_weight=0.04, coat_roughness=0.32, normal_strength=0.50,
        ior=1.42, specular_ior_level=0.10, sheen_weight=0.0)
    return build_standing_pouch_1kg('sp14_gluco_kc_tui', 204.0, 274.0, 58.0, mat_f, mat_b, nu=52, nv=68)

def create_canxi_khoang_pouch():
    mat_f = create_pbr_material('Canxi_Truoc',
        os.path.join(NHAN_DIR, 'sp15-canxi-khoang/truoc.png'),
        os.path.join(PBR_DIR, 'canxi_front_orm.png'),
        os.path.join(PBR_DIR, 'canxi_front_normal.png'),
        coat_weight=0.04, coat_roughness=0.34, normal_strength=0.48,
        ior=1.42, specular_ior_level=0.08, sheen_weight=0.0)
    mat_b = create_pbr_material('Canxi_Sau',
        os.path.join(NHAN_DIR, 'sp15-canxi-khoang/sau.png'),
        os.path.join(PBR_DIR, 'canxi_back_orm.png'),
        os.path.join(PBR_DIR, 'canxi_back_normal.png'),
        coat_weight=0.04, coat_roughness=0.34, normal_strength=0.48,
        ior=1.42, specular_ior_level=0.08, sheen_weight=0.0)
    return build_standing_pouch_1kg('sp15_canxi_khoang_tui', 200.0, 277.0, 58.0, mat_f, mat_b, nu=52, nv=68)

def create_allzyme_pouch():
    mat_f = create_pbr_material('Allzyme_Truoc',
        os.path.join(NHAN_DIR, 'sp17-allzyme/truoc.png'),
        os.path.join(PBR_DIR, 'allzyme_front_orm.png'),
        os.path.join(PBR_DIR, 'allzyme_front_normal.png'),
        coat_weight=0.04, coat_roughness=0.34, normal_strength=0.48,
        ior=1.42, specular_ior_level=0.08, sheen_weight=0.0)
    mat_b = create_pbr_material('Allzyme_Sau',
        os.path.join(NHAN_DIR, 'sp17-allzyme/sau.png'),
        os.path.join(PBR_DIR, 'allzyme_back_orm.png'),
        os.path.join(PBR_DIR, 'allzyme_back_normal.png'),
        coat_weight=0.04, coat_roughness=0.34, normal_strength=0.48,
        ior=1.42, specular_ior_level=0.08, sheen_weight=0.0)
    return build_standing_pouch_1kg('sp17_allzyme_tui', 204.0, 274.0, 58.0, mat_f, mat_b, nu=52, nv=68)
