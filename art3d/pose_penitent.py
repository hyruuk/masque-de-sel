"""The penitent, keyed by hand: walk 16, tir 10 (the blade hits on picture 5), repos 8, chute 10 (the last one is the corpse).

Everything is in the space of the figure before its scale: x ahead, y to its left, z up. s = -1 is its right side, the great sabre.
Angles in radians, as in pose.py: r = (roll, lean, yaw). Compass of arms and blades: 0 ahead, 90 left, -90 right, in degrees."""
import math
import bpy, bmesh
from mathutils import Vector, Matrix, noise
import kit
from kit import M, tube, ball, ring, box, cyl, plate, finish, worn
from pose import turn, bones, paces, smooth

TAU = 2 * math.pi
COUNT = {'tir': 10, 'repos': 8, 'chute': 10}
STEP = dict(step=.66, lift=1.0)  # reach of the foot; ground covered in a cycle = 2 * .66 / .6 * 1.05 * 62 = 143 px
TALL = .26  # how much higher than the old model it carries its hips
HIP, WAIST, NECK = Vector((-.05, 0, 1.2)), Vector((0, 0, 1.28)), Vector((.04, 0, 1.98))
way = lambda az, el=0: Vector((math.cos(math.radians(az)) * math.cos(math.radians(el)), math.sin(math.radians(az)) * math.cos(math.radians(el)), math.sin(math.radians(el))))


def key(hips=(0, 0, 0), hr=(0, 0, 0), cr=(0, 0, 0), nr=(0, 0, 0), R=(.35, -.5, 0), L=(.35, .5, 0), right=(-50, -35, .85, -15, -25), left=(50, -35, .8, 20, -15), cloth=(-.05, 0, 0), swing=(0, 0), ball=(-1.0, .12), **more):
    """R, L = foot: ahead, side, up, pitch. right, left = hand seen from the chest: compass, height, reach; then blade: compass, height, and which way its back looks (default up)."""
    return dict(hips=hips, hr=hr, cr=cr, nr=nr, feet={-1: (*R, 0, 0)[:4], 1: (*L, 0, 0)[:4]}, arms={-1: right, 1: left}, cloth=cloth, swing=swing, ball=ball, **more)


def walk(f):
    """Right foot lands at f = 0, left at .5. It drops onto each foot, the shock runs up the back, the whole trunk is thrown over the leg that carries."""
    c = lambda late=0, n=1: math.cos(TAU * n * (f - late)); q = lambda late=0: math.sin(TAU * (f - late)); t = (2 * f) % 1; jolt = math.exp(-((t - .13) / .1) ** 2); late = math.exp(-((t - .3) / .13) ** 2); feet = {}
    for i in (-1, 1):
        x, up, pitch, heel = paces((f + (0 if i < 0 else .5)) % 1, STEP); feet[i] = (x, i * (.4 + .1 * up), .5 * up + .26 * heel, pitch * .85)
    k = key(hips=(.03 * c(.1, 2), -.15 * q(.02), -.07 - .1 * c(.12, 2) - .1 * jolt), hr=(-.12 * q(.02), .1 + .07 * jolt, .3 * c()), cr=(.42 * q(.05), .1 + .22 * jolt - .05 * c(.35, 2), -.55 * c(.04)), nr=(-.34 * q(.12), -.12 + .42 * late, .3 * c(.03)),
            right=(-62 - 42 * c(.06), -42 + 10 * q(.1), 1.0, -12 - 34 * c(.12), -20 - 12 * c(.16) + 10 * late), left=(58 - 44 * c(.06), -40, .95, 14 - 30 * c(.12), -14 + 14 * c(.16) + 8 * late),
            cloth=(-.22 - .16 * c(.25, 2), .3 * q(.2), .2 * math.exp(-((t - .22) / .12) ** 2)), swing=(.55 * c(.3, 2) - .15, .6 * q(.24)), ball=(-1.25 + .16 * c(.3, 2), .12 + .2 * q(.25)))
    k['feet'] = feet; return k


