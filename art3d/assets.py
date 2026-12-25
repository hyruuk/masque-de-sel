"""Our buildings and units, built from the kit. Everything faces +X at rotation 0."""
import math, random
from kit import *


def slab(nx, ny, seed=0):
    r = random.Random(seed)
    for i in range(nx):
        for j in range(ny):
            edge = i in (0, nx - 1) or j in (0, ny - 1); corner = i in (0, nx - 1) and j in (0, ny - 1)
            if corner or (edge and r.random() < 0.34):  # broken rim: rubble instead of a clean tile
                for _ in range(4):
                    s = r.uniform(.14, .4); box((s, s * r.uniform(.6, 1), .1), (i - (nx - 1) / 2 + r.uniform(-.5, .4), j - (ny - 1) / 2 + r.uniform(-.5, .4), -.06), M('slab'), (r.uniform(-.2, .2), r.uniform(-.2, .2), r.uniform(0, 3)), .02)
                continue
            x, y = i - (nx - 1) / 2, j - (ny - 1) / 2; cut = r.random()
            parts = [(x, y, .97, .97)] if cut < .45 else [(x - .25, y, .47, .97), (x + .25, y, .47, .97)] if cut < .7 else [(x, y - .25, .97, .47), (x - .25, y + .25, .47, .47), (x + .25, y + .25, .47, .47)]
            for px, py, w, d in parts:
                box((w, d, 0.12), (px, py, -0.075 + r.random() * 0.035 - (.03 if edge else 0)), M('slab'), (r.uniform(-.025, .025), r.uniform(-.025, .025), r.uniform(-.02, .02)), 0.025)


def nef(loc, rot=0, army='red'):
    """Headquarters: a stranded flagship rebuilt as a fortress-cathedral."""
    g = group('nef', loc, rot); slab(11, 8, 1)
    torn = lambda i, j: 0.42 < i < 0.8 and (j < 0.17 or j > 0.83) and math.sin(i * 60 + j * 9) > -0.1
    hull(9.2, 3.7, 1.75, (0.5, 0, 0.25), M('timber'), gaps=torn)
    for k in range(9):  # iron bands round the hull, bone ribs rising from it
        x = -2.6 + k * 0.72; w = 1.8 * (1 if k < 6 else 1 - (k - 5) * 0.13)
        tube([(x, -w, 1.7), (x, -w * 0.98, 0.95), (x, -w * 0.62, 0.42)], 0.07, M('iron'))
        tube([(x, w, 1.7), (x, w * 0.98, 0.95), (x, w * 0.62, 0.42)], 0.07, M('iron'))
        if k > 2:
            for s in (-1, 1):
                tube([(x, s * w, 1.6), (x, s * w * 1.06, 2.5), (x + 0.1, s * w * 0.62, 3.25), (x + 0.15, 0, 3.45)], 0.1, M('bone'), 0.06)
    box((5.6, 0.14, 0.14), (0.9, 0, 3.4), M('iron'))
    box((5.2, 2.7, 0.12), (0.2, 0, 1.55), M('timber'), bevel=0.02)
    # Deck: engines, tanks and hatches between the ribs.
    for x in (0.2, 1.3, 2.4):
        cyl(0.42, 0.42, 1.4, (x, -0.7, 2.05), M('iron'), (-math.pi / 2, 0, 0), 20)
        for y in (-0.55, 0.0, 0.5):
            ring(0.44, 0.04, (x, y, 2.05), M('brass'), (math.pi / 2, 0, 0))
        box((0.3, 0.3, 0.7), (x + 0.55, 0.3, 1.65), M('dark')); lantern((x + 0.55, 0.3, 2.35), 1.2)
    # Stern keep: three towers, rose window, great door.
    box((2.9, 3.6, 2.7), (-3.4, 0, 0.1), M('stone'), taper=0.96, bevel=0.04)
    box((3.1, 3.8, 0.12), (-3.4, 0, 2.75), M('dark'))
    plate([(-1.75, 0), (1.75, 0), (0, 1.9)], 2.7, (-4.75, 0, 2.85), M('slate'), (0, 0, -math.pi / 2), 0.02)
    tower(1.15, 3.7, 2.7, (-4.6, -1.75, 0)); tower(1.15, 3.7, 2.7, (-4.6, 1.75, 0)); tower(1.0, 3.3, 2.1, (-2.1, -1.85, 0)); tower(1.0, 3.3, 2.1, (-2.1, 1.85, 0))
    tower(1.35, 5.2, 3.6, (-3.35, 0, 0.3), 1)
    for y in (-0.62, 0.0, 0.62):
        window(0.34, 1.0, (-3.35 + y * 1.0, -1.82, 1.1), 0)
    box((1.15, 0.5, 1.5), (-3.35, -1.9, 0), M('dark'), taper=0.85); window(0.62, 1.1, (-3.35, -2.16, 0.12), 0, M('lamp'))
    for x in (-4.1, -2.6):
        box((0.26, 1.0, 1.9), (x, -2.15, 0), M('stone'), taper=0.8, taper_y=0.25)
    # Masts, torn sails, bowsprit figurehead.
    for x, h, s in ((0.1, 5.6, 1), (2.4, 4.9, 2)):
        cyl(0.13, 0.06, h, (x, 0, 1.5), M('timber'), seg=10); box((0.09, 3.1, 0.09), (x, 0, h * 0.94 + 0.6), M('timber'))
        sail(2.8, 1.9, (x + 0.08, 0, h * 0.94 + 0.6), M('cloth', army), math.pi / 2, 0.45, 0.45, s); finial((x, 0, h + 1.4), 0.9)
        for y in (-1.5, 1.5):
            tube([(x, 0, h + 1.2), (x + 0.4, y, 1.75)], 0.018, M('dark'))
    tube([(4.6, 0, 2.7), (5.6, 0, 3.5), (6.1, 0, 4.2)], 0.17, M('bone'), 0.04)
    ball(0.3, (5.1, 0, 3.05), M('bone'), (1.3, 0.8, 0.9)); lantern((5.35, 0, 2.55), 1.8)
    # Clutter that gives scale.
    for x, y, h in ((2.2, -2.6, 0.5), (2.8, -2.9, 0.36), (3.6, 2.6, 0.45), (-0.6, -2.7, 0.4)):
        box((0.6, 0.5, h), (x, y, 0.08), M('timber'), (0, 0, x)); cyl(0.2, 0.2, 0.5, (x + 0.6, y + 0.1, 0.08), M('iron'), seg=12)
    tube([(-1.4, -1.95, 0.5), (-0.4, -2.35, 0.3), (1.0, -2.3, 0.3), (1.6, -1.6, 0.6)], 0.1, M('iron')); tube([(-1.4, -1.95, 0.8), (-0.2, -2.15, 0.6), (0.9, -2.0, 0.7)], 0.06, M('brass'))
    return g


