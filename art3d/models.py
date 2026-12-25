"""Second generation of models, over assets.py: laid stone, real planks, sculpted bone, and a different shipyard for each army.
Everything faces +X at rotation 0. Whatever is not redone here comes from assets.py."""
import math, random
import numpy as np
from mathutils import Vector, Matrix, noise
import kit, assets, forms
from kit import *
from assets import *
from forms import *
from kit import M, tube, ball, ring, cyl, box, plate, group, finish

RUSTY = '#4a1d0e'


def dress(army):
    """Surfaces for this army. The Sans-Rive patch wreckage: rust, faded red, old bone. Varangue paints and polishes: copper, patina, cream."""
    assets.dress(army); rich = army == 'teal'
    for k in ('iron', 'dark', 'bone', 'bonedark', 'leather', 'robe'): MATS.pop(k, None)
    MATS.pop('brass', None); MATS.pop('window', None)
    surf('iron', ['#4a4650', '#66606a', '#565058', '#3f3c46'] if not rich else ['#5d5f68', '#70737c', '#4e515b', '#646872'], .7, .42, .55, '#d8cdbf', .8, .035, streak=.45, streak_col=RUSTY, rust=.42 if not rich else .1, dust=.35, bump=.45)
    surf('dark', ['#26232b', '#34303a', '#2d2a30'], .5, .5, .5, '#8d8590', .7, .03, rust=.25 if not rich else .05, dust=.4, bump=.35)
    if rich: surf('paint' + army, ['#0d4744', '#155b57', '#1b6a64', '#10504f'], .2, .36, .45, '#c9b48c', .8, .04, streak=.6, streak_col='#0a2422', rust=.16, dust=.2, bump=.3)
    else: surf('paint' + army, ['#561013', '#701619', '#86211f', '#641317'], .15, .45, .7, '#8d7d78', .85, .04, streak=.5, streak_col='#2a0c0a', rust=.4, dust=.3, bump=.45)
    surf('cloth' + army, ['#560f12', '#74181a', '#8a2521'] if not rich else ['#0f5552', '#1a6f6a', '#2a8a80'], 0, .95, .15, None, grime=.6, streak=.35, streak_col='#260a0a' if not rich else '#0a2626', dust=.12, bump=.6)
    surf('bone', ['#cdb78f', '#dccba8', '#bfa57c', '#e5d8ba'], 0, .5, .35, '#fff3d6', .55, .04, grime=.8, streak=.3, streak_col='#5a3f28', dust=.1, bump=.45); surf('bonedark', ['#8f7853', '#a58c65', '#7a6444'], 0, .55, .4, '#e2d2ac', .6, .03, grime=.85, streak=.3, streak_col='#33210f', dust=.1, bump=.6)
    surf('leather', ['#4a3123', '#5c3e2b', '#3a261c'], 0, .6, .6, '#8f6b4d', .6, .02, dust=.3, bump=.4); surf('robe', ['#7d6857', '#94806c', '#6a5647'], 0, .95, .3, None, grime=.7, streak=.3, dust=.25, bump=.6)
    surf('brass', ['#93733a', '#a88a50', '#7a5c2a'], .95, .34, .3, '#ffe9b8', .8, .025, grime=.85, patina='#3f8f7f' if not rich else None, dust=.05, bump=.2); surf('copper', ['#8d4a2c', '#a5603a', '#74391f'], .85, .36, .6, '#f0b58a', .75, .03, patina='#3c8878', streak=.4, streak_col='#4fa08e', dust=.1, bump=.25)
    surf('plank', ['#6b4a34', '#8a684b', '#a88d70', '#50372a', '#7f5437', '#937a62', '#b39c82', '#604535'] if not rich else ['#6e3f28', '#84502f', '#5f3522', '#94603a', '#7a4a30'], 0, .8 if not rich else .5, .9, '#cdae8a', .5, .02, streak=.3, grain=(1.6, 24, 24), dust=.35 if not rich else .1, bump=.55)
    surf('masonry', ['#7c6c68', '#968479', '#a99686', '#6b5e60', '#8d7468', '#b8a594', '#847a80'] if not rich else ['#8f8d90', '#a5a19e', '#b8b0a6', '#7d7d86', '#c4bbb0'], 0, .88, .85, '#e0cfbd', .55, .03, streak=.45, streak_col='#2b2024', dust=.35, bump=.5)
    surf('mortar', ['#2a2326', '#3a3031'], 0, .95, .2, dust=.2); surf('slates', ['#3b3a50', '#55526c', '#474053', '#676178', '#343e4d', '#4d4a63'], .05, .5, .95, '#a9a3b8', .5, .015, streak=.2, dust=.4, bump=.3) if not rich else surf('slates', ['#8a4f33', '#a3653f', '#74402a', '#94583a'], .6, .4, .9, '#eab48a', .5, .015, patina='#3f8b7a', dust=.12, bump=.25)
    surf('flags', ['#5f5049', '#75645a', '#867366', '#6a5a57', '#54474a'], 0, .92, .85, '#a8937f', .5, .03, dust=.55, bump=.6); surf('cream', ['#cfc3ad', '#b9ab95', '#dcd2bf'], .0, .5, .5, '#8a7f74', .6, .03, streak=.35, streak_col='#4d3a2c', dust=.2, bump=.25)
    ember('window', '#3a0800', '#d13a04', '#ffb657', 1.05, 5); surf('rope', ['#8a7350', '#a58d66', '#705a3c'], 0, .95, .4, dust=.1, bump=.5)


# ---- tanks -------------------------------------------------------------------

def carene(loc, rot=0, army='red'):
    return carene_varangue(loc, rot) if army == 'teal' else carene_rive(loc, rot)


