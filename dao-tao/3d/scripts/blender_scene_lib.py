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


def build_hdpe_bottle_with_partial_label(
    obj_name: str,
    diam_mm: float,
    height_mm: float,
    body_profile_norm: list,
    cap_z0_mm: float,
    cap_z1_mm: float,
    cap_diam_mm: float,
    lbl_z0_mm: float,
    lbl_z1_mm: float,
    lbl_half_angle_deg: float,
    mat_body,
    mat_cap,
    mat_label,
    n_seg_body: int = 72,
    n_ribs_cap: int = 54,
):
    """
    Build a realistic round HDPE bottle centered on (0,0), resting on Z=0, facing -Y (glTF +Z):
      1. Full 360-deg revolved HDPE bottle body (plain bottle color on all non-labeled sides/back!)
      2. Knurled/ribbed screw cap + tamper ring (Roughness ~0.40, true cap color)
      3. Separate thin 0.18 mm raised partial-arc label sleeve ONLY over [-lbl_half_angle_deg, +lbl_half_angle_deg]
         facing Front (-Y), with visible 0.18 mm edge step (Bước 2A + 1-angle bottle rule: zero repeating/hallucination!).
    """
    R_max = 0.5 * diam_mm * 0.001
    H_tot = height_mm * 0.001

    mesh = bpy.data.meshes.new(obj_name + '_mesh')
    obj = bpy.data.objects.new(obj_name, mesh)
    bpy.context.collection.objects.link(obj)
    obj.data.materials.append(mat_body)   # 0
    obj.data.materials.append(mat_cap)    # 1
    obj.data.materials.append(mat_label)  # 2

    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.new('UVMap')

    # --- Part A: Revolved HDPE Bottle Body (material 0) ---
    rings = []
    for z_n, r_n in body_profile_norm:
        z = z_n * H_tot
        r = r_n * R_max
        ring = []
        for i in range(n_seg_body):
            # phi=0 -> Front (-Y): x = r*sin(phi), y = -r*cos(phi)
            phi = 2.0 * math.pi * i / float(n_seg_body)
            ring.append(bm.verts.new((r * math.sin(phi), -r * math.cos(phi), z)))
        rings.append((z_n, ring))

    # Bottom center fan (slight concave punt at Z = 0.0015)
    v_bot_c = bm.verts.new((0.0, 0.0, 0.0012))
    first_ring = rings[0][1]
    for i in range(n_seg_body):
        inext = (i + 1) % n_seg_body
        f = bm.faces.new([v_bot_c, first_ring[inext], first_ring[i]])
        f.material_index = 0
        f.smooth = True
        for lp in f.loops:
            lp[uv_layer].uv = (0.5, 0.02)

    for k in range(len(rings) - 1):
        v0_uv, r0 = rings[k]
        v1_uv, r1 = rings[k + 1]
        for i in range(n_seg_body):
            inext = (i + 1) % n_seg_body
            u0 = i / float(n_seg_body)
            u1 = (i + 1) / float(n_seg_body)
            f = bm.faces.new([r0[i], r0[inext], r1[inext], r1[i]])
            f.material_index = 0
            f.smooth = True
            for lp, uv in zip(f.loops, [(u0, v0_uv), (u1, v0_uv), (u1, v1_uv), (u0, v1_uv)]):
                lp[uv_layer].uv = uv

    # Close top of neck under cap
    v_top_neck = bm.verts.new((0.0, 0.0, rings[-1][0] * H_tot))
    last_ring = rings[-1][1]
    for i in range(n_seg_body):
        inext = (i + 1) % n_seg_body
        f = bm.faces.new([last_ring[i], last_ring[inext], v_top_neck])
        f.material_index = 0
        f.smooth = True
        for lp in f.loops:
            lp[uv_layer].uv = (0.5, 0.98)

    # --- Part B: Ribbed Screw Cap + Tamper Band (material 1) ---
    n_cap = n_ribs_cap * 2
    rc = 0.5 * cap_diam_mm * 0.001
    zc0 = cap_z0_mm * 0.001
    zc1 = cap_z1_mm * 0.001
    ch = zc1 - zc0
    # Cap vertical levels: tamper ring bottom, tamper gap, main ribbed skirt, top bevel, flat top
    cap_levels = [
        (zc0, rc * 1.015, False),
        (zc0 + 0.13 * ch, rc * 1.015, False),
        (zc0 + 0.15 * ch, rc * 0.965, False),
        (zc0 + 0.19 * ch, rc * 1.000, True),
        (zc0 + 0.91 * ch, rc * 0.992, True),
        (zc0 + 0.97 * ch, rc * 0.950, False),
        (zc1, rc * 0.890, False),
    ]
    cap_rings = []
    for idx_l, (zc, r_base, ribbed) in enumerate(cap_levels):
        cring = []
        for i in range(n_cap):
            phi = 2.0 * math.pi * i / float(n_cap)
            rib_dr = (0.00042 if (i % 2 == 0) else -0.00025) if ribbed else 0.0
            rr = r_base + rib_dr
            cring.append(bm.verts.new((rr * math.sin(phi), -rr * math.cos(phi), zc)))
        cap_rings.append((idx_l / float(len(cap_levels) - 1), cring, ribbed))

    v_cap_bot = bm.verts.new((0.0, 0.0, zc0))
    for i in range(n_cap):
        inext = (i + 1) % n_cap
        f = bm.faces.new([v_cap_bot, cap_rings[0][1][inext], cap_rings[0][1][i]])
        f.material_index = 1
        f.smooth = False
        for lp in f.loops:
            lp[uv_layer].uv = (0.5, 0.1)

    for k in range(len(cap_rings) - 1):
        v0_uv, r0, rib0 = cap_rings[k]
        v1_uv, r1, rib1 = cap_rings[k + 1]
        use_smooth = not (rib0 and rib1)
        for i in range(n_cap):
            inext = (i + 1) % n_cap
            f = bm.faces.new([r0[i], r0[inext], r1[inext], r1[i]])
            f.material_index = 1
            f.smooth = use_smooth
            for lp, uv in zip(f.loops, [(0.2, v0_uv), (0.8, v0_uv), (0.8, v1_uv), (0.2, v1_uv)]):
                lp[uv_layer].uv = uv

    v_cap_top = bm.verts.new((0.0, 0.0, zc1))
    top_cring = cap_rings[-1][1]
    for i in range(n_cap):
        inext = (i + 1) % n_cap
        f = bm.faces.new([top_cring[i], top_cring[inext], v_cap_top])
        f.material_index = 1
        f.smooth = True
        for lp in f.loops:
            lp[uv_layer].uv = (0.5, 0.9)

    # --- Part C: Thin Raised Partial-Arc Front Label Sleeve (0.18 mm step, ONLY visible front arc!) ---
    nu_l = 48
    nv_l = 56
    zl0 = lbl_z0_mm * 0.001
    zl1 = lbl_z1_mm * 0.001
    th_max = math.radians(lbl_half_angle_deg)

    # Interpolate cylinder body radius at label height + 0.18 mm label thickness
    zs_prof = [p[0] * H_tot for p in body_profile_norm]
    rs_prof = [p[1] * R_max for p in body_profile_norm]

    def body_r_at_z(z_val):
        for idx in range(len(zs_prof) - 1):
            if zs_prof[idx] <= z_val <= zs_prof[idx + 1]:
                t = (z_val - zs_prof[idx]) / max(1e-6, zs_prof[idx + 1] - zs_prof[idx])
                return rs_prof[idx] * (1.0 - t) + rs_prof[idx + 1] * t
        return R_max

    lbl_outer = [[None] * (nu_l + 1) for _ in range(nv_l + 1)]
    lbl_inner = [[None] * (nu_l + 1) for _ in range(nv_l + 1)]
    for j in range(nv_l + 1):
        v = j / float(nv_l)
        z = zl0 + v * (zl1 - zl0)
        rb = body_r_at_z(z)
        ro = rb + 0.00018  # 0.18 mm raised label thickness
        ri = rb + 0.00001
        for i in range(nu_l + 1):
            u = i / float(nu_l)
            # u=0 -> Left (-X, theta=-th_max), u=1 -> Right (+X, theta=+th_max), center u=0.5 -> Front (-Y)
            th = -th_max + 2.0 * th_max * u
            lbl_outer[j][i] = bm.verts.new((ro * math.sin(th), -ro * math.cos(th), z))
            if i == 0 or i == nu_l or j == 0 or j == nv_l:
                lbl_inner[j][i] = bm.verts.new((ri * math.sin(th), -ri * math.cos(th), z))

    for j in range(nv_l):
        v0, v1 = j / float(nv_l), (j + 1) / float(nv_l)
        for i in range(nu_l):
            u0, u1 = i / float(nu_l), (i + 1) / float(nu_l)
            # Outward normal is -Y / radial outward: viewed from outside, (i,j)->(i+1,j)->(i+1,j+1)->(i,j+1) is CCW!
            f = bm.faces.new([lbl_outer[j][i], lbl_outer[j][i + 1], lbl_outer[j + 1][i + 1], lbl_outer[j + 1][i]])
            f.material_index = 2
            f.smooth = True
            for lp, uv in zip(f.loops, [(u0, v0), (u1, v0), (u1, v1), (u0, v1)]):
                lp[uv_layer].uv = uv

    # Stitch visible 0.18 mm paper label edge around all 4 sides of the partial-arc label!
    def add_lbl_edge(va, vb, vc, vd, uv_pt):
        f = bm.faces.new([va, vb, vc, vd])
        f.material_index = 2
        f.smooth = False
        for lp in f.loops:
            lp[uv_layer].uv = uv_pt

    for i in range(nu_l):
        um = (i + 0.5) / float(nu_l)
        add_lbl_edge(lbl_inner[0][i], lbl_inner[0][i + 1], lbl_outer[0][i + 1], lbl_outer[0][i], (um, 0.005))
        add_lbl_edge(lbl_outer[nv_l][i], lbl_outer[nv_l][i + 1], lbl_inner[nv_l][i + 1], lbl_inner[nv_l][i], (um, 0.995))
    for j in range(nv_l):
        vm = (j + 0.5) / float(nv_l)
        add_lbl_edge(lbl_inner[j][0], lbl_outer[j][0], lbl_outer[j + 1][0], lbl_inner[j + 1][0], (0.005, vm))
        add_lbl_edge(lbl_outer[j][nu_l], lbl_inner[j][nu_l], lbl_inner[j + 1][nu_l], lbl_outer[j + 1][nu_l], (0.995, vm))

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()
    return obj


