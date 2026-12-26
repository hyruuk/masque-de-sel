"""Light craft (skiff, brulesel, corne, goeland): springs of the hull, crews keyed by hand, loose parts that come late.

A craft has two frames: `ground` (wheels; the whole craft may heel over it) and `body` (hull on its springs, crew, sail).
Hands, feet and hips of the crew are given in the frame of the hull, so that a hand stays on what it holds.
Pictures: walk 8, tir 6, repos 6. Everything stands as before when no set is being baked (wrecks, portraits, scenes)."""
import math
import bpy
from mathutils import Vector, Matrix, Euler
import kit, pose as J
from kit import tube, ball, box, ring, cyl

TAU = 2 * math.pi
STEPS = {'skiff': 8, 'brulesel': 8, 'corne': 8, 'goeland': 8}
COUNT = {'skiff': {'tir': 6, 'repos': 6}, 'brulesel': {'tir': 6, 'repos': 6}, 'corne': {'tir': 6, 'repos': 6}, 'goeland': {'tir': 6}}
PITCH = 3  # spokes that pass in the 8 pictures of a walk: 3/8 of a gap each time, which the eye still reads as rolling forward
G = {}
ARMY = 'red'  # clothes of the crew


def live(): return kit.POSE.get('mode') in ('walk', 'tir', 'repos')
def mode(): return kit.POSE['mode']
def s_(late=0.0, n=1): return math.sin(TAU * n * (kit.POSE['f'] - late))
def c_(late=0.0, n=1): return math.cos(TAU * n * (kit.POSE['f'] - late))
def key(*v): return v[kit.POSE['k'] % len(v)]


def craft(g, heel=(0, 0), pitch=0.0, roll=0.0, up=0.0, back=0.0, high=.45):
    """Opens the two frames. heel = (angle, y of the wheels that stay down); pitch > 0 = nose down; back = pushed back on the springs."""
    G.clear()
    if live():
        import models as A
        A.cast('red'); global ARMY; ARMY = 'red'
        if mode() != 'walk': kit.POSE['f'] = kit.POSE['k'] / 6
    G['ground'] = J.frame((0, heel[1], 0), (heel[0], 0, 0), g); b = J.frame((0, 0, high), (roll, pitch, 0), G['ground']); b.location += Vector((-back, 0, up)); G['body'] = b; kit._parent = b


def ground(): kit._parent = G['ground']
def body(): kit._parent = G['body']


def rolling(make):
    """Builds wheels at their place in the roll."""
    f = kit.POSE.get('f', 0); kit.POSE['f'] = f * PITCH; make(); kit.POSE['f'] = f


