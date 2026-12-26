"""Second generation of models, over assets.py: laid stone, real planks, sculpted bone, and a different shipyard for each army.
Everything faces +X at rotation 0. Whatever is not redone here comes from assets.py."""
import math, random
import numpy as np
from mathutils import Vector, Matrix, noise
import kit, assets, forms
from kit import *
from assets import *
from forms import *
import pose_ossuaire as OS
from kit import M, tube, ball, ring, cyl, box, plate, group, finish

RUSTY = '#4a1d0e'


def dress(army):
    """Surfaces for this army. The Sans-Rive patch wreckage: rust, faded red, old bone. Varangue paints and polishes: copper, patina, cream."""
    assets.dress(army); rich = army == 'teal'
    for k in ('iron', 'dark', 'bone', 'bonedark', 'leather', 'robe'): MATS.pop(k, None)
    MATS.pop('brass', None); MATS.pop('window', None); MATS.pop('lamp', None); ember('lamp', '#a82c02', '#f56408', '#ffc878', 1.45, 6)
    surf('iron', ['#4a4650', '#66606a', '#565058', '#3f3c46'] if not rich else ['#5d5f68', '#70737c', '#4e515b', '#646872'], .7, .42, .55, '#d8cdbf', .8, .035, streak=.45, streak_col=RUSTY, rust=.42 if not rich else .1, dust=.35, bump=.45)
    surf('dark', ['#26232b', '#34303a', '#2d2a30'], .5, .5, .5, '#8d8590', .7, .03, rust=.25 if not rich else .05, dust=.4, bump=.35)
    if rich: surf('paint' + army, ['#093734', '#104845', '#165752', '#0c3f3e'], .2, .42, .45, '#c9b48c', .8, .04, streak=.6, streak_col='#0a2422', rust=.16, dust=.2, bump=.3)
    else: surf('paint' + army, ['#561013', '#701619', '#86211f', '#641317'], .15, .45, .7, '#8d7d78', .85, .04, streak=.5, streak_col='#2a0c0a', rust=.4, dust=.3, bump=.45)
    surf('cloth' + army, ['#560f12', '#74181a', '#8a2521'] if not rich else ['#0f5552', '#1a6f6a', '#2a8a80'], 0, .95, .15, None, grime=.6, streak=.35, streak_col='#260a0a' if not rich else '#0a2626', dust=.12, bump=.6)
    surf('bone', ['#cdb78f', '#dccba8', '#bfa57c', '#e5d8ba'], 0, .5, .35, '#fff3d6', .55, .04, grime=.8, streak=.3, streak_col='#5a3f28', dust=.1, bump=.45); surf('bonedark', ['#8f7853', '#a58c65', '#7a6444'], 0, .55, .4, '#e2d2ac', .6, .03, grime=.85, streak=.3, streak_col='#33210f', dust=.1, bump=.6)
    surf('leather', ['#4a3123', '#5c3e2b', '#3a261c'], 0, .6, .6, '#8f6b4d', .6, .02, dust=.3, bump=.4); surf('robe', ['#7d6857', '#94806c', '#6a5647'], 0, .95, .3, None, grime=.7, streak=.3, dust=.25, bump=.6)
    surf('brass', ['#93733a', '#a88a50', '#7a5c2a'], .95, .34, .3, '#ffe9b8', .8, .025, grime=.85, patina='#3f8f7f' if not rich else None, dust=.05, bump=.2); surf('copper', ['#8d4a2c', '#a5603a', '#74391f'], .85, .36, .6, '#f0b58a', .75, .03, patina='#3c8878', streak=.4, streak_col='#4fa08e', dust=.1, bump=.25)
    surf('plank', ['#6b4a34', '#8a684b', '#a88d70', '#50372a', '#7f5437', '#937a62', '#b39c82', '#604535'] if not rich else ['#6e3f28', '#84502f', '#5f3522', '#94603a', '#7a4a30'], 0, .8 if not rich else .5, .9, '#cdae8a', .5, .02, streak=.3, grain=(1.6, 24, 24), dust=.35 if not rich else .1, bump=.55)
    surf('masonry', ['#7c6c68', '#968479', '#a99686', '#6b5e60', '#8d7468', '#b8a594', '#847a80'] if not rich else ['#8f8d90', '#a5a19e', '#b8b0a6', '#7d7d86', '#c4bbb0'], 0, .88, .85, '#e0cfbd', .55, .03, streak=.45, streak_col='#2b2024', dust=.35, bump=.5)
    MATS.pop('timber', None); surf('timber', ['#5d412f', '#7a5a40', '#94775b', '#4a3428'] if not rich else ['#5f3622', '#7a4a2c', '#4f2c1c'], 0, .8 if not rich else .5, .8, '#c2a27e', .5, .025, streak=.5, streak_col='#23150f', dust=.25, bump=.55)
    surf('mortar', ['#3d3335', '#4e4240'], 0, .95, .2, dust=.2); surf('slates', ['#2f2e42', '#48455d', '#3d3546', '#565066', '#2c3844', '#403d54', '#4c3f48'], .05, .5, .95, '#a9a3b8', .5, .015, streak=.2, dust=.4, bump=.3) if not rich else surf('slates', ['#4f3022', '#6b402a', '#40281f', '#7a4c33', '#5b3b30'], .45, .42, .85, '#d39a74', .5, .015, patina='#3f8b7a', dust=.12, bump=.25)
    surf('flags', ['#54463f', '#66564b', '#756355', '#5d4e49', '#4a3e3e'], 0, .92, .85, '#a8937f', .5, .03, dust=.55, bump=.6); surf('cream', ['#cfc3ad', '#b9ab95', '#dcd2bf'], .0, .5, .5, '#8a7f74', .6, .03, streak=.35, streak_col='#4d3a2c', dust=.2, bump=.25)
    ember('window', '#3a0800', '#d13a04', '#ffb657', 1.05, 5); surf('linen', ['#9c8b74', '#b8a78d', '#857460', '#c4b59c'], 0, .95, .25, None, grime=.7, streak=.45, streak_col='#4a3728', dust=.1, bump=.5); surf('rope', ['#8a7350', '#a58d66', '#705a3c'], 0, .95, .4, dust=.1, bump=.5)


def crate(loc, s=.4, yaw=.2):
    """Packing case: boards with gaps, corner battens, a strap."""
    out = kit._parent; inner(1, loc).rotation_euler.z = yaw; h = s * .72; d = s * .82; pl = MATS['plank']; box((s * .94, d * .94, h * .96), (0, 0, 0), M('dark'), bevel=0); n = 3
    for k in range(n): z = h * k / n; [box((s, .025, h / n * .9), (0, t * d * .48, z), pl, bevel=.006) for t in (-1, 1)]; [box((.025, d, h / n * .9), (t * s * .48, 0, z), pl, bevel=.006) for t in (-1, 1)]; box((s, d / n * .92, .025), (0, d * ((k + .5) / n - .5), h * .97), pl, bevel=.006)
    [box((s * .12, .03, h * 1.03), (a * s * .45, b * d * .52, 0), M('timber'), bevel=.006) for a in (-1, 1) for b in (-1, 1)]; [box((s * .1, d * 1.06, .03), (a * s * .45, 0, h), M('timber'), bevel=.006) for a in (-1, 1)]; kit._parent = out


def barrel(loc, r=.17, h=.42):
    """Cask of separate staves with iron hoops."""
    x, y, z = loc; bm = bmesh.new(); n = 14; R = lambda f: r * (.82 + .2 * math.sin(math.pi * f))
    for k in range(n):
        a0, a1 = 2 * math.pi * (k + .05) / n, 2 * math.pi * (k + .95) / n; g = [[bm.verts.new((x + q * math.cos(a), y + q * math.sin(a), z + h * f)) for q, a in ((R(f), a0), (R(f), a1), (R(f) * .8, a1), (R(f) * .8, a0))] for f in (0, .25, .5, .75, 1)]
        for p, q in zip(g, g[1:]): [bm.faces.new((p[c], p[(c + 1) % 4], q[(c + 1) % 4], q[c])) for c in range(4)]
        bm.faces.new(g[-1])
    finish(bm, MATS['plank']); cyl(r * .74, r * .74, .01, (x, y, z + h * .92), M('timber'), seg=12, bevel=0); [ring(R(f) + .006, .016, (x, y, z + h * f), M('iron')) for f in (.14, .36, .68, .88)]


def flame(loc, s=1.0, seed=1):
    """Tongues of fire: deep orange body, a yellow heart low down, tips going dark red."""
    m = MATS.get('fire')
    if not m:
        m = bpy.data.materials.new('fire'); MATS['fire'] = m; m.use_nodes = True; n = N(m); b = next(x for x in m.node_tree.nodes if x.type == 'BSDF_PRINCIPLED'); g, tc, lw = n.new('ShaderNodeNewGeometry'), n.new('ShaderNodeTexCoord'), n.new('ShaderNodeLayerWeight'); se = n.new('ShaderNodeSeparateXYZ'); n.link(tc.outputs['Generated'], se.inputs[0]); core = n.math('MULTIPLY', n.math('SUBTRACT', 1.0, lw.outputs['Facing']), n.math('SUBTRACT', 1.05, se.outputs[2]))
        n.put(b.inputs['Emission Color'], n.mix(n.ramp(core, .45, .85), n.mix(n.ramp(core, .02, .4), c4('#8a1200'), c4('#f04802')), c4('#ffc860'))); n.put(b.inputs['Emission Strength'], n.math('ADD', .75, n.math('MULTIPLY', core, 1.1))); b.inputs['Base Color'].default_value = (0, 0, 0, 1)
    r = random.Random(seed); x, y, z = loc
    for k in range(9): a, d = r.random() * 6.28, r.random() * .17 * s; h = r.uniform(.3, .8) * s * (1.15 - d / s * 2); tube([(x + d * math.cos(a), y + d * math.sin(a), z), (x + d * 1.4 * math.cos(a), y + d * 1.3 * math.sin(a), z + h * .4), (x + d * .7 * math.cos(a) - .07 * s, y + d * .6 * math.sin(a), z + h * .75), (x + d * .4 * math.cos(a) - .16 * s, y + d * .4 * math.sin(a), z + h)], .08 * s, m, .004)


assets.crate, assets.barrel, assets.flame = crate, barrel, flame


# ---- tanks -------------------------------------------------------------------

def carene(loc, rot=0, army='red'):
    return carene_varangue(loc, rot) if army == 'teal' else carene_rive(loc, rot)


def carene_rive(loc, rot=0):
    """Sans-Rive: a capsized boat on tracks, strapped with scrap, tusks for a ram, a siege gun far too big for it."""
    g = group('carene', loc, rot); iron, dark, bone, brass, paint, wood = (M(k) for k in ('iron', 'dark', 'bone', 'brass', 'paint', 'timber')); plank = MATS['plank']; r = random.Random(3); LD.start('carene')
    for s in (-1, 1): crawler(3.0, s * .74, .5, .36, (dark, iron, brass), wheels=4, front=1.1)
    LD.at('hull', (-.1, 0, .5))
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
    LD.at('turret', (-.28, 0, 1.4))
    # Turret: a riveted boiler half, painted plates over it, and the gun.
    cyl(.6, .56, .14, (-.28, 0, 1.33), dark, seg=22); lathe_(((.54, 0), (.56, .12), (.5, .34), (.34, .47), (0, .5)), (-.28, 0, 1.44), iron, seg=12)
    loft([[(x, y, z) for x, y, z in ((-.95, -.42 * k, 1.46 + h), (.2, -.5 * k, 1.46 + h), (.34, -.2 * k, 1.46 + h), (.34, .2 * k, 1.46 + h), (.2, .5 * k, 1.46 + h), (-.95, .42 * k, 1.46 + h))] for k, h in ((1.04, 0), (1.0, .3), (.66, .5))], paint, bevel=.03)
    for s in (-1, 1): box((.62, .05, .34), (-.35, s * .5, 1.5), iron, (s * .12, 0, 0), .015); bolts((-.6, s * .55, 1.58), (-.1, s * .56, 1.58), 4, brass, .028); bolts((-.6, s * .52, 1.78), (-.1, s * .53, 1.78), 4, brass, .028)
    LD.at('gun', (-.1, 0, 1.68))
    q = (0, math.pi / 2 - .035, 0); cyl(.22, .2, .4, (.18, 0, 1.68), dark, q, 14); lathe_(((.15, 0), (.17, .25), (.135, .3), (.125, 1.0), (.115, 1.25), (.16, 1.3), (.2, 1.52), (.21, 1.56), (.13, 1.57), (.11, 1.3)), (.4, 0, 1.69), iron, q, 18); [ring(.15, .035, (x, 0, 1.69 + x * .02), m, q) for x, m in ((.75, bone), (.95, bone), (1.35, brass), (1.93, brass))]
    LD.at('turret')
    if LD.on(): LD.hatch((-.5, .12, 1.9), .27, paint)
    else: cyl(.19, .19, .1, (-.5, .14, 1.93), dark, seg=14); o = cyl(.19, .19, .04, (-.68, .14, 2.02), paint, (0, -.9, 0), 14)
    lantern((-.8, -.3, 1.8), .8); LD.at('hull')
    # Tusks and a gull-skull at the prow.
    for s in (-1, 1): tube([(1.15, s * .42, .72), (1.65, s * .5, .62), (2.05, s * .36, .78), (2.22, s * .16, 1.12)], .12, bone, .018); tube([(1.1, s * .3, .95), (1.5, s * .3, .95), (1.78, s * .2, 1.12)], .07, bone, .012); ring(.125, .03, (1.42, s * .47, .66), iron, (0, math.pi / 2, 0))
    ball(.2, (1.62, 0, .95), bone, (1.2, .9, .85), 3); tube([(1.72, 0, .93), (1.95, 0, .86), (2.06, 0, .7)], .1, bone, .02); [ball(.055, (1.74, s * .13, .99), dark, sub=2) for s in (-1, 1)]
    for s in (-.27, .27): LD.at('pipe' if s > 0 else 'pipe2', (-1.35, s, 1.0)); cyl(.085, .075, .75, (-1.35, s, 1.0), iron, (0, -.45, 0), 12); ring(.09, .028, (-1.66, s, 1.65), brass, (0, -.45, 0)); cyl(.06, .06, .02, (-1.675, s, 1.67), MATS['mortar'], (0, -.45, 0), 10)
    LD.at('load', (0, 0, .9))
    # What a crew carries.
    [cyl(.085, .085, .62, (-.95 + k * .17, -.5, .9), M('robe'), (-math.pi / 2, 0, 0), 9) for k in range(2)]; crate((-1.0, .74, .88), .34, .15); barrel((.95, .74, .87), .13, .3); coil((.62, -.76, .87), .16, .032, MATS['rope'], 3); LD.at('chain', (.8, 1.0, .9)); links([(.3, .98, .86), (.7, 1.05, .72), (1.1, 1.05, .74), (1.35, .98, .88)], iron, .055, .02)
    LD.at('mast', (-.85, .3, 1.75)); cyl(.024, .016, 1.05, (-.85, .3, 1.75), dark, seg=6, bevel=0); flag(.85, .46, (-.85, .3, 2.55), M('cloth', 'red'), 2, ang=LD.whip())
    return g


def carene_varangue(loc, rot=0):
    """Varangue: a river ironclad put on tracks. Low sloped casemate, drum turret with twin guns, tall funnel, brass ram."""
    g = group('carene', loc, rot); iron, dark, brass, paint, cream, copper = M('iron'), M('dark'), M('brass'), M('paint', 'teal'), MATS['cream'], MATS['copper']; LD.start('carene', 'teal')
    for s in (-1, 1): crawler(3.1, s * .74, .46, .33, (dark, iron, brass), wheels=5, front=1.0)
    LD.at('hull', (-.1, 0, .5))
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
    LD.at('turret', (-.05, 0, 1.3))
    cyl(.66, .66, .08, (-.05, 0, 1.28), dark, seg=28); cyl(.6, .58, .42, (-.05, 0, 1.34), paint, seg=28, bevel=.02); cyl(.62, .62, .07, (-.05, 0, 1.44), cream, seg=28); cyl(.62, .56, .07, (-.05, 0, 1.74), brass, seg=28); cyl(.5, .44, .05, (-.05, 0, 1.8), iron, seg=28)
    for k in range(14): a = k * math.pi / 7 + .2; ball(.028, (-.05 + .61 * math.cos(a), .61 * math.sin(a), 1.62), brass, sub=1)
    q = (0, math.pi / 2, 0); [box((.18, .28, .28), (.45, s * .22, 1.45), dark, bevel=.03) for s in (-1, 1)]; LD.at('gun', (.2, 0, 1.59))
    for s in (-1, 1): lathe_(((.1, 0), (.105, .3), (.08, .34), (.07, 1.15), (.095, 1.18), (.095, 1.3), (.05, 1.31)), (.52, s * .22, 1.59), iron, q, 14); ring(.09, .022, (.98, s * .22, 1.59), brass, q)
    LD.at('turret')
    if LD.on(): LD.hatch((-.02, -.1, 1.8), .27, paint)
    else: cyl(.17, .16, .16, (-.22, -.18, 1.84), paint, seg=14); lathe_(((.17, 0), (.12, .08), (0, .11)), (-.22, -.18, 2.0), brass, seg=14); box((.04, .2, .05), (-.05, -.18, 1.92), M('lamp'), bevel=0)
    LD.at('hull'); LD.at('pipe', (-1.0, 0, 1.28))
    lathe_(((.24, 0), (.2, .1), (.17, .14), (.155, .9), (.2, .96), (.2, 1.06), (.13, 1.06), (.12, .7)), (-1.0, 0, 1.28), dark, seg=18); cyl(.175, .172, .2, (-1.0, 0, 1.72), paint, seg=18, bevel=0); [ring(.18, .02, (-1.0, 0, z), brass) for z in (1.7, 1.94)]; [tube([(-1.0, 0, 2.05), (-1.35 if s else -.6, s * .4, 1.27)], .012, dark) for s in (-1, 1)]
    LD.at('hull')
    fr = lambda t, u, d=.02: Vector((1.86 - .75 * t, 0, .74 + .5 * t)).lerp(Vector((1.62 - .55 * t, .49 - .18 * t, .74 + .5 * t)), abs(u)) * 1.0  # points on the bow plates
    for s in (-1, 1):  # glacis: overlapping plates, chain, spare links
        for t0, t1 in ((.05, .46), (.5, .93)):
            for u0, u1 in ((.06, .5), (.54, .97)): q = [fr(t, u) + Vector((.022, 0, .03)) for t, u in ((t0, u0), (t0, u1), (t1, u1), (t1, u0))]; bm = bmesh.new(); bm.faces.new([bm.verts.new((p.x, p.y * s, p.z)) for p in q]); finish(bm, paint, solid=.025); [ball(.02, (p.x + .015, p.y * s, p.z + .02), brass, sub=1) for p in [q[i].lerp(q[(i + 2) % 4], .14) for i in range(4)]]
        P = [Vector((1.05 - .3 * t, s * (.98 - .372 * t), .74 + .5 * t)) for t in (.12, .88)]; Q = [Vector((1.62 - .55 * t, s * (.49 - .18 * t), .74 + .5 * t)) for t in (.12, .88)]; q = [P[0].lerp(Q[0], .08), P[0].lerp(Q[0], .92), P[1].lerp(Q[1], .92), P[1].lerp(Q[1], .08)]; off = Vector((.02, s * .03, .03)); bm = bmesh.new(); bm.faces.new([bm.verts.new(p + off) for p in q]); finish(bm, cream, solid=.02); bm = bmesh.new(); m0, m1 = q[0].lerp(q[1], .3), q[0].lerp(q[1], .7); n0, n1 = q[3].lerp(q[2], .3), q[3].lerp(q[2], .7); bm.faces.new([bm.verts.new(p + off * 2) for p in (m0, m1, n1, n0)]); finish(bm, paint, solid=.015)
        links([(1.15, s * .5, 1.27), (1.35, s * .75, .95), (1.62, s * .56, .74)], iron, .05, .018)
    LD.at('load', (0, 0, .9)); box((.36, .5, .14), (-1.35, 0, .98), M('leather'), bevel=.04); [box((.3, .1, .05), (-.55 + .32 * k, .42, 1.3), dark, bevel=.015) for k in range(2)]; box((.34, .26, .05), (.82, 0, 1.3), dark, bevel=.02); tube([(.74, -.08, 1.36), (.82, 0, 1.4), (.9, .08, 1.36)], .015, brass); lantern((1.12, 0, 1.28), .7); LD.at('mast', (-1.6, 0, .85)); cyl(.02, .016, 1.05, (-1.6, 0, .85), brass, (0, -.3, 0), 8, 0); flag(.7, .42, (-1.9, 0, 1.62), M('cloth', 'teal'), 4, .0, ang=LD.whip()); ball(.05, (-1.93, 0, 1.88), brass, sub=2)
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
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5); finish(bm, mat, loc, (0, -.16, 0), smooth=True, solid=.014); R = Matrix.Rotation(-.16, 3, 'Y'); tube([tuple(Vector(loc) + R @ p + Vector((0, 0, .004))) for p in edge + edge[:2]], .009 * size, trim)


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
        hat((-.05, 0, 1.15), 1.36, felt, surf('braid', ['#8a6d3c', '#6f5630'], .3, .5, .3, dust=.1), crown=.17); tube([(-.08, .1, 1.24), (-.2, .15, 1.42), (-.4, .14, 1.4), (-.5, .12, 1.28)], .055, uni, .015)
        box((.14, .28, .24), (-.23, 0, .58), leather, (0, -.08, 0), .04); tube([(-.02, .2, .6), (-.22, .25, .4), (-.44, .27, .3)], .024, steel, .008)
    elif red:
        greatcoat(1.28, .82, .05, .22, uni, .1, .95, 3, 6, .08, .1); lathe_(((.14, 0), (.135, .08), (.1, .17), (.05, .25), (0, .31)), (-.02, 0, 1.06), uni, (0, -.42, 0), 14, smooth=True); tube([(-.09, 0, 1.27), (-.2, 0, 1.33), (-.3, 0, 1.22)], .045, uni, .012); coil((-.24, 0, .56), .13, .03, MATS['rope'], 3)
        for k in range(5): a = -.8 + k * .4; cyl(.016, 0, .08, (.1 + .06 * math.cos(a), .16 * math.sin(a), .86), bone, (0, 2.6, a), 5, 0)
    elif not spear:
        ball(.105, (.03, 0, 1.06), belt, (.95, .9, 1.1), 3); ball(.1, (.065, 0, 1.045), dark, (.75, .85, 1.0), 2); [ball(.026, (.13, s * .042, 1.075), brass, sub=1) for s in (-1, 1)]
        cyl(.115, .14, .26, (-.005, 0, 1.12), uni, (0, -.08, 0), 14); ring(.138, .016, (-.026, 0, 1.385), brass, (0, -.08, 0)); cyl(.13, .13, .03, (-.026, 0, 1.365), felt, (0, -.08, 0), 14); ring(.142, .014, (-.006, 0, 1.15), brass, (0, -.08, 0)); box((.13, .2, .018), (.12, 0, 1.12), dark, (0, .3, 0), .006); box((.02, .09, .11), (.115, 0, 1.2), brass, (0, -.08, 0), .01); tube([(.07, 0, 1.38), (.06, 0, 1.5), (.02, 0, 1.56)], .042, belt, .02)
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


