"""Our buildings and units, built from the kit. Everything faces +X at rotation 0."""
import math, random
from kit import *
import kit
import pose_legers as legers

ARMY = 'red'


def planks():
    """Ship's timber: boards of uneven width and length, each with its own age, grain and tone."""
    if 'timber' in MATS: return MATS['timber']
    m = bpy.data.materials.new('timber'); m.use_nodes = True; n = N(m); b = next(x for x in m.node_tree.nodes if x.type == 'BSDF_PRINCIPLED'); rich = ARMY == 'teal'
    tc, info, geo = n.new('ShaderNodeTexCoord'), n.new('ShaderNodeObjectInfo'), n.new('ShaderNodeNewGeometry'); co = tc.outputs['Object']
    p, nn, wp, wn = (n.new('ShaderNodeSeparateXYZ') for _ in range(4)); n.link(co, p.inputs[0]); n.link(tc.outputs['Normal'], nn.inputs[0]); n.link(geo.outputs['Position'], wp.inputs[0]); n.link(geo.outputs['Normal'], wn.inputs[0])
    ax, ay, az = (n.math('ABSOLUTE', nn.outputs[k]) for k in range(3)); top = n.math('GREATER_THAN', az, .72); side = n.math('MULTIPLY', n.math('GREATER_THAN', ax, ay), n.math('SUBTRACT', 1.0, top))
    pick = lambda f, a, c: n.math('ADD', n.math('MULTIPLY', n.math('SUBTRACT', 1.0, f), a), n.math('MULTIPLY', f, c))
    u, v = pick(side, p.outputs[0], p.outputs[1]), pick(top, p.outputs[2], p.outputs[1])
    vec = lambda x, y, z=0.0: (lambda c: (n.put(c.inputs[0], x), n.put(c.inputs[1], y), n.put(c.inputs[2], z), c.outputs[0])[-1])(n.new('ShaderNodeCombineXYZ'))
    rnd = n.math('MULTIPLY', info.outputs['Random'], 31.0); H, L = .17, .95
    v2 = n.math('ADD', n.math('DIVIDE', v, H), n.math('MULTIPLY', n.noise(vec(rnd, n.math('MULTIPLY', v, 2.6)), 1.0, 1), 2.2)); row = n.math('FLOOR', v2); fv = n.math('FRACT', v2)
    wh = lambda a, c: (lambda q: (n.link(vec(a, c, rnd), q.inputs[0]), q.outputs[0])[-1])(n.new('ShaderNodeTexWhiteNoise', noise_dimensions='3D'))
    u2 = n.math('ADD', n.math('DIVIDE', u, L), n.math('MULTIPLY', wh(row, 3.0), 7.0)); idv = wh(row, n.math('FLOOR', u2)); fu = n.math('FRACT', u2)
    dv = n.math('MULTIPLY', n.math('MINIMUM', fv, n.math('SUBTRACT', 1.0, fv)), H); du = n.math('MULTIPLY', n.math('MINIMUM', fu, n.math('SUBTRACT', 1.0, fu)), L); seam = n.math('SUBTRACT', 1.0, n.ramp(n.math('MINIMUM', dv, du), .004, .02))
    cr = n.new('ShaderNodeValToRGB'); n.link(idv, cr.inputs[0]); e = cr.color_ramp; e.interpolation = 'CONSTANT'
    tones = ['#7a4a30', '#8a5636', '#6b3f29', '#955f3c', '#7f4e33', '#a06a44'] if rich else ['#6f4f3a', '#8c6a4e', '#a8917a', '#54392b', '#8a5b38', '#947b66', '#6a4a36', '#b09c84']
    while len(e.elements) < len(tones): e.elements.new(.5)
    for k, t in enumerate(tones): e.elements[k].position = k / len(tones); e.elements[k].color = c4(t)
    grain = n.noise(vec(n.math('MULTIPLY', u, 2.2), n.math('MULTIPLY', v, 26.0), rnd), 1.0, 5, .65); big = n.noise(co, 1.6, 6)
    col = n.mix(n.math('MULTIPLY', n.ramp(grain, .35, .7), .5), cr.outputs[0], c4('#2c1a14')); col = n.mix(n.math('MULTIPLY', n.ramp(big, .5, .75), .45), col, c4('#33211b')); col = n.mix(n.math('MULTIPLY', seam, .9), col, c4('#120a09'))
    ao = n.new('ShaderNodeAmbientOcclusion', samples=4); ao.inputs['Distance'].default_value = .45; col = n.mix(n.math('MULTIPLY', n.math('SUBTRACT', 1.0, n.ramp(ao.outputs['AO'], .1, .85)), .65), col, c4('#0b0709'))
    dust = n.math('MULTIPLY', n.math('ADD', n.math('MULTIPLY', n.ramp(wn.outputs[2], .55, .95), .5), n.math('MULTIPLY', n.math('SUBTRACT', 1.0, n.ramp(wp.outputs[2], .05, .6)), .7), True), n.ramp(n.noise(co, 5, 7), .4, .7)); col = n.mix(n.math('MULTIPLY', dust, .35 if rich else .7), col, c4('#cdb9a2'))
    n.put(b.inputs['Base Color'], col); n.put(b.inputs['Roughness'], .5 if rich else .82)
    bp = n.new('ShaderNodeBump'); bp.inputs['Strength'].default_value = .9; bp.inputs['Distance'].default_value = .05; n.link(n.math('SUBTRACT', n.math('ADD', n.math('MULTIPLY', grain, .3), n.math('MULTIPLY', idv, .5)), n.math('MULTIPLY', seam, 1.2)), bp.inputs['Height']); n.link(bp.outputs[0], b.inputs['Normal']); MATS['timber'] = m
    return m


def ember(name, deep, body, core, strength, grain=5.0):
    """Fire seen through a hole: dark rim, uneven body, a small hot core. Keeps its colour under AgX, unlike an even glow."""
    if name in MATS: return MATS[name]
    m = bpy.data.materials.new(name); m.use_nodes = True; n = N(m); b = next(x for x in m.node_tree.nodes if x.type == 'BSDF_PRINCIPLED'); tc = n.new('ShaderNodeTexCoord'); info = n.new('ShaderNodeObjectInfo')
    V = lambda op, a, c: (lambda q: (n.link(a, q.inputs[0]), n.put(q.inputs[1], c), q)[-1])(n.new('ShaderNodeVectorMath', operation=op))
    q = V('SUBTRACT', tc.outputs['Generated'], (.5, .5, .42)).outputs[0]; dot = V('DOT_PRODUCT', q, tc.outputs['Normal']).outputs['Value']; k = n.new('ShaderNodeVectorMath', operation='SCALE'); n.link(tc.outputs['Normal'], k.inputs[0]); n.link(dot, k.inputs['Scale']); d = V('SUBTRACT', q, k.outputs[0]).outputs[0]
    ln = n.new('ShaderNodeVectorMath', operation='LENGTH'); n.link(d, ln.inputs[0]); sh = n.new('ShaderNodeCombineXYZ'); n.link(n.math('MULTIPLY', info.outputs['Random'], 40.0), sh.inputs[0]); nz = n.noise(V('ADD', tc.outputs['Object'], sh.outputs[0]).outputs[0], grain, 5, .65)
    h = n.math('ADD', n.math('SUBTRACT', 1.0, n.math('MULTIPLY', ln.outputs['Value'], 1.9)), n.math('MULTIPLY', n.math('SUBTRACT', nz, .5), 1.5))
    col = n.mix(n.ramp(h, .0, .55), c4(deep), c4(body)); col = n.mix(n.ramp(h, .7, 1.1), col, c4(core)); b.inputs['Base Color'].default_value = c4('#140907'); b.inputs['Roughness'].default_value = .6
    n.put(b.inputs['Emission Color'], col); n.put(b.inputs['Emission Strength'], n.math('MULTIPLY', n.math('ADD', .18, n.math('ADD', n.math('MULTIPLY', n.ramp(h, .0, .7), .55), n.math('MULTIPLY', n.ramp(h, .7, 1.15), 1.6))), strength)); MATS[name] = m
    return m


def tiles():
    """Hand-split slates, or Varangue's copper: every tile has its own tone."""
    if 'tiles' in MATS: return MATS['tiles']
    base = worn('tilesbase', '#8a5a40' if ARMY == 'teal' else '#5a566e', .5 if ARMY == 'teal' else .05, .5, '#b9b2c4' if ARMY == 'red' else '#e0b08c', .7, 0, .3, None, bump=.6, vary=.8, stain='#3a7a6c' if ARMY == 'teal' else '#241f2a'); m = base; n = N(m); b = next(x for x in m.node_tree.nodes if x.type == 'BSDF_PRINCIPLED'); geo = n.new('ShaderNodeNewGeometry'); s = b.inputs['Base Color']; src = s.links[0].from_socket
    n.put(s, n.mix(1.0, src, n.mix(geo.outputs['Random Per Island'], (.45, .42, .42, 1), (1.45, 1.4, 1.35, 1)), 'MULTIPLY')); MATS['tiles'] = m
    return m


def roof(L, half, rise, loc, seed=1, missing=.09, sag=.13):
    """Sagging gable roof along X, slate by slate, with holes showing the battens."""
    r = random.Random(seed); x0, y0, z0 = loc; bm = bmesh.new(); nx, ny = int(L / .2), int(math.hypot(half, rise) / .17); a = math.atan2(rise, half); z = lambda x, f: z0 + rise * f - sag * (1 - (2 * x / L) ** 2) * (.35 + .65 * f)
    if ARMY == 'teal': missing, sag = .015, .03
    for t in (-1, 1):
        for j in range(ny):
            for i in range(nx):
                if r.random() < missing * (2.2 if math.sin(i * .9 + j * .7 + seed) > .75 else .7): continue
                f = (j + .5) / ny; x = (i + .5 + .5 * (j % 2) - .25) / nx * L - L / 2; slip = r.uniform(-.02, .02) if r.random() < .85 else -.09; w, h = L / nx * .47 * r.uniform(.85, 1.02), .125
                M0 = Matrix.Translation((x0 + x, y0 + t * half * (1 - f) , z(x, f) + .035)) @ Matrix.Rotation(-t * a, 4, 'X') @ Matrix.Rotation(r.uniform(-.09, .09), 4, 'Z') @ Matrix.Rotation(t * r.uniform(.03, .12), 4, 'X') @ Matrix.Translation((0, t * -slip, 0))
                v = [bm.verts.new(M0 @ Vector((sx * w, sy * h, sz * .014))) for sx, sy, sz in ((-1, -1, -1), (1, -1, -1), (1, 1, -1), (-1, 1, -1), (-1, -1, 1), (1, -1, 1), (1, 1, 1), (-1, 1, 1))]
                for q in ((0, 1, 2, 3), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)): bm.faces.new([v[c] for c in q])
    finish(bm, tiles()); plate([(-half * .97, 0), (half * .97, 0), (0, rise * .97)], L * .97, (x0 - L * .485, y0, z0 - sag), M('timber'), (0, 0, -math.pi / 2)); pts = [(x0 + L * (k / 6 - .5), y0, z(L * (k / 6 - .5), 1) + .05) for k in range(7)]; tube(pts, .06, M('brass') if ARMY == 'teal' else M('dark'))


def dress(army):
    """Call after reset(). Seeds the shared materials with what this army can afford: Varangue owns the shipyards, the Sans-Rive patch what is left."""
    global ARMY
    ARMY = army; planks(); ember('window', '#4a0a02', '#e04404', '#ffae48', 1.0, 6); ember('lamp', '#c23c04', '#ff7a14', '#ffd890', 1.9, 6); ember('furnace', '#5a0c02', '#f04a04', '#ffc468', 1.35, 3.2)
    if army == 'teal':
        worn('slate', '#8a5a40', 0.55, 0.42, '#d9a27c', 0.7, 0, 0.12, 'bricks', (0.26, 0.17), 0.8, 0.75, '#3f7f72')  # copper tiles with green patina
        worn('brass', '#b0843a', 0.95, 0.25, '#ffe0a0', 0.9, 0.0, 0.03); worn('stone', '#a8a09c', 0.0, 0.8, '#ece2d6', 0.7, 0, 0.25, 'bricks', (0.5, 0.25), 0.7, 0.35)


def canvas(w, h, loc, mat, yaw=0.0, belly=0.35, torn=0.25, seed=1):
    """A sail as this army keeps them: torn for the Sans-Rive, square and whole for Varangue."""
    if ARMY == 'teal': w, torn = w * 1.05, .03
    bm = bmesh.new(); A, B = 18, 16; r = random.Random(seed); cut = [torn * r.random() for _ in range(A + 1)]; f1, f2 = r.uniform(5, 8), r.uniform(0, 6); v = {}
    for i in range(A + 1):
        for j in range(B + 1): x, y = i / A, j / B; v[i, j] = bm.verts.new((w * (x - .5) * (1 - .1 * y + .03 * math.sin(y * 9 + f2)), -belly * math.sin(math.pi * y * .9) * math.sin(math.pi * x) + .045 * w * y * math.sin(x * f1 * 2 + f2 + y * 1.5), -h * y * (1 - cut[i] * y * y)))
    for i in range(A):
        for j in range(B):
            if j > 5 and r.random() < torn * .12: continue
            bm.faces.new((v[i, j], v[i + 1, j], v[i + 1, j + 1], v[i, j + 1]))
    return finish(bm, mat, loc, (0, 0, yaw), smooth=True, solid=.02)


def inner(scale=1.0, loc=(0, 0, 0)):
    """Following parts are scaled inside the current group."""
    p = kit._parent; e = group('in', loc, 0, scale); e.parent = p
    return e


def lathe(prof, loc, mat, rot=(0, 0, 0), seg=28, solid=0.03):
    """Turned shape from a list of (radius, height)."""
    bm = bmesh.new(); g = [[bm.verts.new((r * math.cos(2 * math.pi * i / seg), r * math.sin(2 * math.pi * i / seg), z)) for i in range(seg)] for r, z in prof]
    for a, b in zip(g, g[1:]):
        for i in range(seg): bm.faces.new((a[i], a[(i + 1) % seg], b[(i + 1) % seg], b[i]))
    return finish(bm, mat, loc, rot, smooth=True, solid=solid)