def folk(hip, r=(0, 0, 0), look=(0, 0, 0), right=None, left=None, feet=None, s=1.2, coat='coat0', legs='night', skin='skin0', hair='hair0', hat='tricorne', wide=1.05, belly=0.0, apron=None, cheeks=0.0, beard=None):
    """One of the crew. r = (roll, lean, yaw) of the trunk, look = the same for the head on it; hands and feet are points of the hull."""
    import models as A
    m = kit.MATS; up = kit._parent; hip = Vector(hip); R = Euler(r).to_matrix(); at = lambda x, y, z: hip + R @ (Vector((x, y, z - .57)) * s)
    for i, foot in ((-1, feet[0]), (1, feet[1])) if feet else ():
        h = at(0, i * .08, .57); way = R @ Vector((1, i * .35, 0)) + Vector((0, 0, .7)); knee, f = J.bones(h, Vector(foot), .28 * s, .28 * s, way)
        tube([tuple(h), tuple(h.lerp(knee, .5)), tuple(knee)], .09 * s, m[legs], .074 * s); ball(.074 * s, tuple(knee), m[legs], sub=2); tube([tuple(knee), tuple(knee.lerp(f, .45)), tuple(f)], .07 * s, m['boots'], .062 * s)
        d = (f - knee).normalized(); w = Vector((1, i * .2, .2)); toe = (w - d * d.dot(w)).normalized(); tube([tuple(f - toe * .04 * s), tuple(f + toe * .08 * s), tuple(f + toe * .17 * s)], .062 * s, m['boots'], .05 * s)
    e = kit.group('trunk', hip, 0, s); e.parent = up; e.rotation_euler = r; q = kit.group('upright', (0, 0, -.57)); q.parent = e
    A.torso(m[coat], wide, 1.0 + .5 * belly, 0, belly); ring(.15 + .8 * belly, .024, (belly * .5, 0, .63), m['belt']); ball(.15, (0, 0, .57), m[legs], (.9, 1.05, .8), 2)
    if apron: A.loft([[(x + belly * .9, y * w, z), (x + .025 + belly * .9, y * w, z), (x + .025 + belly * .9, -y * w, z), (x + belly * .9, -y * w, z)] for x, y, z, w in ((.15, .13, .9, 1), (.15, .15, .72, 1), (.17, .19, .55, 1), (.16, .21, .36, 1))], m[apron])
    else: A.straps(m['belt'], belly)
    n = J.frame(J.NECK, look, q); kit._parent = n; A.head((.05, 0, 1.13), m[skin], m[hair], m[beard] if beard else None, 1.12)
    if cheeks: [ball(.055 + .05 * cheeks, (.1, i * (.055 + .03 * cheeks), 1.09), m[skin], sub=2) for i in (-1, 1)]
    if hat == 'tricorne': A.tricorne((.03, 0, 1.21), m['felt'], m['shirt'], 1.25)
    elif hat == 'toque': cyl(.1, .1, .12, (.02, 0, 1.26), m['chalk'], (0, -.1, 0), 14, .01); [ball(.075, (.0 + .06 * math.cos(a), .07 * math.sin(a), 1.37), m['chalk'], sub=2) for a in (0, 1.26, 2.5, 3.8, 5.0)]
    elif hat == 'scarf': ball(.115, (.02, 0, 1.18), kit.M('cloth', ARMY), (1.02, 1, .8), 3); tube([(-.08, 0, 1.17), (-.17, .03, 1.1 + .04 * s_(.2)), (-.27, .02, 1.08 + .08 * s_(.3))], .035, kit.M('cloth', ARMY), .012)
    kit._parent = up; hands = []
    for i, h in ((-1, right), (1, left)):
        if h is None: continue
        sh = at(0, i * .2 * wide, .93); el, h = J.bones(sh, Vector(h), .245 * s, .245 * s, R @ Vector((-.45, i * .75, -.6))); hands.append(h)
        ball(.085 * s, tuple(sh), m[coat], sub=2); tube([tuple(sh), tuple(sh.lerp(el, .5)), tuple(el)], .072 * s, m[coat], .06 * s); ball(.06 * s, tuple(el), m[coat], sub=2); tube([tuple(el), tuple(el.lerp(h, .5)), tuple(h.lerp(el, .2))], .058 * s, m['shirt'] if apron else m[coat], .055 * s); ball(.062 * s, tuple(h), m[skin], sub=2)
    return dict(at=at, hands=hands, n=n)


def streamer(p, L, amp=.12, mat=None, r=.045, drop=.1, late=0.0, side=0.0):
    """Scarf or rope end streaming behind."""
    p = Vector(p); tube([tuple(p + Vector((-L * u, side * u + amp * u * s_(late + .75 * u), -drop * u + amp * .8 * u * c_(late + .75 * u)))) for u in [k / 6 for k in range(7)]], r, mat or kit.MATS['shirt'], r * .7)


def bottle(h, d):
    """Bottle held at h with its neck towards d."""
    h, d = Vector(h), Vector(d).normalized(); tube([tuple(h - d * .12), tuple(h), tuple(h + d * .1), tuple(h + d * .14)], .055, kit.MATS['bronze'], .05); tube([tuple(h + d * .12), tuple(h + d * .26)], .024, kit.MATS['gunmetal'])


# ---- skiff: a pilot who shows off, a sailor who hangs outside ---------------------------------------------------------------

def skiff(g):
    if not live(): return craft(g)
    if mode() == 'walk': return craft(g, (.085 + .085 * c_(.02), -.82), .06 * s_(.1), .05 * c_(.2), .03 + .035 * c_(.15), 0)  # sails on two wheels: the windward one leaves the ground
    if mode() == 'tir': return craft(g, (key(0, .03, .1, .05, 0, 0), -.82), key(.03, -.12, -.17, .08, .03, -.01), key(0, .05, .09, -.05, .02, 0), key(-.02, .04, .05, -.05, 0, 0), key(0, .1, .14, .04, -.03, 0))
    craft(g, (0, 0), .015 * s_(), .035 * s_(.1))


