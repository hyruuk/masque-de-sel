"""Second kit: laid stone, planks and slates as real geometry at one world scale, sculpted bone, aged surfaces.
One scale for the whole world, in cells: a stone course is 0.19 high, a plank 0.2 wide, a slate 0.21 by 0.18."""
import bpy, bmesh, math, random
import numpy as np
from mathutils import Vector, Matrix, noise
import kit
from kit import N, MATS, c4, finish, tube, ball, ring, cyl, box, plate, arch_profile

COURSE, PLANK, SLATE = .19, .2, .21


def ws():
    """World scale of the current group, so that laid pieces keep their real size inside a scaled group."""
    p, s = kit._parent, 1.0
    while p: s *= p.scale.x; p = p.parent
    return s


# ---- surfaces ----------------------------------------------------------------

def surf(name, tones, metal=0.0, rough=.75, isle=.7, edge=None, edge_amt=.7, wide=.03, grime=.75, streak=.0, streak_col='#1c1210', rust=.0, dust=.4, dust_col='#cdb49c', grain=None, bump=.4, patina=None, panels=None, spec=.5):
    """Aged surface. `tones`: colours a piece may have; `isle`: how much every piece keeps its own. Wear has causes: edges rub, crevices hold soot,
    walls streak downwards, tops and feet catch dust. Low parts sink towards cool dark, tops lift towards warm light (see grade)."""
    if name in MATS: return MATS[name]
    m = bpy.data.materials.new(name); m.use_nodes = True; n = N(m); b = next(x for x in m.node_tree.nodes if x.type == 'BSDF_PRINCIPLED')
    tc, info, geo = n.new('ShaderNodeTexCoord'), n.new('ShaderNodeObjectInfo'), n.new('ShaderNodeNewGeometry')
    one = n.new('ShaderNodeVectorTransform', vector_type='VECTOR', convert_from='OBJECT', convert_to='WORLD'); one.inputs[0].default_value = (1, 0, 0)
    ln = n.new('ShaderNodeVectorMath', operation='LENGTH'); n.link(one.outputs[0], ln.inputs[0]); sc = n.new('ShaderNodeVectorMath', operation='SCALE'); n.link(tc.outputs['Object'], sc.inputs[0]); n.link(ln.outputs['Value'], sc.inputs['Scale'])
    rnd = info.outputs['Random']; isl = geo.outputs['Random Per Island']; sh = n.new('ShaderNodeCombineXYZ'); n.link(n.math('MULTIPLY', rnd, 37.0), sh.inputs[0]); n.link(n.math('MULTIPLY', rnd, 91.0), sh.inputs[1]); n.link(n.math('MULTIPLY', isl, 6.0), sh.inputs[2])
    ad = n.new('ShaderNodeVectorMath', operation='ADD'); n.link(sc.outputs[0], ad.inputs[0]); n.link(sh.outputs[0], ad.inputs[1]); co = ad.outputs[0]
    def st(v, s): q = n.new('ShaderNodeVectorMath', operation='MULTIPLY'); n.link(v, q.inputs[0]); q.inputs[1].default_value = s; return q.outputs[0]
    big, mid, fine = n.noise(co, 1.3, 4), n.noise(co, 5, 7, .65), n.noise(co, 21, 5, .7)
    wn, wp, on = (n.new('ShaderNodeSeparateXYZ') for _ in range(3)); n.link(geo.outputs['Normal'], wn.inputs[0]); n.link(geo.outputs['Position'], wp.inputs[0]); n.link(tc.outputs['Normal'], on.inputs[0]); nz, z = wn.outputs[2], wp.outputs[2]
    cr = n.new('ShaderNodeValToRGB'); e = cr.color_ramp
    t = n.math('ADD', n.math('MULTIPLY', n.math('FRACT', n.math('ADD', isl, n.math('MULTIPLY', rnd, 3.7))), isle), n.math('MULTIPLY', n.ramp(n.math('ADD', n.math('MULTIPLY', big, .6), n.math('MULTIPLY', mid, .4)), .3, .7), 1 - isle)); n.link(t, cr.inputs[0])
    while len(e.elements) < len(tones): e.elements.new(.5)
    for k, q in enumerate(tones): e.elements[k].position = k / max(1, len(tones) - 1); e.elements[k].color = c4(q)
    col = cr.outputs[0]; height = n.math('ADD', n.math('MULTIPLY', fine, .35), n.math('MULTIPLY', mid, .5)); R = n.math('ADD', rough - .1, n.math('MULTIPLY', mid, .22)); M = metal
    if grain:  # fibres along the longest local axis given
        g = n.noise(st(co, grain), 1.0, 5, .7); col = n.mix(n.math('MULTIPLY', n.ramp(g, .4, .68), .6), col, c4('#25160f')); col = n.mix(n.math('MULTIPLY', n.ramp(g, .62, .3), .0), col, c4('#ffffff')); height = n.math('ADD', height, n.math('MULTIPLY', g, -.9))
    col = n.mix(n.math('MULTIPLY', n.ramp(fine, .45, .75), .3), col, n.mix(.65, col, c4('#120c10')))
    ao = n.new('ShaderNodeAmbientOcclusion', samples=4); ao.inputs['Distance'].default_value = .4; hid = n.math('SUBTRACT', 1.0, n.ramp(ao.outputs['AO'], .15, .9)); side = n.math('SUBTRACT', 1.0, n.ramp(n.math('ABSOLUTE', nz), .3, .8))
    if patina: p = n.ramp(n.math('ADD', mid, n.math('MULTIPLY', hid, .3)), .5, .68); col = n.mix(n.math('MULTIPLY', p, .85), col, n.mix(fine, c4(patina), c4('#9fd0bd'))); M = n.math('MULTIPLY', n.math('SUBTRACT', 1.0, p), metal); R = n.math('ADD', R, n.math('MULTIPLY', p, .3))
    if rust:
        r = n.ramp(n.math('ADD', n.math('ADD', mid, n.math('MULTIPLY', big, .3)), n.math('MULTIPLY', hid, .22)), .92 - rust * .4, 1.02 - rust * .36); col = n.mix(r, col, n.mix(n.ramp(fine, .35, .65), c4('#34150c'), c4('#9c4a20'))); M = n.math('MULTIPLY', n.math('SUBTRACT', 1.0, r), M); R = n.math('ADD', R, n.math('MULTIPLY', r, .35)); height = n.math('ADD', height, n.math('MULTIPLY', r, .5))
    if streak: s = n.math('MULTIPLY', n.math('MULTIPLY', n.ramp(n.noise(st(co, (11, 11, .9)), 1.0, 4, .6), .52, .72), side), streak); col = n.mix(s, col, c4(streak_col)); R = n.math('ADD', R, n.math('MULTIPLY', s, .2))
    if edge:
        bev = n.new('ShaderNodeBevel', samples=4); bev.inputs['Radius'].default_value = wide; dot = n.new('ShaderNodeVectorMath', operation='DOT_PRODUCT'); n.link(bev.outputs[0], dot.inputs[0]); n.link(geo.outputs['Normal'], dot.inputs[1])
        w = n.math('MULTIPLY', n.math('MULTIPLY', n.ramp(n.math('SUBTRACT', 1.0, dot.outputs['Value']), .01, .09), n.ramp(mid, .34, .56)), n.math('SUBTRACT', 1.0, hid)); col = n.mix(n.math('MULTIPLY', w, edge_amt), col, c4(edge))
    col = n.mix(n.math('MULTIPLY', hid, grime), col, c4('#0d080c'))
    if dust: d = n.math('MULTIPLY', n.math('MAXIMUM', n.math('MULTIPLY', n.ramp(nz, .55, .95), n.ramp(mid, .46, .66)), n.math('MULTIPLY', n.math('SUBTRACT', 1.0, n.ramp(z, .0, .5)), n.ramp(mid, .28, .6))), dust); col = n.mix(d, col, c4(dust_col)); M = n.math('MULTIPLY', M, n.math('SUBTRACT', 1.0, d)); R = n.math('ADD', R, n.math('MULTIPLY', d, .4))
    n.put(b.inputs['Base Color'], col); n.put(b.inputs['Metallic'], M); n.put(b.inputs['Roughness'], n.math('MINIMUM', R, 1.0)); b.inputs['Specular IOR Level'].default_value = spec
    bp = n.new('ShaderNodeBump'); bp.inputs['Strength'].default_value = bump; bp.inputs['Distance'].default_value = .035; n.link(height, bp.inputs['Height']); n.link(bp.outputs[0], b.inputs['Normal']); MATS[name] = m
    return m


