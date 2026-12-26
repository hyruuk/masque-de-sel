"""How the people in the ranks move: hand-keyed skeleton for the walk, the shot, the rest and the two ways to die.

A figure is built upright and still by models.py; this module says where hips, chest, head, feet and hands go, then bends what was built.
Angles in radians. Lean = forward, yaw = to the left, roll = left side up. Everything is keyed larger than life: these people are seen 50 to 90 px tall.
Pictures: walk 16, tir 8, repos 8, and 10 for each death: ventre, poitrine, gorge; the last one is the corpse."""
import math
import bpy
from mathutils import Vector, Matrix, Euler
import kit

TAU = 2 * math.pi
WAIST, NECK, HIP = Vector((0, 0, .64)), Vector((.03, 0, 1.03)), .57
DEATHS = ('ventre', 'poitrine', 'gorge'); COUNT = {'tir': 8, 'repos': 8, 'ventre': 10, 'poitrine': 10, 'gorge': 10}
NEW = ('pelerin', 'harponneur')
EIGHT = ('repos', *DEATHS)  # seen in 8 headings: HH = half the heading of the unit
WHO = {'ventre': (0, 2), 'poitrine': (0, 1), 'gorge': (1, 2)}  # who dies of what; frame = person * 10 + picture all the same
# Seconds each picture of a death is held; the tenth stays as the corpse.
TIMES = {'ventre': (.06, .12, .16, .10, .28, .22, .11, .07, .07), 'poitrine': (.05, .06, .07, .07, .06, .08, .25, .12, .25), 'gorge': (.07, .16, .18, .18, .18, .14, .12, .08, .07)}


def smooth(a, b, x): x = min(1, max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x)


def base():
    """Everything at rest. feet: forward, up, pitch, outward. hips: offset. *_r: (roll, lean, yaw). gun: None = as the person carries it, else P, yaw, pitch."""
    return dict(whole=None, feet={-1: [-.05, .08, 0, 0], 1: [.07, .08, 0, 0]}, hips=[0, 0, 0], hips_r=[0, 0, 0], chest_r=[0, 0, 0], head_r=[0, 0, 0], gun=None, left=None, right=None, coat=[.02, 0], rod=None, short=0)


# How each person walks. step = reach of the foot; beat = share of the cycle a foot stays down; lift; drop; lean; arm; the old soldier favours his left leg.
GAITS = {'fier': dict(step=.36, lift=.27, drop=.072, low=-.045, lean=-.05, arm=1.05, turn=.42, roll=.13), 'vif': dict(step=.29, lift=.3, drop=.06, low=-.085, lean=.26, arm=.95, turn=.34, roll=.1), 'vieux': dict(step=.31, lift=.15, drop=.05, low=-.06, lean=.16, arm=.5, turn=.24, roll=.1),
         # the harpoon throwers: one stalks, a giant, a sailor who rolls as on a deck, two divers in lead boots, a diver without his helmet
         'guet': dict(step=.35, lift=.2, drop=.03, low=-.13, lean=.34, arm=.3, turn=.3, roll=.05), 'colosse': dict(step=.35, lift=.24, drop=.1, low=-.05, lean=.08, arm=1.1, turn=.5, roll=.2, wide=.05), 'matelot': dict(step=.3, lift=.27, drop=.06, low=-.03, lean=.02, arm=1.1, turn=.3, roll=.24, wide=.04),
         'plomb': dict(step=.3, lift=.36, drop=.09, low=-.05, lean=.14, arm=.6, turn=.2, roll=.14, wide=.04), 'fer': dict(step=.27, lift=.25, drop=.08, low=-.09, lean=.2, arm=.8, turn=.36, roll=.27, wide=.07), 'leste': dict(step=.35, lift=.28, drop=.07, low=-.05, lean=.06, arm=1.0, turn=.4, roll=.12)}
PEOPLE = {('red', False): ('fier', 'vif', 'vieux'), ('teal', False): ('fier', 'vieux', 'vif'), ('red', True): ('guet', 'colosse', 'matelot'), ('teal', True): ('plomb', 'fer', 'leste')}
person = lambda who: PEOPLE[kit.POSE.get('army', 'red'), bool(kit.POSE.get('pole'))][who]
DUTY = .6


def paces(t, g):
    """Foot from the hip and its lift. Down for DUTY of the cycle, going back at an even speed: the ground covered in a cycle is step * 2 / DUTY."""
    A = g['step']
    if t < DUTY: return A * (1 - 2 * t / DUTY), 0.0, -.5 * max(0, 1 - t / .1) + 1.05 * max(0, (t - .42) / .18), max(0, (t - .42) / .18)
    u = (t - DUTY) / (1 - DUTY); e = u * u * (3 - 2 * u); return A * (-1 + 2 * e), math.sin(math.pi * u ** .8) ** .8, 1.05 * max(0, 1 - u / .45) - .5 * max(0, (u - .65) / .35), max(0, 1 - u / .3)


