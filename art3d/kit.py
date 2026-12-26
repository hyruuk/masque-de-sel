"""Modelling kit: worn procedural materials and small parts shared by every building and unit."""
import bpy, bmesh, math, random
from mathutils import Vector, Matrix, noise

MATS = {}
RNG = random.Random(5)
_parent = None


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    MATS.clear()


class N:
    """Tiny helper to wire shader nodes."""
    def __init__(self, m):
        self.t = m.node_tree
    def new(self, kind, **kw):
        n = self.t.nodes.new(kind)
        for k, v in kw.items():
            setattr(n, k, v)
        return n
    def link(self, a, b):
        self.t.links.new(a, b)
    def put(self, sock, v):
        if hasattr(v, 'is_linked') or isinstance(v, bpy.types.NodeSocket):
            self.link(v, sock)
        else:
            sock.default_value = v
    def math(self, op, a, b=0.0, clamp=False):
        n = self.new('ShaderNodeMath', operation=op, use_clamp=clamp)
        self.put(n.inputs[0], a); self.put(n.inputs[1], b)
        return n.outputs[0]
    def ramp(self, v, lo, hi):
        n = self.new('ShaderNodeMapRange', interpolation_type='SMOOTHSTEP')
        self.put(n.inputs[0], v); n.inputs[1].default_value = lo; n.inputs[2].default_value = hi
        return n.outputs[0]
    def mix(self, f, a, b, mode='MIX'):
        n = self.new('ShaderNodeMix', data_type='RGBA', blend_type=mode)
        self.put(n.inputs[0], f); self.put(n.inputs[6], a); self.put(n.inputs[7], b)
        return n.outputs[2]
    def noise(self, co, scale, detail=6, rough=0.6):
        n = self.new('ShaderNodeTexNoise')
        self.link(co, n.inputs['Vector']); n.inputs['Scale'].default_value = scale
        n.inputs['Detail'].default_value = detail; n.inputs['Roughness'].default_value = rough
        return n.outputs[0]


