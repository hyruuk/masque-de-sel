"""Where the muzzle is (forward, left, up in cells) while a soldier aims and kicks. blender -b -P bouche.py"""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy, kit, models as A, pose as J
from mathutils import Vector
for army, L in (('red', .69), ('teal', 1.18)):
    for who in range(3):
        for k in (0, 1):
            kit.reset(); kit.POSE.clear(); kit.POSE.update(mode='tir', k=k, f=0, new=True); A.dress(army); A.soldier((0, 0, 0), 0, army, False, 0.0, who); bpy.context.view_layer.update()
            P, yaw, pitch = J.carried(None, 0, 0); at, q = A.along(P, yaw, pitch); print('BOUCHE', army, who, 'aim' if k == 0 else 'kick', [round(v, 2) for v in kit.POSE['chest'].matrix_world @ Vector(at(L, 0, .035))])
