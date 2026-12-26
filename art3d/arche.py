"""The base that travels: `arche`, a land-ship on tracks with its chapel folded in the hull, and `comptoir`, the same ship once it has settled.

ark(army, st) builds both, so that the last picture of the unfolding is the building without its quay.
st: up, roll, pitch, yaw of the hull; jack, rise (chapel), spire, mast, awn: 0 folded .. 1 out; wall: degrees the side panels have fallen; boom: (turn, elevation, rope); swing: what hangs."""
import math, random
import bpy
from mathutils import Vector, Matrix
import kit, pose as J, pose_legers as L
from kit import M, MATS, tube, ball, ring, cyl, box, plate

D = math.pi / 180; TAU = 2 * math.pi
Z = 1.3  # main deck
SPAN, BODY, BODY_TIR = 14.0, 7.8, 9.6


def state():
    """One entry per picture. Heavy: it leans long before it falls, and everything that hangs comes after."""
    P = kit.POSE; m, k = P.get('mode'), P.get('k', 0)
    st = dict(up=0, roll=0, pitch=0, yaw=0, jack=0, rise=0, spire=0, mast=0, wall=0, awn=0, boom=(4, 8, .35), swing=0, bell=0, puff=0)
    if m == 'walk':  # pitch > 0: nose down
        s, c = L.s_, L.c_; st.update(up=.04 + .075 * c(.08), roll=5.0 * s(.12), pitch=5.2 * s(.0) + 1.4 * s(.1, 2), yaw=1.2 * s(.3), boom=(4 + 9 * s(.25), 8 + 7 * c(.2), .35), swing=26 * s(.3), bell=34 * s(.35))
    elif m == 'repos':
        s, c = L.s_, L.c_; st.update(roll=1.0 * s(), pitch=.7 * c(.1), boom=(-20 + 8 * s(.1), 16, .5), swing=9 * s(.2), bell=0)
    elif m == 'tir':
        t = lambda *v: v[k]
        st.update(up=t(-.05, .12, .16, .13, .12, .08, .03, 0), roll=t(2.5, -2, 0, 3, -1.5, 1.5, 0, 0), pitch=t(5, -4, 1, 0, 1.5, -1.5, .5, 0), jack=t(.45, 1, 1, 1, 1, 1, 1, 1), wall=t(0, -4, 38, 98, 86, 118, 126, 126), rise=t(0, 0, .12, .34, .68, 1.04, 1, 1), spire=t(0, 0, 0, 0, .15, .5, 1.06, 1), mast=t(0, 0, .12, .4, .72, 1, 1, 1), awn=t(0, 0, 0, 0, 0, .3, .8, 1),
                  boom=t((4, 8, .35), (10, 30, .3), (-10, 52, .3), (-38, 58, .4), (-62, 50, .6), (-80, 40, .8), (-74, 34, 1.05), (-72, 34, 1.0)), swing=t(20, -26, 18, -20, 16, -12, 8, 0), bell=t(-20, 25, 0, 0, 20, -45, 48, -30))
    elif m == 'comptoir': st.update(jack=1, rise=1, spire=1, mast=1, wall=126, awn=1, boom=(-72, 34, 1.0))
    return st


def joint(at, r, parent, off=(0, 0, 0)):
    e = J.frame(at, r, parent); e.location += Vector(off); return e