def walk(f, who):
    """Left foot lands at f = .5, right foot at f = 0. The body falls on the foot that lands and rises over it; shoulders answer hips; head, weapon and coat come late."""
    s = base(); c = lambda late=0, n=1: math.cos(TAU * n * (f - late)); q = lambda late=0: math.sin(TAU * (f - late))
    kind = person(who); g = GAITS[kind]; old = kind == 'vieux'; bad = max(0, -q(.03))  # weight on the bad leg
    for i in (-1, 1):
        t = (f + (0 if i < 0 else .5)) % 1; x, up, pitch, heel = paces(t, g); stiff = old and i > 0
        s['feet'][i] = [x, .08 + (.09 if stiff else g['lift']) * up + .085 * heel, pitch * (.4 if stiff else 1), .1 * up if stiff else g.get('wide', -.02)]
    s['hips'] = [.0, -.05 * q() - (.05 * bad if old else 0) * -1, g['low'] - g['drop'] * c(.07, 2) - (.06 * bad if old else 0)]
    s['hips_r'] = [-g['roll'] * q(.02) + (.16 * bad if old else 0), g['lean'] * .35 + .04 * c(.1, 2), g['turn'] * .75 * c()]
    s['chest_r'] = [1.8 * g['roll'] * q(.04) - (.1 * bad if old else 0), g['lean'] * .65 + .1 * c(.12, 2) + (.1 * bad if old else 0), -g['turn'] * .75 * c() - g['turn'] * c(.05)]
    s['head_r'] = [-.6 * g['roll'] * q(.1), -g['lean'] * .7 + .15 * c(.2, 2), g['turn'] * .9 * c(.03)]
    s['coat'] = [.08 + .09 * c(.22, 2), .11 * q(.2)]; s['twist'] = -.35 * c(.12); s['walk'] = 1; lag, bob = c(.13), c(.17, 2)
    if kind == 'fier':
        s['gun'] = ((.2, -.2, .8 + .035 * bob), math.pi - .12 - .24 * lag, .78 - .2 * bob - .1 * q(.1)); s['left'] = swing(1, g['arm'] * c(.05) - .05)
    elif kind == 'vif':
        p = swing(-1, -.75 * c(.05)); s['gun'] = ((p[0] - .12, p[1] - .02, p[2] - .02), .1 + .16 * lag, .12 - .3 * c(.1) + .08 * bob); s['grip'] = .12; s['left'] = swing(1, g['arm'] * c(.05))
    elif kind == 'guet':  # both hands on the harpoon, point low ahead
        s['gun'] = ((.1 + .03 * c(.1), -.24, .7 + .03 * bob), .16 + .16 * lag, -.12 + .1 * bob); s['grip'] = -.12; s['grip_left'] = .34; s['head_r'][1] -= .1
    elif kind in ('colosse', 'leste'):  # on the shoulder, the free fist swings wide
        s['gun'] = ((.24, -.24, .8 + .04 * bob), math.pi - .1 - .22 * lag, .5 - .16 * bob - .1 * q(.1)); s['left'] = swing(1, g['arm'] * c(.05) - .05)
    elif kind == 'matelot':  # the harpoon is his staff, planted with the left foot
        x, up, _, _ = paces(f % 1, g); T = Vector((-x * .7 + .16, -.4, .03)); t = (f + .5) % 1; T = Vector(((g['step'] * (1 - 2 * t / DUTY) if t < DUTY else paces(t, g)[0]) * .8 + .16, -.38, .03 + .16 * (0 if t < DUTY else math.sin(math.pi * (t - DUTY) / (1 - DUTY))))); u = Vector((.14 - T.x * .45, .04, .8)).normalized(); s['drop'] = (tuple(T + u * .62), math.atan2(u.y, u.x), math.asin(u.z)); s['grip'] = .06; s['grasp'] = True; s['left'] = swing(1, g['arm'] * c(.05))
    elif kind == 'plomb':  # upright against the shoulder, rocking with each stamp
        s['gun'] = ((.17, -.27, .68 + .04 * bob), .3, 1.3 - .16 * lag + .08 * bob); s['left'] = swing(1, g['arm'] * c(.05))
    elif kind == 'fer':  # hugged across the belly, his whole weight goes from foot to foot
        s['gun'] = ((.16, -.24, .62 + .03 * bob), 1.0 + .2 * lag, .42 + .12 * q(.1)); s['grip_left'] = .5
    else:  # leans on his weapon, butt down, in step with the bad leg
        x, up, _, _ = paces((f + .5) % 1, g); T = Vector((x * .9 + .1, -.36, .03 + .16 * up)); u = Vector((.12 - x * .35 - T.x + x * .9 + .0, .06, .62)).normalized(); s['drop'] = (tuple(T + u * .34), math.atan2(u.y, u.x), math.asin(u.z)); s['grip'] = .3; s['grasp'] = True; s['left'] = swing(1, g['arm'] * c(.05) - .1)
    return s


def swing(side, a):
    """Hand of an arm that swings freely, wide of the coat: the elbow closes as it comes forward."""
    r = .41 - .09 * max(0, a); return (.02 + math.sin(a) * r, side * (.3 - .1 * max(0, a) + .03 * max(0, -a)), .93 - math.cos(a) * r + .06 * max(0, a))


