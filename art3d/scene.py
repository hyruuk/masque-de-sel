"""Target frame: one corner of a battle, seen as in the game.
Usage: blender -b --factory-startup -P scene.py -- OUT.png WIDTH SAMPLES"""
import sys, os, math, random
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy, bmesh
from mathutils import Vector, noise
from kit import *
import kit, assets as A

out, width, samples = (sys.argv[sys.argv.index('--') + 1:] + [None] * 3)[:3]
width, samples = int(width or 1200), int(samples or 32)
PLATE = os.environ.get('PLATE')  # terrain only, for the game map: actors and effects are sprites there
if PLATE:
    def none(*a, **k):
        o = bpy.data.objects.new('none', None); return o
    for f in ('nef', 'condenseur', 'saline', 'dortoir', 'phare', 'carene', 'skiff', 'racleuse', 'pelerin', 'ossuaire'): setattr(A, f, none)
reset(); sc = bpy.context.scene

BASE = Vector((-6.5, 0.5))
def ground_h(x, y):
    p = Vector((x, y, 0)); d = (Vector((x, y)) - BASE).length
    flat = min(1, max(0, (d - 9) / 5))
    h = 0.16 * noise.noise(p * 0.25) + flat * 0.22 * noise.noise(p * 0.6)
    e = (y - 0.35 * x - 13.2 + 2.2 * noise.noise(p * 0.22) + 0.8 * noise.noise(p * 0.8))
    e += .7 * abs(noise.noise(p * 1.4)) + .3 * noise.noise(p * 3.2); cliff = min(1, max(0, e / 1.5)); cliff = .5 * cliff + .5 * (math.floor(cliff * 4) / 4 + min(1, (cliff * 4 % 1) * 2.4) / 4); h += cliff * (2.9 + 0.6 * noise.noise(p * 0.5)) + (cliff * (1 - cliff)) * 1.6 * noise.noise(p * 2.1)
    pool = ((x - 10.5) / 5.0) ** 2 + ((y + 8.6) / 2.6) ** 2 + 0.5 * noise.noise(p * 0.5)
    return h - 0.55 * max(0, 1 - pool) ** 0.6

