"""How the gravediggers move: walk 16, tir 8 (she digs: this is her healing gesture), repos 8, two deaths of 10 (ventre, poitrine; the last picture is the corpse).
Same skeleton and conventions as pose.py. The spade is given by its tip and the direction of its handle, in the frame of the ground; hands go to it.
Persons: 0 pale veil, brisk, lantern held out; 1 tall one in the wide hat, rolls as on a deck; 2 stout elder, waddles, spade as a staff."""
import math
from mathutils import Vector
import kit
from pose import TAU, DUTY, base, paces, swing, arm, WOUND

GAITS = (dict(step=.33, lift=.27, drop=.065, low=-.05, lean=.05, arm=.95, turn=.36, roll=.12, wide=-.01), dict(step=.36, lift=.28, drop=.078, low=-.045, lean=-.05, arm=1.1, turn=.46, roll=.2, wide=.05), dict(step=.27, lift=.22, drop=.07, low=-.07, lean=.2, arm=.6, turn=.26, roll=.27, wide=.07))
SCALE = (1.3, 1.36, 1.24)
STRIDES = [round(g['step'] * 2 / DUTY * s * 62) for g, s in zip(GAITS, SCALE)]  # px of ground in one loop
SETS = ('tir', 'repos', 'ventre', 'poitrine')
TIMES = {'ventre': (.07, .12, .14, .30, .26, .34, .09, .10, .09), 'poitrine': (.06, .08, .10, .30, .34, .08, .10, .08, .10)}
TIP = 1.08


def shovel(s, tip, up, right=None, left=None, sunk=0.0):
    """Spade with its tip there, handle towards `up`; hands so far from the tip, or None for a hand that does something else."""
    u = Vector(up).normalized(); d = -u; s['drop'] = (tuple(Vector(tip) + u * TIP), math.atan2(d.y, d.x), math.asin(max(-1, min(1, d.z)))); s['sunk'] = sunk
    s['grasp'], s['both'] = right is not None, left is not None
    if right is not None: s['grip'] = TIP - right
    if left is not None: s['grip_left'] = TIP - left


def walk(f, who):
    s = base(); c = lambda late=0, n=1: math.cos(TAU * n * (f - late)); q = lambda late=0: math.sin(TAU * (f - late)); g = GAITS[who]
    for i in (-1, 1):
        x, up, pitch, heel = paces((f + (0 if i < 0 else .5)) % 1, g); s['feet'][i] = [x, .08 + g['lift'] * up + .085 * heel, pitch, g['wide']]
    s['hips'] = [0, -(.05, .065, .075)[who] * q(), g['low'] - g['drop'] * c(.07, 2)]
    s['hips_r'] = [-g['roll'] * q(.02), g['lean'] * .35 + .04 * c(.1, 2), g['turn'] * .75 * c()]
    s['chest_r'] = [1.8 * g['roll'] * q(.04), g['lean'] * .65 + .1 * c(.12, 2), -g['turn'] * .75 * c() - g['turn'] * c(.05)]
    s['head_r'] = [-.6 * g['roll'] * q(.1), -g['lean'] * .7 + .15 * c(.2, 2), g['turn'] * .9 * c(.03)]
    s['coat'] = [.08 + .09 * c(.22, 2), .11 * q(.2)]; s['twist'] = -.35 * c(.12); s['walk'] = 1; lag, bob = c(.13), c(.19, 2)
    if who < 2: s['gun'] = ((.2, -.2, .8 + .045 * bob), math.pi - (.12, .2)[who] - .26 * lag, (.82, .66)[who] - .24 * bob - .12 * q(.12)); s['grip'] = -.08
    else:  # blade down, planted with the left foot, she hauls herself past it
        t = (f + .5) % 1; x, up, _, _ = paces(t, g); T = Vector((x * .9 + .16, -.42, .02 + .2 * (0 if t < DUTY else math.sin(math.pi * (t - DUTY) / (1 - DUTY))))); shovel(s, T, (.1 - T.x * .55, .05, .85), .86)
    a = g['arm'] * c(.05)
    if who == 0: s['left'] = (.3 + .1 * c(.05), .3, .86 + .07 * c(.05) + .03 * bob); s['swing'] = (.55 * c(.22), .3 * q(.2))
    else: s['left'] = swing(1, a - .05); s['swing'] = (.5 * c(.25) * (1 if who == 2 else .7), .35 * q(.2))
    s['lamp'] = 'hand' if who != 1 else 'belt'; return s


