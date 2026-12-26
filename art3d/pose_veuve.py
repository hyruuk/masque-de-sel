"""How the Widows move. Same keys as pose.py, plus: `veil` (back, side, lift) for crepe hung from the head, `bolt` (point beside the rifle for the right hand),
`grasp`/`grasp_left`: hands that follow a rifle standing in the ground's frame. who: 0 hennin (walks with the rifle as a crozier), 1 duellist in the hat, 2 mantilla."""
import math
from mathutils import Vector
import kit, pose as J
from pose import base, paces, swing, smooth, TAU, HANDS

SETS = ('tir', 'repos', 'poitrine', 'gorge')
TIMES = {'poitrine': (.06, .08, .08, .09, .10, .09, .07, .06, .08), 'gorge': (.10, .22, .42, .30, .34, .40, .10, .16, .09)}
GROUND = .355 * 1.42  # reach of a step times the size of the woman: all three cover the same ground in a loop
SIZE = (1.42, 1.38, 1.46)
GAITS = (dict(lift=.27, drop=.06, low=-.03, lean=-.1, turn=.5, roll=.12, wide=-.03), dict(lift=.26, drop=.075, low=-.05, lean=.1, turn=.5, roll=.16, wide=.02), dict(lift=.22, drop=.05, low=-.11, lean=.2, turn=.42, roll=.24, wide=-.07))
BUTT = .44


def plant(T, M):
    """Rifle with its butt on T, pointing through M."""
    T = Vector(T); u = (Vector(M) - T).normalized(); return tuple(T + u * BUTT), math.atan2(u.y, u.x), math.asin(u.z)


def walk(f, who):
    s = base(); g = dict(GAITS[who], step=GROUND / SIZE[who]); c = lambda late=0, n=1: math.cos(TAU * n * (f - late)); q = lambda late=0: math.sin(TAU * (f - late))
    for i in (-1, 1): x, up, pitch, heel = paces((f + (0 if i < 0 else .5)) % 1, g); s['feet'][i] = [x, .08 + g['lift'] * up + .085 * heel, pitch, g['wide']]
    s['hips'] = [0, -.055 * q(), g['low'] - g['drop'] * c(.07, 2)]; s['hips_r'] = [-g['roll'] * q(.02), g['lean'] * .35 + .03 * c(.1, 2), g['turn'] * .75 * c()]
    s['chest_r'] = [1.6 * g['roll'] * q(.05), g['lean'] * .65 + .07 * c(.12, 2), -g['turn'] * .75 * c() - g['turn'] * c(.06)]; s['head_r'] = [-.6 * g['roll'] * q(.12), -g['lean'] * .7 + .1 * c(.22, 2) - (.06 if who == 0 else 0), g['turn'] * .9 * c(.03)]
    s['coat'] = [.13 + .1 * c(.24, 2), .13 * q(.22)]; s['twist'] = -.4 * c(.14); s['walk'] = 1; s['veil'] = ((.34 + .17 * c(.34, 2)) * (1, 1, .45)[who], .26 * q(.32), 0); lag, bob = c(.13), c(.17, 2)
    if who == 0:  # the rifle is her crozier: planted with the left foot, she passes it without a look
        x, up, _, _ = paces((f + .5) % 1, g); T = Vector((x + .2, -.37, .03 + .2 * up)); s['drop'] = plant(T, T + Vector((.1 - (T.x - .16) * .62, .03, .8))); s['grip'] = .42; s['grasp'] = True; s['left'] = swing(1, .8 * c(.05))
    elif who == 1:  # on the shoulder, the free arm swings wide
        s['gun'] = ((.24, -.23, .82 + .04 * bob), math.pi - .1 - .26 * lag, .52 - .14 * bob - .1 * q(.1)); s['left'] = swing(1, 1.05 * c(.05) - .05)
    else:  # stalks, rifle low across the hips, muzzle searching from side to side
        s['gun'] = ((.12, -.23, .66 + .03 * bob), .35 + .38 * lag, .02 + .1 * bob); s['grip_left'] = .28
    return s