def tir(k, who):
    """0 aim, 1 kick, 2 thrown back, 3 weapon down and open, 4 ram up, 5 ram down, 6 swing it up, 7 shoulder and settle."""
    s = base(); s['feet'] = {1: [.2, .08, 0, .02], -1: [-.23, .09, .12, .03]}; low, aim = -.075, ((.17, -.12, .97), .22, -.03)
    K = [  # hips x, z; hips lean, yaw; chest roll, lean, yaw; head roll, nod, yaw; gun; coat
        ((.03, low), (.08, -.22), (0, .1, -.12), (.2, .08, .3), aim, (.02, 0)),
        ((-.09, low + .035), (-.14, -.3), (-.12, -.3, -.42), (.05, -.12, .5), ((.0, -.16, 1.03), .42, .62), (-.12, .02)),
        ((-.065, low - .02), (-.05, -.26), (-.06, -.1, -.3), (.0, .12, .4), ((.05, -.16, .9), .4, .4), (.1, 0)),
        ((-.02, low + .02), (.03, -.1), (.05, .14, .1), (.0, .34, .05), ((.24, -.02, .52), .3, 1.2), (.05, 0)),
        ((-.02, low + .04), (.0, -.05), (-.12, -.02, .16), (-.05, .2, .0), ((.24, -.0, .5), .3, 1.24), (.0, 0)),
        ((.01, low - .03), (.12, -.1), (.08, .26, .08), (.05, .3, .0), ((.25, -.0, .46), .3, 1.24), (.07, 0)),
        ((-.05, low + .03), (-.05, -.12), (-.05, -.1, -.1), (.05, .0, .1), ((.12, -.14, .8), .3, .75), (-.03, 0)),
        ((.05, low - .015), (.12, -.2), (.02, .15, -.1), (.22, .12, .28), ((.19, -.12, .95), .2, -.12), (.08, 0))][k]
    s['hips'] = [K[0][0], 0, K[0][1]]; s['hips_r'] = [0, *K[1]]; s['chest_r'], s['head_r'], s['gun'], s['coat'] = list(K[2]), list(K[3]), K[4], list(K[5])
    if k == 1: s['feet'][1] = [.2, .1, -.3, .02]
    if k == 3: s['right'] = (.02, -.24, .6)
    if k in (4, 5): s['rod'] = (.32, .05)[k == 5]; s['right'] = 'rod'
    if k in (3, 4, 5): s['grip_left'] = .2
    return s


def jet(k, who):
    """A harpoon on its line: 0 drawn back over the shoulder, free arm on the target, 1 gone, 2 carried on after it, 3 and 4 hauls the line in, hand over hand, 5 catches it, 6 swings it up, 7 back to the shoulder."""
    s = base(); back, fore = {1: [.24, .08, 0, .02], -1: [-.25, .1, .2, .05]}, {1: [.3, .08, 0, .02], -1: [-.36, .16, 1.0, .03]}; low = -.09
    K = [  # feet; hips x, z; hips roll, lean, yaw; chest; head; gun or None; right hand; left hand; coat
        (back, (-.12, low), (0, -.08, -.5), (.12, -.3, -.62), (-.05, .26, .95), ((-.2, -.2, 1.2), .95, .03), None, (.44, .06, 1.02), (.08, 0)),
        (fore, (.1, low - .03), (0, .2, .25), (-.12, .42, .52), (.05, -.3, -.5), None, (.43, -.1, 1.12), (-.12, .4, .66), (-.16, .02)),
        (fore, (.12, low - .07), (0, .26, .3), (-.1, .62, .55), (.0, -.5, -.5), None, (.36, .1, .6), (-.2, .36, .72), (-.1, .04)),
        (back, (.03, low - .04), (0, .12, -.1), (.05, .22, -.35), (.0, .1, .25), None, (.38, -.05, .74), (.1, .12, .74), (.05, 0)),
        (back, (-.13, low - .02), (0, -.14, .1), (-.05, -.2, .4), (.0, .2, -.25), None, (.06, -.2, .7), (.4, .06, .78), (-.05, 0)),
        (back, (-.02, low - .03), (0, .08, -.2), (.05, .22, -.25), (.05, .15, .2), ((.16, -.26, .6), .25, -.22), None, None, (.05, 0)),
        (back, (-.05, low + .03), (0, -.05, -.35), (-.08, -.1, -.4), (.05, .05, .5), ((.12, -.28, .95), .4, .7), None, (.3, .2, .86), (-.04, 0)),
        (back, (-.1, low + .02), (0, -.06, -.45), (.1, -.22, -.55), (-.05, .2, .8), ((-.12, -.2, 1.16), .85, .12), None, (.4, .1, .98), (.05, 0))][k]
    s['feet'] = {i: list(v) for i, v in K[0].items()}; s['hips'] = [K[1][0], 0, K[1][1]]; s['hips_r'], s['chest_r'], s['head_r'] = list(K[2]), list(K[3]), list(K[4]); s['gun'], s['right'], s['left'], s['coat'] = K[5], K[6], K[7], list(K[8]); s['gone'] = K[5] is None
    s['line'] = {1: 'out', 2: 'out', 3: 'haul', 4: 'haul'}.get(k); return s