def tir(k, who):
    """0 spade up, knee up, 1 boot drives it in, 2 levers it back, 3 heaves, 4 swings up, 5 throws the salt over her left shoulder, 6 carried round by it, 7 back to the front."""
    s = base(); R, L = -1, 1
    K = [  # right foot, left foot; hips x, y, z; hips roll, lean, yaw; chest; head; tip, handle, right, left, sunk; coat
        ([.3, .4, .15, -.02], [-.12, .08, 0, .05], (.0, .05, -.03), (-.12, -.08, .1), (.12, -.16, .1), (0, .45, 0), ((.46, -.08, .22), (-.18, 0, 1), 1.08, .74, 0), (.05, 0)),
        ([.36, .24, .05, -.03], [-.2, .1, .3, .05], (.12, -.02, -.1), (.1, .2, -.1), (-.1, .42, -.1), (0, .1, .0), ((.44, -.1, -.22), (-.14, .02, 1), 1.2, .86, .22), (-.14, .02)),
        ([-.3, .08, 0, .08], [.2, .08, 0, .05], (-.16, 0, -.2), (0, -.02, -.15), (-.1, .2, -.2), (0, .25, .2), ((.46, 0, -.17), (-.78, -.06, .66), 1.12, .76, .2), (.1, 0)),
        ([-.3, .08, 0, .08], [.24, .08, 0, .05], (-.03, 0, -.21), (0, .25, -.1), (-.15, .5, -.15), (0, -.35, .1), ((.92, .08, .34), (-.96, -.16, .12), 1.12, .66, 0), (.06, 0)),
        ([-.28, .1, .2, .06], [.22, .08, 0, .05], (.02, .03, -.07), (0, -.02, .15), (.0, -.04, .3), (0, -.15, .25), ((.66, .5, 1.12), (-.78, -.5, -.42), 1.08, .66, 0), (-.08, -.05)),
        ([-.22, .17, .8, .04], [.17, .08, 0, .05], (.02, .05, -.01), (-.1, -.12, .4), (-.15, -.3, .45), (0, -.2, .5), ((-.42, .66, 1.52), (.5, -.62, -.72), 1.12, .72, 0), (-.16, -.12)),
        ([-.1, .2, 1.0, .02], [.16, .08, 0, .05], (.0, .06, -.04), (-.12, -.05, .55), (-.2, -.1, .65), (0, .05, .5), ((-.72, .62, 1.12), (.72, -.6, -.3), 1.14, .76, 0), (-.05, .14)),
        ([-.2, .08, 0, .05], [.08, .08, 0, .05], (-.03, 0, -.05), (0, .04, .0), (.05, .1, -.05), (0, .15, 0), ((.62, .1, .4), (-.6, -.12, .75), 1.12, .72, 0), (.08, .05))][k]
    s['feet'] = {R: list(K[0]), L: list(K[1])}; s['hips'], s['hips_r'], s['chest_r'], s['head_r'] = list(K[2]), list(K[3]), list(K[4]), list(K[5]); tip, up, r, l, sunk = K[6]; shovel(s, tip, up, r, l, sunk); s['coat'] = list(K[7])
    if who == 2: s['chest_r'][1] += .08; s['feet'][-1][3] += .03; s['feet'][1][3] += .03
    s['lamp'] = ((.3, .62, .1), (0, 0, .4)) if who != 1 else 'belt'; s['swing'] = ((0, 0), (.3, 0), (-.3, 0), (-.1, 0), (.1, .2), (.3, .4), (.1, .6), (0, -.3))[k]
    P = Vector(tip); n = Vector(up).normalized()
    s['salt'] = {1: [((.46, -.1, .02), .13, .45)], 2: [((.5, 0, .05), .15, .5)], 3: [(tuple(P + n * .17 + Vector((0, 0, .05))), .12, .6), ((.5, 0, .02), .12, .3)], 4: [(tuple(P + n * .15 + Vector((0, 0, .05))), .12, .6)],
                 5: [((-.5 - .13 * a, .62 + .1 * b, 1.35 + .11 * ((a * 3 + b) % 5)), .035 + .02 * ((a + 2 * b) % 3), .9) for a in range(4) for b in range(4)],
                 6: [((-.8 - .13 * a, .6 + .12 * b, .1 + .22 * ((a * 3 + b) % 5)), .035 + .018 * ((a + 2 * b) % 3), .9) for a in range(4) for b in range(4)] + [((-1.0, .8, .0), .13, .25)]}.get(k, []); return s