def condenseur(loc, rot=0, army='red'):
    """Draws water out of the night fog with ribbed sails."""
    g = group('condenseur', loc, rot); slab(5, 5, 2)
    cyl(1.35, 1.2, 0.5, (0, 0, 0.05), M('stone'), seg=12); cyl(1.0, 1.0, 0.25, (0, 0, 0.5), M('iron'), seg=24)
    cyl(0.62, 0.62, 2.0, (0, 0, 0.7), M('water'), seg=24)
    for k in range(8):
        a = k * math.pi / 4; box((0.13, 0.13, 2.15), (0.72 * math.cos(a), 0.72 * math.sin(a), 0.7), M('iron'), (0, 0, a))
    for z in (0.78, 1.65, 2.6):
        ring(0.74, 0.08, (0, 0, z), M('brass'))
    cyl(0.95, 0.5, 0.45, (0, 0, 2.75), M('iron'), seg=16); spire(0.72, 1.7, (0, 0, 3.15))
    for k in range(3):  # fog sails on curved spars
        a = 0.6 + k * 2 * math.pi / 3; c, s = math.cos(a), math.sin(a); p = (1.55 * c, 1.55 * s)
        tube([(0.7 * c, 0.7 * s, 0.6), (*p, 1.5), (2.0 * c, 2.0 * s, 4.1)], 0.08, M('timber'), 0.04)
        o = sail(1.8, 2.4, (1.9 * c, 1.9 * s, 4.0), M('cloth', army), a + math.pi / 2, 0.5, 0.12, 7 + k)
        for j in range(4):
            box((1.8 - j * 0.1, 0.05, 0.05), (1.95 * c, 1.95 * s, 3.9 - j * 0.6), M('bone'), (0, 0, a + math.pi / 2), 0)
    for x, y in ((1.65, -1.5), (-1.75, 1.35)):
        cyl(0.55, 0.55, 0.95, (x, y, 0.05), M('iron'), seg=20); ball(0.55, (x, y, 1.0), M('iron'), (1, 1, 0.55)); ring(0.56, 0.05, (x, y, 0.6), M('brass'))
        cyl(0.16, 0.16, 0.06, (x, y, 1.29), M('water')); tube([(x * 0.7, y * 0.7, 0.4), (x * 0.45, y * 0.45, 0.8), (0, 0, 0.9)], 0.09, M('brass'))
    return g


