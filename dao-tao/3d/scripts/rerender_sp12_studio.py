import os
import sys

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, SCRIPT_DIR)

from blender_scene_lib import clear_scene, create_bo_dam_dac_pouch, _IMG_CACHE
from blender_render_studio import configure_cycles_studio, render_three_angles

if __name__ == '__main__':
    _IMG_CACHE.clear()
    clear_scene()
    configure_cycles_studio()
    create_bo_dam_dac_pouch()
    render_three_angles('sp12-bo-dam-dac', nghieng_az=-28.0, nghieng_el=16.0, dist_mult=3.25)
    print('COMPLETED_SP12_RERENDER')