def tir(n):
    """One blow. 0 gathers, 1 to 3 winds up behind its back and holds, 4 the hips go first, 5 HIT, 6 and 7 the blade drags the body round, 8 catches itself, 9 comes back."""
    return (lambda: key((-.05, -.03, -.16), (0, .12, -.15), (0, .22, -.35), (0, -.1, .4), (-.4, -.5), (.4, .45), (-85, -25, .95, -50, 0), (35, -20, .9, 25, 0), (-.05, .05, 0), (.1, -.1)),
            lambda: key((-.2, -.1, -.24), (.05, .05, -.4), (.12, .05, -.8), (0, -.1, 1.0), (-.55, -.52), (.45, .45), (-120, 5, 1.05, -115, 35), (20, 0, 1.05, 15, 12), (.1, .2, .05), (.3, -.35)),
            lambda: key((-.32, -.16, -.34), (.1, -.05, -.55), (.22, -.12, -1.0), (-.1, 0, 1.35), (-.6, -.55), (.5, .45, .1, -.35), (-138, 22, 1.1, -195, 28), (5, 8, 1.15, 10, 22), (.05, .15, .0), (.1, -.3)),
            lambda: key((-.38, -.18, -.44), (.12, -.05, -.62), (.26, -.05, -1.12), (-.1, .1, 1.5), (-.6, -.55), (.55, .45, .26, -.5), (-145, 26, 1.1, -210, 24), (0, 14, 1.2, 5, 30), (.0, .0, -.05), (.0, .05)),
            lambda: key((.1, -.02, -.24), (0, .2, .1), (.1, .25, -.55), (0, -.1, .4), (-.6, -.55, .16, .6), (.95, .42, .22, -.3), (-92, 8, 1.2, -138, 8), (75, 0, 1.0, 60, 20), (-.3, -.2, .1), (-.4, .4), smear=45),
            lambda: key((.42, .06, -.36), (-.05, .3, .45), (-.1, .32, .3), (0, -.2, -.5), (-.6, -.52, .28, 1.0), (1.05, .42), (-14, -4, 1.32, 4, -4), (135, -5, 1.05, 160, 15), (-.45, -.35, .25), (-.6, .6), smear=65),
            lambda: key((.45, .14, -.36), (-.12, .3, .8), (-.3, .35, .75), (0, -.1, -.6), (-.4, -.45, .34, 1.1), (1.05, .42), (62, -14, 1.2, 108, -10), (190, -10, 1.0, 215, 5), (-.15, -.65, .35), (-.2, .8), smear=60),
            lambda: key((.42, .3, -.42), (-.25, .35, 1.0), (-.4, .4, .95), (0, .2, -.5), (.25, -.55, .42, .5), (1.05, .45), (95, -28, 1.1, 172, -14), (215, -10, 1.0, 235, 0), (.2, -.6, .25), (.4, .7), smear=30),
            lambda: key((.42, .05, -.52), (.1, .4, .6), (.15, .55, .4), (0, .5, -.3), (.85, -.62), (1.0, .55), (55, -40, 1.0, 95, -9), (150, -25, 1.0, 130, -10), (.25, .3, .1), (.5, -.4)),
            lambda: key((.18, -.03, -.24), (.03, .22, .15), (.05, .35, 0), (0, .15, 0), (.2, -.52, .14, .3), (.6, .48), (-20, -40, .9, 25, -25), (80, -35, .9, 50, -12), (.05, .2, 0), (.2, -.3)))[n]()


