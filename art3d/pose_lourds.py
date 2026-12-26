"""How the heavy vehicles move: tracks stay on the ground, the hull rides its springs above them, everything loose arrives late, and the crew pays for it.

Builders in models.py and assets.py call start(unit), then at('joint', pivot) before the parts that belong to that joint; out of these sets (wrecks, portraits) every call does nothing.
Tables, one row or value per picture. Angles in degrees: roll = left side up, up = nose up, yaw = to the left; crew: lean = forward. Shot: picture 0 is the shot itself."""
import math
import bpy
from mathutils import Vector, Euler
import kit, pose as J

COUNT = {'carene': {'walk': 8, 'tir': 6, 'repos': 6}, 'bombarde': {'walk': 8, 'tir': 6, 'repos': 6}, 'bombarde-ancre': {'': 1, 'tir': 8, 'repos': 6}, 'racleuse': {'walk': 8, 'racle': 8, 'repos': 6}}
CLEATS = 3  # cleats of track laid in one loop of the walk
D = math.pi / 180
S = None  # state of the picture being built
_roll = kit.roll


def mode(name):
    """'bombarde-ancre-tir-red' -> 'tir'"""
    p = name.split('-'); return next((q for q in p if q in ('tir', 'repos', 'racle')), '' if 'ancre' in p else 'walk')


def register(units):
    for u, c in COUNT.items():
        for a in ('red', 'teal'):
            v = units.get(f'{u}-{a}')
            for p, n in c.items():
                if v: units[f'{u}-{a}' if p in ('walk', '') else f'{u}-{p}-{a}'] = (*v[:4], n, 16)


# ---- tables ------------------------------------------------------------------
# hull: x, z, roll, up, yaw. gun: run back, up. lid: how far open. mast: tilt forward, whip of the flag. pipe: roll, up. load: offset up of what is stowed.
# crew: list of people; up, lean, roll, yaw; head nod, turn; hands right and left (forward, left, up; shoulders at .40); hat = how high it jumps; tool.

RIM_R, RIM_L = (.2, -.27, .02), (.2, .27, .02)
EAR_R, EAR_L = (.04, -.23, .72), (.04, .23, .72)  # hands clapped on hat and ears, wide enough to be seen from above
def man(up=0, lean=0, roll=0, yaw=0, nod=0, look=0, R=RIM_R, L=RIM_L, hat=0, tool=None, aim=(1, 0, 0), ash=0, x=0, y=0): return dict(locals())

RIDE = dict(  # climbs, hangs, slams down nose first, comes back up
    hull=[(0, .02, 3, 3, 0), (-.02, .10, 6, 8, 0), (0, .16, 4, 9, 1), (.02, .11, -2, 2, 1), (.03, -.02, -6, -7, 0), (.02, -.07, -5, -9, -1), (0, -.02, -1, -5, -1), (0, .02, 1, -1, 0)],
    gun=[(0, -2), (0, -5), (0, -3), (0, 4), (0, 7), (0, 1), (0, -4), (0, -2)], turret=[0, 3, 5, 3, -2, -6, -4, -1],
    lid=[100, 128, 135, 105, 62, 74, 110, 92], mast=[(-6, 5), (-15, 25), (-9, 35), (9, 10), (22, -25), (12, -38), (-8, -15), (-10, 0)], pipe=[(7, 0), (-6, -7), (9, -12), (-4, 5), (-14, 14), (11, 6), (-8, -6), (4, -3)], load=[0, .0, .05, .13, .06, 0, .03, 0],
    crew=[[man(0, 5, 5, 0), man(.02, -14, 10, 0, -12), man(.08, -26, 6, 8, -20, 0, (-.05, -.42, .74), hat=.03), man(.14, -4, -8, 6, 0, 0, (.12, -.44, .8), (.05, .46, .62), .14), man(-.10, 30, -15, 0, 22, 0, hat=.2), man(-.17, 40, -8, 0, 25, hat=.03), man(-.07, 24, 0, 0, 5, 0, RIM_R, (.14, .06, .74)), man(0, 10, 4, 0, 0, 0, RIM_R, (.12, .09, .78))],
          [man(.04, 12, -6, 0), man(.0, -20, -12, 0, -15, 0, RIM_R, (-.05, .44, .7)), man(.12, -10, 6, 0, -15, 0, (.1, -.45, .7), (.05, .45, .78), .06), man(.16, 14, 12, 0, 10, 0, (.1, -.4, .78), hat=.18), man(-.08, 38, 8, 0, 25, hat=.12), man(-.14, 28, 0, 0, 10), man(-.05, 6, -6, 0), man(.02, 0, -9, 0)]])