def carene_rive(loc, rot=0):
    """Sans-Rive: a capsized boat on tracks, strapped with scrap, tusks for a ram, a siege gun far too big for it."""
    g = group('carene', loc, rot); iron, dark, bone, brass, paint, wood = (M(k) for k in ('iron', 'dark', 'bone', 'brass', 'paint', 'timber')); plank = MATS['plank']; r = random.Random(3)
    for s in (-1, 1): crawler(3.0, s * .74, .5, .36, (dark, iron, brass), wheels=4, front=1.1)
    box((2.3, 1.0, .5), (-.05, 0, .3), dark, bevel=.05)
    def beam(a): return .66 * (.80 + .20 * math.sin(min(1, a / .45) * math.pi / 2)) * max(.05, 1 - max(0, (a - .55) / .45) ** 2.1) ** .75
    def S(a, b): t = math.pi * b; c = math.cos(t); return (-1.55 + 3.2 * a + .1 * abs(c) * a, -beam(a) * math.copysign(abs(c) ** .75, c), .66 + (.72 - .3 * max(0, a - .55) ** 1.4 * 2.2 + .05 * math.sin(a * 3)) * math.sin(t) ** .8 + .12 * max(0, a - .7))
    shell(S, dark); strakes(S, 0, 0, plank, 5, .17, (.7, 1.3), .05, girth=2.0, length=3.2, gone=lambda a, b: .30 < a < .36 and .62 < b < .8)
    lathe_(((0, 0), (.44, .0), (.5, .05), (.5, .1)), (-1.5, 0, .95), iron, (0, -math.pi / 2, 0), 18)  # boiler plate closing the stern
    for a in (.08, .27, .5, .72, .88):  # iron straps
        tube([tuple(Vector(S(a, k / 12)) + Vector((0, 0, .06)) + Vector((0, .05 * math.cos(math.pi * k / 12), 0))) for k in range(13)], .045, iron); [ball(.032, tuple(Vector(S(a, b)) * 1.0 + Vector((0, .1 * math.cos(math.pi * b), .1))), brass, sub=1) for b in (.12, .3, .7, .88)]
    tube([S(a, .5)[:2] + (S(a, .5)[2] + .09,) for a in (0, .2, .4, .6, .8, .95, 1)], .07, wood, .05)
    # Scrap skirts: hull plates of different sizes, one lost.
    for s in (-1, 1):
        x = -1.5
        for k, w in enumerate((.62, .5, .74, .48, .6)):
            if (s, k) != (-1, 3): o = box((w * .97, .05, r.uniform(.3, .42)), (x + w / 2, s * 1.03, .5 - r.uniform(0, .08)), paint, (s * r.uniform(.08, .2), r.uniform(-.05, .05), 0), .015)
            x += w
        box((3.0, .56, .06), (-.02, s * .76, .83), paint, (0, r.uniform(-.015, .015), 0), .02); [box((.3, .5, .03), (q, s * .76, .885), iron, (0, 0, r.uniform(-.1, .1)), .01) for q in (-1.0, .55)]; bolts((-1.4, s * .99, .9), (1.4, s * .99, .9), 11, brass, .03); tube([(1.4, s * .5, .84), (1.62, s * .76, .8), (1.4, s * 1.02, .84)], .05, iron)
    # Turret: a riveted boiler half, painted plates over it, and the gun.
    cyl(.6, .56, .14, (-.28, 0, 1.33), dark, seg=22); lathe_(((.54, 0), (.56, .12), (.5, .34), (.34, .47), (0, .5)), (-.28, 0, 1.44), iron, seg=12)
    loft([[(x, y, z) for x, y, z in ((-.95, -.42 * k, 1.46 + h), (.2, -.5 * k, 1.46 + h), (.34, -.2 * k, 1.46 + h), (.34, .2 * k, 1.46 + h), (.2, .5 * k, 1.46 + h), (-.95, .42 * k, 1.46 + h))] for k, h in ((1.04, 0), (1.0, .3), (.66, .5))], paint, bevel=.03)
    for s in (-1, 1): box((.62, .05, .34), (-.35, s * .5, 1.5), iron, (s * .12, 0, 0), .015); bolts((-.6, s * .55, 1.58), (-.1, s * .56, 1.58), 4, brass, .028); bolts((-.6, s * .52, 1.78), (-.1, s * .53, 1.78), 4, brass, .028)
    q = (0, math.pi / 2 - .035, 0); cyl(.22, .2, .4, (.18, 0, 1.68), dark, q, 14); lathe_(((.15, 0), (.17, .25), (.135, .3), (.125, 1.0), (.115, 1.25), (.16, 1.3), (.2, 1.52), (.21, 1.56), (.13, 1.57), (.11, 1.3)), (.4, 0, 1.69), iron, q, 18); [ring(.15, .035, (x, 0, 1.69 + x * .02), m, q) for x, m in ((.75, bone), (.95, bone), (1.35, brass), (1.93, brass))]
    cyl(.19, .19, .1, (-.5, .14, 1.93), dark, seg=14); o = cyl(.19, .19, .04, (-.68, .14, 2.02), paint, (0, -.9, 0), 14); lantern((-.8, -.3, 1.8), .8)
    # Tusks and a gull-skull at the prow.
    for s in (-1, 1): tube([(1.15, s * .42, .72), (1.65, s * .5, .62), (2.05, s * .36, .78), (2.22, s * .16, 1.12)], .12, bone, .018); tube([(1.1, s * .3, .95), (1.5, s * .3, .95), (1.78, s * .2, 1.12)], .07, bone, .012); ring(.125, .03, (1.42, s * .47, .66), iron, (0, math.pi / 2, 0))
    ball(.2, (1.62, 0, .95), bone, (1.2, .9, .85), 3); tube([(1.72, 0, .93), (1.95, 0, .86), (2.06, 0, .7)], .1, bone, .02); [ball(.055, (1.74, s * .13, .99), dark, sub=2) for s in (-1, 1)]
    for s in (-.27, .27): cyl(.085, .075, .75, (-1.35, s, 1.0), iron, (0, -.45, 0), 12); ring(.09, .028, (-1.66, s, 1.65), brass, (0, -.45, 0)); cyl(.06, .06, .02, (-1.675, s, 1.67), MATS['mortar'], (0, -.45, 0), 10)
    # What a crew carries.
    [cyl(.085, .085, .62, (-.95 + k * .17, -.5, .9), M('robe'), (-math.pi / 2, 0, 0), 9) for k in range(2)]; crate((-1.0, .74, .88), .34, .15); barrel((.95, .74, .87), .13, .3); coil((.62, -.76, .87), .16, .032, MATS['rope'], 3); links([(.3, .98, .86), (.7, 1.05, .72), (1.1, 1.05, .74), (1.35, .98, .88)], iron, .055, .02)
    cyl(.024, .016, 1.05, (-.85, .3, 1.75), dark, seg=6, bevel=0); flag(.85, .46, (-.85, .3, 2.55), M('cloth', 'red'), 2)
    return g


def carene_varangue(loc, rot=0):
    """Varangue: a river ironclad put on tracks. Low sloped casemate, drum turret with twin guns, tall funnel, brass ram."""
    g = group('carene', loc, rot); iron, dark, brass, paint, cream, copper = M('iron'), M('dark'), M('brass'), M('paint', 'teal'), MATS['cream'], MATS['copper']
    for s in (-1, 1): crawler(3.1, s * .74, .46, .33, (dark, iron, brass), wheels=5, front=1.0)
    deckline = lambda k, z, f=0: [(-1.62 + .42 * f, -.98 * k, z), (1.05 - .3 * f, -.98 * k, z), (1.62 - .55 * f, -.5 * k, z), (1.86 - .75 * f, 0, z), (1.62 - .55 * f, .5 * k, z), (1.05 - .3 * f, .98 * k, z), (-1.62 + .42 * f, .98 * k, z)]
    loft([deckline(1.02, .42), deckline(1.05, .52), deckline(1.05, .68), deckline(1.0, .74)], cream, bevel=.015); loft([deckline(.98, .73), deckline(.62, 1.24, 1)], paint, bevel=.03); loft([deckline(.63, 1.24, 1), deckline(.6, 1.3, 1)], iron, bevel=.01)
    for s in (-1, 1):  # armour strakes and gun ports on the slope, portholes in the skirt
        for f in (.0,): tube([(-1.62 + .42 * f, s * (.96 - .355 * f) + s * .02, .74 + .5 * f), (1.05 - .3 * f, s * (.96 - .355 * f) + s * .02, .74 + .5 * f)], .022, copper)
        for x in (-1.1, -.68, .3, .72): f = .5; box((.24, .06, .2), (x, s * .82, .9), dark, (s * .62, 0, 0), .02); ring(.1, .02, (x, s * .83, 1.0), brass, (s * -1.0, 0, 0))
        for k in range(7):  # overlapping plates, every one with its own tone
            x = -1.36 + k * .36; bm = bmesh.new(); [bm.faces.new([bm.verts.new((x + dx + (.42 - x * .24) * 0 , s * (.985 - .355 * f), .76 + .5 * f)) for dx, f in q]) for q in (((.01, .04), (.35, .04), (.35, .48), (.01, .48)), ((.05, .52), (.39, .52), (.39, .94), (.05, .94))) if x + .4 < 1.1 - .25 * q[2][1]]; finish(bm, paint, solid=.02)
        bolts((-1.5, s * 1.035, .6), (1.0, s * 1.035, .6), 12, brass, .028)
        o = box((2.72, .05, .3), (-.28, s * 1.0, .2), paint, (0, 0, 0), .02); [ring(.075, .02, (x, s * 1.03, .35), brass, (math.pi / 2, 0, 0)) for x in (-1.3, -.8, -.3, .2, .7)]
    loft([[(1.7, -.2, .45), (1.7, .2, .45), (1.7, .16, .8), (1.7, -.16, .8)], [(2.05, -.1, .42), (2.05, .1, .42), (2.05, .07, .66), (2.05, -.07, .66)], [(2.42, -.02, .44), (2.42, .02, .44), (2.42, .015, .5), (2.42, -.015, .5)]], brass, bevel=.012)
    cyl(.66, .66, .08, (-.05, 0, 1.28), dark, seg=28); cyl(.6, .58, .42, (-.05, 0, 1.34), paint, seg=28, bevel=.02); cyl(.62, .62, .07, (-.05, 0, 1.44), cream, seg=28); cyl(.62, .56, .07, (-.05, 0, 1.74), brass, seg=28); cyl(.5, .44, .05, (-.05, 0, 1.8), iron, seg=28)
    for k in range(14): a = k * math.pi / 7 + .2; ball(.028, (-.05 + .61 * math.cos(a), .61 * math.sin(a), 1.62), brass, sub=1)
    q = (0, math.pi / 2, 0)
    for s in (-1, 1): box((.18, .28, .28), (.45, s * .22, 1.45), dark, bevel=.03); lathe_(((.1, 0), (.105, .3), (.08, .34), (.07, 1.15), (.095, 1.18), (.095, 1.3), (.05, 1.31)), (.52, s * .22, 1.59), iron, q, 14); ring(.09, .022, (.98, s * .22, 1.59), brass, q)
    cyl(.17, .16, .16, (-.22, -.18, 1.84), paint, seg=14); lathe_(((.17, 0), (.12, .08), (0, .11)), (-.22, -.18, 2.0), brass, seg=14); box((.04, .2, .05), (-.05, -.18, 1.92), M('lamp'), bevel=0)
    lathe_(((.24, 0), (.2, .1), (.17, .14), (.155, .9), (.2, .96), (.2, 1.06), (.13, 1.06), (.12, .7)), (-1.0, 0, 1.28), dark, seg=18); cyl(.175, .172, .2, (-1.0, 0, 1.72), paint, seg=18, bevel=0); [ring(.18, .02, (-1.0, 0, z), brass) for z in (1.7, 1.94)]; [tube([(-1.0, 0, 2.05), (-1.35 if s else -.6, s * .4, 1.27)], .012, dark) for s in (-1, 1)]
    box((.36, .5, .14), (-1.35, 0, .98), M('leather'), bevel=.04); cyl(.02, .016, 1.05, (-1.6, 0, .85), brass, (0, -.3, 0), 8, 0); flag(.7, .42, (-1.9, 0, 1.62), M('cloth', 'teal'), 4, .0); ball(.05, (-1.93, 0, 1.88), brass, sub=2); lantern((1.12, 0, 1.28), .7)
    return g