def repos(n):
    """0 1 breathes, 2 the head falls, 3 asleep and tipping over, 4 starts awake, 5 looks behind, 6 7 scrapes one blade along the other."""
    low = (-48, -38, .95, -8, -38)
    return (lambda: key((0, 0, .02), (0, 0, 0), (0, -.06, -.1), (0, -.12, .1), (-.2, -.45), (.25, .45), low, (55, -38, .9, 15, -28), (0, 0, .06)),
            lambda: key((0, .04, -.1), (0, .1, 0), (0, .24, -.1), (0, .12, .1), (-.2, -.45), (.25, .45), (-46, -46, .95, -8, -30), (58, -48, .9, 15, -22), (-.03, 0, -.04)),
            lambda: key((-.02, -.05, -.14), (0, .12, 0), (.12, .36, -.15), (.1, .75, 0), (-.2, -.45), (.25, .45), (-44, -52, .95, -5, -26), (50, -56, .85, 10, -18), (.0, -.05, -.05)),
            lambda: key((.05, -.24, -.24), (-.05, .15, -.1), (.48, .5, -.2), (.4, .85, -.1), (-.2, -.45), (.25, .5, .06, .3), (-52, -58, .95, -20, -20), (35, -66, .9, 0, -14), (.1, -.25, 0), (.3, -.5)),
            lambda: key((-.12, .1, .06), (0, -.1, .1), (-.2, -.3, .2), (0, -.45, .1), (-.4, -.55), (.25, .55, .24, -.4), (-75, 12, 1.15, -40, 38), (85, 12, 1.1, 60, 40), (-.2, .3, .4), (-.6, .7)),
            lambda: key((-.05, 0, -.1), (0, .05, -.2), (.05, .05, -.6), (0, 0, -.95), (-.4, -.52), (.3, .5), (-80, -15, 1.0, -65, 5), (30, -25, .9, 5, -5), (.1, -.2, .05), (.4, -.5)),
            lambda: key((-.02, .0, -.12), (0, .08, 0), (0, .16, .25), (.15, .4, -.3), (-.3, -.48), (.3, .48), (-10, -12, .95, 62, 22), (30, 2, .75, -48, 12), (.05, .1, 0), (.1, .1)),
            lambda: key((-.02, .06, -.08), (0, .05, .1), (-.1, .08, .5), (.3, .3, -.5), (-.3, -.48), (.3, .48), (-16, -10, .95, 62, 26), (62, 14, 1.1, -30, 30), (-.05, .15, .05), (-.2, .3)))[n]()


PLANT = ((1.3, -.95, 1.62), (.12, .1, -1), (-1, 0, .1))  # hilt, way of the point, back of the blade: it stands in the ground
KNEEL = (.7, 0, -1)


