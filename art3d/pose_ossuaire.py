"""How the Ossuaire moves: a rig of matrices for the colossus built by models.ossuaire. One matrix per piece, all in the frame of the unit.
Angles in radians, (roll, pitch, yaw): roll = left side up, pitch = forward and down, yaw = to the left. s = 1: left leg and cannon, s = -1: right leg and anchor.
Pictures: walk 16, tir 8, repos 8, chute 10 (the last one lies as the wreck `epave-colosse` does)."""
import math
from mathutils import Vector, Matrix, Euler
import kit
from pose import bones, smooth, turn

TAU = 2 * math.pi
COUNT = {'tir': 8, 'repos': 8, 'chute': 10}
TIMES = {'tir': (.12, .1, .1, .16, .3, .2, .2, .3), 'repos': (.42,) * 8, 'chute': (.1, .14, .16, .28, .7, .16, .13, .08, .14)}  # seconds each picture is held; the last one of the fall stays
DUTY, REACH = .6, .85  # share of the cycle a foot stays down; ground covered in one cycle = 2 * REACH / DUTY = 2.83 units = 176 px
PIVOT = {'gun': (.62, 1.95, 2.45), 'anchor': (.85, -1.95, 2.45), 'head': (1.42, 0, 3.72), 'plateL': (-.05, 1.38, 4.0), 'plateR': (-.05, -1.38, 4.0), 'cloth': (-1.12, 0, 2.75)}
SHOULDER, GRIP = {1: (0, 1.4, 3.35), -1: (0, -1.4, 3.35)}, {1: (.62, 1.95, 2.45), -1: (.85, -1.95, 2.35)}
T = lambda v: Matrix.Translation(Vector(v))


def loop(p, *K):
    """Eased value between keys (moment, value) of a cycle of length 1."""
    p %= 1; K = [(K[-1][0] - 1, K[-1][1]), *K, (K[0][0] + 1, K[0][1])]
    return next(a[1] + (b[1] - a[1]) * smooth(a[0], b[0], p) for a, b in zip(K, K[1:]) if a[0] <= p <= b[0])


def base():
    """feet: forward, outward, up, pitch, yaw. swing: arm about the shoulder (back +), outward, stretch. gun and anchor: attitude in the world. free: pieces torn off, position and attitude (+ spin) in the world."""
    return dict(hips=[0, 0, 0], hips_r=[0, 0, 0], chest_r=[0, 0, 0], head_r=[0, 0, 0], feet={1: [-.12, 0, 0, 0, 0], -1: [.32, 0, 0, 0, 0]}, way={}, swing={1: [0, 0, 1], -1: [0, 0, 1]}, gun=[0, 0, 0], anchor=[0, 0, 0],
                recoil=[0, 0, 0], breath=0, fire=1, cloth=[0, 0], chain=[0, 0], skulls=[0, 0], free={}, crush=1)


def foot(t):
    """Forward (-1..1), lift, pitch. Even speed on the ground, heel peeled off first; torn out of the ground, a long passage, a fall straight down."""
    if t < DUTY: return 1 - 2 * t / DUTY, 0.0, .55 * smooth(.44, DUTY, t)
    u = (t - DUTY) / (1 - DUTY)
    return -1 + 2 * smooth(.05, .85, u), .95 * smooth(0, .32, u) * (1 - smooth(.72, 1.0, u) ** 1.3), .75 * (1 - smooth(.1, .5, u)) - .42 * smooth(.4, .7, u) * (1 - smooth(.85, 1, u))