# ---- infantry ----------------------------------------------------------------
# Read at 35 pixels: a big head with its own outline, pale shoulders, one block of army colour, dark legs, a bright weapon.

def kit_infantry(army):
    red = army == 'red'; surf('uniform' + army, ['#74151a', '#8f2022', '#5e1015', '#9c2b27'] if red else ['#0e4f4c', '#17645f', '#0b403f', '#1f746c'], 0, .92, .1, '#c98570' if red else '#86bdb2', .3, .02, grime=.7, streak=.55, streak_col='#2a0a0c' if red else '#08302f', dust=.22, bump=.4)
    surf('belt', ['#b9a98c', '#a39274', '#c9bb9f'], 0, .8, .3, dust=.1, bump=.2); surf('boots', ['#241b1a', '#332724'], 0, .6, .5, '#6d5648', .4, .02, dust=.75, dust_col='#a88f7a', bump=.3); surf('felt', ['#2e2524', '#3d302c'], 0, .9, .4, '#7a6250', .4, .02, dust=.25, bump=.3)
    surf('steel', ['#a9aab2', '#c3c2c6', '#8c8d96'], .85, .28, .4, '#ffffff', .7, .02, grime=.5, dust=.05, bump=.15); surf('mail', ['#6d6a72', '#7f7b82'], .7, .4, .4, '#d8d0c8', .7, .02, dust=.1)


def hat(loc, size, mat, trim, corners=3, turn=0.0, crown=.13):
    """Cocked hat with a pale braid along its brim: the outline that names a corsair from above."""
    A, rows, x0 = 36, [], 1.0; bm = bmesh.new(); edge = []
    for rad, z in ((0.0, crown), (.05, crown), (.082, crown * .7), (.09, 0.0), (.13, -.005), (.185, 0.0)):
        rows.append([])
        for i in range(A):
            t = 2 * math.pi * i / A; up = max(0.0, (rad - .09) / .095) ** 1.2; side = abs(math.sin(corners / 2 * t)) ** .9; q = rad * (1 - .28 * up * side) * (1 + .22 * up * max(0, math.cos(corners * t)) ** 2); p = Vector((q * math.cos(t + turn), q * math.sin(t + turn), z + .12 * up * side)) * size; rows[-1].append(bm.verts.new(p)); edge.append(p) if rad == .185 else None
    for a, b in zip(rows, rows[1:]): [bm.faces.new((a[i], b[i], b[(i + 1) % A], a[(i + 1) % A])) for i in range(A)]
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5); finish(bm, mat, loc, (0, -.16, 0), smooth=True, solid=.014); R = Matrix.Rotation(-.16, 3, 'Y'); tube([tuple(Vector(loc) + R @ p + Vector((0, 0, .008))) for p in edge + edge[:2]], .013 * size, trim)


def legs(step, w, cloth, boots, wide=.1):
    for s in (-1, 1):
        f = .05 + s * (.11 + w * 1.05 if step else .12); lift = max(0, s * math.cos(step * 2 * math.pi)) * .12 if step else 0; hip, knee, foot = (0, s * .08, .6), (.07 + f * .6, s * (wide + .01), .34 + lift * .5), (f - .05, s * (wide + .015), .08 + lift)
        limb(hip, knee, foot, .085, .06, cloth); cyl(.082, .07, .2, (f - .05, s * (wide + .015), .08 + lift), boots, seg=10); cyl(.095, .09, .045, (f - .05, s * (wide + .015), .27 + lift), boots, seg=10); box((.25, .12, .09), (f + .005, s * (wide + .015), lift), boots, bevel=.03)


def arms(a, b, coat_, glove, w=.06):
    """Both arms, given as (shoulder, elbow, hand): padded upper arm, turned cuff, gloved fist."""
    for sh, el, ha in (a, b):
        limb(sh, el, ha, w * 1.25, w * .85, coat_); d = (Vector(ha) - Vector(el)).normalized(); c = Vector(ha) - d * .06; cyl(w * 1.25, w * 1.1, .06, tuple(c - d * .03), glove, tuple(d.to_track_quat('Z', 'Y').to_euler()), 9, .008); ball(w * .95, ha, glove, sub=2)