# ---- soldiers ----------------------------------------------------------------
# Seen from above at 50 pixels tall, a man is a small dark or light head, two shoulders, a weapon and two legs: each of those gets its own value.

import pose as J
import pose_veuve as V
import pose as J, pose_fossoyeuse as Q
import pose_legers as LG
import pose_lourds as LD


def cast(army):
    kit_infantry(army); red = army == 'red'
    def wool(n, t, edge=None, **k): return surf(n, t, 0, .92, .1, edge, .4, .02, grime=.75, streak=.5, streak_col='#1c0d0e' if red else '#0a2020', dust=.18, bump=.45, **k)
    if red: wool('coat0', ['#7d171a', '#98241f', '#651216'], '#cf8a74'); wool('coat1', ['#8f2c1c', '#a23a24', '#772216'], '#d09070'); wool('coat2', ['#4a1a1c', '#5c2422', '#3a1416'], '#a86f60'); wool('coat3', ['#8e2430', '#a5333a', '#701a26'], '#d08c88')
    else: wool('coat0', ['#0f5550', '#176a63', '#0b4441'], '#8cc4b8'); wool('coat1', ['#1b4a5a', '#255d6c', '#143a48'], '#8fb8c4'); wool('coat2', ['#2a7a68', '#378c78', '#1f6455'], '#a8d4c0'); wool('coat3', ['#123f3e', '#1b504c', '#0d3130'], '#7fb0a6')
    wool('shirt', ['#b7a68a', '#cbbb9f', '#9f8d72']); wool('drab', ['#5b4a3a', '#6b5846', '#4a3b2f']); wool('greywool', ['#4b4a58', '#5b5a68', '#3d3c49']); wool('night', ['#1f1c24', '#2b2731', '#17151b'], '#6d6470'); wool('chalk', ['#c9bea8', '#dad1bd', '#b3a78f']); wool('oil', ['#5f4a24', '#735a2e', '#4a391c'])
    for n, t in (('skin0', ['#b98263', '#c9916f']), ('skin1', ['#7d4f38', '#8d5c42']), ('skin2', ['#d0a283', '#ddb294']), ('hair0', ['#2a1d18', '#38271f']), ('hair1', ['#8c8078', '#a59a90']), ('hair2', ['#8a5a2a', '#a06c34'])): surf(n, t, 0, .6, .2, grime=.7, dust=.05, bump=.2)
    surf('gunmetal', ['#77757e', '#8d8b92', '#64626b'], .85, .32, .4, '#f2ece4', .8, .02, grime=.5, dust=.04, bump=.15); surf('bronze', ['#6d4a24', '#7f5a2e', '#573a1c'], .9, .4, .3, '#e8c48c', .7, .025, grime=.85, patina='#3f8f7f', dust=.08, bump=.25)


def torso(mat, wide=1.0, deep=1.0, lean=0.0, belly=0.0):
    """Trunk from hips to neck: narrow waist, broad chest, sloping shoulders."""
    rows = []
    for z, rx, ry in ((.52, .11, .145), (.6, .122, .155), (.7, .108 + belly, .135 + belly * .6), (.82, .132 + belly * .5, .18), (.92, .13, .205), (.985, .095, .16), (1.03, .06, .075)):
        rows.append([(lean * max(0, z - .55) + belly * (.5 if .55 < z < .9 else 0) + rx * deep * math.cos(a) * (1 if abs(math.cos(a)) < .9 else .96), ry * wide * math.sin(a), z) for a in [2 * math.pi * k / 20 for k in range(20)]])
    return loft(rows, mat, smooth=True)


def stride(step, w, cloth, boots, wide=1.0, high=.3, stance=.11):
    """Legs for what the soldier is doing, bent at the knee, heavy boots. Leaves a pelvis as parent: whatever comes next leans, bobs and turns with it."""
    if kit.POSE.get('new'): return J.legs(cloth, boots, wide, high, stance)
    P = kit.POSE; mode, k, f = P['mode'], P['k'], P['f']; A = P.get('A', .28); feet = {}; sway = roll = yaw = 0.0; lean = 0.0; bob = -.01; tau = 2 * math.pi
    for s in (-1, 1):
        if mode == 'walk':
            t = (f + (0 if s < 0 else .5)) % 1; x, up = gait(t); pitch = -.32 * max(0, 1 - t / .09) if t < .5 else 0; heel = max(0, (t - .34) / .16) if t < .5 else max(0, 1 - (t - .5) / .22); pitch += .75 * heel; pitch -= .4 * max(0, (t - .8) / .2); feet[s] = (A * x, .08 + .19 * up + .055 * heel, pitch)
        elif mode == 'tir': feet[s] = ((.19, .08, 0) if s > 0 else (-.21, .1, .3))
        elif mode == 'chute': feet[s] = ((.16, .08, -.2) if s > 0 else (-.12, .1, .5)) if k == 0 else ((.05, .1, .4) if s > 0 else (-.2, .12, .9))
        else: feet[s] = ((.07, .08, 0) if s > 0 else (-.05, .08, 0))
    if mode == 'walk': bob = -.03 - .034 * math.cos(2 * tau * (f - .05)); sway = -.034 * math.sin(tau * f) * wide; roll = .05 * math.sin(tau * f); yaw = -.2 * math.cos(tau * f); lean = .07
    elif mode == 'tir': bob = -.055; pole = P.get('pole'); lean = ((.08, -.17, -.04) if not pole else (-.12, .3, .16))[k]; yaw = ((0, .07, .02) if not pole else (.35, -.25, -.1))[k]
    elif mode == 'chute': bob = (-.05, -.22, -.3)[k]
    elif mode == 'repos': sway = (.0, .035)[k]; roll = (0, -.05)[k]; yaw = (.05, .42)[k]; bob = (-.008, -.018)[k]
    for s in (-1, 1):
        x, z, pitch = feet[s]; y = s * (stance + .015) * wide; hip = Vector((0, s * .075 * wide + sway * .8, .57 + bob)); foot = Vector((x - .02, y, z)); d = foot - hip; L = min(d.length, .526); u = d.normalized(); foot = hip + u * L; fw = Vector((1, 0, 0)); n = (fw - u * fw.dot(u)).normalized(); knee = hip + u * L * .5 + n * math.sqrt(max(0, .264 ** 2 - (L * .5) ** 2)) + Vector((0, s * .012, 0))
        tube([tuple(hip), tuple(hip.lerp(knee, .5)), tuple(knee)], .088 * wide, cloth, .07); ball(.07, tuple(knee), cloth, sub=2); tube([tuple(knee), tuple(knee.lerp(foot, .5)), tuple(foot)], .07, cloth, .055)
        c = foot.lerp(knee, min(.95, high / .3 * .8)); tube([tuple(foot), tuple(foot.lerp(c, .5)), tuple(c)], .062, boots, .078); ring(.074, .014, tuple(c), boots); e = Vector((.055 * math.cos(pitch), 0, -.055 * math.sin(pitch))) + Vector((0, 0, -.075 * math.cos(pitch))); box((.24, .115, .085), tuple(foot + e), boots, (0, pitch, s * .16), .035)
    inner(1, (0, sway, .57 + bob)).rotation_euler = (roll, lean, yaw); inner(1, (0, 0, -.57))


def carry(kind, P, yaw, pitch):
    """Moves a weapon with the body: rocking on the march, levelled to fire, lowered at rest."""
    if kit.POSE.get('s'): return J.carried(P, yaw, pitch)
    Q = kit.POSE; mode, k = Q['mode'], Q['k']; x, y, z = P; pole = kind in ('harpon', 'lance')
    if mode == 'walk': return (x + .025 * kit.wave(.1), y, z + .028 * kit.wave(.1, 2)), yaw + .15 * kit.wave(.25), pitch + .07 * kit.wave(.2, 2)
    if mode == 'tir': return (((-.12, -.25, 1.0), -.32, .0), ((.34, -.2, .97), .24, .2), ((.16, -.22, .92), .1, .13))[k] if pole else (((.17, -.12, .97), .02, -.07), ((.09, -.13, 1.0), -.05, .36), ((.15, -.12, .96), .0, .1))[k]
    if mode == 'repos': return ((.13, -.25, .72), 0, 1.38) if pole else (((x, -.16, .68), .5, -.55), ((x, -.15, .72), .42, -.42))[k]
    if mode == 'chute': return (((.12, -.26, .86), -.5, .7), ((.2, -.34, .62), -.9, .2), ((.25, -.38, .5), -1.1, -.2))[k]
    return P, yaw, pitch


def hold(sh, hand, coat_, cuff, glove, w=.062, drop=.1, out=.08, bare=None):
    """Arm from shoulder to hand, elbow down and outwards."""
    a, h = Vector(sh), Vector(hand); s = 1 if a.y > 0 else -1; mid = a.lerp(h, .5); gap = max(0.0, .36 - (h - a).length); el = mid + Vector((-.05, s * (out + gap * .5), -drop - gap * .4)); S = kit.POSE.get('s'); up = kit._parent
    if S:
        kit._parent = kit.POSE['chest']; way = S['left'] if s > 0 else S['right']; h = Vector(way if way and way != 'rod' else hand); el, h = J.arm(a, h); hand = tuple(h)
    ball(w * 1.32, sh, coat_, (1.05, 1, .92), 2); tube([tuple(a), tuple(a.lerp(el, .5)), tuple(el)], w * 1.12, coat_, w * .9); ball(w * .92, tuple(el), coat_, sub=2); tube([tuple(el), tuple(el.lerp(h, .5)), tuple(h)], w * .88, bare or coat_, w * .66); [ring(w * r, w * .16, tuple(a.lerp(el, f)), coat_, tuple((el - a).to_track_quat('Z', 'Y').to_euler())) for f, r in ((.55, 1.0), (.85, .92))]
    d = (h - el).normalized(); c = h - d * .085
    if cuff: tube([tuple(c - d * .035), tuple(c), tuple(c + d * .035)], w * 1.0, cuff, w * 1.12)
    ball(w * 1.0, hand, glove, (1, 1, 1), 2)
    if S and s > 0 and S.get('flask') is not None: J.flask(h, S['flask'])
    kit._parent = up


def along(P, yaw, pitch):
    """Points beside a weapon held at P: at(forward, side, up)."""
    R = Matrix.Rotation(yaw, 3, 'Z') @ Matrix.Rotation(-pitch, 3, 'Y'); P = Vector(P)
    return (lambda x, y=0.0, z=0.0: tuple(P + R @ Vector((x, y, z)))), tuple((R @ Matrix.Rotation(math.pi / 2, 3, 'Y')).to_euler())


def weapon(kind, P, yaw, pitch):
    """Weapon whose trigger is at P. Returns the two hands."""
    if (kit.POSE.get('s') or {}).get('gone'): return kit.POSE['s']['right'], kit.POSE['s']['left']
    where = kit.POSE.get('s') and kit.POSE['root' if kit.POSE['s'].get('drop') else 'chest']
    if where and kit._parent != where:
        up = kit._parent; kit._parent = where; old = set(where.children); r = weapon(kind, P, yaw, pitch); kit._parent = up; J.grasp(r[0]); kit.POSE['weapon'] = [o for o in where.children if o not in old]; return r
    P, yaw, pitch = carry(kind, P, yaw, pitch); at, q = along(P, yaw, pitch); S = kit.POSE.get('s') or {}; g1, g2 = S.get('grip', -.02), S.get('grip_left', .26 if kind == 'tromblon' else .32)
    if S.get('rod') is not None: z = .66 + S['rod']; tube([at(z - .5), at(z - .2), at(z + .1)], .016, MATS['bronze'], .016); S['right'] = at(z)
    wood, steel, brass, dark = M('timber'), MATS['gunmetal'], MATS['bronze'], M('dark')
    if kind == 'tromblon':
        tube([at(-.3, 0, -.07), at(-.16, 0, -.045), at(-.02)], .05, wood, .035); tube([at(-.02), at(.14), at(.3)], .042, wood, .034); lathe_(((.036, 0), (.034, .3), (.042, .4), (.07, .5), (.11, .57), (.112, .59), (.08, .57), (.034, .42)), at(.1, 0, .035), brass, q, 14, smooth=True); box((.1, .03, .06), at(.02, -.035, .04), steel, bevel=.01); [ring(.045, .012, at(x, 0, .02), brass, q) for x in (.16, .3)]; return at(g1, 0, -.03), at(g2, 0, -.02)
    if kind == 'fusil':
        tube([at(-.34, 0, -.07), at(-.18, 0, -.045), at(-.02)], .046, wood, .032); tube([at(-.02), at(.25), at(.52)], .036, wood, .027); cyl(.026, .022, .86, at(.0, 0, .03), steel, q, 8, 0); [ring(.036, .011, at(x, 0, .015), brass, q) for x in (.2, .42)]; box((.1, .03, .055), at(.02, -.032, .035), steel, bevel=.01); plate([(-.022, 0), (.022, 0), (.018, .24), (0, .34)], .016, at(.84, 0, .02), steel, q, 0); return at(g1, 0, -.03), at(g2, 0, -.02)
    if kind == 'harpon':
        cyl(.03, .03, 1.62, at(-.62), wood, q, 8, 0); plate([(-.03, 0), (.03, 0), (.12, .1), (.05, .16), (0, .4), (-.05, .16), (-.12, .1)], .035, at(.96), M('bone'), q, .01); ring(.045, .022, at(.94), MATS['rope'], q); ring(.042, .02, at(.86), MATS['rope'], q); return at(-.02), at(.4)
    cyl(.034, .034, 1.5, at(-.55), steel, q, 8, 0); plate([(-.03, 0), (.03, 0), (.07, .08), (0, .44), (-.07, .08)], .04, at(.92), steel, q, .01); [tube([at(1.0), at(.98, s * .09), at(1.12, s * .12)], .018, steel, .006) for s in (-1, 1)]; ring(.05, .02, at(.9), brass, q); cyl(.05, .05, .22, at(.55), M('dark'), q, 10, .01); return at(-.02), at(.4)


def head(p, skin, hair=None, beard=None, size=1.0):
    """Head with brow, nose and jaw, a little larger than life."""
    x, y, z = p; ball(.1 * size, (x, y, z + .02), skin, (.98, .88, 1.1), 3); ball(.066 * size, (x + .035, y, z - .045), skin, (1, .95, .9), 2); ball(.022, (x + .1 * size, y, z), skin, (1, .8, 1.3), 1)
    for s in (-1, 1): ball(.02, (x + .083 * size, y + s * .038, z + .022), M('dark'), (.7, 1, .8), 1)
    if hair: ball(.108 * size, (x - .022, y, z + .042), hair, (.95, .95, 1.02), 3)
    if beard: ball(.075 * size, (x + .05, y, z - .075), beard, (.9, 1, 1.2), 2)


def tricorne(p, mat, trim, size=1.0, tilt=-.12):
    """Small cocked hat: a crown and three low turned-up flaps, dark all over."""
    x, y, z = p; lathe_(((.1, 0), (.098, .05), (.08, .1), (.045, .125), (0, .13)), p, mat, (0, tilt, 0), 18, smooth=True)
    A, rows = 30, []; bm = bmesh.new()
    for j in range(5):
        rows.append([])
        for i in range(A): t = 2 * math.pi * i / A; k = j / 4; tri = 1 + .2 * k * math.cos(3 * t); r = (.092 + .085 * k ** .8) * tri * size; rows[-1].append(bm.verts.new((r * math.cos(t) * (1 - .1 * k), r * math.sin(t), .012 + .085 * k ** 2 * (1 - math.cos(3 * t)) / 2 + .015 * k)))
    for a, b in zip(rows, rows[1:]): [bm.faces.new((a[i], b[i], b[(i + 1) % A], a[(i + 1) % A])) for i in range(A)]
    finish(bm, mat, p, (0, tilt, 0), smooth=True, solid=.018)
    if trim: tube([(x - .02, y + .1, z + .07), (x - .1, y + .13, z + .15), (x - .19, y + .12, z + .13)], .028, trim, .01)


def straps(mat, lean=0.0, cross=False):
    for s in ((-1, 1) if cross else (1,)):
        P = [(-.12, s * .1, .96), (.03, s * .13, 1.0), (.135 + lean * .3, s * .05, .86), (.13 + lean * .15, -s * .09, .7), (.02, -s * .165, .61), (-.11, -s * .1, .66)]; tube(P, .022, mat)


