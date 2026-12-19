import os
import sys
import math
import bpy
from mathutils import Vector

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

RAW_RENDER_DIR = os.environ.get('RAW_RENDER_DIR', '/Users/namdepchai/.gemini/antigravity/brain/e778e39c-919d-47f2-b545-f9422821b35c/scratch/raw_renders')
os.makedirs(RAW_RENDER_DIR, exist_ok=True)

def configure_cycles_studio():
    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'

    # Enable Apple M1 Pro 14-core Metal GPU
    prefs = bpy.context.preferences.addons['cycles'].preferences
    prefs.compute_device_type = 'METAL'
    prefs.get_devices()
    for d in prefs.devices:
        d.use = (d.type == 'METAL')
    scene.cycles.device = 'GPU'

    # Samples & Denoising (fast adaptive Cycles on Metal GPU)
    scene.cycles.samples = 48
    scene.cycles.use_adaptive_sampling = True
    scene.cycles.adaptive_threshold = 0.018
    scene.cycles.use_denoising = True
    scene.cycles.max_bounces = 4
    scene.cycles.diffuse_bounces = 2
    scene.cycles.glossy_bounces = 2

    # Resolution: 2000 x 2000 px (Bước 2.5)
    scene.render.resolution_x = 2000
    scene.render.resolution_y = 2000
    scene.render.resolution_percentage = 100
    scene.render.film_transparent = True
    scene.render.image_settings.file_format = 'PNG'
    scene.render.image_settings.color_mode = 'RGBA'
    scene.render.image_settings.color_depth = '8'

    # Color management: Standard (Bước 2A: "quản lý màu ở chế độ Standard, không dùng Filmic hay AgX")
    scene.display_settings.display_device = 'sRGB'
    scene.view_settings.view_transform = 'Standard'
    scene.view_settings.look = 'None'
    scene.view_settings.exposure = 0.0
    scene.view_settings.gamma = 1.0

    # Neutral studio environment fill (full 0.34 diffuse fill; low 0.04 glossy ray bounce so curved pouches never get milky white sky veil)
    world = bpy.data.worlds.new('StudioWorld')
    scene.world = world
    nt = world.node_tree
    nt.nodes.clear()
    lp = nt.nodes.new('ShaderNodeLightPath')
    bg_diff = nt.nodes.new('ShaderNodeBackground')
    bg_diff.inputs['Color'].default_value = (1.0, 1.0, 1.0, 1.0)
    bg_diff.inputs['Strength'].default_value = 0.34
    bg_gloss = nt.nodes.new('ShaderNodeBackground')
    bg_gloss.inputs['Color'].default_value = (1.0, 1.0, 1.0, 1.0)
    bg_gloss.inputs['Strength'].default_value = 0.0
    mix_s = nt.nodes.new('ShaderNodeMixShader')
    nt.links.new(lp.outputs['Is Glossy Ray'], mix_s.inputs['Fac'])
    nt.links.new(bg_diff.outputs['Background'], mix_s.inputs[1])
    nt.links.new(bg_gloss.outputs['Background'], mix_s.inputs[2])
    out = nt.nodes.new('ShaderNodeOutputWorld')
    nt.links.new(mix_s.outputs['Shader'], out.inputs['Surface'])

    # Shadow Catcher Ground Disc at Z = 0 (sized cleanly to shadow footprint so empty background traces in 0 bounces!)
    bpy.ops.mesh.primitive_circle_add(vertices=64, radius=0.38, fill_type='NGON', location=(0.0, 0.0, -0.0001))
    ground = bpy.context.active_object
    ground.name = 'ShadowCatcherGround'
    ground.is_shadow_catcher = True
    gmat = bpy.data.materials.new('GroundMat')
    gbsdf = gmat.node_tree.nodes.get('Principled BSDF')
    if gbsdf:
        gbsdf.inputs['Base Color'].default_value = (0.95, 0.95, 0.95, 1.0)
        gbsdf.inputs['Roughness'].default_value = 0.85
    ground.data.materials.append(gmat)
    return ground

def look_at(obj, target_vec: Vector):
    direction = target_vec - obj.location
    rot_quat = direction.to_track_quat('-Z', 'Y')
    obj.rotation_euler = rot_quat.to_euler()