def saline(loc, rot=0, army='red'):
    """Refinery: raw salt in, living salt out."""
    g = group('saline', loc, rot); slab(7, 6, 3)
    box((3.2, 2.6, 1.7), (-1.1, 0.8, 0.05), M('stone'), bevel=0.04); box((3.35, 2.75, 0.12), (-1.1, 0.8, 1.72), M('dark'))
    for k in range(3):  # saw-tooth roof with glowing skylights
        x = -2.15 + k * 1.05
        plate([(-0.52, 0), (0.52, 0), (0.42, 0.85)], 2.5, (x, -0.45, 1.8), M('iron'), bevel=0.02)
        box((0.05, 2.2, 0.42), (x + 0.5, 0.8, 1.92), M('window'), (0, -0.12, 0), 0)
    for x, h in ((-2.5, 4.4), (-1.75, 3.6)):
        cyl(0.36, 0.24, h, (x, 2.0, 0.05), M('stone'), seg=14); [ring(0.31 - 0.02 * i, 0.05, (x, 2.0, h * (0.45 + 0.25 * i)), M('iron')) for i in range(3)]
        cyl(0.2, 0.2, 0.05, (x, 2.0, h + 0.03), M('window'))
    for x in (-2.1, -1.1, -0.1):
        window(0.4, 0.95, (x, -0.5, 0.35), 0)
    salt = worn('saltpile', '#e6dccf', 0, 0.8, None, 0, 0, 0, None, bump=0.6, vary=0.15)
    for x, y in ((1.75, 1.35), (1.75, -1.35)):  # evaporation pans with rotating rakes
        cyl(1.12, 1.12, 0.42, (x, y, 0.05), M('iron'), seg=28); cyl(1.0, 1.0, 0.05, (x, y, 0.43), M('brine') if y > 0 else salt, seg=28); [rock(random.Random(k).uniform(.06, .17), (x + .88 * math.cos(k * .9), y + .88 * math.sin(k * .9), .47), salt, k, .4) for k in range(7)]
        ring(1.12, 0.07, (x, y, 0.48), M('brass')); cyl(0.12, 0.1, 0.8, (x, y, 0.4), M('dark')); box((2.1, 0.09, 0.09), (x, y, 1.0), M('iron'), (0, 0, 0.5 + y))
    cyl(0.75, 0.05, 0.62, (1.75, -1.35, 0.42), salt, seg=18, bevel=0)
    box((2.6, 0.5, 0.1), (0.25, -1.35, 0.95), M('dark'), (0, 0.32, 0)); [box((0.09, 0.4, 0.7 + 0.28 * i), (-0.7 + 0.75 * (2 - i), -1.35, 0.05), M('iron')) for i in range(3)]
    for k in range(6):
        ball(0.13, (-0.85 + k * 0.36, -1.35, 1.42 - k * 0.12), salt, sub=2)
    cyl(0.8, 0.05, 0.6, (-2.3, -1.75, 0.03), salt, seg=16, bevel=0); cyl(0.55, 0.04, 0.42, (-1.4, -2.0, 0.03), salt, seg=14, bevel=0)
    tube([(0.6, 1.4, 0.6), (0.4, 1.5, 1.3), (-0.2, 1.5, 1.6)], 0.12, M('brass')); lantern((0.55, -0.55, 1.3), 1.4)
    return g


def dortoir(loc, rot=0, army='red'):
    """Barracks under an overturned hull."""
    g = group('dortoir', loc, rot); slab(7, 4, 4)
    box((4.6, 2.0, 0.95), (-0.1, 0, 0.05), M('stone'), bevel=0.04)
    hull(6.0, 2.8, 1.5, (0, 0, 2.6), M('timber'), (math.pi, 0, 0), 0.0, 0.93, sheer=0.12)
    box((5.4, 0.16, 0.2), (-0.1, 0, 2.52), M('iron'))
    for k in range(6):
        x = -2.3 + 0.86 * k; tube([(x, -1.42, 1.05), (x, -1.2, 2.0), (x, 0, 2.7), (x, 1.2, 2.0), (x, 1.42, 1.05)], 0.07, M('iron')); cyl(0.07, 0, 0.42, (x, 0, 2.66), M('bone'), seg=6, bevel=0)
    for x in (-1.9, -0.9, 0.9, 1.9):
        window(0.34, 0.68, (x, -1.02, 0.2), 0)
    box((0.95, 0.7, 1.35), (0, -1.15, 0.05), M('stone'), taper=0.9); window(0.5, 0.95, (0, -1.5, 0.12), 0, M('lamp')); spire(0.8, 1.0, (0, -1.15, 1.4))
    for x in (-2.6, 2.6):
        cyl(0.05, 0.04, 2.5, (x, -1.5, 0), M('dark'), seg=8); sail(0.6, 1.4, (x, -1.53, 2.4), M('cloth', army), 0, 0.06, 0.4, 11 + int(x)); finial((x, -1.5, 2.4), 0.7)
    lantern((0.72, -1.5, 0.9), 1.1); lantern((-0.72, -1.5, 0.9), 1.1)
    return g


def phare(loc, rot=0, army='red'):
    """Defence tower: a lighthouse whose lamp burns."""
    g = group('phare', loc, rot); slab(3, 3, 5)
    cyl(1.0, 0.85, 0.5, (0, 0, 0.05), M('stone'), seg=8); cyl(0.74, 0.46, 3.3, (0, 0, 0.5), M('stone'), seg=16)
    for z in (1.3, 2.4):
        cyl(0.74 - (z - 0.5) * 0.085 + 0.02, 0.72 - z * 0.085 + 0.02, 0.4, (0, 0, z), M('paint', army), seg=16)
    cyl(0.72, 0.8, 0.16, (0, 0, 3.75), M('iron'), seg=16); cyl(0.34, 0.34, 0.6, (0, 0, 3.9), M('lamp'), seg=12)
    for k in range(8):
        a = k * math.pi / 4; box((0.06, 0.06, 0.62), (0.44 * math.cos(a), 0.44 * math.sin(a), 3.9), M('dark'), bevel=0); box((0.04, 0.04, 0.3), (0.74 * math.cos(a), 0.74 * math.sin(a), 3.9), M('brass'), bevel=0)
    cyl(0.6, 0.0, 0.95, (0, 0, 4.5), M('slate'), seg=8); finial((0, 0, 5.3), 0.9); window(0.3, 0.6, (0, -0.72, 0.62), 0)
    return g