def pelerin(loc, rot=0, army='red', spear=False, step=0.0):
    """Foot troops. Sans-Rive: corsair in a cocked hat with a blunderbuss, hooded harpooner. Varangue: marine with a plumed shako and bayonet, helmeted diver."""
    kit_infantry(army); g = group('pelerin', loc, rot, 1.3); w = math.sin(step * 2 * math.pi) * .2; red = army == 'red'; uni, belt, boots, felt, steel, brass, bone, leather, wood, dark, robe = MATS['uniform' + army], MATS['belt'], MATS['boots'], MATS['felt'], MATS['steel'], M('brass'), M('bone'), M('leather'), M('timber'), M('dark'), M('robe')
    sway = .06 + abs(w) * .4; legs(step, w, felt if red else (belt if not spear else uni), boots)
    box((.23, .33, .34), (0, 0, .6), uni, taper=1.2, bevel=.06); ring(.155, .034, (0, 0, .63), leather); box((.04, .09, .08), (.15, 0, .595), brass, bevel=.012)
    if red:
        greatcoat(.86, .26 if not spear else .4, .165, .31, uni if not spear else robe, sway, .75, 3, 9, .12)
        greatcoat(1.0, .73, .09, .3, robe if not spear else uni, .05, .5, 5, 7, .09, .12)  # mantle over the shoulders
        for s in (-1, 1): ball(.108, (0, s * .22, .9), felt if not spear else leather, (1.15, 1, .72), 2); ring(.09, .016, (0, s * .235, .905), brass, (s * -.5, 0, 0))
        for s in (-1, 1): tube([(.11, s * .16, .92), (.175, 0, .77), (.12, -s * .15, .65)], .027, belt)
        cyl(.06, .055, .1, (.01, 0, .92), uni, seg=8); ball(.115, (.02, 0, 1.08), felt if not spear else uni, (1, .95, 1.1), 3); ball(.112, (.085, 0, 1.06), bone, (.8, .9, 1.25), 3)
        for s in (-1, 1): ball(.028, (.163, s * .043, 1.09), dark, (.6, 1, .8), 1)
        box((.02, .012, .05), (.175, 0, .985), dark, bevel=0); tube([(-.02, -.1, .97), (.1, 0, .945), (-.02, .1, .97)], .045, uni)
    else:
        greatcoat(.86, .24, .165, .29, uni, sway, .5, 3, 8, .015) if not spear else greatcoat(.7, .42, .17, .25, leather, sway * .5, .4, 3, 7, .02)
        for s in (-1, 1): ball(.1, (0, s * .215, .915), brass if spear else belt, (1.15, 1, .6), 2); tube([(.12, s * .15, .93), (.17, 0, .78), (.12, -s * .15, .64)], .03, belt if not spear else leather)
        box((.16, .28, .3), (-.24, 0, .64), leather, (0, -.06, 0), .04); cyl(.065, .065, .36, (-.24, -.18, .99), belt, (-math.pi / 2, 0, 0), 10)
        cyl(.06, .055, .1, (.01, 0, .92), dark, seg=8)
    if red and not spear:
        hat((-.05, 0, 1.15), 1.36, felt, belt); tube([(-.1, .1, 1.2), (-.24, .14, 1.34), (-.38, .12, 1.28)], .035, uni, .012)
        box((.14, .28, .24), (-.23, 0, .58), leather, (0, -.08, 0), .04); tube([(-.02, .2, .6), (-.22, .25, .4), (-.44, .27, .3)], .024, steel, .008)
    elif red:
        greatcoat(1.28, .82, .05, .22, uni, .1, .95, 3, 6, .08, .1); lathe_(((.14, 0), (.135, .08), (.1, .17), (.05, .25), (0, .31)), (-.02, 0, 1.06), uni, (0, -.42, 0), 14, smooth=True); tube([(-.09, 0, 1.27), (-.2, 0, 1.33), (-.3, 0, 1.22)], .045, uni, .012); coil((-.24, 0, .56), .13, .03, MATS['rope'], 3)
        for k in range(5): a = -.8 + k * .4; cyl(.016, 0, .08, (.1 + .06 * math.cos(a), .16 * math.sin(a), .86), bone, (0, 2.6, a), 5, 0)
    elif not spear:
        ball(.105, (.03, 0, 1.06), belt, (.95, .9, 1.1), 3); ball(.1, (.065, 0, 1.045), dark, (.75, .85, 1.0), 2); [ball(.026, (.13, s * .042, 1.075), brass, sub=1) for s in (-1, 1)]
        cyl(.115, .14, .26, (-.005, 0, 1.12), uni, (0, -.08, 0), 14); cyl(.146, .146, .03, (-.026, 0, 1.37), brass, (0, -.08, 0), 14); box((.13, .2, .018), (.12, 0, 1.12), dark, (0, .3, 0), .006); box((.02, .09, .11), (.115, 0, 1.2), brass, (0, -.08, 0), .01); tube([(.07, 0, 1.38), (.06, 0, 1.5), (.02, 0, 1.56)], .042, belt, .02)
    else:  # diving helmet: a brass globe with a lit port
        ball(.175, (.0, 0, 1.1), brass, sub=3); cyl(.2, .17, .07, (0, 0, .93), brass, seg=16); cyl(.1, .1, .07, (.125, 0, 1.1), dark, (0, math.pi / 2, 0), 14); ring(.098, .022, (.185, 0, 1.1), brass, (0, math.pi / 2, 0)); cyl(.078, .078, .012, (.19, 0, 1.1), glow('port', '#2fb8a8', .8), (0, math.pi / 2, 0), 14); box((.012, .018, .16), (.205, 0, 1.02), brass, bevel=0); box((.012, .16, .018), (.205, 0, 1.09), brass, bevel=0)
        [cyl(.055, .055, .04, (0, s * .16, 1.12), dark, (-s * math.pi / 2, 0, 0), 10) for s in (-1, 1)]; cyl(.04, .03, .06, (0, 0, 1.265), brass, seg=8); [lathe_(((0, 0), (.07, .03), (.075, .3), (.03, .37), (.03, .42)), (-.27, y, .55), brass if y > 0 else paint_(army), seg=10) for y in (-.08, .08)]; tube([(-.25, .08, .98), (-.3, .2, 1.1), (-.1, .19, 1.14)], .022, dark)
    glove = leather if red else belt; sleeve = robe if red and spear else uni
    if spear:
        arms(((0, -.21, .88), (-.1, -.34, .72), (.1, -.29, .64)), ((0, .21, .88), (.14, .24, .7), (.36, -.1, .74)), sleeve, glove)
        q = (0, math.pi / 2 - .2, 0); at = lambda d, y=-.21: (-.55 + d * math.cos(.2), y, .515 + d * math.sin(.2)); cyl(.034, .034, 1.5, at(0), wood if red else steel, q, 8, 0)
        plate([(-.07, 0), (.07, 0), (.115, .12), (0, .46), (-.115, .12)], .04, at(1.44, -.23), bone if red else steel, (0, math.pi / 2 - .2, 0), .012); [tube([at(1.5), (at(1.42)[0] - .02, -.21 + s * .1, at(1.42)[2] + .0), (at(1.3)[0], -.21 + s * .13, at(1.3)[2])], .022, steel, .006) for s in (-1, 1)]; ring(.05, .022, at(1.4), brass if not red else MATS['rope'], q); ring(.05, .02, at(1.32), MATS['rope'], q)
        rope([at(.2), (-.35, -.02, .4), (-.22, .1, .56)], .02, MATS['rope'], .06)
    else:
        arms(((0, -.21, .88), (.03, -.32, .68), (.2, -.16, .67)), ((0, .21, .88), (.18, .24, .7), (.44, -.04, .74)), sleeve, glove); q = (0, math.pi / 2 - .12, .08)
        if red: box((.12, .06, .3), (-.08, -.14, .63), wood, q, .015, .6); lathe_(((.048, 0), (.045, .4), (.05, .44), (.07, .52), (.125, .66), (.13, .68), (.1, .67), (.045, .5)), (.16, -.115, .67), brass, q, 12); cyl(.055, .055, .24, (.12, -.12, .66), dark, q, 8, 0); ring(.052, .014, (.4, -.09, .7), steel, q)
        else: box((.11, .05, .36), (-.14, -.14, .62), wood, q, .015, .6); cyl(.034, .03, .85, (.16, -.115, .665), steel, q, 8, 0); cyl(.042, .042, .3, (.14, -.118, .65), wood, q, 8, 0); [ring(.036, .012, (x, -.115 + (x - .16) * .08, .665 + (x - .16) * .12), brass, q) for x in (.5, .8)]; plate([(-.02, 0), (.02, 0), (.02, .22), (0, .34)], .014, (.99, -.055, .75), steel, q, 0)
    return g