def garde(k, who):
    """At rest with a long weapon, butt on the ground: the same eight moments as `repos`. Those with a helmet on wipe its glass instead of drinking."""
    s = base(); kind = person(who); b = -1 if kind != 'matelot' else 1; big = kind in ('colosse', 'fer'); shut = kind in ('plomb', 'fer')
    s['feet'] = {-b: [.12, .08, 0, .08 if big else .05], b: [-.05, .08, 0, .05 if big else 0]}; s['hips'] = [0, .07 * b, -.04]; s['hips_r'] = [-.14 * b, 0, -.12 * b]; s['chest_r'] = [.18 * b, .12 if kind in ('guet', 'fer') else .02, 0]; s['head_r'] = [-.1 * b, .02, .1]; s['coat'] = [0, .03 * b]; s['left'] = (.04, .27, .62)
    u = Vector((-.1, .05, .8)).normalized(); s['drop'] = (tuple(Vector((.27, -.3, .03)) + u * .62), math.atan2(u.y, u.x), math.asin(u.z)); s['grip'] = .16; s['grasp'] = True
    if kind == 'colosse': s['left'] = (.13, .1, .72)
    if k == 1: s['chest_r'][1] -= .1; s['hips'][2] += .02; s['head_r'][1] -= .08
    if k in (2, 3):
        up = k == 3; s.pop('drop'); s.pop('grasp'); s['grip'] = -.1; s['grip_left'] = .5; s['left'] = None; s['hips'] = [.05 if up else -.02, 0, .02 if up else -.07]; s['hips_r'] = [0, -.12 if up else .1, 0]; s['feet'] = {i: [.04 * i, .11 if up else .08, .35 if up else 0, .06] for i in (-1, 1)}
        s['chest_r'], s['head_r'], s['gun'], s['coat'] = ([.1, -.36, .1], [.1, -.45, .1], ((.06, -.2, 1.36), math.pi / 2, .08), [.1, 0]) if up else ([0, .16, 0], [0, .12, 0], ((.3, -.2, .9), math.pi / 2, .05), [.03, 0])
    if k == 4: s['hips_r'][2] += .25; s['chest_r'] = [.05, .1, .7]; s['head_r'] = [0, -.05, .75]; s['left'] = (.0, .3, .62)
    if k == 5: s['hips_r'][2] -= .25; s['chest_r'] = [-.05, .1, -.65]; s['head_r'] = [0, -.05, -.8]
    if k == 6: s['chest_r'], s['head_r'], s['left'] = ([-.05, .1, .1], [-.1, .1, .1], (.24, .12, 1.12)) if shut else ([-.08, -.3, .1], [-.05, -.5, .05], (.2, .1, 1.14)); s['flask'] = None if shut else 1.0
    if k == 7: s['chest_r'][1] = .1; s['head_r'] = [.1 if shut else 0, .2, .1]; s['left'] = (.24, .0, 1.16) if shut else (.24, .1, .84); s['flask'] = None if shut else .1
    return s


def line(s):
    """The harpoon's rope: taut after it when it has just gone, or coming in through the hands and falling in loops at the feet."""
    bpy.context.view_layer.update(); I = kit.POSE['root'].matrix_world.inverted() @ kit.POSE['chest'].matrix_world; r, l = I @ Vector(s['right']), I @ Vector(s['left']); up = kit._parent; kit._parent = kit.POSE['root']; m = kit.MATS['rope']
    if s['line'] == 'out': kit.tube([tuple(r + Vector((1.0, .02, -.12))), tuple(r + Vector((.55, .1, .03))), tuple(r + Vector((.2, .06, -.08))), tuple(r.lerp(l, .5) + Vector((.05, 0, -.2))), tuple(l)], .02, m)
    else:
        a, b = (r, l) if r.x > l.x else (l, r); kit.tube([(1.45, -.02, .03), (1.0, .0, .16), tuple(a)], .02, m); kit.tube([tuple(a), tuple(a.lerp(b, .5) + Vector((0, 0, -.06))), tuple(b)], .02, m); kit.tube([tuple(b), (b.x + .02, b.y + .03, .4), (.12, -.16, .06)], .02, m)
        for j in range(3): kit.ring(.12 - .015 * j, .02, (.12 + .02 * j, -.2, .03 + .035 * j), m, (.1 * j, .08, 0))
    kit._parent = up


def repos(k, who):
    """0 weight on one leg, 1 breath, 2 on the way up, 3 a long stretch, weapon overhead, 4 looks round to the left with the whole trunk, 5 to the right, 6 a swig, 7 flask at the chest."""
    s = base(); kind = person(who); b = 1 if kind == 'vif' else -1
    s['feet'] = {-b: [.13, .08, 0, .06], b: [-.05, .08, 0, .0]}; s['hips'] = [0, .07 * b, -.04]; s['hips_r'] = [-.14 * b, .0, .12 * -b]; s['chest_r'] = [.2 * b, .02 if kind != 'vieux' else .14, 0]; s['head_r'] = [-.1 * b, .02, .1]; s['coat'] = [.0, .03 * b]
    s['gun'] = ((.2, -.2, .8), math.pi - .1, .74) if kind == 'fier' else ((.0, -.28, .54), .1, -.4) if kind == 'vif' else None; s['left'] = (.04, .25, .63) if kind != 'vif' else (.05, .28, .55)
    if kind == 'vif': s['grip'] = .1
    if kind == 'vieux': u = Vector((-.08, -.02, .62)).normalized(); s['drop'] = (tuple(Vector((.33, -.35, .03)) + u * .34), math.atan2(u.y, u.x), math.asin(u.z)); s['grip'] = .3; s['grasp'] = True
    if k == 1: s['chest_r'][1] -= .1; s['hips'][2] += .02; s['head_r'][1] -= .08
    if k in (2, 3):
        for q in ('drop', 'grasp', 'grip'): s.pop(q, None)
        s['hips'] = [.05 if k == 3 else -.02, 0, .02 if k == 3 else -.07]; s['hips_r'] = [0, -.12 if k == 3 else .1, 0]; s['left'] = None; s['grip_left'] = .32; s['feet'] = {-1: [-.04, .11 if k == 3 else .08, .35 if k == 3 else 0, .05], 1: [.04, .11 if k == 3 else .08, .35 if k == 3 else 0, .05]}
        s['chest_r'], s['head_r'], s['gun'], s['coat'] = ([.1, -.36, .1], [.1, -.45, .1], ((.06, -.16, 1.34), math.pi / 2, .08), [.1, 0]) if k == 3 else ([0, .16, 0], [0, .12, 0], ((.3, -.16, .92), math.pi / 2, .05), [.03, 0])
    if k == 4: s['hips_r'][2] += .25; s['chest_r'] = [.05, .1, .75]; s['head_r'] = [.0, -.05, .75]; s['twist'] = -.3
    if k == 5: s['hips_r'][2] -= .25; s['chest_r'] = [-.05, .1, -.7]; s['head_r'] = [.0, -.05, -.8]; s['twist'] = .3
    if k == 6: s['chest_r'] = [-.08, -.3, .1]; s['head_r'] = [-.05, -.5, .05]; s['hips'][0] = .05; s['hips_r'][1] = -.06; s['left'] = (.2, .1, 1.14); s['flask'] = 1.0
    if k == 7: s['chest_r'][1] = .1; s['head_r'] = [.0, .2, .1]; s['left'] = (.24, .1, .84); s['flask'] = .1
    return s