def chain(p, q, k, mat, sag=0.1, r=0.05):
    for i in range(k):
        f = i / max(1, k - 1); ring(r, r * .36, tuple(a + (b - a) * f - (sag * 4 * f * (1 - f) if d == 2 else 0) for d, (a, b) in enumerate(zip(p, q))), mat, (math.pi / 2 * (i % 2), .5, i * .4))


def skull(loc, s=1.0, yaw=0.0):
    """Long-jawed skull looking along +X before `yaw`."""
    c, d = math.cos(yaw), math.sin(yaw); at = lambda x, y, z: (loc[0] + s * (x * c - y * d), loc[1] + s * (x * d + y * c), loc[2] + s * z)
    ball(.5 * s, at(0, 0, 0), M('bone'), (1, .92, .9)); ball(.3 * s, at(.34, 0, -.26), M('bone'), (1.1, .9, .75)); box((.42 * s, .42 * s, .14 * s), at(.32, 0, -.62), M('bonedark'), (0, .1, yaw), .03 * s)
    for t in (-1, 1): ball(.15 * s, at(.37, t * .2, .0), M('dark'), sub=2); ball(.065 * s, at(.48, t * .21, .0), M('lamp'), sub=1)
    for t in (-.18, -.06, .06, .18): cyl(.045 * s, .02 * s, .16 * s, at(.52, t, -.42), M('bone'), (math.pi, 0, 0), 5, 0)


def crate(loc, s=.4, yaw=.2): x, y, z = loc; box((s, s * .8, s * .7), loc, M('timber'), (0, 0, yaw), .02); box((s * 1.04, s * .12, s * .74), loc, M('iron'), (0, 0, yaw), .01)


def barrel(loc, r=.17, h=.42):
    x, y, z = loc; lathe([(0, 0), (r * .82, 0), (r, h * .5), (r * .82, h), (0, h)], loc, M('timber'), solid=0); ring(r * .93, .018, (x, y, z + h * .22), M('iron')); ring(r * .93, .018, (x, y, z + h * .78), M('iron'))


def wheel(r, w, loc, spokes=8):
    """Iron-shod spoked wheel standing across Y."""
    x, y, z = loc; q = (math.pi / 2, 0, 0); o = ring(r - .03, .045, loc, M('dark'), q); o.scale = (1, 1, w / .09); ring(r - .09, .025, loc, M('iron'), q); cyl(.09, .07, w * 1.5, (x, y + w * .75, z), M('brass'), q, 10)
    for k in range(spokes): a = 2 * math.pi * k / spokes; tube([loc, (x + (r - .06) * math.cos(a), y, z + (r - .06) * math.sin(a))], .028, M('timber'))


def track(L, y, w=.44, z=.3, rad=.27):
    """Crawler track along X with links and road wheels."""
    half = L / 2 - rad; per = 4 * half + 2 * math.pi * rad; n = int(per / .125); box((L * .9, w * .6, rad * 1.6), (0, y, z - rad * .8), M('dark'), bevel=.1)
    for k in range(n):
        q = k / n * per
        if q < 2 * half: px, pz, a = -half + q, z + rad, 0
        elif q < 2 * half + math.pi * rad: t = (q - 2 * half) / rad; px, pz, a = half + rad * math.sin(t), z + rad * math.cos(t), t
        elif q < 4 * half + math.pi * rad: px, pz, a = half - (q - 2 * half - math.pi * rad), z - rad, math.pi
        else: t = (q - 4 * half - math.pi * rad) / rad; px, pz, a = -half - rad * math.sin(t), z - rad * math.cos(t), math.pi + t
        box((.105, w, .055), (px, y, pz - .027), M('dark'), (0, a, 0), .012)
    m = max(3, int(L / .5)); s = 1 if y > 0 else -1
    for k in range(m): x = -half + 2 * half * k / (m - 1); cyl(rad * .74, rad * .74, .07, (x, y + s * w * .42, z), M('iron'), (-math.pi / 2, 0, 0), 14); ball(.06, (x, y + s * w * .55, z), M('brass'), sub=1)


def flame(loc, s=1.0, seed=1):
    r = random.Random(seed); x, y, z = loc; hot, mid = glow('flamehot', '#ffa030', 3.2), glow('flame', '#ff4a0a', 2.6)
    for k in range(7): a, d = r.random() * 6.28, r.random() * .16 * s; h = r.uniform(.3, .75) * s; tube([(x + d * math.cos(a), y + d * math.sin(a), z), (x + d * 1.3 * math.cos(a) - .05 * s, y + d * 1.3 * math.sin(a), z + h * .5), (x + d * .4 * math.cos(a) - .16 * s, y + d * .4 * math.sin(a), z + h)], .085 * s, hot if k < 3 else mid, .006)


def slab(nx, ny, seed=0):
    r = random.Random(seed)
    for i in range(nx):
        for j in range(ny):
            edge = i in (0, nx - 1) or j in (0, ny - 1); corner = i in (0, nx - 1) and j in (0, ny - 1)
            if corner or (edge and r.random() < 0.34):  # broken rim: rubble instead of a clean tile
                for _ in range(4):
                    s = r.uniform(.14, .4); box((s, s * r.uniform(.6, 1), .1), (i - (nx - 1) / 2 + r.uniform(-.5, .4), j - (ny - 1) / 2 + r.uniform(-.5, .4), -.06), M('slab'), (r.uniform(-.2, .2), r.uniform(-.2, .2), r.uniform(0, 3)), .02)
                continue
            x, y = i - (nx - 1) / 2, j - (ny - 1) / 2; cut = r.random()
            parts = [(x, y, .97, .97)] if cut < .45 else [(x - .25, y, .47, .97), (x + .25, y, .47, .97)] if cut < .7 else [(x, y - .25, .97, .47), (x - .25, y + .25, .47, .47), (x + .25, y + .25, .47, .47)]
            for px, py, w, d in parts:
                if r.random() < .05: continue
                box((w, d, 0.12), (px, py, -0.075 + r.random() * 0.035 - (.03 if edge else 0)), M('slab'), (r.uniform(-.025, .025), r.uniform(-.025, .025), r.uniform(-.02, .02)), 0.025)
    drifts(nx, ny, seed)


def drifts(nx, ny, seed):
    """Dirt and salt blown over the rim of the paving, kept inside the footprint."""
    r = random.Random(seed + 77); dirt, pale = worn('drift', '#7d6454', 0, 0.98, '#a08874', .4, 0, 0.35, None, bump=1.0, vary=0.6), worn('driftpale', '#a89382', 0, 0.98, None, 0, 0, 0.3, None, bump=1.0, vary=0.4)
    for k in range(5 * (nx + ny)):
        w, d, sd = r.uniform(.14, .5), r.uniform(.12, .3), r.choice((-1, 1)); X, Y = nx / 2 - w * .8, ny / 2 - d
        x, y = (r.uniform(-X, X), sd * (Y - r.random() * .15)) if r.random() < nx / (nx + ny) else (sd * (X - r.random() * .15), r.uniform(-Y, Y)); o = rock(1.0 if False else .69, (x, y, -0.03), pale if r.random() < .4 else dirt, r.random() * 50, 1); o.scale = (w * 1.3, d * 1.3, r.uniform(.05, .11)); o.rotation_euler.z = r.uniform(-.4, .4)


def nef(loc, rot=0, army='red'):
    """Headquarters: a stranded flagship rebuilt as a fortress-cathedral."""
    g = group('nef', loc, rot); slab(8, 5, 1); inner(.79, (.18, .1, 0))
    torn = lambda i, j: 0.42 < i < 0.8 and (j < 0.17 or j > 0.83) and math.sin(i * 60 + j * 9) > -0.1
    hull(9.2, 3.7, 1.75, (0.5, 0, 0.25), M('timber'), gaps=torn)
    for k in range(9):  # iron bands round the hull, bone ribs rising from it
        x = -2.6 + k * 0.72; w = 1.8 * (1 if k < 6 else 1 - (k - 5) * 0.13)
        tube([(x, -w, 1.7), (x, -w * 0.98, 0.95), (x, -w * 0.62, 0.42)], 0.07, M('iron'))
        tube([(x, w, 1.7), (x, w * 0.98, 0.95), (x, w * 0.62, 0.42)], 0.07, M('iron'))
        if k > 2:
            for s in (-1, 1):
                tube([(x, s * w, 1.6), (x, s * w * 1.06, 2.5), (x + 0.1, s * w * 0.62, 3.25), (x + 0.15, 0, 3.45)], 0.1, M('bone'), 0.06)
    box((5.6, 0.14, 0.14), (0.9, 0, 3.4), M('iron'))
    box((5.2, 2.7, 0.12), (0.2, 0, 1.55), M('timber'), bevel=0.02)
    # Deck: engines, tanks and hatches between the ribs.
    for x in (0.2, 1.3, 2.4):
        cyl(0.42, 0.42, 1.4, (x, -0.7, 2.05), M('iron'), (-math.pi / 2, 0, 0), 20)
        for y in (-0.55, 0.0, 0.5):
            ring(0.44, 0.04, (x, y, 2.05), M('brass'), (math.pi / 2, 0, 0))
        box((0.3, 0.3, 0.7), (x + 0.55, 0.3, 1.65), M('dark')); lantern((x + 0.55, 0.3, 2.35), 1.2)
    # Stern keep: three towers, rose window, great door.
    box((2.9, 3.6, 2.7), (-3.4, 0, 0.1), M('stone'), taper=0.96, bevel=0.04)
    box((3.1, 3.8, 0.12), (-3.4, 0, 2.75), M('dark'))
    plate([(-1.75, 0), (1.75, 0), (0, 1.9)], 2.7, (-4.75, 0, 2.85), M('slate'), (0, 0, -math.pi / 2), 0.02)
    tower(1.15, 3.7, 2.7, (-4.6, -1.75, 0)); tower(1.15, 3.7, 2.7, (-4.6, 1.75, 0)); tower(1.0, 3.3, 2.1, (-2.1, -1.85, 0)); tower(1.0, 3.3, 2.1, (-2.1, 1.85, 0))
    tower(1.35, 5.2, 3.6, (-3.35, 0, 0.3), 1)
    for y in (-0.62, 0.0, 0.62):
        window(0.34, 1.0, (-3.35 + y * 1.0, -1.82, 1.1), 0)
    box((1.15, 0.5, 1.5), (-3.35, -1.9, 0), M('dark'), taper=0.85); window(0.62, 1.1, (-3.35, -2.16, 0.12), 0, M('lamp'))
    for x in (-4.1, -2.6):
        box((0.26, 1.0, 1.9), (x, -2.15, 0), M('stone'), taper=0.8, taper_y=0.25)
    # Masts, torn sails, bowsprit figurehead.
    for x, h, s in ((0.1, 5.6, 1), (2.4, 4.9, 2)):
        cyl(0.13, 0.06, h, (x, 0, 1.5), M('timber'), seg=10); box((0.09, 3.1, 0.09), (x, 0, h * 0.94 + 0.6), M('timber'), (0, 0, -1.0))
        canvas(2.8, 1.9, (x + 0.08, 0, h * 0.94 + 0.6), M('cloth', army), math.pi / 2 - 1.0, 0.45, 0.45, s); finial((x, 0, h + 1.4), 0.9)
        for y in (-1.5, 1.5):
            tube([(x, 0, h + 1.2), (x + 0.4, y, 1.75)], 0.018, M('dark'))
    tube([(4.4, 0, 2.7), (5.0, 0, 3.4), (5.3, 0, 4.2)], 0.17, M('bone'), 0.04)
    skull((4.75, 0, 3.0), .8); lantern((5.1, 0, 2.0), 1.8)
    # Clutter that gives scale.
    for x, y, h in ((2.2, -2.6, 0.5), (2.8, -2.9, 0.36), (3.6, 2.6, 0.45), (-0.6, -2.7, 0.4)):
        box((0.6, 0.5, h), (x, y, 0.08), M('timber'), (0, 0, x)); cyl(0.2, 0.2, 0.5, (x + 0.6, y + 0.1, 0.08), M('iron'), seg=12)
    tube([(-1.4, -1.95, 0.5), (-0.4, -2.35, 0.3), (1.0, -2.3, 0.3), (1.6, -1.6, 0.6)], 0.1, M('iron')); tube([(-1.4, -1.95, 0.8), (-0.2, -2.15, 0.6), (0.9, -2.0, 0.7)], 0.06, M('brass'))
    return g


def condenseur(loc, rot=0, army='red'):
    """Draws water out of the night fog with ribbed sails."""
    g = group('condenseur', loc, rot); slab(4, 3, 2); inner(.8)
    cyl(1.35, 1.2, 0.5, (0, 0, 0.05), M('stone'), seg=12); cyl(1.0, 1.0, 0.25, (0, 0, 0.5), M('iron'), seg=24)
    cyl(0.62, 0.62, 2.0, (0, 0, 0.7), M('water'), seg=24)
    for k in range(8):
        a = k * math.pi / 4; box((0.13, 0.13, 2.15), (0.72 * math.cos(a), 0.72 * math.sin(a), 0.7), M('iron'), (0, 0, a))
    for z in (0.78, 1.65, 2.6):
        ring(0.74, 0.08, (0, 0, z), M('brass'))
    cyl(0.95, 0.5, 0.45, (0, 0, 2.75), M('iron'), seg=16); spire(0.72, 1.7, (0, 0, 3.15))
    for k in range(3):  # fog sails on curved spars
        a = 0.3 + k * 1.27; c, s = math.cos(a), math.sin(a); p = (1.55 * c, 1.55 * s)
        tube([(0.7 * c, 0.7 * s, 0.6), (*p, 1.5), (2.0 * c, 2.0 * s, 4.1)], 0.08, M('timber'), 0.04)
        canvas(1.8, 2.4, (1.9 * c, 1.9 * s, 4.0), M('cloth', army), a + math.pi / 2, 0.5, 0.12, 7 + k)
        for j in range(4):
            box((1.8 - j * 0.1, 0.05, 0.05), (1.95 * c, 1.95 * s, 3.9 - j * 0.6), M('bone'), (0, 0, a + math.pi / 2), 0)
    for x, y in ((1.75, -1.15), (-1.75, 1.15)):
        cyl(0.55, 0.55, 0.95, (x, y, 0.05), M('iron'), seg=20); ball(0.55, (x, y, 1.0), M('iron'), (1, 1, 0.55)); ring(0.56, 0.05, (x, y, 0.6), M('brass'))
        cyl(0.16, 0.16, 0.06, (x, y, 1.29), M('water')); tube([(x * 0.7, y * 0.7, 0.4), (x * 0.45, y * 0.45, 0.8), (0, 0, 0.9)], 0.09, M('brass'))
    return g