def paint_(army): return MATS['paint' + army]


# ---- buildings ---------------------------------------------------------------

def ship(x0, L, W, H, z0, y0=0.0, rise=.5, stern=.72, over=False, full=.45, fine=2.4):
    """Surface of a hull, bow towards +X: S(a, b), a from stern to bow, b across. `over`: capsized, keel to the sky."""
    def S(a, b):
        t = math.pi * b; c = math.cos(t); beam = W / 2 * (stern + (1 - stern) * math.sin(min(1, a / full) * math.pi / 2)) * max(.03, 1 - max(0, (a - full) / (1 - full)) ** fine) ** .7; up = rise * (max(0, a - .45) / .55) ** 2.2 + .25 * rise * (max(0, .3 - a) / .3) ** 2; k = abs(c); y = beam * math.copysign(k ** .62, c); x = x0 + L * a + .1 * L * max(0, a - .75) * k
        return (x, y0 - y, z0 + H * math.sin(t) ** .75 - up * k * .7) if over else (x, y0 + y, z0 + H * (1 - math.sin(t) ** .75) + up * (.35 + .65 * k) + H * .45 * max(0, a - .88) / .12 * (1 - k))
    return S


def square_tower(cx, cy, w, h, seed, front=(), left=(), right=(), roof=2.0, cap=None, crown=True):
    """Laid square tower: battered foot, string courses, corbelled crown, slated spire."""
    st, mo, sl = MATS['masonry'], MATS['mortar'], MATS['slates']; house(cx, cy, w, w, h, st, mo, seed, front, left, right); house(cx, cy, w + .2, w + .2, .42, st, mo, seed + 50)
    for z in ([h * .52] if h > 2.6 else []) + [h]: q = w / 2 + .05; coping([(cx - q, cy + q, z), (cx - q, cy - q, z), (cx + q, cy - q, z), (cx + q, cy + q, z)], st, seed + int(z * 9), .2, .12, (.25, .42))
    if crown:
        q = w / 2 + .12; r = random.Random(seed); box((w + .3, w + .3, .16), (cx, cy, h + .1), mo, bevel=0)
        for k in range(int(w / .2) + 1):
            t = -w / 2 - .02 + (w + .04) * k / int(w / .2)
            for x, y in ((cx + t, cy - q), (cx + q, cy + t), (cx - q, cy + t)): box((.11, .16, .17), (x, y, h - .04), st, (0, 0, r.uniform(-.06, .06)), .015)
        coping([(cx - q, cy + q, h + .13), (cx - q, cy - q, h + .13), (cx + q, cy - q, h + .13), (cx + q, cy + q, h + .13)], st, seed + 3, .26, .15, (.3, .5))
    if roof:
        spire2(w + .2, roof, (cx, cy, h + (.24 if crown else .08)), sl, MATS['mortar'], M('dark') if ARMY_() == 'red' else M('brass'), seed, crockets=M('bone') if ARMY_() == 'red' else None)
        for sx in (-1, 1): 
            for sy in (-1, 1): cyl(.085, 0, .5, (cx + sx * (w / 2 + .12), cy + sy * (w / 2 + .12), h + .26), M('dark'), seg=6, bevel=0)
        finial((cx, cy, h + roof * .94 + .2), .75 + w * .2)


def ARMY_(): return assets.ARMY


def banner(w, h, loc, mat, yaw=0.0, seed=1):
    """War banner on a yard, with the pierced-ring emblem in bone colour."""
    x, y, z = loc; c, s = math.cos(yaw), math.sin(yaw); at = lambda u, v, q: (x + u * c - v * s, y + u * s + v * c, z + q); tube([at(-w * .62, -.02, .02), at(w * .62, -.02, .02)], .035, M('timber')); [ball(.05, at(t * w * .62, -.02, .02), M('brass'), sub=2) for t in (-1, 1)]
    torn = .03 if ARMY_() == 'teal' else .3; cloth(w, h, at(0, -.05, 0), mat, yaw, .05, torn, seed, 2.5, tail=.18); R = min(w * .24, .2); pale = MATS.get('emblem') or surf('emblem', ['#b5a486', '#9c8b6c'], 0, .95, .2, dust=0, grime=.4, bump=.3); ring(R, R * .17, at(0, -.115, -h * .38), pale, (math.pi / 2, 0, yaw)); tube([at(0, -.12, -h * .38 + R * 1.7), at(0, -.12, -h * .38 - R * 1.7)], R * .13, pale)


def leviathan(loc, s=1.0, yaw=0.0, pitch=0.0, h=.035, teeth=True, horns=True, eyes=True, jaw=True):
    """Sculpted skull of a sea predator looking along +X: heavy brow, deep sockets, cheek arches, long toothed snout."""
    def fn(p):
        x, y, z = p; ay = np.abs(y); q = (x, ay, z)
        d = ell(p, (-.35, 0, .12), (.62, .5, .44)); d = smin(d, cap(p, (-.05, 0, .1), (1.15, 0, -.16), .3, .13), .18); d = smin(d, cap(q, (.0, .1, .32), (.75, .1, .06), .13, .08), .1); d = smin(d, cap(q, (-.15, .34, .34), (.38, .3, .22), .12, .08), .07)  # brow
        d = smin(d, bend(q, [(.55, .2, -.1), (.2, .44, -.16), (-.25, .5, -.1), (-.55, .4, .05)], .07, .09), .06)  # cheek arch
        d = smin(d, ell(q, (1.12, .06, -.16), (.17, .12, .12)), .06); d = smax(d, -ell(q, (.2, .4, .08), (.21, .17, .15)), .05); d = smax(d, -ell(q, (1.05, .09, -.03), (.13, .05, .07)), .03); d = smax(d, -ell(q, (-.28, .56, .1), (.22, .15, .14)), .06); d = smax(d, -(ell(p, (.55, 0, -.42), (.75, .2, .24))), .06)
        d = smin(d, cap(p, (-.85, 0, .5), (.1, 0, .5), .05, .06), .09); d = d + .035 * (fbmf(p, 5) - .5) + .02 * np.clip(.045 - np.abs(nzf(p, 3.3, 4) - .5), 0, .045) / .045
        if horns: d = smin(d, bend(q, [(-.45, .32, .4), (-.72, .62, .72), (-.55, .82, 1.1), (-.12, .82, 1.32)], .15, .025), .07) + .012 * np.sin(np.sqrt((x + .45) ** 2 + (ay - .3) ** 2 + (z - .4) ** 2) * 42) * (np.sqrt((x + .45) ** 2 + (ay - .3) ** 2 + (z - .4) ** 2) > .3) * (z > .35)
        return d
    e = inner(s, loc); e.rotation_euler = (0, pitch, yaw); out = kit._parent.parent; sculpt(fn, (-1.15, -1.05, -.5), (1.45, 1.05, 1.5), h / s if s < 1 else h, M('bone'))
    if jaw: sculpt(lambda p: smin(bend((p[0], np.abs(p[1]), p[2]), [(-.35, .42, -.2), (.1, .36, -.52), (1.0, .1, -.52)], .11, .08), ell(p, (1.02, 0, -.5), (.16, .15, .1)), .05) + .03 * (fbmf(p, 6) - .5), (-.6, -.65, -.8), (1.4, .65, 0), .04, M('bonedark'))
    if teeth:
        for t in (-1, 1):
            for k in range(7): f = k / 6; x = .42 + .72 * f; y = t * (.27 - .14 * f); l = (.26, .17, .22, .15, .2, .16, .28)[k]; tube([(x, y, -.13 - .05 * f), (x + .02, y * 1.08, -.13 - .05 * f - l * .6), (x - .03, y * 1.02, -.13 - .05 * f - l)], .045, M('bone'), .008); (tube([(x - .05, y * .95, -.5), (x - .04, y * 1.0, -.5 + l * .8)], .038, M('bone'), .006) if jaw else None)
    if eyes: [ball(.075, (.2, t * .33, .07), M('lamp'), sub=2) for t in (-1, 1)]
    kit._parent = out
    return e