def repos(k, who):
    """0 leans on the spade, 1 breath, 2 spits in her hands, 3 claps them, 4 looks round (the veiled one lifts her lantern), 5 wipes her brow, 6 a swig, 7 flask at the chest. The spade stands in the ground all along."""
    s = base(); s['feet'] = {-1: [.13, .08, 0, .05], 1: [-.06, .08, 0, .05]}; s['hips'] = [0, .1, -.06]; s['hips_r'] = [-.12, 0, -.12]; s['chest_r'] = [.42, .1, 0]; s['head_r'] = [-.2, .02, .15]; s['coat'] = [0, .05]; s['left'] = (.0, .27, .64)
    at = [((.34, -.62, -.2), (-.14, .14, 1)), ((.46, -.42, -.2), (-.2, .05, 1)), ((.6, -.2, -.2), (-.3, .04, 1))][who]; r = (1.12, 1.18, 1.08)[who]; sunk = .2
    if who == 1: s['feet'][-1] = [.4, .24, .0, .22]; s['hips_r'][2] = -.2  # boot on the blade
    if who == 2: s['chest_r'] = [.08, .5, -.05]; s['hips'] = [-.04, .03, -.06]; s['head_r'] = [0, -.2, .05]
    both = r - .16 if who == 2 and k in (0, 1) else None
    if k == 1: s['chest_r'][1] -= .2; s['hips'][2] += .04; s['head_r'][1] -= .14
    if k == 2: s['chest_r'] = [0, .6, .1]; s['head_r'] = [0, .4, 0]; s['hips'] = [-.08, 0, -.1]; s['right'], s['left'] = (.29, -.05, .97), (.29, .05, .97)
    if k == 3: s['chest_r'] = [0, -.25, 0]; s['head_r'] = [0, -.1, 0]; s['right'], s['left'] = (.24, -.42, .98), (.24, .42, .98); s['hips'][2] += .02
    if k == 4: s['hips_r'][2] += .3; s['chest_r'] = [.1, .1, .8]; s['head_r'] = [0, -.05, .8]; s['left'] = (.4, .24, 1.14) if who == 0 else (.02, .28, .62)
    if k == 5: s['chest_r'] = [-.15, -.45, .1]; s['head_r'] = [.15, -.3, -.1]; s['hips'][0] = .08; s['left'] = (.2, -.02, 1.2)
    if k == 6: s['chest_r'] = [-.1, -.55, .1]; s['head_r'] = [-.05, -.45, .05]; s['hips'][0] = .1; s['left'] = (.2, .1, 1.14); s['flask'] = 1.0
    if k == 7: s['chest_r'][1] = .12; s['head_r'] = [0, .2, .1]; s['left'] = (.24, .12, .84); s['flask'] = .1
    shovel(s, *at, None if k in (2, 3) else r, both, sunk); s['salt'] = [((at[0][0], at[0][1], -.01), .1, .3)]
    s['lamp'] = 'belt' if who == 1 else 'hand' if who == 0 and k == 4 else ((.12, .56, .1), (0, 0, .4)); return s


FALLEN = ((.55, .6, .08), (1.5, 0, .7))


