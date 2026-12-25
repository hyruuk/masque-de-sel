"""Bakes game sprites: 16 headings (and walk frames) with their own ground shadow, same camera and sun as the map.
Usage: blender -b --factory-startup -P bake.py -- OUTDIR NAME[,NAME...]"""
import sys, os, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy
from mathutils import Vector
from kit import *
import kit, assets as A

PPU = 62  # pixels per world unit, shared with the map plate
out, names = sys.argv[sys.argv.index('--') + 1:][:2]; ONLY = os.environ.get('HEADS')
W = lambda f, army, **k: (lambda l, r: f(l, r, army, **k))
UNITS = {}  # name: (maker, frame size in units, height of the frame centre, walk frames, headings)
for army in ('red', 'teal'):
    UNITS['carene-' + army] = (W(A.carene, army), 7.4, .6, 1, 16)
    UNITS['pelerin-' + army] = (W(A.pelerin, army), 4.0, .5, 6, 16)
    UNITS['harponneur-' + army] = (W(A.pelerin, army, spear=True), 4.0, .5, 6, 16)
UNITS['skiff-red'] = (W(A.skiff, 'red'), 8.4, 1.0, 1, 16); UNITS['racleuse-red'] = (W(A.racleuse, 'red'), 8.2, .8, 1, 16); UNITS['ossuaire-red'] = (W(A.ossuaire, 'red'), 16.0, 2.3, 1, 16)

for n, f, rot, span, mid in (('nef', A.nef, -.32, 21, 2.2), ('condenseur', A.condenseur, .2, 13, 1.8), ('saline', A.saline, -.05, 14, 1.2), ('dortoir', A.dortoir, -.32, 12, 1.0), ('phare', A.phare, 0, 15, 1.8)):
    UNITS[n] = ((lambda f, rot: lambda l, r: f(l, rot))(f, rot), span, mid, 1, 0)
UNITS['epave-teal'] = (W(A.carene, 'teal'), 7.4, .6, 1, 4)
for army in ('red', 'teal'): UNITS['mort-' + army] = (W(A.pelerin, army), 3.2, .1, 1, 6)

def stage():
    sc = bpy.context.scene
    sun = bpy.data.lights.new('sun', 'SUN'); sun.energy = 5.4; sun.angle = .025; sun.color = (1, .74, .5)
    so = bpy.data.objects.new('sun', sun); sc.collection.objects.link(so); so.rotation_euler = Vector((.78, .36, -.72)).to_track_quat('-Z', 'Y').to_euler()
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; bg = next(x for x in w.node_tree.nodes if x.type == 'BACKGROUND'); bg.inputs[0].default_value = (.34, .33, .58, 1); bg.inputs[1].default_value = 1.05
    cam = bpy.data.cameras.new('c'); cam.type = 'ORTHO'; co = bpy.data.objects.new('c', cam); sc.collection.objects.link(co); sc.camera = co
    sc.render.engine = 'CYCLES'; sc.cycles.samples = 20; sc.cycles.use_denoising = True; sc.cycles.max_bounces = 3; sc.render.film_transparent = True; sc.render.use_persistent_data = True
    sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'AgX - High Contrast'; sc.view_settings.exposure = 0
    sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_mode = 'RGBA'
    kit._parent = None; f = box((60, 60, .01), (0, 0, -.012), M('slab'), bevel=0); f.is_shadow_catcher = True
    return sc, co

for name in filter(None, names.split(',')):
    make, span, mid, frames, heads = UNITS[name]; os.makedirs(f'{out}/{name}', exist_ok=True)
    for fr in range(frames):
        if len([q for q in os.listdir(f'{out}/{name}') if q.startswith(f'{fr:02d}-')]) >= max(1, heads): continue
        reset(); sc, co = stage(); e = math.radians(50); d = Vector((0, -math.cos(e), math.sin(e))); co.data.ortho_scale = span
        co.location = Vector((0, 0, mid)) + d * 40; co.rotation_euler = (-d).to_track_quat('-Z', 'Y').to_euler(); sc.render.resolution_x = sc.render.resolution_y = int(round(span * PPU))
        if frames > 1:
            make0 = make; g = A.pelerin((0, 0, 0), 0, name.split('-')[1], name.startswith('harp'), fr / frames + .001)
        else:
            g = make((0, 0, 0), 0)
        if name.startswith('mort'):
            h0 = bpy.data.objects.new('lay', None); sc.collection.objects.link(h0); g.parent = h0; g.rotation_euler = (0, 1.52, .3); g.location = (-.65, 0, .16); g = h0
        if name.startswith('epave'):
            h0 = bpy.data.objects.new('lay', None); sc.collection.objects.link(h0); g.parent = h0; g.rotation_euler = (.34, -.2, 0); g.location = (0, 0, -.26); g = h0
        if not heads:
            sc.render.filepath = os.path.abspath(f'{out}/{name}/00-00.png'); bpy.ops.render.render(write_still=True)
        for h in (range(heads) if not ONLY else [int(q) for q in ONLY.split(',')] if heads else []):
            g.rotation_euler.z = h * 2 * math.pi / heads; sc.render.filepath = os.path.abspath(f'{out}/{name}/{fr:02d}-{h:02d}.png'); bpy.ops.render.render(write_still=True)
if names: print('BAKED', names)