def nef(loc, rot=0, army='red'):
    """Headquarters: a stranded flagship; its stern has grown into a fortress-cathedral, its bow still points at the vanished sea."""
    g = group('nef', loc, rot); paving(8, 5, MATS['flags'], 1); dirt(8, 5, 1); iron, dark, bone, brass, wood = (M(k) for k in ('iron', 'dark', 'bone', 'brass', 'timber')); plank, st, mo, sl = (MATS[k] for k in ('plank', 'masonry', 'mortar', 'slates')); rich = army == 'teal'; r = random.Random(2)
    # Hull: planks over a dark shell, breached amidships on the near side, ribs across the breach, painted wales.
    S = ship(-2.4, 6.0, 2.7, 1.5, .22, .15, .75); breach = lambda a, b: False; wale = lambda b: .06 < b < .16 or .84 < b < .94
    shell(S, dark, 30, 16); strakes(S, 0, 0, plank, 4, gone=lambda a, b: breach(a, b) or wale(b) or b < .03, girth=4.3, length=6.0); strakes(S, 0, 0, M('paint', army), 8, gone=lambda a, b: breach(a, b) or not wale(b), girth=4.3, length=6.0, thick=.09)
    for b in (.0, 1.0): tube([tuple(Vector(S(a / 12, b)) + Vector((0, 0, .04))) for a in range(13)], .06, wood)
    tube([tuple(Vector(S(a, .5)) + Vector((.05, 0, 0))) for a in (.86, .93, .98, 1.0)] + [(3.95, .15, 2.55)], .1, wood, .08)
    zd = 1.42; deck(-1.6, 2.6, -.95, 1.2, zd, plank, 3); deck(2.55, 3.25, -.45, .75, zd + .22, plank, 5)
    for k in range(6):  # ribs of the beast the ship was braced with
        x = -.75 + k * .66; q = 1.3 * (1 if k < 4 else 1 - (k - 3) * .16); hh = 1.0 + .2 * math.sin(k * 1.3)
        for t in (-1, 1): tube([(x, .15 + t * q, 1.45), (x - .02, .15 + t * q * 1.12, 1.45 + hh * .6), (x + .06, .15 + t * q * .78, 1.45 + hh * 1.2), (x + .16, .15 + t * q * .3, 1.45 + hh * 1.45)], .1, bone, .03)
    # Deck: engine under a slatted hatch, capstan, guns run out.
    box((.95, .75, .3), (.25, .2, zd + .04), dark, bevel=.03); box((.7, .5, .02), (.25, .2, zd + .34), heat('hatch', '#120605', '#b83203', '#ffa84a', 1.0, 5), bevel=0); [box((.06, .62, .05), (-.05 + k * .15, .2, zd + .35), iron, bevel=.01) for k in range(5)]; chimney(.17, .15, 1.0, (.98, .45, zd), iron, dark, 3, False, True, 1, brass)
    lathe_(((.24, 0), (.17, .1), (.14, .3), (.2, .42), (.2, .5), (0, .52)), (2.35, .1, zd), wood, seg=12); [tube([(2.35, .1, zd + .4), (2.35 + .5 * math.cos(a), .1 + .5 * math.sin(a), zd + .43)], .026, wood) for a in (.3, 1.35, 2.4, 3.45, 4.5, 5.55)]
    for x in (-.35, .55, 1.45): cyl(.1, .075, .75, (x, -.75, zd + .22), iron, (math.pi / 2, 0, 0), 12); ring(.09, .025, (x, -1.45, zd + .22), brass, (math.pi / 2, 0, 0)); box((.22, .4, .16), (x, -.9, zd + .03), wood, bevel=.02)
    # Stern keep.
    house(-2.55, .1, 2.0, 2.9, 2.35, st, mo, 3, front=[(1.0, .02, .72, 1.1)], left=[(.8, 1.1, .4, .9), (1.9, 1.1, .4, .9)]); q = 1.06; coping([(-2.55 - q, 1.6, 2.35), (-2.55 - q, -1.42, 2.35), (-2.55 + q, -1.42, 2.35), (-2.55 + q, 1.6, 2.35)], st, 4, .26, .13)
    gable(3.0, 1.12, 1.25, (-2.55, .15, 2.46), sl, dark, 5, math.pi / 2, .07, .08, st)
    lit(.66, 1.05, (-2.55, -1.4, .06), 0, M('lamp'), st, deep=.2, door=True); [lit(.3, .72, (-2.55 + x, -1.36, 1.42), 0, None, st) for x in (-.52, 0, .52)]; [box((1.15 - k * .16, .26, .1), (-2.55, -1.95 + k * .17, .02 + k * .09), st, bevel=.02) for k in range(3)]
    ring(.3, .055, (-2.55, -1.43, 2.95), st, (math.pi / 2, 0, 0)); cyl(.29, .29, .03, (-2.55, -1.36, 2.95), M('window'), (math.pi / 2, 0, 0), 18); [box((.03, .03, .56), (-2.55 + .28 * math.sin(a), -1.42, 2.95 - .28 * math.cos(a)), dark, (0, -a, 0), 0) for a in (0, 1.05, 2.09)]
    drum(.62, .5, 3.0, (-3.42, -1.45, 0), st, mo, 9, [(-1.35, 1.7, .26, .62), (-1.35, .5, .26, .62)], flare=lambda f: .62 - .12 * min(1, f * 1.6) + .1 * max(0, f - .86) / .14); lit(.24, .58, (-3.42 + .53 * math.cos(-1.35), -1.45 + .53 * math.sin(-1.35), 1.74), .22, None, st, deep=.08); lit(.24, .58, (-3.42 + .58 * math.cos(-1.35), -1.45 + .58 * math.sin(-1.35), .54), .22, None, st, deep=.08)
    spire2(1.36, 1.75, (-3.42, -1.45, 3.0), sl, dark, None, 11, 9, .05, curve=.1); finial((-3.42, -1.45, 4.65), .8)
    square_tower(-1.72, -1.4, .82, 2.55, 21, front=[(.41, 1.5, .28, .66), (.41, .45, .28, .66)], right=[(.41, 1.6, .26, .6)], roof=1.6); [lit(.26, .6, (-1.72, -1.83, z), 0, None, st, deep=.08) for z in (1.52, .47)]; lit(.24, .55, (-1.29, -1.4, 1.62), math.pi / 2, None, st, deep=.08)
    square_tower(-2.75, .75, 1.2, 4.1, 31, front=[(.6, 3.1, .36, .8)], right=[(.6, 3.1, .36, .8)], roof=2.1); lit(.34, .74, (-2.75, .13, 3.12), 0, None, st); lit(.34, .74, (-2.13, .75, 3.12), math.pi / 2, None, st)
    for x, sd in ((-2.98, 5), (-2.12, 6)): banner(.4, 1.2, (x, -1.47, 2.2), M('cloth', army), 0, sd)
    # Masts and sails, rigging, crow's nest.
    for x, h, w, hs, sd in ((-.15, 4.9, 2.5, 1.75, 1), (1.85, 4.3, 2.1, 1.5, 2)):
        cyl(.12, .06, h - zd, (x, .15, zd), wood, seg=10); yaw = math.pi / 2 - .95; dx, dy = math.cos(yaw), math.sin(yaw); zt = h - .35; tube([(x - dx * w * .56, .15 - dy * w * .56, zt + .06), (x, .15, zt), (x + dx * w * .56, .15 + dy * w * .56, zt - .08)], .055, wood); cloth(w, hs, (x + .06, .1, zt - .02), M('cloth', army), yaw, .42, .06 if rich else .5, sd, 4, holes=.0 if rich else .03); pale = MATS.get('emblem') or surf('emblem', ['#b5a486', '#9c8b6c'], 0, .95, .2, dust=0, grime=.4, bump=.3); em = inner(1, (x + .06, .1, zt - .02 - hs * .46)); em.rotation_euler.z = yaw; ring(hs * .22, .035, (0, -.5, 0), pale, (math.pi / 2, 0, 0)); tube([(0, -.51, hs * .36), (0, -.51, -hs * .34)], .028, pale); kit._parent = g
        for y in (-1.05, 1.35): [tube([(x, .15, h - .25), (x + d, y, zd + .25)], .014, MATS['rope']) for d in (-.3, .05, .4)]
        lathe_(((.12, 0), (.26, .04), (.3, .26), (.27, .27), (.22, .06)), (x, .15, h - .75), wood, seg=12); finial((x, .15, h - .1), .6)
    tube([(1.85, .15, 3.9), (3.95, .15, 2.6)], .014, MATS['rope']); tube([(-.15, .15, 4.5), (1.85, .15, 3.9)], .014, MATS['rope'])
    # Bow: the beast's skull, an anchor on its chain.
    leviathan((3.55, .15, 2.42), .5, -.35, .1, .03); links([(3.3, -.55, 1.75), (3.25, -.95, 1.1), (3.15, -1.2, .35)], iron, .075, .024); a = inner(.7, (3.05, -1.45, .1)); a.rotation_euler = (1.2, .3, .5); cyl(.05, .05, 1.0, (0, 0, 0), iron, seg=8); tube([(-.42, 0, .3), (-.3, 0, .05), (0, 0, -.05), (.3, 0, .05), (.42, 0, .3)], .065, iron, .05); box((.6, .06, .06), (0, 0, .85), iron); ring(.1, .03, (0, 0, 1.08), iron, (math.pi / 2, 0, 0)); kit._parent = g
    # Yard: gangway, crates, salvage, a stove in the lee of the hull.
    ga = inner(1, (.1, -1.35, .02)); ga.rotation_euler = (0, 0, 0); [box((.42, .16, .05), (-.0, -.95 + k * .155, .05 + k * .16), plank, (.78, 0, r.uniform(-.05, .05)), .01) for k in range(8)]; kit._parent = g; [tube([(x, -2.35, .05), (x, -1.15, 1.35)], .035, wood) for x in (-.14, .34)]
    for x, y, s_, yw in ((1.2, -1.75, .46, .3), (1.62, -1.95, .36, .9), (1.35, -1.78, .3, 1.2)): crate((x, y, .02 if s_ != .3 else .34), s_, yw)
    [barrel((x, y, .02), .16, .4) for x, y in ((.78, -1.75), (.62, -2.05), (2.15, -1.72))]; coil((2.35, -2.1, .02), .2, .04, MATS['rope']); pile((3.3, 1.75, 0), .5, .35, MATS['masonry'], 5, (.08, .2), 50); lantern((3.9, .15, 1.55), 1.3); [lantern((x, -1.62, 1.05), 1.0) for x in (-3.0, -2.1)]; pile((-1.1, 2.05, 0), .5, .3, plank, 7, (.1, .22), 40)
    return g