def walk(f):
    """Right foot lands at f = 0, left at .5. The hull falls on the foot that lands, sinks, twists against the hips, then hauls itself up over it; arms, chains and banner come late."""
    s = base(); c = lambda late=0, n=1: math.cos(TAU * n * (f - late)); q = lambda late=0, n=1: math.sin(TAU * n * (f - late)); p = 2 * f
    for i in (-1, 1): x, up, pitch = foot((f + (0 if i < 0 else .5)) % 1); s['feet'][i] = [.1 + REACH * x, .1 * up, up, pitch, 0]
    fall = loop(p, (.0, .25), (.2, 1), (.62, 0), (.85, .02))  # 1 = the whole weight has arrived
    s['hips'] = [.12 * fall - .06, -.3 * q(.04), .12 - .42 * fall]; s['hips_r'] = [-.13 * q(.0), .05 + .1 * fall, .3 * c(.02)]
    s['chest_r'] = [.34 * q(.05), .02 + .24 * loop(p - .06, (.0, .2), (.2, 1), (.62, 0), (.85, .02)), -.3 * c(.02) - .36 * c(.07)]
    s['head_r'] = [-.2 * q(.12), -.12 + .34 * loop(p - .16, (.0, .2), (.2, 1), (.62, 0), (.85, .02)), .42 * c(.09)]
    s['swing'] = {-1: [.12 + .62 * c(.06), .12 + .1 * q(.1), .96], 1: [-.05 - .42 * c(.06), .06, .98]}
    s['anchor'] = [.22 * q(.17), .62 * c(.17), .25 * c(.2)]; s['gun'] = [.12 * q(.1), .06 + .24 * loop(p - .2, (.0, .2), (.2, 1), (.62, 0), (.85, .02)), -.16 * c(.1)]
    s['cloth'] = [.3 + .26 * c(.3, 2), .3 * q(.2)]; s['chain'] = [.3 * q(.2), .12 * c(.25, 2)]; s['skulls'] = [.5 * q(.2), .45 * c(.3, 2)]; s['fire'] = .8 + .5 * fall
    return s


def repos(k):
    """The boiler fills and empties once while the head looks over the plain, one side then the other; the weight goes with the look."""
    s = base(); b = -math.cos(TAU * k / 8); late = -math.cos(TAU * (k - 1) / 8); look = (.1, .5, .8, .74, .1, -.5, -.8, -.6)[k]
    s['feet'] = {1: [-.2, .08, 0, 0, .15], -1: [.4, .08, 0, 0, -.1]}; s['hips'] = [0, .14 * look, -.1 + .08 * b]; s['hips_r'] = [-.05 * look, .02, .06 * look]; s['chest_r'] = [-.06 * look, .09 - .13 * b, .16 * look]
    s['head_r'] = [.16 * look, .14 - .16 * late, look * .8]; s['breath'] = b; s['fire'] = 1.1 + .8 * b; s['swing'] = {i: [.05 - .07 * late, .07 + .08 * late, 1] for i in (1, -1)}; s['gun'] = [0, .16 - .12 * late, .1 * look]; s['anchor'] = [.07 * look, .1 * late, 0]
    s['cloth'] = [.08 * late, .08 * look]; s['chain'] = [.05 * look, .04 * late]; s['skulls'] = [.12 * look, .1 * late]; return s


