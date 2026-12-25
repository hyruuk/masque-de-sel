"""Bakes game sprites: 16 headings (and walk frames) with their own ground shadow, same camera and sun as the map.
Units are baked red; tools/atlas.py recolours the paint and cloth for the teal army. Buildings are baked for both.
Usage: blender -b --factory-startup -P bake.py -- OUTDIR NAME[,NAME...]   (env: HEADS=14,2 SAMPLES=8 FRAMES=1 for tests; existing images are kept)"""
import sys, os, math, re, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy
from mathutils import Vector
from kit import *
import kit, forms as F, models as A

PPU = 62  # pixels per world unit, shared with the map plate
SAMPLES = int(os.environ.get('SAMPLES', 24)); ONLY = os.environ.get('HEADS'); LIMIT = int(os.environ.get('FRAMES', 99)); BUDGET = float(os.environ.get('BUDGET', 160)); START = time.time()
LOOKS = {m[0]: (float(m[1]), int(m[2]) if m[2] else 1) for m in re.findall(r"^  '?([\w-]+)'?: \{ mid: ([\d.]+)(?:, walk: (\d+))?", open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../src/render/looks.ts')).read(), re.M)}
UNITS = {}  # name: (maker(army, step), army, frame size in units, height of the frame centre, walk frames, headings)
def unit(name, make, span, look=None, heads=16):
    mid, walk = LOOKS[look or name]; UNITS[name + '-red'] = (make, 'red', span, mid, walk, heads)
O = (0, 0, 0)
unit('pelerin', lambda a, t: A.pelerin(O, 0, a, False, t + .001), 4.8); unit('harponneur', lambda a, t: A.pelerin(O, 0, a, True, t + .001), 5.2)
for n, s in (('pelerin', 4.8), ('harponneur', 5.2)): UNITS[n + '-teal'] = ((lambda q: lambda a, t: A.pelerin(O, 0, a, q, t + .001))(n != 'pelerin'), 'teal', s, *LOOKS[n], 16)
unit('fossoyeuse', lambda a, t: A.dame(O, 0, a, t + .001), 4.4); unit('veuve', lambda a, t: A.dame(O, 0, a, t + .001, True), 5.6)
unit('racleuse', lambda a, t: A.racleuse(O, 0, a), 8.2); unit('skiff', lambda a, t: A.skiff(O, 0, a), 8.4); unit('brulesel', lambda a, t: A.brulesel(O, 0, a), 7.4); unit('carene', lambda a, t: A.carene(O, 0, a), 7.4)
UNITS['carene-teal'] = (lambda a, t: A.carene(O, 0, a), 'teal', 7.4, LOOKS['carene'][0], 1, 16)
unit('corne', lambda a, t: A.corne(O, 0, a), 8.4); unit('bombarde', lambda a, t: A.bombarde(O, 0, a), 8.0); unit('bombarde-ancre', lambda a, t: A.bombarde(O, 0, a, True), 9.0, 'bombarde')
unit('penitent', lambda a, t: A.penitent(O, 0, a, t), 9.6); unit('goeland', lambda a, t: A.goeland(O, 0, a), 13.6); unit('ossuaire', lambda a, t: A.ossuaire(O, 0, a, t), 16.0)
for army in ('red', 'teal'):
    for n, f, span in (('nef', A.nef, 19), ('condenseur', A.condenseur, 13), ('saline', A.saline, 14), ('dortoir', A.dortoir, 12), ('phare', A.phare, 15), ('chantier', A.chantier, 13), ('forge', A.forge, 14), ('reliquaire', A.reliquaire, 17)):
        UNITS[f'{n}-{army}'] = ((lambda f: lambda a, t: f(O, 0, a))(f), army, span, LOOKS[n][0], 1, 0)
    UNITS['mort-' + army] = (lambda a, t: A.pelerin(O, 0, a), army, 3.2, .1, 1, 6)
UNITS['epave-leger'] = (lambda a, t: A.char(A.brulesel(O, 0, a), 4, .3), 'red', 7.0, .6, 1, 4)
UNITS['epave-lourd'] = (lambda a, t: A.char(A.carene(O, 0, a), 2, .25), 'red', 7.4, .6, 1, 4)
UNITS['epave-colosse'] = (lambda a, t: A.char(A.ossuaire(O, 0, a), 5, .15), 'red', 14.0, 1, 1, 2)
UNITS['ruine-petite'] = (lambda a, t: A.char(A.ruine(O, 0, a, 4, 3, 5), 1, 0, .4), 'red', 7.5, .6, 1, 0); UNITS['ruine-grande'] = (lambda a, t: A.char(A.ruine(O, 0, a, 6, 4, 3), 2, 0, .4), 'red', 9.5, .6, 1, 0)
LAY = {'mort': ((0, 1.52, .3), (-.65, 0, .16)), 'epave-leger': ((.3, -.12, 0), (0, 0, -.16)), 'epave-lourd': ((.34, -.2, 0), (0, 0, -.26)), 'epave-colosse': ((.1, 1.25, 0), (-2.2, 0, .9))}

def stage():
    """Camera, low warm sun, violet dusk, a cool rim light for the model alone, and a sky that only polished metal sees."""
    sc = bpy.context.scene
    sun = bpy.data.lights.new('sun', 'SUN'); sun.energy = 5.4; sun.angle = .025; sun.color = (1, .74, .5)
    so = bpy.data.objects.new('sun', sun); sc.collection.objects.link(so); so.rotation_euler = SUN.to_track_quat('-Z', 'Y').to_euler()
    rim = bpy.data.lights.new('rim', 'SUN'); rim.energy = RIM; rim.angle = .3; rim.color = (.62, .72, 1); ro = bpy.data.objects.new('rim', rim); ro.rotation_euler = Vector((-.55, -.95, -.62)).to_track_quat('-Z', 'Y').to_euler()
    col = bpy.data.collections.new('rim'); sc.collection.children.link(col); col.objects.link(ro)
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; n = N(w); out = next(x for x in w.node_tree.nodes if x.type == 'BACKGROUND'); out.inputs[0].default_value = (.34, .33, .58, 1); out.inputs[1].default_value = 1.3
    tc = n.new('ShaderNodeTexCoord'); turn = n.new('ShaderNodeVectorRotate', rotation_type='Z_AXIS'); turn.name = 'turn'; n.link(tc.outputs['Generated'], turn.inputs['Vector']); xyz = n.new('ShaderNodeSeparateXYZ'); n.link(turn.outputs[0], xyz.inputs[0]); lp = n.new('ShaderNodeLightPath')
    glare = n.new('ShaderNodeVectorMath', operation='DOT_PRODUCT'); n.link(turn.outputs[0], glare.inputs[0]); glare.inputs[1].default_value = -SUN.normalized(); streaks = n.noise(turn.outputs[0], 2.2, 3)
    sky = n.mix(n.ramp(xyz.outputs[2], -.05, .55), (1.25, .62, .34, 1), (.2, .22, .42, 1)); sky = n.mix(n.ramp(streaks, .45, .7), sky, (.9, .78, .72, 1)); sky = n.mix(n.ramp(xyz.outputs[2], .0, -.12), sky, (.1, .07, .07, 1)); sky = n.mix(n.ramp(glare.outputs['Value'], .72, .98), sky, (3.4, 2.3, 1.4, 1))
    b2 = n.new('ShaderNodeBackground'); n.link(sky, b2.inputs[0]); mx = n.new('ShaderNodeMixShader'); n.link(lp.outputs['Is Glossy Ray'], mx.inputs[0]); n.link(out.outputs[0], mx.inputs[1]); n.link(b2.outputs[0], mx.inputs[2]); n.link(mx.outputs[0], next(x for x in w.node_tree.nodes if x.type == 'OUTPUT_WORLD').inputs[0])
    cam = bpy.data.cameras.new('c'); cam.type = 'ORTHO'; co = bpy.data.objects.new('c', cam); sc.collection.objects.link(co); sc.camera = co
    sc.render.engine = 'CYCLES'; sc.cycles.samples = SAMPLES; sc.cycles.use_denoising = True; sc.cycles.max_bounces = 3; sc.cycles.filter_width = 1.15; sc.render.film_transparent = True; sc.render.use_persistent_data = True
    sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'AgX - High Contrast'; sc.view_settings.exposure = 0
    sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_mode = 'RGBA'
    return sc, co

SUN = Vector((.78, .36, -.72)); RIM = float(os.environ.get('RIM', 1.6))

def split(sc, together):
    """Two layers: the model alone, and its shadow on the ground alone (half size). Remains are decals: `together` keeps both in one image."""
    model = bpy.data.collections.new('model'); sc.collection.children.link(model)
    for o in list(sc.collection.objects):
        if o.type in ('MESH', 'CURVE') or o.type == 'EMPTY' and o.name != 'rig': sc.collection.objects.unlink(o); model.objects.link(o)
    ground = bpy.data.collections.new('ground'); sc.collection.children.link(ground); kit._parent = None; f = box((60, 60, .01), (0, 0, -.012), M('slab'), bevel=0); sc.collection.objects.unlink(f); ground.objects.link(f); f.is_shadow_catcher = True
    m = bpy.data.materials.new('ground'); m.use_nodes = True; b = next(x for x in m.node_tree.nodes if x.type == 'BSDF_PRINCIPLED'); b.inputs['Base Color'].default_value = c4('#8d7666'); b.inputs['Roughness'].default_value = 1; f.data.materials.clear(); f.data.materials.append(m)
    body = sc.view_layers[0]; body.name = 'body'; shade = sc.view_layers.new('shade'); kids = lambda l: l.layer_collection.children
    if together: sc.view_layers.remove(shade); kids(body)['rim'].exclude = True; return f, model
    kids(body)['ground'].exclude = True; kids(shade)['rim'].exclude = True; kids(shade)['model'].indirect_only = True; shade.samples = 10
    return f, model

if __name__ == '__main__':
    out, names = sys.argv[sys.argv.index('--') + 1:][:2]
    for name in filter(None, names.split(',')):
        make, army, span, mid, frames, heads = UNITS[name]; os.makedirs(f'{out}/{name}', exist_ok=True); t0 = time.time(); done = 0; together = name.startswith(('mort', 'epave-', 'ruine'))
        for fr in range(min(frames, LIMIT)):
            todo = [h for h in ([int(q) for q in ONLY.split(',')] if ONLY and heads else range(max(1, heads))) if h < max(1, heads) and not os.path.exists(f'{out}/{name}/{fr:02d}-{h:02d}.png')]
            if not todo: continue
            reset(); A.dress(army); sc, co = stage(); e = math.radians(50); d = Vector((0, -math.cos(e), math.sin(e))); co.data.ortho_scale = span
            co.location = Vector((0, 0, mid)) + d * 40; co.rotation_euler = (-d).to_track_quat('-Z', 'Y').to_euler(); sc.render.resolution_x = sc.render.resolution_y = 2 * int(round(span * PPU / 2))
            rig = bpy.data.objects.new('rig', None); sc.collection.objects.link(rig); co.parent = rig
            for o in sc.objects:
                if o.type == 'LIGHT': o.parent = rig  # camera and lights turn round the model: Cycles keeps its geometry
            for o in bpy.data.collections['rim'].objects: o.parent = rig
            g = make(army, fr / frames if frames > 1 else None if name.startswith(('ossuaire', 'penitent')) else 0); lay = next((v for k, v in LAY.items() if name.startswith(k)), None)
            if lay:
                h0 = bpy.data.objects.new('lay', None); sc.collection.objects.link(h0); g.parent = h0; g.rotation_euler, g.location = lay; g = h0
            bpy.context.view_layer.update(); r = top = 0  # the shadow ground covers the model and its shadow, nothing more: it is the costly part
            for o in sc.objects:
                if o.type in ('MESH', 'CURVE'):
                    for c in o.bound_box: v = o.matrix_world @ Vector(c); r = max(r, math.hypot(v.x, v.y)); top = max(top, v.z)
            F.grade(min(top, 4.5) if not heads else top); ground, _ = split(sc, together); x0, x1, y1 = -r - .7, r + .7 + 1.09 * top, r + .7 + .5 * top; ground.parent = rig; ground.scale = ((x1 - x0) / 60, (y1 - x0) / 60, 1); ground.location = ((x0 + x1) / 2, (x0 + y1) / 2, -.012); turn = sc.world.node_tree.nodes['turn']
            for h in todo:
                if time.time() - START > BUDGET: print('PAUSED', name, done, flush=True); sys.exit(3)
                a = -h * 2 * math.pi / heads if heads else 0; rig.rotation_euler.z = a; turn.inputs['Angle'].default_value = -a
                for layer, tail, pc in ((('body', '', 100),) if together else (('shade', '-ombre', 50), ('body', '', 100))): sc.render.resolution_percentage = pc; sc.render.filepath = os.path.abspath(f'{out}/{name}/{fr:02d}-{h:02d}{tail}.png'); bpy.ops.render.render(layer=layer, write_still=True)
                done += 1
        print('BAKED', name, done, 'images', round(time.time() - t0), 's', flush=True)