def chute(n):
    """0 hit, 1 reels, 2 the right knee gives, 3 it is down and the blade goes into the ground, 4 hangs on it, 5 the left knee, 6 kneels, 7 falls, 8 lands full length, 9 the corpse."""
    tilt = lambda a: ((1.3 + .3 * a, -.95 - .1 * a, 1.62 - .1 * a), (.12 - .4 * a, .1 + .1 * a, -1), (-1, 0, .1))
    return (lambda: key((-.18, .05, .02), (0, -.15, -.2), (-.15, -.4, -.4), (0, -.6, -.2), (-.45, -.5), (.4, .45, .2, -.4), (-95, 25, 1.2, -70, 50), (95, 20, 1.15, 80, 45), (.25, .1, .2), (.6, .3)),
            lambda: key((-.3, -.12, -.2), (.1, 0, .2), (.35, .1, .5), (.3, .3, .4), (-.75, -.6), (.35, .5), (-60, 30, 1.15, -20, 60), (120, -10, 1.0, 120, 0), (.1, -.3, .1), (-.4, -.6)),
            lambda: key((-.1, -.2, -.5), (.28, .15, .1), (.3, .3, .3), (.2, .4, .2), (-.8, -.5, .16, .9), (.45, .5), (-20, 5, 1.2, 0, -45), (100, -20, 1.0, 95, -20), (-.1, -.2, .15), (-.4, -.3), bend={-1: KNEEL}),
            lambda: key((.0, -.12, -.72), (.2, .2, 0), (.12, .4, .1), (0, .75, 0), (-.95, -.45, .05, 1.7), (.5, .52), (0, 0, 0), (75, -45, 1.0, 45, -35), (.1, .1, -.1), (.4, .3), bend={-1: KNEEL}, stuck=PLANT),
            lambda: key((-.04, -.1, -.68), (.18, .1, 0), (.05, .15, .1), (0, -.35, .1), (-.95, -.45, .05, 1.7), (.5, .52), (0, 0, 0), (60, -52, 1.0, 40, -35), (0, 0, 0), (0, 0), bend={-1: KNEEL}, stuck=PLANT),
            lambda: key((.05, .12, -.72), (-.2, .2, .1), (-.35, .4, .1), (-.2, .6, 0), (-.95, -.45, .05, 1.7), (-.5, .5, .12, 1.3), (0, 0, 0), (70, -40, 1.05, 45, -30), (0, .2, .1), (.1, .5), bend={-1: KNEEL, 1: KNEEL}, stuck=PLANT, oil=.35),
            lambda: key((.05, 0, -.76), (0, .15, 0), (.05, .45, 0), (.1, .95, 0), (-.95, -.45, .05, 1.7), (-.9, .45, .05, 1.7), (0, 0, 0), (60, -65, 1.0, 60, -25), (0, 0, -.1), (0, 0), bend={-1: KNEEL, 1: KNEEL}, stuck=tilt(.15), oil=.5, dim=True),
            lambda: key((.1, 0, -.72), (0, .7, .02), (.0, .45, 0), (0, -.2, 0), (-1.15, -.45, .1, 1.8), (-1.1, .45, .12, 1.8), (0, 0, 0), (45, 5, 1.15, 40, 15), (-.35, 0, .45), (-.6, 0), bend={-1: KNEEL, 1: KNEEL}, stuck=tilt(.4), oil=.6, dim=True),
            lambda: key((-.05, 0, -.66), (.05, 1.4, .04), (.0, -.04, .05), (0, -.35, .2), (-1.55, -.42, .22, 2.0), (-1.5, .48, .3, 2.0), (0, 0, 0), (55, 0, 1.15, 38, 10), (-.1, .1, .6), (-.5, .3), bend={-1: KNEEL, 1: KNEEL}, stuck=tilt(.75), oil=.8, dim=True, dust=True),
            lambda: key((-.05, .02, -.74), (.1, 1.5, .06), (.08, -.1, .08), (.2, -.12, .5), (-1.6, -.5, .02, 1.9), (-1.42, .55, .02, 1.9), (0, 0, 0), (62, -6, 1.15, 25, -4), (.05, .12, -.16), (0, 0), bend={-1: KNEEL, 1: KNEEL}, stuck=tilt(.6), oil=1.0, dim=True))[n]()


def pose():
    P = kit.POSE; m = P['mode']; return walk(P['f']) if m == 'walk' else {'tir': tir, 'repos': repos, 'chute': chute}[m](P['k']) if m in COUNT else repos(0)


# ---- from the pose to frames and parts ---------------------------------------

def frame(X, root):
    e = bpy.data.objects.new('joint', None); bpy.context.scene.collection.objects.link(e); e.parent = root; e.matrix_local = X; kit._parent = e; return e


