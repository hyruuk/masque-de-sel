"""Talking portraits, briefing backdrops and title picture.
Render: flock LOCK blender -b --factory-startup -P portraits.py -- NAME OUT.png WIDTH SAMPLES [MOOD]
Finish: python3 portraits.py OUT.png OUT.webp QUALITY [GRADE]"""
import sys, os, math, random
import numpy as np
try:
    import bpy
except ImportError:
    bpy = None


# ---- finishing pass (system Python: Pillow and SciPy) ------------------------

def finish_picture(src, out, quality=86, grade='none'):
    from PIL import Image, ImageFilter
    from scipy.ndimage import gaussian_filter, uniform_filter
    im = np.asarray(Image.open(src).convert('RGB')).astype(np.float32) / 255; pad = 12
    U = im.shape[0] / 960; im = np.pad(im, ((pad, pad), (pad, pad), (0, 0)), 'edge'); H, W, _ = im.shape
    # Painter's pass: anisotropy-free Kuwahara filter, blended so that fine metalwork survives.
    r = max(1, int(round(2.0 * U))); lum = im.mean(-1); best = None
    for dy in (-r, r):
        for dx in (-r, r):
            sh = lambda a: np.roll(a, (dy, dx), (0, 1))
            m = uniform_filter(lum, 2 * r + 1); v = uniform_filter(lum ** 2, 2 * r + 1) - m ** 2
            c = np.stack([uniform_filter(im[..., k], 2 * r + 1) for k in range(3)], -1); v, c = sh(v), np.stack([sh(c[..., k]) for k in range(3)], -1)
            if best is None: best, col = v, c
            else:
                w = v < best; best = np.where(w, v, best); col = np.where(w[..., None], c, col)
    im = (im * 0.62 + col * 0.38)[pad:-pad, pad:-pad]; H, W, _ = im.shape
    hot = np.clip(im - 0.62, 0, 1) * 1.6
    for s, a in ((5, .30), (22, .30), (70, .28)):
        im = im + np.stack([gaussian_filter(hot[..., k], s * U) for k in range(3)], -1) * a
    l = im.mean(-1, keepdims=True); im = l + (im - l) * 1.08
    im = np.clip(im, 0, 1); im = im * (1 - .16) + (im * im * (3 - 2 * im)) * .16  # gentle contrast
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    im *= (1 - .55 * np.clip(np.hypot((xx - W / 2) / (W * .66), (yy - H * .46) / (H * .66)) - .5, 0, 1))[..., None]
    g = np.random.default_rng(3).normal(0, 1, (H, W)).astype(np.float32); im += (gaussian_filter(g, .7) * .012)[..., None]
    o = Image.fromarray((np.clip(im, 0, 1) * 255).astype(np.uint8)).filter(ImageFilter.UnsharpMask(1.3 * U, 55, 2))
    o.save(out, quality=int(quality), method=6)


if bpy is None:
    finish_picture(*sys.argv[1:]); sys.exit()

sys.path.insert(0, "/home/hyruuk/GitHub/perso/masque-de-sel/art3d" if os.path.basename(__file__) == "snap.py" else os.path.dirname(os.path.abspath(__file__)))
import bmesh, openvdb
from mathutils import Vector, Matrix, noise
import kit
from kit import N, c4, tube, ball, ring, cyl, box, plate, arch_profile, finish, group

# ---- sculpting with distance fields ------------------------------------------

def smin(a, b, k): h = np.clip(.5 + .5 * (b - a) / k, 0, 1); return b * (1 - h) + a * h - k * h * (1 - h)
def smax(a, b, k): return -smin(-a, -b, k)
def ell(p, c, r):
    q = [(p[i] - c[i]) / r[i] for i in range(3)]; k0 = np.sqrt(q[0] ** 2 + q[1] ** 2 + q[2] ** 2)
    k1 = np.sqrt(sum((q[i] / r[i]) ** 2 for i in range(3))) + 1e-6; return k0 * (k0 - 1) / k1
def cap(p, a, b, ra, rb=None):
    rb = ra if rb is None else rb; ab = [b[i] - a[i] for i in range(3)]; L = sum(x * x for x in ab) + 1e-9
    t = np.clip(sum((p[i] - a[i]) * ab[i] for i in range(3)) / L, 0, 1)
    return np.sqrt(sum((p[i] - a[i] - ab[i] * t) ** 2 for i in range(3))) - (ra + (rb - ra) * t)