def ark(army, st, building=False):
    import models as A
    g = kit._parent; rich = army == 'teal'; m = kit.POSE.get('mode'); iron, dark, bone, brass, wood, paint, cloth = (M(k, army) for k in ('iron', 'dark', 'bone', 'brass', 'timber', 'paint', 'cloth')); plank, st_, mo, sl, rope = (MATS[k] for k in ('plank', 'masonry', 'mortar', 'slates', 'rope'))
    pale = MATS.get('emblem') or A.surf('emblem', ['#b5a486', '#9c8b6c'], 0, .95, .2, dust=0, grime=.4, bump=.3); sw = st['swing'] * D; r = random.Random(11)
    L.rolling(lambda: [A.crawler(3.8, s * .95, .54, .43, (dark, iron, brass), wheels=5, front=1.12) for s in (-1, 1)])
    H = joint((0, 0, .7), (st['roll'] * D, st['pitch'] * D, st['yaw'] * D), g, (0, 0, st['up'])); kit._parent = H
    # Hull: planks over a dark shell, a painted wale, an iron belt with bolts, mudguards.
    S = A.ship(-2.05, 3.95, 2.0, .98, .5, 0, .62, .84); wale = lambda b: .035 < b < .15 or .85 < b < .965
    A.shell(S, dark, 30, 14); A.strakes(S, 0, 0, plank, 4, gone=lambda a, b: wale(b), girth=3.3, length=3.95); A.strakes(S, 0, 0, paint, 8, gone=lambda a, b: not wale(b), girth=3.3, length=3.95, thick=.085)
    for b in (0.0, 1.0): tube([tuple(Vector(S(a / 12, b)) + Vector((0, 0, .04))) for a in range(13)], .055, wood); [ball(.035, tuple(Vector(S(a, abs(b - .175))) + Vector((0, (-.05 if S(a, b)[1] < 0 else .05), 0))), brass, sub=1) for a in [.05 + q * .075 for q in range(12)]]
    back = [S(0, k / 14) for k in range(15)]; A.loft([[(x - .02, y, z) for x, y, z in back], [(x - .1, y * .97, z + .02) for x, y, z in back]], paint); [A.lit(.24, .42, (-2.16, y, .93), -math.pi / 2, None, brass if rich else dark, deep=.06) for y in (-.42, 0, .42)]; tube([(-2.18, -.8, 1.56), (-2.24, 0, 1.62), (-2.18, .8, 1.56)], .05, brass)
    for s in (-1, 1): kit.lantern((-2.14, s * .74, 1.6), 1.0)
    for s in (-1, 1):
        box((3.72, .56, .06), (.06, s * .98, .97), paint, bevel=.02); A.bolts((-1.68, s * 1.2, 1.035), (1.64, s * 1.2, 1.035), 13, brass, .03); tube([(1.86, s * .72, .98), (2.1, s * .98, .9), (1.86, s * 1.24, .98)], .045, iron); [box((.3, .5, .035), (q, s * .98, 1.025), iron, (0, 0, r.uniform(-.06, .06)), .01) for q in (-.9, .75)]
        for x in (-1.0, .1, 1.05):  # fenders of old rope against the hull, one side late on the other
            kit._parent = joint((x, s * 1.02, 1.5), (s * .1 + sw * .35 * s, sw * .5, 0), H); tube([(x, s * .98, 1.52), (x, s * 1.1, 1.36)], .016, rope); ball(.12, (x, s * 1.13, 1.24), rope, (.85, .8, 1.25), 2); kit._parent = H
    A.deck(-2.0, 1.5, -.84, .84, Z - .05, plank, 3); A.deck(1.3, 1.92, -.42, .42, Z + .2, plank, 5)
    # Ram between the tracks: a riveted plough with the teeth of something that was in the way.
    A.loft([[(x, y, z) for y, z in ((-.7, .3), (.7, .3), (.66, .98), (-.66, .98))] for x in (1.2, 1.5)], dark); A.loft([[(1.5 + .34 * (1 - (abs(y) / .7) ** 1.6), y, .26), (1.5 + .2 * (1 - (abs(y) / .7) ** 1.6), y, 1.0), (1.42, y, 1.0), (1.42, y, .26)] for y in [-.7 + q * .175 for q in range(9)]], paint, bevel=.015)
    for y in (-.56, -.28, 0, .28, .56): f = 1 - (abs(y) / .7) ** 1.6; tube([(1.5 + .3 * f, y, .4), (1.72 + .32 * f, y, .3), (1.84 + .32 * f, y, .46)], .06, bone, .012); ball(.03, (1.56 + .24 * f, y, .84), brass, sub=1)
    # Jacks: a beam slides out of the hull, a foot goes down.
    j = st['jack']
    for x in (-1.45, 1.2):
        for s in (-1, 1):
            y = s * (1.3 + .42 * min(1, j * 1.6)); z = .62 * (1 - max(0, (j - .4) / .6)) - st['up'] * (j > .9); box((.17, .62, .15), (x, y - s * .34, 1.06), iron, bevel=.02); cyl(.1, .1, .42, (x, y, .86), paint, seg=12); ring(.1, .025, (x, y, 1.2), brass); cyl(.055, .055, max(.05, .9 - z), (x, y, z), MATS['steel'] if 'steel' in MATS else iron, seg=10, bevel=0); cyl(.2, .13, .09, (x, y, z), dark, seg=10)
    chapel(A, army, st, H, (iron, dark, bone, brass, wood, paint, cloth, plank, st_, mo, sl, rope, pale), building)
    # Funnel, capstan, cargo under a net, the things a parish cannot leave behind.
    A.chimney(.16, .15, 1.45, (-.22, .56, Z), iron, dark, 3, False, True, 2, brass); box((.5, .42, .3), (-.2, .52, Z), dark, bevel=.03); box((.3, .02, .16), (-.2, .3, Z + .07), M('lamp'), bevel=0)
    turn = kit.POSE.get('k', 0) * .7 if m == 'tir' else .3; cx, cy = .92, -.38
    A.lathe_(((.2, 0), (.14, .1), (.12, .26), (.17, .36), (.17, .44), (0, .46)), (cx, cy, Z), wood, seg=12); [tube([(cx, cy, Z + .38), (cx + .38 * math.cos(turn + a), cy + .38 * math.sin(turn + a), Z + .41)], .024, wood) for a in [q * TAU / 5 for q in range(5)]]
    jump = max(0, .07 * L.s_(.25)) if m == 'walk' else 0
    for x, y, z, q, w in ((.62, .5, 0, .42, .1), (1.03, .52, 0, .34, .5), (.66, .48, .3, .3, .7)): A.crate((x, y, Z + z + jump * (z > 0)), q, w)
    A.barrel((1.3, .3, Z + jump * .5), .13, .32); [tube([(.4 + q * .16, .24, Z + .03), (.42 + q * .16, .36, Z + .46), (.44 + q * .14, .52, Z + .56 + jump), (.44 + q * .16, .78, Z + .22)], .014, rope) for q in range(5)]; A.coil((.45, -.72, Z + .02), .14, .03, rope, 3)
    for v in (.32, .5, .68): tube([(.36, v, Z + .32), (.75, v, Z + .58 + jump), (1.2, v, Z + .36)], .014, rope)
    mast(A, army, st, H, wood, brass, cloth, rope, pale, rich, building)
    crane(A, st, H, iron, wood, brass, rope, paint, dark, building)
    figurehead(A, army, H, bone, brass, iron, wood, rich)
    kit._parent = H; A.links([(1.72, .72, 1.55), (1.78, .92, 1.2), (1.74, 1.0, .9)], iron, .06, .02); a = joint((1.74, 1.02, .95), (sw * .4, sw * .5, 0), H); kit._parent = a; cyl(.035, .035, .62, (1.74, 1.06, .3), iron, seg=8, bevel=0); tube([(1.44, 1.06, .52), (1.52, 1.06, .32), (1.74, 1.06, .24), (1.96, 1.06, .32), (2.04, 1.06, .52)], .05, iron, .035); kit._parent = H
    return H