def terrain():
    kit._parent = None
    bm = bmesh.new(); nx, ny = 620, 500; X, Y = 62, 50
    g = [[bm.verts.new((x, y, ground_h(x, y))) for y in (Y * (j / ny - 0.5) for j in range(ny + 1))] for x in (X * (i / nx - 0.5) for i in range(nx + 1))]
    for i in range(nx):
        for j in range(ny):
            bm.faces.new((g[i][j], g[i + 1][j], g[i + 1][j + 1], g[i][j + 1]))
    m = bpy.data.materials.new('ground'); m.use_nodes = True; n = N(m)
    b = next(x for x in m.node_tree.nodes if x.type == 'BSDF_PRINCIPLED'); geo = n.new('ShaderNodeNewGeometry'); co = geo.outputs['Position']
    sep, nor = n.new('ShaderNodeSeparateXYZ'), n.new('ShaderNodeSeparateXYZ'); n.link(co, sep.inputs[0]); n.link(geo.outputs['Normal'], nor.inputs[0])
    warp = n.new('ShaderNodeTexNoise'); n.link(co, warp.inputs['Vector']); warp.inputs['Scale'].default_value = 1.2
    wv = n.new('ShaderNodeVectorMath', operation='MULTIPLY_ADD'); n.link(warp.outputs[1], wv.inputs[0]); wv.inputs[1].default_value = (0.5, 0.5, 0); n.link(co, wv.inputs[2])
    def crack(scale, w):
        v = n.new('ShaderNodeTexVoronoi', feature='DISTANCE_TO_EDGE', voronoi_dimensions='2D'); n.link(wv.outputs[0], v.inputs['Vector']); v.inputs['Scale'].default_value = scale
        return n.math('SUBTRACT', 1.0, n.ramp(v.outputs[0], 0.0, w))
    big = n.noise(co, 0.16, 5); zone = n.ramp(n.noise(co, 0.23, 4), .47, .53)
    ridge0, small0 = crack(0.5, 0.05), n.mix(zone, crack(1.25, 0.035), crack(3.1, 0.06))  # wide plates here, fine crazing there
    _, mid, fine = n.noise(co, 0.16, 5), n.noise(co, 1.1, 9, 0.65), n.noise(co, 9, 9, 0.75)
    st = n.new('ShaderNodeVectorMath', operation='MULTIPLY'); n.link(co, st.inputs[0]); st.inputs[1].default_value = (0.35, 1.1, 1)
    drift = n.ramp(n.math('ADD', n.noise(st.outputs[0], 0.42, 8, 0.6), n.math('MULTIPLY', fine, 0.12)), 0.5, 0.64); bare = n.math('SUBTRACT', 1.0, drift)
    ridge, small = n.math('MULTIPLY', ridge0, bare), n.math('MULTIPLY', small0, bare)
    salt = n.mix(mid, c4('#6f5a4e'), c4('#ad957f')); salt = n.mix(n.math('MULTIPLY', n.ramp(big, 0.42, 0.62), 0.55), salt, c4('#7d5747')); salt = n.mix(n.math('MULTIPLY', drift, n.math('ADD', 0.35, n.math('MULTIPLY', fine, 0.6))), salt, c4('#cbb8a4')); salt = n.mix(n.math('MULTIPLY', n.math('MULTIPLY', ridge, .4), n.ramp(big, .46, .6)), salt, c4('#c4b09b')); salt = n.mix(n.math('MULTIPLY', small, 0.35), salt, c4('#7c645a'))
    soil = n.mix(fine, c4('#32241f'), c4('#70533f')); soil = n.mix(n.math('MULTIPLY', small, 0.6), soil, c4('#1a0f12'))
    # Bare earth around the base with a ragged edge, as on the old maps.
    off = n.new('ShaderNodeVectorMath', operation='SUBTRACT'); n.link(co, off.inputs[0]); off.inputs[1].default_value = (BASE.x, BASE.y, 0)
    ln = n.new('ShaderNodeVectorMath', operation='LENGTH'); n.link(off.outputs[0], ln.inputs[0])
    f = n.math('ADD', n.math('MULTIPLY', ln.outputs['Value'], -0.1), n.math('ADD', n.math('MULTIPLY', big, 1.1), n.math('MULTIPLY', mid, 1.5)))
    earth = n.math('MULTIPLY', n.ramp(f, 0.2, 0.62), n.math('SUBTRACT', 1.0, n.math('MULTIPLY', drift, 0.55))); col = n.mix(earth, salt, soil)
    steep = n.math('SUBTRACT', 1.0, n.ramp(nor.outputs[2], 0.55, 0.9)); rockc = n.mix(mid, c4('#2e2026'), c4('#8a5f50')); col = n.mix(steep, col, rockc)
    wet = n.math('SUBTRACT', 1.0, n.ramp(sep.outputs[2], -0.42, -0.12)); col = n.mix(wet, col, c4('#4a0d14'))
    shore = n.math('MULTIPLY', n.ramp(sep.outputs[2], -0.32, -0.22), n.math('SUBTRACT', 1.0, n.ramp(sep.outputs[2], -0.2, -0.1))); po = n.new('ShaderNodeVectorMath', operation='SUBTRACT'); n.link(co, po.inputs[0]); po.inputs[1].default_value = (10.5, -8.6, 0); pl = n.new('ShaderNodeVectorMath', operation='LENGTH'); n.link(po.outputs[0], pl.inputs[0]); near = n.math('SUBTRACT', 1.0, n.ramp(pl.outputs['Value'], 6.0, 7.6))
    damp = n.math('MULTIPLY', near, n.math('SUBTRACT', 1.0, n.ramp(sep.outputs[2], -0.12, 0.1))); col = n.mix(n.math('MULTIPLY', damp, 0.6), col, c4('#4a2a24'))
    col = n.mix(n.math('MULTIPLY', n.math('MULTIPLY', shore, near), n.math('MULTIPLY', n.ramp(mid, .38, .6), 0.8)), col, c4('#e8d8c8'))
    n.put(b.inputs['Base Color'], col); n.put(b.inputs['Roughness'], n.math('SUBTRACT', 0.9, n.math('MULTIPLY', wet, 0.5)))
    h = n.math('ADD', n.math('ADD', n.math('MULTIPLY', ridge, n.math('MULTIPLY', n.ramp(big, .44, .6), 0.45)), n.math('MULTIPLY', small, -0.35)), n.math('ADD', n.math('ADD', n.math('MULTIPLY', drift, 0.8), n.math('MULTIPLY', fine, 0.6)), n.math('MULTIPLY', mid, 0.9)))
    bp = n.new('ShaderNodeBump'); bp.inputs['Strength'].default_value = 0.85; bp.inputs['Distance'].default_value = 0.13; n.link(h, bp.inputs['Height']); n.link(bp.outputs[0], b.inputs['Normal'])
    finish(bm, m, smooth=True)
    w = bpy.data.materials.new('brine'); w.use_nodes = True; wb = next(x for x in w.node_tree.nodes if x.type == 'BSDF_PRINCIPLED')
    wb.inputs['Base Color'].default_value = c4('#6d0f1a'); wb.inputs['Roughness'].default_value = 0.06; nn = N(w); g2 = nn.new('ShaderNodeNewGeometry'); bb = nn.new('ShaderNodeBump'); bb.inputs['Strength'].default_value = 0.7; bb.inputs['Distance'].default_value = 0.12; nn.put(wb.inputs['Base Color'], nn.mix(nn.ramp(nn.noise(g2.outputs['Position'], 0.7, 7), 0.35, 0.68), c4('#1a0408'), c4('#4c0e16'))); nn.link(nn.math('ADD', nn.noise(g2.outputs['Position'], 2.2, 5), nn.math('MULTIPLY', nn.noise(g2.outputs['Position'], 9, 3), 0.35)), bb.inputs['Height']); nn.link(bb.outputs[0], wb.inputs['Normal'])
    box((13, 8, 0.01), (10.5, -8.6, -0.27), w, bevel=0)
    rr = random.Random(8); cs = worn('crust', '#d9c8b6', 0, .8, '#fff6ea', .5, 0, 0, None, bump=.9, vary=.5)
    for k in range(520):  # salt crust frozen along the shore
        x, y = rr.uniform(4, 17), rr.uniform(-12.5, -5)
        if -.3 < ground_h(x, y) < -.12: rock(rr.uniform(.05, .17), (x, y, ground_h(x, y)), cs, k, .5)