def grade(top, low=(.6, .56, .7), high=(1.08, 1.04, .98), skip=()):
    """Value grouping, once the model stands: every colour sinks to a cool dark at the feet and rises to a warm light at the top."""
    for m in bpy.data.materials:
        if not m.use_nodes or m.name in ('ground', 'slab', 'drift', 'driftpale', 'graded') or m.name in skip or m.get('graded'): continue
        n = N(m); b = next((x for x in m.node_tree.nodes if x.type == 'BSDF_PRINCIPLED'), None)
        if not b or not b.inputs['Base Color'].links: continue
        s = b.inputs['Base Color']; src = s.links[0].from_socket; geo = n.new('ShaderNodeNewGeometry'); p, q = n.new('ShaderNodeSeparateXYZ'), n.new('ShaderNodeSeparateXYZ'); n.link(geo.outputs['Position'], p.inputs[0]); n.link(geo.outputs['Normal'], q.inputs[0])
        f = n.math('ADD', n.math('MULTIPLY', n.ramp(p.outputs[2], -.1, top), .72), n.math('MULTIPLY', n.ramp(q.outputs[2], -.6, .9), .28)); n.put(s, n.mix(1.0, src, n.mix(f, (*low, 1), (*high, 1)), 'MULTIPLY')); m['graded'] = 1


def heat(name='coals', crust='#120806', body='#c42c02', core='#ffb347', strength=1.5, scale=6.0, isle=.0, lumps=False):
    """Coals and molten salt: black crust, deep orange in the cracks, a few small hot cores. Never an even glow."""
    if name in MATS: return MATS[name]
    m = bpy.data.materials.new(name); m.use_nodes = True; n = N(m); b = next(x for x in m.node_tree.nodes if x.type == 'BSDF_PRINCIPLED'); g, tc = n.new('ShaderNodeNewGeometry'), n.new('ShaderNodeTexCoord'); co = tc.outputs['Object']
    v = n.new('ShaderNodeTexVoronoi', feature='DISTANCE_TO_EDGE'); n.link(co, v.inputs['Vector']); v.inputs['Scale'].default_value = scale; a = n.noise(co, scale * .45, 4); up = n.new('ShaderNodeSeparateXYZ'); n.link(g.outputs['Normal'], up.inputs[0])
    ao = n.new('ShaderNodeAmbientOcclusion', samples=6); ao.inputs['Distance'].default_value = .16; gap = n.math('SUBTRACT', 1.0, n.ramp(ao.outputs['AO'], .25, .85))  # light comes from between the coals
    h = n.math('ADD', n.math('MULTIPLY', gap, 1.25) if lumps else n.math('SUBTRACT', 1.0, n.ramp(v.outputs[0], .0, .22)), n.math('MULTIPLY', n.math('SUBTRACT', a, .5), 2.6 if not lumps else 1.6)); h = n.math('ADD', h, n.math('MULTIPLY', n.math('SUBTRACT', g.outputs['Random Per Island'], .5), isle)); hot = n.ramp(h, .15, .85); core_ = n.ramp(h, .95, 1.35)
    b.inputs['Base Color'].default_value = c4(crust); b.inputs['Roughness'].default_value = .9; n.put(b.inputs['Emission Color'], n.mix(core_, n.mix(hot, c4('#3c0600'), c4(body)), c4(core))); n.put(b.inputs['Emission Strength'], n.math('MULTIPLY', n.math('ADD', n.math('MULTIPLY', hot, .75), n.math('MULTIPLY', core_, 1.5)), strength)); MATS[name] = m
    return m


# ---- laid pieces -------------------------------------------------------------

def _brick(bm, P, u0, u1, v0, v1, d0, d, c, seg=1):
    """One dressed piece on the surface P(u, v, depth): chamfered front, sides going down to depth `d0`."""
    rows = []
    for (ua, ub, va, vb, q) in ((u0, u1, v0, v1, d0), (u0, u1, v0, v1, d - c), (u0 + c, u1 - c, v0 + c, v1 - c, d)):
        lo = [bm.verts.new(P(ua + (ub - ua) * k / seg, va, q)) for k in range(seg + 1)]; hi = [bm.verts.new(P(ua + (ub - ua) * k / seg, vb, q)) for k in range(seg + 1)]; rows.append(lo + hi[::-1])
    L = len(rows[0])
    for a, b in zip(rows, rows[1:]):
        for k in range(L): bm.faces.new((a[k], a[(k + 1) % L], b[(k + 1) % L], b[k]))
    f = rows[2]; bm.faces.new(rows[0][::-1])
    for k in range(seg): bm.faces.new((f[k], f[k + 1], f[L - 2 - k], f[L - 1 - k]))


def lay(P, U, V, mat, r, holes=(), course=COURSE, long=(.3, .56), deep=.06, chip=.05, ragged=0.0, quoin=(), gap=.012, seg=1, loose=.02):
    """Lays stones over [0, U] x [0, V] on the surface P. `holes`: tests (u, v) -> True where nothing goes. `ragged`: height of a broken top."""
    s = 1 / ws(); course, gap, deep = course * s, gap * s, deep * s; ny = max(1, round(V / course)); hv = V / ny; bm = bmesh.new(); top = [r.random() for _ in range(64)]
    for j in range(ny):
        u = -r.random() * long[0] * s; v0, v1 = j * hv + gap / 2, (j + 1) * hv - gap / 2; vm = (v0 + v1) / 2; big = 1.45 if j == 0 else 1
        while u < U - 1e-4:
            w = r.uniform(*long) * s * big; a, b = max(0, u), min(U, u + w); u += w
            if U - b < .12 * s: b = U; u = U
            if b - a < .05 * s: continue
            um = (a + b) / 2
            if ragged and V - vm < ragged * (.25 + .75 * (.5 + .5 * math.sin(um * 3.1 + top[0] * 6) * math.cos(um * 1.3 + top[1] * 6))) + .1 * top[j % 9]: continue
            if any(h(um, vm) for h in holes) or r.random() < chip * .3: continue
            d = deep * r.uniform(.75, 1.15) + (deep * .55 if j == 0 or any(abs(um - q) < .2 * s for q in quoin) else 0) - (deep * .7 if r.random() < chip else 0)
            _brick(bm, P, a + gap / 2, b - gap / 2, v0 + r.uniform(0, loose) * s * .3, v1 - r.uniform(0, loose) * s * .3, -.02 * s, d, min(.02 * s, (v1 - v0) * .2), seg)
    return finish(bm, mat)