def skiff_sail():
    """Turn of the boom, belly, flutter of the free edge."""
    if not live(): return .42, .42, .075
    if mode() == 'walk': return .6 + .13 * c_(.12), -.42 - .2 * s_(.05), .17
    if mode() == 'tir': return key(.5, .5, .36, .62, .55, .5), key(-.3, -.3, .3, -.5, -.2, -.3), key(.05, .1, .2, .12, .08, .05)
    return .75 + .1 * s_(.2), -.1 + .1 * s_(), .14


def skiff_gun(): return J.frame((.62, 0, .95), (0, key(0, -.32, -.42, -.12, .1, .03), key(0, 0, .1, .05, 0, 0)), kit._parent), key(0, .16, .1, .03, 0, 0)


def skiff_crew(boom, mast):
    m = kit.MATS; red = kit.M('cloth', 'red'); rail = ((.12, .43, .92), (.5, .4, .95))
    if mode() == 'walk':
        steer = s_(.1); y = .95 + .13 * c_(.95); z = 1.02 + .1 * c_(.1)
        w = folk((-.62 + .05 * c_(.2), .2 + .06 * c_(), .95 + .03 * c_(.2)), (-.3 - .22 * c_(.05), -.22 + .2 * s_(.1), -.1 + .2 * steer), (.25 * c_(), .1 - .2 * s_(.2), .35 * s_(.2)), (-.28 - .12 * s_(.05), .0, 1.4 + .1 * s_(.05)), (-1.02, .26 + .18 * steer, 1.18), ((-.15, -.05, .8), (-.12, .3, .86)), 1.25, 'shirt')
        tube([(-1.2, 0, .8), tuple(w['hands'][1])], .03, kit.M('timber')); tube([tuple(boom), tuple(w['hands'][0])], .014, m['rope']); streamer(w['at'](-.04, .02, 1.04), .95, .17, red, .06, .05)
        p = folk((.28 + .06 * s_(), y, z), (-.75 - .28 * c_(.95), .1 + .12 * s_(.2), .1 * s_()), (.45, 0, .5 * s_(.3)), (.2, .62 + .06 * c_(), 1.5 + .06 * c_()), (.34 - .38 * s_(.1), y + .75, z + .62 + .2 * c_(.25)), rail, 1.2, 'coat1', 'drab', 'skin1', 'hair0', 'scarf')
        tube([tuple(mast), tuple(p['hands'][0]), tuple(p['at'](.1, 0, .62))], .016, m['rope'])
    elif mode() == 'tir':
        w = folk((-.66 + key(0, -.06, -.14, .04, 0, 0), .2, .95), (-.1, key(.1, -.3, -.5, .3, .1, .05), .1), (0, key(0, .1, .3, .35, 0, -.1), key(0, .2, .3, 0, -.3, 0)), key((-.3, .0, 1.4), (-.58, .04, 1.95), (-.72, .02, 1.98), (-.45, .0, 1.75), (-.25, -.1, 1.9), (-.28, 0, 1.55)), (-1.02, .26, 1.18), ((-.15, -.05, .8), (-.12, .3, .86)), 1.25, 'shirt')
        tube([(-1.2, 0, .8), tuple(w['hands'][1])], .03, kit.M('timber')); streamer(w['at'](-.04, .02, 1.04), key(.6, .5, .4, .8, .7, .6), .13, red, .06, key(.3, .2, 0, .5, .4, .3))
        h = key((.12, .1, 1.05), (-.04, .1, 1.16), (-.02, .12, 1.22), (.08, .1, 1.1), (.36, .1, 1.12), (.14, .1, 1.06)); x = key(-.05, -.18, -.34, -.2, .0, -.04)
        folk((x, .32, key(1.16, 1.18, 1.22, 1.1, 1.2, 1.17)), (key(0, -.1, -.3, -.15, 0, 0), key(.55, .05, -.45, .0, .6, .5), key(-.3, -.2, .1, 0, -.4, -.3)), (0, key(-.35, .1, .35, .1, .1, -.3), .15), h, key((.3, .12, 1.0), (.2, .2, 1.2), (-.1, .85, 1.75), (.1, .6, 1.5), (.62, .08, 1.12), (.32, .12, 1.0)), ((-.22, .22, .78), (.24, .36, .8)), 1.2, 'coat1', 'drab', 'skin1', 'hair0', 'scarf')
    else:
        foot = .13 * s_(0, 2); k = kit.POSE['k']  # the pilot lies back with his boots on the rail, one foot beats time, he tosses a coin
        w = folk((-.72, .12, .92), (-.12, -.62 - .05 * s_(), .15), (0, key(.5, .5, -.15, -.25, .3, .5), .1), key((-.5, -.12, 1.35), (-.42, -.16, 1.55), (-.44, -.14, 1.5), (-.44, -.14, 1.46), (-.42, -.16, 1.5), (-.5, -.12, 1.33)), (-1.12, .36, 1.5), ((-.18, .3, 1.02), (-.1 + foot * .4, .46, 1.16 + foot)), 1.25, 'shirt')
        z = key(None, 1.85, 2.2, 2.25, 1.9, None); z and cyl(.06, .06, .03, (-.42, -.16, z), kit.M('brass'), (k * .9, 0, 0), 12, 0); streamer(w['at'](-.04, .02, 1.04), .4, .05, red, .06, .5, 0, .2)
        a = folk((.45, .42, .98), (key(.05, 0, -.1, -.14, .1, .25), key(.4, .2, -.3, -.36, .2, .35), 1.0), (0, key(.35, 0, -.5, -.6, .1, .3), key(0, 0, 0, 0, .5, -.3)), key((.6, .5, 1.1), (.6, .5, 1.12), (.55, .55, 1.12), (.55, .55, 1.12), (.6, .55, 1.12), (.42, .42, 1.98)), key((.55, .8, 1.2), (.52, .82, 1.55), (.5, .74, 1.8), (.5, .74, 1.86), (.55, .95, 1.4), (.55, .85, 1.2)), ((.72, .72, .62 + .05 * s_()), (.42, .85, .58 - .06 * s_())), 1.2, 'coat1', 'drab', 'skin1', 'hair0', 'scarf')
        bottle(a['hands'][1], key((.2, .1, 1), (0, -.3, .9), (0, -1, -.35), (0, -1, -.6), (.2, .2, 1), (.2, .1, 1)))