SHOT = dict(  # thrown back on its springs, then dives
    hull=[(-.10, .03, 0, 7, 0), (-.34, .10, 3, 16, 2), (-.27, .08, 3, 10, 2), (.03, -.05, -2, -8, 0), (.09, -.07, -1, -11, -1), (.02, 0, 0, -3, 0)],
    gun=[(.45, 3), (.86, 7), (.76, 5), (.5, -2), (.22, -4), (.05, 0)], turret=[0, 2, 3, 0, -2, 0],
    lid=[70, 135, 140, 85, 62, 95], mast=[(16, 0), (32, -30), (6, -45), (-26, 20), (-16, 40), (6, 10)], pipe=[(0, 6), (6, 18), (-10, 8), (8, -16), (-6, -10), (3, 3)], load=[.02, .16, .1, .0, .06, 0],
    crew=[[man(-.24, 24, 0, 0, 25, 0, EAR_R, EAR_L), man(-.40, 30, 8, 0, 25, 0, EAR_R, EAR_L, .22), man(-.44, 22, 10, 0, 25, 0, EAR_R, EAR_L, .10), man(-.34, 34, -8, 0, 20, 0, EAR_R, EAR_L), man(-.2, 26, -4, 0, 0, 0, EAR_R, EAR_L), man(-.04, 0, 0, 0, -10, 25, (.2, -.36, .5), EAR_L)],
          [man(-.2, 30, 0, 0, 25, 0, EAR_R, EAR_L), man(-.34, 42, -10, 0, 25, 0, EAR_R, EAR_L, .16), man(-.38, 34, -8, 0, 25, 0, EAR_R, EAR_L), man(-.3, 24, 8, 0, 20, 0, EAR_R, EAR_L), man(-.12, 12, 4, 0, 0, 0, EAR_R, EAR_L), man(0, 0, 0, 0, 0, -25, EAR_R, (.2, .36, .5))]])

def bang(turn):
    """Engine idles; the crew looks out to the left, to the right, turns to the engine, bangs it twice."""
    up = dict(R=(-.12, -.24, .8), L=(.28, .22, .1), tool='spanner', aim=(-.35, 0, 1)); hit = dict(R=(.42, -.06, .3), L=(.12, .3, .12), tool='spanner', aim=(1, 0, -.35))
    return dict(
        hull=[(0, .02, 1.6, 1, 0), (0, -.02, -1.6, -1, 0), (0, .02, 1.6, .6, 0), (.02, -.05, -2, 4, 0), (0, .02, 1.6, -1, 0), (.02, -.06, -4, 5, 0)], gun=[(0, 0), (0, -1.5), (0, 0), (0, -4), (0, 1), (0, -4)], turret=[0] * 6,
        lid=[112, 106, 114, 100, 116, 98], mast=[(2, 0), (-2, 18), (2, 30), (-7, 12), (4, -10), (-7, -18)], pipe=[(4, 0), (-4, 0), (4, 0), (-12, 16), (6, -8), (12, 20)], load=[0, .0, .0, .05, 0, .06],
        crew=[[man(.08, 8, -10, 52, 0, 14, (.26, -.12, .7), (.26, .2, .05)), man(.12, 22, 12, -58, 0, -14, (.26, -.2, .05), (.27, .1, .7)), man(.1, -14, 0, turn, -10, 0, **up), man(.0, 44, 0, turn, 15, 0, hat=.05, **hit), man(.13, -20, 0, turn, -10, 0, **up), man(-.02, 50, 0, turn, 20, 0, hat=.1, **hit)],
              [man(.0, 6, 5, 20), man(.0, -12, 0, 10, -28, 0, (.0, -.3, 0), (.22, .05, .62)), man(0, -8, 0, 0, -20, 0, (.0, -.3, 0), (.22, .05, .62)), man(-.1, 20, -8, -20, 10, 0, EAR_R, EAR_L), man(-.04, 10, 0, -40, 0, 0, EAR_R, EAR_L), man(-.12, 24, -8, -20, 15, 0, EAR_R, EAR_L)]])