def tir(k):
    """0 braced behind the cannon; 1, 2, 3 one barrel each time, each shot throws the hull further back; 4 thrown forward, spent; 5, 6 shakes the smoke off its skull; 7 lifts the cannon again."""
    s = base(); s['feet'] = {1: [-.48, .1, 0, 0, .2], -1: [.62, .06, 0, 0, 0]}
    K = [  # hips x, z; hips pitch, yaw; chest; head; cannon arm swing, stretch; cannon pitch, yaw; barrels; anchor arm swing, out; front claws; fire
        ((.12, -.32), (.08, -.12), (.0, .16, -.22), (.05, .1, .28), (-.1, 1), (-.02, .0), (0, 0, 0), (.35, .2), 0, 1.2),
        ((-.08, -.27), (-.02, -.02), (-.08, -.06, .0), (.0, .1, .1), (.18, .85), (-.16, .06), (.6, 0, 0), (-.1, .3), -.06, 2.4),
        ((-.26, -.2), (-.08, .08), (.05, -.2, .16), (-.05, .05, -.05), (.32, .8), (-.24, .1), (.3, .6, 0), (-.4, .45), -.2, 2.6),
        ((-.46, -.12), (-.16, .16), (-.12, -.36, .34), (.05, -.25, -.2), (.5, .74), (-.48, .16), (.1, .3, .6), (-.7, .6), -.42, 3.0),
        ((.1, -.44), (.14, .02), (.1, .4, .02), (.0, .5, .0), (-.02, 1), (.55, .0), (0, .1, .3), (.45, .15), 0, .6),
        ((.04, -.34), (.08, .0), (.16, .26, .16), (.38, .22, .62), (.0, 1), (.42, .08), (0, 0, .1), (.2, .15), 0, .7),
        ((.04, -.3), (.06, .0), (-.16, .2, -.16), (-.38, .12, -.62), (.0, 1), (.34, -.06), (0, 0, 0), (-.05, .15), 0, .8),
        ((.06, -.22), (.04, -.06), (.0, .05, -.1), (.05, -.12, .12), (-.06, 1), (.08, .0), (0, 0, 0), (.15, .15), 0, 1.1)][k]
    s['hips'] = [K[0][0], .06, K[0][1]]; s['hips_r'] = [0, *K[1]]; s['chest_r'], s['head_r'] = list(K[2]), list(K[3]); s['swing'] = {1: [K[4][0], .04, K[4][1]], -1: [K[7][0], K[7][1], .96]}; s['gun'] = [0, K[5][0], K[5][1] - .85 * (K[1][1] + K[2][2])]; s['recoil'] = K[6]; s['feet'][-1][3] = K[8]; s['fire'] = K[9]
    s['anchor'] = [0, (.1, .35, .1, -.35, -.5, .4, -.2, .1)[k], 0]; s['cloth'] = [(.0, -.25, -.35, -.3, .55, .2, .05, .05)[k], (0, 0, 0, 0, 0, .35, -.35, 0)[k]]; s['chain'] = [(0, 0, 0, 0, 0, .2, -.2, 0)[k], (0, .1, .15, .15, -.1, 0, 0, 0)[k]]; s['skulls'] = [(0, .1, .1, .2, 0, .5, -.5, .1)[k], (0, -.5, -.6, -.7, .7, .2, -.1, 0)[k]]
    return s