HANDS = {'gut': ((.17, -.05, .68), (.18, .05, .72)), 'neck': ((.1, -.05, .98), (.11, .045, 1.0))}


def ventre(k, who):
    """Shot in the belly: folds over it, knees strike, sways, looks up, goes over on the face.
    Columns: whole (roll, tilt, yaw), offset; feet; hips x, z; hips lean, yaw; chest; head; right and left hand; coat."""
    G = HANDS['gut']; kn = {1: [-.3, .1, 1.35, .03], -1: [-.32, .1, 1.35, .05]}
    X = [(None, {1: [.12, .1, -.3, 0], -1: [-.14, .08, 0, .02]}, (-.12, -.07), (.2, .05), (.05, .5, .12), (0, -.15, 0), (.2, -.2, .76), (.2, .12, .8), (-.14, 0)),
         (None, {1: [.2, .08, 0, .02], -1: [-.12, .09, .15, .04]}, (.0, -.13), (.25, .1), (.1, .62, .1), (0, .35, .1), *G, (.12, .02)),
         (None, {1: [.12, .08, 0, .03], -1: [-.2, .13, .7, .05]}, (.0, -.19), (.1, .0), (-.1, .3, -.1), (-.1, -.55, -.1), *G, (.03, -.03)),
         (None, kn, (.02, -.285), (.08, .05), (.0, .6, .05), (0, .5, 0), *G, (-.16, .02)),
         (None, kn, (-.03, -.262), (-.12, .05), (-.08, .0, -.08), (-.1, -.5, -.05), *G, (.02, .0)),
         (None, kn, (.0, -.275), (.03, .05), (.12, .3, .05), (.12, .5, .1), (.17, -.07, .66), (.2, .1, .6), (.03, .02)),
         (((.1, .55, .06), (-.06, 0, .03)), {1: [-.29, .14, 1.35, .03], -1: [-.31, .12, 1.35, .05]}, (.0, -.25), (.08, .0), (.1, .25, .05), (.1, .25, .1), (.17, -.07, .68), (.27, .18, .75), (.06, .02)),
         (((.14, 1.12, .1), (-.2, 0, .05)), {1: [-.28, .2, 1.3, .03], -1: [-.3, .24, 1.3, .05]}, (.0, -.2), (.05, .0), (.1, .08, .05), (.05, -.1, .1), (.16, -.08, .7), (.3, .26, 1.0), (.1, .0)),
         (((.12, 1.5, .12), (-.34, 0, 0)), {1: [-.22, .2, 1.1, .06], -1: [-.3, .32, 1.2, .08]}, (0, -.04), (-.05, .0), (.0, -.12, .0), (.1, -.3, .4), (.14, -.1, .7), (.16, .33, 1.2), (.06, .02)),
         (((.12, 1.52, .14), (-.34, 0, 0)), {1: [-.07, .03, .9, .12], -1: [.08, .1, .8, .22]}, (0, 0), (.06, .08), (.08, .02, .06), (.3, .0, .85), (.13, -.12, .66), (.1, .33, 1.28), (.0, .05))][k]
    s = lay(X, 'ventre', k); s['drop'] = [None, ((.28, -.28, .42), -.5, -.6), ((.26, -.36, .16), -1.2, -.25), *[((.22, -.42, .07), -1.75, .0)] * 7][k]; return s