def chapel(A, army, st, H, mats, building):
    """Slate roof and belfry; its walls come up out of the hold, two painted panels guard it on the road."""
    iron, dark, bone, brass, wood, paint, cloth, plank, st_, mo, sl, rope, pale = mats; rich = army == 'teal'; q, x0, x1, w = st['rise'], -1.92, -.5, .74; h = .36 + 1.06 * q; cx = (x0 + x1) / 2; top = Z + h
    A.house(cx, 0, x1 - x0, 2 * w, h, st_, mo, 5, z=Z - .02)
    if q > .3: A.coping([(x0 - .04, w + .02, top), (x0 - .04, -w - .04, top), (x1 + .04, -w - .04, top), (x1 + .04, w + .02, top)], st_, 4, .2, .1)
    kit._parent = K = joint((0, 0, 0), (0, 0, 0), H, (0, 0, h))
    A.gable(x1 - x0 + .22, w + .16, .82, (cx, 0, Z + .06), sl, dark, 9, 0, .04 if rich else .06, .06, st_)
    dx = cx + .28  # dormers: someone always sits up late
    for s in (-1, 1):
        yf = s * .74; box((.42, .5, .44), (dx, s * .5, Z + .16), st_, bevel=.02); A.lit(.25, .4, (dx, yf + s * .02, Z + .2), 0 if s < 0 else math.pi, None, st_, deep=.07); A.gable(.62, .32, .3, (dx, s * .46, Z + .58), sl, dark, 13 + s, math.pi / 2, .03, .01, st_)
    if h > .8:
        for x in (-1.6, -.86): A.lit(.27, .56, (x, -w - .09, Z - .66), 0, None, st_, deep=.12)
        A.lit(.27, .74, (x0 - .09, 0, Z - .98), -math.pi / 2, None, st_, deep=.12)
        for x in (x0 + .02, cx + .02, x1 - .02): box((.15, .22, min(1.1, h - .1)), (x, -w - .12, Z - min(1.1, h - .1)), st_, taper=.8, taper_y=.4)
    ring(.2, .045, (x1 + .1, 0, Z + .36), st_, (0, math.pi / 2, 0)); cyl(.19, .19, .03, (x1 + .06, 0, Z + .36), M('window'), (0, math.pi / 2, 0), 16)
    kit._parent = H; A.lit(.42, min(.8, h * .85), (x1 + .08, 0, Z), math.pi / 2, M('lamp'), st_, deep=.12, door=True)
    # Belfry: four posts and a bell under a slated spire that sits on the ridge while travelling.
    e = st['spire']; b = Z + h + .62; lift = .74 * e; bx = cx - .12; kit._parent = joint((0, 0, 0), (0, 0, 0), H, (0, 0, lift))
    for sx in (-1, 1):
        for sy in (-1, 1): tube([(bx + sx * .26, sy * .26, b - .55), (bx + sx * .26, sy * .26, b + .06)], .05, bone if not rich else brass); cyl(.06, 0, .36, (bx + sx * .4, sy * .4, b + .1), dark, seg=6, bevel=0)
    box((.86, .86, .12), (bx, 0, b), st_, bevel=.025); A.spire2(.82, 1.12, (bx, 0, b + .12), sl, mo, brass if rich else dark, 21, crockets=None if rich else bone); kit.finial((bx, 0, b + 1.2), .72)
    ball(.05, (bx, 0, b - .04), iron, sub=1); kit._parent = joint((bx, 0, b - .02), (st['bell'] * D, 0, 0), kit._parent); A.lathe_(((.03, 0), (.09, -.03), (.11, -.16), (.16, -.28), (.18, -.3), (.14, -.3), (0, -.1)), (bx, 0, b - .06), brass, seg=16, smooth=True); ball(.045, (bx, 0, b - .4), dark, sub=1)
    kit._parent = H; box((.7, .7, .3), (bx, 0, Z + h + .5 - .25), st_, bevel=.03)
    # Side panels: strongbox on the road, then counter and ramp.
    for s in (-1, 1):
        y, z = s * .9, Z + .1; kit._parent = joint((cx, y, z), (-s * (st['wall'] - 3) * D, 0, 0), H); wd = 1.5
        for i in range(6): box((wd / 6 * .95, .05, .74 + .1 * math.sin(math.pi * (i + .5) / 6)), (cx - wd / 2 + (i + .5) * wd / 6, y, z), paint, bevel=.012)
        for v in (.14, .56): box((wd * 1.02, .03, .07), (cx, y + s * .035, z + v), iron, bevel=.008); A.bolts((cx - wd * .45, y + s * .06, z + v + .035), (cx + wd * .45, y + s * .06, z + v + .035), 7, brass, .024)
        ring(.17, .032, (cx, y + s * .06, z + .39), pale, (math.pi / 2, 0, 0)); tube([(cx, y + s * .07, z + .1), (cx, y + s * .07, z + .7)], .024, pale); kit._parent = H
    # Awning in stripes, over the counter.
    a = st['awn']
    if a:
        n = 7; y0, z0, y1, z1 = -w - .14, Z + .66, -w - .14 - .9 * a, Z + .66 - .4 * a - .4 * (1 - a)
        for i in range(n):
            u0, u1 = x0 + .02 + (x1 - x0) * i / n, x0 + .02 + (x1 - x0) * (i + 1) / n; f = lambda t: (y0 + (y1 - y0) * t, z0 + (z1 - z0) * t - .1 * math.sin(math.pi * t)); rows = [[(u0, *f(t)), (u1, *f(t)), (u1, f(t)[0], f(t)[1] - .02), (u0, f(t)[0], f(t)[1] - .02)] for t in [q / 5 for q in range(6)]]; A.loft(rows, cloth if i % 2 == 0 else MATS['linen'])
            A.loft([[(u0, y1, z1), (u1, y1, z1), (u1, y1 - .015, z1), (u0, y1 - .015, z1)], [((u0 * .7 + u1 * .3), y1 - .02, z1 - .16), ((u0 * .3 + u1 * .7), y1 - .02, z1 - .16), ((u0 * .3 + u1 * .7), y1 - .035, z1 - .16), ((u0 * .7 + u1 * .3), y1 - .035, z1 - .16)]], cloth if i % 2 == 0 else MATS['linen'])
        for x in (x0 + .04, x1): tube([(x, y1 + .03, z1), (x, y1 + .02, .4 - st['up'])], .032, wood)