BANG = {'carene': 176, 'bombarde': 200, 'bombarde-ancre': 200, 'racleuse': 185}
STILL = dict(hull=[(0, 0, 0, 0, 0)], gun=[(0, 0)], turret=[0], lid=[110], mast=[(0, 0)], pipe=[(0, 0)], load=[0], crew=[[man(0, 4, 0, 14)], [man(0, 8, 0, -16, 0, 0, (.24, -.1, .3), (.24, .1, .3))]])

UP = (.12, -.13, .84), (.12, .13, .84)
MORTAR = dict(  # 0 the shot, 1-3 the recoil, 4 two people grey with powder ash come up, 5 cough, 6 the next ball goes in, 7 down, hands on the ears
    hull=[(0, -.08, 0, 2, 0), (-.05, -.2, 4, 7, 0), (-.02, -.15, 3, 4, 0), (.03, .16, -5, -6, 0), (0, -.05, 2, 2, 0), (0, .02, 0, 0, 0), (0, -.02, -1, 0, 0), (0, 0, 0, 0, 0)],
    gun=[(.3, 0), (.62, -5), (.55, -4), (.25, 5), (.1, 0), (0, 0), (-.0, -2), (0, 0)], turret=[0] * 8, lid=[110] * 8, mast=[(14, 0), (34, -30), (12, -50), (-28, 25), (12, 40), (-5, 10), (2, -10), (0, 0)], pipe=[(0, 0)] * 8, load=[0, .02, .24, .34, .05, 0, 0, 0],
    crew=[[man(-.22, 40, 0, 0, 20, 0, EAR_R, EAR_L), man(-.3, 55, 8, 0, 25, 0, EAR_R, EAR_L, .2), man(-.32, 50, 14, 0, 25, 0, EAR_R, EAR_L, .34, ash=1), man(.1, -30, -14, 0, -20, 0, (.0, -.45, .7), (.0, .45, .7), .3, ash=1), man(.08, -6, 0, 10, -12, 0, (.1, -.44, .3), (.1, .44, .3), ash=1), man(-.05, 42, 0, 14, 25, 0, (.22, -.02, .5), (.2, .25, -.05), ash=1), man(.5, 30, 0, 0, -10, 0, *UP, tool='ball', x=.30, y=.27), man(-.18, 28, 0, 0, 12, 0, EAR_R, EAR_L)],
          [man(-.18, 34, 0, 0, 20, 0, EAR_R, EAR_L), man(-.28, 48, -10, 0, 25, 0, EAR_R, EAR_L, .12), man(-.3, 44, -14, 0, 25, 0, EAR_R, EAR_L, .25, ash=1), man(.16, -24, 16, 0, -20, 0, (.0, -.45, .75), (.0, .45, .75), .36, ash=1), man(.04, 4, 0, -20, 0, -25, (.24, -.1, .1), (.12, .12, .7), ash=1), man(.04, -14, 0, -10, -20, 25, (.0, -.3, 0), (.18, .06, .56), ash=1), man(-.05, 12, 0, 20, -10, 20, (.24, -.1, .3), EAR_L), man(-.16, 24, 0, 0, 12, 0, EAR_R, EAR_L)]])