def wall(p, q, h, mat, core, seed=1, holes=(), thick=.24, ragged=0.0, z=0.0, batter=.03, cap=None, **kw):
    """Straight wall from p to q, laid stones on its right-hand face (as you walk from p to q) over a dark core. `holes`: (u, v0, width, height) pointed openings."""
    r = random.Random(seed); a, b = Vector((*p, z)), Vector((*q, z)); L = (b - a).length; t = (b - a) / L; nrm = Vector((t.y, -t.x, 0))
    P = lambda u, v, d: a + t * u + nrm * (d - batter * v / max(h, .01)) + Vector((0, 0, v))
    ar = [(lambda o: lambda u, v: abs(u - o[0]) < o[2] * .5 * min(1, max(0, (o[1] + o[3] - v) / (o[2] * .75))) + .06 / ws() and o[1] - .03 < v < o[1] + o[3])(o) for o in holes]
    ang = math.atan2(t.y, t.x); mid = (a + b) / 2 - nrm * thick / 2
    if not ragged: box((L, thick, h), tuple(mid), core, (0, 0, ang), 0)
    return lay(P, L, h, mat, r, ar, ragged=ragged, quoin=(0, L), **kw)


def house(cx, cy, w, d, h, mat, core, seed=1, front=(), left=(), right=(), z=0.0, **kw):
    """Four laid walls round a core; openings are given for the visible sides, u measured from the left end of the side as seen from outside."""
    x0, x1, y0, y1 = cx - w / 2, cx + w / 2, cy - d / 2, cy + d / 2; box((w - .04, d - .04, h), (cx, cy, z), core, bevel=0)
    for k, (p, q, o) in enumerate((((x0, y0), (x1, y0), front), ((x1, y0), (x1, y1), right), ((x1, y1), (x0, y1), ()), ((x0, y1), (x0, y0), left))): wall(p, q, h, mat, core, seed * 7 + k, o, z=z, thick=.1, **kw)


def drum(r0, r1, h, loc, mat, core, seed=1, holes=(), flare=None, **kw):
    """Round wall. `holes`: (angle, v0, width, height)."""
    r = random.Random(seed); x, y, z = loc; R = flare or (lambda f: r0 + (r1 - r0) * f); rm = max(R(0), R(.5), R(1)); U = 2 * math.pi * rm; bm = bmesh.new()
    P = lambda u, v, d: Vector((x + (R(v / h) + d) * math.cos(u / rm), y + (R(v / h) + d) * math.sin(u / rm), z + v))
    prof = [(R(k / 10) - .01, h * k / 10) for k in range(11)]; g = [[bm.verts.new((x + a * math.cos(2 * math.pi * i / 28), y + a * math.sin(2 * math.pi * i / 28), z + b)) for i in range(28)] for a, b in prof]
    for a, b in zip(g, g[1:]):
        for i in range(28): bm.faces.new((a[i], a[(i + 1) % 28], b[(i + 1) % 28], b[i]))
    bm.faces.new(g[-1]); finish(bm, core)
    ar = [(lambda o: lambda u, v: abs((u / rm - o[0] + math.pi) % (2 * math.pi) - math.pi) * rm < o[2] * .5 * min(1, max(0, (o[1] + o[3] - v) / (o[2] * .75))) + .06 / ws() and o[1] - .03 < v < o[1] + o[3])(o) for o in holes]
    return lay(P, U, h, mat, r, ar, seg=3, **kw)


def coping(pts, mat, seed=1, w=.3, h=.1, long=(.4, .7), z=None, over=.05):
    """Row of flat stones along a line, each slightly out of true."""
    r = random.Random(seed); s = 1 / ws()
    for p, q in zip(pts, pts[1:]):
        a, b = Vector(p), Vector(q); L = (b - a).length; ang = math.atan2(b.y - a.y, b.x - a.x); u = 0
        while u < L - .02: l = min(L - u, r.uniform(*long) * s); c = a.lerp(b, (u + l / 2) / L); box((l * .97, w * r.uniform(.94, 1.06), h * r.uniform(.85, 1.15)), tuple(c), mat, (r.uniform(-.03, .03), r.uniform(-.03, .03), ang + r.uniform(-.03, .03)), .02 * s); u += l


def slates(P, U, V, mat, seed=1, missing=.05, seg=1, slip=.06, size=SLATE, patch=None):
    """Rows of overlapping slates over a surface P(u, v, depth); v climbs to the ridge. A few have slid, chipped or gone."""
    r = random.Random(seed); s = 1 / ws(); hv = size * .82 * s; ny = max(2, round(V / hv)); hv = V / ny; bm = bmesh.new(); o1, o2 = r.random() * 9, r.random() * 9
    for j in range(ny):
        nx = max(2, round(U / (size * s))); w = U / nx
        for i in range(-1, nx + 1):
            u = (i + .5 * (j % 2)) * w; a, b = max(0, u + .008 * s), min(U, u + w - .008 * s)
            if b - a < .03 * s: continue
            hole = .5 + .5 * math.sin(u * 1.9 / s + o1) * math.sin(j * .9 + o2)
            if r.random() < missing * (3.2 if hole > .8 else .5): continue
            v0 = j * hv - (r.uniform(.3, 1) * slip * 2 * s if r.random() < slip else 0); v1 = v0 + hv * 1.35; t = .018 * s * r.uniform(.8, 1.5); lift = .045 * s * r.uniform(.75, 1.3); k = r.uniform(-.02, .02) * s
            q = [bm.verts.new(P(x, min(V, y), d)) for x, y, d in ((a, v0 + k, lift), (b, v0 - k, lift * r.uniform(.8, 1.2)), (b, v1, .012 * s), (a, v1, .012 * s))]; p = [bm.verts.new(P(x, min(V, y), d)) for x, y, d in ((a, v0 + k, lift - t), (b, v0 - k, lift - t), (b, v1, 0), (a, v1, 0))]
            bm.faces.new(q); bm.faces.new(p[::-1]); [bm.faces.new((q[c], p[c], p[(c + 1) % 4], q[(c + 1) % 4])) for c in range(4)]
    return finish(bm, mat)


