"""What is left of a soldier: loose pieces, each about its own centre, cloth still on them, wet inside. Same scale and light as the living."""
import math, random
from mathutils import Vector, noise
import bmesh
import kit, models as A
from kit import tube, ball, ring, cyl, box, plate, finish, MATS, M
from forms import surf, greatcoat

PIECES = ('tete-chapeau', 'tete', 'bras', 'jambe', 'torse', 'viande-0', 'viande-1', 'viande-2', 'tromblon', 'tricorne')


def wet():
    surf('meat', ['#5e0a0c', '#7c1412', '#3a0507'], 0, .22, .7, '#a84038', .4, .03, grime=.55, dust=0, bump=.7, spec=.8); surf('gut', ['#a4504a', '#b8685c', '#7d2c2e'], 0, .2, .5, grime=.6, dust=0, bump=.35, spec=.8)
    surf('gore', ['#3d0406', '#560709', '#240203'], 0, .12, .5, grime=.4, dust=0, bump=.3, spec=.9); surf('ribs', ['#d9c8a6', '#c9b48e', '#a88a68'], 0, .45, .4, grime=.7, streak=.6, streak_col='#5a0b0c', dust=0, bump=.3)


def lump(r, loc, mat, seed=0, squash=(1, 1, 1), rough=.45, freq=1.6):
    """Torn, uneven ball."""
    bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=4, radius=1); s = Vector((seed * 5.1, seed * 2.3, 1.7))
    for v in bm.verts: d = v.co.normalized(); q = 1 + rough * noise.noise(d * freq + s) + rough * .55 * abs(noise.noise(d * freq * 2.7 + s)); v.co = Vector((d.x * squash[0], d.y * squash[1], d.z * squash[2])) * r * q
    return finish(bm, mat, loc, smooth=True)


def stump(p, way, r, seed=1, bone=True):
    """Where a limb came off at `p`, facing `way`: raw flesh, a broken bone, strings and a ragged rim."""
    m = lambda n: MATS[n]; p, u = Vector(p), Vector(way).normalized(); a = u.orthogonal().normalized(); b = u.cross(a); R = random.Random(seed)
    lump(r * 1.02, tuple(p), m('meat'), seed, (1, 1, 1), .4, 2.2); lump(r * .7, tuple(p + u * r * .45), m('gore'), seed + 3, (1, 1, 1), .5, 2.6)
    if bone: q = p + u * r * 1.75 + a * r * .12; tube([tuple(p), tuple(p + u * r), tuple(q)], r * .36, m('ribs'), r * .3); plate([(-r * .3, 0), (r * .3, 0), (r * .1, r * .55)], r * .3, tuple(q), m('ribs'), tuple(u.to_track_quat('Z', 'Y').to_euler()), .004)
    for k in range(7):
        t = R.uniform(0, 6.28); o = p + (a * math.cos(t) + b * math.sin(t)) * r * R.uniform(.45, .95); L = r * R.uniform(.7, 2.1); e = o + u * L + Vector((R.uniform(-.3, .3), R.uniform(-.3, .3), -.35)) * L; tube([tuple(o), tuple(o.lerp(e, .5) + (a * R.uniform(-.2, .2)) * L), tuple(e)], r * R.uniform(.13, .22), m(('meat', 'gore', 'gut')[k % 3]), r * .03)


def smear(c, R, pts, mat='gore'):
    """Blood lying on a round surface."""
    for k, (yaw, up, s) in enumerate(pts): d = Vector((math.cos(yaw) * math.cos(up), math.sin(yaw) * math.cos(up), math.sin(up))); q = Vector(c) + d * R; o = lump(s, tuple(q), MATS[mat], k, (1, 1, .22), .5); o.rotation_euler = d.to_track_quat('Z', 'Y').to_euler()