def swell(at, r, size, parent):
    """Joint that also swells about its point."""
    e = J.frame(at, r, parent); at = Vector(at); e.scale = size; e.location = at - Euler(r).to_matrix() @ Vector([a * k for a, k in zip(at, size)]); return e


# ---- brulesel: a cook who tastes everything, a giant who pumps -----------------------------------------------------------------

def brulesel(g):
    if not live(): return craft(g)
    if mode() == 'walk': return craft(g, (.035 + .035 * c_(), -.66), .055 * s_(.1), .06 * c_(.2), .03 + .035 * c_(.1, 2), 0)
    if mode() == 'tir': return craft(g, (0, 0), key(.03, -.1, -.13, -.08, -.12, -.02), key(.03, -.05, 0, .05, -.05, 0), key(-.01, .03, .05, .02, .04, 0), key(0, .09, .12, .08, .11, .03))
    craft(g, (0, 0), 0, .02 * s_())


def brulesel_lance(): return J.frame((.9, 0, .74), (0, key(.06, -.2, -.28, -.14, -.25, -.05) if live() and mode() == 'tir' else .07 * s_(.25) if live() and mode() == 'walk' else 0, 0), G['body'])


def brulesel_fire():
    """The basket swings and the flame is never twice the same: frame, size, seed."""
    if not live(): return G['body'], .95, 2
    if mode() == 'walk': return J.frame((1.4, 0, 1.0), (.16 * c_(.25), .2 * s_(.2), 0), G['body']), 1.05 + .25 * s_(0, 2), 2 + kit.POSE['k'] % 4
    return J.frame((1.4, 0, 1.0), (0, key(0, -.16, -.22, .1, -.12, .08) if mode() == 'tir' else .02 * s_(), 0), G['body']), key(1.0, 1.5, 1.25, 1.6, 1.35, 1.1) if mode() == 'tir' else 1 + .15 * s_(), 2 + kit.POSE['k'] % 4


def ladle(h, d, L=.48):
    h, d = Vector(h), Vector(d).normalized(); tube([tuple(h - d * .1), tuple(h + d * L)], .024, kit.MATS['steel']); ball(.085, tuple(h + d * (L + .05)), kit.MATS['steel'], (1, 1, .7), 2)