def pennant(w, h, loc, mat):
    """Flag streaming back from its pole, with a torn swallow tail."""
    bm = bmesh.new(); A, B = 16, 8; g = []
    for i in range(A + 1):
        u = i / A; g.append([])
        for j in range(B + 1):
            v = j / B - 0.5; x = u * w * (1 - 0.32 * u * (1 - abs(v) * 2)); g[i].append(bm.verts.new((-x, 0.09 * u * math.sin(u * 7 + v), v * h * (1 - 0.15 * u) - 0.1 * u * u)))
    for i in range(A):
        for j in range(B): bm.faces.new((g[i][j], g[i + 1][j], g[i + 1][j + 1], g[i][j + 1]))
    return finish(bm, mat, loc, smooth=True, solid=0.015)


def carene(loc, rot=0, army='red'):
    """Battle tank: an overturned keel for armour, a bone ram at the prow."""
    g = group('carene', loc, rot)
    for s in (-1, 1):  # tracks with road wheels and guards
        box((2.3, 0.3, 0.44), (0, s * 0.68, 0.08), M('dark'), bevel=0.12)
        half, rad = 0.98, 0.27; per = 4 * half + 2 * math.pi * rad; n = 44
        for k in range(n):  # links laid along the belt's oval path
            q = k / n * per
            if q < 2 * half: px, pz, a = -half + q, 0.3 + rad, 0
            elif q < 2 * half + math.pi * rad: t = (q - 2 * half) / rad; px, pz, a = half + rad * math.sin(t), 0.3 + rad * math.cos(t), t
            elif q < 4 * half + math.pi * rad: px, pz, a = half - (q - 2 * half - math.pi * rad), 0.3 - rad, math.pi
            else: t = (q - 4 * half - math.pi * rad) / rad; px, pz, a = -half - rad * math.sin(t), 0.3 - rad * math.cos(t), math.pi + t
            box((0.105, 0.5, 0.055), (px, s * 0.68, pz - 0.027), M('dark'), (0, a, 0), 0.012)
        for k in range(5):
            cyl(0.2, 0.2, 0.07, (-0.88 + k * 0.44, s * 0.88 - (0.07 if s < 0 else 0), 0.29), M('iron'), (-math.pi / 2, 0, 0), 14); ball(0.06, (-0.88 + k * 0.44, s * 0.95, 0.29), M('dark'), sub=2)
        box((2.6, 0.5, 0.06), (0, s * 0.68, 0.64), M('paint', army), bevel=0.02); rivets((-1.2, s * 0.9, 0.71), (1.2, s * 0.9, 0.71), 9, r=0.026)
    hull(3.0, 1.25, 0.62, (0, 0, 1.12), M('iron'), (math.pi, 0, 0), 0.0, 0.97, 0.05, 0.1)
    tube([(-1.35, 0, 1.06), (0, 0, 1.16), (1.2, 0, 1.0), (1.72, 0, 0.55)], 0.06, M('brass'), 0.05)
    tube([(1.2, 0.35, 0.55), (1.75, 0.22, 0.5), (2.05, 0, 0.8)], 0.09, M('bone'), 0.02); tube([(1.2, -0.35, 0.55), (1.75, -0.22, 0.5), (2.05, 0, 0.8)], 0.09, M('bone'), 0.02)
    cyl(0.5, 0.42, 0.14, (-0.2, 0, 1.02), M('dark'), seg=18); box((0.95, 0.8, 0.4), (-0.25, 0, 1.14), M('paint', army), taper=0.72, bevel=0.06)
    cyl(0.1, 0.075, 1.5, (0.1, 0, 1.33), M('iron'), (0, math.pi / 2 - 0.04, 0), 14); cyl(0.13, 0.13, 0.24, (1.45, 0, 1.38), M('brass'), (0, math.pi / 2 - 0.04, 0), 14); cyl(0.14, 0.12, 0.4, (0.15, 0, 1.33), M('dark'), (0, math.pi / 2 - 0.04, 0), 14)
    cyl(0.17, 0.17, 0.08, (-0.35, 0.12, 1.54), M('dark')); lantern((-0.62, -0.25, 1.5), 0.9)
    for s in (-0.3, 0.3):
        tube([(-1.3, s, 0.7), (-1.55, s, 0.8), (-1.6, s, 1.25)], 0.06, M('brass'))
    cyl(0.018, 0.014, 1.0, (-0.6, 0.28, 1.5), M('dark'), seg=6, bevel=0); pennant(0.72, 0.36, (-0.6, 0.28, 2.3), M('cloth', army))
    for k in range(3): cyl(0.09, 0.09, 0.42, (-1.02, -0.62 + k * 0.03, 0.8 + k * 0.01), M('robe'), (0, math.pi / 2, 0.1 * k), 10) if k < 1 else None
    box((0.42, 0.3, 0.2), (-0.95, 0.66, 0.7), M('timber'), (0, 0, 0.1), 0.02); box((0.3, 0.26, 0.16), (0.62, -0.68, 0.7), M('leather'), (0, 0, -0.15), 0.04); ring(0.14, 0.03, (0.75, 0.68, 0.73), M('timber'))
    return g