def ventre(k, who):
    """Shot in the belly: folds over her own spade, which props her up far too long; it slips, springs upright, thinks about it, and comes down on her back."""
    H = {1: [-.1, .1, .75, .04], -1: [-.16, .11, .85, .06]}; hang_ = ((.38, -.22, .76), (.4, .2, .76)); strut = ((1.1, 0, -.16), (-1.36, 0, .7))
    X = [  # whole; feet; hips x, z; hips; chest; head; right, left hand; coat; spade tip, handle, hands, sunk
        (None, {1: [.14, .1, -.3, 0], -1: [-.14, .08, 0, .02]}, (-.14, -.07), (0, .2, .05), (.05, .5, .1), (0, -.2, 0), None, (.2, .1, .72), (-.14, 0), ((.62, -.2, .05), (-.35, 0, 1), 1.05, None, 0)),
        (((0, .1, 0), (-.2, 0, 0)), {1: [.18, .08, 0, .03], -1: [-.16, .1, .4, .04]}, (0, -.1), (0, .2, 0), (-.12, .3, 0), (0, -.45, 0), None, None, (.1, 0), ((.86, -.08, -.1), (-.7, .02, .85), 1.2, 1.0, .12)),
        (((0, .32, 0), (-.4, 0, 0)), H, (.0, -.06), (0, .25, 0), (.0, .62, 0), (0, .1, 0), (.36, -.24, .9), (.36, .24, .9), (-.12, 0), (*strut, None, None, .2)),
        (((0, .4, 0), (-.42, 0, 0)), H, (.0, -.05), (0, .3, 0), (.0, .95, 0), (0, .55, 0), *hang_, (.04, 0), (*strut, None, None, .2)),
        (((.1, .38, .05), (-.42, 0, 0)), H, (.0, -.05), (.05, .3, .1), (.12, .88, .1), (.15, .4, .15), (.42, -.12, .8), (.42, .3, .8), (.0, .05), (*strut, None, None, .2)),
        (((-.08, .4, -.05), (-.42, 0, 0)), {1: [-.12, .1, .75, .04], -1: [-.38, .3, 1.3, .08]}, (.0, -.05), (-.05, .3, -.1), (-.12, .8, -.1), (-.1, -.45, -.2), (.44, -.3, 1.0), (.4, .12, .76), (.02, -.05), (*strut, None, None, .2)),
        (((.08, .95, .06), (-.42, 0, .04)), {1: [-.22, .16, 1.2, .05], -1: [-.26, .2, 1.3, .08]}, (0, -.12), (0, .15, 0), (0, .3, 0), (0, -.4, 0), (.3, -.34, 1.05), (.28, .36, 1.1), (-.1, 0), ((.72, -.42, .02), (-.5, .1, .8), None, None, 0)),
        (((.1, 1.5, .1), (-.42, 0, .1)), {1: [-.4, .34, 1.4, .06], -1: [-.44, .4, 1.4, .1]}, (0, 0), (0, -.1, 0), (0, -.15, 0), (0, -.3, .2), (.1, -.42, 1.12), (.1, .42, 1.14), (-.08, 0), ((.55, -.55, .02), (.03, .03, 1), None, None, 0)),
        (((.1, 1.52, .12), (-.42, 0, 0)), {1: [-.1, .08, 1.0, .1], -1: [-.12, .14, 1.1, .16]}, (0, 0), (0, .02, 0), (0, .02, .0), (.1, .0, .5), (.06, -.44, 1.08), (.02, .44, 1.14), (.02, .02), ((.5, -.62, .02), (-.2, .62, .75), None, None, 0)),
        (((.1, 1.52, .14), (-.42, 0, 0)), {1: [-.05, .04, .9, .14], -1: [.06, .1, .8, .22]}, (0, 0), (0, .06, .06), (.05, .02, .06), (.25, .0, .85), (.04, -.46, 1.04), (.02, .43, 1.18), (.0, .05), ((.42, -.78, .06), (-.42, 1, .2), None, None, 0))][k]
    s = lay(X, 'ventre', k, 7); s['lamp'] = [((.42, .4, .5), (.4, .3, 0)), ((.5, .55, .22), (1.0, .4, .3)), *[FALLEN] * 8][k]; s['salt'] = [((.86, 0, -.01), .13, .3)] if k > 1 else []
    s['blood'] = {0: spray((-.3, 0, .75), (-.5, 0, .25)), 1: spray((-.5, .05, .4), (-.45, 0, -.1)), 3: [((.35, 0, .02), .07, .25)], 4: [((.37, 0, .02), .12, .2)], 5: [((.38, 0, .02), .17, .15)]}.get(k, [((.4, 0, .015), .2, .12)] if k > 5 else []); return s