def brulesel_crew():
    m = kit.MATS; dark = kit.M('dark'); tir = mode() == 'tir'; up = c_() * .6 if mode() == 'walk' else key(1, -1, .1, 1, -1, .1) if tir else .15  # height of the pump handle
    a = .42 * up; y1, z1 = .5 * math.cos(a), 1.56 + .5 * math.sin(a); tube([(-.7, 0, 1.3), (-.7, 0, 1.58)], .05, dark); tube([(-.7, -.36 * math.cos(a), 1.56 - .36 * math.sin(a)), (-.7, 0, 1.56), (-.7, y1, z1)], .04, kit.M('iron')); tube([(-.98, y1, z1), (-.42, y1, z1)], .034, kit.M('timber')); tube([(-.7, -.3 * math.cos(a), 1.56 - .3 * math.sin(a)), (-.7, -.26, 1.2)], .024, m['steel'])
    big = dict(s=1.3, coat='greywool', legs='drab', skin='skin2', hair='hair2', hat='scarf', wide=1.2, beard='hair2')
    if mode() != 'repos':
        folk((-.7, .86 + .05 * up, 1.5 + .13 * up), (.12 * s_() if not tir else 0, .5 - .5 * up, -math.pi / 2), (0, -.25 + .3 * up, .25 * s_(.2) if not tir else 0), (-.92, y1, z1), (-.48, y1, z1), ((-.98, .74, 1.0), (-.42, .74, 1.0)), **big)
    else:
        folk((-.72, .72, 1.06), (key(0, .05, .12, .2, -.1, 0), key(-.05, .12, .3, .48, -.25, .0), math.pi / 2), (0, key(.1, .35, .6, .8, -.3, .1), 0), key((-.5, 1.05, 1.1),) if kit.POSE['k'] < 4 else key(*[(-.3, .9, 1.4)] * 5, (-.62, .8, 2.03)), key((-.92, 1.05, 1.1), (-.92, 1.05, 1.1), (-.92, 1.08, 1.05), (-.92, 1.1, 1.0), (-1.2, .9, 1.4), (-.95, 1.05, 1.1)), ((-.55, 1.2, .6 + .04 * s_()), (-.9, 1.22, .58)), **big)
    cook = dict(s=1.25, coat='chalk', legs='night', skin='skin0', hair='hair0', hat='toque', belly=.09, apron='shirt', beard='hair0'); feet = ((.12, -.17, .92), (.3, .17, .92))
    if mode() == 'walk':
        w = folk((.18, .07 * s_(), 1.42 + .05 * c_(.1, 2)), (.16 * s_(.05), .08 + .12 * s_(.15), .3 * s_()), (-.2 * s_(.1), -.1 * c_(.2, 2), -.35 * s_()), (.6, -.2, 1.42), (.62 + .2 * c_(), .52 + .16 * s_(), 1.98 + .2 * c_(.2)), feet, **cook)
        ladle(w['hands'][1], (.2 + .7 * c_(.1), .3 + .5 * s_(.1), .9)); tube([(.95, 0, .85), tuple(w['hands'][0])], .028, dark)
    elif tir:
        w = folk((key(.24, .1, .02, .1, .04, .16), 0, key(1.34, 1.4, 1.42, 1.4, 1.42, 1.4)), (0, key(.5, -.15, -.35, -.05, -.32, .2), key(.1, -.15, .1, .2, -.15, 0)), (key(0, .2, -.2, .2, -.2, 0), key(-.4, -.1, -.35, .1, -.35, -.2), 0), key((.7, -.18, 1.38), (.58, -.18, 1.5), (.52, -.18, 1.56), (.58, -.18, 1.48), (.52, -.18, 1.54), (.62, -.18, 1.42)), key((.7, .18, 1.38), (.58, .18, 1.5), (.36, .5, 2.25), (.3, .62, 2.35), (.42, .5, 2.2), (.64, .18, 1.42)), feet, **cook)
        tube([(.95, 0, .85), (.7, 0, 1.3), tuple(w['hands'][0])], .028, dark); 1 < kit.POSE['k'] < 5 and ladle(w['hands'][1], (key(0, 0, .5, -.3, .4), .3, .9))
    else:
        w = folk((key(.24, .26, .18, .12, .14, .18), 0, key(1.36, 1.36, 1.42, 1.43, 1.43, 1.42)), (0, key(.5, .55, .1, -.12, -.2, .0), key(-.1, .1, 0, 0, .3, 0)), (0, key(.1, .1, .0, -.4, -.2, .35), key(0, 0, 0, 0, -.3, 0)), key((.5, -.25, 1.4), (.5, -.25, 1.4), (.42, -.2, 1.5), (.36, -.15, 1.5), (.62, -.62, 2.3), (.42, -.1, 1.42)), key((.86, .12, 1.72), (.86, -.08, 1.72), (.56, .22, 1.95), (.44, .3, 2.12), (.36, .55, 1.5), (.4, .3, 1.35)), feet, **cook)
        ladle(w['hands'][1], key((1, -.2, -.25), (1, .15, -.25), (.3, -.5, .6), (-.35, -.75, .25), (.4, .4, -.8), (.5, .2, .7)))