def skiff(loc, rot=0, army='red'):
    """Fast sail-buggy."""
    g = group('skiff', loc, rot)
    hull(2.2, 0.72, 0.36, (0, 0, 0.36), M('timber'), solid=0.04, sheer=0.5); box((1.3, 0.5, 0.06), (-0.25, 0, 0.66), M('iron'))
    for x, y in ((-0.7, -0.75), (-0.7, 0.75), (0.85, 0)):
        cyl(0.33, 0.33, 0.12, (x, y - 0.06, 0.33), M('dark'), (-math.pi / 2, 0, 0), 18); ring(0.31, 0.035, (x, y, 0.33), M('iron'), (math.pi / 2, 0, 0)); cyl(0.1, 0.1, 0.17, (x, y - 0.085, 0.33), M('brass'), (-math.pi / 2, 0, 0), 10)
    tube([(-0.7, -0.72, 0.35), (-0.7, 0, 0.62), (-0.7, 0.72, 0.35)], 0.05, M('iron'))
    cyl(0.05, 0.025, 2.4, (0.1, 0, 0.65), M('timber'), (0, -0.08, 0), 8); box((1.35, 0.04, 0.04), (-0.55, 0, 0.98), M('timber'))
    plate([(0, 0), (-1.25, 0.05), (-0.95, 0.75), (-0.2, 2.0)], 0.03, (0.05, 0, 1.0), M('cloth', army))
    cyl(0.05, 0.05, 0.75, (0.45, 0, 0.92), M('iron'), (0, math.pi / 2, 0), 10); box((0.24, 0.2, 0.22), (0.4, 0, 0.72), M('dark')); lantern((-1.02, 0, 0.8), 0.8)
    ball(0.13, (-0.4, 0, 0.95), M('robe')); box((0.24, 0.24, 0.25), (-0.4, 0, 0.7), M('robe'), taper=0.6)
    return g


def limb(a, b, c, r0, r1, mat):
    """Two-segment limb with a visible joint."""
    tube([a, tuple((p + q) / 2 for p, q in zip(a, b)), b], r0, mat, (r0 + r1) / 2)
    tube([b, tuple((p + q) / 2 for p, q in zip(b, c)), c], (r0 + r1) / 2 * 1.02, mat, r1)
    ball((r0 + r1) / 2 * 1.02, b, mat, sub=2)


def coat(z_top, z_bot, r_top, r_bot, mat, sway=0.0, split=0.5, seed=0):
    """Long coat, open at the front, hem torn and blown back by the wind."""
    bm = bmesh.new(); A, B = 26, 9; r = random.Random(seed); hem = [r.uniform(-.05, .05) for _ in range(A + 1)]; g = []
    for i in range(A + 1):
        th = split + (2 * math.pi - 2 * split) * i / A; row = []
        for j in range(B + 1):
            f = j / B; rad = (r_top + (r_bot - r_top) * f ** 1.3) * (1 + 0.13 * f * math.sin(th * 7 + seed))
            row.append(bm.verts.new((rad * math.cos(th) * 0.85 - sway * f * f, rad * math.sin(th), z_top + (z_bot - z_top) * f + hem[i] * f ** 4)))
        g.append(row)
    for i in range(A):
        for j in range(B):
            bm.faces.new((g[i][j], g[i + 1][j], g[i + 1][j + 1], g[i][j + 1]))
    return finish(bm, mat, smooth=True, solid=0.018)


def tricorne(loc):
    bm = bmesh.new(); A = 30; rows = []
    for rad, z in ((0.0, 0.1), (0.055, 0.1), (0.078, 0.07), (0.082, 0.0), (0.12, 0.0), (0.165, 0.0)):
        rows.append([])
        for i in range(A):
            t = 2 * math.pi * i / A; up = max(0.0, (rad - 0.082) / 0.083) ** 1.2; side = abs(math.sin(1.5 * t)) ** 0.8  # brim folds up on three sides
            q = rad * (1 - 0.3 * up * side) * (1.18 if up and math.cos(3 * t) > 0.6 else 1); rows[-1].append(bm.verts.new((q * math.cos(t), q * math.sin(t), z + 0.115 * up * side)))
    for a, b in zip(rows, rows[1:]):
        for i in range(A):
            bm.faces.new((a[i], b[i], b[(i + 1) % A], a[(i + 1) % A]))
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    return finish(bm, M('leather'), loc, (0, 0.06, 0), smooth=True, solid=0.012)