terrain()
at = lambda x, y, dz=0.0: (x, y, ground_h(x, y) + dz)
A.nef(at(-9.0, 4.2, 0.08), -0.32); A.condenseur(at(-14.2, -3.4, 0.08), 0.2); A.saline(at(-7.0, -5.2, 0.08), -0.05)
A.dortoir(at(0.4, 3.6, 0.08), -0.32); A.phare(at(1.6, -3.0, 0.08)); A.phare(at(5.4, 6.3, 0.08))
r = random.Random(3)
for i, (x, y, a) in enumerate([(5.2, 1.6, .05), (6.6, -.9, .2), (3.9, -5.0, .1)]):
    A.carene(at(x, y), a)
A.ossuaire(at(8.3, 3.9), -0.75); A.racleuse(at(-1.6, -9.0), 2.7); A.racleuse(at(3.6, -9.3), -0.3)
for x, y, a in ((9.4, -3.2, .25), (10.9, -1.6, .2)):
    A.skiff(at(x, y), a)
def squad(cx, cy, n, face, army='red', spread=1.5):
    done = []
    while len(done) < n:
        x, y = cx + r.gauss(0, spread), cy + r.gauss(0, spread * .7)
        if all((x - a) ** 2 + (y - b) ** 2 > .42 for a, b in done):
            done.append((x, y)); A.pelerin(at(x, y), face + r.uniform(-.45, .45), army, r.random() < .38, r.random())
squad(3.6, -1.2, 16, .1); squad(9.6, 1.0, 13, .15, spread=1.3); squad(8.0, -4.8, 8, .1, spread=1.0); squad(-3.3, -1.4, 5, -1.2, spread=.8); squad(12.2, 5.2, 7, -.2, spread=.9)
for x, y, a in ((17.2, 4.6, 3.3), (18.6, .6, 3.0), (16.4, -4.0, 2.75), (20.2, -2.4, 3.1)):
    A.carene(at(x, y), a, 'teal')
squad(15.4, 1.9, 13, 3.1, 'teal', 1.2); squad(15.0, -1.6, 9, 3.0, 'teal', 1.0)

# What a battlefield keeps: tracks, scorch marks, wreckage.
def decal(name, build):
    m = bpy.data.materials.new(name); m.use_nodes = True; n = N(m); b = next(x for x in m.node_tree.nodes if x.type == 'BSDF_PRINCIPLED'); b.inputs['Roughness'].default_value = 1; build(n, b); return m
def tread(n, b):
    uv = n.new('ShaderNodeUVMap'); s = n.new('ShaderNodeSeparateXYZ'); n.link(uv.outputs[0], s.inputs[0]); g = n.new('ShaderNodeNewGeometry')
    bars = n.ramp(n.math('PINGPONG', n.math('MULTIPLY', s.outputs[1], 5.5), 1.0), .25, .7); e = n.math('MULTIPLY', n.ramp(s.outputs[0], 0, .2), n.math('SUBTRACT', 1.0, n.ramp(s.outputs[0], .8, 1)))
    b.inputs['Base Color'].default_value = c4('#3a2822'); n.put(b.inputs['Alpha'], n.math('MULTIPLY', n.math('MULTIPLY', e, n.math('ADD', .22, n.math('MULTIPLY', bars, .2))), n.ramp(n.noise(g.outputs['Position'], .9, 6), .36, .6)))