def create_bogaru_bottle():
    # BOGARU 1000ml white HDPE round bottle: Diam 88 mm x Height 240 mm (estimated from 6160x6160 profile)
    mat_body = create_pbr_material('Bogaru_Body',
        os.path.join(PBR_DIR, 'bogaru_body_base.png'),
        os.path.join(PBR_DIR, 'bogaru_body_orm.png'),
        os.path.join(PBR_DIR, 'bogaru_body_normal.png'),
        coat_weight=0.05, coat_roughness=0.35, normal_strength=0.35,
        ior=1.46, specular_ior_level=0.32, sheen_weight=0.0)
    mat_cap = create_pbr_material('Bogaru_Cap',
        os.path.join(PBR_DIR, 'bogaru_cap_base.png'),
        os.path.join(PBR_DIR, 'bogaru_cap_orm.png'),
        os.path.join(PBR_DIR, 'bogaru_cap_normal.png'),
        coat_weight=0.04, coat_roughness=0.38, normal_strength=0.30,
        ior=1.46, specular_ior_level=0.30, sheen_weight=0.0)
    mat_lbl = create_pbr_material('Bogaru_Label',
        os.path.join(NHAN_DIR, 'sp07-bogaru/truoc.png'),
        os.path.join(PBR_DIR, 'bogaru_lbl_orm.png'),
        os.path.join(PBR_DIR, 'bogaru_lbl_normal.png'),
        coat_weight=0.02, coat_roughness=0.36, normal_strength=0.35,
        ior=1.42, specular_ior_level=0.08, sheen_weight=0.0)

    # Exact normalized (z/H, r/R_max) profile measured from Bogaru Nano.jpg (H=240mm, D_max=88mm)
    profile = [
        (0.000, 0.880),
        (0.012, 0.960),
        (0.032, 0.992),
        (0.060, 1.000),  # bottom molded base ring
        (0.105, 0.998),
        (0.125, 0.985),  # main cylinder body
        (0.735, 0.983),
        (0.770, 0.998),  # shoulder bead ring
        (0.798, 0.975),
        (0.830, 0.890),  # rounded shoulder taper
        (0.858, 0.720),
        (0.878, 0.560),  # neck base
        (0.895, 0.530),
        (0.960, 0.530),  # neck thread cylinder inside cap
    ]
    return build_hdpe_bottle_with_partial_label(
        'sp07_bogaru_chai',
        diam_mm=88.0,
        height_mm=240.0,
        body_profile_norm=profile,
        cap_z0_mm=212.5,
        cap_z1_mm=240.0,
        cap_diam_mm=50.5,
        lbl_z0_mm=31.2,
        lbl_z1_mm=169.7,
        lbl_half_angle_deg=70.0,
        mat_body=mat_body,
        mat_cap=mat_cap,
        mat_label=mat_lbl,
    )