def chute(k):
    """0 hit, 1 the left knee breaks, 2 it goes down on that side, 3 catches itself on the cannon, 4 heaves itself up on it, 5 the cannon skids away, 6 falls, 7 the skull hits, 8 plates and skull come off, 9 still."""
    s = base()
    K = [  # hips; hips roll, pitch, yaw; chest; head; right foot; left foot; fire
        ((-.18, -.08, -.06), (.08, -.1, .1), (.14, -.34, -.3), (.1, -.45, .3), (.32, 0, 0, 0, 0), (-.12, 0, 0, 0, 0), 2.4),
        ((-.05, .3, -.5), (-.3, .05, .05), (-.12, .1, .1), (.3, .2, -.2), (.32, 0, 0, 0, 0), (-.3, .1, 0, .45, .1), 1.6),
        ((.0, .42, -.85), (-.28, .2, .0), (-.2, .3, -.15), (.2, .3, .1), (.32, 0, 0, 0, 0), (-1.5, .15, 0, 1.4, .1), 1.3),
        ((-.05, .36, -.92), (-.14, .22, .0), (-.12, .45, -.1), (.1, .0, .0), (.32, 0, 0, 0, 0), (-2.4, .15, 0, 2.2, .1), 1.0),
        ((-.12, .12, -.5), (-.04, .08, .05), (.16, .08, .2), (-.1, -.5, .15), (.36, 0, 0, 0, 0), (-2.4, .15, 0, 2.2, .1), 2.6),
        ((-.2, .32, -.9), (-.2, .4, .0), (-.25, .6, -.15), (.3, -.7, .2), (.3, 0, 0, .1, -.1), (-2.55, .15, 0, 2.2, .1), 1.2),
        ((-.6, .16, -.98), (-.06, .8, .0), (-.05, .42, .0), (.1, -1.1, .0), (-1.3, .1, 0, 1.4, -.1), (-3.1, .1, 0, 2.2, .15), .9),
        ((-1.0, .04, -1.0), (.04, 1.12, .0), (.04, .36, .0), (0, 0, 0), (-3.5, .1, .1, 2.1, -.15), (-3.8, .1, .1, 2.2, .2), .8),
        ((-1.05, .0, -.94), (.08, 1.16, .0), (.08, .28, .05), (0, 0, 0), (-3.9, .05, .05, 2.2, -.2), (-4.1, .0, .05, 2.25, .25), .6),
        ((-1.1, .0, -1.1), (.1, 1.2, .0), (.1, .3, .06), (0, 0, 0), (-4.0, .0, .0, 2.25, -.2), (-4.15, .0, .0, 2.25, .25), .35)][k]
    s['hips'], s['hips_r'], s['chest_r'], s['head_r'] = (list(v) for v in K[:4]); s['feet'] = {-1: list(K[4]), 1: list(K[5])}; s['fire'] = K[6]; s['crush'] = (1, 1, 1, 1, 1, 1, 1, .95, .9, .8)[k]
    if 0 < k < 6: s['way'] = {1: (1, .5, -.9)}
    if k > 5: s['way'] = {1: (.2, 1, -.1), -1: (.1, -1, -.1)}
    F = s['free']; s['swing'] = {1: [(-.3, -.7, -.9)[k], (.2, .3, .1)[k], 1] if k < 3 else [0, 0, 1], -1: [(.5, .1, -.4, .3, -.2, -.6, -.9, 0, 0, 0)[k], (.3, .7, .9, .5, .95, .8, .5, 0, 0, 0)[k], 1.02]}
    s['gun'] = [0, (-.35, .2, .35, 0, 0, 0, 0, 0, 0, 0)[k], (.3, .1, 0, 0, 0, 0, 0, 0, 0, 0)[k]]; s['anchor'] = [(.0, .5, .3, -.2, .35, .3, .2, 0, 0, 0)[k], (.5, .1, -.4, .3, -.1, -.5, -.9, 0, 0, 0)[k], 0]
    if k > 2: F['gun'] = [((.93, 1.95, 1.52), (0, 1.02, 0)), ((1.0, 1.95, 1.72), (.0, 1.22, -.1)), ((1.4, 2.15, .98), (.25, .52, .15)), ((1.42, 2.1, .62), (.2, .12, .15)), ((1.3, 2.0, .7), (-.2, -.12, .1)), ((1.25, 1.98, .55), (0, .06, .1)), ((1.25, 1.98, .5), (0, .04, .1))][k - 3]
    if k > 6: F['anchor'] = [((.8, -1.7, .75), (0, -1.1, -.1, .8)), ((.9, -1.65, .32), (0, -1.45, 0, 1.4)), ((.9, -1.65, .24), (0, -1.5, 0, 1.5))][k - 7]; F['head'] = [((1.75, -.1, .85), (.1, .25, -.1)), ((1.95, -.25, .8), (.35, -.1, -.3)), ((2.0, -.35, .62), (.2, .06, -.45))][k - 7]
    if k > 6: F['plateL'] = [((-.1, 1.65, 1.5), (-.5, .7, .1)), ((-.35, 1.85, .7), (-.75, .3, .2)), ((-.4, 1.8, .45), (-.6, .1, .3))][k - 7]; F['plateR'] = [((-.3, -1.5, 1.6), (.3, .8, 0)), ((-.95, -1.75, 1.1), (.9, .4, -.2)), ((-1.35, -1.85, .45), (.7, .1, -.3))][k - 7]
    s['recoil'] = (0, 0, 0, .15, .35, .1, 0, 0, 0, 0)[k:k + 1] * 3; s['cloth'] = [(-.4, .3, .5, .3, -.2, -.5, -.3, .0, .0, .0)[k], (.1, -.4, -.4, 0, .2, 0, 0, 0, 0, 0)[k]]; s['skulls'] = [(.2, -.6, -.3, .2, .4, -.3, 0, 0, 0, 0)[k], (-.5, .2, .4, .3, -.3, .6, .6, .2, .1, 0)[k]]
    return s