def poitrine(k, who):
    """Shot in the chest: snapped backwards off his feet, strikes the ground, bounces, one last twitch."""
    X = [(None, {1: [.16, .08, -.1, 0], -1: [-.14, .08, 0, .02]}, (-.08, -.03), (-.2, 0), (.1, -.45, -.3), (0, .45, .1), (.26, -.2, .92), (.33, .14, 1.0), (-.18, .02)),
         (((.05, -.42, .08), (-.06, 0, .1)), {1: [.24, .14, -.4, .02], -1: [-.02, .12, .3, .04]}, (-.04, -.04), (.1, 0), (.12, -.3, -.3), (0, .3, .1), (.32, -.24, 1.0), (.36, .2, 1.08), (-.16, .03)),
         (((.1, -.85, .14), (-.12, 0, .2)), {1: [.38, .26, -.5, .04], -1: [.2, .14, -.2, .06]}, (.0, -.03), (.25, 0), (.1, -.1, -.2), (.1, .5, .1), (.3, -.34, 1.06), (.3, .34, 1.12), (.14, .03)),
         (((.12, -1.28, .18), (-.17, 0, .2)), {1: [.44, .4, -.5, .05], -1: [.36, .22, -.3, .08]}, (.0, -.02), (.3, 0), (.05, .1, -.1), (.1, .5, .1), (.18, -.44, 1.12), (.16, .46, 1.16), (.16, .03)),
         (((.1, -1.56, .2), (-.2, 0, 0)), {1: [.46, .48, -.3, .06], -1: [.42, .32, -.3, .1]}, (.0, -.02), (.3, 0), (.0, -.28, -.0), (.0, -.45, .1), (-.02, -.5, 1.16), (-.04, .5, 1.2), (.12, .06)),
         (((.08, -1.5, .2), (-.22, 0, .07)), {1: [.24, .22, .0, .08], -1: [.3, .3, -.1, .12]}, (.0, .0), (.1, 0), (.05, .12, .0), (.1, .3, .2), (.08, -.48, 1.08), (.06, .48, 1.14), (.04, .06)),
         (((.05, -1.55, .2), (-.22, 0, 0)), {1: [-.03, .03, .4, .12], -1: [.12, .06, .2, .12]}, (.0, .0), (.0, 0), (.02, -.08, .0), (.1, -.15, .3), (-.06, -.48, .98), (-.06, .48, 1.08), (-.02, .06)),
         (((.05, -1.52, .2), (-.22, 0, .02)), {1: [.26, .3, .0, .06], -1: [.1, .05, .2, .12]}, (.0, .0), (-.12, 0), (.08, -.3, .1), (.1, .5, .1), (.22, -.22, .98), (.02, .5, .96), (.0, .06)),
         (((.05, -1.54, .2), (-.22, 0, 0)), {1: [.2, .22, .1, .16], -1: [.02, .03, .4, .14]}, (.0, .0), (-.02, 0), (.02, -.04, .0), (.2, .05, .4), (.17, -.12, .86), (-.05, .49, .98), (.0, .07)),
         (((.05, -1.55, .2), (-.22, 0, 0)), {1: [.06, .14, .3, .24], -1: [-.02, .03, .5, .14]}, (.0, .0), (.0, .05), (.0, .0, .0), (.35, .0, .85), (.13, -.1, .8), (-.07, .47, 1.02), (.0, .08))][k]
    s = lay(X, 'poitrine', k); s['drop'] = [None, None, ((.2, -.42, 1.15), -.6, 1.0), ((.16, -.5, .95), -1.0, .3), ((.1, -.54, .45), -1.4, -.4), ((.06, -.56, .14), -1.7, .2), *[((.05, -.57, .07), -1.8, .0)] * 4][k]
    if k < 2: s['gun'] = (((.15, -.18, .95), .1, .5), ((.24, -.3, 1.02), -.2, .8))[k]
    if kit.POSE.get('pole') and 0 < k < 4:  # a long weapon flies lower
        if k == 1: s['gun'] = ((.24, -.3, .95), -.2, .35)
        else: s['drop'] = (((.15, -.42, .72), -.6, .25), ((.1, -.5, .45), -1.0, .0))[k - 2]
    return s


def gorge(k, who):
    """Hit in the throat: hands to the neck, staggers half a turn, one knee, falls on the side and curls."""
    N_ = HANDS['neck']
    X = [(None, {1: [.12, .08, 0, 0], -1: [-.14, .08, 0, .02]}, (-.07, -.03), (-.1, .1), (-.15, -.2, .3), (-.3, -.5, .3), (.2, -.2, .8), (.16, .1, .95), (-.1, .03)),
         (((0, 0, .35), (0, 0, 0)), {1: [-.02, .08, 0, .05], -1: [-.24, .09, .1, .03]}, (-.08, -.09), (.05, .1), (.1, .32, .1), (.1, .3, .0), *N_, (.06, .06)),
         (((0, 0, .95), (-.03, .03, 0)), {1: [.2, .15, -.3, .06], -1: [-.12, .08, 0, .05]}, (.0, -.06), (-.05, .2), (-.2, -.15, .3), (.2, -.35, .1), *N_, (-.08, .12)),
         (((0, 0, 1.6), (-.05, .08, 0)), {1: [.22, .08, 0, -.04], -1: [-.1, .16, .5, .02]}, (.05, -.12), (.15, .2), (.2, .28, .2), (-.2, .3, .0), *N_, (.1, .13)),
         (((0, 0, 2.2), (-.06, .14, 0)), {1: [.12, .08, 0, .08], -1: [.22, .12, -.2, -.02]}, (-.05, -.1), (-.1, .1), (-.22, -.22, .1), (.1, -.55, .1), *N_, (-.05, .1)),
         (((0, .05, 2.5), (-.06, .16, 0)), {1: [.2, .08, 0, .05], -1: [-.26, .1, 1.3, .03]}, (.0, -.27), (.1, .05), (-.1, .4, .05), (-.1, .4, .0), *N_, (-.12, .04)),
         (((.62, .12, 2.66), (-.04, .16, .0)), {1: [.24, .1, 0, .1], -1: [-.2, .1, 1.3, .03]}, (.0, -.25), (.1, .0), (-.2, .3, .0), (-.25, .3, .0), *N_, (.06, -.05)),
         (((1.2, .12, 2.74), (-.02, .16, .0)), {1: [.26, .2, 0, .08], -1: [-.05, .16, .9, .05]}, (.0, -.16), (.1, .0), (-.15, .25, .0), (-.4, .2, .0), (.1, -.05, .98), (.2, .12, .9), (.05, -.06)),
         (((1.56, .1, 2.8), (0, .16, .0)), {1: [.34, .24, .1, .06], -1: [.12, .16, .4, .05]}, (.0, -.06), (.2, .0), (-.05, .2, .0), (.25, .1, .0), (.12, -.05, .96), (.32, .1, .86), (.04, -.04)),
         (((1.5, .12, 2.8), (0, .16, .0)), {1: [.24, .24, .4, .0], -1: [.04, .1, .6, .05]}, (.0, -.03), (.25, .05), (-.02, .3, -.1), (-.12, .3, -.05), (.12, -.05, .95), (.33, -.0, .84), (.02, -.04))][k]
    s = lay(X, 'gorge', k); s['drop'] = [((.24, -.24, .6), -.3, -.7), ((.2, -.36, .2), -1.0, -.3), *[((.12, -.42, .07), -1.5, 0)] * 8][k]; s['twist'] = (0, -.3, -.7, -.6, -.5, -.3, 0, 0, 0, 0)[k]; return s