def pelerin(loc, rot=0, army='red', spear=False, step=0.0):
    """Fanatic corsair: long torn coat, bone mask, tricorne or hood, crossbelts, and a big weapon.
    `step` (0..1) walks: legs, arms and hem follow it."""
    g = group('pelerin', loc, rot, 1.3); w = math.sin(step * 2 * math.pi) * 0.2; lean = 0.05; leather, cloth, coatm = M('leather'), M('cloth', army), M('robe')
    for s in (-1, 1):
        f = 0.05 + s * (0.11 + w * 0.9 if step else 0.12); lift = max(0, s * math.cos(step * 2 * math.pi)) * 0.1 if step else 0
        limb((0, s * 0.075, 0.6), (0.06 + f * 0.6, s * 0.1, 0.34), (f - 0.05, s * 0.11, 0.07 + lift), 0.075, 0.05, leather)
        box((0.2, 0.09, 0.08), (f, s * 0.11, lift), M('dark'), bevel=0.025); cyl(0.07, 0.062, 0.13, (f - 0.05, s * 0.11, 0.1 + lift), M('dark'), seg=10)
    box((0.2, 0.28, 0.32), (0.0, 0, 0.6), cloth, taper=1.18, bevel=0.06); coat(0.84, 0.24, 0.15, 0.27, coatm, 0.12 + abs(w) * 0.4, 0.62, int(loc[0] * 7) if loc else 0)
    ring(0.135, 0.028, (0, 0, 0.63), M('dark')); box((0.03, 0.07, 0.06), (0.125, 0, 0.6), M('brass'), bevel=0.01)
    tube([(0.09, 0.14, 0.9), (0.14, 0.0, 0.76), (0.1, -0.13, 0.65)], 0.022, M('dark')); tube([(0.08, -0.14, 0.9), (0.14, 0.0, 0.77), (0.1, 0.13, 0.66)], 0.022, M('dark'))
    for s in (-1, 1):
        ball(0.085, (0, s * 0.175, 0.875), leather, (1.1, 1, 0.7), 2)
    coat(0.97, 0.73, 0.085, 0.235, cloth, 0.04, 0.7, 5)
    # Head: scarf, mask with dark sockets, headgear.
    cyl(0.055, 0.05, 0.1, (0.01, 0, 0.9), coatm, seg=8); ball(0.088, (0.02, 0, 1.03), coatm, (1, 0.92, 1.12), 2)
    ball(0.088, (0.055, 0, 1.02), M('bone'), (0.8, 0.9, 1.2), 2)
    for s in (-1, 1):
        ball(0.018, (0.108, s * 0.03, 1.045), M('dark'), sub=1)
    tube([(0.0, -0.08, 0.95), (0.08, 0, 0.93), (0.0, 0.08, 0.95)], 0.035, cloth); sail(0.1, 0.34, (-0.1, 0.02, 0.97), cloth, math.pi / 2, -0.12, 0.5, 4)
    if spear:
        coat(1.17, 0.84, 0.05, 0.16, cloth, 0.05, 0.75, 3); ball(0.094, (-0.012, 0, 1.075), cloth, (1.05, 1.0, 0.95), 2); tube([(-0.05, 0, 1.13), (-0.14, 0, 1.12), (-0.21, 0, 1.03)], 0.05, cloth, 0.008)
    else:
        tricorne((0.0, 0, 1.09))
    if spear:  # harpoon, line and barbs
        limb((0, -0.18, 0.88), (-0.08, -0.29, 0.72), (0.08, -0.26, 0.62), 0.05, 0.036, coatm); limb((0, 0.18, 0.88), (0.12, 0.2, 0.7), (0.32, -0.1, 0.71), 0.05, 0.036, coatm)
        q = (0, math.pi / 2 - 0.2, 0.0); cyl(0.026, 0.026, 1.35, (-0.5, -0.2, 0.52), M('timber'), q, 7, 0); cyl(0.06, 0.0, 0.32, (0.8, -0.2, 0.785), M('iron'), q, 5, 0)
        for s in (-1, 1):
            cyl(0.014, 0, 0.13, (0.86, -0.2, 0.8), M('iron'), (s * 0.5, -math.pi / 2 - 0.2, 0), 5, 0)
        ring(0.075, 0.017, (-0.12, 0.13, 0.62), M('timber'), (math.pi / 2, 0, 0.4)); tube([(-0.35, -0.2, 0.55), (-0.3, 0.0, 0.42), (-0.12, 0.13, 0.55)], 0.01, M('timber'))
    else:  # blunderbuss across the body, cutlass at the hip
        limb((0, -0.18, 0.88), (0.04, -0.27, 0.68), (0.2, -0.13, 0.66), 0.05, 0.036, coatm); limb((0, 0.18, 0.88), (0.16, 0.2, 0.7), (0.4, -0.03, 0.72), 0.05, 0.036, coatm)
        q = (0, math.pi / 2 - 0.12, 0.08); box((0.09, 0.045, 0.26), (-0.05, -0.12, 0.64), M('timber'), q, 0.012, 0.6); cyl(0.036, 0.032, 0.5, (0.18, -0.1, 0.67), M('iron'), q, 8, 0); cyl(0.034, 0.078, 0.17, (0.67, -0.06, 0.73), M('brass'), q, 10, 0)
        tube([(-0.02, 0.17, 0.62), (-0.2, 0.2, 0.42), (-0.4, 0.2, 0.36)], 0.018, M('iron'), 0.006); ring(0.035, 0.01, (0.0, 0.17, 0.63), M('brass'), (math.pi / 2, 0, 0))
    return g