def burn(n, b):
    tc = n.new('ShaderNodeTexCoord'); l = n.new('ShaderNodeVectorMath', operation='LENGTH'); n.link(tc.outputs['Object'], l.inputs[0]); g = n.new('ShaderNodeNewGeometry')
    b.inputs['Base Color'].default_value = c4('#0d090a'); n.put(b.inputs['Alpha'], n.math('MULTIPLY', n.ramp(n.math('ADD', n.math('SUBTRACT', 1.0, l.outputs['Value']), n.math('MULTIPLY', n.math('SUBTRACT', n.noise(g.outputs['Position'], 1.6, 8, .7), .5), 1.7)), .1, .8), .88))
TREAD, BURN = decal('tread', tread), decal('burn', burn)
def tracks(pts, gap=.68):
    kit._parent = None; P = [Vector(p) for p in pts]; path = []
    for i in range(len(P) - 1):
        a, b, c, d = P[max(0, i - 1)], P[i], P[i + 1], P[min(len(P) - 1, i + 2)]
        for k in range(24):
            u = k / 24; path.append(.5 * ((2 * b) + (c - a) * u + (2 * a - 5 * b + 4 * c - d) * u * u + (3 * b - a - 3 * c + d) * u ** 3))
    for s in (-1, 1):
        bm = bmesh.new(); uvl = bm.loops.layers.uv.new('u'); prev = None; dist = 0
        for i in range(len(path) - 1):
            d = (path[i + 1] - path[i]); nrm = Vector((-d.y, d.x)).normalized(); dist += d.length; row = []
            for w in (-.24, .24):
                q = path[i] + nrm * (s * gap + w); row.append(bm.verts.new((q.x, q.y, ground_h(q.x, q.y) + .025)))
            if prev:
                f = bm.faces.new((prev[0], prev[1], row[1], row[0]))
                for lp, uv in zip(f.loops, ((0, pd), (1, pd), (1, dist), (0, dist))): lp[uvl].uv = uv
            prev, pd = row, dist
        finish(bm, TREAD)
for p in ([(-8, -8), (-3, -8.6), (3.2, -9.3)], [(-2, -9), (-4, -7.8), (-4.2, -5), (-3, -2.4), (1, .4), (5, 1.6)], [(-3.5, -3), (0, -5.6), (3.9, -5)], [(-2.6, -1), (2, -2.0), (6.6, -.9)], [(26, 5.5), (21, 5.3), (17.2, 4.6)], [(26, 1.5), (22, .2), (18.6, .6)], [(25, -7), (20, -5.4), (16.4, -4)], [(27, -3), (20.2, -2.4)], [(-22, -9), (-15, -8.4), (-8, -8)], [(5, -14), (4, -11), (3.6, -9.3)], [(-14, -7), (-11, -3), (-10.5, .2), (-6, .3), (-1, .2), (4, 1)], [(-6.5, -9), (-9.8, -7.4), (-11, -3)], [(-2.4, -6), (-3, -1), (-1.5, .8), (3, 1.4)]):
    tracks(p)
for x, y, s in ((13.6, -2.9, 2.0), (15.6, 1.0, 1.7), (12.9, 3.6, 1.3), (10.8, -6.4, 1.1), (18.0, 7.0, 1.8), (6.8, -7.0, .9), (19, -7, 1.5)):
    kit._parent = None; o = box((2, 2, .001), (0, 0, 0), BURN, bevel=0); o.scale = (s, s * .9, 1); o.location = (x, y, ground_h(x, y) + .05); o.rotation_euler.z = r.uniform(0, 6)