RACLE = dict(  # 0 jaw up, 1 falls, 2 bites, 3 pushes, stern in the air, 4 tears loose, 5 heaves, 6 high, 7 throws behind
    hull=[(0, .02, 1, 3, 0), (.02, .02, 0, -2, 0), (.08, -.04, 3, -8, 0), (.16, .02, -4, -11, 2), (.04, .02, 4, -5, -2), (-.10, .02, -3, 6, -1), (-.14, .06, 2, 11, 0), (-.05, .03, -2, 7, 0)],
    gun=[(0, 34), (0, 4), (0, -9), (0, -4), (0, 3), (0, 20), (0, 42), (0, 52)], turret=[0] * 8, lid=[110] * 8, mast=[(5, 0), (-8, 15), (18, -10), (10, -30), (-14, -20), (-20, 10), (-8, 30), (12, 15)], pipe=[(3, 0), (-5, -4), (9, 10), (-10, 6), (12, -8), (-8, -10), (6, -4), (-5, 6)], load=[0] * 8,
    crew=[[man(.06, -14, 0, 180, -10, 0, (-.12, -.2, .72), (.1, .1, .8), .08, 'shovel', ), man(.0, 10, 0, 90, 5, 0, (-.05, -.2, .5), (.26, .05, .4), 0, 'shovel'), man(-.1, 44, 0, 20, 15, 0, (.05, -.22, .42), (.3, .08, .1), 0, 'shovel'), man(-.18, 58, 0, 0, 20, 0, (.12, -.2, .42), (.36, .06, .08), 0, 'shovel'), man(-.12, 46, -6, 0, 15, 0, (.08, -.22, .3), (.36, .08, .14), 0, 'shovel+'), man(0, 12, -8, 30, -5, 0, (.02, -.24, .2), (.3, .1, .32), 0, 'shovel+'), man(.08, -14, 0, 90, -15, 0, (.05, -.2, .3), (.26, .1, .6), .04, 'shovel+'), man(.12, -26, 0, 150, -20, 0, (.0, -.2, .55), (.16, .1, .84), .12, 'shovel*')]])

def table(unit, m):
    if m == 'walk': return {**RIDE, 'hull': [(x, z * 1.35, r * 1.4, u * 1.35, y * 2) for x, z, r, u, y in RIDE['hull']]}
    if m == 'repos': return bang(BANG[unit])
    if m == 'racle': return RACLE
    if m == 'tir': return MORTAR if unit == 'bombarde-ancre' else SHOT
    return STILL


# ---- joints ------------------------------------------------------------------

def start(unit, army='red', shared=False):
    """Called first by a builder. shared: one bake for both armies, clothes take the colour that is changed afterwards."""
    global S; name = kit.POSE.get('lourd'); S = None; kit.roll = _roll
    if not name: return
    m, k = mode(name), kit.POSE['k']; T = table(unit, m); S = dict(unit=unit, mode=m, k=k, army=army, shared=shared, root=kit._parent, joints={}, **{n: v[k] for n, v in T.items() if n != 'crew'}, crew=[c[k] for c in T['crew']]); n = COUNT[unit][m]
    if unit.startswith('bombarde'): x, z, *q = S['hull']; S['hull'] = (x, max(z, -.04) + .1, *q)  # its mudguards lie on the tracks: never through them
    S['roll'] = k / n * CLEATS if m == 'walk' else 0; r = S['roll']; kit.roll = lambda: r


def on(): return S is not None


def joint(name, pivot, r, off, parent):
    e = J.frame(pivot, (r[0] * D, -r[1] * D, r[2] * D), parent); e.location += Vector(off); S['joints'][name] = e; return e


def at(name, pivot=(0, 0, 0), axis=None):
    """What is built next belongs to this joint. axis: direction in which the gun runs back."""
    if S is None: return
    if name in S['joints']: kit._parent = S['joints'][name]; return
    H = S['joints'].get('hull')
    if name == 'ground': kit._parent = S['root']; return
    if name == 'hull': x, z, ro, up, yaw = S['hull']; e = joint(name, pivot, (ro, up, yaw), (x, 0, z), S['root'])
    elif name == 'turret': e = joint(name, pivot, (0, 0, S['turret']), (0, 0, 0), H)
    elif name == 'gun': b, up = S['gun']; e = joint(name, pivot, (0, up, 0), Vector(axis or (-1, 0, 0)).normalized() * b, S['joints'].get('turret', H))
    elif name == 'mast': e = joint(name, pivot, (S['mast'][0] * .4, -S['mast'][0], 0), (0, 0, 0), H)
    elif name.startswith('pipe'): ro, up = S['pipe']; i = 1 if name == 'pipe' else -1; e = joint(name, pivot, (ro * i, up, 0), (0, 0, .004 * abs(up)), H)
    elif name == 'load': v = S['load']; e = joint(name, pivot, (v * 60, v * 50, 0), (0, 0, v), H)
    elif name == 'chain': ro, up, = S['pipe']; e = joint(name, pivot, (ro * 1.6, up * 1.2, 0), (0, 0, 0), H)
    kit._parent = e