def dortoir(loc, rot=0, army='red'):
    """Barracks: a hull capsized on a low wall. Bow and rudder show; the keel is the ridge."""
    g = group('dortoir', loc, rot); paving(6, 4, MATS['flags'], 4); dirt(6, 4, 4); iron, dark, bone, brass, wood = (M(k) for k in ('iron', 'dark', 'bone', 'brass', 'timber')); plank, st, mo, sl = (MATS[k] for k in ('plank', 'masonry', 'mortar', 'slates')); rich = army == 'teal'; r = random.Random(6)
    e = inner(1, (-.05, .3, 0)); e.rotation_euler.z = -.2; W0 = -2.3; W1 = 1.55; hy = 1.05
    wall((W0, -hy), (W1, -hy), .72, st, mo, 5, [(.75, .2, .34, .5), (3.15, .2, .34, .5)]); wall((W1, -hy), (2.35, -.35), .72, st, mo, 6); wall((W0, hy), (W0, -hy), .72, st, mo, 7); box((W1 - W0 - .1, hy * 2 - .1, .7), ((W0 + W1) / 2, 0, 0), mo, bevel=0); coping([(W0 - .05, -hy - .04, .7), (W1, -hy - .04, .7), (2.42, -.35, .7)], st, 8, .26, .1)
    S = ship(-2.55, 5.3, 2.75, 1.62, .78, 0, .42, .82, True, .52, 2.2); hole = lambda a, b: not rich and (.63 < a < .77 and .22 + .06 * math.sin(a * 60) < b < .40 + .04 * math.sin(a * 80)); wale = lambda b: .05 < b < .13 or .87 < b < .95
    shell(S, dark, 30, 16); strakes(S, 0, 0, plank, 9, gone=lambda a, b: hole(a, b) or wale(b), girth=4.4, length=5.3, long=(1.1, 2.1), warp=.03); strakes(S, 0, 0, M('paint', army), 3, gone=lambda a, b: not wale(b), girth=4.4, length=5.3, thick=.1)
    keel = [tuple(Vector(S(a / 14, .5)) + Vector((0, 0, .08))) for a in range(15)]
    for p, q in zip(keel, keel[1:]): c = (Vector(p) + Vector(q)) / 2; l = (Vector(q) - Vector(p)).length; box((l * 1.05, .15, .17), tuple(c - Vector((0, 0, .05))), wood, (0, -math.asin(max(-1, min(1, (q[2] - p[2]) / l))), 0), .02)
    tube([tuple(Vector(S(a, .5)) + Vector((.04, 0, .1))) for a in (.93, .97, 1.0)] + [(2.95, 0, .55), (3.02, 0, .2)], .1, wood, .08)  # stem post reaching the ground
    tr = [S(0, b / 16) for b in range(17)]; bm = bmesh.new(); bm.faces.new([bm.verts.new(Vector(p) + Vector((-.02, 0, 0))) for p in tr]); finish(bm, plank); box((.09, .62, .95), (-2.68, 0, 1.55), wood, (0, .12, 0), .03); [box((.14, .7, .07), (-2.66, 0, z), iron, bevel=.01) for z in (1.75, 2.2)]  # transom, rudder
    for a in (.06, .24, .42, .8, .92): tube([tuple(Vector(S(a, b / 14)) + Vector((0, 0, .06)) + Vector((0, -.06 * math.cos(math.pi * b / 14), 0))) for b in range(15)], .042, iron)
    if not rich:
        [tube([tuple(Vector(S(a, b)) + Vector((0, -.04, .05))) for b in (.18, .26, .34, .46)], .045, wood) for a in (.65, .69, .73, .77)]
        for a in (.12, .3, .48, .66, .84): p = Vector(S(a, .5)); tube([tuple(p), tuple(p + Vector((-.02, 0, .3))), tuple(p + Vector((-.14, 0, .55)))], .07, bone, .01)
    # Porch: a lit door under its own slated gable, driven into the flank.
    px = -.35; [wall((px + a, -1.85), (px + b, -1.85), 1.25, st, mo, 12 + k, [(.45 if a < 0 else 0, .02, .62, 1.0)] if k == 0 else ()) for k, (a, b) in enumerate(((-.45, .45),))]; wall((px - .45, -.9), (px - .45, -1.85), 1.25, st, mo, 14); wall((px + .45, -1.85), (px + .45, -.9), 1.25, st, mo, 15); box((.84, .9, 1.25), (px, -1.4, 0), mo, bevel=0)
    gable(1.25, .66, .72, (px, -1.42, 1.22), sl, dark, 16, math.pi / 2, .06, .03, st); lit(.56, .95, (px, -1.86, .05), 0, M('lamp'), st, deep=.16, door=True); [box((.9 - k * .14, .2, .09), (px, -2.12 + k * .13, .01 + k * .07), st, bevel=.02) for k in range(2)]
    [lit(.3, .44, (x, -1.05, .22), 0, None, st, deep=.12, arch=False) for x in (W0 + .75, W0 + 3.15)]; [lantern((px + t * .56, -1.98, .86), 1.0) for t in (-1, 1)]; leviathan((px, -1.95, 1.62), .22, -math.pi / 2, .2, .03, teeth=False, eyes=False, jaw=False)
    chimney(.13, .12, .85, (-1.55, .35, 2.1), iron, dark, 2, False, True, 1, brass); kit._parent = g
    # Yard of a garrison: banners, weapon rack, drill post, washing, a ship's boat.
    for x, y, sd in ((-2.6, -1.5, 1), (1.5, -1.75, 2)): cyl(.055, .04, 2.5, (x, y, 0), wood, seg=8); banner(.55, 1.3, (x, y - .05, 2.3), M('cloth', army), .0, sd); finial((x, y, 2.4), .65)
    [tube([(.55 + k * .13, -1.72, .03), (.6 + k * .13, -1.5, 1.05 + .1 * (k % 3))], .022, wood) for k in range(5)]; tube([(.45, -1.58, .62), (1.2, -1.58, .62)], .03, wood); [cyl(.05, 0, .2, (.61 + k * .13, -1.5, 1.05 + .1 * (k % 3)), iron, seg=5, bevel=0) for k in range(5)]
    Q = ship(1.95, 1.0, .5, .3, .16, -1.35, .12); strakes(Q, 0, 0, plank, 2, .1, (.6, 1.0), .03, girth=.8, length=1.0); [box((.05, .42, .03), (x, -1.35, .4), wood, bevel=.01) for x in (2.2, 2.5)]
    barrel((-1.55, -1.55, .02), .16, .4); barrel((-1.25, -1.72, .02), .15, .36); crate((-2.05, -1.65, .02), .4, .4); coil((.05 + .5, -2.0 + .12, .02), .17, .035, MATS['rope']); pile((2.55, 1.2, 0), .35, .25, MATS['masonry'], 3, (.07, .17), 40)
    return g