def ossuaire(loc, rot=0, army='red'):
    """Colossus: a furnace on hunched iron legs, wearing the skull of a deep-sea predator. It drags an anchor."""
    g = group('ossuaire', loc, rot); iron, dark, bone, brass = M('iron'), M('dark'), M('bonedark'), M('brass')
    for s, f in ((-1, 0.75), (1, -0.55)):  # bent, planted legs with claws
        hip, knee, ank = (-0.15, s * 0.75, 2.0), (f + 0.35, s * 1.15, 1.35), (f - 0.15, s * 1.12, 0.42)
        tube([hip, tuple((a + b) / 2 for a, b in zip(hip, knee)), knee], 0.34, dark, 0.27); tube([knee, tuple((a + b) / 2 for a, b in zip(knee, ank)), ank], 0.24, iron, 0.3)
        ball(0.32, knee, iron, sub=3); box((0.12, 0.42, 0.5), (knee[0] + 0.24, knee[1], knee[2] - 0.2), iron, (0, 0.3, 0), 0.04, 0.7); box((0.95, 0.72, 0.3), (f + 0.05, s * 1.12, 0), dark, taper=0.72, bevel=0.06)
        for d in (-0.26, 0, 0.26):
            tube([(f + 0.4, s * 1.12 + d, 0.22), (f + 0.72, s * 1.12 + d * 1.25, 0.2), (f + 0.98, s * 1.12 + d * 1.4, 0.0)], 0.1, bone, 0.02)
        for d in (-0.13, 0.13):
            tube([(hip[0] - 0.2, s * 0.95 + d, 1.9), (f - 0.2, s * 1.28 + d, 1.3), (f - 0.38, s * 1.15 + d, 0.5)], 0.055, brass)
    box((1.15, 1.5, 0.55), (-0.2, 0, 1.75), dark, bevel=0.1)
    # Barrel chest, open to the fire inside, behind a cage of ribs.
    ball(1.12, (0.0, 0, 2.95), iron, (0.95, 1.12, 0.92), 4); box((0.7, 1.05, 0.9), (0.62, 0, 2.35), M('window'), (0, 0.12, 0), 0.1)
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
        cyl(0.19, 0.15, 1.25, (-0.85, s * 0.62, 3.45), dark, (0, -0.42, 0), 14); ring(0.18, 0.035, (-1.27, s * 0.62, 4.42), brass, (0, -0.42, 0)); cyl(0.12, 0.12, 0.04, (-1.33, s * 0.62, 4.55), M('window'), (0, -0.42, 0), 12)
    for p, q in (((-0.7, -0.35, 3.6), (-1.35, -1.0, 4.9)), ((-0.9, 0.5, 3.3), (-2.05, 1.05, 4.35))):
        tube([p, tuple((a + b) / 2 for a, b in zip(p, q)), q], 0.03, M('timber'))
    # Shoulders: riveted hull plates with broken ribs.
    for s in (-1, 1):
        hull(1.7, 1.25, 0.6, (-0.05, s * 1.38, 4.05), M('paint', army), (math.pi + s * 0.45, 0, 0.1 * s), 0.05, 0.9, 0.06, 0.1); rivets((-0.7, s * 1.72, 3.55), (0.6, s * 1.72, 3.55), 7, r=0.045); ball(0.42, (0, s * 1.3, 3.3), dark, sub=3)
        for d in (-0.45, 0.0, 0.45):
            tube([(d, s * 1.45, 3.95), (d - 0.05, s * 1.8, 4.3), (d - 0.25, s * 1.85, 4.75)], 0.09, bone, 0.01)
    # Predator skull, low and thrust forward: long jaws, rows of teeth, sunken burning eyes.
    up = [(0.75, 0, 3.75), (1.35, 0, 3.78), (2.0, 0, 3.45), (2.55, 0, 3.12)]
    for y in (-0.17, 0.0, 0.17):
        tube([(x, y * (1.5 - 0.35 * i), z + (0.05 if y == 0 else 0)) for i, (x, _, z) in enumerate(up)], 0.36, M('bone'), 0.12)
    for s in (-1, 1):
        ball(0.25, (1.12, s * 0.36, 3.72), M('bone'), (1.35, 0.75, 0.85), 3); ball(0.15, (1.3, s * 0.42, 3.7), dark, (1.1, 0.8, 0.8), 2); ball(0.075, (1.36, s * 0.47, 3.7), M('lamp'), sub=2)
        tube([(1.0, s * 0.3, 3.95), (1.4, s * 0.42, 3.9), (1.72, s * 0.32, 3.7)], 0.09, bone, 0.04)
        tube([(0.85, s * 0.34, 3.35), (1.5, s * 0.32, 2.98), (2.25, s * 0.1, 2.72)], 0.14, bone, 0.06); tube([(0.7, s * 0.4, 3.9), (0.1, s * 0.8, 4.35), (0.35, s * 1.05, 4.95)], 0.13, bone, 0.015)
        for k in range(9):
            f = k / 8; x = 1.42 + 1.05 * f; yy = s * (0.34 - 0.24 * f); L = 0.3 - 0.12 * abs(f - 0.4)
            cyl(0.05, 0.0, L, (x, yy, 3.42 - 0.38 * f), M('bone'), (math.pi, 0.15, 0), 6, 0); cyl(0.042, 0.0, L * 0.85, (x - 0.06, yy * 0.9, 3.0 - 0.27 * f), M('bone'), (0, 0.1, 0), 6, 0)
    # Right arm: ship's anchor on a chain. Left arm: a triple deck gun.
    tube([(0, -1.4, 3.35), (0.25, -1.95, 2.65), (0.8, -1.95, 2.25)], 0.25, iron, 0.22); ball(0.27, (0.25, -1.92, 2.65), dark, sub=2)
    cyl(0.09, 0.09, 2.2, (0.85, -1.95, 0.55), dark, seg=10); tube([(0.25, -1.95, 1.25), (0.35, -1.95, 0.55), (0.85, -1.95, 0.42), (1.35, -1.95, 0.55), (1.5, -1.95, 1.25)], 0.13, iron, 0.1)
    for x, t in ((0.22, -0.4), (1.52, 0.4)):
        cyl(0.2, 0.0, 0.42, (x, -1.95, 1.1), iron, (0, t, 0), 5, 0)
    box((0.9, 0.12, 0.12), (0.85, -1.95, 2.45), dark); ring(0.17, 0.045, (0.85, -1.95, 2.86), brass, (math.pi / 2, 0, 0))
    for k in range(7):
        ring(0.085, 0.03, (0.75 - k * 0.17, -1.95 + k * 0.08, 2.9 - 0.22 * math.sin(k / 6 * math.pi)), dark, (math.pi / 2 * (k % 2), 0.3, 0))
    tube([(0, 1.4, 3.35), (0.2, 1.95, 2.75), (0.6, 1.95, 2.5)], 0.26, iron, 0.25); box((0.95, 0.75, 0.6), (0.75, 1.95, 2.2), dark, bevel=0.07)
    for y, z in ((1.75, 2.38), (2.15, 2.38), (1.95, 2.68)):
        cyl(0.12, 0.1, 1.15, (1.15, y, z), iron, (0, math.pi / 2, 0), 12); ring(0.12, 0.035, (2.25, y, z), brass, (0, math.pi / 2, 0))
    sail(1.2, 1.7, (-1.0, 0, 2.6), M('robe'), math.pi / 2, -0.35, 0.7, 13)
    return g