def saline(loc, rot=0, army='red'):
    """Refinery: raw salt in, living salt out."""
    g = group('saline', loc, rot); slab(6, 5, 3)
    box((3.2, 2.6, 1.7), (-1.1, 0.8, 0.05), M('stone'), bevel=0.04); box((3.35, 2.75, 0.12), (-1.1, 0.8, 1.72), M('dark'))
    for k in range(3):  # saw-tooth roof with glowing skylights
        x = -2.15 + k * 1.05
        plate([(-0.52, 0), (0.52, 0), (0.42, 0.85)], 2.5, (x, -0.45, 1.8), M('iron'), bevel=0.02)
        box((0.05, 2.2, 0.42), (x + 0.5, 0.8, 1.92), M('window'), (0, -0.12, 0), 0)
    for x, h in ((-2.5, 4.4), (-1.75, 3.6)):
        cyl(0.36, 0.24, h, (x, 2.0, 0.05), M('stone'), seg=14); [ring(0.31 - 0.02 * i, 0.05, (x, 2.0, h * (0.45 + 0.25 * i)), M('iron')) for i in range(3)]
        cyl(0.2, 0.2, 0.05, (x, 2.0, h + 0.03), M('window'))
    for x in (-2.1, -1.1, -0.1):
        window(0.4, 0.95, (x, -0.5, 0.35), 0)
    salt = worn('saltpile', '#cdc3b8', 0, 0.8, None, 0, 0, 0, None, bump=0.6, vary=0.15)
    for x, y in ((1.75, 1.35), (1.75, -1.35)):  # evaporation pans with rotating rakes
        cyl(1.12, 1.12, 0.42, (x, y, 0.05), M('iron'), seg=28); cyl(1.0, 1.0, 0.05, (x, y, 0.43), M('brine') if y > 0 else salt, seg=28); [rock(random.Random(k).uniform(.06, .17), (x + .88 * math.cos(k * .9), y + .88 * math.sin(k * .9), .47), salt, k, .4) for k in range(7)]
        ring(1.12, 0.07, (x, y, 0.48), M('brass')); cyl(0.12, 0.1, 0.8, (x, y, 0.4), M('dark')); box((2.1, 0.09, 0.09), (x, y, 1.0), M('iron'), (0, 0, 0.5 + y))
    rock(.69, (1.75, -1.35, .45), salt, 5, .75)
    box((2.6, 0.5, 0.1), (0.25, -1.35, 0.95), M('dark'), (0, 0.32, 0)); [box((0.09, 0.4, 0.7 + 0.28 * i), (-0.7 + 0.75 * (2 - i), -1.35, 0.05), M('iron')) for i in range(3)]
    for k in range(6):
        rock(0.15, (-0.85 + k * 0.36, -1.35, 1.38 - k * 0.12), salt, k + 2, .8)
    [rock(q, (x, y, .05), salt, q * 40, z) for x, y, q, z in ((-2.25, -1.65, .66, .8), (-1.45, -1.95, .45, .7), (-2.55, -2.1, .28, .6), (-1.75, -2.2, .2, .6), (-.95, -2.15, .15, .6))]; tube([(-1.6, -1.45, .1), (-1.9, -1.6, .55), (-2.2, -1.75, 1.05)], .025, M('timber'))
    tube([(0.6, 1.4, 0.6), (0.4, 1.5, 1.3), (-0.2, 1.5, 1.6)], 0.12, M('brass')); lantern((0.55, -0.55, 1.3), 1.4)
    return g


def dortoir(loc, rot=0, army='red'):
    """Barracks under an overturned hull."""
    g = group('dortoir', loc, rot); slab(6, 4, 4)
    box((4.6, 2.0, 0.95), (-0.1, 0, 0.05), M('stone'), bevel=0.04)
    hull(6.0, 2.8, 1.5, (0, 0, 2.6), M('timber'), (math.pi, 0, 0), 0.0, 0.93, sheer=0.12)
    box((5.4, 0.16, 0.2), (-0.1, 0, 2.52), M('iron'))
    for k in range(6):
        x = -2.3 + 0.86 * k; tube([(x, -1.42, 1.05), (x, -1.2, 2.0), (x, 0, 2.7), (x, 1.2, 2.0), (x, 1.42, 1.05)], 0.07, M('iron')); cyl(0.07, 0, 0.42, (x, 0, 2.66), M('bone'), seg=6, bevel=0)
    for x in (-1.9, -0.9, 0.9, 1.9):
        window(0.34, 0.68, (x, -1.02, 0.2), 0)
    box((0.95, 0.7, 1.35), (0, -1.15, 0.05), M('stone'), taper=0.9); window(0.5, 0.95, (0, -1.5, 0.12), 0, M('lamp')); spire(0.8, 1.0, (0, -1.15, 1.4))
    for x in (-2.6, 2.6):
        cyl(0.05, 0.04, 2.5, (x, -1.5, 0), M('dark'), seg=8); canvas(0.6, 1.4, (x, -1.53, 2.4), M('cloth', army), 0, 0.06, 0.4, 11 + int(x)); finial((x, -1.5, 2.4), 0.7)
    lantern((0.72, -1.5, 0.9), 1.1); lantern((-0.72, -1.5, 0.9), 1.1)
    return g


def phare(loc, rot=0, army='red'):
    """Defence tower: a lighthouse whose lamp burns."""
    g = group('phare', loc, rot); slab(2, 2, 5)
    cyl(1.0, 0.85, 0.5, (0, 0, 0.05), M('stone'), seg=8); cyl(0.74, 0.46, 3.3, (0, 0, 0.5), M('stone'), seg=16)
    for z in (1.3, 2.4):
        cyl(0.74 - (z - 0.5) * 0.085 + 0.02, 0.72 - z * 0.085 + 0.02, 0.4, (0, 0, z), M('paint', army), seg=16)
    cyl(0.72, 0.8, 0.16, (0, 0, 3.75), M('iron'), seg=16); cyl(0.34, 0.34, 0.6, (0, 0, 3.9), M('lamp'), seg=12)
    for k in range(8):
        a = k * math.pi / 4; box((0.06, 0.06, 0.62), (0.44 * math.cos(a), 0.44 * math.sin(a), 3.9), M('dark'), bevel=0); box((0.04, 0.04, 0.3), (0.74 * math.cos(a), 0.74 * math.sin(a), 3.9), M('brass'), bevel=0)
    cyl(0.6, 0.0, 0.95, (0, 0, 4.5), M('slate'), seg=8); finial((0, 0, 5.3), 0.9); window(0.3, 0.6, (0, -0.72, 0.62), 0)
    for k in range(4): a = k * math.pi / 2 + .78; canvas(.4, 1.0, (.72 * math.cos(a), .72 * math.sin(a), 3.7), M('cloth', army), a + math.pi / 2, .08, .5, k)
    return g


def pennant(w, h, loc, mat):
    """Flag streaming back from its pole, with a torn swallow tail."""
    bm = bmesh.new(); A, B = 16, 8; g = []
    for i in range(A + 1):
        u = i / A; g.append([])
        for j in range(B + 1):
            v = j / B - 0.5; x = u * w * (1 - 0.32 * u * (1 - abs(v) * 2)); g[i].append(bm.verts.new((-x, 0.09 * u * math.sin(u * 7 + v), v * h * (1 - 0.15 * u) - 0.1 * u * u)))
    for i in range(A):
        for j in range(B): bm.faces.new((g[i][j], g[i + 1][j], g[i + 1][j + 1], g[i][j + 1]))
    return finish(bm, mat, loc, smooth=True, solid=0.015)


def carene(loc, rot=0, army='red'):
    """Battle tank: an overturned keel for armour, a bone ram at the prow."""
    g = group('carene', loc, rot)
    for s in (-1, 1):  # tracks with road wheels and guards
        box((2.3, 0.3, 0.44), (0, s * 0.68, 0.08), M('dark'), bevel=0.12)
        half, rad = 0.98, 0.27; per = 4 * half + 2 * math.pi * rad; n = 44
        for k in range(n):  # links laid along the belt's oval path
            q = k / n * per
            if q < 2 * half: px, pz, a = -half + q, 0.3 + rad, 0
            elif q < 2 * half + math.pi * rad: t = (q - 2 * half) / rad; px, pz, a = half + rad * math.sin(t), 0.3 + rad * math.cos(t), t
            elif q < 4 * half + math.pi * rad: px, pz, a = half - (q - 2 * half - math.pi * rad), 0.3 - rad, math.pi
            else: t = (q - 4 * half - math.pi * rad) / rad; px, pz, a = -half - rad * math.sin(t), 0.3 - rad * math.cos(t), math.pi + t
            box((0.105, 0.5, 0.055), (px, s * 0.68, pz - 0.027), M('dark'), (0, a, 0), 0.012)
        for k in range(5):
            cyl(0.2, 0.2, 0.07, (-0.88 + k * 0.44, s * 0.88 - (0.07 if s < 0 else 0), 0.29), M('iron'), (-math.pi / 2, 0, 0), 14); ball(0.06, (-0.88 + k * 0.44, s * 0.95, 0.29), M('dark'), sub=2)
        box((2.6, 0.5, 0.06), (0, s * 0.68, 0.64), M('paint', army), bevel=0.02); rivets((-1.2, s * 0.9, 0.71), (1.2, s * 0.9, 0.71), 9, r=0.026)
    hull(3.0, 1.25, 0.62, (0, 0, 1.12), M('iron'), (math.pi, 0, 0), 0.0, 0.97, 0.05, 0.1)
    tube([(-1.35, 0, 1.06), (0, 0, 1.16), (1.2, 0, 1.0), (1.72, 0, 0.55)], 0.06, M('brass'), 0.05)
    tube([(1.2, 0.35, 0.55), (1.75, 0.22, 0.5), (2.05, 0, 0.8)], 0.09, M('bone'), 0.02); tube([(1.2, -0.35, 0.55), (1.75, -0.22, 0.5), (2.05, 0, 0.8)], 0.09, M('bone'), 0.02)
    cyl(0.5, 0.42, 0.14, (-0.2, 0, 1.02), M('dark'), seg=18); box((0.95, 0.8, 0.4), (-0.25, 0, 1.14), M('paint', army), taper=0.72, bevel=0.06)
    cyl(0.1, 0.075, 1.5, (0.1, 0, 1.33), M('iron'), (0, math.pi / 2 - 0.04, 0), 14); cyl(0.13, 0.13, 0.24, (1.45, 0, 1.38), M('brass'), (0, math.pi / 2 - 0.04, 0), 14); cyl(0.14, 0.12, 0.4, (0.15, 0, 1.33), M('dark'), (0, math.pi / 2 - 0.04, 0), 14)
    cyl(0.17, 0.17, 0.08, (-0.35, 0.12, 1.54), M('dark')); lantern((-0.62, -0.25, 1.5), 0.9)
    for s in (-0.3, 0.3):
        tube([(-1.3, s, 0.7), (-1.55, s, 0.8), (-1.6, s, 1.25)], 0.06, M('brass'))
    cyl(0.018, 0.014, 1.0, (-0.6, 0.28, 1.5), M('dark'), seg=6, bevel=0); pennant(0.72, 0.36, (-0.6, 0.28, 2.3), M('cloth', army))
    for k in range(3): cyl(0.09, 0.09, 0.42, (-1.02, -0.62 + k * 0.03, 0.8 + k * 0.01), M('robe'), (0, math.pi / 2, 0.1 * k), 10) if k < 1 else None
    box((0.42, 0.3, 0.2), (-0.95, 0.66, 0.7), M('timber'), (0, 0, 0.1), 0.02); box((0.3, 0.26, 0.16), (0.62, -0.68, 0.7), M('leather'), (0, 0, -0.15), 0.04); ring(0.14, 0.03, (0.75, 0.68, 0.73), M('timber'))
    return g


def skiff(loc, rot=0, army='red'):
    """Fast sail-buggy."""
    g = group('skiff', loc, rot)
    hull(2.2, 0.72, 0.36, (0, 0, 0.36), M('timber'), solid=0.04, sheer=0.5); box((1.3, 0.5, 0.06), (-0.25, 0, 0.66), M('iron'))
    for x, y in ((-.7, -.78), (-.7, .78), (.9, 0)): wheel(.34, .13, (x, y, .34), 7)
    tube([(-.7, -.76, .35), (-.7, 0, .62), (-.7, .76, .35)], .05, M('iron')); [box((.62, .2, .04), (-.7, y, .72), M('paint', army), (0, 0, 0), .015) for y in (-.76, .76)]
    for t in (-1, 1): plate([(-.75, 0), (.55, .04), (.8, .24), (-.75, .16)], .03, (-.15, t * .37 - .015, .6), M('paint', army), (0, 0, 0), .008); tube([(-.7, t * .7, .7), (.1, 0, 2.2)], .012, M('dark')); tube([(1.0, 0, .85), (.6, t * .3, .75)], .03, M('brass'))
    cyl(.05, .025, 2.55, (.1, 0, .65), M('timber'), (0, -.08, 0), 8); finial((-.1, 0, 3.05), .55); swing = inner(1, (.06, 0, 0)); swing.rotation_euler.z = .42; tube([(0, 0, 1.0), (-1.4, 0, 1.02)], .035, M('timber')); tube([(-.04, 0, 1.05), (-.5, 0, 2.1), (-1.0, 0, 2.75)], .028, M('timber'))
    bm = bmesh.new(); A = 14; G = []  # lateen sail, bellied by the wind
    for i in range(A + 1):
        u = i / A; lo, hi = Vector((-1.35 * u, 0, 1.02)), Vector((-.04 - .96 * u, 0, 1.08 + 1.65 * u)); row = []
        for q in range(A + 1): v = q / A; pt = lo.lerp(hi, v); pt.y = .3 * math.sin(math.pi * v) * math.sin(math.pi * min(1, u * 1.1)) + .015 * math.sin(v * 22); row.append(bm.verts.new(pt))
        G.append(row)
    for i in range(A):
        for q in range(A): bm.faces.new((G[i][q], G[i + 1][q], G[i + 1][q + 1], G[i][q + 1]))
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=.004); finish(bm, M('cloth', army), smooth=True, solid=.02); kit._parent = g
    cyl(.05, .05, .75, (.45, 0, .98), M('iron'), (0, math.pi / 2, 0), 10); cyl(.065, .065, .12, (1.15, 0, .98), M('brass'), (0, math.pi / 2, 0), 10); box((.24, .2, .26), (.4, 0, .72), M('dark')); lantern((-1.02, 0, .8), .8)
    rider((-.35, 0, .7), army, .9); skull((1.2, 0, .82), .3); crate((-.8, .1, .68), .22); ring(.1, .03, (-.8, -.13, .72), M('timber'))
    return g