def bump(d, w): return np.exp(-(d / w) ** 2)
def seg2(x, z, a, b):
    dx, dz = b[0] - a[0], b[1] - a[1]; t = np.clip(((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz), 0, 1)
    return np.hypot(x - a[0] - dx * t, z - a[1] - dz * t)
def path2(x, z, pts): return np.minimum.reduce([seg2(x, z, pts[i], pts[i + 1]) for i in range(len(pts) - 1)])


TABLE = np.random.default_rng(11).random((64, 64, 64)).astype(np.float32)
def nz(p, f, o=0.0):
    """Smooth lattice noise in 0..1 on arrays."""
    q = [np.asarray(p[i]) * f + 17.3 * (i + 1) + o for i in range(3)]; b = [np.floor(x).astype(int) for x in q]; t = [x - y for x, y in zip(q, b)]; t = [x * x * (3 - 2 * x) for x in t]; r = 0
    for i in (0, 1):
        for j in (0, 1):
            for k in (0, 1): r = r + TABLE[(b[0] + i) % 64, (b[1] + j) % 64, (b[2] + k) % 64] * (t[0] if i else 1 - t[0]) * (t[1] if j else 1 - t[1]) * (t[2] if k else 1 - t[2])
    return r
def fbm(p, f, o=0.0): return (nz(p, f, o) + .5 * nz(p, f * 2.1, o + 5) + .25 * nz(p, f * 4.3, o + 9) + .125 * nz(p, f * 8.9, o + 2)) / 1.875
def ss(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)


def sculpt(fn, lo, hi, h, mat, loc=(0, 0, 0), paint=None):
    ax = [np.arange(lo[i], hi[i] + h, h, dtype=np.float32) for i in range(3)]
    p = np.meshgrid(*ax, indexing='ij'); d = np.clip(fn(p), -3 * h, 3 * h).astype(np.float32)
    d[[0, -1]] = 3 * h; d[:, [0, -1]] = 3 * h; d[:, :, [0, -1]] = 3 * h
    g = openvdb.FloatGrid(3 * h); g.copyFromArray(d); g.transform = openvdb.createLinearTransform(voxelSize=h)
    v, q = g.convertToQuads(); v = v + np.array(lo)
    me = bpy.data.meshes.new('s'); me.from_pydata(v.tolist(), [], q.tolist()); me.materials.append(mat)
    me.polygons.foreach_set('use_smooth', np.ones(len(me.polygons), bool)); me.update()
    if paint:
        c = np.zeros((len(v), 4), np.float32)
        for color, amount in paint(v.T):
            a = np.clip(amount, 0, 1)[:, None]; c[:, :3] = c[:, :3] * (1 - a) + np.array(c4(color)[:3]) * a if c.any() else np.array(c4(color)[:3]); c[:, 3:] = 1 - (1 - c[:, 3:]) * (1 - a)
        me.attributes.new('tint', 'FLOAT_COLOR', 'POINT').data.foreach_set('color', c.ravel())
    o = bpy.data.objects.new('s', me); bpy.context.scene.collection.objects.link(o); o.location = loc; o.parent = kit._parent
    return o


def face(p, jaw=1.0, cheek=1.0, brow=0.0, nose=1.0, lips=1.0, smile=0.0, shut=0.0, ears=0):
    """Idealised carved face, as on a figurehead; looks towards -Y, chin at z=-1.15."""
    x, y, z = p; ax = np.abs(x); s = (ax, y, z)
    d = ell(p, (0, .16, .28), (.77, .95, .9))
    d = smin(d, ell(p, (0, -.12, -.32), (.57 * jaw, .62, .74)), .28)
    d = smin(d, ell(p, (0, -.58, -.93), (.19 * jaw, .17, .16)), .26)
    d = smin(d, ell(s, (.40, -.50, -.10), (.2 * cheek, .17, .13)), .2)
    d = smin(d, cap(s, (.09, -.80, .20 - brow), (.50, -.60, .30 + brow), .05), .13)
    d = smax(d, -ell(s, (.29, -.90, .07), (.2, .17, .115)), .11)
    d = smin(d, ell(s, (.29, -.64, .06), (.175, .13, .115)), .03)
    d = smin(d, cap(p, (0, -.79, .20), (0, -.99 - .03 * nose, -.20), .052, .078), .09)
    d = smin(d, ell(s, (.078, -.90, -.215), (.06, .08, .05)), .05)
    if lips:
        d = smin(d, ell(s, (.075, -.765, -.435), (.125, .07, .042 * lips)), .05)
        d = smin(d, ell(p, (0, -.755, -.525), (.14, .08, .055 * lips)), .05)
        d = d + .045 * bump((z + .475) - .02 * bump(ax, .07) - (.12 + smile * 2.6) * ax * ax, .013) * (y < -.4) * np.clip((.21 + smile * .5 - ax) / .05, 0, 1)
    if smile: d = d + .03 * bump(np.hypot(ax - .235 - smile * .2, z + .43 - smile * .14), .035) * (y < -.4); d = smin(d, ell(s, (.36, -.56, -.2), (.13, .12, .11)), .12)
    if shut: d = d + shut * .03 * bump(z - .02 + 1.6 * (.29 - .29 + (ax - .29) ** 2 * -1) , .012) * (np.abs(ax - .29) < .165) * (y < -.4); d = d + .012 * bump(z - .165 + 1.8 * (ax - .29) ** 2, .014) * (np.abs(ax - .29) < .17) * (y < -.4)
    if ears:
        e = smax(ell(s, (.80, .16, -.02), (.07, .15, .23)), -ell(s, (.89, .12, .0), (.07, .08, .14)), .03); d = smin(d, e, .04)
    return d


def almond(p, ex=.29, ez=.07, w=.17, h=.055, slant=.12):
    ax = np.abs(p[0]) - ex; z = p[2] - ez; c, s = math.cos(slant), math.sin(slant)
    u, v = ax * c + z * s, -ax * s + z * c; R = (w * w + h * h) / (2 * h); return np.hypot(u, np.abs(v) + R - h) - R


def mask(mat, eyes=dict(), back=.05, engrave=None, h=.0125, thick=.05, bottom=None, paint=None, crust=None, **kw):
    """Hollow mask with cut eyes, over a black head."""
    def fn(p):
        d = face(p, **kw); e = almond(p, **eyes); front = p[1] < -.3
        d = d - .022 * bump(e - .02, .028) * front
        if engrave: d = d + engrave(p) * front
        if crust: d = d - crust(p)
        sh = smax(d, -(d + thick), .012); sh = smax(sh, p[1] - back - .25 * p[2], .02)
        if bottom is not None: sh = smax(sh, bottom(p), .02)
        return smax(sh, np.where(p[1] < 0, -e, 1), .012)
    return sculpt(fn, (-.95, -1.25, -1.3), (.95, .45, 1.3), h, mat, paint=paint)


def inner_head(mat): return sculpt(lambda p: face(p, lips=0) + .062, (-.95, -1.25, -1.3), (.95, 1.25, 1.3), .03, mat)


def eyes(color, strength=3, look=0.0, ex=.29, ez=.065, r=.052):
    black = mat('eyeball', '#050405', rough=.05)
    for s in (-1, 1):
        ball(.15, (s * ex, -.605, ez), black, sub=4); ball(r, (s * ex + look, -.735, ez), kit.glow('iris' + color, color, strength), (1, .4, 1), 3)


def real_eyes(iris, look=0.0, r=.062, z=.07, y=-.618):
    black = mat('eyeball', '#050405', rough=.05); wh = mat('white', '#c9bdb2', '#7a4a3e', rough=.12, coat=1)
    for s in (-1, 1):
        q = Vector((look + s * .02, -1, 0)).normalized(); c = Vector((s * .29, y, z)); ball(.155, tuple(c), wh, sub=4)
        for k, m in ((r, mat('iris' + iris, iris, rough=.08, coat=1)), (r * .52, black)):
            o = ball(k, tuple(c + q * (.155 - .012 + (.008 if k < r else 0))), m, (1, .32, 1), 3); o.rotation_euler = (0, 0, look)


def bust(p, w=1.35, neck=.33):
    x, y, z = p; d = cap(p, (0, .12, -1.0), (0, .22, -1.9), neck, neck * 1.15); s = (np.abs(x), y, z)
    d = smin(d, cap(s, (.25, .28, -1.95), (w, .3, -2.32), .3, .34), .35)
    d = smin(d, cap(s, (w, .3, -2.4), (w + .22, .1, -4.6), .36, .34), .12); d = smin(d, cap(s, (.1, .3, -1.35), (w * .8, .34, -2.12), .22, .22), .3)
    return smin(d, ell(p, (0, .2, -3.4), (w * .98, .78, 1.6)), .4)


# ---- materials ----------------------------------------------------------------

def mat(name, color, dark=None, edge=None, metal=0.0, rough=.5, sss=0.0, sheen=0.0, sheen_col='#ffffff', grain=0.0, gscale=14,
        weave=0.0, crack=0.0, crack_col='#120608', crack_glow=0.0, coat=0.0, spec=.5, patina=None, trans=0.0, tint=False, film=0):
    if name in kit.MATS: return kit.MATS[name]
    m = bpy.data.materials.new(name); m.use_nodes = True; n = N(m); b = next(x for x in m.node_tree.nodes if x.type == 'BSDF_PRINCIPLED')
    tc = n.new('ShaderNodeTexCoord'); co = tc.outputs['Object']; geo = n.new('ShaderNodeNewGeometry'); pt = geo.outputs['Pointiness']
    big, fine = n.noise(co, 2.2, 7, .65), n.noise(co, gscale, 8, .7); col = c4(color); height = n.math('MULTIPLY', fine, grain)
    if dark:
        col = n.mix(n.math('MULTIPLY', n.ramp(big, .42, .72), .6), col, c4(dark))
        col = n.mix(n.math('SUBTRACT', 1.0, n.ramp(n.math('ADD', pt, n.math('MULTIPLY', fine, .03)), .42, .515)), col, c4(dark))
    if tint: at = n.new('ShaderNodeAttribute', attribute_name='tint'); col = n.mix(at.outputs['Alpha'], col, at.outputs['Color'])
    if film: b.inputs['Thin Film Thickness'].default_value = film; b.inputs['Thin Film IOR'].default_value = 1.6
    r = n.math('ADD', rough - .1, n.math('MULTIPLY', fine, .22), True); met = metal
    if patina:
        k = n.math('MULTIPLY', n.ramp(n.math('SUBTRACT', big, n.math('MULTIPLY', n.math('SUBTRACT', pt, .5), 5)), .5, .66), .8); col = n.mix(k, col, c4(patina)); met = n.math('MULTIPLY', n.math('SUBTRACT', 1.0, k), metal)
    if edge: col = n.mix(n.math('MULTIPLY', n.ramp(n.math('ADD', pt, n.math('MULTIPLY', n.math('SUBTRACT', fine, .5), .06)), .515, .57), .85), col, c4(edge))
    if crack:
        wv = n.new('ShaderNodeVectorMath', operation='MULTIPLY_ADD'); nt = n.new('ShaderNodeTexNoise'); n.link(co, nt.inputs['Vector']); nt.inputs['Scale'].default_value = 3
        n.link(nt.outputs[1], wv.inputs[0]); wv.inputs[1].default_value = (.35, .35, .35); n.link(co, wv.inputs[2])
        v = n.new('ShaderNodeTexVoronoi', feature='DISTANCE_TO_EDGE'); n.link(wv.outputs[0], v.inputs['Vector']); v.inputs['Scale'].default_value = 1.9
        k = n.math('MULTIPLY', n.math('SUBTRACT', 1.0, n.ramp(v.outputs[0], .0, .022)), n.math('MULTIPLY', n.ramp(big, .40, .56), crack)); col = n.mix(k, col, c4(crack_col)); height = n.math('SUBTRACT', height, n.math('MULTIPLY', k, 1.5))
        if crack_glow: b.inputs['Emission Color'].default_value = c4(crack_col); n.link(n.math('MULTIPLY', k, crack_glow), b.inputs['Emission Strength'])
    if weave:
        for ax in (0, 2):
            sp = n.new('ShaderNodeSeparateXYZ'); n.link(co, sp.inputs[0]); height = n.math('ADD', height, n.math('MULTIPLY', n.math('SINE', n.math('MULTIPLY', sp.outputs[ax], 420)), weave * .35))
    n.put(b.inputs['Base Color'], col); n.put(b.inputs['Metallic'], met); n.put(b.inputs['Roughness'], r)
    b.inputs['Specular IOR Level'].default_value = spec; b.inputs['Coat Weight'].default_value = coat; b.inputs['Coat Roughness'].default_value = .12
    if sss: b.inputs['Subsurface Weight'].default_value = sss; b.inputs['Subsurface Radius'].default_value = (.9, .55, .45); b.inputs['Subsurface Scale'].default_value = .14
    if sheen: b.inputs['Sheen Weight'].default_value = sheen; b.inputs['Sheen Tint'].default_value = c4(sheen_col); b.inputs['Sheen Roughness'].default_value = .35
    if trans: b.inputs['Transmission Weight'].default_value = trans
    bp = n.new('ShaderNodeBump'); bp.inputs['Strength'].default_value = .55; bp.inputs['Distance'].default_value = .03; n.put(bp.inputs['Height'], height); n.link(bp.outputs[0], b.inputs['Normal'])
    kit.MATS[name] = m; return m


BONE = lambda: mat('Bone', '#d8c6a4', '#3d2716', '#fff2d6', rough=.42, sss=.25, grain=.5, crack=.8, crack_col='#20110a')
SALT = lambda: mat('Salt', '#efe9e4', '#8d7f86', '#ffffff', rough=.36, sss=.45, grain=1.0, gscale=26, crack=1.0, crack_col='#7a0510', crack_glow=1.2, coat=.25)
BRASS = lambda: mat('Brass', '#b07a2c', '#2a1507', '#ffd98a', metal=1, rough=.3, grain=.25, patina='#1f3a34')
GOLD = lambda: mat('Gold', '#d99a35', '#4a2106', '#ffe6a0', metal=1, rough=.22, grain=.12)
IRON = lambda: mat('Iron', '#5b5a60', '#120e10', '#c9c4bf', metal=1, rough=.38, grain=.6, patina='#3b170b')
COPPER = lambda: mat('Copper', '#8e4a28', '#180a06', '#f0a878', metal=1, rough=.33, grain=.45, patina='#27312e')
BLACK = lambda: mat('Black', '#060507', rough=.9, spec=.1)
VELVET = lambda c, s, name: mat(name, c, rough=.85, sheen=.9, sheen_col=s, grain=.35, gscale=9, weave=.05, spec=.25)
SILK = lambda c, name: mat(name, c, rough=.32, sheen=.3, grain=.15, weave=.05, spec=.7)
ROPE = lambda: mat('Rope', '#8f7550', '#2c1c10', '#d9c296', rough=.85, grain=1.0, gscale=40)
LEATHER = lambda: mat('Leather', '#2a1a14', '#080405', '#7a5640', rough=.42, grain=.9, gscale=30, coat=.2)


# ---- costume parts --------------------------------------------------------------

def surface(fn, na, nb, m, solid=.03, subd=1, close=False):
    bm = bmesh.new(); g = [[bm.verts.new(fn(i / na, j / nb)) for j in range(nb + 1)] for i in range(na if close else na + 1)]
    for i in range(na):
        for j in range(nb): bm.faces.new((g[i][j], g[(i + 1) % len(g)][j], g[(i + 1) % len(g)][j + 1], g[i][j + 1]))
    return finish(bm, m, smooth=True, solid=solid, subd=subd)


def veil(m, colliders, R=.98, top=1.34, drop=3.6, y0=-.45, y1=.95, flare=.46, frames=30, res=.055, folds=.075, freq=13, solid=.014, pin=.3, seed=0, sweep=0.0, pin_y=-9):
    """Real draped cloth: gathered curtain laid over the head, then left to fall on the shoulders."""
    arc = R * math.pi / 2; nu = int(2 * (arc + drop) / res); nv = int((y1 - y0) * 1.5 / res); bm = bmesh.new(); pins = []; g = []
    for i in range(nu + 1):
        u = (i / nu * 2 - 1) * (arc + drop); s = abs(u); row = []
        for j in range(nv + 1):
            q = j / nv; v = y0 + (y1 - y0) * q; k = max(0, s - arc); f = min(1, s / arc) ** 2
            x = R * math.sin(min(s, arc) / R) + flare * k * (1 + .2 * noise.noise(Vector((q * 3, seed, 0)))) + folds * f * math.sin(q * freq * 2 * math.pi / 2 + 2 * noise.noise(Vector((q * 4, k * .4, seed + (u > 0) * 7))))
            z = top - R + R * math.cos(min(s, arc) / R) - k * .95
            row.append(bm.verts.new((math.copysign(x, u), v + sweep * f * (1 - q) + .02 * noise.noise(Vector((u * 2, q * 6, seed))), z)))
            if s < pin and v > pin_y: pins.append(i * (nv + 1) + j)
        g.append(row)
    for i in range(nu):
        for j in range(nv): bm.faces.new((g[i][j], g[i + 1][j], g[i + 1][j + 1], g[i][j + 1]))
    o = finish(bm, m, smooth=True); o.parent = None
    for c in colliders:
        c.modifiers.new('c', 'COLLISION'); c.collision.thickness_outer = .02; c.collision.cloth_friction = 15
    vg = o.vertex_groups.new(name='pin'); vg.add(pins, 1, 'REPLACE')
    md = o.modifiers.new('cl', 'CLOTH'); s = md.settings; s.quality = 6; s.mass = .3; s.tension_stiffness = s.compression_stiffness = 20; s.bending_stiffness = .3; s.air_damping = 2; s.vertex_group_mass = 'pin'
    md.collision_settings.distance_min = .025; md.collision_settings.collision_quality = 3; md.point_cache.frame_end = frames
    sc = bpy.context.scene
    for f in range(1, frames + 1): sc.frame_set(f)
    dg = bpy.context.evaluated_depsgraph_get(); me = bpy.data.meshes.new_from_object(o.evaluated_get(dg)); o.modifiers.clear(); o.data = me
    for c in colliders: c.modifiers.remove(c.modifiers['c'])
    k = o.modifiers.new('s', 'SOLIDIFY'); k.thickness = solid; u = o.modifiers.new('u', 'SUBSURF'); u.levels = u.render_levels = 1
    return o


def strands(paths, r, mel, red, rough=.28, tint='#ffffff', name=None):
    """Real hair curves. `paths`: array (strands, points, 3)."""
    a = np.asarray(paths, np.float32); n, k, _ = a.shape; hc = bpy.data.hair_curves.new('hair'); hc.add_curves([k] * n); hc.attributes['position'].data.foreach_set('vector', a.ravel())
    w = np.tile(r * (1 - .75 * np.linspace(0, 1, k) ** 2), n).astype(np.float32); hc.attributes.new('radius', 'FLOAT', 'POINT').data.foreach_set('value', w)
    m = bpy.data.materials.new('strand'); m.use_nodes = True; nn = N(m); m.node_tree.nodes.clear(); out = nn.new('ShaderNodeOutputMaterial'); h = nn.new('ShaderNodeBsdfHairPrincipled'); h.parametrization = 'MELANIN'; nn.link(h.outputs[0], out.inputs[0])
    for key, v in (('Melanin', mel), ('Melanin Redness', red), ('Roughness', rough), ('Radial Roughness', .35), ('Random Color', .35), ('Random Roughness', .2), ('Tint', c4(tint))):
        if key in h.inputs: h.inputs[key].default_value = v
    hc.materials.append(m); o = bpy.data.objects.new('hair', hc); bpy.context.scene.collection.objects.link(o); o.parent = kit._parent; return o


def hose(pts, r, m, r_end=None): return tube(pts, r, m, r_end)


def braid(path, r, m, turns=7, strands=3):
    """Rope or braid along a polyline."""
    P = [Vector(p) for p in path]; L = 90
    def at(t): f = t * (len(P) - 1); i = min(int(f), len(P) - 2); q = f - i; a = P[max(i - 1, 0)]; b = P[i]; c = P[i + 1]; d = P[min(i + 2, len(P) - 1)]; return .5 * ((2 * b) + (c - a) * q + (2 * a - 5 * b + 4 * c - d) * q * q + (3 * b - a - 3 * c + d) * q ** 3)
    for s in range(strands):
        pts = []
        for i in range(L + 1):
            t = i / L; d = (at(min(1, t + .01)) - at(max(0, t - .01))).normalized(); u = d.cross(Vector((0, 1, .01))).normalized(); v = d.cross(u); a = turns * 2 * math.pi * t + s * 2 * math.pi / strands
            pts.append(at(t) + (u * math.cos(a) + v * math.sin(a)) * r * .62)
        tube(pts, r * .62, m)


def crystal(base, tip, w, m, sides=6):
    a, b = Vector(base), Vector(tip); d = b - a; L = d.length; q = d.to_track_quat('Z', 'Y').to_euler()
    bm = bmesh.new(); lo = [bm.verts.new((w * math.cos(k * 2 * math.pi / sides), w * math.sin(k * 2 * math.pi / sides), 0)) for k in range(sides)]
    hi = [bm.verts.new((w * .82 * math.cos(k * 2 * math.pi / sides), w * .82 * math.sin(k * 2 * math.pi / sides), L * (.74 + .05 * math.sin(k * 2.4)))) for k in range(sides)]; t = bm.verts.new((w * .15, 0, L))
    for k in range(sides): bm.faces.new((lo[k], lo[(k + 1) % sides], hi[(k + 1) % sides], hi[k])); bm.faces.new((hi[k], hi[(k + 1) % sides], t))
    return finish(bm, m, tuple(a), tuple(q), .006)


# ---- stage ------------------------------------------------------------------------

def area(loc, target, size, power, color):
    l = bpy.data.lights.new('a', 'AREA'); l.energy = power; l.size = size; l.color = c4(color)[:3]; o = bpy.data.objects.new('a', l); bpy.context.scene.collection.objects.link(o)
    o.location = loc; o.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler(); return o


def point(loc, power, color, r=.1):
    l = bpy.data.lights.new('p', 'POINT'); l.energy = power; l.shadow_soft_size = r; l.color = c4(color)[:3]; o = bpy.data.objects.new('p', l); bpy.context.scene.collection.objects.link(o); o.location = loc; return o


def camera(loc, target, lens, focus=None, fstop=2.0):
    c = bpy.data.cameras.new('c'); o = bpy.data.objects.new('c', c); bpy.context.scene.collection.objects.link(o); bpy.context.scene.camera = o
    o.location = loc; o.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler(); c.lens = lens
    if focus: c.dof.use_dof = True; c.dof.focus_distance = (Vector(focus) - Vector(loc)).length; c.dof.aperture_fstop = fstop
    return o


def haze_wall(y, w, h, z, deep, mid, hot, cx=0.0, cz=0.0, rad=3.0, power=1.0):
    """Painted backdrop: glow, smoke, darkness at the edges."""
    m = bpy.data.materials.new('haze'); m.use_nodes = True; n = N(m); m.node_tree.nodes.clear(); out = n.new('ShaderNodeOutputMaterial'); e = n.new('ShaderNodeEmission'); g = n.new('ShaderNodeNewGeometry'); n.link(e.outputs[0], out.inputs[0])
    s = n.new('ShaderNodeSeparateXYZ'); n.link(g.outputs['Position'], s.inputs[0]); x = n.math('SUBTRACT', s.outputs[0], cx); zz = n.math('SUBTRACT', s.outputs[2], cz)
    smoke = n.noise(g.outputs['Position'], 1.6 / rad, 8, .6); d = n.math('SQRT', n.math('ADD', n.math('MULTIPLY', x, x), n.math('MULTIPLY', zz, zz))); d = n.math('ADD', n.math('DIVIDE', d, rad), n.math('MULTIPLY', n.math('SUBTRACT', smoke, .5), 1.3))
    f = n.math('SUBTRACT', 1.0, n.ramp(d, .05, 1.35)); col = n.mix(n.ramp(f, .0, .55), c4(deep), c4(mid)); col = n.mix(n.ramp(f, .5, 1.0), col, c4(hot)); n.put(e.inputs[0], col); e.inputs[1].default_value = power
    bm = bmesh.new(); bm.faces.new([bm.verts.new(q) for q in ((-w / 2, 0, -h / 2), (w / 2, 0, -h / 2), (w / 2, 0, h / 2), (-w / 2, 0, h / 2))]); o = finish(bm, m, (0, y, z)); o.visible_shadow = False; return o


def flat(name, color, power=1.0):
    if name not in kit.MATS:
        m = bpy.data.materials.new(name); m.use_nodes = True; n = N(m); m.node_tree.nodes.clear(); out = n.new('ShaderNodeOutputMaterial'); e = n.new('ShaderNodeEmission'); n.link(e.outputs[0], out.inputs[0]); e.inputs[0].default_value = c4(color); e.inputs[1].default_value = power; kit.MATS[name] = m
    return kit.MATS[name]


def nave(y, color, w=5.2, h=9, z=-5, n=1, step=4):
    """Gothic arches fading in the haze."""
    for k in range(n):
        m = flat('nave%d%s' % (k, color[k]), color[k])
        for i in range(-3, 4):
            o = arch_profile(w, h); c = [(x * .8, q * .93) for x, q in o]
            bm = bmesh.new(); a = [bm.verts.new((x, 0, q)) for x, q in o]; b = [bm.verts.new((x, 0, q)) for x, q in c]
            for j in range(1, len(o)): bm.faces.new((a[j], a[(j + 1) % len(o)], b[(j + 1) % len(o)], b[j]))
            finish(bm, m, (i * w * .97, y + k * step, z))


def dust(n, seed, color, box3, r=.012, power=4):
    R = random.Random(seed); m = kit.glow('dust' + color, color, power)
    for _ in range(n): ball(r * R.uniform(.4, 1.6), tuple(R.uniform(*b) for b in box3), m, sub=1)


# ---- cast --------------------------------------------------------------------------

def jar(loc, h, r, color, power=1.6):
    """Preserving jar lit from below; something is kept in it."""
    x, y, z = loc; key = 'jar' + color
    if key not in kit.MATS:
        m = bpy.data.materials.new(key); m.use_nodes = True; n = N(m); m.node_tree.nodes.clear(); out = n.new('ShaderNodeOutputMaterial'); e = n.new('ShaderNodeEmission'); g = n.new('ShaderNodeTexCoord'); n.link(e.outputs[0], out.inputs[0]); q = n.new('ShaderNodeSeparateXYZ'); n.link(g.outputs['Generated'], q.inputs[0])
        k = n.math('ADD', q.outputs[2], n.math('MULTIPLY', n.math('SUBTRACT', n.noise(g.outputs['Object'], 3.5, 5), .5), .9)); n.put(e.inputs[0], n.mix(n.ramp(k, .0, .75), c4(color), c4('#1a0403'))); edge = n.new('ShaderNodeLayerWeight'); n.put(e.inputs[1], n.math('MULTIPLY', n.math('SUBTRACT', 1.15, edge.outputs['Facing']), power)); kit.MATS[key] = m
    cyl(r, r * .96, h, loc, kit.MATS[key], seg=32, bevel=.06); cyl(r * .8, r * .8, h * .12, (x, y, z + h), flat('lid', '#160907'), seg=24); cyl(r * .9, r * .9, .05, (x, y, z), flat('hotbase' + color, color, power * 1.8), seg=24)


def saumure(mood):
    """Dean of the watch-mothers: salt-cracked face with a cook's smile, whale-rib fan, tarred rope collar, five wedding rings on a nail."""
    haze_wall(12, 60, 40, 0, '#0a0202', '#4a0d0a', '#b8431c', -.6, -2.2, 6.5, .8)
    for i, (x, h, r, c) in enumerate([(-3.3, 1.5, .5, '#c0290f'), (-2.1, 1.1, .42, '#d8641a'), (2.0, 1.4, .45, '#c0290f'), (3.1, 1.0, .5, '#e07a1c'), (-3.0, 1.2, .45, '#d8641a'), (2.7, 1.5, .5, '#a81c10')]):
        z = -2.3 if i < 4 else .35; jar((x, 5.2, z), h, r, c, .8); 
    for z in (-2.42, .23): box((14, .8, .1), (0, 5.2, z), flat('shelf', '#0c0303'))
    head = group('head'); skin = mat('SaltSkin', '#c39a80', '#3a1812', '#fff4e6', rough=.4, sss=.3, grain=.6, crack=.9, crack_col='#1c0806', tint=True)
    wr = lambda p: .016 * bump(path2(np.abs(p[0]), p[2], [(.2, -.2), (.34, -.36), (.38, -.6)]), .02) + .010 * bump(path2(np.abs(p[0]), p[2], [(0, .5), (.3, .53), (.55, .43)]), .014) + .010 * bump(path2(np.abs(p[0]), p[2], [(0, .64), (.3, .67), (.5, .6)]), .014) + .012 * bump(path2(np.abs(p[0]), p[2], [(.5, .1), (.66, .2)]), .013) + .012 * bump(path2(np.abs(p[0]), p[2], [(.5, .05), (.68, .06)]), .013)
    crust = lambda p: .035 * ss(.52, .66, fbm(p, 2.6)) * ss(.1, .5, np.abs(p[0]) + .55 * p[2])
    pa = lambda v: [('#f3ece6', ss(.50, .60, fbm(v, 2.6)) * ss(.05, .45, np.abs(v[0]) + .55 * v[2])), ('#6e1512', .8 * ss(.05, .0, np.abs(v[2] + .478) - .045 - .9 * v[0] ** 2 * 0) * ss(.21, .13, np.abs(v[0])) * (v[1] < -.7))]
    mask(skin, dict(w=.17, h=.034, slant=-.10), engrave=wr, crust=crust, paint=pa, jaw=1.16, cheek=1.25, brow=.02, smile={'froid': -.05, 'rire': .27}.get(mood, .16)); inner_head(BLACK()); real_eyes('#7a3a14', .22)
    for i in range(-7, 8):
        a = i * .205; L = 2.0 - .05 * abs(i); f = lambda r, y: (math.sin(a) * r, y, .25 + math.cos(a) * r)
        hose([f(.72, .15), f(1.25, .55), f(1.75, .5), f(L + .15, .18)], .085, BONE(), .012); ball(.075, f(.83, .10), BRASS(), sub=3)
    head.rotation_euler = (.0, .05, -.30); kit._parent = None
    b = sculpt(lambda p: bust(p, 1.45, .42), (-2.2, -1, -4.6), (2.2, 1.4, -.8), .04, LEATHER())
    cap0 = sculpt(lambda p: face(p, lips=0) - .10, (-1.1, -1.35, -1.3), (1.1, 1.4, 1.4), .05, BLACK()); cap0.rotation_euler = head.rotation_euler
    veil(mat('Veil', '#0d0405', rough=.42, sheen=.5, sheen_col='#c8503a', grain=.25, weave=.04, spec=.6), [cap0, b], drop=2.9); cap0.hide_render = True
    tar = mat('Tar', '#17100e', '#050303', '#6b5040', rough=.4, grain=.8, gscale=40, coat=.3)
    for k in range(6):  # collar of tarred rope
        R = .52 + .115 * k; z = -1.16 - .14 * k; braid([(R * 1.08 * math.sin(t * math.pi / 8), .1 - R * math.cos(t * math.pi / 8) * .95, z + .10 * math.cos(t * math.pi / 8 + math.pi)) for t in range(-10, 11)], .10, tar, 15 + k, 3)
    hose([(-.62, -.72, -1.8), (-.22, -1.0, -2.25), (.0, -1.04, -2.40)], .018, ROPE()); hose([(.62, -.72, -1.8), (.22, -1.0, -2.25), (.0, -1.04, -2.40)], .018, ROPE())
    cyl(.035, .012, .85, (0, -1.05, -2.40), IRON(), (math.pi, 0, 0), 8, .004); cyl(.085, .085, .04, (0, -1.05, -2.40), IRON(), seg=8)
    for k in range(5): ring(.125, .026, (.015 * (-1) ** k, -1.07, -2.52 - .085 * k), GOLD(), (.25 * (-1) ** k, .35 * (-1) ** (k // 2), 0))
    area((-3.6, -4.4, 3.2), (0, -.5, -.2), 1.4, 300, '#ffdcb4'); area((3.4, 2.6, 1.8), (0, 0, 0), 1.2, 480, '#ff5a2c'); area((.8, -3.6, -4.6), (0, -.4, -.6), 1.6, 120, '#ff2a12'); area((-3.0, 3.0, 2.6), (0, 0, .6), 1, 300, '#ffb890')
    camera((.25, -13.5, -.1), (.05, 0, -.56), 84, (0, -.8, 0), 1.0)


def lantern_jar(loc, color, power, s=1.0):
    x, y, z = loc; ball(.2 * s, loc, kit.glow('jar' + color, color, 2.6), (1, 1, 1.25)); ring(.17 * s, .03 * s, (x, y, z + .24 * s), BRASS()); ring(.17 * s, .03 * s, (x, y, z - .24 * s), BRASS())
    for k in range(6): a = k * math.pi / 3; hose([(x + .16 * s * math.cos(a), y + .16 * s * math.sin(a), z - .25 * s), (x + .25 * s * math.cos(a), y + .25 * s * math.sin(a), z), (x + .16 * s * math.cos(a), y + .16 * s * math.sin(a), z + .25 * s)], .014 * s, BRASS())
    ring(.09 * s, .016 * s, (x, y, z + .4 * s), BRASS(), (math.pi / 2, 0, 0)); point((x, y - .4, z + .35), power, color, .15)


def clay(mood):
    m = mat('Clay', '#c9b9a6', '#5b4a40', '#ffffff', rough=.45)
    for x, r in ((-1.1, 0), (1.1, .75)):
        kit._parent = None; g = group('g', (x, 0, 0)); mask(m); inner_head(BLACK()); eyes('#7dffd0', 5); g.rotation_euler = (0, 0, r)
    kit._parent = None; area((-3.6, -4.2, 3.4), (0, -.5, -.1), 1.6, 330, '#ffffff'); area((3.4, 2.6, 2.2), (0, 0, 0), 1.2, 320, '#99bbff'); area((3, -5, 0), (0, 0, 0), 3, 30, '#ffffff')
    camera((0, -13.5, 0), (0, 0, 0), 100)


def fist(R, m, cuff=None):
    """Gloved hand closed on a pole along Z (local space)."""
    def fn(p):
        d = ell(p, (R + .10, .02, 0), (.13, .17, .25))
        for k, z in enumerate((.19, .065, -.06, -.18)):
            r = .068 - .004 * abs(k - 1); q = R + r * .9; A = [math.radians(a) for a in (-15, -65, -120, -175)]
            for a, b in zip(A, A[1:]): d = smin(d, cap(p, (q * math.cos(a) + .02, q * math.sin(a), z), (q * math.cos(b) + .02, q * math.sin(b), z), r, r * .95), .022)
        d = smin(d, cap(p, (R + .1, .12, .12), (.0, R + .09, .20), .075, .06), .04); return smin(d, cap(p, (R + .12, .08, -.12), (R + .30, .14, -.36), .13, .15), .08)
    return sculpt(fn, (-.45, -.5, -.8), (.9, .6, .5), .014, m)


def cilice(mood):
    """Polite executioner: bald porcelain head, downcast lids, blushing; starched collar, white gloves, an axe carried like an umbrella."""
    haze_wall(9, 60, 40, 0, '#080603', '#4d3510', '#d9a03a', -.5, .6, 5.5, .8); nave(6.8, ['#130c04', '#2b1d08'], n=2, step=1.4)
    head = group('head'); skin = mat('Porcelain', '#e6d8cb', '#8a6a58', None, rough=.30, sss=.5, grain=.12, tint=True, coat=.5)
    pa = lambda v: [('#c0302a', .62 * np.exp(-(((np.abs(v[0]) - .40) / .17) ** 2 + ((v[2] + .16) / .13) ** 2)) * (v[1] < -.2)), ('#5c2a30', .55 * np.exp(-(((np.abs(v[0]) - .29) / .15) ** 2 + ((v[2] - .05) / .07) ** 2)) * (v[1] < -.4)),
        ('#0c0506', bump(v[2] - .02 - 1.6 * (np.abs(v[0]) - .29) ** 2, .013) * (np.abs(np.abs(v[0]) - .29) < .165) * (v[1] < -.4)), ('#8e2226', .85 * ss(.012, -.012, np.abs(v[2] + .478) - .062 + .9 * v[0] ** 2) * ss(.19, .13, np.abs(v[0])) * (v[1] < -.68)), ('#7c5c50', .4 * ss(.25, .5, v[2] - .28 * (-v[1])) * ss(.35, .65, fbm(v, 14)))]
    sculpt(lambda p: face(p, jaw=1.06, cheek=.9, brow=-.05, nose=.6, lips=.85, smile={'froid': -.03, 'rire': .17}.get(mood, .03), shut=1, ears=1), (-1.05, -1.25, -1.3), (1.05, 1.25, 1.3), .0125, skin, paint=pa)
    head.rotation_euler = (.20, .07, .30); kit._parent = None
    sculpt(lambda p: smin(bust(p, 1.62, .4), ell((np.abs(p[0]), p[1], p[2]), (1.15, .25, -2.2), (.75, .55, .55)), .3) + .02 * np.sin(p[0] * 9 + 3 * nz(p, 1.5)) * ss(-2.2, -3.2, p[2]), (-2.6, -1.2, -4.8), (2.6, 1.6, -.8), .035, VELVET('#0b0a0c', '#8f8a86', 'CiliceRobe'))
    rubber = mat('Rubber', '#0a0a0b', rough=.18, coat=.6, spec=.8, grain=.1)
    surface(lambda u, v: ((u - .5) * (1.25 + 1.3 * v), -.80 - .10 * math.cos((u - .5) * 2.6) - .16 * v + .05 * math.sin(u * 14 + 3 * v) * v, -2.18 - 2.3 * v), 40, 24, rubber, .04)
    white = mat('Starch', '#eee7dc', '#b9a994', rough=.55, sss=.1, weave=.06)
    surface(lambda u, v: (lambda a: ((.50 + .22 * (1 - v)) * math.sin(a), .10 - (.50 + .22 * (1 - v)) * math.cos(a), -1.62 + .52 * v + .05 * math.cos(a)))((u - .5) * 6.0), 48, 6, white, .035)
    for s in (-1, 1):  # preaching bands, starched
        surface(lambda u, v: (s * (.03 + .27 * u + .20 * v), -.74 - .13 * math.sin(math.pi * (.2 + .6 * u)) - .10 * v, -1.60 - .62 * v + .10 * u * v), 8, 8, white, .03)
    # the axe: shaft over his left shoulder, blade behind the head
    a, b = Vector((.62, -1.25, -2.95)), Vector((1.62, .55, 1.25)); d = (b - a).normalized(); q = d.to_track_quat('Z', 'Y').to_euler()
    hose([tuple(a - d * .9), tuple(a.lerp(b, .5)), tuple(b + d * .35)], .085, mat('Haft', '#3b1d10', '#120705', '#8c5a34', rough=.35, grain=.6, coat=.4))
    for t in (.62, .66, .70, .98): ring(.10, .03, tuple(a.lerp(b, t)), BRASS(), tuple(q))
    pts = [(-.12, -.42), (-.50, -.60), (-1.15, -1.08), (-1.42, -.55), (-1.52, 0), (-1.42, .55), (-1.15, 1.08), (-.50, .60), (-.12, .42), (.12, .30), (.62, .16), (.78, 0), (.62, -.16), (.12, -.30)]
    bl = plate([(x * 1.0, z * 1.0) for x, z in pts], .10, tuple(b + Vector((0, -.05, -.05))), mat('Blade', '#969aa3', '#7d8088', '#f4f0ea', metal=.6, rough=.30, grain=.15), (0, math.radians(13), math.radians(8)), .035)
    ed = plate([(-1.12, -1.10), (-1.44, -.56), (-1.55, 0), (-1.44, .56), (-1.12, 1.10), (-1.30, .53), (-1.39, 0), (-1.30, -.53)], .05, tuple(b + Vector((0, -.045, -.05))), mat('Edge', '#d9d6d0', metal=1, rough=.16), (0, math.radians(13), math.radians(8)), .01)
    g = fist(.09, mat('Glove', '#f1ece4', '#b5a797', rough=.6, sss=.2, weave=.03)); g.location = a.lerp(b, .17); g.rotation_euler = (q.x, q.y, -.35); g.scale = (-1.35, 1.35, 1.35)
    g2 = fist(.09, kit.MATS['Glove']); g2.location = a.lerp(b, .325); g2.rotation_euler = (q.x, q.y, .2); g2.scale = (1.35,) * 3
    bpy.context.view_layer.update(); W = [tuple(o.matrix_world @ Vector((.36, .15, -.42))) for o in (g, g2)]; E2 = [(-1.5, -.8, -3.75), (1.95, -.5, -3.55)]; S2 = [(-1.7, .1, -2.9), (1.75, .1, -2.7)]
    print('WRIST', W)
    for w, e, h in zip(W, E2, S2):
        w = Vector(w); e = Vector(e); f = w.lerp(e, .10)
        sculpt(lambda p: smin(smax(cap(p, tuple(f), tuple(e), .27, .34), -cap(p, tuple(w + (w - e) * .2), tuple(f.lerp(e, .03)), .2), .03), cap(p, tuple(e), h, .34, .42), .15) + .02 * np.sin(p[0] * 13 + p[2] * 9 + 4 * nz(p, 2)), (-2.6, -2.2, -5), (2.6, 1, -1.8), .045, kit.MATS['CiliceRobe'])
        d2 = (e - w).normalized().to_track_quat('Z', 'Y').to_euler(); cyl(.25, .30, .26, tuple(w.lerp(e, -.02)), white, tuple(d2), 32, .03)
    area((-3.8, -4.4, 3.0), (0, -.5, -.2), 1.8, 300, '#ffe9cc'); area((3.6, 2.2, 2.4), (.2, 0, 0), 1.2, 480, '#ffb74a'); area((3.6, -4, -.6), (0, 0, -.6), 3, 45, '#6f88a8'); area((-3, 3, 2.5), (0, 0, .5), 1, 260, '#ffd58a')
    camera((.1, -13.5, -.1), (.22, 0, -.52), 82, (0, -.8, 0), 1.0)


def tricorne(R, m, trim):
    F = lambda a: (.5 + .5 * math.cos(3 * a)) ** .75  # a=0 points right-front; corners at front and rear sides
    def rim(u, v):
        a = u * 2 * math.pi; f = F(a - math.pi / 2); r = .80 + (R - .80) * v * (1 - .58 * f); return (r * math.cos(a), r * math.sin(a) * 1.08, .02 + 1.02 * f * v ** 1.5 + .16 * v * (1 - f) - .10 * math.sin(v * math.pi) * (1 - f))
    surface(rim, 96, 14, m, .05, 1, True); hose([rim(i / 96, 1.0) for i in range(97)], .038, trim)
    surface(lambda u, v: ((.82 - .16 * v ** 3 - (.66 * max(0, v - .8) / .2)) * math.cos(u * 6.2832), (.86 - .16 * v ** 3 - (.70 * max(0, v - .8) / .2)) * math.sin(u * 6.2832), .02 + .62 * min(v / .8, 1) ** .8 + .05 * max(0, v - .8) * 5), 48, 10, m, .03, 1, True)


def ysolde(mood):
    """Fleet captain: tilted tricorne, black lacquer half-mask, scarred smile, claret coat, one turquoise earring."""
    haze_wall(12, 70, 44, 0, '#02040a', '#122c4a', '#6f9dc0', 1.6, 1.6, 7.0, .8)
    for x, w in ((-3.4, .16), (3.7, .13)):  # masts and rigging in the night
        hose([(x, 7, -6), (x + .1, 7, 9)], w, flat('mast', '#040912')); hose([(x - 3, 7, 3.0), (x + 3, 7, 3.3)], .08, flat('mast', '#040912'))
        for k in range(7): hose([(x + .1, 7, 5.5), (x - 2.6 + k * .8, 7, -5)], .014, flat('mast', '#040912'))
    head = group('head'); skin = mat('Skin', '#d3a68c', '#8a5644', None, rough=.42, sss=.45, grain=.12, tint=True, coat=.12)
    scar = lambda p: path2(p[0], p[2], [(.17, -.455), (.27, -.39), (.40, -.24)])
    pa = lambda v: [('#8e1f28', .9 * ss(.012, -.012, np.abs(v[2] + .478) - .066 + .9 * v[0] ** 2) * ss(.20, .14, np.abs(v[0])) * (v[1] < -.68)), ('#b85a48', .35 * np.exp(-(((np.abs(v[0]) - .45) / .16) ** 2 + ((v[2] + .2) / .15) ** 2)) * (v[1] < -.2)), ('#f0c4b0', .8 * bump(scar(v), .014) * (v[1] < -.4))]
    sculpt(lambda p: face(p, jaw=.98, cheek=1.12, smile={'froid': -.04, 'rire': .17}.get(mood, .06), nose=.8, lips=1.15) + .014 * bump(scar(p), .012) * (p[1] < -.4), (-1, -1.25, -1.3), (1, 1.25, 1.3), .0125, skin, paint=pa)
    lac = mat('Lacquer', '#0d0a0d', '#020202', '#5a4448', rough=.30, coat=.5, spec=.7)
    low = lambda p: -(p[2] + .16 - .12 * ss(.1, .3, np.abs(p[0])) + .20 * ss(.42, .75, np.abs(p[0])) + .10 * bump(p[0], .10))
    A = dict(ez=.07, w=.185, h=.066, slant=.17)
    def hm(p):
        d = face(p, lips=0, cheek=1.12, nose=.8) - .035; e = almond(p, **A); d = d - .02 * bump(e - .022, .02) * (p[1] < -.3) - .018 * bump(low(p) + .03, .018) * (p[1] < .1)
        s = smax(smax(d, -(d + .045), .01), low(p), .02); return smax(smax(s, p[1] + .05, .02), np.where(p[1] < 0, -e, 1), .01)
    sculpt(hm, (-.95, -1.25, -.6), (.95, .3, 1.3), .0125, mat('LacquerT', '#0d0a0d', '#020202', None, rough=.30, coat=.5, spec=.7, tint=True), paint=lambda v: [('#e0a040', ss(.035, .015, np.abs(low(v) + .03)) * (v[1] < -.1)), ('#e0a040', ss(.022, .010, np.abs(almond(v, **A) - .022)) * (v[1] < -.3))])
    real_eyes('#2aa39a', -.36, y=-.655)
    hat = group('hat', (0, .06, .66)); tricorne(1.72, VELVET('#1a060a', '#a03a44', 'Hat'), GOLD()); hat.parent = head; hat.rotation_euler = (-.17, .15, .0)
    kit._parent = head; R = random.Random(4); hair = mat('Hair', '#1c0f0c', rough=.30, spec=.9, coat=.3); streak = mat('Streak', '#d9d3cc', rough=.32, spec=.8)
    G = np.random.default_rng(4); dark, white = [], []; f = np.linspace(0, 1, 26)[None, :]
    for i in range(70):  # heavy waved locks
        s = -1 if i % 2 else 1; t = (i // 2) / 34; L = R.uniform(2.3, 3.3); x0 = s * (.60 + .13 * math.sin(t * 3)); y0 = -.42 + 1.05 * t; am = R.uniform(.09, .17); ph = (i // 6) * 1.1 + R.uniform(-.5, .5); fr = R.uniform(6, 8); wid = R.uniform(.07, .12); out = R.uniform(.15, .46)
        n = 280; u, w = (G.normal(0, .5, (n, 1)) * wid for _ in range(2)); g = 1 - .72 * f ** 2 + .22 * np.sin(f * 9 + ph) * f; l = L * G.uniform(.86, 1.05, (n, 1)); jit = lambda: .012 * np.cumsum(G.normal(0, 1, (n, 26)), 1) * f; mm = np.minimum(1, f * 3)
        x = x0 + s * (.12 * np.sin(np.minimum(1, f * 4) * 1.57) + out * f ** 1.3) + am * mm * np.sin(ph + f * fr) + u * g + jit(); y = y0 - (.42 if i == 3 else .30) * f ** (.5 if i == 3 else 1) + am * mm * np.cos(ph + f * fr) + w * g + jit(); (white if i == 3 else dark).append(np.stack([x, y, .70 - l * f], -1))
    strands(np.concatenate(dark), .0050, .93, .50, .20); strands(np.concatenate(white), .0068, .04, .1)
    tur = mat('Turquoise', '#19b5a8', rough=.12, coat=1); hose([(.84, -.36, -.18), (.85, -.38, -.42)], .012, GOLD()); ball(.095, (.86, -.40, -.56), kit.glow('turq', '#12a79a', .7), (1, 1, 1.45), 3); ring(.05, .014, (.85, -.38, -.41), GOLD(), (1.57, 0, 0))
    head.rotation_euler = (.0, .05, .40); kit._parent = None; stock = mat('Stock', '#0b090c', rough=.35, sheen=.5, spec=.8)
    surface(lambda u, v: (.425 * math.sin(u * 6.2832), .165 - .435 * math.cos(u * 6.2832), -1.62 + .30 * v + .03 * math.sin(v * 9 + 2 * math.sin(u * 6.28))), 48, 8, stock, .05, 1, True); ball(.07, (0, -.31, -1.47), GOLD(), (1, .5, 1.2), 3)
    vneck = lambda v: v[2] + 2.02 + .42 * ss(.34, .0, np.abs(v[0]))
    sculpt(lambda p: bust(p, 1.38, .33) - ss(.03, -.03, vneck(p)) * (.03 + .022 * np.sin(p[0] * 22 + 5 * nz(p, 1.5) + 2 * p[2])), (-2.1, -1.2, -4.6), (2.1, 1.4, -.8), .022, mat('Shirt', '#cc9f86', None, rough=.55, sss=.2, tint=True, grain=.1), paint=lambda v: [('#d9cdbb', ss(.02, -.02, vneck(v)))])
    claret = VELVET('#5a0c18', '#ff7a78', 'Claret')
    V = lambda p: np.abs(p[0]) - .16 - .62 * ss(-3.9, -1.7, p[2])
    sculpt(lambda p: smax(smax(bust(p, 1.44, .5) - .10 + .02 * np.sin(p[0] * 7 + 4 * nz(p, 1.2)) * ss(-2, -3, p[2]), p[2] + 1.72, .05), np.where(p[1] < .1, -V(p), -1), .03), (-2.3, -1.2, -4.8), (2.3, 1.5, -1.2), .035, claret)
    for s in (-1, 1):  # wide revers with gold cord, and the standing collar
        lap = lambda u, v, s=s: (s * (.20 + .60 * (1 - v) + u * (.72 * math.sin(math.pi * min(1, .12 + v * .95)) ** .7)), -.62 - .34 * v - .12 * math.sin(math.pi * u) + .30 * u * (1 - v) + .10 * u, -1.72 - 2.2 * v + .18 * u * (1 - v))
        surface(lap, 12, 24, mat('Revers', '#7c1220', rough=.62, sheen=.6, sheen_col='#ff9a8a'), .05); hose([lap(1, i / 24) for i in range(25)], .026, GOLD())
        for k in range(4): ball(.06, lap(.72, .28 + .17 * k), GOLD(), (1, .5, 1), 3)
    col = lambda u, v: (lambda a: ((.66 + .42 * v ** 1.4) * math.sin(a), .16 - (.60 + .30 * v) * math.cos(a) * (1 if math.cos(a) < 0 else .9), -1.90 + 1.30 * v * (.72 + .28 * -math.cos(a))))(.62 + u * (2 * math.pi - 1.24))
    surface(col, 60, 12, claret, .06); hose([col(i / 60, 1) for i in range(61)], .032, GOLD())
    area((-2.9, -5.4, .9), (0, -.5, -.4), 1.1, 420, '#ffd9b0'); area((3.6, 2.4, 2.4), (0, 0, 0), 1.2, 560, '#79b8ff'); area((3.4, -4, -1.2), (0, 0, -.5), 3, 45, '#2f6fae'); area((-3, 3, 2.8), (0, 0, .5), 1, 280, '#a8d0ff')
    camera((.0, -13.5, -.25), (.05, 0, -.42), 84, (0, -.8, 0), 1.0)


def salt_mask(res=.0125):
    """The Mask: split black figurehead wood under a crust of white salt, one old red run under the left eye."""
    wood = mat('BlackWood', '#1c1310', '#050303', '#5e4030', rough=.42, grain=.9, gscale=18, tint=True, coat=.25, sss=.0)
    split = lambda p: np.minimum(path2(p[0] + .05 * (nz(p, 6) - .5), p[2], [(.20, 1.2), (.12, .75), (.19, .45), (.10, .22)]), path2(p[0] + .05 * (nz(p, 6) - .5), p[2], [(-.72, -.05), (-.50, -.32), (-.44, -.60), (-.30, -.95)]))
    amt = lambda p: ss(.40, .53, fbm(p, 2.3, 3) + .16 * p[2] + .10 * (np.abs(p[0]) - .3) - .05)
    crust = lambda p: amt(p) * (.018 + .055 * fbm(p, 9) * ss(.2, .9, p[2] + .5 * np.abs(p[0])))
    tear = lambda v: np.minimum(path2(v[0], v[2], [(.27, .02), (.285, -.25), (.30, -.62), (.27, -.80)]), path2(v[0], v[2], [(.34, .02), (.35, -.12), (.345, -.36)]))
    pa = lambda v: [('#f4efec', amt(v)), ('#b9a6a4', .5 * amt(v) * ss(.5, .62, fbm(v, 7))), ('#a8060f', ss(.040, .012, tear(v) - .012 * nz(v, 12)) * (v[1] < -.35)), ('#060202', ss(.02, .0, split(v)))]
    grain = lambda p: .05 * bump(split(p), .014) + .006 * np.sin(p[0] * 55 + 26 * fbm(p, 1.3)) * (1 - amt(p)) + (.055 * ss(.035, -.03, np.abs(p[2] + .476) - .034 + 1.3 * p[0] ** 2) * (np.abs(p[0]) < .17))
    return mask(wood, dict(w=.18, h=.066, slant=.10), engrave=grain, crust=crust, paint=pa, h=res, jaw=.96, brow=.01, lips=1.1, back=.12)


def gauze(name, color, glow_col, part=.45):
    m = bpy.data.materials.new(name); m.use_nodes = True; n = N(m); m.node_tree.nodes.clear(); out = n.new('ShaderNodeOutputMaterial'); d = n.new('ShaderNodeBsdfDiffuse'); t = n.new('ShaderNodeBsdfTranslucent'); g = n.new('ShaderNodeBsdfGlossy'); a = n.new('ShaderNodeMixShader'); b = n.new('ShaderNodeMixShader')
    d.inputs[0].default_value = c4(color); t.inputs[0].default_value = c4(glow_col); g.inputs[0].default_value = c4('#fff0e0'); g.inputs[1].default_value = .42; a.inputs[0].default_value = part; b.inputs[0].default_value = .07
    n.link(d.outputs[0], a.inputs[1]); n.link(t.outputs[0], a.inputs[2]); n.link(a.outputs[0], b.inputs[1]); n.link(g.outputs[0], b.inputs[2]); n.link(b.outputs[0], out.inputs[0]); return m


def passeuse(mood):
    """The prophetess alive: a face guessed under a wet white veil, against a red sun. Mood `echo` is the Mask she left."""
    if mood == 'echo': return the_mask(mood)
    haze_wall(9, 60, 40, 0, '#0c0204', '#7a160f', '#f7a04a', .1, .55, 5.2, .95); disc = cyl(2.35, 2.35, .1, (.15, 8, .95), flat('sun', '#ffd9a0', 1.9), (math.pi / 2, 0, 0), 96, 0); disc.visible_shadow = False
    head = group('head'); black = BLACK(); sculpt(lambda p: face(p, brow=.02, nose=1.15), (-.95, -1.25, -1.3), (.95, 1.25, 1.3), .03, black); hd = [o for o in head.children][0]; head.rotation_euler = (-.04, .04, -.30); kit._parent = None
    b = sculpt(lambda p: bust(p, 1.38, .36), (-2.2, -1, -4.8), (2.2, 1.4, -.8), .05, black); bpy.context.view_layer.update()
    veil(gauze('Gauze', '#f0e2d2', '#ffb488', .55), [hd, b], R=.86, top=1.30, drop=2.7, y0=-3.1, y1=.9, flare=.5, frames=60, res=.055, folds=.08, freq=16, solid=.006, pin=.20, pin_y=-.25)
    sculpt(lambda p: smax(bust(p, 1.5, .5) - .10 + .035 * np.sin(np.arctan2(p[0], 1.2 - p[1]) * 40 + 3 * nz(p, 1)) * ss(-1.9, -2.6, p[2]), p[2] + 1.9, .1), (-2.4, -1.4, -4.8), (2.4, 1.6, -1.6), .035, VELVET('#4a060c', '#ff6a50', 'Cope'))
    area((-4.4, -3.0, 1.6), (0, -.7, -.1), .8, 420, '#ffe2cc'); area((2.6, 3.4, 2.4), (0, 0, 0), 1.6, 650, '#ff7a3a'); area((3.4, -4, -1.2), (0, 0, -.5), 3, 34, '#7a6aa8'); area((-2.6, 3.4, 2.4), (0, 0, .2), 1.6, 520, '#ffb070')
    camera((.1, -13.5, -.25), (.0, 0, -.46), 82, (0, -.8, 0), 1.0); dust(70, 5, '#ffd0a0', ((-2.6, 2.6), (-2.5, 1), (-3, 2.8)), .009, 2)


def the_mask(mood):
    haze_wall(9, 60, 40, 0, '#020103', '#15060a', '#4a0c12', 0, .2, 4.0, .55); g = group('mask'); salt_mask(.011)
    void = sculpt(lambda p: face(p, lips=0) + .16, (-.95, -1.25, -1.3), (.95, 1.25, 1.3), .03, BLACK())
    cr = mat('Crystal', '#e9eef2', '#a9b4c4', '#ffffff', rough=.12, sss=.4, coat=.6, trans=.25); R = random.Random(12)
    for i in range(64):  # salt grown into a crown
        a = R.uniform(-1.45, 1.45); L = R.uniform(.35, .8) + .75 * max(0, math.cos(a * 1.3)) ** 2 * R.random(); y = R.uniform(-.30, .18); r0 = .74
        base = (math.sin(a) * r0 * .92, y, .28 + math.cos(a) * r0 * 1.02); d = Vector((math.sin(a + R.uniform(-.22, .22)), R.uniform(-.35, .25), math.cos(a) + .1)).normalized(); crystal(base, tuple(Vector(base) + d * L), R.uniform(.04, .095), cr)
    g.rotation_euler = (.03, 0, 0); g.scale = (1.35,) * 3; kit._parent = None
    cap0 = sculpt(lambda p: ell(p, (0, .55, .2), (1.0, .9, 1.2)), (-1.4, -.7, -1.4), (1.4, 1.7, 1.7), .06, BLACK()); b = sculpt(lambda p: bust(p, 1.6, .5), (-2.3, -1, -4.6), (2.3, 1.4, -.8), .05, BLACK())
    area((-3.0, -4.6, 3.4), (0, -.5, .1), 1.2, 330, '#f4f1ff'); area((3.4, 2.4, 1.6), (0, 0, 0), 1.0, 520, '#ff2a1c'); area((-3.4, 2.6, 1.0), (0, 0, 0), 1.0, 420, '#c9d8ff'); area((1.6, -4, -3.4), (0, 0, -.3), 1.6, 60, '#ff5a40'); area((3.0, -5, .6), (0, 0, -.2), 2, 60, '#ffd8d0')
    b.hide_render = cap0.hide_render = True; camera((0, -13.5, .1), (0, 0, .24), 84, (0, -1.0, 0), 1.2); dust(60, 5, '#fff4ea', ((-2.6, 2.6), (-2.5, 1), (-2.4, 2.8)), .008, 1.5)


def open_hand(m):
    def fn(p):
        d = ell(p, (0, 0, 0), (.27, .30, .10))
        for k in range(4):
            x = -.20 + .135 * k; L = (.40, .47, .45, .34)[k]; d = smin(d, cap(p, (x, -.2, 0), (x * 1.15, -.2 - L * .6, .0), .072, .064), .05); d = smin(d, cap(p, (x * 1.15, -.2 - L * .6, .0), (x * 1.2, -.24 - L, .10), .062, .048), .02)
        d = smin(d, cap(p, (.20, .02, .0), (.44, -.18, .06), .085, .07), .06); d = smin(d, cap(p, (.44, -.18, .06), (.47, -.36, .15), .068, .05), .02); return smin(d, cap(p, (0, .2, -.02), (.0, .75, -.18), .15, .19), .1)
    return sculpt(fn, (-.5, -.9, -.45), (.7, 1.05, .35), .014, m)


def douairiere(mood):
    """The Dowager: a breaking wave of silver hair, nacre fan collar, black pearls, a very small present."""
    haze_wall(10, 70, 44, 0, '#010708', '#0a4a4c', '#58c9bb', -1.0, 1.2, 7.0, .75)
    for x in (-4.4, -2.2, 0, 2.2, 4.4): box((.16, .1, 14), (x, 7.5, -6), flat('mull', '#021012'))
    for z in (-2.6, .4, 3.4): box((14, .1, .13), (0, 7.5, z), flat('mull', '#021012'))
    head = group('head'); powder = mat('Powder', '#e9ddd6', '#8a7078', None, rough=.42, sss=.45, grain=.12, tint=True, coat=.15); L = lambda v: v[1] < -.4
    pa = lambda v: [('#1f7f80', .75 * np.exp(-(((np.abs(v[0]) - .32) / .17) ** 2 + ((v[2] - .13) / .055) ** 2)) * L(v)), ('#c4686a', .4 * np.exp(-(((np.abs(v[0]) - .47) / .14) ** 2 + ((v[2] + .14) / .15) ** 2)) * (v[1] < -.2)), ('#5a0f22', .95 * ss(.012, -.012, np.abs(v[2] + .478) - .060 + 1.0 * v[0] ** 2) * ss(.18, .13, np.abs(v[0])) * (v[1] < -.68)),
        ('#1a1418', .85 * bump(v[2] - .262 - .16 * (np.abs(v[0]) - .1) + .55 * (np.abs(v[0]) - .33) ** 2, .013) * (np.abs(np.abs(v[0]) - .32) < .19) * L(v)), ('#0c0608', ss(.03, .010, np.abs(almond(v, w=.18, h=.040, slant=.16) - .008)) * (v[2] > .06) * L(v)), ('#120a0c', ss(.026, .018, np.hypot(v[0] - .33, v[2] + .33)) * L(v))]
    mask(powder, dict(w=.18, h=.040, slant=.16), paint=pa, jaw=.92, cheek=1.12, smile={'froid': -.06, 'rire': .17}.get(mood, .07), nose=.7, lips=.95, back=.4, engrave=lambda p: .010 * bump(path2(np.abs(p[0]), p[2], [(.19, -.22), (.27, -.38)]), .02)); real_eyes('#2f8f92', .24, r=.058)
    silver = mat('Silver', '#cfd6dc', '#5d6c78', '#ffffff', metal=.35, rough=.28, coat=.4); R = random.Random(9); C = Vector((.72, 1.72))
    sculpt(lambda p: smax(ell(p, (0, .18, .32), (.84, 1.0, .95)), -(p[2] - .62 + .75 * np.abs(p[0]) ** 2.2 + .55 * (p[1] + .6)), .03), (-1, -1, -.8), (1, 1.4, 1.5), .03, silver)
    for i in range(340):  # every lock leaves the brow and joins the wave
        q = (i + R.random()) / 340; a = -1.35 + 2.7 * q; dep = R.uniform(-.1, 1); y0 = -.62 + .85 * abs(math.sin(a)) ** 2 + .5 * max(0, dep); pts = [(math.sin(a) * .82, y0 + .12, .22 + math.cos(a) * .80), (math.sin(a) * .93, y0 - .02, .34 + math.cos(a) * .95)]
        r0 = 1.30 - .78 * q + .05 * R.random(); r1 = .16 + .30 * (1 - q); yy = -.55 + 1.1 * dep * .8 + .1 * R.random()
        for k in range(12):
            f = k / 11; th = math.radians(205 - 300 * f - 35 * (1 - q) * f); r = r0 + (r1 - r0) * f ** 1.25; pts.append((C.x + r * 1.02 * math.cos(th) - .25 * (1 - f) * (1 - q), yy + .10 * math.sin(f * 5 + q * 4), C.y + r * .98 * math.sin(th)))
        hose(pts, R.uniform(.035, .055), silver, .012)
    pearl = mat('Pearl', '#0b0c10', rough=.12, coat=1, film=380)
    for k in range(20):  # black pearls pinned along the crest
        f = .10 + .52 * k / 19; th = math.radians(205 - 335 * f); r = 1.31 - .85 * f ** 1.25; ball(.05 + .03 * math.sin(3.14 * k / 19), (C.x + r * 1.02 * math.cos(th) - .25 * (1 - f), -.45, C.y + r * .98 * math.sin(th)), pearl, sub=3)
    head.rotation_euler = (-.05, -.03, -.36); kit._parent = None
    nacre = mat('Nacre', '#cfe3dd', '#6b8f92', '#ffffff', rough=.2, coat=.8, film=420, sss=.2)
    fan = lambda u, v: (lambda a: ((.62 + 1.25 * v * (1 + .05 * abs(math.sin(a * 9)))) * math.sin(a), .42 + .30 * v - .55 * abs(math.sin(a / 2)) ** 3 + .045 * v * math.cos(a * 18), -1.45 + (.55 + 1.30 * v * (1 + .05 * abs(math.sin(a * 9)))) * math.cos(a)))((u - .5) * 4.1)
    surface(fan, 220, 10, nacre, .03); hose([fan(i / 160, 1) for i in range(161)], .024, mat('SilverTrim', '#d5dde0', '#33454a', metal=1, rough=.2))
    silk = mat('Taffeta', '#06494d', '#010e10', '#2fa8a4', rough=.30, sheen=.5, sheen_col='#8ff5e6', grain=.15, spec=.8)
    sculpt(lambda p: smin(bust(p, 1.32, .36), cap(p, (0, .12, -1.25), (0, .2, -2.0), .40, .52), .1) + .025 * np.sin(np.arctan2(p[0], .9 - p[1]) * 34) * ss(-2.25, -2.6, p[2]), (-2.0, -1.2, -4.8), (2.0, 1.5, -1.12), .025, silk)
    for k in range(5):
        W = .52 + .17 * k; Z = -1.50 - .02 * k; D = .16 + .30 * k; m = 17 + 5 * k
        for i in range(m + 1): a = math.pi * (i / m - .5); ball(.062, (W * math.sin(a), .12 - (.52 + .17 * k) * math.cos(a) * 1.05 - .05, Z - D * math.cos(a) ** 1.0 - .1 * k), pearl, sub=3)
    h = open_hand(mat('LaceGlove', '#0c3033', '#021012', rough=.5, sheen=.7, sheen_col='#8ff5e6', weave=.05)); h.location = (.62, -1.75, -2.98); h.rotation_euler = (.12, 0, -.75); h.scale = (1.15,) * 3; bpy.context.view_layer.update()
    for k in range(4): o = ring(.085, .022, tuple(h.matrix_world @ Vector(((-.20 + .135 * k) * 1.08, -.33, .0))), GOLD(), (1.57, 0, -.75)); ball(.045, tuple(h.matrix_world @ Vector(((-.20 + .135 * k) * 1.08, -.34, .09))), kit.glow('gem%d' % k, ('#d01830', '#12b8a8', '#e0a020', '#d01830')[k], .5), sub=2)
    sculpt(lambda p: cap(p, (1.05, -1.0, -3.30), (1.75, -.3, -3.9), .24, .42) + .02 * np.sin(p[0] * 16), (.6, -1.6, -4.6), (2.4, .5, -2.8), .03, silk)
    bx = group('gift', (.47, -1.95, -2.80), .45); red = mat('Paper', '#8c1020', rough=.35, coat=.4); box((.40, .40, .34), (0, 0, 0), red, bevel=.012); box((.43, .43, .09), (0, 0, .33), red, bevel=.012); box((.09, .445, .435), (0, 0, -.005), GOLD(), bevel=.004); box((.445, .09, .435), (0, 0, -.005), GOLD(), bevel=.004)
    for s in (-1, 1): ring(.10, .026, (s * .10, 0, .50), GOLD(), (1.57, s * .5, 0))
    kit._parent = None
    area((-3.6, -4.8, 2.6), (0, -.5, -.2), 1.5, 330, '#fff0dc'); area((3.6, 2.4, 2.6), (0, 0, .4), 1.3, 520, '#5ff0df'); area((3.6, -4.4, -1.0), (0, 0, -.5), 3, 60, '#1e9a9c'); area((-3.2, 3, 3.4), (0, 0, 1), 1.2, 420, '#bff8ff')
    camera((.1, -13.5, .1), (.12, 0, -.12), 67, (0, -.8, 0), 1.0)


def skin_paint(lip, cheek, extra=()):
    return lambda v: [(lip, .8 * ss(.012, -.012, np.abs(v[2] + .478) - .058 + .9 * v[0] ** 2) * ss(.19, .13, np.abs(v[0])) * (v[1] < -.68)), (cheek, .6 * np.exp(-(((np.abs(v[0]) - .42) / .19) ** 2 + ((v[2] + .14) / .15) ** 2)) * (v[1] < -.2))] + [(c, f(v)) for c, f in extra]


def vigie(mood):
    """The lookout: enormous brass spyglass strapped to the brow, salt-bleached crop, sailcloth coat far too big, red scarf."""
    haze_wall(12, 70, 44, 0, '#1b4a5c', '#86b3b4', '#fff0cf', 1.8, 2.0, 7.5, .85)
    hose([(-3.0, 7, -6), (-2.9, 7, 9)], .17, flat('mastday', '#27404a'))
    for k in range(6): hose([(-2.9, 7, 5.5), (-1.6 + k * 1.1, 7, -5)], .02, flat('mastday', '#27404a'))
    head = group('head'); skin = mat('Sunburn', '#cf9268', '#8a4a30', None, rough=.45, sss=.4, grain=.15, tint=True)
    fr = [('#8a4228', lambda v: .75 * ss(.70, .78, nz(v, 24)) * np.exp(-(((np.abs(v[0]) - .2) / .34) ** 2 + ((v[2] + .1) / .16) ** 2)) * (v[1] < -.4)), ('#e8d9c0', lambda v: .8 * bump(v[2] - .285 + .5 * (np.abs(v[0]) - .3) ** 2, .022) * (np.abs(np.abs(v[0]) - .3) < .18) * (v[1] < -.4))]
    A = dict(w=.175, h=.088, slant=.04)
    mask(skin, A, paint=skin_paint('#a84a40', '#c24a30', fr), jaw=.90, cheek=.85, nose=.5, lips=.9, brow=-.03, back=.5, smile={'rire': .24, 'peur': -.10, 'froid': -.04}.get(mood, .15)); real_eyes('#5aa7b8', -.10 if mood != 'peur' else -.38, r=.068, z=.07)
    R = random.Random(6); hair = mat('Bleached', '#e4d3ae', '#a98a5c', rough=.5, spec=.6); sculpt(lambda p: smax(ell(p, (0, .18, .32), (.83, 1.0, .95)), -(p[2] - .52 + .55 * (p[1] + .62) + .3 * p[0] ** 2), .03), (-1, -1, -.9), (1, 1.4, 1.5), .035, hair)
    G = np.random.default_rng(6); P = []
    for i in range(620):  # salt-stiff tufts
        a, e = R.uniform(0, 6.28), R.uniform(.12, 1.5); d = Vector((math.cos(a) * math.cos(e), math.sin(a) * math.cos(e), math.sin(e))); p0 = Vector((0, .18, .30)) + Vector((d.x * .80, d.y * .97, d.z * .93))
        if p0.z < .52 - .55 * (p0.y + .62) + .02: continue
        t = d + Vector((R.gauss(.25, .35), -.30 + R.gauss(0, .3), R.gauss(-.05, .3))); L = R.uniform(.2, .42); f = np.linspace(0, 1, 7)[None, :, None]; r0 = G.normal(0, .035, (36, 1, 3)); P.append(np.array(p0)[None, None] + r0 * (1 - .7 * f) + np.array(d)[None, None] * L * .6 * f + np.array(t)[None, None] * L * .6 * f ** 2 + G.normal(0, .02, (36, 1, 3)) * f)
    strands(np.concatenate(P), .0065, .10, .3)
    ring(.86, .055, (0, .10, .60), LEATHER(), (.30, 0, 0)); br = BRASS()
    for r0, r1, a, b in ((.23, .23, -.86, -1.25), (.19, .19, -1.25, -1.62), (.15, .15, -1.62, -1.95)): q = lambda t: (.20, t, .74 + (-.86 - t) * .30); cyl(r0, r1, (Vector(q(a)) - Vector(q(b))).length, q(a), br, tuple((Vector(q(b)) - Vector(q(a))).to_track_quat('Z', 'Y').to_euler()), 32, .01); ring(r0 * 1.06, .03, q(b), br, tuple((Vector(q(b)) - Vector(q(a))).to_track_quat('Z', 'Y').to_euler()))
    ball(.13, (.20, -1.95, 1.07), kit.glow('lens', '#a8e0e8', .8), (1, .3, 1), 3)
    head.rotation_euler = (-.10, .08, -.34); kit._parent = None
    canvas = mat('Sailcloth', '#b9a888', '#6a563e', rough=.85, sheen=.3, grain=.6, gscale=10, weave=.05)
    sculpt(lambda p: bust(p, 1.5, .5) - .14 + .05 * np.sin(p[0] * 6 + 5 * nz(p, 1.1) + p[2] * 3) * ss(-2, -2.8, p[2]), (-2.6, -1.4, -4.8), (2.6, 1.7, -1.4), .035, canvas)
    col = lambda u, v: (lambda a: ((.74 + .42 * v) * math.sin(a), .12 - (.72 + .34 * v) * math.cos(a), -2.05 + 1.12 * v * (.80 - .22 * math.cos(a)) + .04 * math.sin(a * 7)))(.40 + u * (2 * math.pi - .80)); surface(col, 60, 12, canvas, .09)
    red = VELVET('#8c1014', '#ff8a70', 'Scarf')
    for k in range(3): braid([((.52 + .05 * k) * math.sin(t * math.pi / 8), .1 - (.56 + .05 * k) * math.cos(t * math.pi / 8), -1.36 - .15 * k + .05 * math.sin(t + k)) for t in range(-9, 10)], .13, red, 3 + k, 2)
    for s in (-1, 1): kit.rivets((s * .35, -1.02, -2.5), (s * .40, -1.22, -3.7), 4, BRASS(), .07)
    area((-3.6, -4.8, 3.0), (0, -.5, -.1), 1.6, 330, '#fff0d4'); area((3.4, 2.6, 2.6), (0, 0, 0), 1.6, 560, '#ffe2a0'); area((3.6, -4.2, -.6), (0, 0, -.4), 3, 90, '#7fc0d0'); area((-3, 3, 2.8), (0, 0, .5), 1.4, 300, '#d8f4ff')
    camera((.0, -13.5, -.1), (.08, 0, -.36), 82, (0, -.8, 0), 1.2)


def bassegarde(mood):
    """The Commodore: round, waxed hook moustache, wig askew, plaster on the nose, far too many medals."""
    haze_wall(11, 70, 44, 0, '#04100f', '#1c4a44', '#c9b46a', 1.4, 1.0, 6.0, .75)
    for x in (-4, -2, 0, 2, 4): box((.7, .1, 14), (x, 8, -6), flat('stripe', '#0c2a28'))
    head = group('head'); skin = mat('Ruddy', '#dba288', '#8f4a3a', None, rough=.38, sss=.45, grain=.12, tint=True, coat=.2)
    nose = [('#c8402e', lambda v: .65 * np.exp(-((v[0] / .13) ** 2 + ((v[2] + .17) / .13) ** 2)) * (v[1] < -.8)), ('#6a4a34', lambda v: .85 * bump(v[2] - .30 - .35 * (np.abs(v[0]) - .3), .022) * (np.abs(np.abs(v[0]) - .3) < .17) * (v[1] < -.4))]
    def fat(p): return smin(face(p, jaw=1.35, cheek=1.6, brow=-.05, nose=1.0, lips=.9), ell(p, (0, -.22, -.86), (.62, .52, .34)), .2)
    A = dict(w=.165, h=.072, slant=-.10)
    def fn(p): d = fat(p); e = almond(p, **A); d = d - .018 * bump(e - .02, .03) * (p[1] < -.3); return smax(smax(d, -(d + .06), .01), np.where(p[1] < 0, -e, 1), .012)
    sculpt(fn, (-1.05, -1.3, -1.4), (1.05, 1.25, 1.3), .0135, skin, paint=skin_paint('#a04038', '#d0402e', nose)); real_eyes('#5a7a50', .42 if mood == 'peur' else .22, r=.056)
    mo = mat('Moustache', '#2a1710', '#0a0504', '#7a5038', rough=.3, coat=.5)
    for s in (-1, 1):
        for i in range(26): t = i / 25; o = .055 * math.sin(t * 6.28); w = .045 * math.cos(t * 6.28); hose([(s * .03, -1.02 + w, -.335 + o * .8), (s * .22, -1.02 + w, -.36 + o), (s * .48, -.94 + w * .8, -.40 + o * .8), (s * .74, -.88 + w * .4, -.28 + o * .4), (s * .86, -.88, -.06 + o * .15), (s * .74, -.88, .06), (s * .64, -.88, -.02)], .030, mo, .012)
    box((.36, .03, .11), (0, -1.075, -.12), mat('Plaster', '#ecdcc2', rough=.8, weave=.1), (.35, .25, 0), .01)
    wig = group('wig', (.10, .05, .12)); wig.parent = head; w = mat('Wig', '#e8e6e0', '#9a9aa0', rough=.6, sheen=.4)
    sculpt(lambda p: smax(ell(p, (0, .16, .32), (.92, 1.05, .98)) - .03 * np.abs(np.sin(p[2] * 13 + p[0] * 2)), -(p[2] - .48 + .62 * (p[1] + .62)), .03), (-1.1, -1.1, -1), (1.1, 1.4, 1.5), .028, w)
    for s in (-1, 1):
        for k in range(4): surface(lambda u, v: (s * (.98 + .05 * k) + .19 * math.cos(u * 6.2832) * (1 - .1 * k), -.42 + .75 * v, .22 - .33 * k + .17 * math.sin(u * 6.2832)), 24, 6, w, .05, 1, True)
    wig.rotation_euler = (.05, .20, .10); head.rotation_euler = (.02, -.06, .30); kit._parent = None
    coat = VELVET('#0b5f5c', '#7ff0e0', 'Uniform'); sculpt(lambda p: smin(bust(p, 1.5, .5), ell(p, (0, .0, -3.9), (1.75, 1.25, 1.7)), .3), (-2.6, -1.8, -4.9), (2.6, 1.7, -1.35), .035, coat)
    lace = mat('Lace', '#efe8da', '#a89a86', rough=.7, weave=.1, sss=.1)
    for k in range(5): surface(lambda u, v: ((u - .5) * (.55 + .16 * k), -.80 - .12 * k - .05 * math.cos(u * 30 + k * 2) * v ** .6 * (1 + .3 * math.sin(u * 11 + k)) - .16 * v, -1.42 - .22 * k - .30 * v), 90, 5, lace, .02)
    R = random.Random(3)
    for s in (-1, 1):
        ball(.42, (s * 1.62, .15, -2.15), GOLD(), (1.1, 1, .38), 3); [hose([(s * 1.62 + .42 * math.cos(a), .15 + .40 * math.sin(a), -2.2), (s * 1.62 + .50 * math.cos(a), .15 + .46 * math.sin(a), -2.75)], .045, GOLD(), .03) for a in (k * 6.28 / 26 for k in range(26))]
        for r in range(3):
            for c in range(4 if s > 0 else 2):
                x, z = s * (.52 + .27 * c), -2.62 - .42 * r; y = -1.0 - .12 * r + .10 * c + .1 * abs(s); hy = min(0, 0); rib = kit.glow('rib%d' % ((r * 4 + c) % 3), ('#a01420', '#d8d0b8', '#0f5a9a')[(r * 4 + c) % 3], .05); box((.13, .05, .17), (x, y - .06, z), rib, bevel=.005); cyl(.095, .095, .04, (x, y - .05, z - .08), GOLD(), (1.57, 0, 0), 5 + (r + c) % 4, .008)
    area((-3.6, -4.8, 2.8), (0, -.5, -.2), 1.6, 330, '#fff0d0'); area((3.6, 2.4, 2.4), (0, 0, 0), 1.3, 460, '#6ff0dc'); area((3.6, -4.2, -.8), (0, 0, -.5), 3, 70, '#2aa098'); area((-3, 3, 2.8), (0, 0, .5), 1.2, 260, '#ffe6a0')
    camera((.0, -13.5, -.1), (.05, 0, -.62), 76, (0, -.8, 0), 1.2)


def quittance(mood):
    """War bailiff: turquoise bicorne worn like a blade, monocle, rust-red hair drawn tight, a ledger chained to the wrist."""
    haze_wall(12, 70, 44, 0, '#04080a', '#23474a', '#d8cfae', -1.8, 1.4, 6.5, .75); R = random.Random(2)
    for x in (-3.9, -2.4, 2.5, 4.0):  # towers of files
        z = -5.0
        while z < R.uniform(1.0, 3.4): h = R.uniform(.12, .34); box((1.15, .6, h), (x + R.uniform(-.1, .1), 7, z), flat('file%d' % R.randint(0, 2), '#0d1c1e'), bevel=0); z += h + .03
    head = group('head'); skin = mat('Clerk', '#e0c0aa', '#8a5a4a', None, rough=.42, sss=.45, grain=.12, tint=True, coat=.12); A = dict(w=.175, h=.042, slant=.20)
    ex = [('#7a3018', lambda v: .9 * bump(v[2] - .262 - .32 * (np.abs(v[0]) - .3), .016) * (np.abs(np.abs(v[0]) - .31) < .18) * (v[1] < -.4)), ('#3a1c18', lambda v: ss(.03, .012, np.abs(almond(v, **A) - .008)) * (v[2] > .05) * (v[1] < -.4))]
    mask(skin, A, paint=skin_paint('#7c1c1c', '#c47a68', ex), jaw=.88, cheek=1.15, nose=1.1, lips=.8, brow=.01, back=.5, smile={'froid': -.03, 'rire': .16}.get(mood, .09)); real_eyes('#4a8a84', .30, r=.056)
    hair = mat('Rust', '#8c2f10', '#3a0f05', '#e07a3a', rough=.32, coat=.35, spec=.8); sculpt(lambda p: smax(ell(p, (0, .18, .30), (.84, 1.02, .96)) - .010 * np.sin(np.arctan2(p[0], p[2] - .1) * 46), -(p[2] - .50 + .9 * np.abs(p[0]) ** 2.4 + .55 * (p[1] + .62)), .03), (-1, -1, -.9), (1, 1.4, 1.5), .02, hair)
    ring(.21, .026, (.29, -.90, .06), GOLD(), (1.45, 0, .25)); lens = cyl(.20, .20, .012, (.29, -.895, .06), mat('Lens', '#d8f4ee', rough=.02, trans=1.0, spec=.8), (1.45, 0, .25), 40, 0); hose([(.50, -.86, .04), (.72, -.72, -.5), (.62, -.6, -1.1), (.5, -.62, -1.7)], .013, GOLD())
    tq = VELVET('#0b6a68', '#8ffff0', 'Bicorne'); out = lambda t, k: (1.62 * math.sin(t) * (1 + .06 * k), .72 + (1.02 + .06 * k) * math.cos(t) ** 1.0 - .55 * abs(math.sin(t)) ** 3)
    for sgn, k in ((-1, 0), (1, 1)):
        fl = lambda u, v, sgn=sgn, k=k: (lambda t: (out(t, k)[0] * (.78 + .22 * v), .08 + sgn * (.86 * math.cos(t) * (1 - .52 * v) + .07), .52 + (out(t, k)[1] - .52) * v - .10 * math.sin(t) ** 2 * (1 - v)))((u - .5) * math.pi * .985)
        surface(fl, 60, 14, tq, .05); hose([fl(i / 60, 1) for i in range(61)], .04, GOLD())
    ring(.17, .05, (.66, -.76, 1.05), GOLD(), (1.2, 0, .5)); ball(.12, (.66, -.76, 1.05), mat('Cockade', '#a01420', rough=.4), (1, .5, 1), 3)
    head.rotation_euler = (-.03, -.02, -.32); kit._parent = None
    coat = mat('Bailiff', '#0b1112', '#020303', None, rough=.5, sheen=.7, sheen_col='#6fd8cc', grain=.15); sculpt(lambda p: smin(bust(p, 1.34, .37), cap(p, (0, .12, -1.30), (0, .2, -2.0), .42, .56), .1), (-2.1, -1.3, -4.8), (2.1, 1.5, -1.12), .03, coat)
    white = mat('Starch', '#eee7dc', '#b9a994', rough=.55, sss=.1); surface(lambda u, v: (lambda a: (.46 * math.sin(a), .11 - .47 * math.cos(a), -1.42 + .22 * v))((u - .5) * 5.6), 40, 4, white, .03)
    for k in range(7): ball(.055, (0, -.60 - .055 * k - .02 * k, -1.95 - .24 * k), GOLD(), (1, .5, 1), 3)
    bk = group('ledger', (.72, -1.42, -3.35), -.22); lea = mat('Ledger', '#5a1712', '#1c0605', '#a8503a', rough=.42, grain=.6, coat=.2); box((1.35, .30, 1.65), (0, 0, 0), mat('Pages', '#d8c8a4', rough=.8), bevel=.01); box((1.45, .06, 1.75), (0, -.18, -.05), lea, bevel=.03); box((1.45, .06, 1.75), (0, .18, -.05), lea, bevel=.03); ring(.24, .035, (0, -.22, .85), GOLD(), (1.57, 0, 0)); ball(.13, (0, -.21, .85), GOLD(), (1, .4, 1), 3)
    for x in (-.62, .62): box((.24, .09, .24), (x, -.18, 1.48), GOLD(), bevel=.02)
    kit._parent = None; gl = fist(.17, LEATHER()); gl.location = (.80, -1.52, -1.72); gl.rotation_euler = (.1, 1.45, -.2); gl.scale = (1.15,) * 3; gl.rotation_euler = (0, -1.35, -.25)
    for k in range(9): f = k / 8; ring(.075, .020, (1.02 + .34 * math.sin(f * 3.1), -1.72, -1.75 - .85 * f), IRON(), (1.57, 0, (k % 2) * 1.2 + .3))
    sculpt(lambda p: cap(p, (1.30, -1.15, -1.95), (1.75, -.35, -3.3), .23, .40), (.7, -1.7, -4.2), (2.5, .4, -1.5), .035, coat)
    area((-3.6, -4.8, 2.2), (0, -.5, -.2), 1.4, 340, '#ffeccc'); area((3.6, 2.4, 2.4), (0, 0, 0), 1.3, 520, '#5ff0df'); area((3.6, -4.2, -.8), (0, 0, -.5), 3, 60, '#1e8a88'); area((-3, 3, 2.8), (0, 0, .5), 1.2, 300, '#ffd8a0')
    camera((.0, -13.5, -.1), (.06, 0, -.42), 78, (0, -.8, 0), 1.2)


def foule(mood):
    """All of them at once: faces eaten by the dark, red lanterns, raised sabres."""
    haze_wall(22, 90, 60, 4, '#050102', '#3a0808', '#c2401c', 0, 5.5, 9, .8); R = random.Random(8)
    skin = mat('CrowdSkin', '#a8765c', '#4a2418', None, rough=.5, sss=.2, grain=.15); cl = mat('CrowdCloth', '#1c0d0c', rough=.9, grain=.3); st = mat('Sabre', '#c8c4be', metal=1, rough=.2)
    hs = []
    for k in range(4):
        g = group('t%d' % k); hs.append([sculpt(lambda p: smax(face(p, jaw=.9 + .12 * k, cheek=.8 + .2 * k, nose=.6 + .3 * k, brow=.02 * k, ears=1), -ell(p, (0, -.86, -.52), (.13 + .02 * k, .26, .12 + .03 * k)), .05), (-1.05, -1.25, -1.35), (1.05, 1.25, 1.3), .03, skin), sculpt(lambda p: smin(bust(p, 1.3, .5) - .05, smax(ell(p, (0, .2, .28), (.95, 1.08, 1.05)), -(p[2] - .45 + .9 * (p[1] + .5)), .05), .1), (-1.9, -1.2, -4), (1.9, 1.5, 1.5), .06, cl)]); [setattr(o, 'hide_render', True) for o in hs[-1]]
    kit._parent = None; lamp = kit.glow('crowdlamp', '#ff3a10', 3.2)
    for row in range(7):
        for i in range(-4 - row, 5 + row):
            x, y, z = (i + .5 * (row % 2) + R.uniform(-.2, .2)) * 1.9, row * 2.3, -1.6 + row * .62 + R.uniform(-.25, .25); yaw = R.uniform(-.5, .5) - x * .04
            for o in R.choice(hs): c = o.copy(); bpy.context.scene.collection.objects.link(c); c.parent = None; c.hide_render = False; c.location = (x, y, z); c.rotation_euler = (R.uniform(-.2, .05), 0, yaw)
            q = R.random()
            if q < .34: h = R.uniform(1.6, 3.0); hose([(x + .9, y, z - 2), (x + .95, y - .1, z + h)], .04, cl); ball(.20, (x + .95, y - .15, z + h - .35), lamp, (1, 1, 1.35), 2); ring(.2, .035, (x + .95, y - .15, z + h - .12), IRON()); point((x + .7, y - .9, z + h - .5), 55, '#ff4a1c', .2)
            elif q < .62: b = R.uniform(-.5, .5); hose([(x + .8, y - .1, z - 2), (x + .9, y - .3, z + .9)], .17, cl); ball(.17, (x + .9, y - .3, z + 1.0), skin); hose([(x + .9, y - .3, z + 1.0), (x + .9 + b * .8, y - .3, z + 2.1), (x + .9 + b * 1.9, y - .3, z + 3.0)], .055, st, .01)
    area((-5, -6, 6), (0, 0, -1), 2.5, 420, '#ffb088'); area((6, 14, 8), (0, 0, 0), 3, 1800, '#ff3a18'); fog('#240608', 26, 13, ('haze', 'crowdlamp')); camera((0, -13, .9), (0, 0, .35), 62, (0, -.5, -1), 2.0)


# ---- wide pictures -------------------------------------------------------------------

def fog(color, dist, start=0.0, skip=()):
    """Aerial perspective without a volume: every surface fades to the air colour."""
    for m in bpy.data.materials:
        if not m.use_nodes or m.name.split('.')[0] in skip: continue
        n = N(m); out = next((x for x in m.node_tree.nodes if x.type == 'OUTPUT_MATERIAL'), None)
        if not out or not out.inputs[0].links: continue
        src = out.inputs[0].links[0].from_socket; cd = n.new('ShaderNodeCameraData'); e = n.new('ShaderNodeEmission'); e.inputs[0].default_value = c4(color); mx = n.new('ShaderNodeMixShader')
        f = n.math('SUBTRACT', 1.0, n.math('EXPONENT', n.math('MULTIPLY', n.math('MAXIMUM', n.math('SUBTRACT', cd.outputs['View Distance'], start), 0.0), -1 / dist)))
        n.link(f, mx.inputs[0]); n.link(src, mx.inputs[1]); n.link(e.outputs[0], mx.inputs[2]); n.link(mx.outputs[0], out.inputs[0])


def sky(y, w, h, z0, top, low, halo, moon, r, soft, hz):
    """Night sky: vertical gradient, long clouds, a moon and its halo."""
    m = bpy.data.materials.new('haze'); m.use_nodes = True; n = N(m); m.node_tree.nodes.clear(); out = n.new('ShaderNodeOutputMaterial'); e = n.new('ShaderNodeEmission'); g = n.new('ShaderNodeNewGeometry'); n.link(e.outputs[0], out.inputs[0])
    s = n.new('ShaderNodeSeparateXYZ'); n.link(g.outputs['Position'], s.inputs[0]); st = n.new('ShaderNodeVectorMath', operation='MULTIPLY'); n.link(g.outputs['Position'], st.inputs[0]); st.inputs[1].default_value = (.35, 1, 1.3)
    cl = n.noise(st.outputs[0], 1.5 / hz, 9, .62); up = n.math('EXPONENT', n.math('DIVIDE', n.math('SUBTRACT', z0, s.outputs[2]), hz), 0, True)
    dx, dz = n.math('SUBTRACT', s.outputs[0], moon[0]), n.math('SUBTRACT', s.outputs[2], moon[1]); d = n.math('SQRT', n.math('ADD', n.math('MULTIPLY', dx, dx), n.math('MULTIPLY', dz, dz)))
    hl = n.math('EXPONENT', n.math('DIVIDE', d, -soft)); cloud = n.ramp(cl, .42, .70); col = n.mix(up, c4(top), c4(low)); col = n.mix(n.math('MULTIPLY', hl, n.math('ADD', .30, n.math('MULTIPLY', cloud, .75)), True), col, c4(halo))
    disc = n.math('SUBTRACT', 1.0, n.ramp(d, r * .985, r * 1.01)); sea = n.ramp(n.noise(g.outputs['Position'], 2.2 / r, 6, .55), .38, .62); face_ = n.mix(sea, c4('#fff6e6'), c4('#c3bfc4')); col = n.mix(n.math('MULTIPLY', disc, n.math('SUBTRACT', 1.0, n.math('MULTIPLY', n.ramp(cl, .5, .74), .6))), col, face_)
    n.put(e.inputs[0], col); n.put(e.inputs[1], n.math('ADD', .85, n.math('MULTIPLY', disc, -.12)))
    bm = bmesh.new(); bm.faces.new([bm.verts.new(q) for q in ((-w / 2, 0, z0 - 60), (w / 2, 0, z0 - 60), (w / 2, 0, h), (-w / 2, 0, h))]); o = finish(bm, m, (0, y, 0)); o.visible_shadow = False; return o


def salt_ground(x0, x1, y0, y1, nx, ny, amp=.35, z=0.0):
    m = bpy.data.materials.new('saltflat'); m.use_nodes = True; n = N(m); b = next(q for q in m.node_tree.nodes if q.type == 'BSDF_PRINCIPLED'); g = n.new('ShaderNodeNewGeometry'); co = g.outputs['Position']
    wv = n.new('ShaderNodeVectorMath', operation='MULTIPLY_ADD'); nt = n.new('ShaderNodeTexNoise'); n.link(co, nt.inputs['Vector']); nt.inputs['Scale'].default_value = .8; n.link(nt.outputs[1], wv.inputs[0]); wv.inputs[1].default_value = (.9, .9, .9); n.link(co, wv.inputs[2])
    v = n.new('ShaderNodeTexVoronoi', feature='DISTANCE_TO_EDGE', voronoi_dimensions='2D'); n.link(wv.outputs[0], v.inputs['Vector']); v.inputs['Scale'].default_value = .42; r = n.math('SUBTRACT', 1.0, n.ramp(v.outputs[0], 0, .09)); fine = n.noise(co, 2.2, 9, .7)
    n.put(b.inputs['Base Color'], n.mix(n.math('MULTIPLY', r, .5), n.mix(fine, c4('#8f8c96'), c4('#e6e2e4')), c4('#ffffff'))); b.inputs['Roughness'].default_value = .5
    bp = n.new('ShaderNodeBump'); bp.inputs['Strength'].default_value = .8; bp.inputs['Distance'].default_value = .25; n.link(n.math('ADD', n.math('MULTIPLY', r, 1.0), n.math('MULTIPLY', fine, .5)), bp.inputs['Height']); n.link(bp.outputs[0], b.inputs['Normal'])
    bm = bmesh.new(); H = lambda x, y: z + amp * (noise.noise(Vector((x * .12, y * .12, 0))) + .4 * noise.noise(Vector((x * .4, y * .4, 2))))
    G = [[bm.verts.new((x, y, H(x, y))) for y in (y0 + (y1 - y0) * (j / ny) ** 2 for j in range(ny + 1))] for x in (x0 + (x1 - x0) * i / nx for i in range(nx + 1))]
    for i in range(nx):
        for j in range(ny): bm.faces.new((G[i][j], G[i + 1][j], G[i + 1][j + 1], G[i][j + 1]))
    finish(bm, m, smooth=True); return H


def soft_lamps():
    """Flames keep their colour in the wide pictures instead of burning to white."""
    kit.glow('lamp', '#ff6a18', 1.5); kit.glow('window', '#e0420e', 1.0)


def pilgrim_mesh(k):
    """Cloaked marcher with a pole lantern, one mesh to be instanced."""
    R = random.Random(k); bm = bmesh.new()
    def cone(r1, r2, h, at, mi, seg=9, rot=None):
        g = bmesh.ops.create_cone(bm, cap_ends=True, segments=seg, radius1=r1, radius2=r2, depth=h); vs = g['verts']
        for v in vs: v.co.z += h / 2
        if rot: bmesh.ops.rotate(bm, verts=vs, matrix=rot, cent=(0, 0, 0))
        bmesh.ops.translate(bm, verts=vs, vec=at)
        for f in {f for v in vs for f in v.link_faces}: f.material_index = mi
    prof = [(.36, 0), (.31, .22), (.27, .5), (.215, .8), (.225, .98), (.215, 1.10), (.15, 1.19), (.07, 1.25)]; sg = 22
    g = [[bm.verts.new((r * (1 + .09 * math.sin(a * 5 + k) * (1 - z / 1.3)) * math.cos(a), r * (1 + .09 * math.sin(a * 5 + k) * (1 - z / 1.3)) * math.sin(a) * .85, z)) for a in (6.2832 * i / sg for i in range(sg))] for r, z in prof]
    for p, q in zip(g, g[1:]):
        for i in range(sg): bm.faces.new((p[i], p[(i + 1) % sg], q[(i + 1) % sg], q[i])).smooth = True
    cone(.075, .06, .5, (-.25, -.03, .68), 0, 8, Matrix.Rotation(.18, 3, 'Y'))  # skirt, chest, shoulders
    b = bmesh.ops.create_icosphere(bm, subdivisions=2, radius=.115); bmesh.ops.scale(bm, verts=b['verts'], vec=(.95, 1, 1.2)); bmesh.ops.translate(bm, verts=b['verts'], vec=(0, -.02, 1.37))
    if k % 3 == 0: cone(.29, .25, .035, (0, 0, 1.45), 0, 14); cone(.13, .10, .13, (0, 0, 1.47), 0, 12)
    elif k % 3 == 1: cone(.16, .03, .26, (0, .05, 1.33), 0, 12)
    cone(.05, .05, .5, (.24, -.05, .72), 0, 6, Matrix.Rotation(-.35, 3, 'Y'))
    x = .33; tl = R.uniform(-.10, .10); cone(.016, .013, 2.0 + .4 * R.random(), (x, -.1, .15), 0, 5, Matrix.Rotation(tl, 3, 'Y')); zt = 2.05 + .2 * R.random()
    b = bmesh.ops.create_icosphere(bm, subdivisions=2, radius=.075); bmesh.ops.scale(bm, verts=b['verts'], vec=(1, 1, 1.35)); bmesh.ops.translate(bm, verts=b['verts'], vec=(x + tl * 1.9, -.16, zt - .12))
    for f in {f for v in b['verts'] for f in v.link_faces}: f.material_index = 1
    cone(.09, .02, .07, (x + tl * 1.9, -.16, zt - .03), 0, 8)
    me = bpy.data.meshes.new('pil'); bm.to_mesh(me); bm.free(); me.materials.append(mat('Marcher', '#1a0c0e', rough=.8)); me.materials.append(kit.glow('marchlamp', '#ff5418', 4.5)); return me


def march(path, n, width, H, seed=2, scale=1.0):
    R = random.Random(seed); ms = [pilgrim_mesh(k) for k in range(5)]; P = [Vector(p) for p in path]
    for i in range(n):
        t = (i + R.random()) / n * (len(P) - 1); k = min(int(t), len(P) - 2); f = t - k; f2 = f * f * (3 - 2 * f); c = P[k].lerp(P[k + 1], f); c.x = P[k].x + (P[k + 1].x - P[k].x) * f2; w = R.gauss(0, .5) * width; x, y = c.x + w, c.y + R.gauss(0, .4) * width
        o = bpy.data.objects.new('p', R.choice(ms)); bpy.context.scene.collection.objects.link(o); o.location = (x, y, H(x, y) - .03); o.rotation_euler = (0, 0, R.uniform(-.7, .7)); o.scale = (scale * R.uniform(.88, 1.1),) * 3


def cathedral_ship(loc, s, rot=0.0):
    """The stranded Nef: a hull that grew towers."""
    g = group('ship', loc, rot, s); K = kit.M
    kit.hull(26, 7.5, 5.2, (0, 0, .2), K('timber'), (0, .05, .03), sheer=.9); h = kit.hull(26.4, 7.7, 1.2, (0, 0, 4.4), K('dark'), (0, .05, .03), sheer=2.2)
    kit.tower(3.2, 8.5, 7.5, (-7.8, 0, 4.2), 2); kit.tower(2.1, 6.0, 5.5, (-4.6, -1.5, 4.2), 2); kit.tower(2.1, 6.4, 5.8, (-10.6, -1.3, 4.6), 2); kit.tower(1.7, 4.0, 4.4, (-1.9, .8, 4.4), 1); kit.tower(1.3, 3.0, 3.6, (.4, -.9, 4.4), 1)
    for i in range(6):
        x = 1.6 + i * 1.35; a = 5.6 - .25 * i
        for sy in (-1, 1): tube([(x, sy * 3.0, 4.0), (x + .1, sy * 3.7, 4 + a * .55), (x + .3, sy * 1.6, 4 + a)], .17, K('bone'), .06)
    for x, hh in ((2.2, 14), (6.6, 12)):
        cyl(.22, .10, hh, (x, 0, 4), K('timber'), seg=10); 
        for z, w in ((.55, 6), (.8, 4.2)): cyl(.10, .10, w, (x, -w / 2, 4 + hh * z), K('timber'), (-math.pi / 2, 0, .0), 8); kit.sail(w * .92, hh * .24, (x - .1, 0, 4 + hh * z), K('cloth'), math.pi / 2 + .5, .5, .4, int(x * 3 + z * 10))
    cyl(.25, .05, 6, (12.6, 0, 7.6), K('timber'), (0, 1.15, 0), 10)
    for i in range(9): kit.window(.62, 1.15, (-9 + i * 1.75, -3.72 + .02 * abs(i - 4) ** 2, 2.7), 0)
    for i in range(5): kit.box((.5, 2.5, 4.2 - .4 * abs(i - 2)), (-10 + i * 2.7, -4.0, -.5), K('stone'), (-.32, 0, 0), .05, .5)
    kit._parent = None


def titre(mood):
    """Title: the Mask half buried in the white sea, the stranded cathedral ship, an army of lanterns."""
    soft_lamps(); sky(210, 800, 260, 0, '#070b18', '#3f4f68', '#b7c0cb', (-34, 44), 30, 46, 34); H = salt_ground(-120, 120, -30, 200, 260, 300, .5)
    cathedral_ship((-13, 62, -.6), 1.35, -.22)
    g = group('mask', (7.0, -4.2, 2.2)); salt_mask(.0115); sculpt(lambda p: face(p, lips=0) + .16, (-.95, -1.25, -1.3), (.95, 1.25, 1.3), .03, BLACK())
    cr = mat('Crystal', '#e9eef2', '#a9b4c4', '#ffffff', rough=.12, sss=.3, coat=.6, trans=.25); R = random.Random(12)
    for i in range(80):
        a = R.uniform(-1.6, 1.6); L = R.uniform(.35, .8) + .8 * max(0, math.cos(a * 1.2)) ** 2 * R.random(); base = (math.sin(a) * .68, R.uniform(-.30, .3), .28 + math.cos(a) * .76); d = Vector((math.sin(a + R.uniform(-.25, .25)), R.uniform(-.35, .3), math.cos(a) + .1)).normalized(); crystal(base, tuple(Vector(base) + d * L), R.uniform(.04, .1), cr)
    g.scale = (3.25,) * 3; g.rotation_euler = (-.20, .22, -.42); kit._parent = None
    for i in range(46):  # salt growing round it
        a = R.uniform(0, 6.28); r = R.uniform(2.4, 4.4); x, y = 7.4 + r * math.cos(a), -4.6 + r * .6 * math.sin(a); crystal((x, y, H(x, y) - .2), (x + .5 * math.cos(a) * R.random(), y + .3 * math.sin(a), H(x, y) + R.uniform(.3, 1.3)), R.uniform(.07, .2), cr)
    march([(-9, 52), (-3, 38), (-11, 26), (-4, 14), (-8.5, 4), (-7.2, -4)], 520, 2.6, H, 2); march([(-22, 50), (-34, 34), (-26, 18), (-17, 4)], 260, 3.5, H, 5); march([(4, 54), (20, 44), (34, 40)], 170, 3.0, H, 7)
    for x, y in ((-8, 9), (-10, 20), (-4, 34), (-8.4, 3), (-7.0, -5.5), (-24, 18), (-30, 34), (-8, 50)): point((x, y, 3.0), 900, '#ff5a1e', .6)
    fog('#3f4f68', 120, 18, ('haze', 'marchlamp', 'window', 'lamp'))
    area((-9, -22, 14), (7, -4, 2.5), 5, 5200, '#dfe8ff'); area((19, 7, 9), (7, -4, 3), 4, 6500, '#ff4a26'); area((-30, 95, 46), (-10, 40, 0), 26, 90000, '#cfe0ff'); area((-4, -10, .8), (6, -5, 2), 2, 260, '#ff6a2a')
    camera((0, -26, 2.7), (0, 0, 5.0), 33); dust(120, 5, '#ffb070', ((-14, 14), (-16, 8), (.5, 11)), .022, 3)


def fond_nef(mood):
    """The Nef's nave at night: whale ribs and timbers as vaults, red glass at the end."""
    haze_wall(74, 90, 60, 14, '#0a0204', '#3a0c10', '#a8321c', 0, 9, 17, .8); soft_lamps(); K = kit.M
    H = salt_ground(-14, 14, -14, 74, 120, 160, .12)
    for i in range(11):
        y = -4 + i * 6.4; w, h = 13.0, 15.5; o = arch_profile(w, h); c = [(x * .90, z * .955) for x, z in o]; bm = bmesh.new(); A = [bm.verts.new((x, 0, z)) for x, z in o]; B = [bm.verts.new((x, 0, z)) for x, z in c]
        for j in range(1, len(o)): bm.faces.new((A[j], A[(j + 1) % len(o)], B[(j + 1) % len(o)], B[j]))
        finish(bm, K('timber'), (0, y, 0), solid=.8, bevel=.05)
        for s in (-1, 1):
            tube([(s * 6.0, y + 3.2, 0), (s * 6.3, y + 3.2, 6), (s * 4.6, y + 3.2, 11), (s * .6, y + 3.2, 14.6)], .30, K('bone'), .13); box((1.3, 1.3, 1.0), (s * 6.2, y, 0), K('stone'), bevel=.06, taper=.8); box((.9, .9, 5.4), (s * 6.2, y, 1), K('stone'), bevel=.05, taper=.85)
            kit.window(1.7, 5.4, (s * 7.1, y + 3.2, 3.4), -s * math.pi / 2); box((.3, 6.5, 14), (s * 7.5, y + 3.2, 0), K('timber'), bevel=0)
            if i % 2 == 0: z = 7.2 + (i % 3) * .5; tube([(s * 3.4, y + 1, 14), (s * 3.4, y + 1, z + .6)], .03, K('dark')); kit.lantern((s * 3.4, y + 1, z), 2.6); point((s * 3.4, y + 1, z - .4), 420, '#ff7a2a', .3)
            if i in (1, 3, 5): kit.sail(1.7, 5.2, (s * 5.0, y, 11.2), K('cloth'), 0, .12, .45, i * 3 + s)
    kit._parent = None; kit.plate(arch_profile(6.4, 11), .3, (0, 70, 1.5), kit.glow('rose', '#c02a14', 1.1))
    for x in (-2.2, -.75, .75, 2.2): box((.22, .4, 12), (x, 69.6, 1), K('dark'), bevel=0)
    for z in (4, 7, 9.6): box((7, .4, .2), (0, 69.6, z), K('dark'), bevel=0)
    fog('#30101a', 60, 6, ('haze', 'lamp', 'window', 'rose')); area((-5, -9, 12), (0, 8, 2), 5, 1500, '#6f8fc8'); area((0, 60, 9), (0, 0, 2), 6, 9000, '#ff4a24')
    camera((0, -13, 3.1), (0, 20, 5.6), 25)


def fond_pont(mood):
    """A deck over the salt, moon behind the rigging."""
    soft_lamps(); sky(220, 900, 300, -14, '#060b19', '#41586f', '#b9c6cf', (46, 48), 24, 50, 40); K = kit.M; H = salt_ground(-160, 160, 12, 215, 160, 200, .8, -14)
    for i in range(30): box((.62, 26, .22), (-9.6 + i * .66, 0, -.22 + .012 * (i % 3)), K('timber'), bevel=.02)
    box((21, .6, .35), (0, 11.4, 2.1), K('timber'), bevel=.08); box((21, .5, .4), (0, 11.4, -.05), K('dark'), bevel=.05)
    for i in range(23): x = -9.9 + i * .9; ball(.19, (x, 11.4, 1.0), K('timber'), (1, 1, 1.9)); cyl(.10, .10, 2.1, (x, 11.4, 0), K('timber'), seg=10)
    for x, y, r in ((-6.6, 8.5, .55), (8.9, 9.5, .4)): cyl(r, r * .8, 26, (x, y, 0), mat('MastWood', '#6b452c', '#24130b', '#a8764c', rough=.6, grain=1.2, gscale=5), seg=32); [ring(r * 1.05, .09, (x, y, z), K('dark')) for z in (1.4, 3.0, 6.4)]
    for s, x in ((-1, -6.6), (1, 8.9)):
        for k in range(8): tube([(x, 9, 20), (x + s * (.6 + k * .55) - s * 2.4, 11.3, 2.3)], .035, K('dark'))
        for z in range(9): a = z / 9; tube([(x + (-1.8 * s) * (1 - a), 11.3 - 2.3 * a, 2.3 + 17.7 * a), (x + (2.1 * s) * (1 - a), 11.3 - 2.3 * a, 2.3 + 17.7 * a)], .025, K('dark'))
    kit.sail(9, 7, (-6.4, 8, 17), K('cloth'), .1, 1.2, .5, 4)
    for x, y, z in ((-6.6, 7.7, 4.6), (8.9, 8.9, 4.4)): kit.lantern((x + .7, y, z), 3.0); point((x + .7, y - .5, z + .2), 420, '#ff7a2a', .3)
    [(ball(.78, (x, y, .85), K('timber'), (1, 1, 1.15)), cyl(.62, .62, .1, (x, y, 1.62), K('timber'), seg=24), [ring(q, .035, (x, y, z), K('dark')) for z, q in ((.35, .66), (.85, .80), (1.35, .66))]) for x, y in ((6.0, 6.6), (7.9, 5.2))]; kit.box((1.7, 1.4, 1.2), (-8.2, 5.2, 0), K('timber'), (0, 0, .3))
    H2 = lambda x, y: H(x, y); march([(-60, 180), (-20, 130), (30, 110), (10, 80), (40, 55)], 420, 7, H2, 3, 1.5)
    cathedral_ship((-46, 150, -14), 1.7, .3); fog('#41586f', 130, 22, ('haze', 'marchlamp', 'window', 'lamp'))
    area((30, 60, 40), (0, 5, 0), 12, 60000, '#bcd4ff'); area((-10, -8, 10), (0, 6, 1), 5, 900, '#ff9a5a'); camera((0, -7.5, 3.5), (0, 12, 4.0), 26)


CAST = {'saumure': saumure, 'clay': clay, 'cilice': cilice, 'ysolde': ysolde, 'passeuse': passeuse, 'douairiere': douairiere, 'vigie': vigie, 'quittance': quittance, 'bassegarde': bassegarde, 'foule': foule, 'titre': titre, 'fond-nef': fond_nef, 'fond-pont': fond_pont}



def set_mood(mood):
    """The same sitter, another light: cold pulls the lamp away, laughter brings it closer."""
    L = [o for o in bpy.data.objects if o.type == 'LIGHT' and o.data.type == 'AREA']; h = bpy.data.objects.get('head')
    if mood == 'froid':
        L[0].data.energy *= .42; L[1].data.energy *= 1.25; L[2].data.energy *= 1.5; L[0].data.color = (.62, .78, 1)
        if h: h.rotation_euler.x += .05; h.rotation_euler.z *= .6
    elif mood == 'rire':
        L[0].data.energy *= 1.12
        if h: h.rotation_euler.y += .075; h.rotation_euler.x -= .03


def main():
    a = sys.argv[sys.argv.index('--') + 1:]; name, out, width, spp = a[0], a[1], int(a[2]), int(a[3]); mood = a[4] if len(a) > 4 else ''
    kit.reset(); sc = bpy.context.scene; kit._parent = None
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.004, .005, .007, 1)
    CAST[name](mood); set_mood(mood); wide = name.startswith('fond') or name == 'titre'
    r = sc.render; r.engine = 'CYCLES'; r.resolution_x = width; r.resolution_y = round(width * (9 / 16 if wide else 1.25)); r.resolution_percentage = 100; r.filepath = out
    cy = sc.cycles; cy.samples = spp; cy.use_adaptive_sampling = True; cy.adaptive_threshold = .03; cy.use_denoising = True; cy.denoiser = 'OPENIMAGEDENOISE'; cy.max_bounces = 5; cy.diffuse_bounces = 2; cy.glossy_bounces = 3; cy.sample_clamp_indirect = 4; cy.caustics_reflective = cy.caustics_refractive = False
    sc.cycles_curves.shape = 'RIBBONS'
    r.image_settings.file_format = 'PNG'; sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'AgX - Medium High Contrast'; bpy.ops.render.render(write_still=True)


main()