def poitrine(k, who):
    """Shot in the chest: thrown on her backside, the spade goes up. She sits there, very straight; the spade comes down flat on her head and that settles it."""
    sit = {1: [.44, .11, -1.2, .06], -1: [.46, .11, -1.2, .1]}; W = ((.16, -.05, .82), (.16, .06, .84))
    X = [(None, {1: [.18, .1, -.4, 0], -1: [-.12, .08, 0, .02]}, (-.1, -.03), (0, -.2, 0), (.1, -.45, -.3), (0, .45, .1), (.3, -.24, 1.0), (.33, .2, 1.05), (-.18, .02), ((.62, -.2, 1.1), (-.75, -.1, -.35), None, None, 0)),
         (((0, -.25, 0), (-.3, 0, .16)), {1: [.4, .24, -.7, .06], -1: [.34, .16, -.5, .1]}, (-.05, -.16), (0, -.1, 0), (0, .3, 0), (0, .5, 0), (.36, -.3, 1.1), (.36, .3, 1.12), (.16, .05), ((.7, -.1, 1.5), (-.4, -.1, -1), None, None, 0)),
         (((0, 0, 0), (-.46, 0, 0)), {1: [.4, .3, -1.2, .1], -1: [.42, .26, -1.2, .14]}, (0, -.4), (0, -.2, 0), (0, .5, 0), (0, .5, 0), (.1, -.38, .72), (.1, .38, .72), (-.1, .0), ((.3, -.05, 1.95), (.6, -.1, -.6), None, None, 0)),
         (((0, 0, 0), (-.46, 0, 0)), sit, (0, -.43), (0, -.12, 0), (0, .02, 0), (0, .0, 0), (.02, -.3, .55), (.02, .3, .55), (.05, .0), ((-.3, .15, 2.1), (1, .1, .1), None, None, 0)),
         (((0, 0, 0), (-.46, 0, 0)), sit, (0, -.43), (0, -.12, 0), (0, .1, .0), (.25, .55, .0), *W, (.05, .0), ((-.75, 0, 1.75), (1, 0, .35), None, None, 0)),
         (((0, 0, 0), (-.46, 0, 0)), {1: [.4, .24, -1.2, .1], -1: [.42, .22, -1.2, .14]}, (0, -.44), (0, .0, 0), (0, .4, .0), (0, .65, .0), (.28, -.4, .9), (.28, .4, .9), (.0, .0), ((-.62, 0, .98), (1, 0, .12), None, None, 0)),
         (((0, -.7, .05), (-.36, 0, .1)), {1: [.42, .3, -.9, .08], -1: [.44, .24, -.9, .12]}, (0, -.25), (0, -.1, 0), (0, -.2, .0), (0, -.5, .0), (.2, -.44, 1.1), (.2, .44, 1.1), (.05, .0), ((.05, .5, 1.25), (.9, -.5, .3), None, None, 0)),
         (((.05, -1.5, .12), (-.1, 0, .1)), {1: [.4, .46, -.4, .08], -1: [.36, .34, -.4, .14]}, (0, 0), (0, .2, 0), (0, -.1, .0), (0, .4, .0), (.05, -.46, 1.15), (.05, .46, 1.15), (.1, .04), ((.35, .72, .5), (.8, -.4, .5), None, None, 0)),
         (((.05, -1.54, .14), (-.1, 0, .03)), {1: [.18, .2, .1, .14], -1: [.12, .12, .3, .16]}, (0, 0), (0, .05, 0), (.03, -.08, .0), (.1, -.1, .3), (-.04, -.45, 1.02), (.0, .46, 1.1), (.0, .06), ((-.2, .9, .1), (1, -.25, .12), None, None, 0)),
         (((.05, -1.55, .15), (-.1, 0, 0)), {1: [.06, .14, .3, .26], -1: [-.02, .03, .5, .16]}, (0, 0), (0, .0, .05), (.0, .0, .0), (.3, .0, .8), (-.02, -.46, .98), (-.07, .44, 1.08), (.0, .08), ((-.3, .85, .05), (1, -.25, .0), None, None, 0))][k]
    s = lay(X, 'poitrine', k, 7); s['lamp'] = [((.5, .35, .8), (.3, .5, 0)), ((.66, .5, .75), (1.4, .6, .3)), ((.7, .58, .3), (2.2, .4, .5)), *[((.72, .62, .08), (1.5, 0, .7))] * 7][k]
    s['blood'] = {0: spray((-.3, 0, .95), (-.5, .1, .3)), 1: spray((-.6, 0, .9), (-.5, .1, .0)), 5: spray((-.5, 0, 1.1), (.1, 0, .35), .5), 6: spray((-.6, .05, 1.0), (-.2, 0, .3), .5)}.get(k, []); return s


