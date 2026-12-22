# Chụp lại ảnh studio từ .glb: python chup.py <sp> <góc,góc> [cỡ] [mẫu]
import sys, os, types, math
S=os.path.dirname(os.path.dirname(os.path.abspath(__file__))); sys.path.insert(0,S)
os.environ['RAW_RENDER_DIR']='/tmp/nhan/tho'; os.makedirs('/tmp/nhan/tho',exist_ok=True)
import bpy
src=open(S+'/blender_render_studio.py').read().split("if __name__ == '__main__':")[0]
a=src.index('    # Enable Apple M1'); b=src.index('    # Samples & Denoising'); src=src[:a]+"    scene.cycles.device='CPU'\n"+src[b:]
g={'__file__':S+'/blender_render_studio.py','__name__':'chup'}; exec(compile(src,'studio','exec'),g)
sp,goc=sys.argv[1],sys.argv[2].split(','); co=int(sys.argv[3]) if len(sys.argv)>3 else 2000; mau=int(sys.argv[4]) if len(sys.argv)>4 else 48
g['clear_scene'](); g['configure_cycles_studio'](); sc=bpy.context.scene; sc.cycles.samples=mau; sc.render.resolution_x=sc.render.resolution_y=co
bpy.ops.import_scene.gltf(filepath=os.environ.get('GLB','/tmp/nhan/glb')+'/'+sp+'.glb'); bpy.context.view_layer.update()
from mathutils import Vector
T={'sp05-oxytetra-50':(-32,20,3.15),'sp03-flodoxy':(-32,20,3.15),'sp01-gentadox':(-35,21,3.35),'sp05-oxytetra-50-hop':(-35,21,3.35),'sp05-oxytetra-50-goi':(-28,16,3.30)}
az,el,dm=T.get(sp,(-28,16,3.25)); tui=sp[:4] in('sp08','sp10','sp12','sp14','sp15','sp17')
c,_,sm=g['compute_scene_bounds'](); aim=Vector((c.x,c.y,c.z*.95))
for k in goc:
    A,E,D={'truoc':(0,5,dm),'sau':(180,5,dm),'nghieng':(az,el,dm*1.07)}[k]
    g['setup_three_point_lights_and_camera'](aim,sm*D,A,E,fov_mm=85.0,anti_glare_pouch=tui)
    sc.render.filepath=f'/tmp/nhan/tho/{sp}-{k}.png'; bpy.ops.render.render(write_still=True); print('XONG',sp,k,flush=True)