def tir(k, who):
    """0 aim, 1 kick, 2 thrown back, 3 rifle down, hand on the bolt, 4 bolt torn back, the case flies, 5 bolt home, 6 swing up, 7 eye to the glass. Two kneel, the duellist lunges."""
    s = base(); lunge = who == 1; low = -.2 if lunge else -.265; up = .06 if lunge else 0
    s['feet'] = {1: [.35, .08, 0, .02], -1: [-.36, .14, .55, .06]} if lunge else {1: [.25, .08, 0, .03], -1: [-.27, .1, 1.3, .06]}
    K = [  # hips x, dz; hips lean, yaw; chest; head; rifle in the ground's frame; coat; veil; whole body
        ((.03, 0), (.08, -.3), (.04, .16, -.2), (.24, .1, .46), ((.2, -.1, .74 + up), 0, 0), (.04, .02), (.12, .0, 0), None),
        ((-.12, .05), (-.2, -.4), (-.2, -.42, -.5), (.1, -.35, .5), ((-.02, -.12, .98 + up), .12, .78), (-.22, .05), (-.4, .1, .1), ((0, -.2, 0), (-.12, 0, 0))),
        ((-.09, .0), (-.1, -.35), (-.12, -.2, -.4), (.0, .25, .4), ((.05, -.13, .85 + up), .15, .42), (.16, .0), (.42, .1, 0), ((0, -.1, 0), (-.1, 0, 0))),
        ((-.02, .02), (.04, -.1), (.08, .18, .1), (.0, .42, .0), ((.2, -.1, .62 + up), .5, .55), (.06, 0), (.12, 0, 0), None),
        ((-.05, .04), (-.04, -.2), (-.2, -.06, -.5), (-.1, .3, .3), ((.17, -.06, .66 + up), .55, .8), (.0, .04), (.05, -.12, 0), None),
        ((.02, .0), (.1, .0), (.14, .26, .25), (.05, .35, -.1), ((.22, -.1, .58 + up), .45, .42), (.08, 0), (.18, .1, 0), None),
        ((-.04, .04), (-.04, -.2), (-.05, -.08, -.2), (.05, .0, .2), ((.12, -.12, .78 + up), .25, .75), (-.04, 0), (.06, .05, 0), None),
        ((.05, -.01), (.12, -.3), (.05, .22, -.2), (.3, .16, .46), ((.23, -.1, .73 + up), .04, -.1), (.1, 0), (.2, .0, 0), None)][k]
    s['hips'] = [K[0][0], 0, low + K[0][1]]; s['hips_r'] = [0, *K[1]]; s['chest_r'], s['head_r'], s['drop'], s['coat'], s['veil'], s['whole'] = list(K[2]), list(K[3]), K[4], list(K[5]), K[6], K[7]
    s['grasp'] = s['grasp_left'] = True; s['grip_left'] = .2
    if k == 1: s['feet'][1][1:3] = [.17, -.45]
    if k in (3, 4, 5): s['bolt'] = ((.02, -.08, .07), (-.24, -.16, .12), (.1, -.07, .06))[k - 3]
    if k == 4: s['shell'] = (.02, -.3, .42)
    return s