def c4(c):
    c = c.lstrip('#')
    v = [int(c[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(x / 12.92 if x < 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in v) + (1,)


def worn(name, color, metallic=0.0, rough=0.6, edge=None, edge_amt=0.8, rust=0.0, salt=0.5,
         pattern=None, size=(0.5, 0.25), bump=0.4, vary=0.35, stain='#1a1014'):
    """Surface with plates or blocks, chipped edges, rust, soot in the corners and wind-blown salt."""
    if name in MATS:
        return MATS[name]
    m = bpy.data.materials.new(name); m.use_nodes = True
    n = N(m); bsdf = next(x for x in m.node_tree.nodes if x.type == 'BSDF_PRINCIPLED')
    tc = n.new('ShaderNodeTexCoord'); info = n.new('ShaderNodeObjectInfo'); geo = n.new('ShaderNodeNewGeometry')
    off = n.new('ShaderNodeVectorMath', operation='ADD'); n.link(tc.outputs['Object'], off.inputs[0])
    shift = n.new('ShaderNodeCombineXYZ')
    for k in range(3):
        n.link(n.math('MULTIPLY', info.outputs['Random'], 13.7 * (k + 1)), shift.inputs[k])
    n.link(shift.outputs[0], off.inputs[1])
    co = off.outputs[0]
    big, mid, fine = n.noise(co, 0.9), n.noise(co, 4.5, 8), n.noise(co, 22, 6, 0.7)
    col = n.mix(n.math('MULTIPLY', n.ramp(big, 0.3, 0.7), vary), c4(color), c4(stain))
    height = n.math('MULTIPLY', fine, 0.25)
    if pattern:
        p, nn = n.new('ShaderNodeSeparateXYZ'), n.new('ShaderNodeSeparateXYZ')
        n.link(tc.outputs['Object'], p.inputs[0]); n.link(tc.outputs['Normal'], nn.inputs[0])
        ax, ay, az = (n.math('ABSOLUTE', nn.outputs[k]) for k in range(3))
        top = n.math('GREATER_THAN', az, 0.72); side = n.math('GREATER_THAN', ax, ay)
        def pick(f, a, b):
            return n.math('ADD', n.math('MULTIPLY', n.math('SUBTRACT', 1.0, f), a), n.math('MULTIPLY', f, b))
        u = pick(n.math('MULTIPLY', side, n.math('SUBTRACT', 1.0, top)), p.outputs[0], p.outputs[1])
        v = pick(top, p.outputs[2], p.outputs[1])
        uv = n.new('ShaderNodeCombineXYZ'); n.link(u, uv.inputs[0]); n.link(v, uv.inputs[1])
        b = n.new('ShaderNodeTexBrick', offset=0.5 if pattern != 'panels' else 0.33)
        n.link(uv.outputs[0], b.inputs['Vector'])
        b.inputs['Scale'].default_value = 1.0
        b.inputs['Brick Width'].default_value = size[0]; b.inputs['Row Height'].default_value = size[1]
        b.inputs['Mortar Size'].default_value = 0.012; b.inputs['Mortar Smooth'].default_value = 0.3
        b.inputs['Color1'].default_value = (0.72, 0.72, 0.72, 1); b.inputs['Color2'].default_value = (1.2, 1.2, 1.2, 1)
        b.inputs['Mortar'].default_value = (0.25, 0.22, 0.24, 1)
        col = n.mix(0.85, col, b.outputs[0], 'MULTIPLY')
        height = n.math('SUBTRACT', height, n.math('MULTIPLY', b.outputs[1], 1.3))
    metal = metallic
    if rust:
        r = n.ramp(n.math('ADD', mid, n.math('MULTIPLY', big, 0.35)), 0.86 - rust * 0.34, 0.98 - rust * 0.3)
        col = n.mix(r, col, n.mix(fine, c4('#3a160c'), c4('#a24a1e')))
        metal = n.math('MULTIPLY', n.math('SUBTRACT', 1.0, r), metallic)
        height = n.math('ADD', height, n.math('MULTIPLY', r, 0.3))
    if edge:
        bev = n.new('ShaderNodeBevel', samples=4); bev.inputs['Radius'].default_value = 0.045
        dot = n.new('ShaderNodeVectorMath', operation='DOT_PRODUCT')
        n.link(bev.outputs[0], dot.inputs[0]); n.link(geo.outputs['Normal'], dot.inputs[1])
        e = n.math('SUBTRACT', 1.0, dot.outputs['Value'])
        e = n.math('MULTIPLY', n.ramp(e, 0.015, 0.1), n.ramp(mid, 0.38, 0.62))
        col = n.mix(n.math('MULTIPLY', e, edge_amt), col, c4(edge))
    ao = n.new('ShaderNodeAmbientOcclusion', samples=4); ao.inputs['Distance'].default_value = 0.5
    col = n.mix(n.math('MULTIPLY', n.math('SUBTRACT', 1.0, n.ramp(ao.outputs['AO'], 0.1, 0.85)), 0.6), col, c4('#0b0709'))
    if salt:
        up, wp = n.new('ShaderNodeSeparateXYZ'), n.new('ShaderNodeSeparateXYZ')
        n.link(geo.outputs['Normal'], up.inputs[0]); n.link(geo.outputs['Position'], wp.inputs[0])
        s = n.math('MULTIPLY', n.ramp(up.outputs[2], 0.45, 0.95), n.ramp(mid, 0.66 - salt * 0.28, 0.8 - salt * 0.2))
        low = n.math('MULTIPLY', n.math('SUBTRACT', 1.0, n.ramp(wp.outputs[2], 0.05, 0.55)), n.ramp(mid, 0.3, 0.6))
        s = n.math('MULTIPLY', n.math('MAXIMUM', s, low), 0.75 * min(1, salt * 1.6))
        col = n.mix(s, col, c4('#d9c9ba'))
        metal = n.math('MULTIPLY', metal, n.math('SUBTRACT', 1.0, s))
    n.put(bsdf.inputs['Base Color'], col); n.put(bsdf.inputs['Metallic'], metal)
    n.put(bsdf.inputs['Roughness'], n.math('ADD', rough - 0.12, n.math('MULTIPLY', mid, 0.28), True))
    bp = n.new('ShaderNodeBump'); bp.inputs['Strength'].default_value = bump; bp.inputs['Distance'].default_value = 0.05
    n.link(height, bp.inputs['Height']); n.link(bp.outputs[0], bsdf.inputs['Normal'])
    MATS[name] = m
    return m


def glow(name, color, strength):
    if name not in MATS:
        m = bpy.data.materials.new(name); m.use_nodes = True
        b = next(x for x in m.node_tree.nodes if x.type == 'BSDF_PRINCIPLED')
        b.inputs['Base Color'].default_value = c4(color)
        b.inputs['Emission Color'].default_value = c4(color); b.inputs['Emission Strength'].default_value = strength
        MATS[name] = m
    return MATS[name]


def liquid():
    if 'brine' not in MATS:
        m = bpy.data.materials.new('brine'); m.use_nodes = True; n = N(m); b = next(x for x in m.node_tree.nodes if x.type == 'BSDF_PRINCIPLED')
        g = n.new('ShaderNodeNewGeometry'); a = n.noise(g.outputs['Position'], 2.4, 7); n.put(b.inputs['Base Color'], n.mix(n.ramp(a, .35, .7), c4('#063c40'), c4('#3aa39a'))); b.inputs['Roughness'].default_value = .08
        bp = n.new('ShaderNodeBump'); bp.inputs['Strength'].default_value = .5; bp.inputs['Distance'].default_value = .06; n.link(n.noise(g.outputs['Position'], 6, 4), bp.inputs['Height']); n.link(bp.outputs[0], b.inputs['Normal']); MATS['brine'] = m
    return MATS['brine']


ACCENT = {'red': '#8c2024', 'teal': '#1d6f6b'}


def M(key, army='red'):
    """The palette: ink iron, wreck timber, pale stone, bone, brass, and one army colour."""
    a = ACCENT[army]
    return {
        'iron': lambda: worn('iron', '#77707a', 0.6, 0.46, '#e0d6cb', 0.9, 0.5, 0.2, 'panels', (0.62, 0.38), 0.55),
        'dark': lambda: worn('dark', '#403a45', 0.5, 0.5, '#a89d98', 0.8, 0.3, 0.12),
        'paint': lambda: worn('paint' + army, a, 0.35, 0.5, '#b9a797', 0.95, 0.52, 0.3, 'panels', (0.42, 0.3), 0.7, 0.75),
        'timber': lambda: worn('timber', '#7d5a42', 0.0, 0.78, '#caa37c', 0.8, 0, 0.38, 'planks', (1.1, 0.15), 1.1, 1.0),
        'stone': lambda: worn('stone', '#9a8a86', 0.0, 0.85, '#dccdbf', 0.7, 0, 0.35, 'bricks', (0.46, 0.2), 0.8, 0.55),
        'slate': lambda: worn('slate', '#4d4a63', 0.1, 0.5, '#9d98ae', 0.6, 0, 0.22, 'bricks', (0.2, 0.13), 0.9, 0.5),
        'slab': lambda: worn('slab', '#66544a', 0.0, 0.92, '#8d7a69', 0.6, 0, 0.45, 'panels', (0.49, 0.49), 0.8, 0.75),
        'bone': lambda: worn('bone', '#c9b594', 0.0, 0.55, '#f1e6cf', 0.6, 0, 0.1, None, bump=0.35, vary=0.45, stain='#5c4030'),
        'bonedark': lambda: worn('bonedark', '#8d7759', 0.0, 0.6, '#d8c7a4', 0.75, 0, 0.0, None, bump=0.9, vary=0.8, stain='#2a1812'),
        'leather': lambda: worn('leather', '#5b4030', 0.0, 0.7, '#8a6a50', 0.5, 0, 0.1),
        'brass': lambda: worn('brass', '#8a6426', 0.95, 0.35, '#e2bd70', 0.9, 0.1, 0.1),
        'cloth': lambda: worn('cloth' + army, a, 0.0, 0.92, None, 0, 0, 0.12, None, bump=0.7, vary=0.85, stain='#2a1210'),
        'robe': lambda: worn('robe', '#8a7264', 0.0, 0.95, None, 0, 0, 0.15, None, bump=0.5),
        'lamp': lambda: glow('lamp', '#ff8a2c', 5),
        'window': lambda: glow('window', '#d8400c', 0.75),
        'brine': lambda: liquid(),
        'water': lambda: glow('water', '#0f9c98', 0.9),
    }[key]()


# ---- motion ----------------------------------------------------------------

POSE = {'mode': '', 'k': 0, 'f': 0.0}  # what the model is doing: walk, tir, repos, chute, racle, life; k = picture, f = part of the loop


def wave(turn=0.0, times=1):
    """Sine of the loop for whatever hangs or shakes; still when nothing moves."""
    return math.sin(2 * math.pi * (POSE['f'] * times + turn)) if POSE['mode'] in ('walk', 'racle', 'life') else 0.0


def roll():
    """How far tracks and wheels have turned, in cleats and spokes."""
    return POSE['f'] if POSE['mode'] == 'walk' else 0.0


def gait(t):
    """Foot along the ground (-1..1) and lift (0..1). On the ground half the cycle, going back at constant speed, so it never slides."""
    t %= 1
    if t < .5: return 1 - 4 * t, 0.0
    s = (t - .5) * 2; return -1 + 2 * s * s * (3 - 2 * s), math.sin(math.pi * s) ** .85


# ---- parts -----------------------------------------------------------------

def group(name, loc=(0, 0, 0), rot=0.0, scale=1.0):
    global _parent
    e = bpy.data.objects.new(name, None); bpy.context.scene.collection.objects.link(e)
    e.location = loc; e.rotation_euler = (0, 0, rot); e.scale = (scale,) * 3
    _parent = e
    return e


def finish(bm, mat, loc=(0, 0, 0), rot=(0, 0, 0), bevel=0.0, smooth=False, subd=0, solid=0.0):
    me = bpy.data.meshes.new('p'); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new('p', me); bpy.context.scene.collection.objects.link(o)
    o.parent = _parent; o.location = loc; o.rotation_euler = rot; me.materials.append(mat)
    if solid:
        s = o.modifiers.new('s', 'SOLIDIFY'); s.thickness = solid
    if bevel:
        b = o.modifiers.new('b', 'BEVEL'); b.width = bevel; b.segments = 2; b.limit_method = 'ANGLE'
    if subd:
        s = o.modifiers.new('u', 'SUBSURF'); s.levels = s.render_levels = subd
    if smooth:
        for p in me.polygons:
            p.use_smooth = True
    return o


def box(s, loc, mat, rot=(0, 0, 0), bevel=0.03, taper=1.0, taper_y=None):
    """Box standing on `loc`; `taper` narrows its top."""
    bm = bmesh.new(); ty = taper if taper_y is None else taper_y
    x, y, z = s[0] / 2, s[1] / 2, s[2]
    v = [bm.verts.new(p) for p in [(-x, -y, 0), (x, -y, 0), (x, y, 0), (-x, y, 0),
         (-x * taper, -y * ty, z), (x * taper, -y * ty, z), (x * taper, y * ty, z), (-x * taper, y * ty, z)]]
    for f in [(0, 1, 2, 3), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]:
        bm.faces.new([v[i] for i in f])
    return finish(bm, mat, loc, rot, bevel)


def cyl(r1, r2, h, loc, mat, rot=(0, 0, 0), seg=20, bevel=0.02):
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=seg, radius1=r1, radius2=max(r2, 0.001), depth=h)
    bmesh.ops.translate(bm, verts=bm.verts, vec=(0, 0, h / 2))
    return finish(bm, mat, loc, rot, bevel, smooth=False)


def ball(r, loc, mat, scale=(1, 1, 1), sub=3):
    bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=r)
    bmesh.ops.scale(bm, verts=bm.verts, vec=scale)
    return finish(bm, mat, loc, smooth=True)


def ring(R, r, loc, mat, rot=(0, 0, 0)):
    bm = bmesh.new(); A, B = 24, 8
    vs = [[bm.verts.new(((R + r * math.cos(b)) * math.cos(a), (R + r * math.cos(b)) * math.sin(a), r * math.sin(b)))
           for b in [2 * math.pi * j / B for j in range(B)]] for a in [2 * math.pi * i / A for i in range(A)]]
    for i in range(A):
        for j in range(B):
            bm.faces.new((vs[i][j], vs[(i + 1) % A][j], vs[(i + 1) % A][(j + 1) % B], vs[i][(j + 1) % B]))
    return finish(bm, mat, loc, rot, smooth=True)


def tube(pts, r, mat, r_end=None):
    cu = bpy.data.curves.new('t', 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = 1.0; cu.bevel_resolution = 3; cu.use_fill_caps = True
    s = cu.splines.new('NURBS'); s.points.add(len(pts) - 1); s.use_endpoint_u = True; s.order_u = 3; s.resolution_u = 6
    for i, p in enumerate(pts):
        s.points[i].co = (*p, 1); s.points[i].radius = r + ((r if r_end is None else r_end) - r) * i / (len(pts) - 1)
    o = bpy.data.objects.new('t', cu); bpy.context.scene.collection.objects.link(o); o.parent = _parent; cu.materials.append(mat)
    return o


def arch_profile(w, h, k=7):
    """Pointed arch outline in the XZ plane."""
    spring = h - w * 0.86; pts = [(-w / 2, 0), (w / 2, 0)]
    for i in range(k + 1):
        a = math.radians(60) * i / k; pts.append((-w / 2 + w * math.cos(a), spring + w * math.sin(a)))
    for i in range(1, k + 1):
        a = math.radians(60) * (1 - i / k); pts.append((w / 2 - w * math.cos(a), spring + w * math.sin(a)))
    return pts


def plate(pts, depth, loc, mat, rot=(0, 0, 0), bevel=0.0):
    bm = bmesh.new()
    f = bm.faces.new([bm.verts.new((x, 0, z)) for x, z in pts])
    r = bmesh.ops.extrude_face_region(bm, geom=[f])
    bmesh.ops.translate(bm, verts=[g for g in r['geom'] if isinstance(g, bmesh.types.BMVert)], vec=(0, depth, 0))
    return finish(bm, mat, loc, rot, bevel)


def window(w, h, loc, yaw=0.0, mat=None):
    """Lit gothic window: stone frame, glass, mullion. Faces -Y before `yaw`."""
    R = Matrix.Rotation(yaw, 3, 'Z'); at = lambda x, y, z: tuple(Vector(loc) + R @ Vector((x, y, z)))
    plate(arch_profile(w * 1.4, h * 1.18), 0.07, at(0, -0.05, -h * 0.07), M('dark'), (0, 0, yaw), 0.015)
    plate(arch_profile(w, h), 0.03, at(0, -0.075, 0), mat or M('window'), (0, 0, yaw))
    box((w * 0.1, 0.03, h * 0.95), at(0, -0.085, 0), M('dark'), (0, 0, yaw), 0)
    for z in (0.33, 0.62):
        box((w, 0.03, w * 0.09), at(0, -0.085, h * z), M('dark'), (0, 0, yaw), 0)


def finial(loc, s=1.0):
    """Our emblem: a ring pierced by a mast."""
    x, y, z = loc
    cyl(0.025 * s, 0.012 * s, 0.75 * s, (x, y, z), M('brass'), seg=8, bevel=0)
    ring(0.13 * s, 0.026 * s, (x, y, z + 0.42 * s), M('brass'), (math.pi / 2, 0, 0.6))


def spire(w, h, loc, mat=None, top=True):
    x, y, z = loc
    box((w * 1.16, w * 1.16, 0.1), (x, y, z), M('dark'), bevel=0.02)
    box((w, w, h), (x, y, z + 0.1), mat or M('slate'), taper=0.04, bevel=0.0)
    for sx in (-1, 1):
        for sy in (-1, 1):
            cyl(0.06 * w + 0.02, 0.0, w * 0.75, (x + sx * w * 0.52, y + sy * w * 0.52, z + 0.08), M('dark'), seg=6, bevel=0)
            for k in range(1, 6):  # crockets climbing the ridges
                f = 1 - k / 6.3
                cyl(0.035 * w + 0.008, 0.0, 0.1 * w + 0.05, (x + sx * w * 0.5 * f, y + sy * w * 0.5 * f, z + 0.08 + h * k / 6.3), M('bone'), (sy * -0.7, sx * 0.7, 0), 5, 0)
    if top:
        finial((x, y, z + h * 0.93), 0.6 + w * 0.5)


def tower(w, h, spire_h, loc, windows=2):
    x, y, z = loc
    box((w * 1.25, w * 1.25, 0.35), (x, y, z), M('stone'), taper=0.9)
    box((w, w, h), (x, y, z), M('stone'), taper=0.93, bevel=0.03)
    for lv in (0.45, 0.97):
        box((w * 1.1, w * 1.1, 0.09), (x, y, z + h * lv), M('dark'), bevel=0.02)
    for sx in (-1, 1):
        for sy in (-1, 1):
            box((w * 0.22, w * 0.22, h * 0.9), (x + sx * w * 0.5, y + sy * w * 0.5, z), M('stone'), taper=0.7)
    for i in range(windows):
        zz = z + h * (0.55 if i == 0 else 0.12); ww = w * 0.3
        for yaw, dx, dy in ((0, 0, -1), (math.pi / 2, 1, 0), (-math.pi / 2, -1, 0)):
            window(ww, h * 0.3, (x + dx * w * 0.49, y + dy * w * 0.49, zz), yaw)
    spire(w * 1.02, spire_h, (x, y, z + h))


def hull(L, W, H, loc, mat, rot=(0, 0, 0), t0=0.0, t1=1.0, solid=0.07, sheer=0.55, gaps=None):
    """Ship's hull lofted along X, keel at z=0. `gaps` tears planks away."""
    bm = bmesh.new(); A, B = 46, 14; grid = []
    for i in range(A + 1):
        t = t0 + (t1 - t0) * i / A
        beam = W / 2 * (max(0.0, 1 - abs(2 * t - 0.86) ** 2.7) ** 0.62 if t > 0.43 else (0.72 + 0.28 * math.sin(t / 0.43 * math.pi / 2)))
        beam = max(beam, 0.03); up = sheer * H * (max(0, t - 0.45) / 0.55) ** 2.2 + 0.12 * H * (max(0, 0.3 - t) / 0.3) ** 2
        row = []
        for j in range(B + 1):
            a = math.pi * (j / B - 0.5); c = math.sin(a)
            y = beam * math.copysign(abs(c) ** 0.7, c); z = H * (1 - math.cos(a) ** 0.85) + up * (0.35 + 0.65 * abs(c)) + (H * 0.5 * max(0, t - 0.86) / 0.14)* (1 - abs(c))
            row.append(bm.verts.new((L * (t - 0.5) + 0.12 * L * max(0, t - 0.8) * abs(c), y, z)))
        grid.append(row)
    for i in range(A):
        for j in range(B):
            if gaps and gaps(i / A, j / B):
                continue
            bm.faces.new((grid[i][j], grid[i + 1][j], grid[i + 1][j + 1], grid[i][j + 1]))
    return finish(bm, mat, loc, rot, solid=solid)


def sail(w, h, loc, mat, yaw=0.0, belly=0.35, torn=0.25, seed=1):
    """Hanging torn canvas."""
    bm = bmesh.new(); A, B = 18, 16; r = random.Random(seed)
    cut = [torn * r.random() for _ in range(A + 1)]
    g = [[bm.verts.new((w * (i / A - 0.5) * (1 - 0.12 * j / B), -belly * math.sin(math.pi * j / B * 0.9) * math.sin(math.pi * i / A) + 0.05 * math.sin(i * 1.7 + j), -h * (j / B) * (1 - cut[i] * (j / B) ** 2)))
          for j in range(B + 1)] for i in range(A + 1)]
    for i in range(A):
        for j in range(B):
            if j > 5 and r.random() < 0.035:
                continue
            bm.faces.new((g[i][j], g[i + 1][j], g[i + 1][j + 1], g[i][j + 1]))
    return finish(bm, mat, loc, (0, 0, yaw), smooth=True, solid=0.02)


def lantern(loc, s=1.0):
    x, y, z = loc
    box((0.12 * s, 0.12 * s, 0.17 * s), loc, M('lamp'), bevel=0)
    cyl(0.12 * s, 0.0, 0.12 * s, (x, y, z + 0.17 * s), M('dark'), seg=6, bevel=0)


def rivets(p0, p1, k, mat=None, r=0.03):
    for i in range(k):
        f = i / max(1, k - 1)
        ball(r, tuple(a + (b - a) * f for a, b in zip(p0, p1)), mat or M('brass'), sub=1)


def rock(r, loc, mat, seed, squash=0.7):
    bm = bmesh.new(); big = r > 0.7; bmesh.ops.create_icosphere(bm, subdivisions=7 if big else 4, radius=1)
    o = Vector((seed * 3.1, seed * 1.7, seed * 0.9))
    for v in bm.verts:
        d = v.co.normalized(); k = 1 + 0.55 * noise.noise(d * 1.3 + o) + 0.3 * abs(noise.noise(d * 3.1 + o)) + 0.1 * noise.noise(d * 8 + o)
        if big:  # weathered: ridges, ledges and pitting
            k += 0.16 * (1 - abs(noise.noise(d * 5 + o)) * 3) + 0.05 * noise.noise(d * 17 + o) + 0.025 * noise.noise(d * 40 + o); led = d.z * 6 + noise.noise(d * 2 + o); k += 0.05 * (min(1, (led % 1) * 3) - .5)
        v.co = Vector((d.x * k, d.y * k, d.z * k * squash)) * r
    return finish(bm, mat, loc, smooth=big)


def crystal_cluster(loc, mat, seed, s=1.0):
    r = random.Random(seed)
    for k in range(r.randint(7, 11)):
        a, d = r.random() * 6.28, r.random() * 0.55 * s; h = (1.25 - d / s) * r.uniform(0.6, 1.15) * s; w = h * r.uniform(0.13, 0.2)
        tilt = d / s * 1.0; p = (loc[0] + math.cos(a) * d, loc[1] + math.sin(a) * d, loc[2] - 0.08)
        rot = (-math.sin(a) * tilt, math.cos(a) * tilt, a)
        rot = (-math.sin(a) * tilt, math.cos(a) * tilt, 0)
        cyl(w, w * 0.8, h * 0.75, p, mat, rot, 6, 0.01)
        tip = Vector(p) + Matrix.Rotation(rot[1], 3, 'Y').to_4x4().to_3x3() @ (Matrix.Rotation(rot[0], 3, 'X') @ Vector((0, 0, h * 0.75)))
        cyl(w * 0.8, 0.0, h * 0.28, tuple(tip), mat, rot, 6, 0)
