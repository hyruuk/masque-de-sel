"""Where the two soles really are in each walk picture (px forward of the figure, px up). blender -b -P pied.py"""
import sys, os, json
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy, kit, models as A
from mathutils import Vector
R = {}
for army in ('red', 'teal'):
    for who in range(3):
        for k in range(16):
            f = (k / 16 + .5) % 1; kit.reset(); kit.POSE.clear(); kit.POSE.update(mode='walk', k=k, f=f, new=True); A.dress(army); A.soldier((0, 0, 0), 0, army, 'harpon' in sys.argv, f, who); bpy.context.view_layer.update()
            W = kit.POSE['hips'].matrix_world; L = [W @ Vector(kit.POSE['legs'][i][1]) for i in (1, 3)]; R[f'{army}{who}-{k}'] = [[round(q.x * 62, 2), round(q.y * 62, 2), round(q.z * 62, 2)] for q in L]
open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../pied-harpon.json' if 'harpon' in sys.argv else '../../pied.json'), 'w').write(json.dumps(R)); print('PIEDS')