def limb(a, b, c, r0, r1, mat):
    """Two-segment limb with a visible joint."""
    tube([a, tuple((p + q) / 2 for p, q in zip(a, b)), b], r0, mat, (r0 + r1) / 2)
    tube([b, tuple((p + q) / 2 for p, q in zip(b, c)), c], (r0 + r1) / 2 * 1.02, mat, r1)
    ball((r0 + r1) / 2 * 1.02, b, mat, sub=2)


def coat(z_top, z_bot, r_top, r_bot, mat, sway=0.0, split=0.5, seed=0):
    """Long coat, open at the front, hem torn and blown back by the wind."""
    bm = bmesh.new(); A, B = 26, 9; r = random.Random(seed); hem = [r.uniform(-.05, .05) for _ in range(A + 1)]; g = []
    for i in range(A + 1):
        th = split + (2 * math.pi - 2 * split) * i / A; row = []
        for j in range(B + 1):
            f = j / B; rad = (r_top + (r_bot - r_top) * f ** 1.3) * (1 + 0.13 * f * math.sin(th * 7 + seed))
            row.append(bm.verts.new((rad * math.cos(th) * 0.85 - sway * f * f, rad * math.sin(th), z_top + (z_bot - z_top) * f + hem[i] * f ** 4)))
        g.append(row)
    for i in range(A):
        for j in range(B):
            bm.faces.new((g[i][j], g[i + 1][j], g[i + 1][j + 1], g[i][j + 1]))
    return finish(bm, mat, smooth=True, solid=0.018)


def tricorne(loc, size=1.0):
    bm = bmesh.new(); A = 30; rows = []
    for rad, z in ((0.0, 0.1), (0.055, 0.1), (0.078, 0.07), (0.082, 0.0), (0.12, 0.0), (0.165, 0.0)):
        rows.append([])
        for i in range(A):
            t = 2 * math.pi * i / A; up = max(0.0, (rad - 0.082) / 0.083) ** 1.2; side = abs(math.sin(1.5 * t)) ** 0.8  # brim folds up on three sides
            q = rad * (1 - 0.3 * up * side) * (1.18 if up and math.cos(3 * t) > 0.6 else 1); rows[-1].append(bm.verts.new((q * math.cos(t), q * math.sin(t), z + 0.115 * up * side)))
    bmesh.ops.scale(bm, verts=bm.verts, vec=(size, size, size))
    for a, b in zip(rows, rows[1:]):
        for i in range(A):
            bm.faces.new((a[i], b[i], b[(i + 1) % A], a[(i + 1) % A]))
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    return finish(bm, M('leather'), loc, (0, 0.06, 0), smooth=True, solid=0.012)


def pelerin(loc, rot=0, army='red', spear=False, step=0.0):
    """Fanatic corsair: long torn coat, bone mask, tricorne or hood, crossbelts, and a big weapon.
    `step` (0..1) walks: legs, arms and hem follow it."""
    g = group('pelerin', loc, rot, 1.3); w = math.sin(step * 2 * math.pi) * 0.2; lean = 0.05; leather, cloth, coatm = M('leather'), M('cloth', army), M('robe')
    for s in (-1, 1):
        f = 0.05 + s * (0.11 + w * 0.9 if step else 0.12); lift = max(0, s * math.cos(step * 2 * math.pi)) * 0.1 if step else 0
        limb((0, s * 0.075, 0.6), (0.06 + f * 0.6, s * 0.1, 0.34), (f - 0.05, s * 0.11, 0.07 + lift), 0.075, 0.05, leather)
        box((0.2, 0.09, 0.08), (f, s * 0.11, lift), M('dark'), bevel=0.025); cyl(0.07, 0.062, 0.13, (f - 0.05, s * 0.11, 0.1 + lift), M('dark'), seg=10)
    box((0.2, 0.28, 0.32), (0.0, 0, 0.6), cloth, taper=1.18, bevel=0.06); coat(0.84, 0.37, 0.15, 0.225, coatm, 0.1 + abs(w) * 0.4, 0.95, int(loc[0] * 7) if loc else 0)
    box((0.13, 0.24, 0.24), (-0.2, 0, 0.6), leather, (0, -0.08, 0), 0.04); cyl(0.055, 0.055, 0.34, (-0.2, -0.17, 0.885), M('timber'), (-math.pi / 2, 0, 0), 10); box((0.05, 0.06, 0.05), (-0.275, 0, 0.7), M('brass'), bevel=0.01)
    tube([(-0.02, 0.17, 0.56), (-0.16, 0.21, 0.4), (-0.34, 0.22, 0.3)], 0.017, M('iron'), 0.006); ring(0.035, 0.012, (0.0, 0.17, 0.58), M('brass'))
    ring(0.135, 0.028, (0, 0, 0.63), M('dark')); box((0.03, 0.07, 0.06), (0.125, 0, 0.6), M('brass'), bevel=0.01)
    tube([(0.09, 0.14, 0.9), (0.14, 0.0, 0.76), (0.1, -0.13, 0.65)], 0.022, M('dark')); tube([(0.08, -0.14, 0.9), (0.14, 0.0, 0.77), (0.1, 0.13, 0.66)], 0.022, M('dark'))
    for s in (-1, 1):
        ball(0.085, (0, s * 0.175, 0.875), leather, (1.1, 1, 0.7), 2)
    coat(0.97, 0.73, 0.085, 0.235, cloth, 0.04, 0.7, 5)
    # Head: scarf, mask with dark sockets, headgear.
    cyl(0.055, 0.05, 0.1, (0.01, 0, 0.9), coatm, seg=8); ball(0.088, (0.02, 0, 1.03), coatm, (1, 0.92, 1.12), 2)
    ball(0.088, (0.055, 0, 1.02), M('bone'), (0.8, 0.9, 1.2), 2)
    for s in (-1, 1):
        ball(0.018, (0.108, s * 0.03, 1.045), M('dark'), sub=1)
    tube([(0.0, -0.08, 0.95), (0.08, 0, 0.93), (0.0, 0.08, 0.95)], 0.035, cloth); sail(0.1, 0.34, (-0.1, 0.02, 0.97), cloth, math.pi / 2, -0.12, 0.5, 4)
    if spear:
        coat(1.17, 0.84, 0.05, 0.16, cloth, 0.05, 0.75, 3); ball(0.094, (-0.012, 0, 1.075), cloth, (1.05, 1.0, 0.95), 2); tube([(-0.05, 0, 1.13), (-0.14, 0, 1.12), (-0.21, 0, 1.03)], 0.05, cloth, 0.008)
    else:
        tricorne((0.0, 0, 1.08), 1.22)
    if spear:  # harpoon, line and barbs
        limb((0, -0.18, 0.88), (-0.08, -0.29, 0.72), (0.08, -0.26, 0.62), 0.05, 0.036, coatm); limb((0, 0.18, 0.88), (0.12, 0.2, 0.7), (0.32, -0.1, 0.71), 0.05, 0.036, coatm)
        q = (0, math.pi / 2 - 0.2, 0.0); cyl(0.026, 0.026, 1.35, (-0.5, -0.2, 0.52), M('timber'), q, 7, 0); cyl(0.06, 0.0, 0.32, (0.8, -0.2, 0.785), M('iron'), q, 5, 0)
        for s in (-1, 1):
            cyl(0.014, 0, 0.13, (0.86, -0.2, 0.8), M('iron'), (s * 0.5, -math.pi / 2 - 0.2, 0), 5, 0)
        ring(0.075, 0.017, (-0.12, 0.13, 0.62), M('timber'), (math.pi / 2, 0, 0.4)); tube([(-0.35, -0.2, 0.55), (-0.3, 0.0, 0.42), (-0.12, 0.13, 0.55)], 0.01, M('timber'))
    else:  # blunderbuss across the body, cutlass at the hip
        limb((0, -0.18, 0.88), (0.04, -0.27, 0.68), (0.2, -0.13, 0.66), 0.05, 0.036, coatm); limb((0, 0.18, 0.88), (0.16, 0.2, 0.7), (0.4, -0.03, 0.72), 0.05, 0.036, coatm)
        q = (0, math.pi / 2 - 0.12, 0.08); box((0.09, 0.045, 0.26), (-0.05, -0.12, 0.64), M('timber'), q, 0.012, 0.6); cyl(0.036, 0.032, 0.5, (0.18, -0.1, 0.67), M('iron'), q, 8, 0); cyl(0.034, 0.078, 0.17, (0.67, -0.06, 0.73), M('brass'), q, 10, 0)
        tube([(-0.02, 0.17, 0.62), (-0.2, 0.2, 0.42), (-0.4, 0.2, 0.36)], 0.018, M('iron'), 0.006); ring(0.035, 0.01, (0.0, 0.17, 0.63), M('brass'), (math.pi / 2, 0, 0))
    return g