def soldier(loc, rot=0, army='red', spear=False, step=0.0, who=0):
    """One of the people in the ranks: `who` picks the person. Same height and reach, other build, dress, hair and way of holding the weapon."""
    kit.POSE['pole'] = spear; kit.POSE['who'] = who; kit.POSE['army'] = army; cast(army); red = army == 'red'; w = math.sin(step * 2 * math.pi) * .2; m = lambda n: MATS[n]; leather, bronze, bone, dark, boots, felt, rope_, belt = M('leather'), m('bronze'), M('bone'), M('dark'), m('boots'), m('felt'), m('rope'), m('belt'); flap = .05 + abs(w) * .35
    size = {(True, False): (1.3, 1.22, 1.34, 1.2), (True, True): (1.32, 1.36, 1.27), (False, False): (1.29, 1.33, 1.24, 1.29), (False, True): (1.3, 1.36, 1.28)}[red, spear][who]; g = group('soldier', loc, rot, size)
    bob = abs(w) * .12; sh = lambda s, wide=1.0, lean=0.0: (lean * .36, s * .2 * wide, .925)
    if red and not spear:
        if who == 0:  # corsair: long red coat open on dark breeches, cocked hat, cross belt
            stride(step, w, m('shirt') if kit.POSE.get('new') else m('night'), boots, 1.0, .3); torso(m('coat0'), lean=.12); greatcoat(.74, .45, .135, .245, m('coat0'), flap, .95, 3, 7, .07, .16, .85, .3 if kit.POSE.get('new') else 9); straps(belt, .1); ring(.15, .024, (.0, 0, .64), leather); head((.05, 0, 1.13), m('skin0'), m('hair0')); tricorne((.03, 0, 1.2), felt, m('coat1')); a, b = weapon('tromblon', (.14, -.17, .7), .1, .02); hold(sh(-1), a, m('coat0'), m('shirt'), leather); hold(sh(1), b, m('coat0'), m('shirt'), leather); box((.13, .1, .13), (-.06, .2, .52), leather, bevel=.03)
        elif who == 1:  # topman: red headscarf, bare forearms, shirt under a dark waistcoat, wide sash
            stride(step, w, m('drab'), boots, .92, .2, .12); torso(m('shirt'), .95, lean=.2); torso(m('night'), .985, 1.04, lean=.2).scale = (1, 1, 1); ring(.142, .042, (.01, 0, .62), m('coat1')); tube([(.02, .15, .61), (.0, .2, .48), (-.05, .21, .34)], .04, m('coat1'), .025); head((.08, 0, 1.13), m('skin1')); ball(.112, (.06, 0, 1.17), m('coat1'), (1, .95, .85), 3); tube([(-.03, .02, 1.17), (-.12, .05, 1.13), (-.2, .06, 1.03)], .036, m('coat1'), .012); a, b = weapon('tromblon', (.2, -.13, .86), .05, .06); hold(sh(-1, .97, .2), a, m('shirt'), None, m('skin1'), .056, bare=m('skin1')); hold(sh(1, .97, .2), b, m('shirt'), None, m('skin1'), .056, bare=m('skin1'))
        elif who == 2:  # old gunner: broad, grey beard, flat hat, short mantle, powder keg on his back
            stride(step, w, m('drab'), boots, 1.14, .27, .125); torso(m('coat2'), 1.16, 1.1, .08, .03); greatcoat(.74, .42, .165, .27, m('coat2'), flap * .6, .7, 9, 6, .05, .12); greatcoat(1.02, .76, .09, .27, m('coat0'), .03, .6, 5, 6, .05, .1); ring(.18, .028, (.02, 0, .64), belt); head((.05, 0, 1.12), m('skin2'), m('hair1'), m('hair1'), 1.03); lathe_(((.17, .0), (.165, .02), (.1, .025), (.092, .09), (.05, .115), (0, .12)), (.03, 0, 1.19), felt, (0, -.1, 0), 18, .012); cyl(.1, .1, .27, (-.24, -.13, .74), M('timber'), (-math.pi / 2, 0, 0), 14); [ring(.103, .013, (-.24, y, .74), M('dark'), (math.pi / 2, 0, 0)) for y in (-.07, .07)]; a, b = weapon('tromblon', (.1, -.23, .62), .22, -.1); hold(sh(-1, 1.14), a, m('coat2'), leather, leather, .07); hold(sh(1, 1.14), b, m('coat2'), leather, leather, .07)
        else:  # young one: bare fair head tied back, short crimson jacket, pale scarf and trousers
            stride(step, w, m('shirt'), boots, .9, .24, .115); torso(m('coat3'), .94, lean=.16); greatcoat(.68, .5, .13, .19, m('coat3'), flap * .5, .5, 6, 6, .04, .12); ring(.098, .046, (.045, 0, 1.0), m('chalk'), (0, .2, 0)); tube([(-.05, -.05, 1.0), (-.17, -.07, .93), (-.27, -.1, .8)], .04, m('chalk'), .022); head((.07, 0, 1.13), m('skin2'), m('hair2')); tube([(-.03, 0, 1.17), (-.12, 0, 1.12), (-.14, 0, 1.0)], .034, m('hair2'), .014); a, b = weapon('tromblon', (.17, -.16, .76), -.1, .12); hold(sh(-1, .94, .16), a, m('coat3'), m('chalk'), m('skin2'), .055); hold(sh(1, .94, .16), b, m('coat3'), m('chalk'), m('skin2'), .055); straps(leather, .14)
    elif red:
        if who == 0:  # hooded harpooner, short mantle, coil of rope
            stride(step, w, m('night'), boots, 1.0, .28); torso(m('drab'), lean=.12); greatcoat(.7, .4, .135, .24, m('drab'), flap * .7, .8, 4, 7, .08, .14); greatcoat(1.03, .74, .09, .275, m('coat0'), .05, .55, 5, 7, .08, .12); head((.06, 0, 1.12), m('skin0')); lathe_(((.128, 0), (.13, .08), (.1, .17), (.05, .23), (0, .27)), (-.0, 0, 1.03), m('coat0'), (0, -.3, 0), 16, smooth=True); coil((-.17, -.02, .66), .13, .026, rope_, 3); P, y, p = (.06, -.27, .74), .05, .1; c, cu, gl, wd = m('drab'), leather, leather, 1.0
        elif who == 1:  # giant: bald, bare arms, bone shoulder guards, leather harness
            stride(step, w, m('drab'), boots, 1.12, .2, .13); torso(m('skin1'), 1.16, 1.08, .14); ring(.17, .045, (.015, 0, .6), m('coat0')); greatcoat(.62, .36, .15, .22, m('coat0'), flap * .5, 1.1, 8, 5, .07, .12); straps(leather, .1, True); head((.07, 0, 1.12), m('skin1'), None, m('hair0'), 1.0); [ball(.105, (.02, s * .25, .95), bone, (1.1, 1, .62), 2) for s in (-1, 1)]; [cyl(.02, 0, .12, (.02 - .05 * k, s * .3, .99), bone, (-s * .8, 0, 0), 6, 0) for s in (-1, 1) for k in (0, 1)]; P, y, p = (.02, -.32, .93), .06, .0; c, cu, gl, wd = m('skin1'), leather, m('skin1'), 1.16
        else:  # deckhand in yellowed oilskins, with a sou'wester
            stride(step, w, m('greywool'), boots, .96, .34); torso(m('coat1'), .98, lean=.18); greatcoat(.74, .36, .14, .25, m('coat1'), flap, .5, 2, 5, .02, .1); head((.08, 0, 1.12), m('skin2'), None, m('hair2')); lathe_(((.15, -.02), (.135, .01), (.108, .03), (.1, .09), (.055, .13), (0, .14)), (.03, 0, 1.17), m('oil'), (0, -.24, 0), 18, .012, True); tube([(-.08, 0, 1.15), (-.16, 0, 1.08), (-.2, 0, .98)], .075, m('oil'), .05); ring(.15, .024, (.0, 0, .64), rope_); P, y, p = (.1, -.25, .66), -.04, .2; c, cu, gl, wd = m('coat1'), m('oil'), leather, .98
        a, b = weapon('harpon', P, y, p); hold(sh(-1, wd, .12), a, c, cu, gl); hold(sh(1, wd, .12), b, c, cu, gl)
    elif not spear:
        if who == 0:  # marine of the line: dark shako, teal coatee, white cross belts, pale breeches
            stride(step, w, m('chalk'), boots, 1.0, .24); torso(m('coat0'), 1.02, lean=.1); greatcoat(.68, .44, .13, .2, m('coat0'), flap * .6, 1.5, 3, 6, .01, .1); straps(m('chalk'), .08, True); ring(.145, .022, (.0, 0, .62), m('chalk')); head((.05, 0, 1.12), m('skin0'), m('hair0')); cyl(.1, .112, .17, (.025, 0, 1.18), m('night'), (0, -.1, 0), 16, .01); box((.09, .15, .015), (.13, 0, 1.18), dark, (0, .3, 0), .005); box((.016, .06, .07), (.125, 0, 1.26), bronze, (0, -.1, 0), .008); tube([(.04, 0, 1.35), (.03, 0, 1.42), (.0, 0, 1.46)], .03, m('chalk'), .014); box((.12, .22, .22), (-.19, 0, .74), leather, bevel=.03); cyl(.045, .045, .26, (-.19, -.13, .99), m('greywool'), (-math.pi / 2, 0, 0), 10); P, y, p = (.14, -.17, .71), .08, .06; c, cu, gl, wd = m('coat0'), m('chalk'), m('skin0'), 1.0
        elif who == 1:  # veteran in a blue-grey greatcoat, forage cap, blanket roll slung across
            stride(step, w, m('greywool'), boots, 1.06, .28); torso(m('coat1'), 1.08, 1.05, .16); greatcoat(.77, .26, .152, .27, m('coat1'), flap, .85, 5, 6, .015, .12); ring(.152, .026, (.022, 0, .735), leather, (0, .08, 0)) if kit.POSE.get('new') else None; tube([(-.13, .13, .98), (.03, .17, 1.0), (.16, .02, .84), (.1, -.15, .66), (-.1, -.17, .66)], .048, m('drab')); head((.07, 0, 1.12), m('skin1'), None, m('hair1')); lathe_(((.104, 0), (.108, .05), (.125, .07), (.12, .09), (0, .1)), (.045, 0, 1.165), m('coat3'), (0, -.12, 0), 16, .0); ring(.107, .014, (.045, 0, 1.18), bronze, (0, -.12, 0)); box((.07, .13, .014), (.15, 0, 1.17), dark, (0, .3, 0), .005); P, y, p = (.19, -.13, .87), .04, .03; c, cu, gl, wd = m('coat1'), m('coat3'), leather, 1.08
        elif who == 2:  # light infantry: bright jacket, dark breeches, hat worn fore and aft, bare hands
            stride(step, w, m('night'), boots, .92, .2, .125); torso(m('coat2'), .95, lean=.2); ring(.138, .032, (.01, 0, .61), m('chalk')); head((.08, 0, 1.12), m('skin2'), m('hair2')); lathe_(((.1, 0), (.095, .08), (.05, .12), (0, .13)), (.05, 0, 1.17), felt, (0, -.12, 0), 16, smooth=True); [plate([(-.17, 0), (.17, 0), (.1, .13), (0, .17), (-.1, .13)], .02, (.05, s * .085, 1.17), felt, (s * -.22, 0, 0), .006) for s in (-1, 1)]; ball(.03, (.08, .12, 1.25), m('coat2'), sub=1); [ball(.05, (.02, s * .235, .965), m('chalk'), (1.3, 1, .5), 2) for s in (-1, 1)]; straps(leather, .16); P, y, p = (.12, -.2, .64), .16, -.06; c, cu, gl, wd = m('coat2'), m('chalk'), m('skin2'), .95
        else:  # hatless gunner, bandaged head, shirt sleeves and waistcoat
            stride(step, w, m('drab'), boots, 1.0, .3); torso(m('shirt'), 1.0, lean=.13); torso(m('coat3'), 1.03, 1.05, .13); greatcoat(.66, .5, .135, .18, m('coat3'), .02, .4, 7, 5, .01, .08); ring(.146, .026, (.0, 0, .62), leather); head((.06, 0, 1.12), m('skin0'), m('hair0'), m('hair0')); ring(.1, .026, (.045, 0, 1.17), m('chalk'), (.12, -.15, 0)); box((.13, .1, .12), (-.1, .18, .56), leather, bevel=.03); straps(leather, .1); P, y, p = (.16, -.16, .77), .0, .1; c, cu, gl, wd = m('shirt'), None, m('skin0'), 1.0
        a, b = weapon('fusil', P, y, p); hold(sh(-1, wd, .13), a, c, cu, gl); hold(sh(1, wd, .13), b, c, cu, gl)
    else:  # divers: canvas suit, lead boots, air bottles
        suit = (m('shirt'), m('coat3'), m('greywool'))[who]; k = (1.08, 1.2, 1.0)[who]; stride(step, w, suit, dark, k, .16, .125); torso(suit, k, 1.12, .1, .015); ring(.16 * k, .026, (.0, 0, .62), leather); straps(m('coat0') if who != 1 else m('chalk'), .1, True); [box((.075, .14, .06), (f, s * .15, .0), dark, bevel=.02) for f, s in ()]
        n = (2, 1, 1)[who]; [lathe_(((0, 0), (.066, .03), (.07, .28), (.03, .34), (.03, .39)), (-.2, y, .6), (paint_(army), m('coat2'), bronze)[who], seg=12, smooth=True) for y in ((-.08, .08) if n == 2 else (0,))]
        if who < 2:
            shell_ = bronze if who == 0 else M('iron'); ball(.142 if who == 0 else .158, (.03, 0, 1.13), shell_, (1, .96, 1), 3); cyl(.165, .14, .055, (.015, 0, .975), shell_, seg=18)
            for a, r in ((0, .068), (1.45, .045), (-1.45, .045)): v = Vector((math.cos(a), math.sin(a), .06)); R = .125 if who == 0 else .14; q = (0, math.pi / 2, a); cyl(r, r, .035, tuple(Vector((.03, 0, 1.13)) + v * R), dark, q, 14, 0); ring(r, .014, tuple(Vector((.03, 0, 1.13)) + v * (R + .035)), bronze, q); cyl(r * .8, r * .8, .01, tuple(Vector((.03, 0, 1.13)) + v * (R + .03)), glow('port', '#2fb8a8', .8), q, 12, 0)
            tube([(-.17, .07, .98), (-.2, .18, 1.08), (-.05, .15, 1.12)], .02, dark)
            if who == 1: [cyl(.09, .1, .08, (0, s * .25, .9), M('iron'), (0, 0, 0), 12) for s in (-1, 1)]
        else:  # helmet off, hanging at his back
            head((.07, 0, 1.13), m('skin2'), m('coat3')); ring(.105, .02, (.03, 0, 1.0), bronze); [cyl(.034, .034, .03, (.145, s * .042, 1.155), bronze, (0, math.pi / 2, 0), 10, .004) for s in (-1, 1)]; ball(.125, (-.24, .16, .72), bronze, sub=3); ring(.06, .016, (-.33, .22, .74), M('dark'), (0, math.pi / 2, -.6))
        P, y, p = ((.1, -.25, .72), (.06, -.29, .84), (.1, -.25, .66))[who], .05, (.08, .02, .18)[who]; a, b = weapon('lance', P, y, p); hold(sh(-1, k, .1), a, suit, bronze if who == 0 else leather, leather, .07); hold(sh(1, k, .1), b, suit, bronze if who == 0 else leather, leather, .07)
    if kit.POSE.get('s'): J.finish_()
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
        cyl(.12, .06, h - zd, (x, .15, zd), wood, seg=10); yaw = math.pi / 2 - .95; dx, dy = math.cos(yaw), math.sin(yaw); zt = h - .35; tube([(x - dx * w * .56, .15 - dy * w * .56, zt + .06), (x, .15, zt), (x + dx * w * .56, .15 + dy * w * .56, zt - .08)], .055, wood); cloth(w, hs, (x + .06, .1, zt - .02), M('cloth', army), yaw, .42, .06 if rich else .5, sd, 4, holes=.0 if rich else .03); pale = MATS.get('emblem') or surf('emblem', ['#b5a486', '#9c8b6c'], 0, .95, .2, dust=0, grime=.4, bump=.3); em = inner(1, (x + .06, .1, zt + .1 - hs * .3)); em.rotation_euler.z = yaw; ring(hs * .19, .035, (0, -.44, 0), pale, (math.pi / 2, 0, 0)); tube([(0, -.45, hs * .33), (0, -.45, -hs * .31)], .028, pale); kit._parent = g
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
    cyl(.4, .4, .12, (0, 0, zt + .05), iron, seg=16); lathe_(((.1, 0), (.24, .1), (.27, .2)), (0, 0, zt + .17), iron, seg=12); pile((0, 0, zt + .3), .22, .16, heat('coals', strength=1.6, lumps=True), 3, (.06, .1), 30, 1); flame((0, 0, zt + .32), 1.15, 5)
    for k in range(8): a = (k + .5) * math.pi / 4; box((.05, .04, .93), (.42 * math.cos(a), .42 * math.sin(a), zt + .12), brass, (0, 0, a), .008)
    [ring(.43, .025, (0, 0, zt + z), brass) for z in (.2, .55)]; ring(.45, .05, (0, 0, zt + 1.05), dark); spire2(.98, .9, (0, 0, zt + 1.05), sl, dark, brass if rich else dark, 6, 8, .04, curve=.05); finial((0, 0, zt + 1.85), .75)
    for k, a in enumerate((-2.2, -.95)): banner(.36, .95, (.93 * math.cos(a), .93 * math.sin(a), zt - .05), M('cloth', army), a + math.pi / 2, 3 + k)
    crate((.72, -.78, .02), .28, .5); barrel((-.75, -.72, .02), .13, .3); links([(-.55, -.62, 2.6), (-.72, -.8, 1.2), (-.8, -.85, .25)], iron, .05, .016)
    return g


def salt():
    """Raw salt: broken, faceted, faintly violet in the shade."""
    return MATS.get('salt') or surf('salt', ['#b9aea6', '#d3c9bf', '#a69a98', '#e2dad0'], 0, .6, .8, '#fffaf0', .5, .02, grime=.55, dust=0, bump=.5)


def saline(loc, rot=0, army='red'):
    """Refinery: a saw-tooth boiling house, evaporation pans under rakes, a bucket belt, hills of salt."""
    g = group('saline', loc, rot); paving(6, 5, MATS['flags'], 3); dirt(6, 5, 3); iron, dark, bone, brass, wood, paint = (M(k) for k in ('iron', 'dark', 'bone', 'brass', 'timber', 'paint')); plank, st, mo, sl = (MATS[k] for k in ('plank', 'masonry', 'mortar', 'slates')); r = random.Random(4); sa = salt()
    x0, x1, yf, yb = -2.75, .45, -.5, 2.0; house((x0 + x1) / 2, (yf + yb) / 2, x1 - x0, yb - yf, 1.6, st, mo, 5, front=[(.55, .3, .4, .92), (1.6, .02, .7, 1.15), (2.65, .3, .4, .92)], right=[(.6, .35, .4, .9), (1.6, .35, .4, .9)])
    for x in (x0, -1.68 + .0, -.62, x1): box((.2, .3, 1.55), (x, yf - .1, 0), st, taper=.85, taper_y=.4); box((.24, .2, .08), (x, yf - .07, 1.5), st, bevel=.02)
    coping([(x0 - .08, yb, 1.6), (x0 - .08, yf - .08, 1.6), (x1 + .08, yf - .08, 1.6), (x1 + .08, yb, 1.6)], st, 6, .26, .12); [lit(.36, .86, (x, yf - .04, .32), 0, None, st) for x in (x0 + .55, x1 - .55)]; lit(.64, 1.1, (x0 + 1.6, yf - .05, .05), 0, M('lamp'), st, deep=.16, door=True)
    n = 3; w = (x1 - x0) / n
    for k in range(n):  # saw teeth: slates to the west, tall glass to the east
        xa = x0 + k * w; xr = xa + w * .8; rise = 1.0; L = yb - yf + .1; sl_ = math.hypot(w * .8, rise); P = lambda u, v, d, xa=xa: Vector((xa + v / sl_ * w * .8 - d * rise / sl_, yf - .05 + L - u, 1.68 + v / sl_ * rise + d * w * .8 / sl_ - .05 * math.sin(math.pi * u / L)))
        slates(P, L, sl_, sl, 20 + k, .07); loft([[(xa, y, 1.62), (xr, y, 1.68 + rise - .03), (xa + w * .93, y, 1.62)] for y in (yf - .02, yb)], dark)
        a = Vector((xr + .015, 0, 1.66 + rise)); b = Vector((xa + w * .95, 0, 1.7)); q = [(a.x, yf + .12, a.z - .1), (a.x, yb - .1, a.z - .1), (b.x, yb - .1, b.z + .05), (b.x, yf + .12, b.z + .05)]; bm = bmesh.new(); bm.faces.new([bm.verts.new(p) for p in q[::-1]]); finish(bm, M('window'))
        [tube([(a.x + .02, yf + .12 + i * (L - .3) / 7, a.z - .06), (b.x + .02, yf + .12 + i * (L - .3) / 7, b.z)], .022, dark) for i in range(8)]; tube([((a.x + b.x) / 2 + .02, yf + .1, (a.z + b.z) / 2), ((a.x + b.x) / 2 + .02, yb - .1, (a.z + b.z) / 2)], .02, dark); [box((L / 9 * .96, .14, .08), (xr - .02, yf + (i + .5) * L / 9, 1.68 + rise - .03), st, (0, 0, math.pi / 2 + r.uniform(-.05, .05)), .02) for i in range(9)]
    chimney(.36, .22, 3.8, (-2.2, 1.75, .05), st, mo, 7); chimney(.3, .19, 3.1, (-1.55, 1.75, .05), st, mo, 8)
    # Pans: riveted iron on stone feet, living brine in one, raked salt in the other.
    for x, y, wet in ((1.8, 1.25, True), (1.8, -1.2, False)):
        [box((.3, .3, .2), (x + .85 * math.cos(a), y + .85 * math.sin(a), 0), st, (0, 0, a), .03) for a in (.6, 1.8, 2.9, 4.0, 5.2)]; lathe_(((.9, .14), (1.06, .16), (1.12, .5), (1.17, .52), (1.16, .56), (1.04, .55), (1.02, .3)), (x, y, 0), iron, seg=30); [ball(.03, (x + 1.11 * math.cos(a), y + 1.11 * math.sin(a), .4), brass, sub=1) for a in [k * math.pi / 11 for k in range(22)]]
        if wet: cyl(1.03, 1.03, .02, (x, y, .42), M('brine'), seg=30, bevel=0); [crystal_cluster((x + .84 * math.cos(a), y + .84 * math.sin(a), .42), sa, k, .16) for k, a in enumerate((.4, 1.5, 2.2, 3.6, 4.9, 5.7))]
        else: pile((x, y, .4), 1.02, .5, sa, 5, (.05, .13), 110, 1)
        cyl(.1, .08, .62, (x, y, .42), dark, seg=10); lathe_(((.16, 0), (.16, .05), (.06, .12), (0, .13)), (x, y, 1.02), brass, seg=12); a = .5 + y
        for t in (0, math.pi): c, s = math.cos(a + t), math.sin(a + t); tube([(x, y, .98), (x + c * 1.0, y + s * 1.0, .9)], .035, wood); [tube([(x + c * q, y + s * q, .95), (x + c * q, y + s * q, .5)], .016, iron) for q in (.35, .55, .75, .95)]
        ring(1.12, .035, (x, y, .3), paint)
    # Bucket belt from the heap into the house, on trestles.
    p0, p1 = Vector((-.95, -1.95, .25)), Vector((.62, -.9, 1.55)); d = p1 - p0; ln = d.length; ang = math.atan2(d.y, d.x); nrm = Vector((-math.sin(ang), math.cos(ang), 0)); slope = math.asin(d.z / ln)
    for t in (-1, 1): tube([tuple(p0 + nrm * t * .2), tuple(p1 + nrm * t * .2)], .035, wood)
    for k in range(15): c = p0 + d * (k + .5) / 15; box((ln / 15 * .8, .34, .03), tuple(c), dark, (0, -slope, ang), .006); (pile(tuple(c + Vector((0, 0, .02))), .12, .09, sa, k, (.04, .07), 7, 1) if k % 2 else None)
    for f in (.3, .62, .92): c = p0 + d * f; [tube([tuple(c + nrm * t * .2), (c.x + nrm.x * t * .3, c.y + nrm.y * t * .3, 0)], .035, wood) for t in (-1, 1)]; tube([(c.x - nrm.x * .26, c.y - nrm.y * .26, c.z * .45), (c.x + nrm.x * .26, c.y + nrm.y * .26, c.z * .6)], .025, wood)
    cyl(.13, .13, .4, tuple(p1 - nrm * .2), iron, (math.pi / 2, 0, ang + math.pi), 12); tube([(.62, -.9, 1.5), (.5, -.4, 1.3), (.4, .1, 1.35)], .09, brass)
    pile((-1.95, -1.6, 0), .82, .75, sa, 9, (.07, .18), 120, .8); pile((-1.0, -2.1, 0), .4, .3, sa, 10, (.05, .13), 60, .9)
    [tube([(x, y, z), (x + .18, y - .22, z + .75)], .02, wood) for x, y, z in ((-1.7, -1.75, .4), (-2.35, -1.85, .25))]; banner(.42, 1.15, (x0 + 1.07, yf - .12, 1.5), M('cloth', army), 0, 3); banner(.42, 1.15, (x0 + 2.13, yf - .12, 1.5), M('cloth', army), 0, 4)
    barrel((.72, -2.1, .02), .16, .4); barrel((1.05, -2.25, .02), .15, .36); crate((.42, -2.2, .02), .34, .3); lantern((x1 + .02, yf - .25, 1.15), 1.2); tube([(.45, 1.5, .8), (.75, 1.45, .8), (.8, 1.4, .45)], .1, brass)
    return g