# ---- corne: a deaf musician and the driver who suffers him ---------------------------------------------------------------------

def corne(g):
    if not live(): return craft(g)
    if mode() == 'walk': return craft(g, (0, 0), .045 * s_(.1), .06 * c_(.2), .015 + .03 * c_(.1, 2), 0)
    if mode() == 'tir': return craft(g, (0, 0), key(.04, -.08, -.1, -.07, .05, -.01), key(0, .03, -.03, .03, 0, 0), key(-.02, .01, .02, .01, -.02, 0), key(-.03, .1, .13, .09, -.03, 0))
    craft(g, (0, 0), 0, .015 * s_())


def corne_horn(p):
    if not live(): return G['body']
    if mode() == 'walk': return swell(p, (.05 * s_(.3), .05 * s_(.2), 0), (1, 1, 1), G['body'])
    if mode() == 'repos': return G['body']
    q = key(.94, 1.12, 1.07, 1.13, .97, 1.0); return swell(p, (0, key(.05, -.1, -.06, -.12, .06, 0), 0), (2 - q if q < 1 else 1 + (q - 1) * .4, q, q), G['body'])


def corne_bellows(): return 1.0 if not live() else .86 + .2 * s_() if mode() == 'walk' else key(1.22, .75, .55, .42, .7, 1.0) if mode() == 'tir' else .8 + .06 * s_()