def gable(L, half, rise, loc, mat, under, seed=1, rot=0.0, missing=.06, sag=.1, ridge=None, over=.12, one=False, hip=0.0):
    """Slate gable roof along local X with a sagging ridge, seen battens and ridge stones."""
    x0, y0, z0 = loc; c, s = math.cos(rot), math.sin(rot); W = lambda x, y, z: Vector((x0 + x * c - y * s, y0 + x * s + y * c, z0 + z)); sl = math.hypot(half, rise); bend = lambda x, f: -sag * (1 - (2 * x / L) ** 2) * (.3 + .7 * f)
    for t in (-1, 1):
        if one and t > 0: continue
        ny, nx = -t * rise / sl * -1, half / sl
        def P(u, v, d, t=t): f = v / sl; x = (u - L / 2) * (1 - hip * f) * (1 if t < 0 else -1); return W(x, t * (half * (1 - f) + d * rise / sl), rise * f + bend(x, f) + d * half / sl)
        slates(P, L, sl, mat, seed + (t > 0), missing); bm = bmesh.new(); g = [[bm.verts.new(P(L * i / 8, sl * j / 4, -.03)) for j in range(5)] for i in range(9)]
        for i in range(8):
            for j in range(4): bm.faces.new((g[i][j], g[i + 1][j], g[i + 1][j + 1], g[i][j + 1]))
        finish(bm, under)
    for sx in (-1, 1): f = [W(sx * L * .485, -half * .95, 0), W(sx * L * .485, half * .95, 0), W(sx * L * .485 * (1 - hip), 0, rise * .96 - 0)]; bm = bmesh.new(); bm.faces.new([bm.verts.new(q) for q in f]); finish(bm, under)
    if ridge:
        r = random.Random(seed); k = int(L * (1 - hip) / .3 * ws()) + 1; ll = L * (1 - hip) / k
        for i in range(k): x = -L * (1 - hip) / 2 + (i + .5) * ll; p = W(x, 0, rise + bend(x, 1) - .03); box((ll * .96, .17 / ws(), .1 / ws()), tuple(p), ridge, (r.uniform(-.06, .06), math.atan(4 * -sag * 2 * x / L ** 2 * -1) * .5, rot + r.uniform(-.05, .05)), .03 / ws(), taper_y=.5)


def spire2(w, h, loc, mat, under, trim=None, seed=1, sides=4, missing=.03, rot=math.pi / 4, curve=.12, crockets=None, tip=None):
    """Slated spire, slightly concave, with ridge ribs."""
    x, y, z = loc; R = w / 2 / math.cos(math.pi / sides); rad = lambda f: R * ((1 - f) - curve * math.sin(math.pi * f) * (1 - f * .3)) + .015; cor = lambda k, f: Vector((x + rad(f) * math.cos(rot + 2 * math.pi * k / sides), y + rad(f) * math.sin(rot + 2 * math.pi * k / sides), z + h * f))
    s = 1 / ws(); bm = bmesh.new(); r = random.Random(seed); ny = max(3, round(h / (SLATE * .95 * s)))
    for k in range(sides):
        nrm = (cor(k, 0) + cor(k + 1, 0)) / 2 - Vector((x, y, z)); nrm.normalize(); nrm = (nrm * h + Vector((0, 0, R * .8))).normalized()
        for j in range(ny):
            f0, f1 = j / ny, min(1, (j + 1.3) / ny); wd = (cor(k, f0) - cor(k + 1, f0)).length; nx = max(1, round(wd / (SLATE * s)))
            for i in range(nx):
                if r.random() < missing: continue
                a, b = (i + .03) / nx, (i + .97) / nx; l = .045 * s * r.uniform(.7, 1.3); dz = Vector((0, 0, r.uniform(-.015, .015) * s)); q = [cor(k, f0).lerp(cor(k + 1, f0), a) + nrm * l + dz, cor(k, f0).lerp(cor(k + 1, f0), b) + nrm * l - dz, cor(k, f1).lerp(cor(k + 1, f1), b) + nrm * .01, cor(k, f1).lerp(cor(k + 1, f1), a) + nrm * .01]
                v = [bm.verts.new(p) for p in q]; u = [bm.verts.new(p - nrm * .025 * s) for p in q]; bm.faces.new(v); bm.faces.new(u[::-1]); [bm.faces.new((v[c], u[c], u[(c + 1) % 4], v[(c + 1) % 4])) for c in range(4)]
    finish(bm, mat); bm = bmesh.new(); g = [[bm.verts.new(cor(k, j / 8)) for k in range(sides)] for j in range(9)]
    for a, b in zip(g, g[1:]):
        for k in range(sides): bm.faces.new((a[k], a[(k + 1) % sides], b[(k + 1) % sides], b[k]))
    finish(bm, under)
    if trim:
        for k in range(sides): tube([tuple(cor(k, f)) for f in (0, .25, .5, .75, .98)], .045 * s, trim, .02 * s)
    if crockets:
        for k in range(sides):
            for j in range(1, max(3, int(h / .42))):
                p = cor(k, j / max(3, int(h / .42))); o = (p - Vector((x, y, p.z))).normalized(); tube([tuple(p), tuple(p + o * .09 + Vector((0, 0, .03))), tuple(p + o * .13 + Vector((0, 0, .15)))], .04, crockets, .012)


def strakes(S, A, B, mat, seed=1, plank=PLANK, long=(1.0, 1.9), thick=.05, gone=None, girth=1.0, length=1.0, warp=.02, seg=5):
    """Planks a ship's shell: S(a, b) with a along the hull and b across, both 0..1, gives points; `gone(a, b)` leaves holes."""
    r = random.Random(seed); s = 1 / ws(); nb = max(3, round(girth / (plank * s))); bm = bmesh.new(); th = thick * s
    def pt(a, b, d):
        a, b = min(1, max(0, a)), min(1, max(0, b)); p = Vector(S(a, b)); e = .004; t1 = Vector(S(min(1, a + e), b)) - Vector(S(max(0, a - e), b)); t2 = Vector(S(a, min(1, b + e))) - Vector(S(a, max(0, b - e))); n = t1.cross(t2); return p + (n.normalized() * d if n.length > 1e-9 else Vector((0, 0, 0)))
    for j in range(nb):
        a = -r.random() * long[0] * s / length
        while a < 1:
            l = r.uniform(*long) * s / length; a0, a1 = max(0, a), min(1, a + l); a += l
            if a1 - a0 < .03 or gone and gone((a0 + a1) / 2, (j + .5) / nb): continue
            b0, b1 = (j + .035) / nb, (j + .965) / nb; o = r.uniform(-.35, .5) * th; w0, w1 = r.uniform(-1, 1) * warp * s, (r.uniform(.5, 2) if r.random() < .12 else r.uniform(-1, 1)) * warp * s; g = .008 * s / length; n = max(2, int(seg * (a1 - a0) * length / s / 1.0) + 1); rows = []
            for k in range(n + 1): f = k / n; aa = a0 + g + (a1 - a0 - 2 * g) * f; d = th + o + w0 * (1 - f) ** 3 + w1 * f ** 3; c = (b1 - b0) * .12; rows.append([bm.verts.new(pt(aa, q, e)) for q, e in ((b0, 0), (b0, d * .7), (b0 + c, d), (b1 - c, d), (b1, d * .7), (b1, 0))])
            for p, q in zip(rows, rows[1:]): [bm.faces.new((p[c], q[c], q[(c + 1) % 6], p[(c + 1) % 6])) for c in range(6)]
            bm.faces.new(rows[0]); bm.faces.new(rows[-1][::-1])
    return finish(bm, mat)


def shell(S, mat, na=30, nb=16, lo=0.0):
    """Dark lining behind planks or plates."""
    bm = bmesh.new(); g = [[bm.verts.new(S(i / na, j / nb)) for j in range(nb + 1)] for i in range(na + 1)]
    for i in range(na):
        for j in range(nb): bm.faces.new((g[i][j], g[i + 1][j], g[i + 1][j + 1], g[i][j + 1]))
    return finish(bm, mat, solid=.02)