kit._parent = None; proto = []
for k in range(5): proto.append(box((r.uniform(.3, .8), r.uniform(.06, .14), .04), (0, 0, -50), M('timber'), bevel=.005))
for k in range(4): proto.append(plate([(0, 0), (r.uniform(.2, .45), .05), (r.uniform(.2, .4), .3), (.05, r.uniform(.15, .3))], .03, (0, 0, -50), M('iron')))
for k in range(3): proto.append(tube([(0, 0, -50), (.15, 0, -49.9), (.38, 0, -50)], .035, M('bone'), .015))
rk0 = worn('rock', '#5b4244', 0, 0.9, '#a58673', 0.6, 0, 0.45, None, bump=1.0, vary=0.6)
for k in range(5): proto.append(rock(r.uniform(.07, .16), (0, 0, -50), rk0, 90 + k)); proto.append(proto[-1]); proto.append(proto[-1])
hot = [(13.6, -2.8, 2.4), (15.4, 1.2, 2.2), (12.8, 3.5, 1.8), (-8, -9, 3), (-1, 6, 2.2), (8, 9, 4), (18, 6, 3), (-13, 1, 2.4)]
def put(x, y):
    if ground_h(x, y) < -.2: return
    q = r.choice(proto); o = bpy.data.objects.new('d', q.data); sc.collection.objects.link(o); s = r.uniform(.6, 1.5); o.scale = (s, s, s); o.rotation_euler = (r.uniform(-.35, .35) + (1.5 if q.name.startswith('p') and len(q.data.vertices) == 8 and r.random() < .2 else 0), r.uniform(-.35, .35), r.uniform(0, 6.28)); o.location = (x, y, ground_h(x, y) + .02)
    if q.data.name.startswith('t'): o.location.z += 50 * s
for k in range(420):
    h = r.choice(hot); put(h[0] + r.gauss(0, h[2]), h[1] + r.gauss(0, h[2] * .8))
for k in range(520): put(r.uniform(-24, 26), r.uniform(-18, 14))
for x, y, a in ((14.6, -4.6, 1.0), (21.5, -7.6, 2.3)):  # burnt-out hulls, half sunk
    o = A.carene((x, y, ground_h(x, y) - .28), a, 'teal'); o.rotation_euler = (.28, -.12, a)
kit._parent = None
cry = worn('crystal', '#bfeee8', 0, 0.18, '#ffffff', 0.6, 0, 0, None, bump=0.15, vary=0.35, stain='#6fa9a6')
for k, (x, y) in enumerate([(0.6, -11), (2.0, -12.0), (5.2, -11.2), (6.6, -12.4), (3.6, -13), (-1.2, -12.2), (-3.4, -11.4)]):
    crystal_cluster(at(x, y), cry, k, r.uniform(.7, 1.9)); [crystal_cluster(at(x + r.gauss(0, 1.1), y + r.gauss(0, .8)), cry, 40 + 5 * k + q, r.uniform(.25, .6)) for q in range(4)]
rk = worn('rock', '#5b4244', 0, 0.9, '#a58673', 0.6, 0, 0.7, None, bump=1.0, vary=0.6)
for k in range(60):
    x, y = r.uniform(-24, 24), r.uniform(-17, 15)
    if (Vector((x, y)) - BASE).length > 11 and not (2 < x < 18 and -7 < y < 7) and ground_h(x, y) > -.2:
        rock(r.uniform(.12, .5) * (1 + 1.6 * (r.random() < .2)), at(x, y), rk, k)
for k in range(900):
    x, y = r.uniform(-26, 6), r.uniform(4, 18); h = ground_h(x, y)
    if .5 < h < 2.6 and r.random() < .5: rock(r.uniform(.15, .6), (x, y, h - .05), rk, 200 + k, .85)
for k in range(9):  # a leviathan's ribs breaking the crust
    h = 1.5 + 1.9 * math.sin((k + 1) / 10 * math.pi); x = 11.8 + k * 0.62; y = 7.6 + 0.75 * k; z = ground_h(x, y); w = 0.75 * h
    for s in (-1, 1):
        tube([(x + s * w * .7, y - s * .2, z - .4), (x + s * w * 1.15, y - s * .3, z + h * .5), (x + s * w * .75, y, z + h), (x + s * w * .12, y + .15, z + h * (1.05 if s > 0 else .98))], 0.19, M('bone'), 0.05)

FX = []
def flash(p, s=1.0, color=(1, .5, .16), power=120):
    kit._parent = None; o = bpy.data.lights.new('f', 'POINT'); o.energy = power * s; o.color = color; o.shadow_soft_size = .3
    ob = bpy.data.objects.new('f', o); ob.location = (p[0], p[1], p[2] + .5); sc.collection.objects.link(ob); FX.append((p, s))
def tracer(a, b, n=5):
    a, b = Vector(a), Vector(b)
    for k in range(n):
        q = a.lerp(b, (k + .5) / n); e = q + (b - a).normalized() * .55
        tube([tuple(q), tuple((q + e) / 2), tuple(e)], .035, glow('tracer', '#ffb04a', 25), .01)
muz = [] if PLATE else [((7.1, 1.75, 1.45), (15.0, 3.9, 1.1)), ((8.4, -.45, 1.45), (15.6, .6, 1.0)), ((5.8, -4.75, 1.45), (13.8, -3.6, .9)), ((1.6, -3.0, 4.2), (13.4, -2.6, .6))]
for a, b in muz:
    flash(a, .55); tracer(a, b)