def setup_three_point_lights_and_camera(
    target_center: Vector,
    radius: float,
    cam_az_deg: float,
    cam_el_deg: float,
    fov_mm: float = 85.0,
    anti_glare_pouch: bool = False,
):
    """
    Place camera at (cam_az_deg, cam_el_deg) where az=0 is Front (-Y), az=-35 is Front-Left, az=180 is Back (+Y).
    Place 3 soft area lights RELATIVE to the camera azimuth (Bước 2A:
      1. Key softbox at +48 deg off camera, elevation 38 deg (outside specular reflection cone at 0/180 deg -> zero label glare!)
      2. Fill softbox opposite at -52 deg off camera, elevation 28 deg, weaker than Key
      3. Rim softbox behind product at +158 deg off camera, elevation 46 deg)
    """
    # Remove previous lights/cameras
    for o in list(bpy.context.scene.objects):
        if o.type in ('LIGHT', 'CAMERA'):
            bpy.data.objects.remove(o, do_unlink=True)

    def spherical_pos(az_deg, el_deg, dist):
        az = math.radians(az_deg)
        el = math.radians(el_deg)
        # az=0 -> (0, -1, 0), az=-90 -> (-1, 0, 0), az=+90 -> (+1, 0, 0), az=180 -> (0, +1, 0)
        x = dist * math.cos(el) * math.sin(az)
        y = -dist * math.cos(el) * math.cos(az)
        z = dist * math.sin(el)
        return target_center + Vector((x, y, z))

    # Camera
    cam_data = bpy.data.cameras.new('StudioCam')
    cam_data.lens = fov_mm
    cam_data.sensor_width = 36.0
    cam_obj = bpy.data.objects.new('StudioCam', cam_data)
    bpy.context.collection.objects.link(cam_obj)
    cam_obj.location = spherical_pos(cam_az_deg, cam_el_deg, radius)
    look_at(cam_obj, target_center)
    bpy.context.scene.camera = cam_obj

    light_dist = max(0.85, radius * 1.15)
    scale_f = (light_dist / 0.95) ** 2

    def add_area_light(name, rel_az, el, dist, energy, size_x, size_y):
        ldata = bpy.data.lights.new(name=name, type='AREA')
        ldata.shape = 'RECTANGLE'
        ldata.size = size_x
        ldata.size_y = size_y
        ldata.energy = energy * scale_f
        ldata.color = (1.0, 1.0, 1.0)
        lobj = bpy.data.objects.new(name, ldata)
        bpy.context.collection.objects.link(lobj)
        lobj.location = spherical_pos(cam_az_deg + rel_az, el, dist)
        look_at(lobj, target_center)
        return lobj

    if anti_glare_pouch:
        # Wider key/fill azimuth (+/-68..70 deg) & balanced diffuse energy so white paper stays crisp ~245 while curved pouch belly gets ZERO white specular veil
        k = add_area_light('KeyLight', rel_az=+68.0, el=40.0, dist=light_dist, energy=3.95, size_x=0.42, size_y=0.54)
        f = add_area_light('FillLight', rel_az=-70.0, el=28.0, dist=light_dist * 1.05, energy=1.98, size_x=0.46, size_y=0.56)
        r = add_area_light('RimLight', rel_az=+158.0, el=46.0, dist=light_dist * 0.95, energy=2.25, size_x=0.52, size_y=0.52)
        for lobj in (k, f):
            if hasattr(lobj.data, 'specular_factor'):
                lobj.data.specular_factor = 0.25
    else:
        # 1. Key Light (45-52 deg off camera, soft large rectangle -> soft ground shadow, zero front glare)
        add_area_light('KeyLight', rel_az=+52.0, el=38.0, dist=light_dist, energy=3.1, size_x=0.60, size_y=0.75)
        # 2. Fill Light (opposite -54 deg, weaker)
        add_area_light('FillLight', rel_az=-54.0, el=26.0, dist=light_dist * 1.05, energy=1.55, size_x=0.70, size_y=0.80)
        # 3. Rim Light (behind at +158 deg, highlights beveled edges & pouch shoulders)
        add_area_light('RimLight', rel_az=+158.0, el=46.0, dist=light_dist * 0.95, energy=2.3, size_x=0.55, size_y=0.55)