def forge(loc, rot=0, army='red'):
    """Bone forge: the furnace burns in the mouth of a leviathan's skull; molten iron runs out over its tongue."""
    g = group('forge', loc, rot); paving(5, 4, MATS['flags'], 7); dirt(5, 4, 7); iron, dark, bone, brass, wood, paint = (M(k) for k in ('iron', 'dark', 'bone', 'brass', 'timber', 'paint')); st, mo, sl = (MATS[k] for k in ('masonry', 'mortar', 'slates')); r = random.Random(9); coal = heat('coals', strength=1.8, lumps=True)
    house(0, .85, 4.1, 1.75, 1.55, st, mo, 5, front=[(.5, .4, .36, .78), (3.6, .4, .36, .78)], left=[(.85, .4, .36, .8)], right=[(.85, .4, .36, .8)]); coping([(-2.12, 1.7, 1.55), (-2.12, -.08, 1.55), (2.12, -.08, 1.55), (2.12, 1.7, 1.55)], st, 6, .24, .12); [lit(.32, .72, (x, -.07, .42), 0, None, st) for x in (-1.55, 1.55)]; gable(4.4, 1.05, 1.15, (0, .85, 1.63), sl, dark, 8, 0, .08, .14, st)
    for x in (-2.0, 2.0): box((.26, .5, 1.45), (x, -.18, 0), st, taper=.85, taper_y=.4)
    # Furnace throat and coals inside the jaw, soot spread on the wall above.
    soot = surf('sooty', ['#17120f', '#241c1b', '#0f0b0d'], rough=.95, isle=.1, grime=.4, dust=.0); box((1.75, .7, 1.75), (0, -.2, 0), st, bevel=.05); plate(arch_profile(1.35, 1.55), .12, (0, -.62, 0), soot); plate(arch_profile(1.0, 1.2), .04, (0, -.65, .08), ember('furnace', '#2a0602', '#cf3604', '#ffc060', 1.3, 3.2)); pile((0, -.85, .05), .52, .38, coal, 4, (.07, .16), 70, .75); flame((-.12, -.8, .25), 1.1, 3); flame((.2, -.78, .2), .9, 6)
    def skull_(p):
        x, y, z = p; ax = np.abs(x); q = (ax, y, z); d = ell(p, (0, .25, .55), (.98, .72, .62)); d = smin(d, ell(p, (0, -.45, .28), (.56, .5, .36)), .25); d = smin(d, cap(q, (.12, -.52, .66), (.82, -.32, .72), .15, .12), .1)  # vault, snout, brow
        d = smin(d, bend(q, [(.62, -.5, .28), (.98, -.35, .05), (1.06, -.15, -.35), (.95, -.3, -.95), (.78, -.55, -1.42)], .2, .13), .1); d = smax(d, -ell(q, (.45, -.72, .42), (.27, .3, .19)), .06); d = smax(d, -ell(q, (.13, -.95, .2), (.075, .2, .13)), .04); d = smax(d, -ell(q, (.98, .05, .35), (.17, .4, .26)), .07)
        d = smin(d, cap(p, (0, -.35, 1.08), (0, .75, 1.12), .06, .09), .13); d = smin(d, bend(q, [(.62, .1, .95), (1.15, .14, 1.2), (1.58, .25, 1.75), (1.62, .38, 2.5), (1.3, .4, 3.15)], .23, .03), .1); L = np.sqrt((ax - .62) ** 2 + (y - .1) ** 2 + (z - .95) ** 2); d = d + .02 * np.sin(L * 30) * (L > .4) * (z > .9)
        return d + .05 * (fbmf(p, 4) - .5) + .035 * np.clip(.05 - np.abs(nzf(p, 2.6, 7) - .5), 0, .05) / .05 * (z < 1.2)
    sculpt(skull_, (-1.9, -1.15, -1.6), (1.9, 1.05, 3.3), .036, bone, (0, -.62, 1.5))
    for t in (-1, 1):
        ball(.17, (t * .45, -1.17, 1.93), soot, (1.1, .5, .8), 3); ball(.085, (t * .45, -1.27, 1.92), M('lamp'), sub=2)
        for k in range(4): x = t * (.1 + k * .165); l = (.36, .27, .42, .3)[k]; tube([(x, -1.02 + k * .05, 1.5), (x * 1.04, -1.12 + k * .05, 1.5 - l * .6), (x * 1.0, -1.05 + k * .05, 1.5 - l)], .072, bone, .01)
        for k in range(3): x = t * (.2 + k * .2); tube([(x, -1.18 + .06 * k, .02), (x * 1.03, -1.24 + .06 * k, .16), (x, -1.18 + .06 * k, .32 - .04 * k)], .065, bone, .01)
        cyl(.05, .04, 1.95, (t * 2.18, -.75, 0), wood, seg=8); banner(.48, 1.2, (t * 2.18, -.8, 1.85), M('cloth', army), 0, 8 + t)
    # Molten channel, casting bed, hanging crucible, anvil.
    [box((.1, .85, .13), (t * .24, -1.55, 0), st, (0, 0, r.uniform(-.04, .04)), .02) for t in (-1, 1)]; box((.4, 1.0, .05), (0, -1.5, .02), heat('molten', '#2a0802', '#e04a06', '#ffd48a', 1.35, 3.2), bevel=.01); box((.62, .3, .14), (0, -1.88, 0), st, bevel=.02)
    [tube([(1.45 + t * .5, -1.35, 0), (1.45 + t * .32, -1.35, 1.75)], .055, wood) for t in (-1, 1)]; tube([(1.0, -1.35, 1.72), (1.9, -1.35, 1.72)], .06, wood); links([(1.45, -1.35, 1.7), (1.45, -1.35, 1.05)], iron, .055, .018); lathe_(((0, 0), (.24, .03), (.31, .25), (.29, .5), (.33, .54), (.25, .53), (.24, .4)), (1.45, -1.35, .48), iron, seg=18); cyl(.25, .25, .02, (1.45, -1.35, .92), MATS['molten'], seg=16, bevel=0); ring(.31, .025, (1.45, -1.35, .78), brass)
    box((.24, .24, .28), (.72, -1.72, .0), wood, bevel=.02); box((.5, .17, .17), (.72, -1.72, .28), iron, taper=1.15, bevel=.03); tube([(.95, -1.72, .4), (1.12, -1.72, .43)], .05, iron, .01); tube([(.6, -1.75, .48), (.9, -1.62, .5)], .02, wood); box((.09, .16, .09), (.62, -1.74, .46), iron, (0, 0, .4), .01)
    chimney(.36, .25, 4.0, (-1.6, 1.2, .05), st, mo, 7); chimney(.24, .19, 3.5, (-.8, 1.45, .05), iron, dark, 8, False, True, 3, brass); chimney(.3, .22, 2.9, (1.5, 1.2, .05), st, mo, 9)
    for k in range(34): x, y, a = -1.55 + r.gauss(0, .26), -1.4 + r.gauss(0, .2), r.random() * 3.1; l = r.uniform(.12, .32); z = .05 + .36 * max(0, 1 - math.hypot(x + 1.55, y + 1.4) / .5) * r.random(); tube([(x - l * math.cos(a), y - l * math.sin(a), z + r.uniform(0, .1)), (x, y, z + .07), (x + l * math.cos(a), y + l * math.sin(a), z)], .04, bone, .026)
    leviathan((-1.35, -1.62, .22), .3, -1.2, -.1, .03, horns=False, eyes=False); leviathan((-1.95, -1.55, .2), .24, -2.3, .1, .03, horns=False, eyes=False, jaw=False); barrel((2.15, -1.6, .02), .15, .36); lantern((2.18, -.3, 1.1), 1.2); links([(-.95, -.55, 2.7), (-1.35, -.35, 2.1), (-1.9, -.3, 1.5)], iron, .07, .022, .12)
    return g


def condenseur(loc, rot=0, army='red'):
    """Fog trap: a glass column of cold light in a cage of ribs, with nets spread to the wind."""
    g = group('condenseur', loc, rot); paving(4, 3, MATS['flags'], 2); dirt(4, 3, 2); iron, dark, bone, brass, wood = (M(k) for k in ('iron', 'dark', 'bone', 'brass', 'timber')); st, mo, sl = (MATS[k] for k in ('masonry', 'mortar', 'slates')); rich = army == 'teal'
    drum(1.05, .95, .5, (0, 0, 0), st, mo, 3); coping([(1.0 * math.cos(a), 1.0 * math.sin(a), .5) for a in [k * math.pi / 8 for k in range(17)]], st, 4, .24, .1, (.3, .4)); cyl(.8, .74, .16, (0, 0, .52), iron, seg=24)
    m = MATS.get('glow') or bpy.data.materials.new('glow'); MATS['glow'] = m; m.use_nodes = True; n = N(m); b = next(x for x in m.node_tree.nodes if x.type == 'BSDF_PRINCIPLED'); geo = n.new('ShaderNodeNewGeometry'); co = geo.outputs['Position']; lw = n.new('ShaderNodeLayerWeight'); lw.inputs[0].default_value = .35; f = n.math('SUBTRACT', 1.0, lw.outputs['Facing']); st_ = n.new('ShaderNodeVectorMath', operation='MULTIPLY'); n.link(co, st_.inputs[0]); st_.inputs[1].default_value = (5, 5, 1.5); q = n.math('MULTIPLY', n.ramp(n.noise(st_.outputs[0], 1.0, 5), .32, .68), f)
    n.put(b.inputs['Emission Color'], n.mix(n.ramp(q, .55, .95), n.mix(n.ramp(q, .05, .5), c4('#02282b'), c4('#0a8f8d')), c4('#a8fff0'))); n.put(b.inputs['Emission Strength'], n.math('ADD', .3, n.math('MULTIPLY', q, 1.3))); b.inputs['Base Color'].default_value = c4('#06282b'); b.inputs['Roughness'].default_value = .1; cyl(.5, .5, 1.7, (0, 0, .66), m, seg=28, bevel=0)
    for k in range(8): a = k * math.pi / 4 + .2; c, s = math.cos(a), math.sin(a); tube([(.74 * c, .74 * s, .6), (.7 * c, .7 * s, 1.3), (.6 * c, .6 * s, 2.0), (.42 * c, .42 * s, 2.5)], .055, bone if k % 2 else iron, .04)
    [ring(q, .05, (0, 0, z), brass) for z, q in ((.72, .7), (1.45, .64), (2.2, .56))]; lathe_(((.62, 0), (.66, .08), (.5, .22), (.44, .3)), (0, 0, 2.3), iron, seg=20); spire2(1.0, 1.35, (0, 0, 2.55), sl, dark, brass if rich else dark, 4, 8, .04, curve=.16, crockets=None if rich else bone); finial((0, 0, 3.8), .9)
    for k, a in enumerate((.45, 2.0, 3.45)):  # nets of army cloth on bent spars
        c, s = math.cos(a), math.sin(a); tube([(.85 * c, .85 * s, .35), (1.35 * c, 1.2 * s, 1.3), (1.6 * c, 1.3 * s, 2.5), (1.5 * c, 1.25 * s, 3.3)], .07, wood, .035); px, py = 1.56 * c, 1.28 * s; yaw = a + math.pi / 2; tube([(px - .75 * math.cos(yaw), py - .75 * math.sin(yaw), 3.0), (px, py, 3.12), (px + .75 * math.cos(yaw), py + .75 * math.sin(yaw), 3.0)], .035, wood); cloth(1.35, 1.75, (px, py, 3.0), M('cloth', army), yaw, .3, .05 if rich else .35, 7 + k, 3, tail=.15)
        [tube([(px + t * .7 * math.cos(yaw), py + t * .7 * math.sin(yaw), 3.0), (1.0 * c, 1.0 * s, .55)], .012, MATS['rope']) for t in (-1, 1)]
    for x, y in ((1.35, -.85), (-1.4, .85), (-1.35, -.95)):
        lathe_(((.42, 0), (.46, .04), (.46, .62), (.4, .78), (.22, .9), (.12, .93)), (x, y, 0), iron, seg=20); [ring(.465, .03, (x, y, z), brass) for z in (.14, .56)]; bolts((x - .3, y - .37, .35), (x + .3, y - .37, .35), 5, brass, .024); cyl(.09, .09, .12, (x, y, .92), brass, seg=10); tube([(x, y, 1.0), (x * .75, y * .75, 1.12), (x * .52, y * .52, .72)], .06, brass)
    barrel((.35, -1.2, .02), .14, .34); barrel((.68, -1.28, .02), .13, .3); coil((-.55, -1.2, .02), .15, .03, MATS['rope']); lantern((.0, -1.02, .55), .9)
    return g