def ossuaire(loc, rot=0, army='red', step=None):
    """Colossus: a furnace on hunched iron legs, wearing the skull of a deep-sea predator. It drags an anchor."""
    g = group('ossuaire', loc, rot); iron, dark, bone, brass = M('iron'), M('dark'), M('bonedark'), M('brass')
    for s in (-1, 1):  # bent, planted legs with claws
        a = 0 if step is None else step * 2 * math.pi; f = .1 - s * .65 * math.cos(a); up = max(0, s * math.sin(a)) * .5
        hip, knee, ank = (-0.15, s * 0.75, 2.0), (f + 0.35 + up * .3, s * 1.15, 1.35 + up * .5), (f - 0.15, s * 1.12, 0.42 + up); foot = inner(1, (0, 0, up))
        kit._parent = g; tube([hip, tuple((a + b) / 2 for a, b in zip(hip, knee)), knee], 0.34, dark, 0.27); tube([knee, tuple((a + b) / 2 for a, b in zip(knee, ank)), ank], 0.24, iron, 0.3)
        ball(0.32, knee, iron, sub=3); box((0.12, 0.42, 0.5), (knee[0] + 0.24, knee[1], knee[2] - 0.2), iron, (0, 0.3, 0), 0.04, 0.7); kit._parent = foot; box((0.95, 0.72, 0.3), (f + 0.05, s * 1.12, 0), dark, taper=0.72, bevel=0.06)
        for d in (-0.26, 0, 0.26):
            tube([(f + 0.4, s * 1.12 + d, 0.22), (f + 0.72, s * 1.12 + d * 1.25, 0.2), (f + 0.98, s * 1.12 + d * 1.4, 0.0)], 0.1, bone, 0.02)
        kit._parent = g
        for d in (-0.13, 0.13):
            tube([(hip[0] - 0.2, s * 0.95 + d, 1.9), (f - 0.2, s * 1.28 + d, 1.3), (f - 0.38, s * 1.15 + d, 0.5)], 0.055, brass)
    box((1.15, 1.5, 0.55), (-0.2, 0, 1.75), dark, bevel=0.1)
    # Barrel chest, open to the fire inside, behind a cage of ribs.
    ball(1.12, (0.0, 0, 2.95), iron, (0.95, 1.12, 0.92), 4); box((0.7, 1.05, 0.9), (0.62, 0, 2.35), M('window'), (0, 0.12, 0), 0.1)
    for k in range(6):
        z = 2.25 + k * 0.23; ww = 0.62 + 0.42 * math.sin((k + 1) / 7 * math.pi)
        for s in (-1, 1):
            tube([(-0.5, s * 1.18, z + 0.42), (0.35, s * (ww + 0.45), z + 0.22), (1.05, s * ww * 0.75, z - 0.02), (1.22, s * 0.1, z - 0.12)], 0.085, dark, 0.05)
    for z in (2.35, 2.75, 3.15):
        box((0.1, 1.0, 0.09), (1.02, 0, z), dark, bevel=0.02)
    # Hunched back: vertebrae, boiler stacks, harpoons still stuck in it.
    for k in range(9):
        a = -0.5 + k * 0.32; x, z = -0.35 - 1.02 * math.cos(a), 2.9 + 1.12 * math.sin(a); box((0.3, 0.36, 0.22), (x, 0, z), bone, (0, -a, 0), 0.05); tube([(x, 0, z), (x - 0.4 * math.cos(a), 0, z + 0.42 * math.sin(a) + 0.12), (x - 0.62 * math.cos(a) - 0.1, 0, z + 0.55 * math.sin(a) + 0.32)], 0.11, bone, 0.01)
    for s in (-1, 1):
        cyl(0.19, 0.15, 1.25, (-0.85, s * 0.62, 3.45), dark, (0, -0.42, 0), 14); ring(0.18, 0.035, (-1.27, s * 0.62, 4.42), brass, (0, -0.42, 0)); cyl(0.12, 0.12, 0.04, (-1.33, s * 0.62, 4.55), M('window'), (0, -0.42, 0), 12)
    for p, q in (((-0.7, -0.35, 3.6), (-1.35, -1.0, 4.9)), ((-0.9, 0.5, 3.3), (-2.05, 1.05, 4.35))):
        tube([p, tuple((a + b) / 2 for a, b in zip(p, q)), q], 0.03, M('timber'))
    # Shoulders: riveted hull plates with broken ribs.
    for s in (-1, 1):
        hull(1.7, 1.25, 0.6, (-0.05, s * 1.38, 4.05), M('paint', army), (math.pi + s * 0.45, 0, 0.1 * s), 0.05, 0.9, 0.06, 0.1); rivets((-0.7, s * 1.72, 3.55), (0.6, s * 1.72, 3.55), 7, r=0.045); ball(0.42, (0, s * 1.3, 3.3), dark, sub=3)
        for d in (-0.45, 0.0, 0.45):
            tube([(d, s * 1.45, 3.95), (d - 0.05, s * 1.8, 4.3), (d - 0.25, s * 1.85, 4.75)], 0.09, bone, 0.01)
    # Predator skull, low and thrust forward: long jaws, rows of teeth, sunken burning eyes.
    up = [(0.75, 0, 3.75), (1.35, 0, 3.78), (2.0, 0, 3.45), (2.55, 0, 3.12)]
    for y in (-0.17, 0.0, 0.17):
        tube([(x, y * (1.5 - 0.35 * i), z + (0.05 if y == 0 else 0)) for i, (x, _, z) in enumerate(up)], 0.36, M('bone'), 0.12)
    for s in (-1, 1):
        ball(0.25, (1.12, s * 0.36, 3.72), M('bone'), (1.35, 0.75, 0.85), 3); ball(0.15, (1.3, s * 0.42, 3.7), dark, (1.1, 0.8, 0.8), 2); ball(0.075, (1.36, s * 0.47, 3.7), M('lamp'), sub=2)
        tube([(1.0, s * 0.3, 3.95), (1.4, s * 0.42, 3.9), (1.72, s * 0.32, 3.7)], 0.09, bone, 0.04)
        tube([(0.85, s * 0.34, 3.35), (1.5, s * 0.32, 2.98), (2.25, s * 0.1, 2.72)], 0.14, bone, 0.06); tube([(0.7, s * 0.4, 3.9), (0.1, s * 0.8, 4.35), (0.35, s * 1.05, 4.95)], 0.13, bone, 0.015)
        for k in range(9):
            f = k / 8; x = 1.42 + 1.05 * f; yy = s * (0.34 - 0.24 * f); L = 0.3 - 0.12 * abs(f - 0.4)
            cyl(0.05, 0.0, L, (x, yy, 3.42 - 0.38 * f), M('bone'), (math.pi, 0.15, 0), 6, 0); cyl(0.042, 0.0, L * 0.85, (x - 0.06, yy * 0.9, 3.0 - 0.27 * f), M('bone'), (0, 0.1, 0), 6, 0)
    # Right arm: ship's anchor on a chain. Left arm: a triple deck gun.
    tube([(0, -1.4, 3.35), (0.25, -1.95, 2.65), (0.8, -1.95, 2.25)], 0.25, iron, 0.22); ball(0.27, (0.25, -1.92, 2.65), dark, sub=2)
    cyl(0.09, 0.09, 2.2, (0.85, -1.95, 0.55), dark, seg=10); tube([(0.25, -1.95, 1.25), (0.35, -1.95, 0.55), (0.85, -1.95, 0.42), (1.35, -1.95, 0.55), (1.5, -1.95, 1.25)], 0.13, iron, 0.1)
    for x, t in ((0.22, -0.4), (1.52, 0.4)):
        cyl(0.2, 0.0, 0.42, (x, -1.95, 1.1), iron, (0, t, 0), 5, 0)
    box((0.9, 0.12, 0.12), (0.85, -1.95, 2.45), dark); ring(0.17, 0.045, (0.85, -1.95, 2.86), brass, (math.pi / 2, 0, 0))
    for k in range(7):
        ring(0.085, 0.03, (0.75 - k * 0.17, -1.95 + k * 0.08, 2.9 - 0.22 * math.sin(k / 6 * math.pi)), dark, (math.pi / 2 * (k % 2), 0.3, 0))
    tube([(0, 1.4, 3.35), (0.2, 1.95, 2.75), (0.6, 1.95, 2.5)], 0.26, iron, 0.25); box((0.95, 0.75, 0.6), (0.75, 1.95, 2.2), dark, bevel=0.07)
    for y, z in ((1.75, 2.38), (2.15, 2.38), (1.95, 2.68)):
        cyl(0.12, 0.1, 1.15, (1.15, y, z), iron, (0, math.pi / 2, 0), 12); ring(0.12, 0.035, (2.25, y, z), brass, (0, math.pi / 2, 0))
    sail(1.2, 1.7, (-1.0, 0, 2.6), M('robe'), math.pi / 2, -0.35, 0.7, 13)
    return g


def racleuse(loc, rot=0, army='red'):
    """Harvester: scrapes the crust and carries it home."""
    g = group('racleuse', loc, rot)
    for s in (-1, 1):
        box((2.7, 0.46, 0.6), (-0.1, s * 0.85, 0.05), M('dark'), bevel=0.18); [cyl(0.24, 0.24, 0.08, (-1.0 + k * 0.6, s * 0.85 + (0.24 if s > 0 else -0.32), 0.32), M('iron'), (-math.pi / 2, 0, 0), 14) for k in range(4)]
    box((2.5, 1.35, 0.35), (-0.1, 0, 0.45), M('iron')); box((1.7, 1.55, 0.8), (-0.55, 0, 0.78), M('paint', army), taper=1.14, bevel=0.05)
    salt = MATS.get('saltpile') or worn('saltpile', '#cdc3b8', 0, 0.8, None, 0, 0, 0, None, bump=0.6, vary=0.15)
    [rock(q, (x, y, z), salt, q * 31 + y, .7) for x, y, z, q in ((-.55, 0, 1.4, .66), (-1.0, .45, 1.45, .4), (-1.0, -.42, 1.45, .42), (-.1, .4, 1.42, .4), (-.12, -.45, 1.45, .36), (-.6, .1, 1.72, .36), (.2, .1, 1.5, .25), (-1.3, .0, 1.5, .28))]; [box((0.09, 1.86, 0.86), (-1.38 + 0.42 * k, 0, 0.76), M('iron'), bevel=0.02) for k in range(5)]; [box((1.95, 0.09, 0.12), (-0.55, s * 0.92, 1.54), M('iron'), bevel=0.02) for s in (-1, 1)]; [tube([(-1.5, s * 0.95, 0.75), (-0.5, s * 1.02, 0.7), (0.4, s * 0.9, 0.85)], 0.05, M('brass')) for s in (-1, 1)]; rivets((-1.4, -0.96, 1.6), (0.3, -0.96, 1.6), 8, r=0.03); box((0.65, 1.0, 0.75), (0.7, 0, 0.78), M('iron'), taper=0.8, bevel=0.06); box((0.05, 0.72, 0.24), (0.99, 0, 1.12), M('lamp'), (0, -0.1, 0), 0)
    for s in (-1, 1):
        tube([(0.8, s * 0.72, 0.8), (1.5, s * 0.75, 0.95), (1.85, s * 0.72, 0.5)], 0.08, M('brass'))
    cyl(0.4, 0.4, 1.6, (1.85, -0.8, 0.45), M('iron'), (-math.pi / 2, 0, 0), 16)
    for k in range(10):
        a = k * math.pi / 5; [cyl(0.07, 0, 0.3, (1.85 + 0.38 * math.cos(a), y, 0.45 + 0.38 * math.sin(a)), M('bone'), (0, math.pi / 2 - a, 0), 5, 0) for y in (-0.6, -0.2, 0.2, 0.6)]
    [box((2.6, .5, .05), (-.1, t * .85, .68), M('paint', army), bevel=.02) for t in (-1, 1)]; [rivets((-1.3, t * 1.07, .74), (1.1, t * 1.07, .74), 9, r=.026) for t in (-1, 1)]; box((.72, 1.04, .07), (.7, 0, 1.53), M('paint', army), bevel=.02); cyl(.13, .13, .07, (.75, -.05, 1.6), M('dark'), seg=12); skull((1.12, 0, .85), .3); barrel((.2, -.7, .72), .12, .3)
    for t in (-1, 1): tube([(-1.45, t * .7, 1.5), (-1.6, t * .75, 2.0), (-1.3, t * .45, 2.35)], .06, M('bone'), .015)
    cyl(.018, .014, .9, (.4, -.4, 1.5), M('dark'), seg=6, bevel=0); pennant(.6, .32, (.4, -.4, 2.25), M('cloth', army))
    cyl(0.1, 0.08, 0.8, (0.45, 0.45, 1.4), M('dark')); lantern((0.7, -0.35, 1.52), 1.0)
    return g