WOUND = {'ventre': (.17, 0, .7), 'poitrine': (.16, .03, .88), 'gorge': (.09, .0, 1.0)}


def lay(X, where, k):
    s = base(); s['whole'], s['feet'] = X[0], X[1]; s['hips'] = [X[2][0], 0, X[2][1]]; s['hips_r'] = [0, *X[3]]; s['chest_r'], s['head_r'] = list(X[4]), list(X[5]); s['right'], s['left'], s['coat'] = X[6], X[7], list(X[8])
    s['wound'] = (WOUND[where], min(1, .35 + .13 * k)); s['down'] = {'ventre': 7, 'poitrine': 4, 'gorge': 7}[where] <= k; return s


def pose():
    P = kit.POSE; mode, k, who = P['mode'], P['k'], P.get('who', 0)
    if P.get('given'): return P['given']
    pole = P.get('pole')
    if mode in ('walk', 'repos'): kit.POSE['A'] = None
    return walk(P['f'], who) if mode == 'walk' else {'tir': jet if pole else tir, 'repos': garde if pole else repos, 'ventre': ventre, 'poitrine': poitrine, 'gorge': gorge}[mode](k, who) if mode in COUNT else base()


def frame(at, r, parent):
    """Joint: a frame turned by r about the point `at`; what is put in it keeps the coordinates of the upright body."""
    e = bpy.data.objects.new('joint', None); bpy.context.scene.collection.objects.link(e); e.parent = parent; R = Euler(r).to_matrix(); at = Vector(at); e.rotation_euler = r; e.location = at - R @ at; return e


def turn(at, r): at = Vector(at); return Matrix.Translation(at) @ Euler(r).to_matrix().to_4x4() @ Matrix.Translation(-at)


def bones(a, b, l1, l2, way):
    """Two bones from a towards b, bent towards `way`: returns the joint and the end that can be reached."""
    d = b - a; L = min(max(d.length, abs(l1 - l2) + .02), (l1 + l2) * .999); u = d.normalized(); x = (l1 * l1 - l2 * l2 + L * L) / (2 * L); n = way - u * way.dot(u); n = n.normalized() if n.length > 1e-4 else Vector((0, 0, 1))
    return a + u * x + n * math.sqrt(max(0, l1 * l1 - x * x)), a + u * L


def legs(cloth, boots, wide, high, stance):
    """Legs of the pose, then the joints: leaves the hips as parent for whatever is built next."""
    from kit import tube, ball, ring, box
    s = kit.POSE['s'] = pose(); root = kit._parent; kit.POSE['root'] = root
    if s['whole']: r, at = s['whole']; e = bpy.data.objects.new('whole', None); bpy.context.scene.collection.objects.link(e); e.parent = root; e.rotation_euler = r; e.location = at; root = kit._parent = e
    H = turn((0, 0, HIP), s['hips_r']); H.translation += Vector(s['hips']); back = H.inverted(); kit.POSE['legs'] = []; R3 = H.to_3x3()
    for i in (-1, 1):
        x, z, pitch, out = s['feet'][i]; hip = H @ Vector((0, i * .08 * wide, HIP)); y = i * ((stance + .015) * wide + out)
        knee, foot = bones(hip, Vector((x - .02, y, z)), .264, .264, Vector((1, i * (.12 + out), .15)) if pitch < 1.1 else Vector((1, i * .1, -.5)))
        tube([tuple(hip), tuple(hip.lerp(knee, .5)), tuple(knee)], .092 * wide, cloth, .072); ball(.073, tuple(knee), cloth, sub=2); tube([tuple(knee), tuple(knee.lerp(foot, .5)), tuple(foot)], .072, cloth, .055)
        c = foot.lerp(knee, min(.95, high / .3 * .8)); tube([tuple(foot), tuple(foot.lerp(c, .5)), tuple(c)], .064, boots, .082); ring(.078, .015, tuple(c), boots); e = Vector((.055 * math.cos(pitch), 0, -.055 * math.sin(pitch))) + Vector((0, 0, -.075 * math.cos(pitch))); box((.25, .12, .09), tuple(foot + e), boots, (0, pitch, i * .16), .035)
        kit.POSE['legs'] += [(back @ hip, back @ knee, .095 * wide), (back @ knee, back @ foot, .085)]
    kit.POSE['legobj'] = [o for o in root.children if o.type in ('MESH', 'CURVE')]
    e = bpy.data.objects.new('hips', None); bpy.context.scene.collection.objects.link(e); e.parent = root; e.matrix_local = H; kit._parent = e
    kit.POSE['hips'], kit.POSE['chest'] = e, frame(WAIST, s['chest_r'], e)