def deck(x0, x1, y0, y1, z, mat, seed=1, along='x', thick=.05, gone=.0, plank=PLANK, tilt=None):
    """Boards laid side by side."""
    r = random.Random(seed); s = 1 / ws(); U, V = (x1 - x0, y1 - y0) if along == 'x' else (y1 - y0, x1 - x0); n = max(1, round(V / (plank * s))); bm = bmesh.new(); T = tilt or (lambda x, y: 0)
    def P(u, v, d): x, y = (x0 + u, y0 + v) if along == 'x' else (x1 - v, y0 + u); return Vector((x, y, z + d + T(x, y)))
    for j in range(n):
        u = -r.random() * s
        while u < U:
            l = r.uniform(.9, 1.7) * s; a, b = max(0, u), min(U, u + l); u += l
            if b - a > .06 * s and r.random() >= gone: _brick(bm, P, a + .006 * s, b - .006 * s, (j + .03) * V / n, (j + .97) * V / n, -.01, (thick + r.uniform(-.012, .014)) * s, .012 * s, 2)
    return finish(bm, mat)


def paving(nx, ny, mat, seed=0, rubble=None):
    """Worn flags on the footprint: uneven sizes, sunk and broken towards the rim, never a clean rectangle."""
    r = random.Random(seed); bm = bmesh.new(); X, Y = nx / 2, ny / 2; edge = lambda x, y: min(X - abs(x), Y - abs(y)); o = r.random() * 50; j = 0; y = -Y + .04
    while y < Y - .1:
        h = min(r.uniform(.36, .62), Y - y - .03); x = -X - r.random() * .3
        while x < X:
            w = r.uniform(.4, .95); a, b = max(-X + .03, x), min(X - .03, x + w); x += w; cx, cy = (a + b) / 2, y + h / 2; e = edge(cx, cy)
            if b - a < .12: continue
            wild = noise.noise(Vector((cx * .7 + o, cy * .7, 1.3)))
            if e < .55 + wild * .5 and r.random() < .75 - e * .6 + (.4 if min(X - abs(cx), .9) + min(Y - abs(cy), .9) < .8 else 0): continue
            zz = -.03 + r.uniform(-.018, .018) - .085 * max(0, .75 - e); k = 1 + 2.2 * max(0, .7 - e); tx, ty = r.uniform(-.05, .05) * k, r.uniform(-.06, .06) * k; P = lambda u, v, d: Vector((u, v, zz + d + (u - cx) * tx + (v - cy) * ty)); _brick(bm, P, a + .012, b - .012, y + .012, y + h - .012, -.12, .05, .022)
        y += h; j += 1
    if not mat.get('faded'):  # what lies below the ground is hidden by it
        q = N(mat); b = next(x for x in mat.node_tree.nodes if x.type == 'BSDF_PRINCIPLED'); ge = q.new('ShaderNodeNewGeometry'); se = q.new('ShaderNodeSeparateXYZ'); q.link(ge.outputs['Position'], se.inputs[0]); a = q.noise(ge.outputs['Position'], 7, 6, .7); q.put(b.inputs['Alpha'], q.ramp(q.math('ADD', se.outputs[2], q.math('MULTIPLY', q.math('SUBTRACT', a, .5), .09)), -.004, .012)); mat['faded'] = 1
    return finish(bm, mat)



def dirt(nx, ny, seed=0, n=None):
    """Sand blown against the paving and rubble at its rim, in the colours of the ground, so that the footprint has no edge."""
    r = random.Random(seed + 77); sand = surf('sand', ['#7f6857', '#927a67', '#6e594c'], 0, .97, .1, None, grime=.5, dust=.35, dust_col='#a89080', bump=.8); X, Y = nx / 2, ny / 2; bm = bmesh.new()
    for k in range(n or 3 * (nx + ny)):
        w, d = r.uniform(.3, .8), r.uniform(.18, .36); sd = r.choice((-1, 1)); x, y = (r.uniform(-X + w, X - w), sd * (Y - d * r.uniform(.6, 1.1))) if r.random() < nx / (nx + ny) else (sd * (X - w * .7), r.uniform(-Y + d, Y - d)); h = r.uniform(.03, .08); o = r.random() * 40; a = r.uniform(-.4, .4); G = []
        for j in range(7): q = j / 6; G.append([bm.verts.new((x + math.cos(t + a) * w * q * (1 + .3 * noise.noise(Vector((math.cos(t) * 1.3 + o, math.sin(t) * 1.3, q)))), y + math.sin(t) * d * q * (1 + .3 * noise.noise(Vector((math.cos(t) * 1.3, math.sin(t) * 1.3 + o, q)))), h * (1 - q * q) ** 1.5 - .012 + .02 * noise.noise(Vector((q * 3 * math.cos(t) + o, q * 3 * math.sin(t), 2))) * (1 - q))) for t in [2 * math.pi * i / 18 for i in range(18)]])
        for p, q in zip(G, G[1:]): [bm.faces.new((p[i], p[(i + 1) % 18], q[(i + 1) % 18], q[i])) for i in range(18)]
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4); finish(bm, sand, smooth=True)
    if not sand.get('faded'):  # thins out into the real ground instead of ending on an outline
        q = N(sand); b = next(x for x in sand.node_tree.nodes if x.type == 'BSDF_PRINCIPLED'); ge = q.new('ShaderNodeNewGeometry'); se = q.new('ShaderNodeSeparateXYZ'); q.link(ge.outputs['Position'], se.inputs[0]); a = q.noise(ge.outputs['Position'], 9, 5, .7); q.put(b.inputs['Alpha'], q.ramp(q.math('ADD', q.math('MULTIPLY', se.outputs[2], 14.0), q.math('SUBTRACT', a, .5)), .05, .75)); sand['faded'] = 1
    for k in range(int(.8 * (nx + ny))): sd = r.choice((-1, 1)); q = r.uniform(.05, .14); p = (r.uniform(-X, X) * .95, sd * (Y - r.uniform(.05, .4)), 0) if r.random() < .6 else (sd * (X - r.uniform(.05, .4)), r.uniform(-Y, Y) * .95, 0); box((q * 1.4, q, q * .7), p, MATS['flags'], (r.uniform(-.4, .4), r.uniform(-.4, .4), r.random() * 3), .015)


# ---- openings, metal and rope ------------------------------------------------

