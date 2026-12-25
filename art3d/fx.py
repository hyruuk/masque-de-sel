"""Bakes explosion flipbooks from real fire and smoke volumes: 3 variants, 18 frames.
Usage: blender -b --factory-startup -P fx.py -- OUTDIR VARIANT"""
import sys, os, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
argv = sys.argv[sys.argv.index('--') + 1:]; sys.argv = [sys.argv[0], '--', argv[0], '']
import bpy, bmesh
from mathutils import Vector
from kit import *
import kit
from bake import stage
out, var = argv[0], int(argv[1]); FR = 18; os.makedirs(f'{out}/burst-{var}', exist_ok=True)
for fr in range(FR):
    t = fr / (FR - 1); reset(); sc, co = stage()
    for o in list(sc.objects):
        if getattr(o, 'is_shadow_catcher', False): bpy.data.objects.remove(o)
    e = math.radians(50); d = Vector((0, -math.cos(e), math.sin(e))); co.data.ortho_scale = 5; co.location = Vector((0, 0, 1.2)) + d * 40; co.rotation_euler = (-d).to_track_quat('-Z', 'Y').to_euler()
    sc.render.resolution_x = sc.render.resolution_y = 310; sc.cycles.samples = 24; sc.cycles.volume_bounces = 2
    m = bpy.data.materials.new('v'); m.use_nodes = True; m.node_tree.nodes.clear(); n = N(m); o = n.new('ShaderNodeOutputMaterial'); v = n.new('ShaderNodeVolumePrincipled'); n.link(v.outputs[0], o.inputs['Volume'])
    g = n.new('ShaderNodeNewGeometry'); sh = n.new('ShaderNodeVectorMath', operation='ADD'); n.link(g.outputs['Position'], sh.inputs[0]); sh.inputs[1].default_value = (var * 5.7, var * 2.3 + t * .3, -t * 1.6 + var); nz = n.noise(sh.outputs[0], 1.35, 9, .64)
    # A rising, swelling ball that tears into smoke.
    grow = 1 - (1 - t) ** 3; R = .35 + 1.05 * grow; cz = .35 + 1.15 * grow
    c = n.new('ShaderNodeVectorMath', operation='SUBTRACT'); n.link(g.outputs['Position'], c.inputs[0]); c.inputs[1].default_value = (t * .5, 0, cz); l = n.new('ShaderNodeVectorMath', operation='LENGTH'); n.link(c.outputs[0], l.inputs[0])
    q = n.math('ADD', n.math('SUBTRACT', 1.0, n.math('DIVIDE', l.outputs['Value'], R)), n.math('MULTIPLY', n.math('SUBTRACT', nz, .5), 2.4 + 1.6 * t))
    n.put(v.inputs['Density'], n.math('MULTIPLY', n.ramp(q, .02 + .3 * t, .5 + .35 * t), 13 * (1 - t) ** 1.25 + .02)); n.put(v.inputs['Color'], n.mix(nz, c4('#2a2020'), c4('#9a8578')))
    heat = max(0, 1 - t * 1.75); n.put(v.inputs['Emission Strength'], n.math('MULTIPLY', n.math('POWER', n.ramp(q, .15 + .75 * t, .9 + .8 * t), 1.5), 95 * heat ** 1.4)); n.put(v.inputs['Emission Color'], n.mix(n.ramp(q, .3, 1.2), c4('#ff3606'), c4('#ffb65a')))
    kit._parent = None; bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1); bmesh.ops.scale(bm, verts=bm.verts, vec=(4.6, 4.6, 3.8)); b = finish(bm, m, (.2, 0, 1.75))
    sc.render.filepath = os.path.abspath(f'{out}/burst-{var}/{fr:02d}-00.png'); bpy.ops.render.render(write_still=True)
print('BAKED burst', var)