def mast(A, army, st, H, wood, brass, cloth, rope, pale, rich, building):
    q = st['mast']; x, zt = .38, 3.12 + 1.35 * q; m = kit.POSE.get('mode'); kit._parent = joint((x, 0, Z), (-st['roll'] * .5 * D, -st['pitch'] * .7 * D, 0), H); MJ = kit._parent
    cyl(.1, .075, 2.0, (x, 0, Z), wood, seg=10); [ring(.1, .022, (x, 0, z), brass) for z in (Z + .3, Z + 1.1, Z + 1.92)]; cyl(.065, .045, 1.75, (x, 0, zt + .3 - 1.75), wood, seg=8); kit.finial((x, 0, zt + .3), .55)
    yaw = math.pi / 2 - .95 + (st['swing'] * .006); w, hs = 1.62 + .4 * q, 1.12 + .3 * q; dx, dy = math.cos(yaw), math.sin(yaw); tube([(x - dx * w * .56, -dy * w * .56, zt + .05), (x, 0, zt), (x + dx * w * .56, dy * w * .56, zt - .06)], .05, wood)
    belly = .34 + (.2 * L.s_(.2) if m == 'walk' else .05 * L.s_(.1) if m == 'repos' else 0); A.cloth(w, hs, (x + .06, -.05, zt - .02), cloth, yaw, belly, .06 if rich else .4, 1, 4, holes=.0 if rich else .02)
    em = A.inner(1, (x + .06, -.05, zt + .08 - hs * .3)); em.rotation_euler.z = yaw; d = -belly * .98 - .05; ring(hs * .2, .034, (0, d, 0), pale, (math.pi / 2, 0, 0)); tube([(0, d - .01, hs * .33), (0, d - .01, -hs * .31)], .028, pale); kit._parent = MJ
    A.flag(.7, .26, (x, 0, zt + .55), cloth, 3, .7, ang=math.pi + (.25 * L.s_(.4) if m == 'walk' else 0)); kit._parent = H
    for y in (-.86, .86): [tube([(x, 0, zt - .15), (x + d, y, Z + .3)], .013, rope) for d in (-.22, .12)]
    if q > .6: tube([(x, 0, zt - .1), (2.3, 0, 2.5)], .013, rope)
    laundry(A, st, H, rope, cloth, wood)


def laundry(A, st, H, rope, cloth, wood):
    """Washing day never stops: a line from the mast to a pole at the bow, port side."""
    kit._parent = H; a, b = Vector((.42, .12, 2.72)), Vector((1.72, .55, 2.45)); tube([(1.72, .55, Z + .2), tuple(b + Vector((0, 0, .08)))], .03, wood); P = lambda u: a.lerp(b, u) - Vector((0, 0, .2 * math.sin(math.pi * u))); tube([tuple(P(q / 8)) for q in range(9)], .013, rope); yaw = math.atan2(b.y - a.y, b.x - a.x); li, sh = MATS['linen'], MATS.get('chalk') or MATS['linen']
    for i, (u, kind, mat) in enumerate(((.16, 'shirt', sh), (.4, 'johns', cloth), (.63, 'shirt', li), (.85, 'sock', sh))):
        p = P(u); late = .28 + .07 * i; s = (st['swing'] if kit.POSE.get('mode') != 'walk' else 38 * L.s_(late)) * D; kit._parent = joint(tuple(p), (s, .3 * s, yaw), H); x, y, z = p
        if kind == 'shirt': A.loft([[(x + sx * wd, y + dy, z - v) for sx, dy in ((-1, 0), (-.4, .03), (.4, -.03), (1, 0), (.4, .0), (-.4, .06))] for v, wd in ((0, .13), (.12, .14), (.3, .15), (.4, .17))], mat, smooth=True); [tube([(x + sx * .12, y, z - .03), (x + sx * .2, y, z - .16), (x + sx * .19, y + .02, z - .3)], .04, mat) for sx in (-1, 1)]
        elif kind == 'johns': tube([(x - .1, y, z - .04), (x + .1, y, z - .04)], .055, mat); [tube([(x + sx * .06, y, z - .05), (x + sx * .08, y, z - .28), (x + sx * .1, y + .03, z - .5)], .062, mat, .04) for sx in (-1, 1)]
        else: tube([(x, y, z), (x, y, z - .2), (x + .1, y, z - .25)], .04, mat)
    kit._parent = H