def phare(loc, rot=0, army='red'):
    """Lighthouse tower: laid stone, limewashed bands, a timber gallery, a caged fire behind brass."""
    g = group('phare', loc, rot); paving(2, 2, MATS['flags'], 5); dirt(2, 2, 5); iron, dark, bone, brass, wood = (M(k) for k in ('iron', 'dark', 'bone', 'brass', 'timber')); st, mo, sl = (MATS[k] for k in ('masonry', 'mortar', 'slates')); rich = army == 'teal'; r = random.Random(7)
    lime = surf('lime' + army, ['#8f2226', '#a83430', '#7a1b20'] if not rich else ['#1d6f6b', '#2a857d', '#155a57'], 0, .85, .8, '#b9a79a', .7, .035, streak=.6, streak_col='#33201d', dust=.25, bump=.5); R = lambda f: .8 - .36 * f ** .8 + .1 * max(0, .12 - f) / .12
    H = 3.35; drum(.8, .44, H, (0, 0, .05), st, mo, 3, [(-1.57, .06, .5, .95), (-.7, 1.9, .2, .45), (-2.3, 1.2, .2, .45)], flare=R)
    for z0, z1 in ((1.15, 1.72), (2.35, 2.9)):  # army bands: a painted skin over the courses
        q = lambda f, z0=z0, z1=z1: R((z0 + (z1 - z0) * f) / H) + .035; drum(1, 1, z1 - z0, (0, 0, .05 + z0), lime, mo, int(z0 * 10), [(-.7, 1.9 - z0, .2, .45), (-2.3, 1.2 - z0, .2, .45)], flare=q, chip=.12)
    for a, z in ((-.7, 1.95), (-2.3, 1.25)): rr = R(z / H) + .02; lit(.17, .4, (rr * math.cos(a), rr * math.sin(a), z), a + math.pi / 2, None, st, deep=.08)
    lit(.44, .85, (0, -.84, .1), 0, M('lamp'), st, deep=.12, door=True); [box((.7 - k * .12, .18, .08), (0, -1.0 + k * .1 + .02, .0 + k * .06), st, bevel=.015) for k in range(2)]
    for k in range(5): a = .35 + k * .95; c, s = math.cos(a), math.sin(a); tube([(.98 * c, .98 * s, 0), (.9 * c, .9 * s, .75), (.62 * c, .62 * s, 1.35)], .1, bone if not rich else st, .03)
    # Gallery on brackets.
    zt = H + .05
    for k in range(12): a = k * math.pi / 6; c, s = math.cos(a), math.sin(a); tube([(.42 * c, .42 * s, zt - .45), (.62 * c, .62 * s, zt - .16), (.82 * c, .82 * s, zt - .03)], .04, wood)
    cyl(.86, .86, .06, (0, 0, zt - .03), dark, seg=24); bm = bmesh.new(); n = 26
    for k in range(n): a0, a1 = 2 * math.pi * k / n + .015, 2 * math.pi * (k + 1) / n - .015; zz = zt + .05 + r.uniform(-.012, .012); v = [bm.verts.new((q * math.cos(a), q * math.sin(a), z)) for z in (zz - .04, zz) for q, a in ((.4, a0), (.9 + r.uniform(-.03, .03), a0), (.9 + r.uniform(-.03, .03), a1), (.4, a1))]; [bm.faces.new([v[i] for i in f]) for f in ((4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6))]
    finish(bm, MATS['plank']); [cyl(.02, .02, .34, (.84 * math.cos(k * math.pi / 7), .84 * math.sin(k * math.pi / 7), zt + .04), brass, seg=6, bevel=0) for k in range(14)]; ring(.84, .024, (0, 0, zt + .38), brass); ring(.84, .014, (0, 0, zt + .22), brass)
    # Lantern room: fire basket, tall glass bars, storm roof.
    cyl(.4, .4, .12, (0, 0, zt + .05), iron, seg=16); lathe_(((.1, 0), (.24, .1), (.27, .2)), (0, 0, zt + .17), iron, seg=12); pile((0, 0, zt + .3), .22, .16, heat('coals', strength=1.6), 3, (.06, .1), 30, 1); flame((0, 0, zt + .32), 1.15, 5)
    for k in range(8): a = (k + .5) * math.pi / 4; box((.05, .04, .93), (.42 * math.cos(a), .42 * math.sin(a), zt + .12), brass, (0, 0, a), .008)
    [ring(.43, .025, (0, 0, zt + z), brass) for z in (.2, .55)]; ring(.45, .05, (0, 0, zt + 1.05), dark); spire2(.98, .9, (0, 0, zt + 1.05), sl, dark, brass if rich else dark, 6, 8, .04, curve=.05); finial((0, 0, zt + 1.85), .75)
    for k, a in enumerate((-2.2, -.95)): banner(.36, .95, (.93 * math.cos(a), .93 * math.sin(a), zt - .05), M('cloth', army), a + math.pi / 2, 3 + k)
    crate((.72, -.78, .02), .28, .5); barrel((-.75, -.72, .02), .13, .3); links([(-.55, -.62, 2.6), (-.72, -.8, 1.2), (-.8, -.85, .25)], iron, .05, .016)
    return g