def repos(k, who):
    """0 leans on the rifle, 1 breath, 2 hand to the veil, 3 veil (or brim) up, on her toes, eyes on the horizon, 4 looks left, 5 right, 6 blows on the muzzle, 7 considers it. Same order as pose.repos: the game plays them alike."""
    s = base(); b = (-1, 1, -1)[who]
    s['feet'] = {-b: [.15, .08, 0, .07], b: [-.05, .08, 0, 0]}; s['hips'] = [-.05, .1 * b, -.05]; s['hips_r'] = [-.2 * b, .02, -.1 * b]; s['chest_r'] = [.26 * b, .16, 0]; s['head_r'] = [-.16 * b, .04, .1]; s['coat'] = [.02, .05 * b]; s['veil'] = (.1, .05 * b, 0)
    s['drop'] = plant((.36, -.2, .03), (.24, -.06, 1.3)); s['grasp'] = s['grasp_left'] = True; s['grip'] = .5; s['grip_left'] = .62
    if who == 1: s.pop('grasp_left'); s['left'] = (-.02, .26, .62)  # fist on the hip
    if k == 1: s['chest_r'][1] -= .2; s['hips'][2] += .035; s['head_r'][1] -= .14; s['veil'] = (.16, -.03 * b, 0)
    if k in (2, 3):
        up = k == 3; s['drop'] = plant((.2, -.42, .03), (.16, -.42 - .12 * up, 1.3)); s['grip'] = .4; s.pop('grasp_left', None); s['left'] = (.2, .34, 1.28) if up else (.24, .06, 1.08)
        s['feet'] = {i: [.05 * i, .15 if up else .08, .5 if up else 0, .03] for i in (-1, 1)}; s['hips'] = [.05 if up else -.03, 0, .06 if up else -.09]; s['hips_r'] = [0, -.1 if up else .1, .1]
        s['chest_r'], s['head_r'], s['veil'] = ([.12, -.3, .25], [.05, -.35, .1], (.2, .1, 1.0)) if up else ([0, .22, 0], [0, .3, 0], (.08, 0, .15))
    if k == 4: s['hips_r'][2] += .3; s['chest_r'] = [.1, .1, .65]; s['head_r'] = [0, -.05, .85]; s['veil'] = (.14, -.22, 0)
    if k == 5: s['hips_r'][2] -= .3; s['chest_r'] = [-.08, .1, -.6]; s['head_r'] = [0, -.05, -.85]; s['veil'] = (.14, .22, 0)
    if k in (6, 7):
        near = k == 6; s['feet'] = {1: [.1, .08, 0, .05], -1: [-.1, .08, 0, .08]}; s['hips'] = [-.05, .05, -.09 if near else -.03]; s['hips_r'] = [.08, .06 if near else 0, -.2]
        s['drop'] = plant((.75, -1.05, .03), (.27, -.07, 1.0) if near else (.36, -.16, 1.24)); s['grip'], s['grip_left'] = (.72, 1.0) if near else (.66, .92); s['grasp_left'] = True; s['left'] = None
        s['chest_r'], s['head_r'], s['veil'] = ([-.06, .3, -.15], [0, .3, -.15], (-.02, .0, .1)) if near else ([.08, -.14, -.2], [.2, -.1, -.2], (.2, .1, 0))
    return s


def poitrine(k, who):
    """Shot in the chest: thrown back, the weight of the rifle at arm's length spins her once round, it leaves her hand, she drops on her back.
    whole (roll, tilt, yaw), offset; feet; hips x, z; hips lean, yaw; chest; head; right and left hand; coat."""
    W = lambda a: (.1, a * .52, 1.08)
    X = [(None, {1: [.2, .14, -.4, 0], -1: [-.16, .08, 0, .02]}, (-.12, -.03), (-.18, -.1), (.1, -.5, -.35), (0, .45, .2), None, None, (-.2, .02)),
         (((0, -.12, -.75), (-.06, 0, 0)), {1: [.24, .22, .3, .06], -1: [-.04, .08, 0, .03]}, (.0, -.07), (.0, -.3), (-.2, -.1, -.6), (.1, .1, .7), None, (.3, .3, .95), (.05, .12)),
         (((0, .1, -1.95), (-.08, .02, 0)), {1: [.1, .26, .7, .1], -1: [.02, .08, 0, .02]}, (.0, -.05), (.05, -.3), (-.25, .15, -.45), (.2, .2, .7), None, W(1), (.1, .3)),
         (((-.08, .05, -3.15), (-.08, .05, 0)), {1: [-.2, .24, .9, .1], -1: [.04, .08, 0, .0]}, (.0, -.03), (-.05, -.25), (-.15, -.1, -.4), (.1, -.2, .5), None, W(1), (.05, .34)),
         (((.05, -.2, -4.2), (-.06, .04, 0)), {1: [.2, .2, -.3, .12], -1: [-.04, .08, 0, .04]}, (.0, -.03), (-.1, -.1), (.1, -.35, -.2), (.0, -.45, .3), W(-1), W(1), (-.1, .3)),
         (((.05, -.6, -4.85), (-.02, .04, 0)), {1: [.34, .28, -.5, .08], -1: [.1, .1, -.2, .06]}, (.0, -.05), (.12, 0), (.05, -.15, -.1), (.0, .45, .1), (.3, -.42, 1.12), (.3, .42, 1.16), (.14, .16)),
         (((.05, -1.15, -5.1), (0, .02, 0)), {1: [.42, .42, -.5, .06], -1: [.3, .24, -.3, .08]}, (.0, -.05), (.28, 0), (.0, .05, .0), (.0, .5, .1), (.22, -.46, 1.14), (.2, .46, 1.18), (.16, .06)),
         (((.05, -1.56, -5.15), (0, .0, 0)), {1: [.42, .46, -.3, .08], -1: [.34, .3, -.3, .1]}, (.0, -.02), (.25, 0), (.0, -.28, .0), (.0, -.4, .1), (-.02, -.5, 1.16), (-.04, .5, 1.2), (.1, .1)),
         (((.06, -1.48, -5.15), (0, 0, .06)), {1: [.2, .2, .0, .1], -1: [.24, .26, -.1, .1]}, (.0, .0), (.08, 0), (.04, .1, .0), (.1, .3, .3), (.06, -.48, 1.05), (.06, .48, 1.12), (.04, .12)),
         (((.05, -1.55, -5.15), (0, 0, 0)), {1: [.1, .22, .3, .2], -1: [-.02, .03, .5, .12]}, (.0, .0), (.0, .05), (.0, .0, .0), (.35, .0, .85), (.14, -.12, .8), (-.07, .47, 1.04), (.0, .12))][k]
    s = J.lay(X, 'poitrine', k); s['down'] = k >= 7; s['veil'] = ((-.45, 0, .1), (.1, .4, 0), (.2, .55, 0), (.2, .55, 0), (.05, .5, .1), (-.3, .3, .3), (-.4, .1, .5), (.0, .3, .3), (.05, .35, .2), (.04, .4, .2))[k]; s['twist'] = (0, .35, .6, .6, .5, .2, 0, 0, 0, 0)[k]
    if k < 4: s['gun'] = (((.18, -.2, .97), .15, .55), ((.3, -.24, .9), -.35, .05), ((.36, -.26, .88), -.3, -.02), ((.36, -.26, .92), -.25, .06))[k]; s['grip_left'] = .22
    else: s['drop'] = (((-.42, .3, .85), 2.6, .15), ((-.36, .52, .5), 2.3, -.25), ((-.28, .62, .3), 2.2, .3), *[((-.24, .66, .07), 2.4, 0)] * 3)[k - 4]
    return s