for p, sz in () if PLATE else (((13.6, -2.7, 1.2), 1.0), ((15.4, 1.2, 1.0), .7), ((12.8, 3.6, .9), .5)):
    flash(p, sz, power=170); FX.pop()
def seabed():
    """What the ocean left behind: wrecks, dead coral, salt stacks, anchors and chains."""
    kit._parent = None; q = random.Random(41)
    mats = [worn('coral0', '#b98d7c', 0, .9, '#ecd9c8', .7, 0, .35, None, bump=.9, vary=.5), worn('coral1', '#6b3f4c', 0, .9, '#b98a86', .7, 0, .25, None, bump=.9, vary=.5), worn('coral2', '#c9b7a2', 0, .9, '#f2e6d6', .7, 0, .3, None, bump=.9, vary=.4)]
    protos = []
    for k in range(9):
        cu = bpy.data.curves.new('coral', 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = 1; cu.bevel_resolution = 2; cu.use_fill_caps = True; fan = k % 3 == 0
        def grow(p, d, ln, rad, depth):
            pts = [p]; v = d.copy()
            for _ in range(3): v = (v + Vector((q.gauss(0, .22), q.gauss(0, .06 if fan else .22), q.uniform(-.02, .16)))).normalized(); pts.append(pts[-1] + v * ln / 3)
            s = cu.splines.new('NURBS'); s.points.add(3); s.use_endpoint_u = True; s.order_u = 3; s.resolution_u = 3
            for i, c in enumerate(pts): s.points[i].co = (*c, 1); s.points[i].radius = rad * (1 - .1 * i)
            if depth:
                for _ in range(q.randint(2, 3)): grow(pts[-1], (v + Vector((q.gauss(0, .6), q.gauss(0, .12 if fan else .6), q.uniform(-.1, .3)))).normalized(), ln * q.uniform(.6, .85), rad * .68, depth - 1)
        for _ in range(q.randint(2, 4)): grow(Vector((q.gauss(0, .12), q.gauss(0, .12), -.1)), Vector((q.gauss(0, .5), q.gauss(0, .15 if fan else .5), 1)).normalized(), q.uniform(.4, .6), .075, 3)
        cu.materials.append(mats[k % 3]); protos.append(cu)
    def clump(x, y, n, s):
        for _ in range(n):
            a, b = x + q.gauss(0, 1.0 * s), y + q.gauss(0, .8 * s); o = bpy.data.objects.new('coral', q.choice(protos)); sc.collection.objects.link(o); z = q.uniform(.45, 1.25) * s; o.scale = (z, z, z * q.uniform(.7, 1.1)); o.rotation_euler.z = q.uniform(0, 6.3); o.location = (a, b, ground_h(a, b))
    free = lambda x, y: (Vector((x, y)) - BASE).length > 11.5 and not (0 < x < 27 and -7.5 < y < 7) and ((x - 10.5) / 6.4) ** 2 + ((y + 8.6) / 4) ** 2 > 1 and not (-5 < x < 6 and -13 < y < -6)
    for _ in range(150):
        x, y = q.uniform(-27, 27), q.uniform(-19, 15)
        if free(x, y): clump(x, y, q.randint(2, 7), q.uniform(.6, 1.25))
    for _ in range(60):  # low stubs even where armies walk
        x, y = q.uniform(1, 26), q.uniform(-7, 7); clump(x, y, 1, .28)
    stack = worn('stack', '#7a5a50', 0, .95, '#d9c4b0', .9, 0, .75, None, bump=1.2, vary=.7)
    for k, (x, y, s) in enumerate(((-23.5, -3, 1.5), (-24.8, -5.5, 1.1), (-22, -16, 1.7), (-24, -17.3, 1.2), (4.5, -16.8, 1.4), (6.2, -17.8, 1.0), (24.5, -13.5, 1.7), (25.8, -11.6, 1.1), (23.2, 13.2, 1.8), (25.2, 12, 1.3), (-9, -16.6, .9))):
        rock(s, (x, y, ground_h(x, y) + .5 * s), stack, 300 + k, 1.5)
        for j in range(7): a = q.uniform(0, 6.3); u, v = x + s * 1.5 * math.cos(a), y + s * 1.3 * math.sin(a); rock(s * q.uniform(.15, .4), (u, v, ground_h(u, v)), stack, 340 + 9 * k + j, .8)
    def wreck(x, y, rot, s, seed):
        g = group('wreck', (x, y, ground_h(x, y) - .55 * s), rot, s); g.rotation_euler = (.34, -.1, rot); z = random.Random(seed); holes = {(z.randint(8, 42), z.randint(1, 12)) for _ in range(46)}
        torn = lambda i, j: (int(i * 46) // 2, int(j * 14) // 2) in {(a // 2, b // 2) for a, b in holes} or (.36 < i < .47 and (j > .55 or j < .2))
        hull(9.5, 3.4, 2.0, (0, 0, 0), M('timber'), gaps=torn)
        for k in range(12):
            u = -3.7 + k * .66; w = 1.55 * (1 if k < 8 else 1 - (k - 7) * .16); h = z.uniform(1.6, 2.7)
            for t in (-1, 1): tube([(u, 0, .15), (u, t * w * .7, .45), (u, t * w, 1.2), (u, t * w * 1.02, h)], .085, M('timber'), .05)
        for u, h, lean in ((-1.8, 3.6, .5), (1.2, 2.2, -.35)): cyl(.15, .1, h, (u, 0, .6), M('timber'), (lean, .16, 0), 10)
        cyl(.1, .07, 4.4, (-1.6, -.6, 2.2), M('timber'), (1.35, .3, .6), 8); sail(1.7, 2.2, (-1.4, -1.5, 3.1), M('robe'), .3, .3, .9, seed); box((2.6, 2.0, .1), (-3.0, 0, 1.75), M('timber'), (0, .05, 0)); box((1.5, 2.2, 1.0), (-3.8, 0, 1.7), M('timber'), (0, .04, 0), .04, taper=.9)
        kit._parent = None
        for _ in range(34):
            a, b = x + q.gauss(0, 3.4 * s), y + q.gauss(0, 2.4 * s); box((q.uniform(.5, 1.7), q.uniform(.1, .2), .06), (a, b, ground_h(a, b) + .04), M('timber'), (q.uniform(-.2, .2), q.uniform(-.2, .2), q.uniform(0, 3)), .01)
        for _ in range(9): clump(x + q.gauss(0, 2.8 * s), y + q.gauss(0, 2 * s), 2, .8)
    wreck(17.0, -14.2, .35, 1.0, 5); wreck(-18.6, -12.4, 2.65, .9, 6); wreck(-22, 5.4, 1.2, .7, 7)
    # A leviathan-hunter's anchor, its chain half swallowed.
    x, y = -1.6, -15.4; g = group('anchor', (x, y, ground_h(x, y) + .15), .5, 1.5); g.rotation_euler = (.12, .16, .5); cyl(.17, .13, 3.2, (0, 0, 0), M('iron'), (0, math.pi / 2, 0), 12); tube([(.6, -1.35, .1), (.1, -.8, 0), (-.12, 0, 0), (.1, .8, 0), (.6, 1.35, .1)], .17, M('iron'), .1); ring(.33, .075, (3.4, 0, 0), M('iron')); cyl(.09, .09, 1.9, (2.8, 0, -.95), M('timber'), (0, 0, 0), 8); kit._parent = None
    for k in range(30):
        a, b = 3.2 + k * .33, -13.0 + .8 * math.sin(k * .33) - k * .05; o = ring(.19, .05, (a, b, ground_h(a, b) + .06), M('iron'), (0 if k % 2 else 1.2, 0, .3)); o.scale = (1.35, .8, 1)

def burst(x, y, s, fire, lean=.9, seed=0, tall=2.6, dens=5.0):
    m = bpy.data.materials.new('vol'); m.use_nodes = True; m.node_tree.nodes.clear(); n = N(m); o = n.new('ShaderNodeOutputMaterial'); v = n.new('ShaderNodeVolumePrincipled'); n.link(v.outputs[0], o.inputs['Volume'])
    tc = n.new('ShaderNodeTexCoord'); sp = n.new('ShaderNodeSeparateXYZ'); n.link(tc.outputs['Object'], sp.inputs[0]); z = sp.outputs[2]
    sh = n.new('ShaderNodeVectorMath', operation='ADD'); n.link(tc.outputs['Object'], sh.inputs[0]); sh.inputs[1].default_value = (seed * 7.3, seed * 3.1, seed * 1.9); nz = n.noise(sh.outputs[0], 1.5, 8, .62)
    cx = n.math('SUBTRACT', sp.outputs[0], n.math('MULTIPLY', n.math('POWER', n.math('MAXIMUM', z, 0.0), 1.3), lean * .55)); rad = n.math('ADD', .52, n.math('MULTIPLY', z, .3))
    d = n.math('DIVIDE', n.math('SQRT', n.math('ADD', n.math('POWER', n.math('ABSOLUTE', cx), 2.0), n.math('POWER', n.math('ABSOLUTE', sp.outputs[1]), 2.0))), rad)
    body = n.ramp(n.math('ADD', n.math('SUBTRACT', 1.0, d), n.math('MULTIPLY', n.math('SUBTRACT', nz, .5), 3.0)), .12, .62); fade = n.math('SUBTRACT', 1.0, n.ramp(z, tall * .35, tall))
    n.put(v.inputs['Density'], n.math('MULTIPLY', n.math('MULTIPLY', body, fade), dens / s)); n.put(v.inputs['Color'], n.mix(n.ramp(z, 0, tall * .8), c4('#4a3a38'), c4('#a8968c'))); v.inputs['Anisotropy'].default_value = .2
    if fire:
        core = n.ramp(n.math('ADD', n.math('SUBTRACT', n.math('SUBTRACT', 1.0, d), n.math('MULTIPLY', z, .85)), n.math('MULTIPLY', n.math('SUBTRACT', nz, .5), 2.6)), .3, 1.15)
        n.put(v.inputs['Emission Strength'], n.math('MULTIPLY', n.math('POWER', core, 1.6), fire / s)); n.put(v.inputs['Emission Color'], n.mix(core, c4('#ff3a08'), c4('#ffb052')))
    kit._parent = None; bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1); bmesh.ops.scale(bm, verts=bm.verts, vec=(3.6 + lean * 2, 3.4, tall)); bmesh.ops.translate(bm, verts=bm.verts, vec=(lean * .9, 0, tall / 2)); b = finish(bm, m, (x, y, ground_h(x, y))); b.scale = (s, s, s)
if PLATE: burst = none
seabed()
burst(13.6, -2.7, 1.5, 260, seed=1, tall=3.0); burst(15.4, 1.2, 1.15, 230, seed=2); burst(12.8, 3.6, .9, 220, seed=3)
burst(14.6, -4.6, .8, 90, seed=4, tall=3.4, dens=6); burst(18, 7, .9, 0, seed=5, tall=3.4, dens=3)
for x, y, s in ((-14.35, 1.0, .5),): pass
for k, (x, y, s) in enumerate(((3.0, -8.8, .5), (5.0, .9, .45), (15.9, 4.4, .5), (19.6, .8, .5), (7.4, -3.6, .45))): burst(x, y, s, 0, lean=-1.2, seed=10 + k, tall=1.3, dens=1.6)
import json
from bpy_extras.object_utils import world_to_camera_view

# Light: a low sunset sun, violet sky fill.
sun = bpy.data.lights.new('sun', 'SUN'); sun.energy = 5.4; sun.angle = 0.025; sun.color = (1.0, 0.74, 0.5)
so = bpy.data.objects.new('sun', sun); sc.collection.objects.link(so); so.rotation_euler = Vector((0.78, 0.36, -0.72)).to_track_quat('-Z', 'Y').to_euler()
w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; bg = next(x for x in w.node_tree.nodes if x.type == 'BACKGROUND')
bg.inputs[0].default_value = (0.34, 0.33, 0.58, 1); bg.inputs[1].default_value = 1.3

cam = bpy.data.cameras.new('c'); cam.type = 'ORTHO'; cam.ortho_scale = 41; co = bpy.data.objects.new('c', cam); sc.collection.objects.link(co); sc.camera = co
elev = math.radians(50); aim = Vector((1.4, -1.0, 0)); d = Vector((0, -math.cos(elev), math.sin(elev))); co.location = aim + d * 70; co.rotation_euler = (-d).to_track_quat('-Z', 'Y').to_euler(); cam.clip_end = 300
sc.render.engine = 'CYCLES'; sc.cycles.samples = samples; sc.cycles.use_denoising = True; sc.cycles.max_bounces = 4; sc.cycles.volume_bounces = 1
sc.render.resolution_x = width; sc.render.resolution_y = int(width * 0.625)
if PLATE:  # 52 x 36 world units at 62 px each
    cam.ortho_scale = 52; aim = Vector((0, -1, 0)); co.location = aim + d * 70; sc.render.resolution_x = 3224; sc.render.resolution_y = 1710; sc.render.resolution_percentage = 100
sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'AgX - High Contrast'; sc.view_settings.exposure = 0.0
sc.render.image_settings.file_format = 'PNG'; sc.render.filepath = os.path.abspath(out)
bpy.context.view_layer.update()
json.dump([[*world_to_camera_view(sc, co, Vector(p))[:2], z] for p, z in FX], open(sc.render.filepath + '.json', 'w'))
bpy.ops.render.render(write_still=True)