def crane(A, st, H, iron, wood, brass, rope, paint, dark, building):
    """Derrick on the south rail: swings the salt aboard."""
    tn, el, ln = st['boom']; x, y, z = .02, -.7, Z; kit._parent = H; [tube([(x + d, y + e, z), (x, y, z + .95)], .04, iron) for d, e in ((-.2, .12), (.2, .12), (0, -.12))]; cyl(.07, .06, 1.1, (x, y, z), iron, seg=10); B = joint((x, y, z + 1.0), (0, 0, tn * D), H); kit._parent = B; cyl(.15, .15, .1, (x, y, z + .98), dark, seg=14); box((.34, .26, .2), (x - .28, y, z + 1.0), dark, bevel=.03)
    kit._parent = joint((x, y, z + 1.08), (0, -el * D, 0), B); n = 6; Lb = 1.45; e = lambda f, s: (x + Lb * f, y + s * .1 * (1 - f), z + 1.08 + .05 * math.sin(math.pi * f))
    for s in (-1, 1): tube([e(q / n, s) for q in range(n + 1)], .032, paint)
    tube([(x, y, z + 1.24), (x + Lb * .5, y, z + 1.27), (x + Lb, y, z + 1.08)], .022, iron)
    for q in range(n): tube([e(q / n, 1), e((q + 1) / n, -1)], .018, iron); tube([e(q / n, -1), (x + Lb * (q + .5) / n, y, z + 1.25 - .15 * q / n)], .014, iron)
    kit._parent = B; c, s = math.cos(el * D), math.sin(el * D); tip = Vector((x + Lb * c, y, z + 1.08 + Lb * s)); A.lathe_(((.09, 0), (.09, .02), (.06, .03), (.06, .05), (.09, .06), (.09, .08)), (tip.x, tip.y + .04, tip.z), brass, (math.pi / 2, 0, 0), 12); kit._parent = joint(tuple(tip), (st['swing'] * D, st['swing'] * .6 * D, 0), B); tube([tuple(tip), tuple(tip - Vector((0, 0, ln)))], .016, rope); h = tip - Vector((0, 0, ln))
    ball(.055, tuple(h), iron, sub=2); tube([tuple(h), tuple(h + Vector((.05, 0, -.1))), tuple(h + Vector((0, 0, -.16))), tuple(h + Vector((-.06, 0, -.1)))], .022, iron, .012)
    ball(.17, tuple(h - Vector((0, 0, .34))), MATS['robe'], (.95, .85, 1.15), 2); tube([tuple(h - Vector((0, 0, .18))), tuple(h - Vector((0, 0, .1)))], .06, MATS['robe'], .09); kit._parent = H


def figurehead(A, army, H, bone, brass, iron, wood, rich):
    """Our Lady of the Tracks: a crowned saint in bone, leaning into the wind with a lamp, her wings laid along the bows."""
    kit._parent = H; tube([(1.75, 0, 1.1), (1.98, 0, 1.45), (2.16, 0, 1.75)], .1, wood, .07); tube([(1.5, 0, 1.72), (2.0, 0, 2.02), (2.62, 0, 2.3)], .06, wood, .035)
    F_ = joint((2.06, 0, 1.55), (0, .5, 0), H); kit._parent = F_; x, z = 2.12, 1.46; gold = brass
    rows = [(0, .1, .1), (.12, .17, .17), (.34, .15, .15), (.52, .1, .115), (.66, .115, .15), (.78, .09, .16), (.86, .05, .06)]
    A.loft([[(x + rx * math.cos(a) * (1 + .1 * math.cos(5 * a) * (h < .4)), ry * math.sin(a) * (1 + .1 * math.cos(5 * a) * (h < .4)), z + h) for a in [TAU * k / 20 for k in range(20)]] for h, rx, ry in rows], bone, smooth=True); ring(.115, .022, (x, 0, z + .53), gold); ball(.095, (x + .02, 0, z + .97), bone, (.95, .9, 1.15), 3); tube([(x - .05, 0, z + 1.05), (x - .13, 0, z + .88), (x - .15, 0, z + .62)], .075, bone, .04)
    A.lathe_(((.085, 0), (.1, .07), (.09, .07), (.075, .0)), (x + .01, 0, z + 1.05), gold, seg=14); [ball(.022, (x + .01 + .1 * math.cos(a), .1 * math.sin(a), z + 1.14), gold, sub=1) for a in [TAU * k / 7 for k in range(7)]]; ring(.25, .028, (x - .06, 0, z + 1.03), gold, (0, math.pi / 2, 0)); [tube([(x - .06, .25 * math.cos(a), z + 1.03 + .25 * math.sin(a)), (x - .06, .36 * math.cos(a), z + 1.03 + .36 * math.sin(a))], .018, gold, .006) for a in [TAU * k / 12 for k in range(12)]]
    tube([(x + .02, -.14, z + .78), (x + .2, -.17, z + .74), (x + .34, -.08, z + .98)], .045, bone, .035); tube([(x + .02, .14, z + .78), (x + .12, .17, z + .6), (x + .12, .03, z + .62)], .045, bone, .035); kit._parent = H; kit.lantern((2.86, -.08, 2.12), 1.15)
    for s in (-1, 1):  # wings
        for k in range(5): f = k / 4; tube([(1.98, s * .14, 1.62 + .1 * f), (1.72 - .1 * f, s * (.5 + .1 * f), 1.72 + .16 * f), (1.2 - .3 * f, s * (.98 - .02 * f), 1.4 + .34 * f)], .065 - .006 * k, bone, .016)