def create_bencid_100_bottle():
    # BENCID 100 (BIO-NANO CLEAN) 1000ml royal-blue HDPE bottle with red ribbed cap: Diam 86 mm x Height 245 mm
    mat_body = create_pbr_material('Bencid_Body',
        os.path.join(PBR_DIR, 'bencid_body_base.png'),
        os.path.join(PBR_DIR, 'bencid_body_orm.png'),
        os.path.join(PBR_DIR, 'bencid_body_normal.png'),
        coat_weight=0.06, coat_roughness=0.34, normal_strength=0.35,
        ior=1.46, specular_ior_level=0.32, sheen_weight=0.0)
    mat_cap = create_pbr_material('Bencid_Cap',
        os.path.join(PBR_DIR, 'bencid_cap_base.png'),
        os.path.join(PBR_DIR, 'bencid_cap_orm.png'),
        os.path.join(PBR_DIR, 'bencid_cap_normal.png'),
        coat_weight=0.05, coat_roughness=0.38, normal_strength=0.30,
        ior=1.46, specular_ior_level=0.30, sheen_weight=0.0)
    mat_lbl = create_pbr_material('Bencid_Label',
        os.path.join(NHAN_DIR, 'sp18-bencid-100/truoc.png'),
        os.path.join(PBR_DIR, 'bencid_lbl_orm.png'),
        os.path.join(PBR_DIR, 'bencid_lbl_normal.png'),
        coat_weight=0.02, coat_roughness=0.36, normal_strength=0.35,
        ior=1.42, specular_ior_level=0.08, sheen_weight=0.0)

    profile = [
        (0.000, 0.850),
        (0.014, 0.945),
        (0.038, 0.985),
        (0.070, 0.998),  # bottom molded base ring
        (0.110, 0.984),  # main cylinder body
        (0.735, 0.986),
        (0.773, 1.000),  # upper shoulder ring
        (0.805, 0.982),
        (0.840, 0.910),  # shoulder curve
        (0.870, 0.760),
        (0.888, 0.555),  # neck base
        (0.905, 0.540),
        (0.960, 0.540),
    ]
    return build_hdpe_bottle_with_partial_label(
        'sp18_bencid_100_chai',
        diam_mm=86.0,
        height_mm=245.0,
        body_profile_norm=profile,
        cap_z0_mm=217.5,
        cap_z1_mm=245.0,
        cap_diam_mm=50.0,
        lbl_z0_mm=36.4,
        lbl_z1_mm=176.8,
        lbl_half_angle_deg=70.0,
        mat_body=mat_body,
        mat_cap=mat_cap,
        mat_label=mat_lbl,
    )