def chantier(loc, rot=0, army='red'):
    """Shipyard for land machines: a skeleton hull on its slip under a gantry, a patched sail loft behind."""
    g = group('chantier', loc, rot); paving(6, 5, MATS['flags'], 6); dirt(6, 5, 6); iron, dark, bone, wood, brass, paint = (M(k) for k in ('iron', 'dark', 'bone', 'timber', 'brass', 'paint')); plank, st, mo, sl = (MATS[k] for k in ('plank', 'masonry', 'mortar', 'slates')); rich = army == 'teal'; r = random.Random(4)
    house(-1.55, 1.4, 2.6, 1.6, 1.3, st, mo, 5, front=[(.5, .35, .34, .74), (1.35, .02, .66, 1.08), (2.2, .35, .34, .74)], left=[(.8, .35, .34, .74)], right=[(.8, .35, .34, .74)]); coping([(-2.9, 2.2, 1.3), (-2.9, .57, 1.3), (-.2, .57, 1.3), (-.2, 2.2, 1.3)], st, 7, .24, .11); [lit(.3, .7, (x, .57, .37), 0, None, st) for x in (-2.35, -.65)]; lit(.6, 1.02, (-1.5, .55, .05), 0, M('lamp'), st, deep=.15, door=True)
    gable(2.95, 1.0, 1.15, (-1.55, 1.4, 1.38), sl, dark, 9, 0, .1 if not rich else .03, .16 if not rich else .04, st)
    if not rich:  # mended with what was at hand: planks, a sheet of iron, tarred cloth held by stones
        def onroof(u, f, d=.07): return (-1.55 + u, 1.4 - 1.0 * (1 - f) - d * .75, 1.38 + 1.15 * f + d * .66 - .1)
        a = -math.atan2(1.15, 1.0); [box((.74, .2, .035), onroof(-.75 + r.uniform(-.05, .05), .22 + .17 * k), plank, (-a, 0, r.uniform(-.07, .07)), .01) for k in range(4)]; box((.6, .62, .025), onroof(.72, .5), iron, (-a, 0, .1), .01); bolts(onroof(.48, .3, .11), onroof(.96, .33, .11), 4, brass, .022)
    dm = -.95; [wall((dm - .3, .66), (dm + .3, .66), .55, st, mo, 19, [(.3, .08, .26, .42)], z=1.75)]; lit(.22, .36, (dm, .64, 1.84), 0, None, st, deep=.08); gable(.85, .42, .42, (dm, .98, 2.24), sl, dark, 13, math.pi / 2, .05, .02, st)
    chimney(.23, .17, 3.1, (-2.5, 1.9, .05), st, mo, 11)
    # Slip: hull in frame. Planking climbs unevenly; bare ribs above it.
    S = ship(-1.15, 4.0, 1.75, 1.0, .34, -.85, .4); done = lambda a, b: abs(b - .5) > .45 - .34 * max(0, a - .25) + .04 * math.sin(a * 23); shell(lambda a, b: S(a, .5 + (b - .5) * .5), dark, 20, 8); strakes(S, 0, 0, plank, 4, gone=lambda a, b: done(a, b), girth=2.9, length=4.0)
    for k in range(13): a = .03 + k * .078; pt = lambda b, up=0: tuple(Vector(S(a, b)) + Vector((0, 0, up))); [tube([pt(.5), pt(.5 + t * .2), pt(.5 + t * .36), pt(.5 + t * .47), pt(.5 + t * .5, .22 + .08 * math.sin(k * 2.1))], .055, bone if k % 4 == 1 else wood, .035) for t in (-1, 1)]
    tube([tuple(Vector(S(a, .5)) + Vector((.05, 0, 0))) for a in (0, .5, .9, .97, 1.0)] + [(3.0, -.85, 1.75)], .085, wood, .06); [box((.2, 1.0, .3), (-.9 + k * .52, -.85, 0), wood, (0, 0, r.uniform(-.08, .08)), .03) for k in range(7)]
    for x, t in ((-.3, -1), (.7, -1), (1.7, -1)): tube([(x, -.85 - .78, 1.0), (x + .06, -.85 - 1.25, .0)], .045, wood)
    deck(-.6, 1.3, -.95, -.55, 1.05, plank, 8, gone=.12)
    # Gantry: riveted lattice legs, painted beams, a trolley with an armour plate on the hook.
    for x in (.35, 1.95):
        for y in (-2.1, .35):
            for d in (-.2, .2): tube([(x + d, y, 0), (x + d * .25, y, 2.85)], .05, iron)
            for k in range(6): f0, f1 = k / 6, (k + 1) / 6; w0, w1 = .2 - .15 * f0, .2 - .15 * f1; tube([(x - w0, y, 2.85 * f0), (x + w1, y, 2.85 * f1)], .02, iron); tube([(x + w0, y, 2.85 * f0), (x - w1, y, 2.85 * f1)], .02, iron)
            box((.6, .34, .14), (x, y, 0), st, bevel=.03)
        box((.17, 2.85, .2), (x, -.875, 2.82), paint, bevel=.02); bolts((x - .1, -2.2, 2.92), (x - .1, .45, 2.92), 10, brass, .026); [box((.2, .12, .24), (x, y, 2.8), iron, bevel=.02) for y in (-2.1, -.9, .35)]
    for y in (-2.1, .35): box((1.7, .1, .1), (1.15, y, 2.75), iron, bevel=.01)
    box((1.85, .3, .14), (1.15, -1.0, 3.02), dark, bevel=.03); lathe_(((.2, 0), (.2, .06), (.13, .08), (.13, .34), (.2, .36), (.2, .42)), (1.15, -.8, 3.35), brass, (math.pi / 2, 0, 0), 16); tube([(1.0, -1.0, 3.2), (1.0, -1.35, 3.6)], .025, iron); links([(1.15, -1.0, 3.0), (1.15, -1.0, 2.15)], iron, .06, .02); box((1.0, .09, .6), (1.15, -1.0, 1.55), paint, (0, .1, .4), .02); [links([(1.15, -1.0, 2.2), (1.15 + t * .4 * math.cos(.4), -1.0 + t * .4 * math.sin(.4), 2.1)], iron, .035, .012) for t in (-1, 1)]
    # Yard.
    [box((r.uniform(1.2, 1.6), .17, .06), (-2.05 + r.uniform(-.06, .06), -.42 + (k % 4) * .19, .02 + (k // 4) * .07), plank, (0, 0, r.uniform(-.05, .05)), .01) for k in range(11)]
    for x in (-2.8, -1.35): tube([(x, -1.5, 0), (x + .02, -1.5, 2.1)], .05, wood, .04)
    tube([(-2.95, -1.5, 2.0), (-1.2, -1.5, 2.02)], .04, wood); cloth(1.3, 1.45, (-2.08, -1.53, 2.0), M('cloth', army), 0, .14, .06 if rich else .35, 6, 3.5); [cyl(.1, .1, 1.05, (-2.5, -2.2 + k * .19, .1 + .12 * (k == 1)), M('robe'), (0, math.pi / 2, .06 * k), 10) for k in range(3)]
    crate((-.75, -2.1, .02), .42, .2); crate((-.32, -2.2, .02), .3, .7); crate((-.72, -2.08, .32), .28, .9); [barrel((x, y, .02), .16, .4) for x, y in ((2.7, 1.1), (2.4, 1.38), (2.72, 1.55))]; wheel(.36, .12, (.6, 1.85, .38)); wheel(.36, .12, (1.0, 1.98, .38)); coil((1.55, 1.5, .02), .22, .045, MATS['rope']); cyl(.035, .03, 1.0, (2.5, -2.15, 0), wood, seg=6); lantern((2.5, -2.15, 1.0), 1.1)
    # A gun barrel and tracks waiting for their machine.
    lathe_(((.13, 0), (.11, .4), (.09, 1.1), (.13, 1.15), (.13, 1.3), (.07, 1.31)), (1.5, .85, .16), iron, (0, math.pi / 2, .25), 12); [box((.3, .1, .1), (x, y, 0), wood, (0, 0, 1.8), .01) for x, y in ((1.75, .92), (2.45, 1.1))]
    return g


def reliquaire(loc, rot=0, army='red'):
    """The shrine: a long, calm, cracked face of salt looks out of its niche under a needle spire, among candles."""
    g = group('reliquaire', loc, rot); paving(4, 4, MATS['flags'], 8); dirt(4, 4, 8); iron, dark, bone, brass, wood = (M(k) for k in ('iron', 'dark', 'bone', 'brass', 'timber')); st, mo, sl = (MATS[k] for k in ('masonry', 'mortar', 'slates')); rich = army == 'teal'; r = random.Random(3)
    drum(1.62, 1.6, .22, (0, .2, 0), st, mo, 3); drum(1.36, 1.34, .2, (0, .2, .2), st, mo, 4); drum(1.0, .9, 2.75, (0, .25, .38), st, mo, 5, [(a, 1.0, .34, 1.0) for a in (0, math.pi, -.55, -2.6)]); coping([(1.0 * math.cos(a), .25 + 1.0 * math.sin(a), 3.1) for a in [k * math.pi / 8 for k in range(17)]], st, 6, .24, .13, (.3, .4))
    for a in (0, math.pi, -.55, -2.6): lit(.3, .92, (.93 * math.cos(a), .25 + .93 * math.sin(a), 1.4), a + math.pi / 2, None, st, deep=.1)
    spire2(2.0, 2.65, (0, .25, 3.22), sl, dark, brass if rich else dark, 7, 8, .03, 0, .16, None if rich else bone); finial((0, .25, 5.65), 1.25)
    for a in (.35, 2.8, 1.2, 1.95, -.25, math.pi + .25):  # flying buttresses
        c, s = math.cos(a), math.sin(a); x, y = 1.6 * c, .25 + 1.5 * s; box((.26, .3, 1.75), (x, y, 0), st, (0, 0, a), .03, .8); cyl(.13, 0, .7, (x, y, 1.75), dark, seg=6, bevel=0); tube([(x, y, 1.6), (x * .88, .25 + (y - .25) * .88, 2.2), (.85 * c, .25 + .85 * s, 2.55)], .085, st, .07)
    # Niche: deep, dark, framed by two piers, a crocketed gable and a glory of brass rays.
    for t in (-1, 1): box((.3, .62, 2.55), (t * .86, -.95, 0), st, taper=.9); spire2(.36, .85, (t * .86, -.95, 2.55), sl, dark, None, 9, 4, .0)
    plate(arch_profile(1.62, 2.75), .3, (0, -.98, .1), st, bevel=.03); plate(arch_profile(1.36, 2.5), .06, (0, -1.02, .15), surf('void', ['#120c12', '#1c1319'], rough=.9, dust=0)); gable(.7, .98, .72, (0, -.92, 2.5), sl, dark, 12, math.pi / 2, .03, .02, st); finial((0, -1.15, 3.2), .75)
    for k in range(19): a = -.35 + k * (math.pi + .7) / 18; l = .82 if k % 2 else .66; tube([(.34 * math.cos(a), -1.07, 1.62 + .5 * math.sin(a)), (l * math.cos(a), -1.09, 1.62 + l * 1.25 * math.sin(a))], .032, brass, .008)
    pale = surf('mask', ['#cfc3b4', '#e6dccd', '#b9aa9b', '#ded2c2'], 0, .55, .05, '#fffaf0', .5, .02, grime=.95, streak=.35, streak_col='#7d6a62', dust=0, bump=.55)
    def face(p):  # looks towards -Y; crown at z = 1, chin at -1.02
        x, y, z = p; ax = np.abs(x); q = (ax, y, z); w = np.where(z > .12, .62 * np.sqrt(np.clip(1 - (np.clip(z - .12, 0, 2) / .9) ** 2.3, 0, 1)), .62 * np.clip(1 - (np.clip(.12 - z, 0, 2) / 1.16) ** 2.2, 0, 1) ** .62) + 1e-3; s = ax / w
        relief = -.42 * np.sqrt(np.clip(1 - .95 * np.minimum(s, 1.02) ** 2, 0, 1)) * (1 - .32 * np.clip(np.abs(z) - .35, 0, 1) ** 1.5); d = np.maximum((relief - y) * .72, (ax - w) * .8)
        ey = z - .1 + .1 * np.abs(ax - .27); d = smin(d, cap(p, (0, relief.min() + .03, .18), (0, relief.min() - .085, -.24), .035, .07), .07); d = smin(d, ell(q, (.055, -.44, -.25), (.055, .06, .04)), .035); d = smin(d, cap(q, (.07, -.41, .24), (.44, -.28, .24), .035, .02), .07)
        d = smax(d, -ell(q, (.27, -.44, .1), (.185, .16, .085)), .035); d = smin(d, ell(q, (.27, -.265, .085), (.17, .1, .085)), .015); lid = np.abs(ey + .02 - .5 * (ax - .27) ** 2); d = d + .022 * np.exp(-(lid / .012) ** 2) * (np.abs(ax - .27) < .165) * (y < -.2)  # closed eyes: a single long lid
        d = smin(d, ell(q, (.06, -.42, -.49), (.13, .055, .032)), .035); d = smin(d, ell(p, (0, -.41, -.57), (.13, .06, .04)), .035); d = d + .03 * np.exp(-((z + .53 - .25 * ax * ax) / .011) ** 2) * (ax < .19) * (y < -.2)
        wob = (nzf((x, z, z), 2.4, 3) - .5); cr = np.abs(x - .2 - .55 * wob - .16 * np.sign(np.sin(z * 9)) * np.abs(np.sin(z * 9)) ** 3 * .5 + .18 * (z - .3)); c2 = np.abs(z - .47 - .5 * (nzf((z, x, x), 3.1, 8) - .5) + .4 * (x - .25)); c3 = np.abs(x + .36 - .4 * (nzf((x, z, z), 3.7, 12) - .5) - .35 * z); cut = np.minimum(np.where(z > -.72, cr, 1), np.minimum(np.where((x > .16) & (z > .2), c2, 1), np.where(z < -.22, c3, 1)))
        d = d + .07 * np.clip(1 - cut / .02, 0, 1); crust = np.clip(fbmf(p, 5, 3) - .56 + .16 * np.clip(-z - .45, 0, 1) + .14 * np.clip(z - .55, 0, 1), 0, 1); d = d - .13 * crust + .02 * (fbmf(p, 13) - .5); return np.maximum(d, y + .04)
    e = inner(1, (0, -1.3, 1.52)); e.rotation_euler.x = -.4; sculpt(face, (-.75, -.72, -1.15), (.75, .1, 1.12), .0165, pale); blood = surf('blood', ['#4d0a0d', '#6a1013'], rough=.35, dust=0, grime=.3)
    tube([(-.27, -.345, .03), (-.285, -.37, -.15), (-.27, -.35, -.4), (-.25, -.28, -.62)], .017, blood, .009); crystals = salt()
    for k in range(9): t = -1 if k % 2 else 1; crystal_cluster((t * (.12 + .06 * k), -.08, -.98 + .05 * k), crystals, k, .17)
    kit._parent = g; box((1.7, .62, .3), (0, -1.38, 0), st, bevel=.03); box((1.5, .5, .14), (0, -1.4, .3), st, bevel=.03); cloth(1.05, .42, (0, -1.68, .43), M('cloth', army), 0, .02, .08, 4, 3); lantern((-.98, -1.4, .02), 1.0); lantern((.98, -1.4, .02), 1.0)
    wax = surf('wax', ['#c9b48c', '#dccaa4'], 0, .5, .3, dust=0)
    for k in range(34): t = -1 if k % 2 else 1; x, y = t * r.uniform(.3, 1.55), r.uniform(-1.92, -1.62); h = r.uniform(.07, .3); cyl(.034, .028, h, (x, y, .03), wax, seg=7, bevel=0); tube([(x, y, .03 + h), (x + .01, y, .08 + h), (x, y, .14 + h)], .024, M('lamp'), .004)
    for t in (-1, 1): cyl(.05, .04, 2.5, (t * 1.72, -1.3, 0), wood, seg=8); banner(.48, 1.45, (t * 1.72, -1.35, 2.35), M('cloth', army), 0, 5 + t); finial((t * 1.72, -1.3, 2.4), .6)
    return g


# ---- better parts for the machines that keep their first design ----------------

def _hull(L, W, H, loc, mat, rot=(0, 0, 0), t0=0.0, t1=1.0, solid=.07, sheer=.55, gaps=None):
    """Same outline as kit.hull, but planked (timber) or plated (metal)."""
    def S(a, b):
        t = t0 + (t1 - t0) * a; beam = max(.03, W / 2 * (max(0.0, 1 - abs(2 * t - .86) ** 2.7) ** .62 if t > .43 else .72 + .28 * math.sin(t / .43 * math.pi / 2))); up = sheer * H * (max(0, t - .45) / .55) ** 2.2 + .12 * H * (max(0, .3 - t) / .3) ** 2; q = math.pi * (b - .5); c = math.sin(q)
        return (L * (t - .5) + .12 * L * max(0, t - .8) * abs(c), -beam * math.copysign(abs(c) ** .7, c), H * (1 - math.cos(q) ** .85 if math.cos(q) > 0 else H) + up * (.35 + .65 * abs(c)) + H * .5 * max(0, t - .86) / .14 * (1 - abs(c)))
    out = kit._parent; e = bpy.data.objects.new('hull', None); bpy.context.scene.collection.objects.link(e); e.parent = out; e.location = loc; e.rotation_euler = rot; kit._parent = e; wood = mat.name == 'timber'; g = gaps or (lambda a, b: False); T, G = S, g  # b runs from port to starboard, so that planks lie outside
    shell(T, M('dark'), 24, 12) if not gaps else None; strakes(T, 0, 0, MATS['plank'] if wood else mat, int(L * 10), PLANK * (.75 if L < 3.5 else 1) if wood else .34, (.7, 1.3) if wood else (.5, .9), solid * .8, gone=G, girth=W * 1.25 + H, length=L); kit._parent = out
    return e


def _wheel(r, w, loc, spokes=8):
    """Artillery wheel: thick felloe, iron tyre with studs, dished tapering spokes, mud to the hub."""
    x, y, z = loc; q = (math.pi / 2, 0, 0); at = lambda R, a, d=0: (x + R * math.cos(a), y + d, z + R * math.sin(a)); s = 1 if y > 0 else -1
    lathe_(((r - .1, -w * .4), (r, -w * .5), (r, w * .5), (r - .1, w * .4), (r - .11, -w * .4)), loc, M('dark'), q, 26); lathe_(((r * .7, -w * .3), (r - .09, -w * .36), (r - .09, w * .36), (r * .7, w * .3), (r * .7, -w * .3)), loc, M('timber'), q, 26); [ball(.026, at(r + .004, a), M('iron'), sub=1) for a in [2 * math.pi * (k - 2 * kit.roll()) / 16 for k in range(16)]]
    lathe_(((0, 0), (.12, .02), (.12, w * .5), (.09, w * .8), (.05, w * .95), (0, w)), (x, y - s * w * .1, z), M('brass'), (-s * math.pi / 2, 0, 0), 12)
    for k in range(spokes): a = 2 * math.pi * (k - kit.roll()) / spokes + .2; tube([at(.08, a, s * w * .3), at(r * .74, a)], .036, M('timber'), .026)


def _canvas(w, h, loc, mat, yaw=0.0, belly=.35, torn=.25, seed=1): return cloth(w, h, loc, mat, yaw, belly, .04 if ARMY_() == 'teal' else torn, seed, 3.5)


assets.coat = lambda z1, z0, r1, r0, mat, sway=0.0, split=.5, seed=0: greatcoat(z1, z0, r1, r0, mat, sway, split, seed, 8, .05 if ARMY_() == 'red' else .015, .15)
assets.hull = _hull; assets.wheel = _wheel; assets.canvas = _canvas; assets.pennant = lambda w, h, loc, mat: flag(w * 1.15, h * 1.2, loc, mat, 2)
assets.skull = lambda loc, s=1.0, yaw=0.0: leviathan(loc, s * .75, yaw, 0, .035, horns=s > .5)
assets.track = lambda L, y, w=.44, z=.3, rad=.27: crawler(L, y, w + .04, rad + .05, (M('dark'), M('iron'), M('brass')), wheels=4, front=1.08)


def _rider(loc, army, s=1.0, plain=assets.rider):
    """The driver sways with the machine."""
    out = kit._parent; inner(1, loc).rotation_euler = (.09 * kit.wave(.1), .07 * kit.wave(.35) + (.12 if kit.POSE['mode'] == 'walk' else 0), .1 * kit.wave(.6)); plain((0, 0, 0), army, s); kit._parent = out


assets.rider = _rider


def skiff(loc, rot=0, army='red'):
    """Fast sail-buggy: a patched lateen sail over a plank hull on three wheels, one swivel gun."""
    g = group('skiff', loc, rot); red = army == 'red'; timber, iron, dark, brass, paint, cloth_, linen, rope_ = M('timber'), M('iron'), M('dark'), M('brass'), M('paint', army), M('cloth', army), MATS['linen'], MATS['rope']
    LG.skiff(g); _hull(2.4, .84, .42, (0, 0, .34), timber, solid=.045, sheer=.6); deck(-.95, .85, -.3, .3, .68, MATS['plank'], 4, 'x', .03)
    LG.ground(); LG.rolling(lambda: [_wheel(r, .15, (x, y, r), 8) for x, y, r in ((-.7, -.82, .37), (-.7, .82, .37), (.95, 0, .33))])
    tube([(-.7, -.8, .37), (-.7, 0, .56), (-.7, .8, .37)], .055, iron); LG.body(); [tube([(-.35, s * .3, .66), (-.7, s * .78, .4)], .035, timber) for s in (-1, 1)]
    for s in (-1, 1):  # mudguards and wash boards
        lathe = [(-.7 + .47 * math.cos(a), s * .82, .37 + .47 * math.sin(a)) for a in [.35 + k * .4 for k in range(7)]]; loft([[(x, y - .13, z), (x, y + .13, z), (x, y + .13, z + .03), (x, y - .13, z + .03)] for x, y, z in lathe], paint)
        for k in range(3): x = -.72 + k * .5; box((.46, .035, .2), (x + .1, s * (.4 - .03 * k), .78), paint, (0, 0, -s * .06 * k), .012); bolts((x - .08, s * (.425 - .03 * k), .84), (x + .28, s * (.42 - .03 * k), .84), 3, brass, .016)
        tube([(-1.1, s * .72, .74), (.1, 0, 2.35)], .012, dark); tube([(1.15, 0, .82), (.6, s * .32, .8)], .03, brass)
    cyl(.055, .028, 2.75, (.12, 0, .62), timber, (0, -.08, 0), 10); finial((-.1, 0, 3.32), .55); [ring(.056, .016, (.12 - .08 * z, 0, .62 + z), iron) for z in (.35, 1.3, 2.2)]
    swing, belly, loose = LG.skiff_sail(); yard = inner(1, (.06, 0, 0)); yard.rotation_euler.z = swing; A, B = 30, 24; r = random.Random(7 if red else 3); foot = lambda u: Vector((-1.62 * u, 0, 1.05 + .06 * math.sin(math.pi * u))); peak = lambda u: Vector((-.04 - 1.02 * u, 0, 1.1 + 1.9 * u ** .9))
    def at(u, v): p = foot(u).lerp(peak(u), v); p.y = belly * math.sin(math.pi * v ** .85) * math.sin(math.pi * min(1, u * 1.05)) + .02 * math.sin(v * 19 + u * 4); p.x -= .12 * u ** 3 * math.sin(math.pi * v); p.y += (loose * u * (LG.s_(u * .9 - v * .4) if LG.live() else 0)) * math.sin(math.pi * min(1, v + .12)); return p
    panels = [cloth_, cloth_, linen, cloth_, linen, cloth_] if red else [cloth_, MATS['cream'], cloth_, cloth_, MATS['cream'], cloth_]; holes = [(r.uniform(.45, .9), r.uniform(.15, .85), r.uniform(.03, .07)) for _ in range(4 if red else 0)]
    for k, mat in enumerate(panels):  # sewn from strips
        bm = bmesh.new(); v = {}; b0, b1 = k * B // 6, (k + 1) * B // 6
        def vert(i, j):
            if (i, j) not in v: v[i, j] = bm.verts.new(at(i / A, j / B) + Vector((-(.05 + .05 * r.random()) if i == A and red else 0, .004 * (k % 2), 0)))
            return v[i, j]
        for i in range(A):
            for j in range(b0, b1):
                if any(math.hypot((i + .5) / A - hu, ((j + .5) / B - hv) * .8) < hr for hu, hv, hr in holes): continue
                q = [vert(i, j), vert(i + 1, j), vert(i + 1, j + 1), vert(i, j + 1)]; bm.faces.new(q)
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=.004); finish(bm, mat, smooth=True, solid=.018)
    for k in range(1, 6): tube([tuple(at(u, k / 6) + Vector((0, -.022, 0))) for u in [q / 8 for q in range(9)]], .014 if k % 2 else .022, dark if k % 2 else timber)
    tube([tuple(at(q / 10, 0)) for q in range(11)], .04, timber); tube([tuple(at(q / 10, 1)) for q in range(11)], .034, timber); tube([tuple(at(1, q / 10)) for q in range(11)], .016, rope_)
    ring(.2, .026, tuple(at(.55, .5) + Vector((0, -.035, 0))), M('bone'), (math.pi / 2, 0, .1)); tube([tuple(at(.55, .32) + Vector((0, -.035, 0))), tuple(at(.55, .68) + Vector((0, -.04, 0)))], .024, M('bone')); [tube([tuple(at(.95, v)), (-1.0, -.1, .9)], .01, rope_) for v in (.05, .5) if not LG.live()]
    LG.body(); kick = 0
    if LG.live(): boom = Matrix.Rotation(swing, 3, 'Z') @ at(.55, 0) + Vector((.06, 0, 0)); LG.skiff_crew(boom, (.02, 0, 2.3))
    if LG.live() and LG.mode() == 'tir': kit._parent, kick = LG.skiff_gun()
    if LG.live(): tube([(.2 - kick, 0, 1.0), (.08 - kick, .04, 1.06), (.0 - kick, .08, 1.02)], .035, timber)
    cyl(.06, .05, .7, (.5 - kick, 0, 1.0), iron, (0, math.pi / 2, 0), 12); lathe_(((.05, 0), (.075, .02), (.085, .1), (.05, .11)), (1.17 - kick, 0, 1.0), brass, (0, math.pi / 2, 0), 12); ring(.062, .016, (.75 - kick, 0, 1.0), brass, (0, math.pi / 2, 0)); LG.body(); tube([(.62, 0, .7), (.62, 0, .92)], .05, dark, .03); lantern((-1.12, 0, .86), .8)
    if not LG.live(): assets.rider((-.35, 0, .72), army, .9)
    leviathan((1.25, 0, .84), .24, h=.05, horns=False); crate((-.82, .12, .7), .24); coil((-.82, -.14, .73), .12, .026, rope_, 3); barrel((-.55, .2, .7), .09, .22); flag(.62, .2, (-.12, 0, 3.2), cloth_, 3, .7)
    return g


def ossuaire(loc, rot=0, army='red', step=None):
    """Colossus: a furnace on hunched iron legs, wearing the skull of a deep-sea predator. It drags an anchor."""
    g = group('ossuaire', loc, rot); iron, dark, bone, brass = M('iron'), M('dark'), M('bonedark'), M('brass')
    R = OS.Rig(g)  # one matrix per piece for this picture
    for s in (-1, 1):  # bent, planted legs with claws
        hip, knee, ank = R.leg(s); R.at(); tube([hip, hip.lerp(knee, .5), knee], 0.34, dark, 0.27); tube([knee, knee.lerp(ank, .5), ank], 0.24, iron, 0.3)
        ball(0.32, knee, iron, sub=3); box((0.12, 0.42, 0.5), knee + Vector((.24, 0, -.2)), iron, (0, 0.3, 0), 0.04, 0.7)
        for d in (-0.13, 0.13): tube([hip + Vector((-.2, s * .2 + d, -.1)), knee + Vector((-.5, s * .13 + d, -.05)), ank + Vector((-.23, s * .03 + d, .08))], 0.055, brass)
        R.at(('foot', s)); box((0.95, 0.72, 0.3), (.05, s * 1.12, 0), dark, taper=0.72, bevel=0.06)
        for d in (-0.26, 0, 0.26): tube([(.4, s * 1.12 + d, 0.22), (.72, s * 1.12 + d * 1.25, 0.2), (.98, s * 1.12 + d * 1.4, 0.0)], 0.1, bone, 0.02)
    R.at('pelvis')
    box((1.15, 1.5, 0.55), (-0.2, 0, 1.75), dark, bevel=0.1); links([(-.9, -.9, 2.2), (.1, -1.25 + R.s['chain'][0], 1.9 + R.s['chain'][1]), (.95, -.75, 2.1)], iron, .09, .03, .1); R.at('chest')
    # Barrel chest, open to the fire inside, behind a cage of ribs.
    ball(1.12, (0.0, 0, 2.95), iron, (0.95, 1.12, 0.92), 4); box((0.7, 1.05, 0.9), (0.62, 0, 2.35), heat('belly', '#170604', '#b02802', '#ffab48', 1.2 * R.s['fire'], 2.6), (0, 0.12, 0), 0.1)
    for k in range(6):
        z = 2.25 + k * 0.23; ww = 0.62 + 0.42 * math.sin((k + 1) / 7 * math.pi)
        for s in (-1, 1):
            tube([(-0.5, s * 1.18, z + 0.42), (0.35, s * (ww + 0.45), z + 0.22), (1.05, s * ww * 0.75, z - 0.02), (1.22, s * 0.1, z - 0.12)], 0.085, dark, 0.05)
    for z in (2.35, 2.75, 3.15):
        box((0.1, 1.0, 0.09), (1.02, 0, z), dark, bevel=0.02)
    # Hunched back: vertebrae, boiler stacks, harpoons still stuck in it.
    for k in range(9):
        a = -0.5 + k * 0.32; x, z = -0.35 - 1.02 * math.cos(a), 2.9 + 1.12 * math.sin(a); box((0.3, 0.36, 0.22), (x, 0, z), bone, (0, -a, 0), 0.05); tube([(x, 0, z), (x - 0.4 * math.cos(a), 0, z + 0.42 * math.sin(a) + 0.12), (x - 0.62 * math.cos(a) - 0.1, 0, z + 0.55 * math.sin(a) + 0.32)], 0.11, bone, 0.01)
    for s in (-1, 1):
        cyl(0.19, 0.15, 1.25, (-0.85, s * 0.62, 3.45), dark, (0, -0.42, 0), 14); ring(0.18, 0.035, (-1.27, s * 0.62, 4.42), brass, (0, -0.42, 0)); cyl(0.12, 0.12, 0.02, (-1.352, s * 0.62, 4.6), MATS['mortar'], (0, -0.42, 0), 12); tube([(-.6, s * .5, 3.55), (-.75, s * .95, 3.9), (-1.05, s * .8, 4.0)], .06, brass)
    for p, q in (((-0.7, -0.35, 3.6), (-1.35, -1.0, 4.9)), ((-0.9, 0.5, 3.3), (-2.05, 1.05, 4.35))):
        tube([p, tuple((a + b) / 2 for a, b in zip(p, q)), q], 0.03, M('timber'))
    # Shoulders: riveted hull plates with broken ribs.
    for s in (-1, 1):
        R.at('chest'); ball(0.42, (0, s * 1.3, 3.3), dark, sub=3); R.at('plateL' if s > 0 else 'plateR'); hull(1.7, 1.25, 0.6, (-0.05, s * 1.38, 4.05), M('paint', army), (math.pi + s * 0.45, 0, 0.1 * s), 0.05, 0.9, 0.06, 0.1); bolts((-.7, s * 1.78, 3.62), (.6, s * 1.78, 3.62), 7, brass, .05)
        for d in (-0.45, 0.0, 0.45):
            tube([(d, s * 1.45, 3.95), (d - 0.05, s * 1.8, 4.3), (d - 0.25, s * 1.85, 4.75)], 0.09, bone, 0.01)
    # Predator skull, low and thrust forward, on a neck of iron rings.
    R.at('chest')
    for k in range(4): ring(.44 - .03 * k, .09, (.62 + .13 * k, 0, 3.55 + .04 * k), dark, (0, math.pi / 2 - .2, 0))
    R.at('head'); leviathan((1.42, 0, 3.72), 1.28, 0, .3, .032)
    # Right arm: ship's anchor on a chain. Left arm: a triple deck gun.
    R.at()
    for s in (-1, 1): a, el, h = R.arm(s); tube([a, a.lerp(el, .5), el], .26, iron, .24); tube([el, el.lerp(h, .5), h], .24, iron, .22); ball(.28, el, dark, sub=2); ball(.2, h, dark, sub=2)
    for n, at, long, q in (('plateL', (.72, 1.75, 3.62), .8, .3), ('plateR', (.72, -1.75, 3.62), .95, .34), ('plateR', (-.75, -1.78, 3.62), .7, .28)): a, b = R.dangle(n, at, long); links([a, b], iron, .07, .022); skull(tuple(b - Vector((0, 0, .12))), q, .3)  # trophies on chains
    R.at('anchor')
    cyl(0.09, 0.09, 2.2, (0.85, -1.95, 0.55), dark, seg=10); tube([(0.25, -1.95, 1.25), (0.35, -1.95, 0.55), (0.85, -1.95, 0.42), (1.35, -1.95, 0.55), (1.5, -1.95, 1.25)], 0.13, iron, 0.1)
    for x, t in ((0.22, -0.4), (1.52, 0.4)):
        cyl(0.2, 0.0, 0.42, (x, -1.95, 1.1), iron, (0, t, 0), 5, 0)
    box((0.9, 0.12, 0.12), (0.85, -1.95, 2.45), dark); ring(0.17, 0.045, (0.85, -1.95, 2.86), brass, (math.pi / 2, 0, 0))
    for k in range(7):
        ring(0.085, 0.03, (0.75 - k * 0.17, -1.95 + k * 0.08, 2.9 - 0.22 * math.sin(k / 6 * math.pi)), dark, (math.pi / 2 * (k % 2), 0.3, 0))
    R.at('gun'); box((0.95, 0.75, 0.6), (0.75, 1.95, 2.2), dark, bevel=0.07)
    for (y, z), d in zip(((1.75, 2.38), (2.15, 2.38), (1.95, 2.68)), R.s['recoil']):
        cyl(0.12, 0.1, 1.15, (1.15 - d, y, z), iron, (0, math.pi / 2, 0), 12); ring(0.12, 0.035, (2.25 - d, y, z), brass, (0, math.pi / 2, 0))
    R.at('cloth'); cloth(1.7, 2.0, (-1.12, 0, 2.75), M('cloth', army), -math.pi / 2, .3, .5, 13, 4, tail=.1); kit._parent = g
    return g


def racleuse(loc, rot=0, army='red'):
    """Harvester: a toothed drum as wide as itself, a planked hopper heaped with salt, a boiler and a cab like a pilot house."""
    g = group('racleuse', loc, rot); iron, dark, bone, brass, wood, paint = (M(k) for k in ('iron', 'dark', 'bone', 'brass', 'timber', 'paint')); plank = MATS['plank']; sa = salt(); LD.start('racleuse', army, True)
    for s in (-1, 1): crawler(3.0, s * .84, .5, .37, (dark, iron, brass), wheels=4, front=1.0)
    LD.at('hull', (-.1, 0, .5))
    for s in (-1, 1): box((2.75, .56, .06), (-.1, s * .86, .84), paint, bevel=.02); bolts((-1.4, s * 1.1, .9), (1.2, s * 1.1, .9), 11, brass, .028); tube([(1.25, s * .62, .86), (1.5, s * .86, .8), (1.25, s * 1.1, .86)], .045, iron)
    box((2.7, 1.25, .5), (-.1, 0, .4), dark, bevel=.04); x0, x1, w0, w1, z0, z1 = -1.6, .3, .6, .98, .85, 1.62  # hopper: flared planked sides, iron ribs, painted lip
    for s in (-1, 1): P = lambda u, v, d, s=s: Vector((x0 + u, s * (w0 + (w1 - w0) * v + d), z0 + (z1 - z0) * v)); strakes(lambda a, b: P(a * (x1 - x0) if s < 0 else (1 - a) * (x1 - x0), b, 0), 0, 0, plank, 5 + s, .2, (.7, 1.3), .05, girth=.82, length=1.9); shell(lambda a, b: P(a * (x1 - x0), b, -.03), dark, 6, 4); [tube([tuple(P(u, 0, .05)), tuple(P(u, 1.06, .07))], .05, iron) for u in (.08, .65, 1.25, 1.82)]; tube([tuple(P(0, 1.03, .02)), tuple(P(1.9, 1.03, .02))], .06, paint)
    for x, f in ((x0, -1), (x1, 1)): strakes(lambda a, b: (x + f * .12 * b, (a * 2 - 1) * (w0 + (w1 - w0) * b) * -f * -1, z0 + (z1 - z0) * b), 0, 0, plank, 8 + f, .2, (.8, 1.4), .05, girth=.8, length=1.7); tube([(x + f * .13, -w1, z1 + .02), (x + f * .13, w1, z1 + .02)], .06, paint)
    pile((-.65, 0, 1.42), .98, .62, sa, 4, (.07, .19), 130, .86); [box((.05, .05, 1.0), (-1.0, .25, 1.6), wood, (.4, .3, 0), .01)]
    box((.8, 1.0, .62), (.78, 0, .85), paint, taper=.94, bevel=.05); box((.72, .92, .42), (.78, 0, 1.46), iron, taper=.9, bevel=.03); [box((.03, .24, .22), (1.13, y, 1.55), M('lamp'), (0, -.08, 0), 0) for y in (-.27, 0, .27)]; [box((.22, .03, .22), (.78, s * .45, 1.55), M('lamp'), bevel=0) for s in (-1, 1)]; box((.98, 1.14, .07), (.8, 0, 1.88), paint, bevel=.025); bolts((.4, -.5, 1.97), (1.2, -.5, 1.97), 5, brass, .025); lantern((1.15, -.38, 1.95), .9); LD.at('pipe', (.55, .33, 1.9)); chimney(.13, .12, .85, (.55, .33, 1.9), iron, dark, 3, False, True, 1, brass)
    if LD.on(): LD.at('hull'); LD.crew((-.75, 0, 1.92)); LD.at('hull')
    LD.at('gun', (.9, 0, .85))
    # Drum: spiral of bone teeth on an iron roller, lifted by two arms.
    for s in (-1, 1): tube([(.9, s * .95, .95), (1.45, s * 1.02, 1.08), (1.95, s * 1.0, .52)], .085, iron); tube([(.9, s * .95, .7), (1.5, s * 1.0, .72)], .045, brass); lathe_(((.42, 0), (.44, .05), (.3, .07), (.08, .1), (0, .12)), (1.95, s * .93, .46), paint, (-s * math.pi / 2, 0, 0), 18)
    lathe_(((0, 0), (.33, 0), (.33, 1.84), (0, 1.84)), (1.95, .92, .46), iron, (math.pi / 2, 0, 0), 18)
    for k in range(40): a, y = (k - kit.POSE['f'] * (7.5 if LD.on() else 1)) * 2.0944 / 2.5 * 1.0, -.84 + 1.68 * k / 39; c, s = math.cos(a), math.sin(a); tube([(1.95 + .3 * c, y, .46 + .3 * s), (1.95 + .44 * c - .05 * s, y, .46 + .44 * s + .05 * c), (1.95 + .52 * c - .14 * s, y, .46 + .52 * s + .14 * c)], .05, bone, .01)
    LD.at('ground'); pile((2.2, 0, -.03), .42, .12, sa, 6, (.05, .13), 60, 1.9) if not LD.on() or LD.S['mode'] == 'racle' else None; LD.at('hull'); leviathan((1.28, 0, 1.12), .27, 0, .1, .03, horns=True, eyes=False)
    LD.spill(sa)
    [tube([(-1.6, t * .75, 1.5), (-1.85, t * .8, 1.95), (-1.6, t * .55, 2.4)], .07, bone, .015) for t in (-1, 1)]; barrel((.42, -.86, .9), .14, .32); coil((.82, .86, .9), .15, .032, MATS['rope'], 3); LD.at('mast', (.45, -.38, 1.9)); cyl(.024, .016, 1.0, (.45, -.38, 1.9), dark, seg=6, bevel=0); flag(.7, .4, (.45, -.38, 2.72), M('cloth', army), 3, ang=LD.whip())
    return g


# ---- wrecks --------------------------------------------------------------------

def scorch(R, seed=1, squash=.9):
    """Soot and ash burnt into the ground, fading out in tongues."""
    m = bpy.data.materials.new('scorch'); m.use_nodes = True; n = N(m); b = next(x for x in m.node_tree.nodes if x.type == 'BSDF_PRINCIPLED'); tc = n.new('ShaderNodeTexCoord'); ln = n.new('ShaderNodeVectorMath', operation='LENGTH'); n.link(tc.outputs['Object'], ln.inputs[0]); d = n.math('DIVIDE', ln.outputs['Value'], R); a = n.noise(tc.outputs['Object'], 1.6, 7, .65); f = n.noise(tc.outputs['Object'], 9, 6, .7)
    n.put(b.inputs['Base Color'], n.mix(n.ramp(f, .5, .7), c4('#0d0808'), c4('#4b3f3a'))); b.inputs['Roughness'].default_value = 1; n.put(b.inputs['Alpha'], n.math('MULTIPLY', n.math('SUBTRACT', 1.0, n.ramp(n.math('ADD', d, n.math('MULTIPLY', n.math('SUBTRACT', a, .5), 1.3)), .35, .95)), .88)); cyl(R * 1.3, R * 1.3, .002, (0, 0, .001), m, seg=40, bevel=0)


def ruin_surfaces():
    for k in ('burnt', 'charred', 'ashbone'): MATS.pop(k, None)
    surf('burnt', ['#2a2220', '#4a3026', '#1b1615', '#5c3420', '#352a28'], .35, .75, .6, '#8a5a3c', .7, .035, streak=.5, streak_col='#7a3a18', rust=.62, dust=.55, dust_col='#8d837c', bump=.7); surf('charred', ['#171110', '#2a1f1a', '#0f0b0b', '#3b2a21'], 0, .92, .8, '#7c6e66', .8, .03, grain=(1.6, 24, 24), dust=.5, dust_col='#8d837c', bump=.8); surf('ashbone', ['#7d6d58', '#5a4c3e', '#93836c'], 0, .8, .5, '#c9bda6', .5, .03, streak=.6, streak_col='#1a1211', dust=.3, bump=.6)


def torn_plate(w, h, loc, rot, seed=1, curl=.5, mat=None):
    """Sheet ripped by the blast: ragged outline, bent corners, bright torn edge."""
    bm = bmesh.new(); A, B = 12, 10; o = seed * 5.1; nz = lambda x, y, z=0: noise.noise(Vector((x + o, y, z))); G = [[bm.verts.new((w * ((i / A - .5) * (1 + .5 * nz(j * .5, 1))), h * ((j / B - .5) * (1 + .5 * nz(i * .5, 5))), curl * w * (abs(i / A - .5) * 2) ** 2.2 * (.5 + nz(j * .3, 9)) + .06 * nz(i * .6, j * .6, 3))) for j in range(B + 1)] for i in range(A + 1)]
    for i in range(A):
        for j in range(B):
            if nz(i * .45, j * .45, 7) < .42: bm.faces.new((G[i][j], G[i + 1][j], G[i + 1][j + 1], G[i][j + 1]))
    return finish(bm, mat or MATS['burnt'], loc, rot, solid=.025)


def wreck(kind, seed=1):
    """`heavy`: a gutted tank, its turret thrown off. `light`: a buggy broken in two. `colossus`: rib cage, skull and one gun arm in the ash."""
    g = group('wreck', (0, 0, 0)); ruin_surfaces(); r = random.Random(seed); bu, ch, ab = MATS['burnt'], MATS['charred'], MATS['ashbone']; coal = heat('coals', body='#a82402', strength=1.2, lumps=True); big = kind == 'colossus'; R = {'heavy': 1.9, 'light': 1.5, 'colossus': 3.6}[kind]; scorch(R * 1.05, seed)
    if kind == 'heavy':
        e = inner(1, (0, 0, -.02)); e.rotation_euler = (.1, -.05, 0); crawler(2.9, -.74, .48, .34, (bu, bu, bu), wheels=4); kit._parent = g
        e = inner(1, (.15, 1.25, .0)); e.rotation_euler = (1.35, .0, .25); crawler(2.6, 0, .46, .3, (bu, bu, bu), wheels=3); kit._parent = g
        e = inner(1, (0, 0, -.3)); e.rotation_euler = (.2, .1, .22); S = lambda a, b: (-1.45 + 2.9 * a, -.72 * max(.12, 1 - max(0, (a - .6) / .4) ** 2.2) ** .7 * math.copysign(abs(math.cos(math.pi * b)) ** .7, math.cos(math.pi * b)), .62 + .7 * math.sin(math.pi * b) ** .8)
        strakes(S, 0, 0, ch, 5, .18, (.4, .9), .05, girth=2.2, length=2.9, warp=.09, gone=lambda a, b: math.hypot((a - .45) * 2.2, (b - .55) * 1.5) < .54 + .2 * math.sin(a * 31 + b * 17) or r.random() < .2); [tube([S(a, b / 10) for b in range(0, 11) if not (.45 < b / 10 < .75 and k % 3 == 1)], .04, bu) if k % 3 != 1 else tube([S(a, b / 10) for b in range(0, 4)], .04, bu) for k, a in enumerate((.05, .2, .35, .5, .65, .8, .92))]
        box((2.4, 1.0, .5), (-.1, 0, .4), bu, bevel=.05); pile((-.15, 0, .82), .62, .22, coal, 3, (.07, .15), 60, .7); pile((-.1, 0, .85), .7, .16, ch, 4, (.06, .16), 40, .7); kit._parent = g
        e = inner(1, (-.75, -1.42, .32)); e.rotation_euler = (2.5, .25, .6); cyl(.52, .5, .4, (0, 0, 0), bu, seg=14); cyl(.4, .4, .02, (0, 0, -.01), ch, seg=14); q = (0, math.pi / 2 + .12, 0); lathe_(((.16, 0), (.13, .3), (.115, .95), (.14, 1.0), (.1, 1.02)), (.35, 0, .2), bu, q, 14); kit._parent = g
        [tube([(1.2, s * .4, .5), (1.65, s * .5, .4), (2.0, s * .3, .6 if s > 0 else .5)] + ([(2.15, s * .1, .95)] if s > 0 else []), .11, ab, .03) for s in (-1, 1)]
    elif kind == 'light':
        for sx, tilt in ((-1, -.3), (1, .35)):
            e = inner(1, (sx * .35, .08 * sx, -.05)); e.rotation_euler = (.12 * sx, tilt, .22 * sx); S = lambda a, b: (sx * (.05 + 1.15 * a), -.5 * (1 - .75 * a ** 2) * math.cos(math.pi * b) * sx, .3 + .5 * (1 - math.sin(math.pi * b) ** .8) + .15 * a); strakes(S, 0, 0, ch, 6 + sx, .16, (.35, .8), .045, girth=1.5, length=1.15, warp=.08, gone=lambda a, b: a < .12 + .2 * r.random() or r.random() < .15); [tube([S(a, b / 8) for b in range(9)], .035, bu) for a in (.2, .5, .8)]; kit._parent = g
        assets_wheel = _wheel
        for x, y, rr, tl in ((-.95, -.85, .4, (.0, .0)), (1.05, .8, .36, (1.3, .2)), (.7, -1.05, .36, (1.45, -.1))): e = inner(1, (x, y, rr if not tl[0] else .1)); e.rotation_euler = (*tl, r.random()); assets_wheel(rr, .18, (0, 0, 0)); kit._parent = g
        lathe_(((0, 0), (.2, .02), (.25, .12), (.25, .4)), (-.75, .3, .5), bu, (.4, 1.2, .3), 14); torn_plate(.8, .6, (-.45, .35, .62), (.2, -.6, .3), 3, .8); pile((-.05, 0, .05), .5, .22, coal, 5, (.06, .13), 50, .8)
    else:
        for k in range(8):  # the cage of ribs, broken on one side
            x = -1.5 + k * .36; h = 1.15 + .5 * math.sin(k / 7 * math.pi)
            for s in (-1, 1): f = r.uniform(.45, .8) if s < 0 and k in (2, 3, 5) else 1; p = [(x, s * .25, .15), (x - .05, s * 1.0, .45), (x, s * 1.1, h * .75), (x + .12, s * .5, h * 1.15)]; tube(p if f == 1 else p[:3], .12, ab, .03 if f == 1 else .07)
        tube([(-2.0, 0, .3), (-.6, .05, .32), (1.1, 0, .3)], .2, bu, .16); [box((.24, .34, .26), (-1.9 + k * .34, 0, .32), ab, (0, r.uniform(-.2, .2), 0), .05) for k in range(9)]; leviathan((2.0, -.35, .5), 1.05, -.45, .32, .04, eyes=False)
        for s, sd in ((-1, 3), (1, 4)): e = inner(1, (-.9 + .5 * s, s * 1.75, .1)); e.rotation_euler = (s * .9, .1, .3 * s); S = lambda a, b: (-.8 + 1.6 * a, -.6 * math.cos(math.pi * b), .5 * math.sin(math.pi * b)); strakes(S, 0, 0, bu, sd, .3, (.4, .8), .05, girth=1.8, length=1.6, gone=lambda a, b: r.random() < .22, warp=.06); kit._parent = g
        [tube([(.5, 1.5, .3), (1.2, 1.9, .3), (1.7, 2.0, .28)], .24, bu, .2)]; [cyl(.12, .1, 1.1, (1.6, 1.85 + d, .22 + .15 * (d == 0)), bu, (0, math.pi / 2, .1), 12) for d in (-.2, 0, .2)]; [tube([(-1.4, s * .5, .4), (-2.2, s * 1.0, .75), (-2.8, s * .8, .15)], .24, bu, .2) for s in (-1, 1)]
        pile((-.3, 0, .1), .95, .45, coal, 5, (.09, .2), 90, .7); pile((-.4, 0, .1), 1.2, .35, ch, 6, (.08, .24), 80, .75); links([(1.2, -1.3, .05), (1.9, -1.7, .06), (2.6, -1.5, .05)], bu, .1, .035)
    for k in range({'heavy': 4, 'light': 3, 'colossus': 7}[kind]): a = r.random() * 6.28; d = R * r.uniform(.55, 1.0); torn_plate(r.uniform(.3, .6) * (1.4 if big else 1), r.uniform(.25, .5) * (1.4 if big else 1), (d * math.cos(a), d * math.sin(a) * .9, .06), (r.uniform(-.3, .3), r.uniform(-.3, .3), r.random() * 6), seed * 10 + k, r.uniform(.3, .9))
    pile((.2, -.1, -.02), R * .8, .1, ch, seed + 9, (.04, .12), 70 if not big else 130, .85); (torn_plate(.9, .7, (.3, -.62, .9), (.9, .3, .2), 9, .9) if kind == 'heavy' else None)
    return g


def carcass(name, seed=1):
    """What is left of one machine: its own shape, gutted, burnt, listing in its soot, embers still in it."""
    g = goeland((0, 0, 0), 0, 'red', .42) if name == 'goeland' else globals()[name]((0, 0, 0), 0, 'red'); r = random.Random(seed); ruin_surfaces()
    char(g, seed, .3, 1.0); kit._parent = g
    bpy.context.view_layer.update(); high = {'brulesel': 1.25, 'skiff': 1.7, 'racleuse': 1.9, 'bombarde': 1.9, 'corne': 2.3}.get(name, 9)
    for o in [o for o in bpy.data.objects if o.type in ('MESH', 'CURVE') and min((o.matrix_world @ Vector(c)).z for c in o.bound_box) > high]: bpy.data.objects.remove(o)  # nothing hangs in the air
    for k in range(4): a = r.random() * 6.28; torn_plate(r.uniform(.35, .7), r.uniform(.3, .55), (r.uniform(-.7, .7), r.uniform(-.5, .5), r.uniform(.8, 1.2) if name != 'goeland' else .3), (r.uniform(-.6, .6), r.uniform(-.6, .6), a), seed * 7 + k, r.uniform(.5, .9))
    pile((-.15, 0, .75 if name not in ('goeland', 'penitent') else .2), .5, .22, heat('coals', body='#a82402', strength=1.2, lumps=True), 3, (.06, .14), 50, .7)
    g.rotation_euler, g.location = {'penitent': ((1.25, .1, 0), (0, .8, .35)), 'goeland': ((.16, .1, 0), (0, 0, 0)), 'skiff': ((.34, .05, 0), (0, 0, -.1)), 'corne': ((-.13, .1, 0), (0, 0, -.12))}.get(name, ((.07, -.06, 0), (0, 0, -.12)))
    out = group('sol'); R = 1.9 if name != 'goeland' else 1.6; scorch(R, seed); [torn_plate(r.uniform(.3, .6), r.uniform(.25, .5), (R * r.uniform(.7, 1.05) * math.cos(a), R * r.uniform(.6, .9) * math.sin(a), .05), (r.uniform(-.3, .3), r.uniform(-.3, .3), a), seed * 11 + k, r.uniform(.3, .9)) for k, a in enumerate((.6, 2.3, 3.9, 5.2))]; pile((.2, -.1, -.02), R * .8, .1, MATS['charred'], seed + 9, (.04, .12), 70, .85)
    return g


def ruine(loc, rot=0, army='red', nx=6, ny=4, seed=3):
    """A gutted building: ragged walls still standing at the back, a fallen roof frame, slates, rubble, fire in the cellar."""
    g = group('ruine', loc, rot); ruin_surfaces(); r = random.Random(seed); st, mo, bu, ch = MATS['masonry'], MATS['mortar'], MATS['burnt'], MATS['charred']; X, Y = nx / 2 - .45, ny / 2 - .45; scorch(max(nx, ny) * .56, seed); paving(nx, ny, MATS['flags'], seed)
    soot = surf('sootstone', ['#3a3130', '#574a45', '#2a2323', '#6d5d55', '#463a39'], 0, .95, .85, '#a89a8e', .5, .03, streak=.7, streak_col='#120d0d', dust=.4, bump=.6); h = 1.5 + .12 * nx
    for k, (p, q, hh) in enumerate((((-X, Y), (X * .35, Y), h), ((X * .5, Y), (X, Y), h * .5), ((-X, -Y), (-X, Y), h * .85), ((X, Y), (X, -Y * .1), h * .6), ((-X, -Y), (-X * .35, -Y), h * .45), ((X * .3, -Y), (X, -Y), h * .35))):
        for a, b in ((p, q), (q, p)): wall(a, b, hh, soot if k % 2 else st, mo, seed * 9 + k, ragged=hh * .75, deep=.13, chip=.12)
    for k in range(int(nx * 1.6)): a = r.uniform(-.5, .5) + (1.57 if k % 3 == 0 else 0); L = r.uniform(1.0, 2.2); x, y = r.uniform(-X, X) * .6, r.uniform(-Y, Y) * .6; c, s = math.cos(a) * L / 2, math.sin(a) * L / 2; z0, z1 = r.uniform(.05, .3), r.uniform(.3, 1.2); tube([(x - c, y - s, z0), (x, y, (z0 + z1) / 2 + .04), (x + c, y + s, z1)], r.uniform(.05, .08), ch, .04)
    coal = heat('coals', body='#a82402', strength=1.2, lumps=True); [pile((r.uniform(-X, X) * .55, r.uniform(-Y, Y) * .5, .02), r.uniform(.5, .9), r.uniform(.25, .5), m, seed + i, (.08, .22), 90, .8) for i, m in enumerate((soot, ch, st, MATS['slates'], soot))]; [pile((x * X, y * Y, .12), .32, .2, coal, seed + 20 + i, (.06, .14), 34, .8) for i, (x, y) in enumerate(((-.2, -.1), (.45, .25)))]
    [torn_plate(r.uniform(.4, .8), r.uniform(.3, .6), (r.uniform(-X, X) * .8, -Y * r.uniform(.3, 1), .12), (r.uniform(-.4, .4), r.uniform(-.4, .4), r.random() * 6), seed * 3 + k, .6) for k in range(nx // 2)]; tube([(-X * .5, 0, .1), (-X * .5, .1, 1.1), (-X * .3, .2, 1.9)], .1, MATS['ashbone'], .03); cloth(1.0, .9, (X * .2, -Y * .2, .75), M('cloth', army), .5, .3, .8, seed, 3, holes=.05)
    return g


# ---- women of the ranks --------------------------------------------------------

def spade(P, yaw, pitch):
    """Gravedigger's shovel held at P. Returns the two hands."""
    s = kit.POSE.get('s') or {}; e = .36 - s.get('sunk', 0); at, q = along(P, yaw, pitch); cyl(.024, .024, 1.2, at(-.5), M('timber'), q, 8, 0); tube([at(-.5, -.075), at(-.54), at(-.5, .075)], .02, M('timber')); cyl(.034, .03, .16, at(.62), M('iron'), q, 8, 0)
    plate([(-.1, 0), (.1, 0), (.115, .2), (.06, .32), (0, .36), (-.06, .32), (-.115, .2)] if e > .35 else [(-.1, 0), (.1, 0), (.108, e), (-.108, e)], .022, at(.72), MATS['gunmetal'], q, .004); return at(s.get('grip', -.1)), at(s.get('grip_left', .3))


def longgun(P, yaw, pitch):
    """A Widow's rifle: longer than she is, brass telescope, bone inlay."""
    if not kit.POSE.get('s'): P, yaw, pitch = carry('fusil', P, yaw, pitch)
    at, q = along(P, yaw, pitch); wood, steel, brass = M('timber'), MATS['gunmetal'], MATS['bronze']
    tube([at(-.4, 0, -.1), at(-.22, 0, -.055), at(-.02)], .052, wood, .03); plate([(-.05, 0), (.05, 0), (.06, .05), (-.06, .05)], .03, at(-.44, 0, -.1), M('bone'), q, .004); tube([at(-.02), at(.3), at(.62)], .034, wood, .024); cyl(.025, .02, 1.15, at(0, 0, .03), steel, q, 8, 0); cyl(.034, .034, .12, at(1.12, 0, .03), brass, q, 10, .004)
    cyl(.026, .03, .34, at(-.02, 0, .1), brass, q, 10, .004); ring(.03, .008, at(.32, 0, .1), M('dark'), q); [ring(.034, .01, at(x, 0, .015), brass, q) for x in (.22, .42, .6)]; [tube([at(.62, 0, .0), at(.68, s * .09, -.2)], .011, steel) for s in (-1, 1)]; return at(-.03, 0, -.03), at(.34, 0, -.02)


def dame(loc, rot=0, army='red', step=0.0, widow=False, who=0):
    """Fossoyeuse: buries, heals, never without her lantern. Veuve (`widow`): black crepe and a rifle longer than she is. `who` picks the woman."""
    kit.POSE['pole'] = False; kit.POSE['A'] = .2; cast(army); m = lambda n: MATS[n]; w = math.sin(step * 2 * math.pi) * .17; flap = .05 + abs(w) * .4; g = group('dame', loc, rot, ((1.3, 1.36, 1.24), (1.42, 1.38, 1.46))[widow][who]); new = kit.POSE.get('new') and not widow
    if new: kit.POSE['given'] = Q.pose(who)
    leather, bone, boots, belt, dye, chalk, night, bronze = M('leather'), M('bone'), m('boots'), m('belt'), m('coat0'), m('chalk'), m('night'), m('bronze'); sh = lambda s, wide=.88, lean=.08: (lean * .36, s * .19 * wide, .925)
    crepe = surf('crepe', ['#2b2735', '#383344', '#211e2a'], 0, .7, .1, '#7f7896', .5, .022, grime=.7, streak=.3, streak_col='#0e0b14', dust=.16, bump=.45); lace = surf('lace', ['#5a5468', '#6d6680', '#48435a'], 0, .8, .1, '#b0a8c4', .5, .02, grime=.7, dust=.1, bump=.5)
    if not widow:
        if who == 0:  # pale veil to the knees, lantern held out, shovel on the shoulder
            stride(step, w, night, boots, .86, .3, .1); torso(leather, .88, .95, .08); greatcoat(.72, .32 if new else .1, .118, .27, leather, flap, .7, 3, 9, .05, .16); greatcoat(.7, .4 if new else .22, .125, .2, chalk, flap * .6, 2.55, 6, 4, .03, .06); greatcoat(1.03, .78, .08, .235, dye, .03, .6, 5, 7, .05, .12); ring(.124, .026, (.01, 0, .66), dye)
            head((.05, 0, 1.13), m('skin2'), None, None, .95); ball(.11, (.0, 0, 1.16), chalk, (1.02, .95, 1.02), 3); greatcoat(1.2, .6 if new else .3, .085, .25, chalk, .16 + abs(w) * .3, 1.05, 8, 8, .04, .16); ring(.1, .015, (.02, 0, 1.21), dye, (0, .22, 0))
            if new: Q.tools(who, leather, chalk, m('skin2'), .052, .88); J.finish_(); return g
            a, b = spade((-.02, -.2, .84), math.pi, .75); hold(sh(-1), (.13, -.2, .72), leather, chalk, m('skin2'), .052); hold(sh(1), (.38, .22, .86), leather, chalk, m('skin2'), .052); tube([(.38, .22, .84), (.42, .22, .95), (.5, .22, .92)], .014, M('iron')); lantern((.5, .22, .68), 1.05)
        elif who == 1:  # tall one in a wide black hat, breeches and high boots, bloody apron, shovel carried like a pike
            stride(step, w, m('drab'), boots, .92, .36, .115); torso(dye, .9, 1.0, .1); greatcoat(.7, .42, .12, .2, dye, flap, 1.2, 4, 7, .04, .14); greatcoat(.69, .4 if new else .27, .128, .19, chalk, flap * .5, 2.5, 7, 4, .03, .06); ring(.126, .024, (.012, 0, .66), belt); ring(.1, .035, (.03, 0, 1.0), chalk, (0, .15, 0)); straps(leather, .1)
            head((.06, 0, 1.13), m('skin1'), m('hair0'), None, .95); tube([(-.04, .03, 1.12), (-.12, .06, 1.0), (-.13, .06, .8), (-.11, .05, .68)], .042, m('hair0'), .015); lathe_(((.235, .015), (.22, .0), (.11, .02), (.098, .11), (.07, .145), (0, .15)), (.03, 0, 1.19), night, (.08, -.12, 0), 22, .012, True); ring(.103, .016, (.03, 0, 1.235), dye, (.08, -.12, 0)); tube([(-.03, .1, 1.24), (-.13, .16, 1.33), (-.24, .17, 1.3)], .03, bone, .008)
            if new: Q.tools(who, dye, chalk, leather, .055, .9); J.finish_(); return g
            a, b = spade((.1, -.21, .7), .1, .62); hold(sh(-1, .9), a, dye, chalk, leather, .055); hold(sh(1, .9), b, dye, chalk, leather, .055); lantern((-.06, .23, .4), .85); tube([(-.06, .2, .64), (-.06, .23, .57)], .012, M('iron'))
        else:  # stout elder: silver bun, short mantle, salve bottles across the chest, medicine chest on her back
            stride(step, w, m('greywool'), boots, 1.0, .22, .115); torso(m('shirt'), .98, 1.06, .1, .02); greatcoat(.72, .34 if new else .16, .14, .3, m('greywool'), flap, .5, 9, 8, .02, .15); greatcoat(.71, .42 if new else .26, .145, .23, leather, flap * .5, 2.4, 4, 4, .02, .05); greatcoat(1.04, .74, .09, .27, dye, .04, .75, 6, 7, .03, .12); ring(.15, .024, (.01, 0, .66), belt)
            head((.06, 0, 1.12), m('skin0'), m('hair1'), None, .98); ball(.062, (-.07, 0, 1.23), m('hair1'), (1, 1, .9), 2); tube([(-.1, -.05, 1.25), (-.05, .06, 1.24)], .01, bone); [cyl(.024, .02, .075, (.135 - .012 * abs(k), -.1 + .055 * k, .74 + .045 * k), (m('coat2'), bronze, chalk)[k % 3], (0, .1, 0), 8, .004) for k in range(5)]
            crate((-.24, 0, .6), .3, 1.57); box((.03, .06, .16), (-.355, 0, .66), chalk, bevel=.004); box((.03, .16, .06), (-.355, 0, .71), chalk, bevel=.004)
            if new: Q.tools(who, m('shirt'), leather, m('skin0'), .06, 1.0); J.finish_(); return g
            a, b = spade((-.05, .3, .8), math.pi + .2, .95); hold(sh(1, 1.0), (.1, .27, .74), m('shirt'), leather, m('skin0'), .06); hold(sh(-1, 1.0), (.36, -.22, .82), m('shirt'), leather, m('skin0'), .06); tube([(.36, -.22, .8), (.4, -.22, .92), (.48, -.22, .89)], .014, M('iron')); lantern((.48, -.22, .65), 1.1)
    else:
        new = kit.POSE.get('new'); hung = V.veil if new else lambda o: o
        if new: kit.POSE['who'] = who; kit.POSE['given'] = V.pose()
        if who == 0:  # tall pointed hennin with a long crepe veil, narrow gown
            stride(step, w, dye if new else night, boots, .8, .3, .09); torso(crepe, .84, .95, .1); greatcoat(.72, .06, .11, .235, crepe, flap, .95 if new else .55, 3, 9, .06, .17); ring(.116, .028, (.01, 0, .66), dye); tube([(-.08, .1, .66), (-.17, .14, .46), (-.24, .12, .22)], .034, dye, .012); greatcoat(1.03, .82, .075, .205, lace, .02, .5, 5, 8, .06, .12)
            head((.06, 0, 1.13), m('skin2'), night, None, .94); lathe_(((.1, 0), (.088, .12), (.055, .3), (.018, .48), (0, .5)), (-.01, 0, 1.17), crepe, (0, -.3, 0), 16, smooth=True); ring(.1, .016, (.0, 0, 1.2), bone, (0, -.3, 0)); hung(greatcoat(1.5, .42, .025, .2, lace, .24 + abs(w) * .3, 1.5, 8, 7, .07, .16)); p = (.17, -.14, .85), .04, .02
        elif who == 1:  # duellist: broad hat tipped low, blood-red ribbon, long coat open on breeches
            stride(step, w, chalk if new else night, boots, .88, .3 if new else .38, .12); torso(crepe, .88, 1.0, .12); greatcoat(.73, .16, .118, .27, crepe, flap + .05, 1.15, 7, 8, .07, .17); ring(.12, .03, (.012, 0, .65), dye); ring(.1, .034, (.03, 0, 1.0), chalk, (0, .2, 0)); straps(leather, .12)
            head((.06, 0, 1.12), m('skin1'), m('hair2'), None, .95); tube([(-.03, .02, 1.13), (-.13, .04, 1.05), (-.17, .05, .88)], .055, m('hair2'), .018); lathe_(((.25, .05), (.24, .02), (.12, .0), (.102, .02), (.095, .12), (.06, .14), (0, .135)), (.03, 0, 1.18), crepe, (.18, -.06, 0), 24, .012, True); ring(.106, .02, (.03, 0, 1.215), dye, (.18, -.06, 0)); tube([(-.06, -.06, 1.22), (-.18, -.1, 1.2), (-.3, -.1, 1.08)], .03, dye, .01); p = (.12, -.19, .72), .07, .1
            if new: hung(greatcoat(1.2, .56, .1, .2, lace, 0, 1.7, 6, 7, .07, .16))  # a mourning veil behind the hat
        else:  # mantilla over a tall bone comb, bare arms, bandolier of long cartridges
            stride(step, w, chalk if new else night, boots, .82, .3, .1); torso(crepe, .86, .96, .1); greatcoat(.71, .1, .114, .25, crepe, flap, .9, 11, 10, .08, .18); greatcoat(.7, .36, .12, .2, dye, flap * .7, 1.9, 5, 6, .06, .1); straps(leather, .1); [cyl(.013, .013, .07, (.142 - .02 * abs(k - 2), .1 - .05 * k, .93 - .055 * k), bronze, (0, .2, 0), 6, 0) for k in range(5)]
            head((.06, 0, 1.13), m('skin0'), m('hair0'), None, .95); plate([(-.09, 0), (.09, 0), (.13, .16), (.07, .22), (0, .245), (-.07, .22), (-.13, .16)], .016, (-.05, 0, 1.18), bone, (.18, 0, math.pi / 2), .004); hung(greatcoat(1.4, .62, .06, .24, lace, .12 + abs(w) * .3, 1.2, 4, 9, .06, .16)); ball(.036, (.02, .1, 1.21), dye, sub=2); p = (.16, -.17, .8), -.02, .05
        a, b = V.rifle(longgun, along, *p) if new else longgun(*p); sleeve = crepe if who < 2 else m('skin0'); hold(sh(-1), a, crepe, lace, leather, .05, bare=None if who < 2 else sleeve); hold(sh(1), b, crepe, lace, leather, .05, bare=None if who < 2 else sleeve)
        if new: J.finish_()
    return g


# ---- scenery of the missions ----------------------------------------------------

def studs(pts, mat, r=.035):
    """Many rivets in one mesh."""
    bm = bmesh.new()
    for p in pts: bmesh.ops.create_icosphere(bm, subdivisions=1, radius=r, matrix=Matrix.Translation(p))
    return finish(bm, mat)


def boiler(R, z0, rows, h, mat, n=11, seed=1, bulge=0.0):
    """Barrel of bent iron sheets, each a little out of true, lapped and riveted."""
    r = random.Random(seed); bm = bmesh.new(); dots = []; H = rows * h
    for j in range(rows):
        for i in range(n):
            a0 = 2 * math.pi * (i + .5 * (j % 2)) / n; a1 = a0 + 2 * math.pi / n * .992; e = [r.uniform(-.02, .035) for _ in range(4)]; dent = r.uniform(-.09, .0) if r.random() < .35 else 0; g = []
            for t in range(4):
                v = t / 3; z = z0 + h * (j + v * 1.03); g.append([])
                for k in range(8):
                    u = k / 7; a = a0 + (a1 - a0) * u; q = R + bulge * math.sin(math.pi * (z - z0) / H) + (e[0] * (1 - u) + e[1] * u) * (1 - v) + (e[2] * (1 - u) + e[3] * u) * v + .03 * (1 - v) + dent * math.sin(math.pi * u) * math.sin(math.pi * v); g[-1].append(bm.verts.new((q * math.cos(a), q * math.sin(a), z)))
            for A, B in zip(g, g[1:]): [bm.faces.new((A[k], A[k + 1], B[k + 1], B[k])) for k in range(7)]
            for k in range(9): a = a0 + (a1 - a0) * (k + .5) / 9; dots.append(((R + bulge * math.sin(math.pi * (j + .08) / rows) + .045) * math.cos(a), (R + bulge * math.sin(math.pi * (j + .08) / rows) + .045) * math.sin(a), z0 + h * (j + .08)))
            for k in range(4): q = R + bulge * math.sin(math.pi * (j + (k + .7) / 4.6) / rows) + .03; dots.append((q * math.cos(a0 + .035), q * math.sin(a0 + .035), z0 + h * (j + (k + .7) / 4.6)))
    finish(bm, mat, solid=.04); studs(dots, mat, .026)


def sheet_metal():
    surf('hulk', ['#5a2f1d', '#70412a', '#3f2219', '#7d4d33', '#4b3a37', '#643320'], .35, .72, .75, '#b98a68', .75, .035, grime=.85, streak=.85, streak_col='#1d0d08', rust=.72, dust=.4, bump=.75); surf('rail', ['#2f2a2f', '#3d3234', '#4a2c20'], .45, .6, .5, '#94796a', .75, .03, streak=.4, streak_col=RUSTY, rust=.5, dust=.45, bump=.5)
    surf('foam', ['#d5cfc0', '#e8e4d8', '#b9b6a2'], 0, .35, .3, grime=.5, dust=0, bump=.1); surf('weed', ['#26351d', '#3a4a22', '#1a2a1c', '#4c4a1e'], 0, .35, .6, '#8a9a52', .4, .02, grime=.6, dust=0, bump=.4); surf('fish', ['#8fa3ad', '#b4c3c8', '#6d828f'], .7, .25, .3, '#f0f4f2', .6, .02, grime=.4, dust=0, bump=.2); surf('towel', ['#c98f8c', '#d8a49c', '#b87a7c'], 0, .95, .1, grime=.6, streak=.2, dust=.15, bump=.6)


def pool(rx, ry, loc, seed=1, mat=None):
    """Water lying on the ground, ragged shore."""
    bm = bmesh.new(); n = 60; o = seed * 3.3; c = bm.verts.new((0, 0, .02)); q = [bm.verts.new((rx * f * math.cos(a), ry * f * math.sin(a), .004)) for a, f in ((2 * math.pi * k / n, 1 + .55 * noise.noise(Vector((math.cos(2 * math.pi * k / n) * 1.6 + o, math.sin(2 * math.pi * k / n) * 1.6, o)))) for k in range(n))]
    [bm.faces.new((c, q[k], q[(k + 1) % n])) for k in range(n)]; return finish(bm, mat or M('brine'), loc, smooth=True)


def citerne(loc, rot=0, army='red', who=0):
    """Water tower of the Company: a rusted iron tank on stilts. 0 holds dishwater, 1 is Aunt Egerie's bath, 2 holds the sea."""
    sheet_metal(); g = group('citerne', loc, rot); hulk, rail, bronze_, wood, rope_ = MATS['hulk'], MATS['rail'], M('brass'), M('timber'), MATS['rope']; r = random.Random(7 + who); R, z0, rows, h = 1.72, 1.75, 4, .58; top = z0 + rows * h; n = 8; P = lambda k, z, q=1.62: (q * math.cos(2 * math.pi * (k + .5) / n), q * math.sin(2 * math.pi * (k + .5) / n), z)
    for k in range(n):  # stilts leaning in, on stone feet, crossed with tie rods
        a = 2 * math.pi * (k + .5) / n; box((.5, .5, .2), P(k, -.03, 1.86), MATS['masonry'], (0, 0, a + r.uniform(-.2, .2)), .05, .85); tube([P(k, .12, 1.86), P(k, .95, 1.74), P(k, 1.72)], .1, rail, .085); cyl(.17, .15, .1, P(k, .15, 1.86), rail, seg=10)
        if k != 5: tube([P(k, .35, 1.83), P(k + 1, 1.5, 1.66)], .03, rail); tube([P(k + 1, .35, 1.83), P(k, 1.5, 1.66)], .03, rail); m_ = (Vector(P(k, .92, 1.6)) + Vector(P(k + 1, .92, 1.6))) / 2; ball(.07, tuple(m_), rail, sub=1)
        tube([P(k, .9, 1.75), P(k + 1, .9, 1.75)], .045, rail)
    ring(1.66, .11, (0, 0, 1.68), rail); lathe_(((.2, -.62), (.75, -.5), (1.35, -.22), (1.7, .06)), (0, 0, z0), hulk, seg=26, smooth=True); cyl(R - .05, R - .05, rows * h - (.3 if who == 1 else .06), (0, 0, z0), M('dark'), seg=28, bevel=0)
    boiler(R, z0, rows, h, hulk, 11, 3 + who, .05); [ring(R + .07, .05, (0, 0, z0 + h * j), rail) for j in (0, 2)]; ring(R + .08, .075, (0, 0, top + .02), rail)
    band = M('paint', 'teal'); [box((.36, .045, .42), (1.78 * math.cos(a), 1.78 * math.sin(a), z0 + 1.28), band, (0, 0, a + math.pi / 2), .01) for a in (-2.2, -1.95, -1.7)[:who + 1]]  # one, two or three painted marks
    tube([(0, 0, z0 - .55), (0, 0, .85), (0, -.35, .62), (0, -1.5, .62)], .16, rail); [cyl(.23, .23, .06, (0, y, .62), rail, (math.pi / 2, 0, 0), 14) for y in (-.55, -1.3)]; ball(.2, (0, -1.62, .62), bronze_, (1, 1.1, 1), 2); tube([(0, -1.7, .62), (0, -1.98, .62), (0, -2.02, .36)], .085, bronze_, .1); cyl(.035, .035, .3, (0, -1.62, .76), bronze_, seg=8); ring(.17, .03, (0, -1.62, 1.06), M('paint', 'red')); [tube([(-.17 * c, -1.62 - .17 * s, 1.06), (.17 * c, -1.62 + .17 * s, 1.06)], .018, M('paint', 'red')) for c, s in ((1, 0), (0, 1))]
    a = -2.55; e = inner(1, (0, 0, 0)); e.rotation_euler.z = a; [tube([(2.14, s * .2, 0), (1.93, s * .2, 1.7), (1.9, s * .2, top + .25), (1.6, s * .2, top + .38)], .035, rail) for s in (-1, 1)]; [tube([(2.13 - .22 * min(1, z / 1.7), -.2, z), (2.13 - .22 * min(1, z / 1.7), .2, z)], .024, rail) for z in [.25 + .29 * k for k in range(14)]]; kit._parent = g
    tube([(1.72 * math.cos(-.5), 1.72 * math.sin(-.5), top - .3), (2.02 * math.cos(-.5), 2.02 * math.sin(-.5), top - .5), (2.05 * math.cos(-.5), 2.05 * math.sin(-.5), 1.0), (2.1 * math.cos(-.5), 2.1 * math.sin(-.5), 0)], .09, rail); [ring(.11, .03, (2.04 * math.cos(-.5), 2.04 * math.sin(-.5), z), rail) for z in (1.1, 2.2, 3.2)]
    if who != 1:  # patched conical roof with a hatch
        bm = bmesh.new(); c = 13
        for i in range(c):
            a0, a1 = 2 * math.pi * i / c, 2 * math.pi * (i + 1.04) / c; d = [r.uniform(-.02, .04) for _ in range(4)]
            v = [bm.verts.new((q * math.cos(t), q * math.sin(t), z + e_)) for q, t, z, e_ in ((1.88, a0, top - .02, d[0]), (1.88, a1, top - .02, d[1]), (1.1, a1, top + .34, d[2]), (1.1, a0, top + .34, d[3]))]; u = [bm.verts.new((q * math.cos(t), q * math.sin(t), z)) for q, t, z in ((1.12, a0, top + .36), (1.12, a1, top + .36), (.3, a1, top + .72), (.3, a0, top + .72))]; bm.faces.new(v); bm.faces.new(u)
        finish(bm, hulk, solid=.045); studs([(q * math.cos(2 * math.pi * k / (c * 5)), q * math.sin(2 * math.pi * k / (c * 5)), z) for q, z in ((1.8, top + .05), (1.18, top + .36)) for k in range(c * 5)], rail, .03); cyl(.34, .3, .22, (0, 0, top + .68), rail, seg=16)
        if who == 0: finial((0, 0, top + .86), 1.1)
    else:  # open top: scummy bath water, foam, towels over the rim, a back brush as long as a mast
        cyl(R - .06, R - .06, .04, (0, 0, top - .22), surf('bath', ['#8f9a86', '#a3a78c', '#7d8c7c'], 0, .12, .1, grime=.2, dust=0, bump=.25), seg=36, bevel=0); [ball(q, (d * math.cos(a), d * math.sin(a), top - .18), MATS['foam'], (1, 1, .6), 2) for a, d, q in [(r.random() * 6.28, 1.5 * r.random() ** .4, r.uniform(.07, .24)) for _ in range(75)]]
        for a, w_, l in ((-1.15, .75, 1.1), (-2.0, .55, .8)): q = R + .13; cloth(w_, l, (q * math.cos(a), q * math.sin(a), top + .1), MATS['towel'] if l > 1 else MATS['chalkrag'] if 'chalkrag' in MATS else MATS['foam'], a + math.pi / 2, .08, .06, 3, 4, holes=0)
        tube([(.5, .5, top - .2), (1.25, .95, top + .75), (1.9, 1.35, top + 1.55)], .06, wood); q = inner(1, (2.1, 1.47, top + 1.78)); q.rotation_euler = (0, -.75, .6); box((.7, .3, .12), (0, 0, 0), wood, bevel=.04); box((.62, .24, .14), (0, 0, -.13), MATS['foam'], bevel=.02); kit._parent = g
        tube([(-1.75, .3, 2.2), (-1.95, .35, top + .9), (-1.5, .2, top + 1.4), (-.75, .1, top + 1.35)], .075, bronze_); lathe_(((.06, 0), (.12, -.08), (.3, -.22), (.32, -.27), (0, -.27)), (-.72, .1, top + 1.36), bronze_, seg=18)
    if who == 0:  # suds pushing the roof up, and the washing-up still to do
        for a in (-1.35, -.95, -2.75, .4, 2.0): [ball(r.uniform(.07, .19), (1.8 * math.cos(a + r.uniform(-.22, .22)), 1.8 * math.sin(a + r.uniform(-.22, .22)), top - .02 - abs(r.gauss(0, .32))), MATS['foam'], sub=2) for _ in range(15)]
        crate((1.55, -2.0, 0), .62, .3); [lathe_(((.02, 0), (.13, .005), (.21, .035), (.2, .045), (.12, .02), (0, .02)), (1.52 + r.uniform(-.03, .03), -2.0 + r.uniform(-.03, .03), .46 + .038 * k), MATS['foam'], (r.uniform(-.06, .06), r.uniform(-.06, .06), 0), 18) for k in range(9)]; pool(.75, .42, (.15, -2.25, 0), 4, surf('slops', ['#6d6a4c', '#7f7a58', '#58583f'], 0, .1, .1, grime=.2, dust=0, bump=.2)); [ball(r.uniform(.04, .09), (.1 + r.uniform(-.45, .5), -2.25 + r.uniform(-.2, .2), .02), MATS['foam'], (1, 1, .6), 1) for _ in range(16)]
    elif who == 1: pool(.5, .3, (.05, -2.15, 0), 6, MATS['bath']); barrel((1.5, -1.95, 0), .24, .5); box((.42, .3, .16), (.95, -2.25, 0), surf('soap', ['#c58a94', '#d49ca2'], 0, .35, .2, grime=.4, dust=.1, bump=.1), (0, 0, .4), .06)
    else:  # weed, barnacles, chains, and somebody's tail out of the hatch
        for k in range(26):
            a = r.choice((-1.6, -1.25, -.75, -2.3, .3, 2.4, -2.0)) + r.uniform(-.16, .16); L = r.uniform(.35, 1.25); q = R + .1; z = top + .02; tube([((q + .03 * i) * math.cos(a + .05 * math.sin(i * 2 + k)), (q + .02 * i) * math.sin(a + .05 * math.sin(i * 2 + k)), z - L * i / 3) for i in range(4)], r.uniform(.025, .05), MATS['weed'], .012)
        [lathe_(((q, 0), (q * .6, q * .8), (q * .35, q * .7)), (1.76 * math.cos(a), 1.76 * math.sin(a), z), M('bone'), (0, math.pi / 2, a), 9) for a, z, q in [(r.gauss(-1.5, .55), z0 + abs(r.gauss(0, .5)), r.uniform(.04, .1)) for _ in range(70)]]
        links([(1.86 * math.cos(a), 1.86 * math.sin(a), top - .45 - .75 * k / 14) for k, a in enumerate([-2.9 + 2.6 * i / 14 for i in range(15)])], rail, .1, .032); box((.36, .16, .4), (1.95 * math.cos(-1.6), 1.95 * math.sin(-1.6), top - 1.2), bronze_, (0, 0, 0), .04); ring(.13, .035, (1.95 * math.cos(-1.6), 1.95 * math.sin(-1.6), top - .8), rail, (math.pi / 2, 0, 0))
        f = MATS['fish']; tube([(.0, 0, top + .75), (.02, -.03, top + 1.1), (.1, -.08, top + 1.4)], .2, f, .06); [plate([(0, 0), (.1, .04), (.3, .42), (.12, .34), (0, .2)], .03, (.1, -.08, top + 1.33), f, (0, s * .35, 0 if s > 0 else math.pi), .005) for s in (-1, 1)]; [tube([(.36 * math.cos(a), .36 * math.sin(a), top + .85), (.62 * math.cos(a), .62 * math.sin(a), top + .7), (.95 * math.cos(a), .95 * math.sin(a), top + .45)], .05, MATS['weed'], .02) for a in (-1.2, -2.4, .3)]
        pool(1.0, .55, (.15, -2.3, 0), 8); [ball(r.uniform(.03, .07), (.15 + r.uniform(-.7, .7), -2.3 + r.uniform(-.3, .3), .0), MATS['foam'], (1, 1, .5), 1) for _ in range(12)]; lathe_(((0, 0), (.05, .02), (.09, .12), (.02, .3)), (.95, -2.15, .02), M('bone'), (1.2, .3, 0), 10)
    return g


def vanne(loc, rot=0, army='red', who=0):
    """The great valve: a red wheel taller than two men on a pipe as thick as a barrel. 1 = open, water pouring out of a bronze mouth."""
    sheet_metal(); g = group('vanne', loc, rot); hulk, rail, brass, red_, st, mo = MATS['hulk'], MATS['rail'], MATS['bronze'] if 'bronze' in MATS else M('brass'), M('paint', 'red'), MATS['masonry'], MATS['mortar']; r = random.Random(5); q = (0, math.pi / 2, 0)
    drum(1.25, 1.12, .42, (-.35, .1, 0), st, mo, 5); coping([(-.35 + 1.16 * math.cos(a), .1 + 1.16 * math.sin(a), .42) for a in [k * math.pi / 8 for k in range(17)]], st, 6, .26, .1, (.3, .45)); [box((.34, .9, .5), (x, .25, 0), st, (0, 0, r.uniform(-.06, .06)), .05, .8) for x in (-2.1, 1.35)]
    lathe_(((.44, 0), (.46, .6), (.44, 1.6), (.46, 3.0), (.44, 3.9)), (-2.7, .25, .85), hulk, q, 22, smooth=True); studs([(-2.7 + x, .25 + .48 * math.cos(a), .85 + .48 * math.sin(a)) for x in (.2, .85, 2.9, 3.3) for a in [k * math.pi / 9 for k in range(18)]], rail, .035)
    for x in (-2.45, -1.45, .75, 1.15): cyl(.62, .62, .11, (x, .25, .85), rail, q, 22); studs([(x + d, .25 + .54 * math.cos(a), .85 + .54 * math.sin(a)) for d in (-.02, .13) for a in [k * math.pi / 6 for k in range(12)]], brass, .042)
    ball(.72, (-.35, .2, .9), hulk, (1.1, 1, 1), 3); ring(.7, .07, (-.35, .2, .95), rail)
    tube([(1.2, .25, .85), (1.8, .2, .9), (2.05, -.2, .95), (2.1, -.6, .9)], .4, hulk, .34); cyl(.5, .5, .1, (2.1, -.55, .9), rail, (math.pi / 2, 0, 0), 20); leviathan((2.1, -.72, .78), 1.0, -math.pi / 2, .05, .035)  # the mouth
    e = inner(1, (-.35, -.1, 1.15)); e.rotation_euler = (.62, 0, 0); cyl(.42, .3, .45, (0, 0, .1), rail, seg=16); studs([(.38 * math.cos(a), .38 * math.sin(a), .22) for a in [k * math.pi / 5 for k in range(10)]], brass, .045); cyl(.13, .12, .95, (0, 0, .45), brass, seg=12)
    turn = inner(1, (0, 0, 1.25)); turn.rotation_euler.z = .1 if who == 0 else .62; ring(1.28, .1, (0, 0, 0), red_); ring(1.28, .035, (0, 0, .1), brass); cyl(.27, .24, .24, (0, 0, -.12), brass, seg=16); ball(.17, (0, 0, .12), brass, (1, 1, .7), 2)
    for k in range(8): a = k * math.pi / 4; c, s = math.cos(a), math.sin(a); tube([(.2 * c, .2 * s, 0), (.7 * c, .7 * s, .0), (1.25 * c, 1.25 * s, 0)], .06, red_, .07); tube([(1.3 * c, 1.3 * s, 0), (1.5 * c, 1.5 * s, 0), (1.66 * c, 1.66 * s, 0)], .07, M('timber'), .05); ball(.075, (1.7 * c, 1.7 * s, 0), brass, sub=2)
    kit._parent = g
    if who == 0:
        links([(-1.35, -.95, 1.75), (-1.7, -1.05, .95), (-1.75, -1.0, .1), (-1.2, -1.3, .06)], rail, .1, .032); pool(.3, .2, (2.1, -1.75, 0), 3)
    else:
        jet = surf('jet', ['#6fb3b0', '#a9d8d2', '#4b9694', '#d9f0ea'], 0, .18, .25, grime=.15, dust=0, bump=.5); foam = MATS['foam']
        for q_, mat, o in ((1.0, jet, 0), (.72, foam, 4)):  # one thick rope of water, torn into strands as it falls
            rows = []
            for i in range(15):
                t = i / 14; y, z = -.9 - 1.25 * t, .86 + .12 * t - .98 * t * t; w_ = q_ * (.17 + .16 * t); h_ = q_ * (.13 + .1 * t * t); rows.append([(2.1 + w_ * math.cos(a) * (1 + (.12 + .5 * t) * noise.noise(Vector((math.cos(a) * 3 + o, math.sin(a) * 3, t * 1.5)))), y - h_ * math.sin(a) * .7 * t, z + h_ * math.sin(a) * (1 + .4 * noise.noise(Vector((a * 2, t * 3, 7 + o)))) + .02 * (1 - q_)) for a in [2 * math.pi * k / 26 for k in range(26)]])
            loft(rows, mat, smooth=True)
        pool(1.7, 1.0, (1.5, -2.35, 0), 9); [ball(r.uniform(.05, .16), (2.1 + r.gauss(0, .38), -2.25 + r.gauss(0, .24), .03), foam, (1, 1, .7), 2) for _ in range(46)]; [ball(r.uniform(.02, .05), (2.1 + r.gauss(0, .45), -2.1 + r.gauss(0, .3), abs(r.gauss(.2, .25))), jet, sub=1) for _ in range(40)]
        tube([(-.35, -.75, .7), (-.35, -1.1, 1.1), (-.5, -1.4, .02)], .035, jet, .05); pool(.45, .25, (-.5, -1.45, 0), 5)
    return g