class Rig:
    def __init__(self, g):
        P = kit.POSE; mode = P['mode']; self.g = g; self.s = s = walk(P['f']) if mode == 'walk' else {'tir': tir, 'repos': repos, 'chute': chute}[mode](P['k']) if mode in COUNT else base()
        m = self.m = {}; m['pelvis'] = T(s['hips']) @ turn((-.15, 0, 1.9), s['hips_r']); b = 1 + .045 * s['breath']; C = T((0, 0, 2.95)); C2 = m['pelvis'] @ turn((-.1, 0, 2.05), s['chest_r'])
        m['chest'] = C2 @ C @ Matrix.Diagonal((b * s['crush'], b, b, 1)) @ C.inverted(); m['head'] = C2 @ turn((.55, 0, 3.5), s['head_r']); m['plateL'] = m['chest']; m['plateR'] = m['chest']
        whole = [a + b for a, b in zip(s['hips_r'], s['chest_r'])]; down = min(1, max(0, 1.4 - whole[1]))  # what hangs stays upright until the hull lies down
        m['cloth'] = C2 @ turn(PIVOT['cloth'], (s['cloth'][1] - whole[0] * down, s['cloth'][0] - max(-.3, whole[1]) * down, 0)); self.hand = {}; self.sh = {i: C2 @ Vector(SHOULDER[i]) for i in (1, -1)}
        for i, n in ((1, 'gun'), (-1, 'anchor')):
            a, out, long = s['swing'][i]; sh = Vector(SHOULDER[i]); at = C2 @ (sh + Euler((i * out, a, 0)).to_matrix() @ ((Vector(GRIP[i]) - sh) * long)); r = list(s[n]); r[2] += whole[2] if n == 'gun' else whole[2] * .7
            m[n] = self.put(n, at, r)
            if i < 0: low = min((m[n] @ Vector(p)).z for p in ((.25, -1.95, 1.0), (1.5, -1.95, 1.0), (.85, -1.95, .3))); at = at + Vector((0, 0, max(0, .04 - low))); m[n] = self.put(n, at, r)  # the anchor scrapes the ground, never sinks
            self.hand[i] = at
        for n, (at, r) in s['free'].items(): m[n] = self.put(n, at, r)
        for i, n in ((1, 'gun'), (-1, 'anchor')):
            if n in s['free']: self.hand[i] = m[n] @ Vector(GRIP[i])
        for i in (1, -1): x, out, up, pitch, yaw = s['feet'][i]; m['foot', i] = T((x, i * out, up)) @ turn((.6 if pitch > 0 else -.35, i * 1.12, -.05), (0, pitch, yaw))

    def put(self, name, at, r): return T(at) @ Euler(r[:3]).to_matrix().to_4x4() @ Matrix.Rotation(r[3] if len(r) > 3 else 0, 4, 'Z') @ T(-Vector(PIVOT[name]))

    def at(self, name=None):
        """Parts made after this belong to that piece; they keep the places they have on the upright model."""
        kit._parent = self.g
        if name: e = kit.group('in'); e.parent = self.g; e.matrix_basis = self.m[name]

    def leg(self, i):
        """Hip, knee, ankle."""
        hip, ank = self.m['pelvis'] @ Vector((-.15, i * .75, 2.0)), self.m['foot', i] @ Vector((-.15, i * 1.12, .42)); knee, _ = bones(hip, ank, 1.0, 1.12, Vector(self.s['way'].get(i, (1, i * .35, .15)))); return hip, knee, ank

    def arm(self, i):
        """Shoulder, elbow, hand."""
        a, h = self.sh[i], self.hand[i]; el, _ = bones(a, h, .9, .85, Vector((-.7, i * .8, -.15))); return a, el, h

    def dangle(self, piece, at, long):
        """End of a chain that hangs from a point of a piece, swung late."""
        a = self.m[piece] @ Vector(at); r, p = self.s['skulls']; b = a + Euler((r, p, 0)).to_matrix() @ Vector((0, 0, -long)); b.z = max(b.z, .12); return a, b