def create_good_kill_bottle():
    # GOOD KILL 800ml slim-neck navy plastic bottle with white ribbed cap: Diam 80 mm x Height 224 mm
    mat_body = create_pbr_material('GoodKill_Body',
        os.path.join(PBR_DIR, 'goodkill_body_base.png'),
        os.path.join(PBR_DIR, 'goodkill_body_orm.png'),
        os.path.join(PBR_DIR, 'goodkill_body_normal.png'),
        coat_weight=0.06, coat_roughness=0.32, normal_strength=0.35,
        ior=1.46, specular_ior_level=0.32, sheen_weight=0.0)
    mat_cap = create_pbr_material('GoodKill_Cap',
        os.path.join(PBR_DIR, 'goodkill_cap_base.png'),
        os.path.join(PBR_DIR, 'goodkill_cap_orm.png'),
        os.path.join(PBR_DIR, 'goodkill_cap_normal.png'),
        coat_weight=0.04, coat_roughness=0.38, normal_strength=0.30,
        ior=1.46, specular_ior_level=0.30, sheen_weight=0.0)
    mat_lbl = create_pbr_material('GoodKill_Label',
        os.path.join(NHAN_DIR, 'sp20-good-kill/truoc.png'),
        os.path.join(PBR_DIR, 'goodkill_lbl_orm.png'),
        os.path.join(PBR_DIR, 'goodkill_lbl_normal.png'),
        coat_weight=0.02, coat_roughness=0.36, normal_strength=0.35,
        ior=1.42, specular_ior_level=0.08, sheen_weight=0.0)

    profile = [
        (0.000, 0.860),
        (0.015, 0.960),
        (0.035, 1.000),  # cylinder base
        (0.625, 1.000),  # top of cylindrical label zone
        (0.665, 0.950),
        (0.710, 0.800),  # smooth conical shoulder
        (0.755, 0.560),
        (0.785, 0.380),  # slender neck base
        (0.925, 0.365),  # slender neck top under white cap
        (0.960, 0.355),
    ]
    return build_hdpe_bottle_with_partial_label(
        'sp20_good_kill_chai',
        diam_mm=80.0,
        height_mm=224.0,
        body_profile_norm=profile,
        cap_z0_mm=207.2,
        cap_z1_mm=224.0,
        cap_diam_mm=29.5,
        lbl_z0_mm=7.4,
        lbl_z1_mm=139.6,
        lbl_half_angle_deg=58.0,
        mat_body=mat_body,
        mat_cap=mat_cap,
        mat_label=mat_lbl,
        n_ribs_cap=40,
    )