def hang(p, f):
    """Cloth below the belt: comes late behind the hips, then gives way to the legs that push it."""
    s = kit.POSE['s']; back, side = s['coat']; f2 = f * f; t = s.get('twist', 0) * f2; c, n = math.cos(t), math.sin(t); p = Vector((p.x * c - p.y * n - back * f2, p.x * n + p.y * c + side * f2, p.z + .25 * abs(back) * f2))
    if s.get('walk') and p.x < .02:  # the two tails open in turn, each over the leg that is behind
        i = 1 if p.y > 0 else -1; back = max(0, i * math.cos(TAU * (kit.POSE['f'] - .08))); p = Vector((p.x - .12 * back * f2, p.y + i * .15 * back * f2, p.z + .12 * back * f2))
    for a, b, r in kit.POSE['legs']:
        d = b - a; q = min(1, max(0, (p - a).dot(d) / d.length_squared)); m = a + d * q; v = p - m; v.z *= .3; l = v.length; r += .035
        if l < r: v = v / l if l > 1e-4 else Vector((-1, 0, 0)); p = p + v * (r - l)
    return p


def bend():
    """Bends the upright trunk: below the belt it follows the hips, above the ribs the chest, above the collar the head."""
    s = kit.POSE['s']; C, D = turn(WAIST, s['chest_r']), turn(NECK, s['head_r']); I = Matrix.Identity(4); bpy.context.view_layer.update()
    def at(z):
        w, h = smooth(.58, .84, z), smooth(1.0, 1.07, z); r = [w * v for v in s['chest_r']]
        return turn(WAIST, r) @ (turn(NECK, [h * v for v in s['head_r']]) if h else I)
    for o in kit.POSE['hips'].children:
        if o.type not in ('MESH', 'CURVE'): continue
        M = o.matrix_local.copy(); pts = [v for v in o.data.vertices] if o.type == 'MESH' else [p for q in o.data.splines for p in q.points]; W = [M @ Vector(v.co[:3]) for v in pts]; lo, hi = min(p.z for p in W), max(p.z for p in W)
        if lo > 1.02 or lo > .84 and hi < 1.0 or hi < .58 or hi - lo < .2 and (hi < .72 or lo > 1.0 or len(pts) < 200 and o.type == 'MESH'): o.matrix_local = at((lo + hi) / 2 if lo <= 1.02 else 1.1) @ M; continue
        B = M.inverted()
        for v, p in zip(pts, W): q = B @ (at(p.z) @ p); v.co = q if o.type == 'MESH' else (*q, 1)


def carried(P, yaw, pitch):
    s = kit.POSE['s']; return s.get('drop') or s['gun'] or (P, yaw, pitch)


def grasp(p):
    """A weapon that stands on the ground: the right hand goes to it, whatever the chest does."""
    s = kit.POSE['s']
    if s.get('grasp'): bpy.context.view_layer.update(); s['right'] = tuple(kit.POSE['chest'].matrix_world.inverted() @ kit.POSE['root'].matrix_world @ Vector(p))


def flask(h, tip):
    """Flat bottle in the left hand, tipped towards the mouth."""
    q = (0, -2.2 * tip, .3); kit.box((.05, .1, .13), tuple(h + Vector((.03, 0, .0))), kit.MATS['bronze'], q, .02); d = Euler(q).to_matrix() @ Vector((0, 0, .15)); kit.cyl(.018, .018, .05, tuple(h + Vector((.03, 0, 0)) + d * .85), kit.MATS['gunmetal'], q, 8, 0)


def arm(sh, hand):
    """Elbow of an arm that keeps its length, down and out."""
    a, h = Vector(sh), Vector(hand); i = 1 if a.y > 0 else -1; return bones(a, h, .215, .215, Vector((-.45, i * .55, -.6)) if h.z < 1.05 else Vector((.25, i * .9, -.3)))


def finish_():
    """Last touches: the trunk bends, the wound opens, a fallen body is laid on the ground and its cloth with it."""
    bend(); s = kit.POSE['s']
    if s.get('line'): line(s)
    if s.get('wound'):
        import gore; gore.wet(); (x, y, z), q = s['wound']; up = kit._parent; kit._parent = kit.POSE['chest']; m = kit.MATS
        back = [(-.135, .03, .74)] if kit.POSE['mode'] == 'ventre' else []
        for bx, by, bz in back: gore.lump(.035 + .02 * q, (bx, by, bz), m['meat'], 9, (.5, 1.1, 1), .7); gore.lump(.05 + .06 * q, (bx + .012, by, bz - .04), m['gore'], 7, (.4, 1.2, 1.2), .7)
        gore.lump(.05 + .02 * q, (x, y, z), m['meat'], 4, (.5, 1.1, 1), .6); gore.lump(.06 + .05 * q, (x - .02, y, z - .05 * q), m['gore'], 5, (.45, 1.15, 1.35), .6); [kit.tube([(x + .01, y + w, z - .02), (x, y + w * 1.3, z - .1 * q - .03), (x - .03, y + w * 1.5, z - .22 * q - .03)], .018, m['gore'], .008) for w in (-.05, .0, .04)]; kit._parent = up
    if not s.get('down'): return
    bpy.context.view_layer.update(); body = [o for o in [*kit.POSE['hips'].children, *kit.POSE['chest'].children] if o.type == 'MESH' and not o.get('cloth')]; root = kit.POSE['root']; I = root.matrix_world.inverted()
    low = min((I @ (o.matrix_world @ v.co)).z for o in body for v in o.data.vertices); w = kit.POSE['hips'].parent; w.location.z -= low - .012; bpy.context.view_layer.update()
    for o in kit.POSE['hips'].children:
        if not o.get('cloth'): continue
        T = I @ o.matrix_world; B = T.inverted()
        for v in o.data.vertices:
            p = T @ v.co
            if p.z < .02: p.z = .02 + .12 * max(0, .02 - p.z) * abs(math.sin(p.x * 23 + p.y * 17)); v.co = B @ p