# ---- crew -----------------------------------------------------------------------------------------------------------------------------

def crew(army):
    """The captain at her wheel, a giant at the capstan, a sacristan who will not let go of the washing."""
    m, k, s, c = kit.POSE['mode'], kit.POSE['k'], L.s_, L.c_; B, Zb = 1.08, Z + .25; red = army == 'red'
    cap = dict(s=B, coat='coat3', legs='night', skin='skin2', hair='hair2', hat='tricorne'); big = dict(s=1.16, coat='greywool', legs='drab', skin='skin1', hat='scarf', wide=1.2, beard='hair0'); sac = dict(s=1.0, coat='chalk', legs='night', skin='skin0', hair='hair1', hat=None)
    wheel = Vector((1.62, -.12, Zb + .5)); feet = ((1.2, -.26, Zb + .08), (1.3, .02, Zb + .08)); hub = kit.M('timber'); w = (.7 * s(.1) if m == 'walk' else 0); ring(.21, .026, tuple(wheel), hub, (0, math.pi / 2 - .3, 0)); [tube([tuple(wheel), (wheel.x + .06 * math.sin(a), wheel.y + .28 * math.cos(a), wheel.z + .27 * math.sin(a))], .018, hub) for a in [w + q * TAU / 6 for q in range(6)]]; tube([(1.66, -.12, Zb), tuple(wheel)], .04, hub)
    if m == 'walk':
        f = L.folk((1.2 + .03 * s(.1), -.12 + .06 * s(.12), Zb + .62 + .03 * c(.15)), (.16 * s(.2), .02 - .2 * s(.05), .12 * s(.1)), (-.15 * s(.2), .2 * s(.12), .35 * s(.3)), (1.56, -.34 + .1 * s(.1), Zb + .62 + .16 * c(.1)), (1.36 + .2 * c(.1), .48, Zb + 1.45 + .18 * s(.05)), feet, **cap); L.streamer(f['at'](-.05, .02, 1.02), .62, .16, kit.MATS['shirt'], .05, .05)
        L.folk((.52 + .05 * s(.1), -.52, Z + .62 + .05 * c(.2)), (.2 * s(.15), .12 + .3 * s(.02), .1), (0, -.2 * s(.1), .3 * s(.3)), (.62, -.86, Z + .95), (.78, -.24 + .1 * s(), Z + .95 + .22 * c(.05)), ((.4, -.68, Z + .08), (.58, -.34, Z + .08)), **big)
        L.folk((.98, .06, Z + .6 + .07 * abs(c(.1))), (.24 * s(.2), -.1 + .25 * s(.1), .9 + .3 * s(.2)), (.2 * s(.3), -.35, .2), (1.24 + .1 * s(.3), .3 + .16 * s(.3), 2.32), (.86 + .1 * s(.35), .34 + .2 * s(.35), 2.3), ((.9, -.06, Z + .08), (1.06, .1, Z + .08 + .14 * max(0, s(.1)))), **sac)
    elif m == 'repos':
        glass = L.key(0, 0, 1, 1, 0, 0); a = L.key(.1, .5, .7, -.5, -.3, 0)
        f = L.folk((1.2, -.12, Zb + .62), (0, L.key(.05, 0, .12, .12, -.1, .02), a), (0, -.05, L.key(0, .3, .1, -.1, -.3, 0)), L.key((1.45, -.36, Zb + .7), (1.3, -.4, Zb + .5), (1.42, .14, Zb + 1.18), (1.46, -.42, Zb + 1.18), (1.2, -.45, Zb + .62), (1.45, -.36, Zb + .7)), L.key((1.3, .22, Zb + .62), (1.3, .22, Zb + .62), (1.5, .3, Zb + 1.18), (1.62, -.3, Zb + 1.18), (1.3, .2, Zb + 1.24), (1.3, .22, Zb + .62)), feet, **cap)
        if glass: h = f['hands'][1]; d = Vector((math.cos(a), math.sin(a), .02)); tube([tuple(h - d * .3), tuple(h), tuple(h + d * .16)], .035, kit.M('brass'), .05)
        L.folk((.5, -.9, Z + .42), (0, L.key(.12, .1, .28, -.35, -.1, .15), -math.pi / 2), (0, L.key(.25, .3, .1, -.2, 0, .3), 0), (.42, -1.28, L.key(Z + .72, Z + .72, Z + .62, Z + 1.12, Z + .85, Z + .72)), (.6, -1.22, L.key(Z + .66, Z + .66, Z + .58, Z + 1.0, Z + .8, Z + .66)), ((.38, -1.24, Z - .02 + .04 * s()), (.62, -1.26, Z - .03 - .04 * s())), **big)
        p = Vector((.44, -1.24, L.key(Z + .72, Z + .72, Z + .62, Z + 1.12, Z + .85, Z + .72))); bow_ = L.key(.1, .1, -.25, .75, .4, .1); tip = p + Vector((.05, -.75, .35 + bow_)); tube([tuple(p + Vector((0, .2, -.1))), tuple(p), tuple(p.lerp(tip, .5) + Vector((0, 0, .06))), tuple(tip)], .022, kit.M('timber'), .008); end = L.key((.5, -2.1, .15), (.5, -2.05, .15), (.5, -2.1, .1), (.5, -1.75, 1.15), (.5, -1.95, .9), (.5, -2.1, .2)); tube([tuple(tip), end], .008, kit.MATS['rope'])
        if k in (3, 4): x, y, z = end; tube([(x, y, z + .04), (x + .06, y, z - .16), (x + .12, y, z - .36)], .085, kit.MATS['belt'], .08); tube([(x + .12, y, z - .36), (x + .34, y, z - .38)], .075, kit.MATS['belt'], .055)  # he fishes the desert and lands a boot
        L.folk((.98, .06, Z + .6), (0, L.key(-.05, -.12, .3, .35, 0, -.05), .9), (0, L.key(-.3, -.35, .3, .35, -.2, -.3), 0), L.key((1.24, .3, 2.32), (1.3, .3, 2.34), (1.2, .18, 1.75), (1.22, .16, 1.68), (1.1, .3, 2.2), (1.24, .3, 2.32)), L.key((.86, .34, 2.3), (.82, .34, 2.3), (.98, .36, 1.72), (1.02, .36, 1.8), (.96, .32, 1.98), (.86, .34, 2.3)), ((.9, -.06, Z + .08), (1.06, .1, Z + .08)), **sac)
    elif m == 'tir':
        R = L.key((1.9, -.3, Zb + .95), (1.5, -.5, Zb + 1.55), (1.4, -.55, Zb + 1.0), (1.55, -.42, Zb + 1.3), (1.05, -.6, Zb + 1.5), (1.5, -.4, Zb + .8), (1.25, -.5, Zb + 1.62), (1.3, -.52, Zb + 1.7)); Lh = L.key((1.35, .2, Zb + .6), (1.5, .3, Zb + 1.5), (1.4, .3, Zb + .95), (1.2, .4, Zb + 1.5), (1.5, .2, Zb + 1.3), (1.35, .35, Zb + 1.5), (1.25, .3, Zb + 1.62), (1.3, .32, Zb + 1.7)); L.folk((1.2, -.12, Zb + L.key(.56, .62, .58, .62, .62, .6, .62, .64)), (0, L.key(.3, -.1, .15, .0, -.15, .1, -.2, -.15), L.key(0, .4, 1.6, 2.4, 2.8, 2.6, 2.9, -.8)), (0, L.key(0, -.1, .1, -.2, -.4, -.2, -.45, -.2), 0), R, Lh, feet, **cap)
        a = k * .7 + .3; cx, cy = .92, -.38; d = lambda q, w: (cx + w * math.cos(a + q), cy + w * math.sin(a + q)); hx, hy = d(-.75, .52); hx, hy = max(.3, min(1.45, hx)), max(-.8, min(.12, hy))
        L.folk((hx, hy, Z + .56), (0, .55 if k < 7 else -.15, math.atan2(cy - hy, cx - hx) + .4), (0, -.4, 0), (*d(.05, .36), Z + .46) if k < 7 else (hx + .3, hy - .3, Z + 1.4), (*d(-.2, .36), Z + .46) if k < 7 else (hx - .2, hy + .35, Z + 1.4), ((hx + .16 * math.cos(k * 2.2), hy + .16 * math.sin(k * 2.2), Z + .08), (hx - .16 * math.cos(k * 2.2), hy - .16 * math.sin(k * 2.2), Z + .08)), **big)
        up = L.key(.1, -.15, .2, -.2, .2, -.2, .1, .2); L.folk((.72, .16, Z + L.key(.58, .6, .52, .6, .5, .6, .58, .6)), (0, -.1 + up, math.pi), (0, -.5, 0), (.46, .2, Z + 1.05 + up * 1.4), (.46, .08, Z + 1.05 - up * 1.4), ((.68, .28, Z + .08), (.8, .02, Z + .08)), **sac)