def rig():
    """Poses the skeleton: matrices of hips, chest, head and the points of the limbs, all in the space of the figure."""
    s = pose(); up = TALL * (0 if s.get('bend') else 1); H = Matrix.Translation(Vector(s['hips']) + Vector((0, 0, up))) @ turn(HIP, s['hr']); C = H @ turn(WAIST, s['cr']); N = C @ turn(NECK, s['nr']); s['H'], s['C'], s['N'] = H, C, N; s['legs'], s['hold'] = {}, {}
    for i in (-1, 1):
        x, y, up, pitch = s['feet'][i]; hip = H @ Vector((-.05, i * .3, 1.2)); ank = Vector((x, y, .13 + up)); R = Matrix.Rotation(pitch, 3, 'Y'); hock = ank + R @ Vector((-.3, 0, .37)); hock.z = max(.13, hock.z)
        knee, _ = bones(hip, hock, .7, .95, Vector(s.get('bend', {}).get(i, (1, i * .25, .15)))); knee.z = max(.15, knee.z); s['legs'][i] = (hip, knee, hock, ank, R)
        sh = C @ Vector((0, i * .55, 1.92)); az, el, far, *b = s['arms'][i]; mid = C @ Vector((.05, 0, 1.75))
        if i < 0 and s.get('stuck'): ha, d, back = (Vector(v) for v in s['stuck'])
        else: ha, d, back = mid + way(az, el) * far, way(*b[:2]), Vector((0, 0, 1))
        grip = ha if not (s.get('stuck') and i < 0 and kit.POSE['k'] >= 8) else Vector((1.12, -.62, .14))  # the hand has let go of the planted blade
        el_, hand = bones(sh, grip, .62, .66, Vector((-.5, i * .9, -.35)) if not s.get('dim') else Vector((0, i, .4)))
        if not s.get('stuck') or i > 0: ha = hand
        X = d.normalized(); Y = back.cross(X).normalized(); Z = X.cross(Y); B = Matrix((X, Y, Z)).transposed().to_4x4(); B.translation = ha; s['hold'][i] = (sh, el_, hand, B)
    return s


def flow(o, top, high, by):
    """Cloth comes late: the lower a point hangs, the further it is carried."""
    for v in o.data.vertices: f = min(1.2, max(0, (top - v.co.z) / high)); v.co += Vector(by) * f ** 1.6


def rag(at, w, length, by, mat, seed):
    """Torn strip hanging from `at`, thrown towards `by`."""
    bm = bmesh.new(); G = []; n = 7
    for j in range(n + 1):
        f = j / n; p = Vector(at) + Vector((0, 0, -length * f)) + Vector(by) * f ** 1.6; ww = w * (1 - .55 * f) * (1 + .3 * noise.noise(Vector((seed * 3.1, f * 4, 0)))); G.append([bm.verts.new(p + Vector((.05 * math.sin(f * 7 + seed), k * ww / 2, 0))) for k in (-1, 0, 1)])
    for a, b in zip(G, G[1:]):
        for k in (0, 1): bm.faces.new((a[k], a[k + 1], b[k + 1], b[k]))
    return finish(bm, mat, smooth=True, solid=.022)


def dangle(at, length, swing, mat, r=.055, k=8):
    """Loose end of chain, a pendulum behind the body."""
    p = Vector(at)
    for i in range(k):
        f = (i + .5) / k; a, b = swing[0] * f ** .5, swing[1] * f ** .5; q = p + Vector((math.sin(a), math.sin(b), -math.cos(a) * math.cos(b))) * length * f; ring(r, r * .36, tuple(q), mat, (math.pi / 2 * (i % 2), .5 + a, i * .4))


def smear(s, turned):
    """What the eye keeps of the blade: a band behind it, from its middle to its point, fading over the `turned` degrees it has just crossed."""
    B = s['hold'][-1][3]; mid = s['C'] @ Vector((.05, 0, 1.75)); tip, half = B @ Vector((2.0, 0, .36)) - mid, B @ Vector((1.0, 0, .05)) - mid; n = 7
    for j in range(n):
        m = bpy.data.materials.new('smear'); m.use_nodes = True; p = next(x for x in m.node_tree.nodes if x.type == 'BSDF_PRINCIPLED'); p.inputs['Base Color'].default_value = (.8, .72, .66, 1); p.inputs['Alpha'].default_value = .22 * (1 - j / n) ** 1.5; p.inputs['Roughness'].default_value = 1
        bm = bmesh.new(); G = []
        for i in range(5): f = (j + i / 4) / n; R = Matrix.Rotation(-math.radians(turned) * f, 3, 'Z'); a = R @ tip; G.append([bm.verts.new(mid + a), bm.verts.new(mid + (R @ half).lerp(a, f))])
        for u, v in zip(G, G[1:]): bm.faces.new((u[0], u[1], v[1], v[0]))
        finish(bm, m, smooth=True).visible_shadow = False