def racleuse(loc, rot=0, army='red'):
    """Harvester: scrapes the crust and carries it home."""
    g = group('racleuse', loc, rot)
    for s in (-1, 1):
        box((2.7, 0.46, 0.6), (-0.1, s * 0.85, 0.05), M('dark'), bevel=0.18); [cyl(0.24, 0.24, 0.08, (-1.0 + k * 0.6, s * 0.85 + (0.24 if s > 0 else -0.32), 0.32), M('iron'), (-math.pi / 2, 0, 0), 14) for k in range(4)]
    box((2.5, 1.35, 0.35), (-0.1, 0, 0.45), M('iron')); box((1.7, 1.55, 0.8), (-0.55, 0, 0.78), M('paint', army), taper=1.14, bevel=0.05)
    salt = MATS.get('saltpile') or worn('saltpile', '#e6dccf', 0, 0.8, None, 0, 0, 0, None, bump=0.6, vary=0.15)
    rock(0.86, (-0.55, 0, 1.42), salt, 21, 0.45); [box((0.09, 1.86, 0.86), (-1.38 + 0.42 * k, 0, 0.76), M('iron'), bevel=0.02) for k in range(5)]; [box((1.95, 0.09, 0.12), (-0.55, s * 0.92, 1.54), M('iron'), bevel=0.02) for s in (-1, 1)]; [tube([(-1.5, s * 0.95, 0.75), (-0.5, s * 1.02, 0.7), (0.4, s * 0.9, 0.85)], 0.05, M('brass')) for s in (-1, 1)]; rivets((-1.4, -0.96, 1.6), (0.3, -0.96, 1.6), 8, r=0.03); box((0.65, 1.0, 0.75), (0.7, 0, 0.78), M('iron'), taper=0.8, bevel=0.06); box((0.05, 0.72, 0.24), (0.99, 0, 1.12), M('lamp'), (0, -0.1, 0), 0)
    for s in (-1, 1):
        tube([(0.8, s * 0.72, 0.8), (1.5, s * 0.75, 0.95), (1.85, s * 0.72, 0.5)], 0.08, M('brass'))
    cyl(0.4, 0.4, 1.6, (1.85, -0.8, 0.45), M('iron'), (-math.pi / 2, 0, 0), 16)
    for k in range(10):
        a = k * math.pi / 5; [cyl(0.07, 0, 0.3, (1.85 + 0.38 * math.cos(a), y, 0.45 + 0.38 * math.sin(a)), M('bone'), (0, math.pi / 2 - a, 0), 5, 0) for y in (-0.6, -0.2, 0.2, 0.6)]
    cyl(0.1, 0.08, 0.8, (0.45, 0.45, 1.4), M('dark')); lantern((0.7, -0.35, 1.52), 1.0)
    return g
