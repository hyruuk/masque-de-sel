"""Bakes game sprites: 16 headings (and walk frames) with their own ground shadow, same camera and sun as the map.
Units are baked red; tools/atlas.py recolours the paint and cloth for the teal army. Buildings are baked for both.
Usage: blender -b --factory-startup -P bake.py -- OUTDIR NAME[,NAME...]   (env: HEADS=14,2 SAMPLES=8 FRAMES=1 for tests; existing images are kept)"""
import sys, os, math, re, time, zlib, tempfile
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy
from mathutils import Vector
from kit import *
import kit, forms as F, models as A

PPU, FINE = 62, float(os.environ.get('FINE', 1))  # pixels per world unit, shared with the map plate; models are baked finer (dense screens), their shadows at half size
SAMPLES = int(os.environ.get('SAMPLES', 24)); ONLY = os.environ.get('HEADS'); LIMIT = int(os.environ.get('FRAMES', 99)); BUDGET = float(os.environ.get('BUDGET', 420)); START = time.time()
LOOKS = {m[0]: (float(m[1]), int(m[2]) if m[2] else 1) for m in re.findall(r"^  '?([\w-]+)'?: \{ mid: ([\d.]+)(?:, walk: (\d+))?", open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../src/render/looks.ts')).read(), re.M)}
UNITS = {}  # name: (maker(army, step), army, frame size in units, height of the frame centre, walk frames, headings)
def unit(name, make, span, look=None, heads=16):
    mid, walk = LOOKS[look or name]; UNITS[name + '-red'] = (make, 'red', span, mid, walk, heads)
O = (0, 0, 0)
import pose as J, pose_lourds as LD
KINDS = {'pelerin': 3, 'harponneur': 3, 'mort': 4, 'fossoyeuse': 3, 'veuve': 3}  # different people in one set: frame number = person * walk frames + step
for n, s in (('pelerin', 5.8), ('harponneur', 6.6)):
    for a in ('red', 'teal'): UNITS[f'{n}-{a}'] = ((lambda q: lambda a, t, k=0: A.soldier(O, 0, a, q, t + .001, k))(n != 'pelerin'), a, s, *LOOKS[n], 16)
unit('fossoyeuse', lambda a, t, k=0: A.dame(O, 0, a, t + .001, False, k), 5.4); unit('veuve', lambda a, t, k=0: A.dame(O, 0, a, t + .001, True, k), 6.6)
unit('racleuse', lambda a, t: A.racleuse(O, 0, a), 10); unit('skiff', lambda a, t: A.skiff(O, 0, a), 10.4); unit('brulesel', lambda a, t: A.brulesel(O, 0, a), 9.6); unit('carene', lambda a, t: A.carene(O, 0, a), 9.8)
UNITS['carene-teal'] = (lambda a, t: A.carene(O, 0, a), 'teal', 9.8, LOOKS['carene'][0], 1, 16)
unit('corne', lambda a, t: A.corne(O, 0, a), 10.6); unit('bombarde', lambda a, t: A.bombarde(O, 0, a), 10); unit('bombarde-ancre', lambda a, t: A.bombarde(O, 0, a, True), 10.6, 'bombarde')
unit('penitent', lambda a, t: A.penitent(O, 0, a, t), 9.6); unit('goeland', lambda a, t: A.goeland(O, 0, a), 13.6); unit('ossuaire', lambda a, t: A.ossuaire(O, 0, a, t), 16.0)
for army in ('red', 'teal'):
    for n, f, span in (('nef', A.nef, 19), ('condenseur', A.condenseur, 13), ('saline', A.saline, 14), ('dortoir', A.dortoir, 12), ('phare', A.phare, 15), ('chantier', A.chantier, 13), ('forge', A.forge, 14), ('reliquaire', A.reliquaire, 17)):
        UNITS[f'{n}-{army}'] = ((lambda f: lambda a, t: f(O, 0, a))(f), army, span, LOOKS[n][0], 1, 0)
    UNITS['mort-' + army] = (lambda a, t, k=0: A.soldier(O, 0, a, False, 0.0, k), army, 3.2, .1, 1, 2)
UNITS['epave-leger'] = (lambda a, t: A.wreck('light', 4), 'red', 7.0, .6, 1, 4)
UNITS['epave-lourd'] = (lambda a, t: A.wreck('heavy', 2), 'red', 7.4, .6, 1, 4)
UNITS['epave-colosse'] = (lambda a, t: A.wreck('colossus', 5), 'red', 14.0, 1, 1, 2)
for n, s, m in (('skiff', 7.6, .8), ('racleuse', 8.0, .7), ('brulesel', 7.0, .6), ('carene', 7.6, .6), ('corne', 7.8, .7), ('bombarde', 7.8, .7), ('penitent', 7.0, .5), ('goeland', 8.0, .4)): UNITS['epave-' + n] = ((lambda n: lambda a, t: A.carcass(n, 3))(n), 'red', s, m, 1, 3)
UNITS['ruine-petite'] = (lambda a, t: A.ruine(O, 0, a, 4, 3, 5), 'red', 7.5, .6, 1, 0); UNITS['ruine-grande'] = (lambda a, t: A.ruine(O, 0, a, 6, 4, 3), 'red', 9.5, .6, 1, 0)
UNITS['citerne'] = (lambda a, t: A.citerne(O, 0, a, round(t * 3)), 'red', 18.0, *LOOKS['citerne'], 0); UNITS['vanne'] = (lambda a, t: A.vanne(O, 0, a, round(t * 2)), 'red', 12.0, *LOOKS['vanne'], 0)  # frames = states, see src/story/missions.ts
import arche as AR; AR.register(UNITS, LOOKS)
LAY = {'mort': ((0, 1.52, .3), (-.65, 0, .16))}

# Every set of every unit: units, set ('' = the walk, or the only picture), pictures, headings (8: HH = half the heading of the unit), persons, armies baked (red alone: tools/atlas.py recolours it).
# Name: <unit>-<set>-<army>; frame number = person * pictures + picture. How long each picture is held: src/render/looks.ts.
SETS = (
    ('pelerin harponneur', '', 16, 16, '012', 'red teal'), ('pelerin harponneur', 'tir', 8, 16, '012', 'red teal'), ('pelerin harponneur', 'repos', 8, 8, '012', 'red teal'),
    ('pelerin harponneur', 'ventre', 10, 8, '02', 'red teal'), ('pelerin harponneur', 'poitrine', 10, 8, '01', 'red teal'), ('pelerin harponneur', 'gorge', 10, 8, '12', 'red teal'),
    ('fossoyeuse veuve', '', 16, 16, '012', 'red'), ('fossoyeuse veuve', 'tir', 8, 16, '012', 'red'), ('fossoyeuse veuve', 'repos', 8, 8, '012', 'red'),
    ('fossoyeuse', 'ventre', 10, 8, '02', 'red'), ('fossoyeuse veuve', 'poitrine', 10, 8, '01', 'red'), ('veuve', 'gorge', 10, 8, '12', 'red'),
    ('penitent', '', 16, 16, '0', 'red'), ('penitent', 'tir', 10, 16, '0', 'red'), ('penitent', 'repos', 8, 8, '0', 'red'), ('penitent', 'chute', 10, 8, '0', 'red'),
    ('ossuaire', '', 16, 16, '0', 'red'), ('ossuaire', 'tir repos', 8, 16, '0', 'red'), ('ossuaire', 'chute', 10, 16, '0', 'red'),
    ('skiff brulesel corne goeland', '', 8, 16, '0', 'red'), ('skiff brulesel corne goeland', 'tir', 6, 16, '0', 'red'), ('skiff brulesel corne', 'repos', 6, 16, '0', 'red'),
    ('carene', '', 8, 16, '0', 'red teal'), ('carene', 'tir repos', 6, 16, '0', 'red teal'), ('bombarde racleuse', '', 8, 16, '0', 'red'), ('bombarde', 'tir', 6, 16, '0', 'red'), ('bombarde racleuse', 'repos', 6, 16, '0', 'red'),
    ('racleuse', 'racle', 8, 16, '0', 'red'), ('bombarde-ancre', '', 1, 16, '0', 'red'), ('bombarde-ancre', 'tir', 8, 16, '0', 'red'), ('bombarde-ancre', 'repos', 6, 16, '0', 'red'),
    ('arche', '', 8, 16, '0', 'red teal'), ('arche', 'tir', 8, 16, '0', 'red teal'), ('arche', 'repos', 6, 16, '0', 'red teal'),
)
MODE, WHOM = {}, {}  # name of a set: what the figure does, which persons are in it
for units, sets, n, heads, who, armies in SETS:
    for u in units.split():
        for p in sets.split() or ['']:
            for a in armies.split(): q = '-'.join(filter(None, (u, p, a))); UNITS[q] = (*UNITS[f'{u}-{a}'][:4], n, heads); MODE[q] = p or ('walk' if n > 1 else ''); WHOM[q] = [int(k) for k in who]
import gore
for a in ('red', 'teal'): UNITS['morceaux-' + a] = (lambda a, t: gore.make(a, round(t * len(gore.PIECES))), a, 1.5, 0.0, len(gore.PIECES), 8)  # frame = piece, heading = one eighth of a tumble
for a in ('red', 'teal'): UNITS['moities-' + a] = (lambda a, t, k=0: gore.half(a, round(t * 9), k), a, 3.2, 0.0, 9, 8); KINDS['moities'] = 3  # frame = person * 9 + state * 3 + half; tools rename it to 10 + person * 10 + state * 3 + half in the set of the pieces

TIGHT = {'pelerin': 4.0, 'harponneur': 4.8, 'fossoyeuse': 4.2, 'fossoyeuse-tir': 5.4, 'veuve': 5.0, 'mourir': 5.6, 'citerne': 9.6, 'vanne': 7.4, 'arche': AR.BODY, 'arche-tir': AR.BODY_TIR}  # soldiers: the body has a smaller frame than its shadow, empty pixels cost time
BIG = {'ossuaire': 9.6, 'ossuaire-chute': 11.0, 'penitent': 7.6, 'penitent-tir': 8.6, 'penitent-chute': 8.4, 'goeland': 9.0, 'skiff': 5.8, 'brulesel': 6.0, 'corne': 6.0, 'carene': 6.8, 'bombarde': 6.4, 'bombarde-ancre': 7.0, 'bombarde-ancre-tir': 7.0, 'bombarde-ancre-repos': 7.0, 'racleuse': 7.2, 'racleuse-racle': 7.4}  # the same for the big ones: measured on previews, with a margin of a quarter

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
    kids(body)['ground'].exclude = True; kids(shade)['rim'].exclude = True; shade.samples = 10
    return f, model

def steady():
    """A piece keeps its own colour from one heading to the next: instances would draw a new random number each time."""
    for o in bpy.data.objects:
        if o.type in ('MESH', 'CURVE'): o['seed'] = (zlib.crc32(o.name.encode()) % 9973) / 9973
    for m in bpy.data.materials:
        if not m.use_nodes: continue
        t = m.node_tree
        for q in [q for q in t.nodes if q.type == 'OBJECT_INFO']:
            at = t.nodes.new('ShaderNodeAttribute'); at.attribute_type = 'OBJECT'; at.attribute_name = 'seed'
            for l in [l for l in t.links if l.from_node == q and l.from_socket.name == 'Random']: t.links.new(at.outputs['Fac'], l.to_socket)

def cut(path, files, cols, P, S):
    """Contact sheet to one image per heading."""
    im = bpy.data.images.load(path); W, H = im.size; a = np.empty(W * H * 4, np.float32); im.pixels.foreach_get(a); a = a.reshape(H, W, 4); bpy.data.images.remove(im); m = (P - S) // 2; rows = H // P
    for k, f in enumerate(files):
        x, y = (k % cols) * P + m, (rows - 1 - k // cols) * P + m; q = bpy.data.images.new('cut', S, S, alpha=True); q.pixels.foreach_set(a[y:y + S, x:x + S].ravel()); q.filepath_raw = f; q.file_format = 'PNG'; q.save(); bpy.data.images.remove(q)

def strike(name, step):
    """Tells the models which picture of which set comes next: they pose themselves."""
    base = name.split('-')[0]; mode = MODE.get(name, ''); frames, heads = UNITS[name][4:]; once = heads == 16 and base not in KINDS and base not in ('penitent', 'ossuaire') and (base, mode) != ('arche', 'tir')  # one shadow for the whole loop; walkers start on the left foot (y > 0), as src/render/motion.ts expects
    kit.POSE.clear(); kit.POSE.update(mode=mode, k=step, f=(step / frames + (0 if once else .5)) % 1 if mode in ('walk', 'racle') else 0.0, new=base in KEYED and mode in ('walk', *J.COUNT), lourd=name.rsplit('-', 1)[0] if base in LD.COUNT else None)
    return base, mode, once

KEYED = ('pelerin', 'harponneur', 'fossoyeuse', 'veuve')  # people whose skeleton comes from pose.py

if __name__ == '__main__':
    out, names = sys.argv[sys.argv.index('--') + 1:][:2]; WHO = os.environ.get('KIND')
    for name in filter(None, names.split(',')):
        make, army, span, mid, frames, heads = UNITS[name]; os.makedirs(f'{out}/{name}', exist_ok=True); t0 = time.time(); done = 0; together = name.startswith(('mort', 'epave-', 'ruine')); base = name.split('-')[0]; loose = base in ('morceaux', 'moities'); kinds = KINDS.get(base, 1); persons = WHOM.get(name, range(kinds))
        open(f'{out}/{name}/ppu', 'w').write(str(PPU * FINE)); steps = [(k, t) for k in persons if WHO is None or str(k) in WHO.split(',') for t in range(min(frames, LIMIT))]; open(f'{out}/{name}/plan', 'w').write(str(len(persons) * frames * max(1, heads)))
        for who, step in steps:
            fr = who * frames + step; todo = [h for h in ([int(q) for q in ONLY.split(',')] if ONLY and heads else range(max(1, heads))) if h < max(1, heads) and not os.path.exists(f'{out}/{name}/{fr:02d}-{h:02d}.png')]
            if not todo: continue
            if time.time() - START > BUDGET: print('PAUSED', name, done, flush=True); sys.exit(3)
            reset(); base, mode, once = strike(name, step); A.dress(army); sc, co = stage(); e = math.radians(50); d = Vector((0, -math.cos(e), math.sin(e))); K = math.sin(e)
            near = 2.4 if base == 'morceaux' and step == 8 else BIG.get(name.rsplit('-', 1)[0]) or BIG.get(base) or TIGHT.get('mourir' if mode in J.DEATHS else f'{base}-{mode}' if f'{base}-{mode}' in TIGHT else base, span); S = 2 * int(round(near * PPU * FINE / 2)); small = 2 * int(round(span * PPU / 4)); cols = min(len(todo), 4 if len(todo) > 9 else 3); rows = -(-len(todo) // cols); air = 1.2 if len(todo) > 1 else 1
            sc.cycles.samples = 16 if kinds > 1 else SAMPLES; sc.cycles.max_bounces = 2 if kinds > 1 else 3; args = (army, kit.POSE['f'] if mode else step / frames)
            g = make(*args, who) if kinds > 1 else make(*args); lay = next((v for k, v in LAY.items() if name.startswith(k)), None)
            if lay:
                h0 = bpy.data.objects.new('lay', None); sc.collection.objects.link(h0); g.parent = h0; g.rotation_euler, g.location = lay; g = h0
            bpy.context.view_layer.update(); top = 0
            for o in sc.objects:
                if o.type in ('MESH', 'CURVE'): top = max(top, max((o.matrix_world @ Vector(c)).z for c in o.bound_box))
            if base == 'ossuaire': top = 5.2  # the same light on the metal while it falls
            if base in ('arche', 'comptoir'): top = 4.5  # the unfolding ends as the building: same light
            F.grade(min(top, 4.5) if not heads else top); steady(); ground, model = split(sc, together); step_u = span * air
            sc.collection.children.unlink(model); stand = bpy.data.collections.new('stand'); sc.collection.children.link(stand)  # every heading stands on one sheet: same sun, same camera, one scene to load
            stands = []
            for h in todo: i = bpy.data.objects.new('i', None); i.instance_type = 'COLLECTION'; i.instance_collection = model; stand.objects.link(i); i.rotation_euler = (Matrix.Rotation(-.6, 3, 'Z') @ Matrix.Rotation(h * math.pi / 4, 3, Vector((.3, 1, .15)).normalized())).to_euler() if loose and not (base == 'moities' and step > 2) else (0, 0, h * 2 * math.pi / heads if heads else 0); stands.append(i)
            co.location = Vector((0, 0, mid)) + d * 90; co.data.clip_end = 400; co.rotation_euler = (-d).to_track_quat('-Z', 'Y').to_euler(); ground.scale = (cols * step_u / 60 * 1.1, rows * step_u / K / 60 * 1.1, 1)
            if not together:
                sc.view_layers['shade'].layer_collection.children['stand'].indirect_only = True
                if heads: plain = bpy.data.materials.new('plain'); plain.use_nodes = True; next(x for x in plain.node_tree.nodes if x.type == 'BSDF_PRINCIPLED').inputs['Base Color'].default_value = c4('#8d7666'); sc.view_layers['shade'].material_override = plain  # a shadow needs no wear and tear
            for layer, tail, size, step_u in ((('body', '', S, near * air),) if together or loose or once and step else (('shade', '-ombre', small, span * air), ('body', '', S, near * air))):
                for k, i in enumerate(stands): i.location = ((k % cols - (cols - 1) / 2) * step_u, ((rows - 1) / 2 - k // cols) * step_u / K, 0)
                P = 2 * int(round(size * air / 2)); sc.render.resolution_x, sc.render.resolution_y = cols * P, rows * P; sc.render.resolution_percentage = 100; co.data.ortho_scale = max(cols, rows) * step_u * (P / (size * air))
                tmp = os.path.abspath(f'{out}/.sheet-{os.getpid()}.png'); sc.render.filepath = tmp; bpy.ops.render.render(layer=layer, write_still=True); cut(tmp, [os.path.abspath(f'{out}/{name}/{fr:02d}-{h:02d}{tail}.png') for h in todo], cols, P, size); os.remove(tmp)
            done += len(todo)
        print('BAKED', name, done, 'images', round(time.time() - t0), 's', flush=True)