def compute_scene_bounds():
    mins = Vector((1e9, 1e9, 1e9))
    maxs = Vector((-1e9, -1e9, -1e9))
    for obj in bpy.context.scene.objects:
        if obj.type == 'MESH' and not obj.is_shadow_catcher:
            for corner in obj.bound_box:
                wc = obj.matrix_world @ Vector(corner)
                mins.x = min(mins.x, wc.x); mins.y = min(mins.y, wc.y); mins.z = min(mins.z, wc.z)
                maxs.x = max(maxs.x, wc.x); maxs.y = max(maxs.y, wc.y); maxs.z = max(maxs.z, wc.z)
    center = 0.5 * (mins + maxs)
    # Shift target slightly down (~4% of height) to leave room below for soft ground shadow
    span = max(maxs.x - mins.x, maxs.y - mins.y, maxs.z - mins.z)
    return center, maxs - mins, span

def render_three_angles(
    prefix: str,
    nghieng_az: float = -34.0,
    nghieng_el: float = 21.0,
    dist_mult: float = 3.35,
    anti_glare_pouch: bool = False,
):
    center, dims, span = compute_scene_bounds()
    # Aim slightly below geometric center so product + ground shadow sit harmoniously centered in 2000x2000 frame
    aim = Vector((center.x, center.y, center.z * 0.95))

    angles = [
        ('truoc', 0.0, 5.0, span * dist_mult),
        ('sau', 180.0, 5.0, span * dist_mult),
        ('nghieng', nghieng_az, nghieng_el, span * (dist_mult * 1.07)),
    ]
    for suffix, az, el, dist in angles:
        setup_three_point_lights_and_camera(aim, dist, az, el, fov_mm=85.0, anti_glare_pouch=anti_glare_pouch)
        out_p = os.path.join(RAW_RENDER_DIR, f'{prefix}-{suffix}.png')
        bpy.context.scene.render.filepath = out_p
        bpy.ops.render.render(write_still=True)
        print(f'Rendered raw RGBA: {prefix}-{suffix}.png')

if __name__ == '__main__':
    # 1. sp01-gentadox
    _IMG_CACHE.clear()
    clear_scene()
    configure_cycles_studio()
    create_gentadox_box()
    render_three_angles('sp01-gentadox', nghieng_az=-35.0, nghieng_el=21.0, dist_mult=3.35)

    # 2. sp05-oxytetra-50 (Combo Hop + Goi)
    _IMG_CACHE.clear()
    clear_scene()
    configure_cycles_studio()
    hop = create_oxytetra_box()
    goi = create_oxytetra_sachet()
    hop.location = (-0.068, 0.005, 0.0)
    goi.location = (0.072, -0.018, 0.0)
    goi.rotation_euler = (math.radians(4.0), 0.0, 0.0)
    bpy.context.view_layer.update()
    render_three_angles('sp05-oxytetra-50', nghieng_az=-32.0, nghieng_el=20.0, dist_mult=3.15)

    # 2b. sp05-oxytetra-50-hop (Standalone Box)
    _IMG_CACHE.clear()
    clear_scene()
    configure_cycles_studio()
    create_oxytetra_box()
    render_three_angles('sp05-oxytetra-50-hop', nghieng_az=-35.0, nghieng_el=21.0, dist_mult=3.35)

    # 2c. sp05-oxytetra-50-goi (Standalone Sachet)
    _IMG_CACHE.clear()
    clear_scene()
    configure_cycles_studio()
    create_oxytetra_sachet()
    render_three_angles('sp05-oxytetra-50-goi', nghieng_az=-28.0, nghieng_el=16.0, dist_mult=3.30)

    # 3. sp12-bo-dam-dac (Standing 1KG Pouch)
    _IMG_CACHE.clear()
    clear_scene()
    configure_cycles_studio()
    create_bo_dam_dac_pouch()
    render_three_angles('sp12-bo-dam-dac', nghieng_az=-28.0, nghieng_el=16.0, dist_mult=3.25)