def gorge(k, who):
    """Hit in the throat: her head snaps, she plants the rifle, draws herself up, stands far too long, sways, lets go, then folds all at once, knees, waist, face down."""
    N_ = HANDS['neck']; kn = {1: [-.26, .1, 1.35, .04], -1: [-.3, .1, 1.35, .05]}; feet = lambda: {1: [.09, .08, 0, .03], -1: [-.08, .08, 0, .03]}; low = (.03, -.3, .55), (.03, .3, .55)
    X = [(None, {1: [.18, .12, -.3, 0], -1: [-.18, .08, 0, .02]}, (-.1, -.04), (-.12, .1), (-.15, -.28, .3), (-.25, -.6, .3), None, N_[1], (-.16, .03)),
         (None, {1: [.12, .08, 0, .03], -1: [-.2, .1, .2, .04]}, (-.03, -.11), (.14, .05), (.12, .4, .1), (.1, .4, .0), None, N_[1], (.1, .04)),
         (None, feet(), (.0, .02), (-.04, 0), (.0, -.12, .0), (.0, -.2, .0), None, N_[1], (.0, .0)),
         (((.24, 0, .1), (0, .05, 0)), feet(), (.0, .0), (.0, 0), (.14, .0, .1), (.35, .1, .1), None, N_[1], (.0, -.14)),
         (((-.28, .03, .0), (0, -.05, 0)), {1: [.09, .13, .2, .04], -1: [-.08, .08, 0, .03]}, (.0, -.02), (.02, 0), (-.2, .05, -.1), (-.4, .35, .0), None, low[1], (.0, .16)),
         (((-.04, -.1, .0), (-.02, 0, 0)), feet(), (.0, .02), (-.08, 0), (-.03, -.22, .0), (.1, -.65, .1), *low, (-.03, .0)),
         (((-.05, .02, .0), (.05, 0, 0)), kn, (.02, -.285), (.04, 0), (.0, .15, .0), (.1, .5, .0), (.1, -.42, .95), (.1, .42, .95), (-.2, .0)),
         (((-.15, .1, .05), (.02, 0, 0)), kn, (-.03, -.285), (.35, 0), (-.1, .85, .05), (-.1, .6, .0), (.24, -.2, .7), (.28, .16, .74), (.06, .0)),
         (((.16, 1.08, .1), (-.2, 0, .05)), {1: [-.28, .2, 1.3, .03], -1: [-.3, .24, 1.3, .05]}, (.0, -.2), (.05, .0), (.1, .1, .05), (.05, -.1, .1), (.2, -.1, .72), (.3, .3, 1.0), (.08, .05)),
         (((.12, 1.52, .14), (-.34, 0, 0)), {1: [-.07, .03, .9, .16], -1: [.12, .1, .8, .26]}, (.0, .0), (.06, .1), (.1, .02, .08), (.3, .0, .9), (.13, -.12, .7), (.08, .36, 1.26), (.0, .07))][k]
    s = J.lay(X, 'gorge', k); s['down'] = k >= 8; s['veil'] = ((-.4, .1, .1), (.35, 0, 0), (.08, 0, 0), (.05, -.3, 0), (.05, .34, 0), (.3, .0, 0), (-.35, 0, .4), (-.15, .1, .2), (.05, .2, 0), (.04, .28, 0))[k]
    if k == 0: s['gun'] = ((.24, -.24, .82), .1, 1.0)
    elif k < 5: s['drop'] = plant((.24, -.38, .03), ((.3, -.34, 1.3), (.2, -.36, 1.3), (.2, -.5, 1.3), (.24, -.1, 1.3))[k - 1]); s['grasp'] = True; s['grip'] = .42
    else: s['drop'] = (plant((.26, -.4, .03), (.75, -.95, 1.2)), ((.44, -.5, .16), -.5, .12), *[((.36, -.55, .07), -.3, 0)] * 3)[k - 5]
    return s