def lit(w, h, loc, yaw=0.0, mat=None, frame=None, bars=None, deep=.1, door=False, arch=True):
    """Lit opening set in a wall: heavy moulded frame, light deep inside, leaded bars, warm sill."""
    R = Matrix.Rotation(yaw, 3, 'Z'); at = lambda x, y, z: tuple(Vector(loc) + R @ Vector((x, y, z))); out = arch_profile(w * 1.36, h * 1.16) if arch else [(-w * .68, 0), (w * .68, 0), (w * .68, h * 1.14), (-w * .68, h * 1.14)]; inn = arch_profile(w, h) if arch else [(-w / 2, .05), (w / 2, .05), (w / 2, h), (-w / 2, h)]; bm = bmesh.new()
    if not arch: out, inn = [(-w * .66, -.02), (w * .66, -.02), (w * .66, h * 1.12), (-w * .66, h * 1.12)], [(-w / 2, .04), (w / 2, .04), (w / 2, h), (-w / 2, h)]
    A = [[bm.verts.new((x, y, z)) for x, z in p] for p, y in ((out, 0), (out, -deep), (inn, -deep), (inn, -deep * .1))]; L = len(out)
    for p, q in zip(A, A[1:]):
        for k in range(L): bm.faces.new((p[k], p[(k + 1) % L], q[(k + 1) % L], q[k]))
    finish(bm, frame or kit.M('dark'), loc, (0, 0, yaw), .012); plate(inn, .015, at(0, -deep * .2, 0), mat or kit.M('window'), (0, 0, yaw)); b = bars or kit.M('dark'); t = w * .07
    if door: [box((t, .03, h * .93), at(x * w, -deep * .45, 0), b, (0, 0, yaw), 0) for x in (-.25, 0, .25)]; [box((w * .96, .035, t * 1.4), at(0, -deep * .5, h * z), b, (0, 0, yaw), 0) for z in (.2, .55)]
    else: box((t, .03, h * .96), at(0, -deep * .4, 0), b, (0, 0, yaw), 0); [box((w * .96, .03, t * .9), at(0, -deep * .4, h * z), b, (0, 0, yaw), 0) for z in (.3, .58)]; box((w * 1.6, deep * 1.7, .06), at(0, -deep * .5, -.06), frame or kit.M('stone'), (0, 0, yaw), .012)


def chimney(r0, r1, h, loc, mat, core, seed=1, stone=True, hot=True, bands=2, band=None):
    """Hollow stack: laid stone or riveted iron, a thick lip, soot on its last third, a glow far down the throat."""
    x, y, z = loc
    if stone: drum(r0, r1, h, loc, mat, core, seed, long=(.22, .4))
    else: cyl(r0, r1, h, loc, mat, seg=18, bevel=0)
    soot = surf('sooty', ['#17120f', '#241c1b', '#0f0b0d'], rough=.95, isle=.1, grime=.4, dust=.0); lip = r1 * 1.22; bm = bmesh.new(); prof = [(r1 * .98, h - .5 * r1), (lip, h - .1 * r1), (lip * 1.03, h + .25 * r1), (lip * .95, h + .34 * r1), (r1 * .74, h + .32 * r1), (r1 * .66, h - 1.0 * r1)]; g = [[bm.verts.new((x + a * math.cos(2 * math.pi * i / 20), y + a * math.sin(2 * math.pi * i / 20), z + b)) for i in range(20)] for a, b in prof]
    for a, b in zip(g, g[1:]): [bm.faces.new((a[i], a[(i + 1) % 20], b[(i + 1) % 20], b[i])) for i in range(20)]
    finish(bm, soot, smooth=False); cyl(r1 * .72, r1 * .72, .02, (x, y, z + h - .55 * r1), heat('throat', '#100503', '#a32402', '#ff8a2a', .9, 7) if hot else soot, seg=16, bevel=0)
    for k in range(bands): f = .42 + .36 * k / max(1, bands - 1); ring((r0 + (r1 - r0) * f) + .055, .032, (x, y, z + h * f), band or kit.M('iron'))


def links(pts, mat, r=.055, gauge=.018, sag=.0):
    """Chain of oval links along a polyline."""
    P = [Vector(p) for p in pts]; L = sum((b - a).length for a, b in zip(P, P[1:])); n = max(2, int(L / (r * 1.75))); bm = bmesh.new()
    def at(f):
        d = f * L
        for a, b in zip(P, P[1:]):
            q = (b - a).length
            if d <= q or b is P[-1]: p = a.lerp(b, min(1, d / q)); p = p - Vector((0, 0, sag * 4 * f * (1 - f))); return p
            d -= q
    for k in range(n):
        p, q = at(k / n), at((k + 1) / n); t = (q - p).normalized(); up = Vector((0, 0, 1)) if abs(t.z) < .9 else Vector((1, 0, 0)); s = t.cross(up).normalized(); u = s.cross(t); s = (s if k % 2 else u); w = t.cross(s); c = (p + q) / 2; G = []
        for i in range(10): a = 2 * math.pi * i / 10; o = t * math.cos(a) * r * 1.25 + s * math.sin(a) * r * .72; d = o.normalized(); G.append([bm.verts.new(c + o + d * gauge * math.cos(b) + w * gauge * math.sin(b)) for b in (0, 1.57, 3.14, 4.71)])
        for i in range(10): [bm.faces.new((G[i][j], G[(i + 1) % 10][j], G[(i + 1) % 10][(j + 1) % 4], G[i][(j + 1) % 4])) for j in range(4)]
    return finish(bm, mat, smooth=True)


def rope(pts, r, mat, sag=0.0):
    """Laid rope: three strands twisted together."""
    P = [Vector(p) for p in pts]; L = sum((b - a).length for a, b in zip(P, P[1:])); n = max(6, int(L / (r * 2.2)))
    def at(f):
        d = f * L
        for a, b in zip(P, P[1:]):
            q = (b - a).length
            if d <= q or b is P[-1]: return a.lerp(b, min(1, d / q)) - Vector((0, 0, sag * 4 * f * (1 - f)))
            d -= q
    t = (P[-1] - P[0]).normalized(); s = t.cross(Vector((0, 0, 1)) if abs(t.z) < .9 else Vector((1, 0, 0))).normalized(); u = t.cross(s)
    for k in range(3): tube([tuple(at(i / n) + (s * math.cos(i * .9 + k * 2.09) + u * math.sin(i * .9 + k * 2.09)) * r * .5) for i in range(n + 1)], r * .62, mat)


def coil(loc, R, r, mat, turns=4):
    x, y, z = loc
    for k in range(turns): ring(R * (1 - .06 * (k % 2)), r, (x, y, z + r + k * r * 1.7), mat)


def cloth(w, h, loc, mat, yaw=0.0, belly=.2, torn=.2, seed=1, folds=5, sway=0.0, holes=.02, tail=0.0, pitch=0.0):
    """Hanging cloth: folds gathered at the yard and opening downwards, a belly, a ragged hem, a few burnt holes."""
    A, B = max(14, int(w * 16)), max(14, int(h * 14)); r = random.Random(seed); o = r.random() * 60; bm = bmesh.new(); v = {}; nz = lambda x, y, z=0: noise.noise(Vector((x + o, y, z)))
    for i in range(A + 1):
        x = i / A; cut = torn * (.5 + .5 * nz(x * 5, 3) + .35 * abs(nz(x * 17, 9))) + tail * (1 - abs(2 * x - 1))
        for j in range(B + 1):
            y = j / B; f = math.sin(x * folds * 2 * math.pi + 1.4 * nz(x * 2, y * 2) + o) * (.25 + .75 * y) + .5 * math.sin(x * folds * 4.6 * math.pi + o * 2 + y * 2) * (1 - y * .5); d = -belly * math.sin(math.pi * min(1, y * .92)) * math.sin(math.pi * x) ** .7 + .035 * f * min(1, w) + .06 * nz(x * 3, y * 3, 5) + sway * y * y + .09 * min(1.4, h) * y * y * kit.wave(x * .5 + o)
            v[i, j] = bm.verts.new((w * ((x - .5) * (1 - .1 * y * (1 + .4 * math.sin(y * 8 + o)))), d, -h * y * (1 - cut * y ** 1.5) - .05 * w * math.sin(math.pi * x) * (1 - y)))
    for i in range(A):
        for j in range(B):
            if j > B * .3 and nz(i / A * w * 3.3, j / B * h * 3.3, 20) > .62 - holes * 8 or (j > B * .8 and r.random() < torn * .25): continue
            bm.faces.new((v[i, j], v[i + 1, j], v[i + 1, j + 1], v[i, j + 1]))
    return finish(bm, mat, loc, (pitch, 0, yaw), smooth=True, solid=.018)