def rag(p, way, r, L, mat, seed=1):
    """Torn end of a sleeve or a trouser leg round a limb."""
    u = Vector(way).normalized(); q = u.to_track_quat('-Z', 'Y'); o = greatcoat(0, -L, r, r * 1.25, mat, 0, 0, seed, 5, .3 * L, .22, 1); o.location = p; o.rotation_euler = q.to_euler(); return o


def make(army, k):
    A.cast(army); wet(); red = army == 'red'; m = lambda n: MATS[n]; coat, leather, boots = m('coat0'), M('leather'), m('boots'); g = kit.group('piece', (0, 0, 0), 0, 1.32); n = PIECES[k]
    if n.startswith('tete'):
        A.head((0, 0, .02), m('skin0'), m('hair0')); ball(.034, (.083, 0, -.05), m('gore'), (.6, 1, 1.25), 2); tube([(-.01, 0, -.05), (-.015, 0, -.1), (-.02, 0, -.135)], .062, m('skin0'), .066); stump((-.02, 0, -.15), (-.15, .05, -1), .062, 3)
        smear((0, 0, .02), .096, ((.5, -.1, .035), (.9, .2, .03), (.2, -.5, .035), (-.6, -.35, .025), (2.6, .3, .06), (2.2, -.2, .045))); tube([(.09, .05, .0), (.1, .055, -.05), (.07, .06, -.1)], .012, m('gore'), .006)
        if n == 'tete': lump(.06, (-.05, .04, .125), m('meat'), 8, (1.1, 1, .5), .6, 2.4); plate([(-.03, 0), (.03, 0), (.0, .05)], .012, (-.05, .07, .14), m('ribs'), (.5, .3, .8), .003)
        elif red: A.tricorne((-.02, 0, .09), m('felt'), m('coat1'))
        else: cyl(.1, .112, .17, (-.025, 0, .08), m('night'), (0, -.1, 0), 16, .01); box((.09, .15, .015), (.08, 0, .08), M('dark'), (0, .3, 0), .005)
    elif n == 'bras':
        s, e, h = Vector((-.2, 0, -.01)), Vector((0, .03, .05)), Vector((.19, -.01, -.02)); tube([tuple(s), tuple(s.lerp(e, .5)), tuple(e)], .068, coat, .06); ball(.062, tuple(e), coat, sub=2); tube([tuple(e), tuple(e.lerp(h, .5)), tuple(h)], .06, coat, .048); [ring(.062, .011, tuple(s.lerp(e, f)), coat, (0, math.pi / 2 - .2, 0)) for f in (.45, .8)]
        c = h.lerp(e, .16); tube([tuple(c), tuple(c.lerp(h, .5)), tuple(h)], .062, m('shirt') if red else m('chalk'), .068); smear(c, .058, ((1.2, .8, .03), (-.5, .9, .026)))
        ball(.046, tuple(h + Vector((.03, 0, 0))), m('skin0'), (1.15, .95, .7), 2)
        for j in range(4): y = -.034 + .023 * j; tube([(.235, y, -.015), (.285, y * 1.2, .0 + .008 * j), (.3, y * 1.25, -.045)], .0125, m('skin0'), .009)
        tube([(.215, .035, -.01), (.245, .07, .01), (.27, .075, .0)], .014, m('skin0'), .01); rag((-.2, 0, -.01), (-1, 0, -.1), .066, .06, coat, 4); stump((-.215, 0, -.012), (-1, 0, -.1), .054, 5)
    elif n == 'jambe':
        cl = surf('breeches', ['#7d6d58', '#8d7c65', '#665846'], 0, .92, .1, grime=.95, streak=.8, streak_col='#3a0a0a', dust=.3, bump=.5); h, kn, f = Vector((-.26, 0, .0)), Vector((-.01, 0, .09)), Vector((.2, 0, -.06)); tube([tuple(h), tuple(h.lerp(kn, .5)), tuple(kn)], .092, cl, .074); ball(.075, tuple(kn), cl, sub=2); tube([tuple(kn), tuple(kn.lerp(f, .5)), tuple(f)], .072, cl, .056)
        c = f.lerp(kn, .6); d = (f - kn).normalized(); tube([tuple(f), tuple(f.lerp(c, .5)), tuple(c)], .066, boots, .084); ring(.08, .015, tuple(c), boots, tuple(d.to_track_quat('Z', 'Y').to_euler())); t = Vector((.5, 0, .86)).normalized(); tube([tuple(f - t * .05 + d * .02), tuple(f + t * .06 + d * .03), tuple(f + t * .18 + d * .02)], .062, boots, .046); box((.07, .1, .05), tuple(f - t * .05 + d * .05), boots, (0, .8, 0), .012)
        [smear(h.lerp(kn, q), .088 - .012 * q, [(a + q * 5, b, .058 - .02 * q) for a, b in ((0, 1.2), (1.6, .1), (-1.6, .1), (1.5, .9), (-1.4, .9), (3.1, -.2), (0, -1.0))]) for q in (.08, .32, .6)]; rag(tuple(h), (-1, 0, -.3), .09, .08, m('coat0') if not red else m('gore'), 6); stump(tuple(h + Vector((-.02, 0, 0))), (-1, 0, -.3), .076, 7)
    elif n == 'torse':
        Z = -.8
        back = greatcoat(1.0, .5, .12, .19, coat, 0, 1.15, 3, 6, .16, .12, .85); back.location = (0, 0, Z); lump(.15, (-.03, 0, .82 + Z), m('gore'), 2, (.62, .95, 1.25), .25)
        tube([(-.085, 0, 1.06 + Z), (-.105, 0, .9 + Z), (-.08, .01, .72 + Z), (-.07, .02, .5 + Z)], .03, m('ribs'), .024)
        for j in range(5):
            z = .95 - .068 * j + Z; w = (.12, .155, .17, .165, .145)[j]
            for i in (-1, 1): q = .5 if (j, i) in ((2, 1), (3, 1)) else .85 if (j + i) % 3 else 1; tube([(-.1, i * .03, z + .02), (-.06, i * w * .95, z + .03), (.05, i * w * (1.05 if q > .6 else 1.35), z - .005), (.05 + .09 * q, i * w * (.6 if q > .6 else 1.3), z - .03 + (.05 if q < .6 else 0))], .0155, m('ribs'), .011)
        tube([(.13, 0, .97 + Z), (.15, .0, .86 + Z), (.14, .0, .78 + Z)], .02, m('ribs'), .012); [ball(.075, (0, i * .185, .945 + Z), coat, (1.05, 1, .9), 2) for i in (-1, 1)]; ring(.085, .03, (-.01, 0, 1.0 + Z), m('shirt'), (0, .2, 0))
        stump((-.01, 0, 1.0 + Z), (.1, 0, 1), .05, 9); stump((0, -.23, .92 + Z), (0, -1, -.3), .052, 11); tube([(0, .2, .93 + Z), (-.02, .29, .82 + Z), (.06, .33, .7 + Z)], .062, coat, .055); rag((.06, .33, .7 + Z), (.3, .2, -1), .054, .05, coat, 8); stump((.065, .335, .69 + Z), (.3, .2, -1), .046, 13)
        pts = [Vector((.02 + .07 * math.sin(t * 2.3), .09 * math.sin(t * 1.7 + .6), .66 - .05 * t + Z)) for t in range(8)]; tube([tuple(p) for p in pts], .034, m('gut'), .02); tube([(.05, -.05, .68 + Z), (.12, -.1, .6 + Z), (.06, -.15, .5 + Z), (.14, -.12, .4 + Z)], .03, m('gut'), .014); lump(.085, (-.01, .02, .62 + Z), m('meat'), 6, (1, 1.3, .7), .5); [tube([(-.06, y, .56 + Z), (-.07, y * 1.2, .46 + Z), (-.04, y * 1.4, .36 + Z)], .016, m('gore'), .004) for y in (-.09, .05, .12)]
    elif n.startswith('viande'):
        j = int(n[-1]); lump((.1, .075, .055)[j], (0, 0, 0), m('meat'), 20 + j * 7, ((1.3, .85, .7), (1, 1.2, .6), (1.2, 1, .9))[j], .75, 1.5); lump((.05, .045, .03)[j], (.05, .03, .02), m('gore'), 30 + j, (1, 1, .8), .6); lump(.03, (-.05, .03, .035), m('gut'), 33 + j, (1.4, 1, .8), .4)
        if j == 0: tube([(-.02, 0, .02), (.08, .01, .05), (.17, .03, .09)], .024, m('ribs'), .02); [tube([(-.1, y, 0), (-.16, y * 1.6, .0), (-.21, y * 2.2, -.03)], .017, m('meat'), .004) for y in (-.03, .03)]
        if j == 1: tube([(-.03, .02, .03), (.03, .1, .03), (.12, .06, .02), (.13, -.03, -.01), (.06, -.09, .0)], .026, m('gut'), .016)
        if j == 2: rag((-.03, 0, 0), (-1, .2, 0), .04, .05, coat, 9)
    elif n == 'tromblon':
        wood, steel, br = M('timber'), MATS['gunmetal'], MATS['bronze']; tube([(-.3, 0, -.1), (-.16, 0, -.06), (-.03, 0, 0)], .05, wood, .035); lump(.05, (-.3, 0, -.1), wood, 3, (1, .8, 1.1), .3); tube([(-.03, 0, 0), (.08, 0, .0), (.17, .02, .02)], .042, wood, .03); [tube([(.16, .02 + y, .02), (.2, .03 + y * 1.5, .03), (.24, .04 + y * 2.4, .02 + y)], .012, wood, .002) for y in (-.018, 0, .018)]
        tube([(-.02, 0, .035), (.14, .0, .035), (.27, .02, .06), (.33, .05, .16), (.36, .08, .27)], .034, br, .036); A.lathe_(((.036, 0), (.05, .05), (.085, .12), (.11, .16), (.09, .16), (.034, .02)), (.355, .075, .255), br, (0, .3, .5), 14, smooth=True); box((.1, .03, .06), (.02, -.035, .02), steel, bevel=.01); ring(.045, .012, (.12, 0, .02), br, (0, math.pi / 2, 0))
    elif red: A.tricorne((0, 0, -.05), m('felt'), m('coat1')); smear((-.03, 0, -.03), .12, ((2.4, .5, .04), (2.9, .2, .035)))
    else: cyl(.1, .112, .17, (0, 0, -.085), m('night'), (0, 0, 0), 16, .01); box((.09, .15, .015), (.105, 0, -.085), M('dark'), (0, .3, 0), .005); smear((0, 0, -.02), .11, ((2.4, .1, .05), (3.1, -.3, .04)))
    return g