def pose():
    P = kit.POSE; mode, who = P['mode'], P['who']
    if mode in ('walk', 'repos'): P['A'] = None
    return walk(P['f'], who) if mode == 'walk' else {'tir': tir, 'repos': repos, 'poitrine': poitrine, 'gorge': gorge}[mode](P['k'], who)


def veil(o):
    """Crepe hung from the head: streams behind and to the side, always later than she is; lifted, its left side goes up with the hand."""
    s = kit.POSE['s']; back, side, lift = s.get('veil', (.08, 0, 0)); M = o.matrix_local.copy(); B = M.inverted(); W = [M @ v.co for v in o.data.vertices]; top, end = max(p.z for p in W), min(p.z for p in W)
    for v, p in zip(o.data.vertices, W):
        f = (top - p.z) / (top - end); g = smooth(.12, 1, f) ; w = math.sin(TAU * (kit.POSE['f'] * 2 - f * .9)) * .05 * f if s.get('walk') else 0; L = lift * g * smooth(-.05, .16, p.y)
        v.co = B @ Vector((p.x - .07 * smooth(.1, .5, f) - back * g + w + .1 * L, p.y + side * g + .2 * L, p.z + .3 * abs(back) * g * f + .62 * L))
    return o


def rifle(build, along, P, yaw, pitch):
    """Builds the rifle in the hands (chest) or in the ground's frame (`drop`), and sends the hands to it."""
    s = kit.POSE['s']; P, yaw, pitch = J.carried(P, yaw, pitch); loose = s.get('drop'); up = kit._parent; kit._parent = kit.POSE['root' if loose else 'chest']; build(P, yaw, pitch); at, _ = along(P, yaw, pitch)
    if s.get('shell'): kit.cyl(.026, .026, .11, at(*s['shell']), kit.MATS['bronze'], (.7, .9, 0), 8, 0)
    kit._parent = up; a, b = at(*s['bolt']) if s.get('bolt') else at(s.get('grip', -.03), 0, -.03), at(s.get('grip_left', .34), 0, -.02)
    if loose:
        import bpy; bpy.context.view_layer.update(); I = kit.POSE['chest'].matrix_world.inverted() @ kit.POSE['root'].matrix_world; a, b = tuple(I @ Vector(a)), tuple(I @ Vector(b))
        if s.get('grasp'): s['right'] = a
        if s.get('grasp_left'): s['left'] = b
    return a, b