def arche(loc, rot=0, army='red'):
    import models as A
    g = kit.group('arche', loc, rot); A.cast(army); L.ARMY = army
    if kit.POSE.get('mode') in ('repos', 'tir'): kit.POSE['f'] = kit.POSE['k'] / (6 if kit.POSE['mode'] == 'repos' else 8)
    H = ark(army, state()); kit._parent = H; crew(army); kit._parent = g; return g


def comptoir(loc, rot=0, army='red'):
    """Trading post: the Arche settled for good. South: the quay where the salt is weighed. The rest is what people pile up as soon as they stop."""
    import models as A
    g = kit.group('comptoir', loc, rot); A.cast(army); L.ARMY = army; A.paving(5, 4, MATS['flags'], 5); A.dirt(5, 4, 5); kit.POSE['mode'] = 'comptoir'; iron, dark, bone, brass, wood, paint, cloth = (M(k, army) for k in ('iron', 'dark', 'bone', 'brass', 'timber', 'paint', 'cloth')); plank, st, rope = MATS['plank'], MATS['masonry'], MATS['rope']; sa = A.salt(); r = random.Random(9); rich = army == 'teal'
    kit._parent = g; H = ark(army, state(), True); kit._parent = g
    # Quay: boards on piles and a stone lip, bollards, steps to the west.
    A.deck(-1.55, 1.45, -1.98, -1.2, .4, plank, 12); A.coping([(-1.6, -2.0, .42), (1.5, -2.0, .42)], st, 6, .16, .1)
    for x in (-1.5, -.75, 0, .75, 1.4): tube([(x, -1.97, 0), (x, -1.97, .5)], .06, wood); (cyl(.07, .09, .2, (x, -1.86, .45), iron, seg=10) if x in (-.75, .75) else None)
    [box((.3, .7, .13 * (3 - k)), (-1.72 - .24 * k, -1.58, 0), st, bevel=.02) for k in range(3)]; tube([(-.75, -1.86, .6), (-.3, -1.99, .5), (.2, -1.99, .52), (.75, -1.86, .6)], .02, rope)
    # The great scales: salt against gold.
    x, y, z = -.08, -1.62, .45; cyl(.13, .1, .08, (x, y, z), brass, seg=12); cyl(.035, .03, .95, (x, y, z), brass, seg=8, bevel=0); kit.finial((x, y, z + .95), .4); kit._parent = joint((x, y, z + .9), (0, .16, .0), g); tube([(x - .46, y, z + .86), (x, y, z + .94), (x + .46, y, z + .86)], .028, brass); kit._parent = g
    for s in (-1, 1): px, pz = x + s * .455, z + .87 - s * .075; [tube([(px, y, pz), (px + .16 * math.cos(a), y + .16 * math.sin(a), pz - .42)], .01, rope) for a in (.5, 2.6, 4.7)]; A.lathe_(((0, 0), (.13, .02), (.19, .07), (.18, .08), (.1, .04)), (px, y, pz - .47), brass, seg=16); A.pile((px, y, pz - .42), .14, .13, sa if s > 0 else brass, 3, (.03, .06), 26, 1)
    # Salt in its bin, sacks, barrels.
    [box((.05, .7, .34), (q, -1.58, .44), wood, bevel=.01) for q in (.62, 1.4)]; box((.8, .05, .34), (1.01, -1.24, .44), wood, bevel=.01); A.pile((1.01, -1.58, .46), .42, .42, sa, 9, (.06, .15), 80, .9)
    for q, w, v in ((-1.36, -1.72, .45), (-1.1, -1.8, .45), (-1.24, -1.74, .68)): ball(.15, (q, w, v + .1), MATS['robe'], (1.15, .85, .75), 2)
    A.barrel((-.75, -1.5, .45), .13, .32); A.crate((.36, -1.45, .45), .28, .4); kit.lantern((1.45, -1.92, 1.05), 1.1); cyl(.032, .026, .66, (1.45, -1.92, .42), wood, seg=6)
    # Drying nets on their poles, floats and a few strange fish.
    P = [Vector((1.72, -1.62, 1.12)), Vector((2.36, -1.2, 1.2)), Vector((2.42, -.42, 1.12))]
    for p in P: tube([(p.x + .03, p.y - .02, 0), tuple(p + Vector((0, 0, .12)))], .035, wood)
    for a, b in zip(P, P[1:]):
        sag = lambda u, v: tuple(a.lerp(b, u) + Vector((0, 0, -.14 * math.sin(math.pi * u) - v * .8 + .12 * v * math.sin(u * 9))) + Vector((b.y - a.y, a.x - b.x, 0)).normalized() * .14 * math.sin(math.pi * v) * math.sin(math.pi * u))
        [tube([sag(u / 8, v / 5) for u in range(9)], .011, rope) for v in range(6)]; [tube([sag(u / 7, v / 6) for v in range(7)], .011, rope) for u in range(8)]; [ball(.045, sag(u, 1), bone, sub=1) for u in (.15, .4, .62, .85)]
        for u in (.3, .7): q = Vector(sag(u, .45)); ball(.07, tuple(q), MATS['steel'] if 'steel' in MATS else iron, (.8, .5, 1.9), 2); tube([tuple(q - Vector((0, 0, .1))), tuple(q - Vector((.05, 0, .21)))], .02, iron, .05)
    # What has gathered round it: sand against the tracks, crates, a chain ashore, a second awning at the stern.
    A.pile((-2.2, .9, -.02), .4, .22, st, 5, (.07, .17), 34); A.pile((1.95, 1.35, -.02), .42, .26, plank, 7, (.08, .2), 30); A.crate((-2.2, -.55, .02), .4, .2); A.crate((-2.25, -.12, .02), .32, .8); A.crate((-2.18, -.5, .3), .27, .5); A.barrel((-2.2, .3, .02), .15, .38); A.coil((2.0, -1.8, .02), .17, .035, rope); A.links([(2.0, .9, 1.0), (2.2, 1.0, .3), (2.35, 1.25, .04)], iron, .06, .02)
    return g


def register(units, looks):
    """For bake.py: the makers of both models for both armies."""
    for a in ('red', 'teal'):
        units['arche-' + a] = (lambda a, t: arche((0, 0, 0), 0, a), a, SPAN, looks['arche'][0], 8, 16); units['comptoir-' + a] = (lambda a, t: comptoir((0, 0, 0), 0, a), a, 16.0, looks['comptoir'][0], 1, 0)