def whip(): return math.pi + (S['mast'][1] * D if S else 0)


# ---- hatch and crew ------------------------------------------------------------

def hatch(p, r, mat, who=0, parent='turret'):
    x, y, z = p; up = kit._parent; dark, iron = kit.M('dark'), kit.M('iron'); kit.cyl(r * 1.12, r * 1.05, .1, p, iron, seg=18); kit.cyl(r * .92, r * .92, .02, (x, y, z + .092), kit.MATS['mortar'], seg=18, bevel=0)
    h = (x - r * 1.1, y, z + .1); kit._parent = joint('lid', h, (0, S['lid'], 0), (0, 0, 0), up); kit.cyl(r * 1.08, r * 1.0, .05, (x, y, z + .11), mat, seg=18); kit.ring(r * .5, .025, (x, y, z + .18), iron); kit._parent = up; crew((x, y, z + .06), who)


def crew(p, who=0, s=1.42):
    """One of the crew from the belt up, larger than life; the waist is at p."""
    import models as A
    P = S['crew'][who]; up = kit._parent; A.cast(S['army']); m = kit.MATS; red = S['army'] == 'red'; tube, ball = kit.tube, kit.ball
    soot = A.surf('soot', ['#5a5452', '#6b6462', '#474241'], 0, .9, .2, grime=.3, dust=.05, bump=.2); skin = m['skin0' if who == 0 else 'skin2']; coat = kit.M('cloth', S['army']) if S['shared'] else m['coat0'] if who == 0 else m['coat1']; sleeve = coat if who == 0 else m['shirt']
    e = bpy.data.objects.new('crew', None); bpy.context.scene.collection.objects.link(e); e.parent = up; e.scale = (s,) * 3; e.rotation_euler = Euler((P['roll'] * D, P['lean'] * D, P['yaw'] * D)); e.location = Vector(p) + Vector((P['x'], P['y'], P['up'])); kit._parent = e
    rows = [[(rx * math.cos(a), ry * math.sin(a), z) for a in [2 * math.pi * k / 16 for k in range(16)]] for z, rx, ry in ((-.42, .13, .15), (-.02, .125, .15), (.15, .125, .16), (.3, .14, .2), (.4, .125, .205), (.47, .09, .14), (.5, .06, .07))]
    A.loft(rows, coat if who == 0 else m['drab'], smooth=True); kit.ring(.143, .026, (0, 0, .03), m['belt']); tube([(.13, .1, .05), (.15, .02, .22), (.1, -.13, .43)], .024, m['chalk'] if who == 0 else m['belt']); tube([(-.13, .1, .05), (-.15, .02, .22), (-.08, -.13, .43)], .024, m['belt'])
    hands = []
    for i, h in ((-1, P['R']), (1, P['L'])):
        a, h = Vector((0, i * .19, .4)), Vector(h); k, h = J.bones(a, h, .27, .27, Vector((-.2, i * .9, -.25)) if h.z > .55 else Vector((-.45, i * .7, -.35))); hands.append(h)
        ball(.082, tuple(a), sleeve, sub=2); tube([tuple(a), tuple(a.lerp(k, .5)), tuple(k)], .072, sleeve, .062); ball(.062, tuple(k), sleeve, sub=2); tube([tuple(k), tuple(k.lerp(h, .5)), tuple(h.lerp(k, .1))], .062, sleeve, .05); ball(.064, tuple(h), skin if P['ash'] or who else m['chalk'], sub=2)
    kit._parent = J.frame((0, 0, .5), (0, P['nod'] * D, P['look'] * D), e); A.head((.03, 0, .62), skin, m['hair0' if who == 0 else 'hair1'], None if who == 0 else m['hair1'], 1.25)
    if P['ash']:
        # powder smoke: grey ash in patches on brow, cheek, shoulders and chest over the person's own skin and coat, hat gone, singed hair on end
        ball(.05, (.1, .05, .7), soot, (.6, 1, .5), 2); ball(.04, (.115, -.07, .6), soot, (.6, .9, .7), 2); hair = m['hair0' if who == 0 else 'hair1']
        import random; q = random.Random(who); [tube([(.0, 0, .72), (.08 * math.cos(a), .08 * math.sin(a), .8), (.13 * math.cos(a), .13 * math.sin(a), .82 + .1 * q.random())], .024, hair, .006) for a in [k * .9 for k in range(7)]]
        up2 = kit._parent; kit._parent = e; ball(.1, (.1, .06, .33), soot, (.55, 1, .9), 2); ball(.07, (.02, -.17, .44), soot, (1, 1, .7), 2); ball(.07, (-.03, .17, .44), soot, (1, 1, .7), 2); kit._parent = up2
    H = J.frame((0, 0, .7), (0, -P['hat'] * 2, P['hat'] * 3), kit._parent); H.location += Vector((-P['hat'] * .4, 0, P['hat'])); kit._parent = H
    if not P['ash'] or P['hat'] > .2:
        if who == 0 and red and not S['shared']: A.tricorne((.0, 0, .7), m['felt'], m['coat1'], 1.18)
        elif who == 0: kit.cyl(.135, .15, .15, (.0, 0, .69), m['night'], (0, -.1, 0), 16, .01); kit.box((.12, .2, .02), (.15, 0, .69), kit.M('dark'), (0, .3, 0), .005); kit.ring(.142, .02, (0, 0, .72), kit.M('brass'))
        else: ball(.142, (0, 0, .68), kit.M('cloth', S['army']), (1, .96, .85), 3); tube([(-.12, .02, .68), (-.22, .05, .62), (-.3, .1 , .58)], .045, kit.M('cloth', S['army']), .015)
    kit._parent = e; t = P['tool'] or ''; R, L = hands; iron = kit.M('iron')
    if t == 'spanner':
        d = Vector(P['aim']).normalized(); b = R + d * .46; tube([tuple(R - d * .08), tuple(R + d * .2), tuple(b)], .034, iron); o = Vector((0, 1, 0)); n = d.cross(o); [tube([tuple(b - o * i * .0), tuple(b + o * i * .1 + d * .04), tuple(b + o * i * .075 + d * .17)], .036, iron, .028) for i in (-1, 1)]
    elif t == 'ball': ball(.2, tuple((R + L) / 2 + Vector((.02, 0, .13))), kit.M('dark'), sub=3)
    elif t.startswith('shovel'):
        d = (L - R).normalized(); b = L + d * .34; tube([tuple(R - d * .12), tuple(L), tuple(b)], .028, m['belt']); q = d.to_track_quat('X', 'Z').to_euler(); kit.box((.3, .27, .03), tuple(b + d * .12), iron, tuple(q), .01)
        sa = A.salt()
        if t[-1] == '+': A.pile(tuple(b + d * .12), .16, .15, sa, 3, (.05, .1), 22, 1)
        if t[-1] == '*':
            import random; g = random.Random(4); [ball(g.uniform(.035, .085), tuple(b + d * (.1 + .7 * f) + Vector((g.uniform(-.1, .1), g.uniform(-.16, .16), -.45 * f * f + g.uniform(-.08, .08)))), sa, sub=1) for f in [g.random() for _ in range(22)]]
    kit._parent = up


def spill(mat):
    """Salt torn up by the drum: a load on its teeth, then a shower into the hopper."""
    if S is None or S['mode'] != 'racle': return
    import models as A, random
    k = S['k']; g = random.Random(5); up = kit._parent
    if k in (2, 3): [kit.ball(g.uniform(.05, .13), (2.25 + .75 * f * g.uniform(.3, 1.2), g.uniform(-.95, .95), .1 + 1.1 * f * (1 - f) * g.uniform(.5, 3)), mat, sub=1) for f in [g.random() for _ in range(34)]]
    if k in (4, 5, 6): kit._parent = S['joints']['gun']; A.pile((1.9, 0, .78), .85, .34 - .05 * (k - 4), mat, 5, (.07, .17), 80, 1); kit._parent = up
    if k in (6, 7):
        f0 = .2 if k == 6 else .62
        for _ in range(46): f = min(1.05, max(0, f0 + g.uniform(-.28, .3))); kit.ball(g.uniform(.05, .14), (1.6 - 2.2 * f, g.uniform(-.75, .75), 1.75 + 3.2 * f * (1 - f) + g.uniform(-.16, .16)), mat, sub=1)