def _hang(p, f):
    import pose; return pose.hang(p, f)


def greatcoat(z1, z0, r1, r0, mat, sway=0.0, split=.5, seed=0, folds=9, ragged=.05, deep=.16, squash=.85, vent=9):
    """Coat or mantle hanging from the shoulders: deep folds opening towards a hem that is torn by `ragged`."""
    if vent == 9 and kit.POSE.get('s') and .7 < z1 < .8 and z0 < .5: vent = .32  # every long coat is slit behind, so that the legs show in turn
    A, B = 60, 14; bm = bmesh.new(); g = []; nz = lambda x, y: noise.noise(Vector((x + seed * 7.3, y, 1.7)))
    for i in range(A + 1):
        th = split + (2 * math.pi - 2 * split) * i / A; tear = ragged * (1.2 * nz(i * .9, 0) + .9 * nz(i * .31, 4)); row = []
        for j in range(B + 1):
            f = j / B; fold = math.sin(th * folds + 1.8 * nz(th * 1.5, f * 1.5)) + .45 * math.sin(th * folds * 2.3 + 3 * nz(th, 8)); rad = (r1 + (r0 - r1) * f ** 1.25) * (1 + deep * (.15 + .85 * f) * fold * .7) + .012 * nz(th * 5, f * 7)
            if f > vent: gap = .8 * (f - vent) * max(0, 1 - abs(th - math.pi) / 1.6); th2 = th + (gap if i > A / 2 else -gap)
            else: th2 = th
            if kit.POSE.get('s') and z1 < .8: rad *= 1 - .3 * max(0, 1 - f * 8)  # the top tucks in under the belt: no slit when the trunk leans
            if kit.POSE.get('s'): p = Vector((rad * math.cos(th2) * squash + (.03 * (1 - f) ** 2 if z1 < .8 else 0), rad * math.sin(th2), z1 + (z0 - z1) * f + tear * f ** 3)); row.append(bm.verts.new(kit.POSE['s'] and _hang(p, f) if z1 < .8 else p)); continue
            long = min(1, (z1 - z0) * 2.2); rad *= 1 + .1 * long * f * f * kit.wave(th / 6.283 + .1, 2); row.append(bm.verts.new((rad * math.cos(th) * squash - (sway + .04 * long * kit.wave(.15, 2)) * f * f, rad * math.sin(th) + .055 * long * f * f * kit.wave(.68), z1 + (z0 - z1) * f + tear * f ** 3 + .02 * long * f * kit.wave(th / 6.283, 2))))
        g.append(row)
    for i, (p, q) in enumerate(zip(g, g[1:])): [bm.faces.new((p[j], q[j], q[j + 1], p[j + 1])) for j in range(B) if i != A // 2 or j / B < vent]
    o = finish(bm, mat, smooth=True, solid=.016); o['cloth'] = 1; return o


def flag(w, h, loc, mat, seed=1, tail=.35, ang=math.pi):
    """Flag streaming from its pole towards `ang`, rippling, lit and shaded across its waves."""
    bm = bmesh.new(); A, B = 22, 9; o = seed * 1.7 - 2 * math.pi * kit.POSE['f']; G = []; c, s = math.cos(ang), math.sin(ang)
    for i in range(A + 1):
        u = i / A; G.append([])
        for j in range(B + 1): v = j / B - .5; x = u * w * (1 - tail * u * (1 - abs(v) * 2)); y = .13 * w * u ** .7 * math.sin(u * 8.5 + v * 1.5 + o); G[i].append(bm.verts.new((x * c - y * s, x * s + y * c, v * h * (1 - .12 * u) - .16 * w * u * u + .03 * math.sin(u * 7 + o))))
    for i in range(A): [bm.faces.new((G[i][j], G[i + 1][j], G[i + 1][j + 1], G[i][j + 1])) for j in range(B)]
    return finish(bm, mat, loc, smooth=True, solid=.014)


def bolts(p0, p1, k, mat, r=.028): 
    for i in range(k): f = i / max(1, k - 1); ball(r, tuple(a + (b - a) * f for a, b in zip(p0, p1)), mat, (1, 1, .7), 1)


def crawler(L, y, w, rad, mats, z0=.04, teeth=True, wheels=4, up=.0, front=1.12):
    """Crawler track along X: thick cleats that cast shadows between them, dished road wheels, toothed sprocket, mud."""
    shoe, wh, hub = mats; s = 1 if y > 0 else -1; r1, r2 = rad, rad * .84; xa, xb = -L / 2 + r2, L / 2 - r1; za, zb = z0 + r2 + up, z0 + r1 + up * front; path = []
    n = 14
    for k in range(n + 1): a = math.pi * k / n; path.append((xb + r1 * math.sin(a), zb + r1 * math.cos(a)))
    path += [(xb - .28, z0 - .0), (xa + .28, z0 - .0)]
    for k in range(n + 1): a = math.pi + math.pi * k / n; path.append((xa + r2 * math.sin(a), za + r2 * math.cos(a)))
    for f in (.2, .4, .6, .8): path.append((xa + (xb - xa) * f, za + r2 + (zb + r1 - za - r2) * f - .035 * math.sin(math.pi * f) - .02 * math.sin(math.pi * f * 5) ** 2))
    path.append(path[0]); P = [Vector((x, 0, z)) for x, z in path]; T = sum((b - a).length for a, b in zip(P, P[1:])); m = int(T / .3); bm = bmesh.new()
    def at(d):
        for a, b in zip(P, P[1:]):
            q = (b - a).length
            if d <= q: return a.lerp(b, d / q if q else 0), (b - a).normalized()
            d -= q
        return P[-1], (P[1] - P[0]).normalized()
    for k in range(m):
        p, t = at(T * ((k + kit.roll()) % m) / m); nr = Vector((t.z, 0, -t.x)) * -1; nr = nr if nr.dot(p - Vector(((xa + xb) / 2, 0, (za + zb) / 2))) > 0 else -nr
        for (lx, wy, d0, d1) in ((.128, w / 2, -.03, .02), (.05, w / 2 * .94, .02, .075)):
            q = [bm.verts.new(p + t * (a * lx) + Vector((0, y + c * wy, 0)) + nr * d) for d in (d0, d1) for a, c in ((-1, -1), (1, -1), (1, 1), (-1, 1))]; [bm.faces.new([q[i] for i in f]) for f in ((0, 1, 2, 3), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7))]
    finish(bm, shoe); box((L - rad * 1.4, w * .5, rad * 1.15), ((xa + xb) / 2, y - s * w * .1, z0 + .1), kit.M('dark'), bevel=.05); q = (-s * math.pi / 2, 0, 0)
    def disc(x, z, r, spokes): lathe_(((r, 0), (r, .09), (r * .8, .1), (r * .7, .045), (r * .34, .05), (r * .3, .13), (0, .14)), (x, y + s * (w * .5 - .1), z), wh, (-s * math.pi / 2, 0, 0)); [ball(.024, (x + r * .52 * math.cos(a), y + s * (w * .5 - .03), z + r * .52 * math.sin(a)), hub, sub=1) for a in [2 * math.pi * (k - kit.roll()) / spokes for k in range(spokes)]]
    for k in range(wheels): x = xa + .1 + (xb - xa - .2) * k / (wheels - 1); disc(x, z0 + .2, .19, 5)
    disc(xb, zb, r1 * .82, 6); disc(xa, za, r2 * .82, 6)