def corne_crew():
    m = kit.MATS; brass = kit.M('brass'); mouth = Vector((-1.47, 0, 2.04)); kit.box((.62, .95, .06), (-1.68, 0, .74), m['plank'], bevel=.01); tube([(-.72, 0, 1.22), (-1.0, 0, 1.62), (-1.28, 0, 1.92), tuple(mouth)], .038, brass, .03); A = __import__('models'); A.lathe_(((.03, 0), (.06, .05), (.062, .07)), tuple(mouth), brass, (0, -1.25, 0), 10)
    old = dict(s=1.35, coat='coat3', legs='night', skin='skin2', hair='hair1', hat='tricorne', beard='hair1', wide=1.1); feet = ((-1.82, -.17, .87), (-1.62, .17, .87)); poor = dict(s=1.2, coat='shirt', legs='night', skin='skin1', hat='scarf'); seat = (-.3, -.52, 1.1); rests = ((.1, -.4, 1.02), (.14, -.66, 1.0))
    head = lambda i, up=0: (seat[0] + .06, seat[1] + i * .17, 1.8 + up)
    if mode() == 'walk':  # beats time for an orchestra that only he believes in
        folk((-1.72, .09 * s_(), 1.5 + .06 * c_(.1, 2)), (.2 * s_(.05), -.05 + .13 * c_(.1, 2), .3 * s_()), (-.25 * s_(.1), -.12, -.25 * s_()), (-1.5 + .2 * c_(.1), -.62 - .26 * s_(), 2.2 + .42 * c_()), (-1.3, .1, 1.86), feet, belly=.08, **old)
        h = Vector((-1.5 + .2 * c_(.1), -.62 - .26 * s_(), 2.2 + .42 * c_())); tube([tuple(h), tuple(h + Vector((.3, -.25 * s_(.1), .3 + .3 * c_(.12))))], .026, m['chalk'])
        w = folk((seat[0], seat[1], seat[2] + .04 * c_(.2, 2)), (.14 * c_(.15), .1 + .14 * s_(.2), .1 * s_()), (-.15 * c_(.2), 0, .4 * s_(.3)), (.12 + .12 * s_(), -.66, 1.42), (.14 - .12 * s_(), -.4, 1.42), rests, **poor)
        for i, h in enumerate(w['hands']): tube([(.14, (-.62, -.44)[i], .9), tuple(h)], .026, kit.M('iron'))
    elif mode() == 'tir':
        folk((key(-1.84, -1.72, -1.7, -1.72, -1.78, -1.78), 0, key(1.54, 1.48, 1.46, 1.46, 1.34, 1.46)), (key(0, .05, -.05, .05, .1, 0), key(-.38, .16, .22, .26, .6, .0), key(.1, 0, 0, 0, .3, 0)), (0, key(-.45, -.12, -.16, -.2, .5, .0), key(.1, 0, 0, 0, .2, -.3)), key((-1.4, -.5, 1.6), (-1.32, -.14, 1.9), (-1.32, -.14, 1.9), (-1.32, -.14, 1.9), (-1.4, -.3, 1.05), (-1.42, -.14, 1.98)), key((-1.4, .5, 1.6), (-1.32, .14, 1.9), (-1.32, .14, 1.9), (-1.32, .14, 1.9), (-1.42, .32, 1.05), (-1.4, .4, 1.5)), feet, belly=key(.21, .16, .11, .07, .04, .08), cheeks=key(.3, .9, 1.0, .9, 0, 0), **old)
        w = folk((seat[0], seat[1], key(1.1, 1.08, 1.06, 1.06, 1.08, 1.1)), (key(0, -.12, .1, -.12, 0, 0), key(.1, .5, .62, .55, .2, .1), 0), (0, key(0, .3, .35, .3, -.1, 0), key(.7, 0, 0, 0, 1.1, .8)), key((.12, -.66, 1.42), *[(.14 + d, -.72, 1.74 - d * .4) for d in (0, .06, .02)], (.1, -.85, 1.5), (.12, -.66, 1.42)), key((.0, -.3, 1.7), *[(.14 + d, -.32, 1.74 - d * .4) for d in (0, .06, .02)], (-.1, -.2, 1.78), (.14, -.4, 1.42)), key(rests, ((.06, -.4, 1.12), (.1, -.66, 1.1)), ((.04, -.4, 1.16), (.08, -.66, 1.14)), ((.06, -.4, 1.12), (.1, -.66, 1.1)), rests, rests), **poor)
        [tube([(.14, y, .9), (.16, y, 1.36)], .026, kit.M('iron')) for y in (-.62, -.44)]
    else:  # "What?" says the ear trumpet; the driver shouts it again, then gives up
        ear = key((-1.62, -.3, 2.14), (-1.56, -.32, 2.12), (-1.5, -.34, 2.1), (-1.5, -.34, 2.1), (-1.6, -.4, 1.8), (-1.5, -.5, 1.4))
        w = folk((-1.72, key(0, -.04, -.1, -.1, 0, 0), 1.5), (key(0, .12, .28, .3, 0, 0), key(0, .1, .16, .2, -.1, 0), key(0, -.1, -.2, -.2, .1, .2)), (key(0, .15, .25, .25, 0, 0), 0, key(0, .1, .2, .2, .4, .5)), ear, key((-1.35, .3, 1.5), (-1.35, .3, 1.5), (-1.32, .1, 1.86), (-1.32, .1, 1.86), (-1.4, .75, 1.95), (-1.35, .3, 1.5)), feet, belly=.08, **old)
        h = w['hands'][0]; A.lathe_(((.02, 0), (.03, .12), (.06, .22), (.13, .32)), tuple(h - Vector((.05, -.06, 0))), brass, (1.2, .5, 0), 14, .01)
        folk((seat[0], seat[1], 1.1), (key(0, 0, .1, .1, 0, .0), key(.2, -.05, -.2, -.26, .3, .45), key(.3, 1.3, 1.7, 1.7, .9, .2)), (0, key(.1, -.1, -.25, -.4, .3, .6), key(.4, .9, .9, .9, .4, 0)), key((.12, -.66, 1.3), (.0, -.8, 1.5), (-.5, -.1, 1.86), (-.52, -.1, 1.92), (-.2, -1.0, 1.7), (.12, -.66, 1.3)), key((.1, -.36, 1.3), (-.4, -.3, 1.6), (-.56, -.42, 1.84), (-.6, -.42, 1.9), (-.4, -.05, 1.7), (.1, -.38, 1.3)), rests, **poor)
        [tube([(.14, y, .9), (.16, y, 1.3)], .026, kit.M('iron')) for y in (-.62, -.44)]