def chantier(loc, rot=0, army='red'):
    """Sail and vehicle yard: a hull on its slip under a gantry crane, a sail loft behind."""
    g = group('chantier', loc, rot); slab(6, 5, 6); iron, dark, wood, brass = M('iron'), M('dark'), M('timber'), M('brass')
    box((2.5, 1.5, 1.45), (-1.65, 1.45, .03), M('stone'), bevel=.04); box((2.65, 1.65, .1), (-1.65, 1.45, 1.45), dark)
    roof(2.7, .92, 1.15, (-1.65, 1.45, 1.54), 7)
    for x in (-2.9, -.4): finial((x, 1.45, 2.6), .7)
    for x in (-2.55, -.75): window(.34, .8, (x, .7, .35))
    box((.95, .3, 1.35), (-1.65, .65, .03), M('stone'), taper=.92); window(.62, 1.1, (-1.65, .5, .1), 0, M('lamp')); lantern((-1.1, .5, 1.0), 1.1)
    cyl(.22, .16, 3.3, (-2.6, 2.0, .05), M('stone'), seg=10); ring(.2, .04, (-2.6, 2.0, 2.9), iron)
    # The slip: keel blocks, ribs standing bare above the planking already laid.
    for k in range(8): box((.18, 1.2, .3), (-.75 + k * .5, -.75, .03), wood, bevel=.02)
    r = random.Random(4); cut = [r.uniform(.0, .12) for _ in range(60)]
    hull(4.1, 1.75, .95, (.95, -.75, .32), wood, gaps=lambda i, j: abs(j - .5) > .47 - .42 * max(0, i - .25) - cut[int(i * 46)], solid=.06)
    for k in range(11):
        x = -.95 + k * .36; w = .86 * (1 if k < 7 else 1 - (k - 6) * .17); top = 1.35 + .05 * max(0, k - 6)
        for t in (-1, 1): tube([(x, -.75, .38), (x, -.75 + t * w * .75, .5), (x, -.75 + t * w * 1.05, .95), (x + .02, -.75 + t * w * .96, top + .25)], .055, M('bone') if k % 3 == 0 else wood, .035)
    tube([(2.6, -.75, .5), (3.0, -.75, 1.1), (2.95, -.75, 1.9)], .1, wood, .06)
    # Gantry over the hull, with a painted plate on the hook.
    for x in (.35, 1.75):
        for y in (-2.05, .55):
            for d in (-.22, .22): tube([(x + d, y, .03), (x + d * .3, y, 1.7), (x, y, 3.2)], .06, iron)
            box((.4, .06, .06), (x, y, 1.2), iron, bevel=.01); box((.62, .3, .14), (x, y, .02), dark, bevel=.03)
        box((.14, 2.9, .16), (x, -.75, 3.15), M('paint', army), bevel=.02); rivets((x - .08, -2.1, 3.24), (x - .08, .6, 3.24), 9, r=.022)
    for y in (-2.05, .55): box((1.75, .09, .1), (1.05, y, 3.05), iron, bevel=.01); box((4.2, .06, .05), (.85, y, .02), brass, bevel=.01)
    box((1.7, .34, .2), (1.05, -1.0, 3.3), dark, bevel=.03); cyl(.17, .17, .4, (1.05, -.8, 3.6), brass, (math.pi / 2, 0, 0), 14); chain((1.05, -1.0, 3.2), (1.05, -1.0, 2.35), 9, dark, 0, .055)
    box((.95, .1, .62), (1.05, -1.0, 1.72), M('paint', army), (0, .12, .35), .03)
    # Clutter: planks, rolled sails, a sail drying.
    for k in range(9): box((1.5, .13, .07), (-2.0 + (k % 3) * .03, -.45 + (k % 3) * .16, .04 + (k // 3) * .075), wood, (0, 0, .04 * (k % 3 - 1)), .01)
    for x in (-2.75, -1.25): cyl(.05, .035, 2.2, (x, -1.75, 0), wood, seg=8)
    box((1.7, .07, .07), (-2.0, -1.75, 2.05), wood, bevel=.01); canvas(1.4, 1.5, (-2.0, -1.78, 2.05), M('cloth', army), 0, .16, .4, 6)
    for k in range(3): cyl(.1, .1, 1.0, (-2.4 + k * .0, -2.25 + k * .17, .1 + .1 * (k == 1)), M('robe'), (0, math.pi / 2, .05 * k), 10)
    crate((-.75, -2.1, .03), .42); crate((-.3, -2.25, .03), .3, .7); barrel((2.65, 1.2, .03)); barrel((2.35, 1.45, .03)); barrel((2.7, 1.62, .03)); ring(.24, .06, (1.6, 1.7, .08), wood); ring(.2, .06, (1.6, 1.7, .17), wood); wheel(.36, .12, (.55, 1.95, .38)); wheel(.36, .12, (.95, 2.05, .38)); lantern((1.0, -2.2, .9), 1.1); cyl(.03, .03, .9, (1.0, -2.2, 0), dark, seg=6)
    return g


def forge(loc, rot=0, army='red'):
    """Bone forge: the furnace is a leviathan's skull that breathes fire."""
    g = group('forge', loc, rot); slab(5, 4, 7); iron, dark, bone, brass = M('iron'), M('dark'), M('bone'), M('brass')
    box((3.7, 1.9, 1.75), (0, .75, .03), M('stone'), taper=.95, bevel=.04); box((3.75, 1.95, .12), (0, .75, 1.76), dark)
    for x in (-1.9, -1.1, 1.1, 1.9): box((.26, .7, 1.75), (x, -.2, .03), M('stone'), taper=.8, taper_y=.35); cyl(.1, 0, .5, (x, -.05, 1.75), dark, seg=6, bevel=0)
    for t in (-1, 1): plate([(-.62, 0), (.62, 0), (.1, .8), (-.1, .8)], 1.9, (t * 1.15, -.2, 1.85), M('slate'), bevel=.02); window(.36, .8, (t * 1.5, -.25, .5))
    # The skull: brow, sockets with embers, cheekbones, teeth round the furnace mouth.
    plate(arch_profile(1.35, 1.35), .1, (0, -.5, .06), M_FIRE()); plate(arch_profile(1.8, 1.75), .3, (0, -.4, .02), dark)
    ball(.98, (0, -.12, 1.95), bone, (1, .78, .62), 4); ball(.6, (0, -.62, 1.72), bone, (.85, .7, .55), 3)
    for k in range(5): x = -.6 + .3 * k; tube([(x, -.72 + .5 * abs(x) ** 2, 2.28), (x * 1.1, -.4, 2.5), (x * 1.0, .1, 2.58)], .03, M('bonedark'), .012)
    for t in (-1, 1):
        ball(.27, (t * .46, -.72, 1.86), dark, (1, .7, .8), 3); ball(.12, (t * .46, -.86, 1.86), M('lamp'), sub=2); ball(.08, (t * .13, -1.02, 1.6), dark, (.7, .7, 1.3), 2)
        tube([(t * .55, -.75, 1.55), (t * .95, -.72, 1.3), (t * 1.0, -.75, .55), (t * .78, -.95, .05)], .17, bone, .1); tube([(t * .7, -.1, 2.3), (t * 1.35, -.15, 2.8), (t * 1.45, -.2, 3.45)], .16, bone, .02)
        for k in range(4): cyl(.075, 0, .42 - .06 * k, (t * (.1 + k * .17), -.86 + .02 * k, 1.42 - .05 * k), bone, (math.pi, 0, 0), 6, 0); cyl(.065, 0, .26, (t * (.12 + k * .18), -.92, .1), bone, (0, 0, 0), 6, 0)
        canvas(.5, 1.25, (t * 2.25, -.62, 1.7), M('cloth', army), 0, .06, .4, 8 + t); cyl(.04, .04, 1.9, (t * 2.25, -.55, 0), dark, seg=6)
    box((1.6, .9, .06), (0, -1.15, .02), dark, bevel=.02); box((.8, .5, .04), (0, -1.05, .07), M_FIRE(), bevel=.01)
    for x, y, h, w in ((-1.6, 1.25, 4.4, .34), (-.75, 1.45, 3.7, .27), (1.5, 1.25, 3.0, .3)):
        cyl(w, w * .72, h, (x, y, .05), M('stone') if w > .3 else iron, seg=12); cyl(w * .6, w * .6, .05, (x, y, h + .05), M('window')); [ring(w * (1.0 - .27 * f), .05, (x, y, h * f), brass if f > .9 else iron) for f in (.55, .75, .97)]
    lathe([(0, .0), (.3, .02), (.36, .5), (.32, .52)], (1.75, -1.3, .35), iron); cyl(.31, .31, .03, (1.75, -1.3, .8), M_FIRE()); [tube([(1.75 + t * .42, -1.3, .03), (1.75 + t * .42, -1.3, 1.5)], .045, dark) for t in (-1, 1)]; box((1.0, .08, .08), (1.75, -1.3, 1.46), dark); chain((1.75, -1.3, 1.45), (1.75, -1.3, 1.0), 5, dark, 0)
    r = random.Random(9)
    for k in range(26): x, y, a = -1.75 + r.gauss(0, .26), -1.3 + r.gauss(0, .2), r.random() * 3.1; L = r.uniform(.15, .35); z = .06 + .32 * max(0, 1 - math.hypot(x + 1.75, y + 1.3) / .5) * r.random(); tube([(x - L * math.cos(a), y - L * math.sin(a), z), (x, y, z + .08), (x + L * math.cos(a), y + L * math.sin(a), z)], .045, bone, .03)
    skull((-1.45, -1.55, .2), .38, -1.2); skull((-2.0, -1.5, .22), .34, -2.0); box((.45, .2, .2), (1.0, -1.65, .25), iron, bevel=.03, taper=1.25); box((.2, .2, .25), (1.0, -1.65, .02), M('timber')); lantern((2.2, -.15, 1.2), 1.2)
    return g


def the_mask(mat, size):
    """The Mask of the title screen (same outline and relief as mask() in src/game/skin.ts): bottom at the origin, facing -Y."""
    cl = lambda v: max(0.0, min(1.0, v)); at = lambda x, y: .5 + .5 * noise.noise(Vector((x * .13, y * .13, 3.7))); E = math.exp
    def eye(x, y): ex = abs(x - 50) - 17; ey = y - 46 - ex * .13; return math.hypot(ex / 11.5, ey / 6.4)
    half = lambda y: 34 * math.sqrt(max(0, 1 - (max(0, 42 - y) / 38) ** 2.2)) if y < 42 else 34 * max(0, 1 - ((y - 42) / 54) ** 2.1) ** .62
    crack = lambda x, y: abs(x - 63 - (at(y * 1.6, 11) - .5) * 30 - 3 * abs((y * .16) % 2 - 1) - (y - 20) * .12)
    def height(x, y, s):
        c = abs(x - 50); z = math.sqrt(max(0, 1 - s * s * .96)) * 20 + 7 * E(-(c / 4.2) ** 2) * cl((y - 36) / 24) * cl((70 - y) / 4) + 1.2 * E(-((y - 37 - c * .1) / 3) ** 2) * cl(1.3 - c / 28); z *= math.sqrt(max(.02, 1 - .97 * ((y - 50) / 46) ** 4))
        return z - 5 * E(-((y - 80) / 2.1) ** 2 - (c / 9) ** 4) - 7 * cl(1.5 - eye(x, y) * 1.1) - (2.6 * cl(1 - crack(x, y) / 1.4) if y < 74 else 0) + (at(x * 5, y * 5) - .5) * 2
    k = size / 92; bm = bmesh.new(); A, B = 64, 92; g = []
    for j in range(B + 1):
        y = 4.2 + 91.6 * j / B; h = max(.6, half(y)); g.append([(lambda x, s: (bm.verts.new(((x - 50) * k, -height(x, y, abs(s)) * k, (96 - y) * k)), x, y))(50 + h * (2 * i / A - 1), 2 * i / A - 1) for i in range(A + 1)])
    for j in range(B):
        for i in range(A):
            f = bm.faces.new((g[j][i][0], g[j][i + 1][0], g[j + 1][i + 1][0], g[j + 1][i][0])); x, y = g[j][i][1] + .4, g[j][i][2] + .5; f.smooth = True
            f.material_index = 1 if eye(x, y) < .95 or y < 74 and crack(x, y) < .95 or abs(y - 80) < 1.1 and abs(x - 50) < 9 else 2 if abs(x - 32 - math.sin(y * .2) * .8) < 1.7 and 51 < y < 84 else 0
    o = finish(bm, mat, solid=.03); o.data.materials.append(worn('void', '#0c070a', 0, .4, None, 0, 0, 0)); o.data.materials.append(worn('blood', '#8a1016', 0, .4, None, 0, 0, 0, None, bump=.2, vary=.3))
    return o


def reliquaire(loc, rot=0, army='red'):
    """The shrine: under a needle spire, the white Mask looks out of its niche."""
    g = group('reliquaire', loc, rot); slab(4, 4, 8); stone, dark, brass = M('stone'), M('dark'), M('brass'); pale = worn('mask', '#d9cfc0', 0, .6, '#f4ece0', .7, 0, 0, None, bump=.7, vary=.6, stain='#7a6a5c')
    cyl(1.85, 1.8, .18, (0, 0, .02), stone, seg=8); cyl(1.6, 1.55, .18, (0, 0, .2), stone, seg=8); cyl(1.0, .96, 2.6, (0, 0, .38), stone, seg=8, bevel=.03)
    for z in (1.05, 2.95): cyl(1.09, 1.09, .1, (0, 0, z), dark, seg=8)
    cyl(1.08, .02, 2.9, (0, 0, 3.05), M('slate'), seg=8, bevel=0); finial((0, 0, 5.75), 1.25)
    for k in range(8):
        a = (k + .5) * math.pi / 4; c, s = math.cos(a), math.sin(a)
        for j in range(1, 7): f = 1 - j / 7; cyl(.05, 0, .2, (1.08 * f * c, 1.08 * f * s, 3.05 + 2.9 * j / 7), M('bone'), (-s * .8, c * .8, 0), 5, 0)
        cyl(.09, .07, .4, (1.02 * c, 1.02 * s, 3.0), stone, seg=6); cyl(.1, 0, .6, (1.02 * c, 1.02 * s, 3.4), M('slate'), seg=6, bevel=0)
        if k in (5, 6): continue
        box((.26, .3, 1.7), (1.62 * c, 1.62 * s, .1), stone, (0, 0, a), taper=.75); cyl(.13, 0, .75, (1.62 * c, 1.62 * s, 1.8), dark, seg=6, bevel=0); tube([(1.6 * c, 1.6 * s, 1.6), (1.4 * c, 1.4 * s, 2.25), (.95 * c, .95 * s, 2.6)], .08, stone, .07)
    for k in (0, 1, 3, 4): a = k * math.pi / 4; window(.36, 1.1, (.95 * math.cos(a), .95 * math.sin(a), 1.35), a + math.pi / 2, M('window'))
    # Niche and Mask, with a brass glory behind it.
    for t in (-1, 1): box((.24, .5, 2.3), (t * .82, -1.0, .38), stone, taper=.85); spire(.24, .75, (t * .82, -1.0, 2.6), top=False)
    plate(arch_profile(1.5, 2.45), .16, (0, -1.08, .4), stone, bevel=.02); plate(arch_profile(1.2, 2.15), .1, (0, -1.16, .45), dark); plate([(-.95, 0), (.95, 0), (0, .95)], .3, (0, -1.15, 2.5), M('slate'), bevel=.02); finial((0, -1.1, 3.3), .7)
    for k in range(16): a = k * math.pi / 8; L = .72 if k % 2 else .56; tube([(.3 * math.cos(a), -1.24, 1.5 + .36 * math.sin(a)), (L * math.cos(a), -1.26, 1.5 + L * 1.1 * math.sin(a))], .035, brass, .008)
    e = inner(1.0, (0, -1.5, .62)); e.rotation_euler.x = -.36; e.scale = (.96, 1, 1.2); the_mask(pale, 1.62)
    crystal = worn('saltpile', '#cdc3b8', 0, .8, None, 0, 0, 0, None, bump=.6, vary=.15); [rock(.09 + .05 * (k % 2), (t * (.2 + .05 * k), -.06, .12 + .1 * k), crystal, k + t * 3, .9) for k in range(3) for t in (-1, 1)]
    kit._parent = g; box((1.3, .55, .42), (0, -1.5, .2), stone, bevel=.03); box((1.1, .06, .34), (0, -1.79, .22), M('cloth', army), bevel=.01)
    r = random.Random(3)
    for k in range(22): t = -1 if k % 2 else 1; x, y = t * r.uniform(.5, 1.45), r.uniform(-1.9, -1.55); h = r.uniform(.08, .3); cyl(.035, .03, h, (x, y, .05), M('bone'), seg=6, bevel=0); ball(.035, (x, y, .09 + h), M('lamp'), (.8, .8, 1.5), 1)
    for t in (-1, 1): cyl(.05, .04, 2.4, (t * 1.72, -1.45, 0), dark, seg=8); box((.6, .05, .05), (t * 1.72, -1.47, 2.3), brass, bevel=0); canvas(.55, 1.5, (t * 1.72, -1.49, 2.3), M('cloth', army), 0, .06, .4, 5 + t); finial((t * 1.72, -1.45, 2.3), .6)
    return g


def dame(loc, rot=0, army='red', step=0.0, widow=False):
    """Fossoyeuse: pale veil, lantern, shovel on the shoulder. Veuve (`widow`): tall, black, a rifle longer than she is."""
    g = group('dame', loc, rot, 1.42 if widow else 1.3); a = step * 2 * math.pi; w = math.sin(a) * .16 if step else .06; cloth, dark, brass, wood = M('cloth', army), M('dark'), M('brass'), M('timber')
    linen = worn('linen', '#d8c8b2', 0, .95, None, 0, 0, 0, None, bump=.6, vary=.35, stain='#8a705c'); crepe = worn('crepe', '#37323f', 0, .62, '#7d7690', .5, 0, .06, None, bump=.7, vary=.4, stain='#14101a'); gown = crepe if widow else M('leather')
    for s in (-1, 1): f = s * w; lift = max(0, s * math.cos(a)) * .07 if step else 0; box((.2, .085, .09), (f + .06, s * .08, lift), dark, bevel=.025)
    k = .82 if widow else 1; coat(.72, .05, .115 * k, .25 * k, gown, .05 + abs(w) * .5, 0, 3); box((.17, .25 * k, .32), (0, 0, .62), gown, taper=1.15, bevel=.05); ring(.12 * k, .03, (0, 0, .66), cloth)
    coat(1.0 if widow else .97, .77, .07, .2, cloth, .03, .6, 5)
    for s in (-1, 1): ball(.07, (0, s * .16, .88), gown, sub=2)
    hz = 1.06; ball(.082, (.05, 0, hz), M('bone'), (.8, .85, 1.25), 2); [ball(.017, (.102, s * .028, hz + .025), dark, sub=1) for s in (-1, 1)]
    if widow:
        cyl(.095, .02, .42, (-.03, 0, hz + .05), crepe, (0, -.28, 0), 12, 0); ring(.092, .017, (-.02, 0, hz + .08), M('bone'), (0, -.28, 0))
        coat(hz + .36, .5, .03, .23, crepe, .18, .75, 8); tube([(-.12, .1, .62), (-.35, .13, .5), (-.62, .1, .55)], .035, cloth, .012)
        limb((0, -.16, .88), (-.02, -.26, .72), (.14, -.12, .84), .042, .032, crepe); limb((0, .16, .88), (.2, .19, .76), (.5, 0, .85), .042, .032, crepe)
        q = (0, math.pi / 2 - .05, .03); box((.1, .04, .42), (-.3, -.08, .83), wood, q, .012, .6); cyl(.026, .02, 1.05, (.1, -.06, .87), M('iron'), q, 8, 0); cyl(.034, .034, .12, (1.1, -.03, .92), brass, q, 8, 0); cyl(.03, .03, .26, (.04, -.065, .94), brass, q, 8, 0); [ring(.028, .009, (x, -.05, .875 + x * .05), brass, (0, math.pi / 2, 0)) for x in (.35, .6, .85)]
    else:
        coat(hz + .12, .2, .055, .25, linen, .2 + abs(w) * .3, 1.0, 8); ball(.094, (-.012, 0, hz + .035), linen, (1.05, 1, .95), 2); ring(.09, .014, (0, 0, hz + .07), cloth, (0, .25, 0)); plate([(-.1, 0), (.1, 0), (.075, .5), (-.075, .5)], .02, (.17, 0, .16), linen, (.18, 0, math.pi / 2))
        limb((0, .16, .88), (.14, .23, .74), (.36, .2, .84), .045, .034, gown); limb((0, -.16, .88), (.04, -.27, .7), (.16, -.2, .8), .045, .034, gown)
        tube([(.32, .2, .8), (.42, .2, .98), (.52, .2, .93)], .015, M('iron')); lantern((.52, .2, .7), 1.05)
        q = (0, -math.pi / 2 + .62, 0); cyl(.022, .022, 1.0, (.24, -.2, .72), wood, q, 7, 0); box((.19, .035, .3), (-.52, -.2, 1.26), M('iron'), q, .02, .75); tube([(-.12, .15, .6), (-.2, .2, .5), (-.2, .2, .4)], .02, wood); ring(.07, .018, (-.17, .16, .55), wood, (1.2, 0, 0))
    return g


def M_FIRE(): return ember('furnace', '#5a0c02', '#f04a04', '#ffc468', 1.35, 3.2)


def rider(loc, army, s=1.0):
    """Hooded driver, seen from the waist up."""
    x, y, z = loc; box((.26 * s, .32 * s, .3 * s), loc, M('robe'), taper=.75, bevel=.05); ball(.12 * s, (x, y, z + .4 * s), M('cloth', army), (1.05, 1, 1.05), 2); ball(.085 * s, (x + .06 * s, y, z + .39 * s), M('bone'), (.8, .85, 1.2), 2)


def brulesel(loc, rot=0, army='red'):
    """Flame buggy: two pressure tanks and a burning brazier for a figurehead."""
    g = group('brulesel', loc, rot); iron, dark, brass, paint = M('iron'), M('dark'), M('brass'), M('paint', army)
    legers.brulesel(g); legers.ground(); legers.rolling(lambda: [wheel(r, .2, (x, y, r)) for x, r in ((-.72, .42), (.72, .36)) for y in (-.66, .66)]); legers.body()
    for x, r in ((-.72, .42), (.72, .36)):
        for y in (-.66, .66): box((r * 1.9, .34, .05), (x, y, 2 * r + .03), paint, bevel=.02)
        tube([(x, -.66, r), (x, .66, r)], .06, dark)
    hull(2.5, .95, .48, (.05, 0, .4), M('timber'), solid=.05, sheer=.5); box((1.7, .7, .06), (-.25, 0, .78), iron); [tube([(x, -.5, .86), (x, -.44, .52), (x, 0, .38), (x, .44, .52), (x, .5, .86)], .035, iron) for x in (-.9, -.3, .3)]
    for y in (-.25, .25):
        cyl(.25, .25, .95, (-1.0, y, 1.1), brass if y > 0 else iron, (0, math.pi / 2, 0), 18, .04); ball(.25, (-1.0, y, 1.1), brass if y > 0 else iron, (.5, 1, 1)); ball(.25, (-.05, y, 1.1), brass if y > 0 else iron, (.5, 1, 1)); [ring(.255, .028, (x, y, 1.1), dark, (0, math.pi / 2, 0)) for x in (-.8, -.5, -.2)]
        tube([(0, y, 1.1), (.3, y * 1.5, 1.15), (.7, y * .8, .95), (1.1, 0, .85)], .05, M('leather')); tube([(-1.1, y, 1.05), (-1.25, y, 1.2), (-1.28, y, 1.55)], .055, dark)
    cyl(.07, .07, .16, (-.5, 0, 1.36), brass); ring(.1, .02, (-.5, 0, 1.52), M('lamp') if False else paint); legers.brulesel_crew() if legers.live() else rider((.2, 0, .82), army, .95); box((.05, .75, .42), (.48, 0, .82), paint, (0, -.35, 0), .02)
    kit._parent = legers.brulesel_lance(); cyl(.085, .07, .6, (1.0, 0, .74), iron, (0, math.pi / 2, 0), 12); lathe([(.07, 0), (.1, .1), (.15, .2)], (1.55, 0, .74), brass, (0, math.pi / 2, 0)); ball(.055, (1.76, 0, .74), glow('flamehot', '#ffa030', 3.2), sub=1)
    kit._parent, size, seed = legers.brulesel_fire(); tube([(1.05, 0, .85), (1.4, 0, 1.0), (1.42, 0, 1.25)], .08, M('bone'), .06); lathe([(.06, 0), (.2, .1), (.25, .3)], (1.42, 0, 1.22), iron); [tube([(1.42 + .24 * math.cos(k * 1.05), .24 * math.sin(k * 1.05), 1.5), (1.42 + .2 * math.cos(k * 1.05), .2 * math.sin(k * 1.05), 1.78)], .02, dark) for k in range(6)]; ring(.2, .022, (1.42, 0, 1.78), dark); flame((1.42, 0, 1.36), size, seed); legers.body()
    cyl(.018, .014, .9, (-1.1, .0, 1.3), dark, seg=6, bevel=0); pennant(.6, .32, (-1.1, 0, 2.05), M('cloth', army)); crate((-1.05, 0, .82), .28)
    return g


def corne(loc, rot=0, army='red'):
    """A fog horn the size of a boat, on wheels, with its bellows."""
    g = group('corne', loc, rot); iron, dark, brass, paint = M('iron'), M('dark'), M('brass'), M('paint', army)
    legers.corne(g); legers.ground(); legers.rolling(lambda: [wheel(.36, .2, (x, y, .36)) for x in (-.95, -.1, .8) for y in (-.72, .72)]); [tube([(x, -.7, .36), (x, .7, .36)], .06, dark) for x in (-.95, -.1, .8)]; legers.body()
    hull(2.9, 1.2, .55, (0, 0, .42), M('timber'), solid=.05, sheer=.45); box((2.2, .95, .07), (-.25, 0, .88), iron); [box((2.5, .3, .05), (-.05, y, .78), paint, bevel=.02) for y in (-.72, .72)]; rivets((-1.2, -.84, .84), (1.1, -.84, .84), 9, r=.024); rivets((-1.2, .84, .84), (1.1, .84, .84), 9, r=.024)
    q = (0, math.pi / 2 - .5, 0); p = (-.55, 0, 1.12); prof = [(.13, 0), (.14, .5), (.18, .9), (.26, 1.25), (.4, 1.55), (.62, 1.78), (.86, 1.9)]
    kit._parent = legers.corne_horn(p); lathe(prof, p, brass, q, 32, .04); dx, dz = math.cos(.5), math.sin(.5); ring(.86, .045, (p[0] + 1.9 * dx, 0, p[2] + 1.9 * dz), iron, q)
    for r, h in ((.165, .5), (.2, .9), (.29, 1.25), (.44, 1.55)): ring(r, .03, (p[0] + h * dx, 0, p[2] + h * dz), M('bone'), q)
    ball(.17, (p[0] + 1.45 * dx, 0, p[2] + 1.45 * dz), dark, sub=2); [tube([(p[0] + 1.75 * dx, 0, p[2] + 1.75 * dz), (p[0] + 1.75 * dx - dz * .6 * math.cos(a), .6 * math.sin(a), p[2] + 1.75 * dz + dx * .6 * math.cos(a))], .03, dark) for a in (0, 1.57, 3.14, 4.71)]
    legers.body(); squeeze = legers.corne_bellows(); fold = lambda x: -.67 + (x + .67) * squeeze
    for y in (-.32, .32): tube([(.0, y, .9), (.15, y * .7, 1.3), (.25, y * .4, 1.52)], .07, iron); tube([(.65, y, .9), (.6, y * .9, 1.4), (.62, y * .8, 1.6)], .06, iron)
    for k in range(7): box((.075, .68 - .06 * (k % 2), .6 - .06 * (k % 2)), (fold(-1.18 + k * .085), 0, .95), M('cloth', army) if k % 2 == 0 else M('leather'), bevel=.02)
    box((.06, .8, .72), (fold(-1.26), 0, .92), M('timber')); legers.corne_crew() if legers.live() else (tube([(-1.26, 0, 1.6), (-1.45, 0, 1.75), (-1.5, .3, 1.75)], .03, brass), rider((-.75, -.42, .9), army, .85)); lantern((1.15, 0, .95), 1.0); crate((-.3, .3, .92), .25)
    skull((1.42, 0, .78), .42); cyl(.018, .014, .9, (-1.2, .35, 1.4), dark, seg=6, bevel=0); pennant(.6, .3, (-1.2, .35, 2.15), M('cloth', army))
    return g


def bombarde(loc, rot=0, army='red', deployed=False):
    """Siege mortar on a hull carriage. Deployed, it stands on anchored legs with its mouth to the sky."""
    g = group('bombarde', loc, rot); iron, dark, brass, paint = M('iron'), M('dark'), M('brass'), M('paint', army); from forms import flag; import pose_lourds as LD; LD.start('bombarde-ancre' if deployed else 'bombarde', army, True)
    for y in (-.8, .8): track(2.8, y)
    LD.at('hull', (-.1, 0, .5))
    for y in (-.8, .8): box((2.9, .52, .06), (0, y, .62), paint, bevel=.02); rivets((-1.3, y * 1.24, .69), (1.3, y * 1.24, .69), 10, r=.026)
    hull(3.3, 1.35, .62, (.05, 0, .36), M('timber'), solid=.06, sheer=.35); box((2.5, 1.05, .08), (-.2, 0, .9), iron); [tube([(x, -.72, .95), (x, -.6, .55), (x, -.3, .36)], .05, iron) or tube([(x, .72, .95), (x, .6, .55), (x, .3, .36)], .05, iron) for x in (-1.1, -.4, .3, 1.0)]
    t = 1.15 if deployed else .5; bx, bz = (-.35, 1.25) if deployed else (-.45, 1.25); q = (0, math.pi / 2 - t, 0); at = lambda h: (bx + h * math.cos(t), 0, bz + h * math.sin(t))
    LD.at('gun', (bx, 0, bz), (-math.cos(t), 0, -math.sin(t)))
    lathe([(0, -.3), (.3, -.22), (.4, 0), (.4, .45), (.36, .8), (.37, 1.15), (.47, 1.38), (.46, 1.46), (.33, 1.44), (.31, .9)], (bx, 0, bz), iron, q, 28, .03); cyl(.3, .3, .02, at(.95), M('dark'), q)
    for h, r in ((.02, .42), (.42, .42), (.8, .385), (1.36, .48)): ring(r, .045, at(h), brass, q)
    for k in range(8): a = k * .785; r = .43; cyl(.07, 0, .26, (at(1.45)[0] - math.sin(t) * r * math.cos(a), r * math.sin(a), at(1.45)[2] + math.cos(t) * r * math.cos(a)), M('bone'), q, 6, 0)
    LD.at('hull')
    for y in (-.5, .5): plate([(-.55, 0), (.5, 0), (.2, .62), (-.15, .62)], .1, (-.3, y - .05, .95), paint, bevel=.02); cyl(.13, .13, .12, (-.3, y + (.1 if y > 0 else .02), 1.35), brass, (math.pi / 2, 0, 0), 14)
    for sx in (-1, 1):
        for y in (-1, 1):  # anchored legs
            LD.at('ground' if deployed else 'hull')
            if deployed: tube([(sx * 1.05, y * .7, .85), (sx * 1.45, y * 1.25, .8), (sx * 1.6, y * 1.5, .05)], .075, iron); tube([(sx * 1.6 - .18, y * 1.5 - .18 * y, .15), (sx * 1.62, y * 1.52, .0), (sx * 1.6 + .18, y * 1.5 + .18 * y, .15)], .06, dark); chain((sx * 1.0, y * .8, .75), (sx * 1.6, y * 1.5, .3), 7, dark, .1)
            else: tube([(sx * 1.05, y * .7, .85), (sx * 1.35, y * .86, 1.25), (sx * .95, y * .9, 1.1)], .07, iron)
    LD.at('load', (-1.35, 0, 1.0))
    for k in range(3): ball(.17, (-1.35, -.3 + k * .3, 1.1), dark, sub=3)
    LD.at('hull'); box((.4, 1.05, .16), (-1.35, 0, .94), M('timber'))
    if LD.on(): LD.crew((-1.02, -.45, 1.2), 0); LD.crew((-1.02, .46, 1.14), 1)
    else: rider((-.95, -.35, .95), army, .85); barrel((-.95, .4, .95), .14, .34)
    lantern((1.35, 0, 1.0), 1.0); LD.at('mast', (-1.45, .4, 1.0)); cyl(.018, .014, 1.0, (-1.45, .4, 1.0), dark, seg=6, bevel=0); flag(.75, .41, (-1.45, .4, 1.9), M('cloth', army), 2, ang=LD.whip()) if LD.on() else pennant(.65, .34, (-1.45, .4, 1.9), M('cloth', army)); LD.at('hull'); tube([(1.3, .3, .8), (1.8, .2, .8), (2.0, 0, 1.15)], .08, M('bone'), .02); tube([(1.3, -.3, .8), (1.8, -.2, .8), (2.0, 0, 1.15)], .08, M('bone'), .02)
    return g


def penitent(loc, rot=0, army='red', step=None):
    """Tall walker in a monk's cowl, chained to its own ballast, two blades for arms, the right one a great sabre. Poses and joints: pose_penitent.py."""
    import pose_penitent as Q
    g = group('penitent', loc, rot, 1.05); iron, dark, brass, cloth, bone = M('iron'), M('dark'), M('brass'), M('cloth', army), M('bone'); s_ = Q.rig(); mid = lambda p, q, d=0: tuple((p + q) / 2 + Vector((0, 0, d))); eye = dark if s_.get('dim') else M('lamp'); cx, cy, cz = s_['cloth']
    for s in (-1, 1):
        hip, knee, hock, ank, R = s_['legs'][s]; at = lambda *v: tuple(ank + R @ Vector(v))
        tube([tuple(hip), mid(hip, knee), tuple(knee)], .17, dark, .13); tube([tuple(knee), mid(knee, hock), tuple(hock)], .13, bone, .09); tube([tuple(hock), mid(hock, ank), tuple(ank)], .09, dark, .1); ball(.16, tuple(knee), brass, sub=2); ball(.11, tuple(hock), iron, sub=2)
        for d in (-.12, .0, .12): tube([at(-.02, d * .4, -.03), at(.2, d, .01), at(.42, d * 1.6, -.12)], .06, iron, .015)
        Q.frame(Matrix.Translation(ank) @ R.to_4x4(), g); box((.32, .22, .09), (-.04, 0, -.12), dark, bevel=.03); kit._parent = g; tube([tuple(hip + Vector((-.12, s * .06, 0))), mid(hip, hock), tuple(hock + Vector((.0, s * .06, .05)))], .03, brass)
    Q.frame(s_['H'], g); box((.5, .62, .3), (-.05, 0, 1.1), dark, bevel=.07); back = s_['H'].to_3x3().inverted(); by = back @ Vector((cx, cy, cz)); down = back @ Vector((0, 0, -1)) + Vector((0, 0, 1))
    for k, (x, y, w, L) in enumerate(((.24, .0, .34, .8), (-.3, -.17, .3, .95), (-.32, .16, .32, .85), (-.05, -.36, .24, .6), (-.05, .36, .24, .65))): Q.rag((x, y, 1.2), w, L, by * 1.5 + down * L * .9, cloth, k)
    c = Q.frame(s_['C'], g); ball(.46, (.02, 0, 1.75), iron, (.92, 1.12, .95), 3); tube([(-.04, 0, 1.15), (-.06, 0, 1.4), (0, 0, 1.6)], .24, dark, .3)
    for k in range(4): [tube([(-.2, s * .5, 1.55 + k * .14), (.25, s * .46, 1.5 + k * .14), (.47, s * .06, 1.42 + k * .14)], .04, bone, .025) for s in (-1, 1)]
    cyl(.16, .16, .05, (.4, 0, 1.45), eye, (0, math.pi / 2, 0), 12); back = s_['C'].to_3x3().inverted(); by = back @ Vector((cx, cy, cz)); Q.flow(coat(2.3, 1.24, .2, .74, cloth, .16, .78, 3), 2.0, .85, by * 1.3)
    ring(.42, .05, (0, 0, 1.98), dark, (0, .15, 0)); chain((-.35, -.45, 1.9), (.42, .2, 1.45), 9, iron, .02, .06); chain((-.35, .45, 1.9), (.42, -.2, 1.45), 9, iron, .02, .06)
    for k in range(4): x, y = -.42 - .06 * (k % 2), -.24 + k * .16; cyl(.035, .03, .2 + .06 * (k % 2), (x, y, 1.98), bone, seg=6, bevel=0); ball(.035, (x, y, 2.25 + .06 * (k % 2)), eye, (.8, .8, 1.5), 1)
    # Cowl over a caged skull.
    Q.frame(s_['N'], g); ball(.27, (.1, 0, 2.28), cloth, (1.15, .95, 1.05), 3); ball(.2, (.24, 0, 2.22), dark, (.9, .85, 1.0), 2); ball(.15, (.32, 0, 2.18), bone, (.75, .85, 1.2), 2); [ball(.035, (.43, s * .055, 2.23), eye, sub=1) for s in (-1, 1)]; cyl(.27, .015, .62, (.06, 0, 2.3), cloth, (0, -.75, 0), 14, .02)
    for z in (2.08, 2.18): ring(.21, .018, (.24, 0, z), dark)
    kit._parent = g
    for s in (-1, 1):  # arms, long curved blades, loose chains at the elbows
        sh, el, ha, B = s_['hold'][s]; ball(.23, tuple(sh), M('paint', army), (1.1, 1, .85), 3); tube([tuple(sh), mid(sh, el), tuple(el)], .125, dark, .1); tube([tuple(el), mid(el, ha), tuple(ha)], .1, iron, .11); ball(.13, tuple(el), brass, sub=2); q, w = (1.55, 1.45) if s < 0 else (1.0, 1.0)
        Q.frame(B, g); plate([(x * q, z * w) for x, z in ((-.2, -.08), (.35, -.12), (.95, .0), (1.3, .26), (.8, .15), (.3, .12), (-.2, .08))], .05, (0, -.025, 0), worn('blade', '#b9b4b8', .85, .28, '#ffffff', .9, .15, .05), bevel=.008); box((.16, .16, .3 * w), (-.05, 0, -.1), brass, bevel=.03); kit._parent = g
        if not s_.get('dim'): Q.dangle(el, .75, s_['swing'], iron)
    x, y = s_['ball']; ball(.24, (x, y, .22), dark, sub=3); p = s_['H'] @ Vector((-.3, 0, 1.05)); chain(tuple(p), (x + .1, y, .42), 11, iron, .14, .06)
    if s_.get('smear'): Q.smear(s_, s_['smear'])
    if s_.get('oil'): r = s_['oil']; o = ball(1, (.55, .05, .01), worn('oil', '#2a0608', 0, .5, None, 0, 0, 0), (1.45 * r, 1.05 * r, .02), 3); o.name = 'oil'
    return g


def goeland(loc, rot=0, army='red', z=4.0):
    """Hunting glider: finger bones, sailcloth, a gull's skull. The model floats at `z`, its shadow lies on the ground."""
    g = group('goeland', loc, rot); h = inner(1, (0, 0, z)); bone, dark, cloth, linen = M('bone'), M('dark'), M('cloth', army), worn('linen', '#d8c8b2', 0, .95, None, 0, 0, 0, None, bump=.6, vary=.35, stain='#8a705c')
    jump = legers.gull(h); tube([(.95, 0, .05), (.2, 0, .12), (-.7, 0, .05), (-1.25, 0, .12)], .1, bone, .035); [tube([(x, -.17, -.02), (x, 0, -.2), (x, .17, -.02)], .028, bone) for x in (.5, .3, .1, -.1, -.3)]
    for s in (-1, 1):
        root = Vector((.45, s * .1, .1)); elbow, tip, ends = legers.wing(s, root); tube([tuple(root), tuple((root + elbow) / 2 + Vector((.08, 0, .06))), tuple(elbow)], .06, bone, .05); tube([tuple(elbow), tuple((elbow + tip) / 2 + Vector((.12, 0, .06))), tuple(tip)], .05, bone, .015)
        starts = [root, root.lerp(elbow, .6), elbow, elbow.lerp(tip, .25), tip]
        for p, q in zip(starts[1:4], ends[1:4]): tube([tuple(p), tuple((p + q) / 2 + Vector((0, 0, .08))), tuple(q)], .03, bone, .012)
        for k in range(4):  # membranes sag between the fingers, trailing edge scalloped
            bm = bmesh.new(); G = []
            for i in range(7):
                u = i / 6; p, q = starts[k].lerp(starts[k + 1], u), ends[k].lerp(ends[k + 1], u); q = q.lerp(p, .2 * math.sin(math.pi * u)); G.append([bm.verts.new(p.lerp(q, j / 6) + Vector((0, 0, .08 * math.sin(math.pi * j / 6) - .07 * math.sin(math.pi * u)))) for j in range(7)])
            for i in range(6):
                for j in range(6): bm.faces.new((G[i][j], G[i + 1][j], G[i + 1][j + 1], G[i][j + 1]))
            finish(bm, cloth if k in (1, 3) else linen, smooth=True, solid=.015)
        tube([(-1.0, 0, .1), (-1.35, s * .22, .14), (-1.6, s * .38, .16)], .025, bone, .01); plate([(0, 0), (.62, .0), (.5, .3)], .015, (-1.0, 0, .12), cloth, (math.pi / 2, 0, math.pi - s * .1 if s > 0 else math.pi + .5), 0)
        back = jump[s > 0]; cyl(.04, .035, .6, (.35 - back, s * .24, -.1), M('iron'), (0, math.pi / 2, 0), 8, 0); cyl(.05, .05, .1, (.9 - back, s * .24, -.1), M('brass'), (0, math.pi / 2, 0), 8, 0)
    ball(.17, (1.0, 0, .12), bone, (1.25, .85, .9), 3); tube([(1.1, 0, .12), (1.38, 0, .1), (1.52, 0, -.02)], .085, bone, .012); [ball(.05, (1.08, s * .12, .16), dark, sub=1) for s in (-1, 1)]
    legers.gull_pilot() if legers.live() else (box((.55, .2, .14), (-.15, 0, .18), M('leather'), bevel=.05), ball(.095, (.22, 0, .3), cloth, sub=2)); kit._parent = legers.gull_lamp(); lantern((-.55, 0, -.2), .8)
    return g


def char(g, seed=1, drop=0.2, burn=1.0):
    """Turns a finished model into its burnt wreck: missing and sagging parts, soot, ash and a few embers."""
    r = random.Random(seed)
    for o in [o for o in bpy.data.objects if o.type in ('MESH', 'CURVE') and o.parent]:
        big = max(o.dimensions) > 1.3
        if not big and r.random() < drop: bpy.data.objects.remove(o); continue
        if r.random() < (.12 if big else .4): o.location.z -= r.uniform(0, .18); o.rotation_euler.x += r.uniform(-.3, .3); o.rotation_euler.y += r.uniform(-.3, .3); o.location.x += r.uniform(-.15, .15); o.location.y += r.uniform(-.15, .15)
    for m in list(bpy.data.materials):
        if not m.use_nodes or m.name.startswith('slab') or m.name == 'drift': continue
        n = N(m); b = next((x for x in m.node_tree.nodes if x.type == 'BSDF_PRINCIPLED'), None)
        if not b: continue
        s = b.inputs['Base Color']; src = s.links[0].from_socket if s.links else None; geo = n.new('ShaderNodeNewGeometry'); co = geo.outputs['Position']; a, f = n.noise(co, 1.7, 7, .65), n.noise(co, 7, 7, .7)
        soot = n.mix(f, c4('#0c0809'), c4('#352a28')); col = n.mix(n.math('SUBTRACT', 1.0, n.math('MULTIPLY', n.ramp(a, .52 - .25 * (1 - burn), .72 - .2 * (1 - burn)), .55 + .4 * (1 - burn))), src if src else s.default_value[:], soot); up = n.new('ShaderNodeSeparateXYZ'); n.link(geo.outputs['Normal'], up.inputs[0]); col = n.mix(n.math('MULTIPLY', n.math('MULTIPLY', n.ramp(up.outputs[2], .5, .95), n.ramp(f, .5, .68)), .7), col, c4('#9a8f88')); n.put(s, col)
        n.put(b.inputs['Roughness'], .92); [n.t.links.remove(l) for l in list(b.inputs['Metallic'].links)]; b.inputs['Metallic'].default_value = .1; b.inputs['Emission Color'].default_value = c4('#ff4a0c'); n.put(b.inputs['Emission Strength'], n.math('MULTIPLY', n.math('MULTIPLY', n.ramp(f, .6, .7), n.ramp(a, .45, .58)), 3.0))
    return g


def ruine(loc, rot=0, army='red', nx=6, ny=4, seed=3):
    """What is left of a building: wall stumps, ribs, a fallen roof, rubble."""
    g = group('ruine', loc, rot); r = random.Random(seed); X, Y = nx / 2 - .5, ny / 2 - .5
    for k in range(int(2.6 * (nx + ny))):
        t = r.random(); sd = r.choice((-1, 1)); x, y = (r.uniform(-X, X), sd * Y) if t < nx / (nx + ny) else (sd * X, r.uniform(-Y, Y)); box((r.uniform(.35, .7), r.uniform(.3, .45), r.uniform(.15, 1.1) * r.random() + .12), (x, y, 0), M('stone'), (r.uniform(-.12, .12), r.uniform(-.12, .12), 0 if t < nx / (nx + ny) else 1.57), .03, r.uniform(.6, .95))
    for k in range(14 * nx): q = r.uniform(.07, .28); box((q, q * r.uniform(.6, 1), q * .8), (r.gauss(0, X * .55), r.gauss(0, Y * .55), r.uniform(0, .15)), M(r.choice(('stone', 'stone', 'slate', 'dark'))), (r.random(), r.random(), r.random() * 3), .015)
    for k in range(3 * nx): a = r.random() * 3.1; L = r.uniform(.5, 1.5); x, y = r.uniform(-X, X) * .8, r.uniform(-Y, Y) * .8; c, s = L * math.cos(a) / 2, L * math.sin(a) / 2; tube([(x - c, y - s, .06), (x, y, .2), (x + c, y + s, r.uniform(.05, .95))], r.uniform(.04, .08), M(r.choice(('timber', 'timber', 'iron', 'bone'))))
    for k in range(nx): tube([(-X + 2 * X * k / max(1, nx - 1), Y * .5, .1), (-X + 2 * X * k / max(1, nx - 1), Y * .7, 1.0), (-X + 2 * X * k / max(1, nx - 1) + .1, Y * .25, r.uniform(1.2, 1.9))], .08, M('bone') if k % 2 else M('iron'), .03)
    box((nx * .42, ny * .34, .1), (.2, -.2, .3), M('slate'), (.28, -.16, .3), .02); sail(1.2, 1.0, (-X * .5, -Y * .3, 1.0), M('robe'), .4, .3, .8, seed)
    return g