def lathe_(prof, loc, mat, rot=(0, 0, 0), seg=22, solid=0.0, smooth=False):
    bm = bmesh.new(); g = [[bm.verts.new((max(r, .001) * math.cos(2 * math.pi * i / seg), max(r, .001) * math.sin(2 * math.pi * i / seg), z)) for i in range(seg)] for r, z in prof]
    for a, b in zip(g, g[1:]): [bm.faces.new((a[i], a[(i + 1) % seg], b[(i + 1) % seg], b[i])) for i in range(seg)]
    return finish(bm, mat, loc, rot, smooth=smooth, solid=solid)


def loft(rows, mat, cap=True, smooth=False, bevel=0.0, close=True):
    """Skin over cross-sections (lists of points, same count)."""
    bm = bmesh.new(); g = [[bm.verts.new(p) for p in r] for r in rows]; L = len(rows[0])
    for a, b in zip(g, g[1:]): [bm.faces.new((a[k], a[(k + 1) % L], b[(k + 1) % L], b[k])) for k in range(L if close else L - 1)]
    if cap: bm.faces.new(g[0][::-1]); bm.faces.new(g[-1])
    return finish(bm, mat, bevel=bevel, smooth=smooth)


def pile(loc, R, H, mat, seed=1, size=(.06, .16), n=90, squash=.8):
    """Heap of broken pieces over a soft cone, coarser at the foot."""
    r = random.Random(seed); x, y, z = loc; o = seed * 3.7; bm = bmesh.new(); A, B = 40, 14; g = []
    for j in range(B + 1):
        f = j / B; row = []
        for i in range(A): a = 2 * math.pi * i / A; k = 1 + .22 * noise.noise(Vector((math.cos(a) * 1.4 + o, math.sin(a) * 1.4, 0))); q = R * f * k; hh = H * (1 - f) ** 1.15 * (1 + .25 * noise.noise(Vector((q * math.cos(a) * 3 + o, q * math.sin(a) * 3, 2)))) + .035 * noise.noise(Vector((q * math.cos(a) * 9 + o, q * math.sin(a) * 9, 5))); row.append(bm.verts.new((x + q * math.cos(a), y + q * math.sin(a) * squash, z + hh - .02)))
        g.append(row)
    for a, b in zip(g, g[1:]): [bm.faces.new((a[i], a[(i + 1) % A], b[(i + 1) % A], b[i])) for i in range(A)]
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4); finish(bm, mat, smooth=True); bm = bmesh.new()
    for k in range(n):
        f = r.random() ** .6 * 1.12; a = r.random() * 6.283; s = r.uniform(*size) * (.6 + .6 * f); c = Vector((x + R * f * math.cos(a), y + R * f * math.sin(a) * squash, z + H * max(0, 1 - f) ** 1.15 + s * .1)); M4 = Matrix.Translation(c) @ Matrix.Rotation(r.random() * 6, 4, 'Z') @ Matrix.Rotation(r.uniform(-.7, .7), 4, 'X') @ Matrix.Diagonal((s, s * r.uniform(.6, 1), s * r.uniform(.45, .9), 1)); v = bmesh.ops.create_icosphere(bm, subdivisions=1, radius=.62, matrix=M4)['verts']
        for q in v: q.co += Vector((r.uniform(-1, 1), r.uniform(-1, 1), r.uniform(-1, 1))) * s * .11
    return finish(bm, mat)


# ---- sculpture by distance fields ----------------------------------------------

def smin(a, b, k): h = np.clip(.5 + .5 * (b - a) / k, 0, 1); return b * (1 - h) + a * h - k * h * (1 - h)
def smax(a, b, k): return -smin(-a, -b, k)
def ell(p, c, r):
    q = [(p[i] - c[i]) / r[i] for i in range(3)]; k0 = np.sqrt(q[0] ** 2 + q[1] ** 2 + q[2] ** 2); k1 = np.sqrt(sum((q[i] / r[i]) ** 2 for i in range(3))) + 1e-6; return k0 * (k0 - 1) / k1
def cap(p, a, b, ra, rb=None):
    rb = ra if rb is None else rb; ab = [b[i] - a[i] for i in range(3)]; L = sum(x * x for x in ab) + 1e-9; t = np.clip(sum((p[i] - a[i]) * ab[i] for i in range(3)) / L, 0, 1)
    return np.sqrt(sum((p[i] - a[i] - ab[i] * t) ** 2 for i in range(3))) - (ra + (rb - ra) * t)
def bend(p, pts, ra, rb, k=.05):
    """Horn or rib: a chain of tapering capsules."""
    n = len(pts) - 1; d = None
    for i in range(n): e = cap(p, pts[i], pts[i + 1], ra + (rb - ra) * i / n, ra + (rb - ra) * (i + 1) / n); d = e if d is None else smin(d, e, k)
    return d
TABLE = np.random.default_rng(11).random((64, 64, 64)).astype(np.float32)
def nzf(p, f, o=0.0):
    q = [np.asarray(p[i]) * f + 17.3 * (i + 1) + o for i in range(3)]; b = [np.floor(x).astype(int) for x in q]; t = [x - y for x, y in zip(q, b)]; t = [x * x * (3 - 2 * x) for x in t]; r = 0
    for i in (0, 1):
        for j in (0, 1):
            for k in (0, 1): r = r + TABLE[(b[0] + i) % 64, (b[1] + j) % 64, (b[2] + k) % 64] * (t[0] if i else 1 - t[0]) * (t[1] if j else 1 - t[1]) * (t[2] if k else 1 - t[2])
    return r
def fbmf(p, f, o=0.0): return (nzf(p, f, o) + .5 * nzf(p, f * 2.1, o + 5) + .25 * nzf(p, f * 4.3, o + 9)) / 1.75


def sculpt(fn, lo, hi, h, mat, loc=(0, 0, 0), rot=(0, 0, 0), scale=1.0):
    """Meshes the distance field fn over the box lo..hi with voxels of `h`."""
    import openvdb
    ax = [np.arange(lo[i], hi[i] + h, h, dtype=np.float32) for i in range(3)]; p = np.meshgrid(*ax, indexing='ij'); d = np.clip(fn(p), -3 * h, 3 * h).astype(np.float32); d[[0, -1]] = 3 * h; d[:, [0, -1]] = 3 * h; d[:, :, [0, -1]] = 3 * h
    g = openvdb.FloatGrid(3 * h); g.copyFromArray(d); g.transform = openvdb.createLinearTransform(voxelSize=h); v, q = g.convertToQuads(); v = v + np.array(lo); me = bpy.data.meshes.new('s'); me.from_pydata(v.tolist(), [], q[:, ::-1].tolist()); me.materials.append(mat); me.polygons.foreach_set('use_smooth', np.ones(len(me.polygons), bool)); me.update()
    o = bpy.data.objects.new('s', me); bpy.context.scene.collection.objects.link(o); o.location = loc; o.rotation_euler = rot; o.scale = (scale,) * 3; o.parent = kit._parent
    return o