# ---- goeland: heavy wings, a snob lying on the bones ------------------------------------------------------------------------------

#        shoulder to elbow, elbow to tip (radians up), folded, trailing edge, body up, nose down
BEAT = ((.78, .95, .05, .06, -.16, .08), (.45, .95, 0, .24, -.12, .14), (-.05, .5, 0, .32, .06, .04), (-.42, -.12, 0, .18, .24, -.12), (-.45, -.7, .15, -.06, .28, -.16), (-.05, -.8, .5, -.24, .16, -.08), (.4, -.35, .55, -.22, .0, .0), (.72, .4, .3, -.1, -.1, .04))
GLIDE = ((.3, .12, 0, .02, -.06, .12), (.18, -.05, 0, .1, .02, -.08), (.5, .6, .05, .02, .16, -.2), (.42, .4, .05, -.06, .1, -.06), (.3, .16, 0, 0, .02, .06), (.28, .12, 0, 0, 0, .1))
def beat(): return (BEAT if mode() == 'walk' else GLIDE)[kit.POSE['k']]


def gull(h):
    """The body rises against the stroke. Returns how far back each gun has jumped."""
    G.clear(); G['body'] = h
    if not live(): return 0, 0
    import models as A
    A.cast('red'); tir = mode() == 'tir'
    if tir: kit.POSE['f'] = kit.POSE['k'] / 6
    b = beat(); e = J.frame((.2, 0, .1), (0, b[5], .05 * s_() if not tir else key(0, .05, -.05, .02, 0, 0)), h); e.location += Vector((-key(0, .16, .24, .12, .03, 0) if tir else -.05 * s_(), 0, b[4])); G['body'] = kit._parent = e
    return (key(0, .2, .08, .02, 0, 0), key(0, 0, .2, .1, .03, 0)) if tir else (0, 0)


def wing(s, root):
    """Elbow, tip and the four points of the trailing edge."""
    if not live(): elbow, tip = Vector((.72, s * .95, .42)), Vector((-.15, s * 2.05, .22)); return elbow, tip, [Vector((-.7, s * .12, .02)), Vector((-.72, s * .62, .12)), Vector((-.62, s * 1.1, .16)), Vector((-.5, s * 1.6, .18)), tip]
    E, T, fold, trail = beat()[:4]; elbow = root + Vector((.27 - .15 * fold, s * .92 * math.cos(E), .92 * math.sin(E))); L = 1.3 * (1 - .3 * fold); tip = elbow + Vector((-.87 - .45 * fold, s * L * math.cos(T), L * math.sin(T)))
    return elbow, tip, [Vector((-.7, s * .12, .02)), root.lerp(elbow, .6) + Vector((-1.32, 0, -.12 + .7 * trail)), elbow + Vector((-1.34, 0, -.16 + 1.2 * trail)), elbow.lerp(tip, .5) + Vector((-.78, 0, -.04 + 1.3 * trail)), tip]


def gull_pilot():
    m = kit.MATS; walk = mode() == 'walk'; q = c_(.2) if walk else key(0, .5, 1, .4, -.3, 0); w = .09 * s_(.35) if walk else 0
    p = folk((-.3, 0, .3 + .03 * q), (0, 1.3 - .16 * q, .1 * s_() if walk else 0), (0, -1.15 + .25 * q, .3 * s_(.1) if walk else 0), (.62, -.3, .16), (.62, .3, .16), ((-.98 + .04 * q, -.13, .3 - .26 * q + w), (-.94 - .04 * q, .13, .34 - .26 * q - w)), 1.05, 'coat2', 'night', 'skin2', 'hair0')
    tube([(.62, -.42, .16), (.62, .42, .16)], .03, m['steel']); streamer(p['at'](-.06, 0, 1.04), 1.0, .2, m['chalk'], .05, .02)
    for s in (-1, 1): streamer((-.5, s * .2, -.05), .8, .16, m['rope'], .016, .3 + .3 * q, .1 * s, .1 * s)


def gull_lamp(): return J.frame((-.55, 0, 0), (.3 * s_(.2), .45 * c_(.35) if mode() == 'walk' else key(0, .4, .6, 0, -.4, -.2), 0), G['body']) if live() else G['body']