def spray(at, way, wide=.22):
    """A burst of blood: a dozen drops thrown from there that way."""
    P, d = Vector(at), Vector(way); return [(tuple(P + d * (.12 + .08 * j) + Vector((math.sin(j * 2.4), math.cos(j * 2.4), math.sin(j * 1.7))) * wide * (.25 + .06 * j)), .06 - .0032 * j, .9) for j in range(12)]


def lay(X, where, k, down):
    s = base(); s['whole'], s['feet'] = X[0], {i: list(v) for i, v in X[1].items()}; s['hips'] = [X[2][0], 0, X[2][1]]; s['hips_r'], s['chest_r'], s['head_r'] = list(X[3]), list(X[4]), list(X[5]); s['right'], s['left'], s['coat'] = X[6], X[7], list(X[8])
    shovel(s, *X[9]); s['wound'] = (WOUND[where], min(1, .35 + .13 * k)); s['down'] = k >= down; return s


def pose(who):
    P = kit.POSE; return walk(P['f'], who) if P['mode'] == 'walk' else {'tir': tir, 'repos': repos, 'ventre': ventre, 'poitrine': poitrine}[P['mode']](P['k'], who)


def meet(p):
    """Point of the ground's frame in the frame of the upright chest, where hands are given."""
    import bpy; bpy.context.view_layer.update(); return tuple(kit.POSE['chest'].matrix_world.inverted() @ kit.POSE['root'].matrix_world @ Vector(p))


def tools(who, sleeve, cuff, glove, w, wide):
    """Spade, arms, lantern and the salt she moves."""
    import bpy, models as A; s = kit.POSE['s']; up = kit._parent; root, chest = kit.POSE['root'], kit.POSE['chest']; sh = lambda i: (.03, i * .19 * wide, .925)
    kit._parent = root if s.get('drop') else chest; a, b = A.spade(*(s.get('drop') or s['gun']))
    if s.get('grasp'): s['right'] = meet(a)
    if s.get('both'): s['left'] = meet(b)
    kit._parent = up; A.hold(sh(-1), a, sleeve, cuff, glove, w); A.hold(sh(1), b, sleeve, cuff, glove, w); bpy.context.view_layer.update(); I = root.matrix_world.inverted(); lamp = s.get('lamp'); size = (1.05, .9, 1.1)[who]
    if isinstance(lamp, str):
        top = I @ chest.matrix_world @ arm(sh(1), s['left'])[1] if lamp == 'hand' else I @ kit.POSE['hips'].matrix_world @ Vector((-.03, .2, .6)); at, r = top, (s.get('swing', (0, 0))[1], -s.get('swing', (0, 0))[0], 0)
    else: at, r = Vector(lamp[0]), lamp[1]
    e = bpy.data.objects.new('lamp', None); bpy.context.scene.collection.objects.link(e); e.parent = root; e.location = at; e.rotation_euler = r; kit._parent = e; held = isinstance(lamp, str); z = -.3 if held else 0
    A.lantern((0, 0, z), size); kit.ring(.05, .011, (0, 0, z + .27), kit.M('iron'), (math.pi / 2, 0, 0))
    if held: kit.tube([(0, 0, 0), (0, 0, z + .3)], .011, kit.M('iron'))
    kit._parent = root
    if s.get('salt'):
        import gore; [gore.lump(r_, p, kit.MATS['chalk'], j + 3, (1, 1, flat), .5) for j, (p, r_, flat) in enumerate(s['salt'])]
    if s.get('blood'):
        import gore; gore.wet(); [gore.lump(r_, p, kit.MATS['gore'], j + 3, (1, 1, flat), .5) for j, (p, r_, flat) in enumerate(s['blood'])]
    kit._parent = up