HALVES = ('buste', 'jambes', 'sans-tete'); HEIGHT = {'buste': .88, 'jambes': .42, 'sans-tete': .62}  # 0-2 tumble in the air, 3-5 upright as at the moment of the cut (by heading), 6-8 lie on the ground (by heading); centre above the ground, x 1.3 units


def trim(o, keep):
    """Cuts a mesh along a ragged line: `keep` says which points (in the coordinates of the upright body) stay."""
    bm = bmesh.new(); bm.from_mesh(o.data); L = o.matrix_local; bmesh.ops.delete(bm, geom=[v for v in bm.verts if not keep(L @ v.co)], context='VERTS'); bm.to_mesh(o.data); bm.free()


def half(army, k, who=0):
    """What a blast or a blade leaves of one of the people in the ranks."""
    import bpy, pose as J
    n = HALVES[k % 3]; flat = k > 5; s = J.poitrine(9 if flat else 3 if k < 3 else 0, who); s['wound'] = None
    if not flat: s['whole'] = ((0, 0, 0), (0, 0, 0)); s['down'] = False
    kit.POSE.update(new=True, given=s); outer = kit.group('half', (0, 0, 0)); g = A.soldier((0, 0, 0), 0, army, False, 0.0, who); wet(); m = lambda q: MATS[q]; bpy.context.view_layer.update(); hips, chest, root = (kit.POSE[q] for q in ('hips', 'chest', 'root')); R = lambda p: .035 * noise.noise(p * 14)
    drop = list(kit.POSE['weapon']); W = lambda o: [o.matrix_local @ Vector(v.co[:3]) for v in (o.data.vertices if o.type == 'MESH' else [p for q in o.data.splines for p in q.points])]
    for o in list(hips.children):
        if o.type not in ('MESH', 'CURVE'): continue
        z = [p.z for p in W(o)]; lo, hi = min(z), max(z); c = (lo + hi) / 2
        if n == 'sans-tete': drop += [o] if c > 1.02 else []
        elif n == 'jambes':
            if lo > .64 or o.type == 'CURVE' and hi > .72: drop.append(o)
            elif o.type == 'MESH' and hi > .7: trim(o, lambda p: p.z < .665 + R(p))
        elif hi < .6: drop.append(o)
        elif o.type == 'MESH' and lo < .56: trim(o, lambda p: p.z > .56 + 2 * R(p))
    if n == 'jambes': drop += [o for o in chest.children if o.type in ('MESH', 'CURVE')]
    if n == 'buste': drop += kit.POSE['legobj']
    for o in set(drop): bpy.data.objects.remove(o)
    kit._parent = chest if n != 'jambes' else hips
    if n == 'sans-tete': stump((.02, 0, 1.02), (.15, 0, 1), .07, 9); smear((.02, 0, .9), .15, ((.2, .5, .06), (-.7, .4, .05), (1.3, .5, .05))); [tube([(.05, y, 1.03), (.13, y * 1.6, .97), (.165, y * 2, .82)], .016, m('gore'), .007) for y in (-.04, .015, .05)]
    else:
        u = -1 if n == 'buste' else 1; z = .6 if u < 0 else .66; lump(.115, (0, 0, z), m('meat'), 2, (1, 1.25, .6), .35, 2); lump(.09, (.03, .02, z + u * .03), m('gore'), 6, (1, 1.2, .6), .5, 2)
        tube([(-.05, 0, z), (-.06, .0, z + u * .1), (-.045, .015, z + u * (.2 if u < 0 else .13))], .03, m('ribs'), .024); [ring(.032, .011, (-.057, .003 * j, z + u * (.05 + .045 * j)), m('ribs')) for j in range(4 if u < 0 else 2)]
        G = [(.05, -.05), (.07, .04), (.0, .09), (-.02, -.1)]
        for j, (x, y) in enumerate(G):
            if u < 0: L = (.34, .24, .3, .18)[j]; tube([(x, y, z), (x + .06, y * 1.4, z - L * .35), (x - .02, y * 1.2 + .04, z - L * .7), (x + .05, y * 1.9, z - L)], .03, m('gut' if j < 2 else 'meat'), .012)
            else: tube([(x, y, z), (x + .07, y * 1.5, z + .05), (x * 1.2 + .1, y * 2, z - .04), (x * 1.2 + .12, y * 2.2 + .03, z - .2 - .04 * j)], .027, m('gut' if j < 2 else 'meat'), .012)
    if flat:
        bpy.context.view_layer.update(); P = [o.matrix_world @ v.co for o in root.children_recursive if o.type == 'MESH' for v in o.data.vertices]; mid = lambda q: (min(q) + max(q)) / 2; outer.location = (-mid([p.x for p in P]), -mid([p.y for p in P]), -min(p.z for p in P))
    else: outer.location.z = -1.3 * HEIGHT[n]
    g.parent = outer; return outer
