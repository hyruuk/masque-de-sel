"""Paints the ground of a map: layers of matter with their own relief, laid over each other by height. Plain numpy, no Blender.
Usage: python3 art3d/groundpaint.py MAP x0 y0 x1 y1 OUT.png   quick daylight preview of a crop, in cells
paint(id, x0, y0, x1, y1) gives, at T samples per cell: height, colour (linear), roughness, glow. Water has its own sheet, water()."""
import json, math, os, sys
import numpy as np
from scipy import ndimage as nd
from scipy.spatial import cKDTree

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); PAD, RES, T = 5, 16, 64
F = np.float32

def lin(c): c = c.lstrip('#'); v = np.array([int(c[i:i + 2], 16) / 255 for i in (0, 2, 4)]); return np.where(v < .04045, v / 12.92, ((v + .055) / 1.055) ** 2.4).astype(F)
def step(x, a, b): t = np.clip((x - a) / (b - a + 1e-9), 0, 1); return t * t * (3 - 2 * t)
def mix(a, b, t): return a + (b - a) * (t[..., None] if np.ndim(t) == 2 and np.ndim(a + b) != 2 else t)
def bell(x, c, s): return np.exp(-((x - c) / s) ** 2)

# Colours of each sea bed. The fighting ground stays in the middle values so that dark hulls and bright cloth both read on it.
HUES = {
    'estran': dict(clay=('#77594a', '#9c7c66', '#b39579'), dark=('#473633', '#665048'), crack='#2f1e1d', rim='#c9ab90', pan=('#c0b0a4', '#dacdbe', '#bfa9a6'), sand=('#b8946f', '#d8b993', '#8f6a50'), silt=('#574a43', '#7d6e5e', '#6a6a58'), earth=('#6e5040', '#8f6c54', '#a8876a'), stone=('#8f8078', '#b7a592', '#6b5a5a', '#d5c5b2', '#8a6456', '#6f7270'),
                   paving=('#83766d', '#a39382', '#6d6264'), damp='#4a2c26', crust='#efe2d2', scorch='#1d1517', ochre='#a5703c', cool='#75707e', brine=('#14060c', '#451321', '#84503f'), foam='#f3dfd2', glow=None),
    'naufrage': dict(clay=('#5b5360', '#7c717d', '#998d95'), dark=('#3e3742', '#574d56'), crack='#1c1721', rim='#a99da6', pan=('#aaa6b6', '#d2cfda', '#a0a9bd'), sand=('#857a7e', '#b3a7a2', '#5b5058'), silt=('#302c42', '#4a4860', '#34505c'), earth=('#51474c', '#706363', '#8f8078'), stone=('#6c6674', '#948c9a', '#4a434f', '#bbb5c0', '#6b5850', '#4e6270'),
                     paving=('#605a66', '#7f7883', '#4a4450'), damp='#1f1a30', crust='#d6d6ea', scorch='#0d0b14', ochre='#8a6548', cool='#44607c', brine=('#020b16', '#063247', '#1f7f86'), foam='#d4e6ee', glow='#3df0d8'),
    'recif': dict(clay=('#8b8672', '#ada68e', '#c0b89c'), dark=('#59605c', '#737a70'), crack='#343a38', rim='#d8d2b8', pan=('#cfcdbd', '#ebe7d6', '#bccac2'), sand=('#c4b590', '#e2d6b2', '#968a6a'), silt=('#55625c', '#7a8474', '#5c7a70'), earth=('#7a7058', '#988c70', '#b0a486'), stone=('#8f948c', '#b8b8a8', '#66706e', '#dcd8c6', '#a0887a', '#6c8482'),
                  paving=('#808680', '#a2a698', '#666e6c'), damp='#3a4c46', crust='#f2f0e2', scorch='#1c2020', ochre='#a88a5a', cool='#7aa09a', brine=('#02181c', '#0b5558', '#5aa892'), foam='#f0f6ea', glow=None),
}
SEA = -.32  # level of the brine


class Win:
    """A window on the map, in cells. Everything is computed from map coordinates, so neighbouring windows match."""
    def __init__(s, id, x0, y0, x1, y1):
        s.id = id; s.f = dict(np.load(f'{ROOT}/captures/sol/{id}.npz')); s.m = json.load(open(f'{ROOT}/maps/{id}.json')); s.x0, s.y0 = x0, y0; s.seed = sum(map(ord, id))
        s.x, s.y = x0 + (np.arange(round((x1 - x0) * T)) + .5) / T, y0 + (np.arange(round((y1 - y0) * T)) + .5) / T; s.sh = (len(s.y), len(s.x)); s.X, s.Y = (a.astype(F) for a in np.meshgrid(s.x, s.y))
    @staticmethod
    def spline(L, x, y, wrap):
        """Cubic B-spline of a lattice at the points of a grid."""
        def taps(u, n):
            i = np.floor(u).astype(int); t = u - i; w = np.stack([(1 - t) ** 3, 3 * t ** 3 - 6 * t * t + 4, -3 * t ** 3 + 3 * t * t + 3 * t + 1, t ** 3]) / 6; k = i[None] + np.arange(-1, 3)[:, None]
            return (k % n if wrap else k.clip(0, n - 1)), w.astype(F)
        (j, v), (i, w) = taps(y, L.shape[0]), taps(x, L.shape[1]); R = sum(v[k][:, None] * L[j[k]] for k in range(4)); return sum(w[k][None] * R[:, i[k]] for k in range(4))
    def field(s, name): return s.spline(s.f[name], (s.x + PAD) * RES - .5, (s.y + PAD) * RES - .5, False)
    def noise(s, cell, seed, sx=1., sy=1.): return s.spline(np.random.default_rng(seed + s.seed).normal(size=(1024, 1024)).astype(F), s.x / cell / sx + 300, s.y / cell / sy + 300, True) / .48
    def fbm(s, cell, seed, n=4, sx=1., sy=1., fall=.55):
        """Clouds of noise with a standard deviation of one."""
        out = 0; e = 0
        for k in range(n): a = fall ** k; out = out + a * s.noise(cell / 2 ** k, seed * 31 + k, sx, sy); e += a * a
        return out / math.sqrt(e)
    def cells(s, size, seed, U=None, V=None, sel=None, jit=.86):
        """Voronoi plates: distance to the edge, three random numbers per plate, offset from its centre. Zero outside `sel`."""
        U, V = s.X if U is None else U, s.Y if V is None else V; sel = np.ones(s.sh, bool) if sel is None else sel; u, v = U[sel] / size, V[sel] / size
        out = [np.zeros(s.sh, F) for _ in range(6)]
        if not len(u): return out
        i, j = np.meshgrid(np.arange(math.floor(u.min()) - 2, math.ceil(u.max()) + 3), np.arange(math.floor(v.min()) - 2, math.ceil(v.max()) + 3)); R = np.random.default_rng(seed + s.seed).random((512, 512, 5)); r = R[j % 512, i % 512].reshape(-1, 5)
        P = np.stack([i.ravel() + .5 + (r[:, 0] - .5) * jit + .5 * (j.ravel() % 2), j.ravel() + .5 + (r[:, 1] - .5) * jit], 1); Q = np.stack([u, v], 1); d, k = cKDTree(P).query(Q, k=4, workers=-1); a = P[k[:, 0]]
        e = np.min([(d[:, n] ** 2 - d[:, 0] ** 2) / (2 * np.hypot(*(P[k[:, n]] - a).T) + 1e-9) for n in (1, 2, 3)], 0) * size
        for o, q in zip(out, (e, r[k[:, 0], 2], r[k[:, 0], 3], r[k[:, 0], 4], (Q[:, 0] - a[:, 0]) * size, (Q[:, 1] - a[:, 1]) * size)): o[sel] = q
        return out
    def along(s, lines, reach):
        """Nearest point of a set of polylines: signed side distance, length walked, which line (-1: none)."""
        U, V, N = np.full(s.sh, 99, F), np.zeros(s.sh, F), np.full(s.sh, -1, np.int32); P, D, L, I = [], [], [], []; off = 0
        for n, p in enumerate(lines):
            seg = np.hypot(*np.diff(p, axis=0).T); l = np.r_[0, np.cumsum(seg)]; t = np.arange(0, l[-1], .06); q = np.stack([np.interp(t, l, p[:, k]) for k in (0, 1)], 1); g = np.gradient(q, axis=0); g /= np.hypot(*g.T)[:, None] + 1e-9; P.append(q); D.append(g); L.append(t + off); I.append(np.full(len(t), n)); off += l[-1] + 50
        if not P: return U, V, N
        P, D, L, I = map(np.concatenate, (P, D, L, I)); d, k = cKDTree(P).query(np.stack([s.X.ravel(), s.Y.ravel()], 1), distance_upper_bound=reach, workers=-1); ok = np.isfinite(d); k = k[ok]; r = np.stack([s.X.ravel()[ok], s.Y.ravel()[ok]], 1) - P[k]; ok = ok.reshape(s.sh)
        U[ok] = r[:, 0] * -D[k, 1] + r[:, 1] * D[k, 0]; V[ok] = L[k] + r[:, 0] * D[k, 0] + r[:, 1] * D[k, 1]; N[ok] = I[k]; return U, V, N


def lines(a, fresh=0.):
    """Polylines of an array padded with nan. With `fresh`, only what does not run over an earlier line."""
    out, used = [], []
    for p in a:
        p = p[~np.isnan(p[:, 0])]
        if fresh:
            new = np.array([min((math.dist(c, u) for u in used), default=9) > fresh for c in p]); used += [tuple(c) for c in p[::2]]
            if new.sum() < 5: continue
            i = np.flatnonzero(new); p = p[max(0, i[0] - 3):i[-1] + 4]
        out.append(p)
    return out


def slabs(u, v, seed, row=.5):
    """Old flagstones in uneven courses: distance to the joint, three random numbers per stone, position inside it."""
    R = np.random.default_rng(seed).random((512, 512, 4)); at = np.cumsum(.62 + .76 * R[:, 3, 2]) * row; v = v + .035 * np.sin(u * 2.1 + seed) ; j = np.searchsorted(at, v.ravel()).reshape(v.shape).clip(1, 510); hv = at[j] - at[j - 1]; fv = (v - at[j - 1]) / hv
    w = .42 + .5 * R[j, 7, 0]; q = u / w + R[j, 9, 1] * 7; i = np.floor(q).astype(int); fu = q - i; cut = lambda n: .22 * (R[j, n % 512, 3] - .5); lo, hi = cut(i), 1 + cut(i + 1); left, right = fu < lo, fu > hi; i = i - left + right; fu = np.where(left, fu + 1, np.where(right, fu - 1, fu)); lo, hi = cut(i), 1 + cut(i + 1)
    r = R[j, i % 512]; ex, ey = np.minimum(fu - lo, hi - fu) * w, np.minimum(fv, 1 - fv) * hv; c = .07; e = np.where((ex < c) & (ey < c), c - np.hypot(c - ex, c - ey), np.minimum(ex, ey)); return [a.astype(F) for a in (e, r[..., 0], r[..., 1], r[..., 2], (fu - .5) * w, (fv - .5) * hv)]


def paint(id, x0, y0, x1, y1):
    w = Win(id, x0, y0, x1, y1); C = {k: [lin(q) for q in v] if isinstance(v, tuple) else v and lin(v) for k, v in HUES[id].items()}; X, Y = w.X, w.Y; r = lambda k: np.random.default_rng(w.seed + k)
    z0, earth, road, cut, pan, dune, clay, beach, b_in, b_out, r_out, rockm, level = (w.field(k) for k in 'height earth road cut pan dune clay beach b_in b_out r_out rockm stair'.split()); land = b_in < .4
    n6, n2, n1, nf, ng = w.fbm(6, 1, 4), w.fbm(2.1, 2, 5), w.fbm(.8, 3, 5), w.fbm(.16, 4, 3), w.fbm(.055, 5, 2); wx, wy = .16 * w.fbm(1.1, 6, 3), .16 * w.fbm(1.1, 7, 3)
    H = np.zeros(w.sh, F); rough = np.full(w.sh, .92, F)
    q = .34; t = (z0 + .10 * n2 + .03 * n1) / q; bed = q * (np.floor(t) + step(t % 1, .05, .5)) - .10 * n2 - .03 * n1; ridged = 1 - 2 * np.abs(w.fbm(.42, 8, 3) * .5).clip(0, 1); z0 = z0 + step(rockm, .5, 1) * step(z0, .15, .5) * (.75 * (bed - z0) + .055 * ridged + .035 * nf)

    # -- mother clay: big worn plates, smaller cracks only where the mud was deep, long bare stretches --
    e1, a1, b1, _, _, _ = w.cells(1.45, 11, X + wx * 1.6, Y + wy * 1.6); e2, a2, b2, _, dx2, dy2 = w.cells(.44, 12, X + wx, Y + wy)
    deep = step(clay + .28 * n2, -.05, .75); worn = step(.8 * n6 + .5 * n2, -.5, .9)  # how little the cracks show
    k1 = step(e1, .035 + .02 * n1.clip(-1, 2), .0) * (1 - .75 * worn) * step(b1 + .3 * n1, .1, .5); k2 = step(e2, .030 + .012 * n1.clip(-1, 2), .0) * step(deep - .9 * worn + .35 * n1 + .5 * (a1 - .5), .15, .6)
    col = mix(mix(C['clay'][0], C['clay'][1], step(.7 * n2 + .5 * n1 + .5 * (a1 - .5), -1.2, 1.2)), C['clay'][2], .55 * step(n6 - .4 * n1, .1, 1.4))
    col = mix(col, mix(C['dark'][0], C['dark'][1], step(n1 + 1.2 * (a2 - .5), -1, 1)), .82 * deep)
    lip = bell(e2, .06, .03) * step(deep - worn + .3 * n1, .1, .6) + .5 * bell(e1, .07, .04) * (1 - worn)
    col = mix(col, C['rim'], .30 * lip.clip(0, 1) * step(n1, -.8, .8)); col = mix(col, C['crack'], np.clip(.8 * k1 + .75 * k2, 0, .85))
    H += .010 * nf + .022 * n1 + .012 * lip - .05 * k1 - .034 * k2 + deep * (1 - worn) * ((b2 - .5) * .03 + .06 * (dx2 * (a2 - .5) + dy2 * (b2 - .5)))
    col *= (1 + .07 * nf + .05 * ng)[..., None]

    def lay(a, h, c, ro=.92, bite=.10, amt=1.):
        """Puts a layer down: `a` is how much there is of it (.5 is the border), hollows of the layer below fill first."""
        nonlocal H, col, rough
        t = step(a + (h - H) / bite * .22 + .10 * n1 + .05 * nf, .36, .64) * amt; H = H + (h - H) * t; col = mix(col, c, t); rough = rough + (ro - rough) * t; return t

    # -- silt of the old channels, combed by the current --
    U, V, _ = w.along(lines(w.f['beds']), 3.2); comb = np.sin(V * 7.5 + 2.2 * n2 + 5 * np.abs(U)); streak = nd.gaussian_filter(r(41).normal(size=(512, 512)).astype(F), 1., mode='wrap') * 3.4
    q = nd.map_coordinates(streak, [((U + .12 * n1) * 11 + 200) % 512, (V * 1.6) % 512], order=1, mode='grid-wrap')
    sc = mix(mix(C['silt'][0], C['silt'][1], step(q + .6 * n1, -1.3, 1.6)), C['silt'][2], .6 * step(n2, -.2, 1.4))
    e3, a3, _, _, _, _ = w.cells(.36, 13, X + wx * 1.7, Y + wy * 1.7, cut < 1.); mud = step(-cut - .25 + .25 * n2, 0, .35); k3 = step(e3, .018 + .010 * n1.clip(-1, 2), 0) * mud * step(n1 + .8 * n2, -.2, 1.1); sc = mix(sc, C['crack'], .5 * k3) * (1 + .12 * mud * (a3 - .5))[..., None]
    t_silt = lay(.52 - .8 * cut + .30 * n1 + .16 * n2, -.015 + .004 * comb * (1 - mud) + .014 * q - .02 * k3 + .012 * mud * bell(e3, .05, .03), sc, .74 - .22 * step(-cut, .1, .7), .13, .66 + .2 * step(-cut, 0, .8))

    # -- sand: low dunes, crest lines and wind ripples --
    ph = X + .20 * Y + .55 * w.fbm(2.6, 21, 3) + .10 * n1; du = ph / 4.4 + .4 * n6; saw = du - np.floor(du); ridge = np.where(saw < .72, step(saw, 0, .72), 1 - step(saw, .72, 1.)); amp = step(dune + .15 * n6, .45, 1.1)
    p2 = ph * 2.9 + .22 * w.fbm(.7, 22, 2) + .8 * ridge; rp = p2 - np.floor(p2); rip = np.where(rp < .68, rp / .68, (1 - rp) / .32); rip = rip * rip * (3 - 2 * rip); soft = step(n2 + .8 * ridge, -1.2, .6)
    dc = mix(mix(C['sand'][0], C['sand'][1], step(.5 * n2 + .9 * (ridge - .4) + .25 * nf, -1, 1)), C['sand'][2], .32 * (1 - rip) * soft + .28 * step(saw, .74, .86) * step(saw, 1., .93) * amp)
    t_sand = lay(dune + .20 * n2 + .1 * ridge, .16 * amp * ridge + .030 * rip * soft + .008 * nf, dc, .95, .13)

    # -- salt pans: wide polygons with raised, broken rims --
    e4, a4, b4, c4, _, _ = w.cells(1.75, 14, X + wx * 1.3, Y + wy * 1.3, pan > .05); e5 = w.cells(.38, 15, X + wx, Y + wy, pan > .05)[0]; br = step(n1 + .6 * n2 + .8 * (a4 - .4), -.7, 1.2)
    rim = np.exp(-(e4 / (.055 + .015 * n1.clip(-1, 1))) ** 2) * br; hair = step(e5, .014, 0) * step(b4 + .3 * n1, .45, .8)
    pc = mix(mix(C['pan'][0], C['pan'][1], step(.7 * n2 + 1.1 * (b4 - .5) + .3 * nf, -1.1, 1.)), C['pan'][2], .55 * step(a4 + .25 * n2, .55, .95)); pc = mix(pc, C['clay'][1], .38 * step(-n2 - .7 * n1 + .4 * (c4 - .5), .3, 1.6)); pc = mix(pc, C['crust'], .6 * rim); pc = mix(pc, C['clay'][0], .45 * hair + .4 * bell(e4, .13, .045) * br)
    lay(pan + .12 * n2 + .12 * (a4 - .5), .02 + .042 * rim + .006 * nf - .008 * hair + .02 * (b4 - .5), pc, .62 - .15 * step(b4, .5, .8) + .25 * rim)

    # -- trodden earth of the bases and roads --
    U, V, N = w.along(lines(w.f['roads'], 1.6), 2.6); U = U + .35 * np.sin(V * .35 + N) + .18 * np.sin(V * .83 + 2 * N)
    way = step(np.abs(U), 1.45 + .3 * n1, .55) * (N >= 0); peb = w.cells(.115, 16, X + wx * .3, Y + wy * .3, (earth > .08) | (way > .02) | (beach > .1), .95); grit = step(peb[0], .012, .04) * step(peb[1] + .05 * n1, .88, .92)
    ec = mix(mix(C['earth'][0], C['earth'][1], step(n1 + .5 * n2 + .3 * nf, -1.3, 1.3)), C['earth'][2], .5 * step(n2 + .4 * nf, .2, 1.6))
    lay(1.1 * step(earth, .12, .75) + .20 * n2 - .12, .015 + .02 * n1 + .008 * nf, ec, .9, .12, .9)
    col = mix(col, mix(ec, C['earth'][2], .5), .62 * way * step(n1 + .4 * n2, -1.8, .4)); H -= .035 * way; ruts, tread = np.zeros(w.sh, F), np.zeros(w.sh, F)
    for k in range(5):
        z = r(60 + k); on = step(np.sin(V * z.uniform(.09, .2) + z.uniform(0, 6) + 1.7 * N), -.1 - .1 * k, .5); o = z.uniform(-.55, .55) + .16 * np.sin(V * z.uniform(.4, .8) + z.uniform(0, 6)); gap, wid = z.choice((.36, .44, .56, .66)), z.choice((.05, .07, .11, .13))
        for sd in (-1, 1): d = np.abs(U - o - sd * gap); g = on * step(d, wid * 1.25, wid * .55); ruts = np.maximum(ruts, g); tread = np.maximum(tread, g * (wid > .1) * step(np.sin(V * 46), -.3, .6)); H += .018 * on * bell(d, wid * 1.5, .05) * way
    ruts *= way * step(n1 + .3 * nf, -1.5, .2); H -= ruts * (.042 - .009 * tread); col = mix(col, C['earth'][0] * .72, ruts * (.36 + .10 * tread)); rough = rough - .12 * ruts
    gt = grit * step(earth + way, .1, .6); H += gt * .03; col = mix(col, mix(C['stone'][0], C['stone'][1], peb[2]), .8 * gt)

    # -- paving: the causeway surfaces along the roads, a yard lies under each base --
    pav = np.full(w.sh, -1, F); E = [np.zeros(w.sh, F) for _ in range(6)]; src = [(step(np.sin(V * .13 + 2.1 * N + .6), .3, .95) * step(np.abs(U), 1.02 + .16 * n1, .80) * ((N == 0) | (N == 3)) * step(earth, .75, .45), V, U + 40, .60)]
    for k, s in enumerate(w.m['starts']): a = .38 - .72 * k; u, v = (X - s['x']) * math.cos(a) + (Y - s['y']) * math.sin(a), -(X - s['x']) * math.sin(a) + (Y - s['y']) * math.cos(a); src.append((step(np.maximum(np.abs(u) / 5.8, np.abs(v) / 4.4) + .22 * n2, 1.02, .5), u + 60, v + 60, .78))
    for k, s in enumerate(w.m.get('sites', [])): a = 1.1 * k; u, v = (X - s['x']) * math.cos(a) + (Y - s['y']) * math.sin(a), -(X - s['x']) * math.sin(a) + (Y - s['y']) * math.cos(a); src.append((.86 * step(np.maximum(np.abs(u) / 4.2, np.abs(v) / 3.1) + .3 * n2, 1.02, .5), u + 90, v + 90, .7))  # old foundations: somebody lived here
    for k, (a, u, v, size) in enumerate(src):  # no two stones alike, no straight course
        g = a > pav; pav[g] = a[g]; on = g & (a > .03)
        if on.any():
            for o, q in zip(E, w.cells(size, 70 + k, u / 1.22 + .10 * wx, v + .10 * wy, on, .92)): o[on] = q[on]
    e, a, b, c, fu, fv = E; silted = w.fbm(2.0, 28, 3); there = step(a, .20, .24) * step(pav * 1.05 - .50 * silted + .10 * n1 - .7 * (b - .5), .42, .62); top = step(e + .010 * nf, .012, .06); wear = step(n1 + nf * .5, -.6, 1.4); chip = step(w.fbm(.09, 23, 2) + 6 * (.05 - e), .9, 1.5)
    sc = mix(mix(C['paving'][0], C['paving'][1], step(b + .15 * n1, .15, .85)), C['paving'][2], .7 * step(c, .7, .8)) * (1 + .10 * nf + .10 * n1.clip(-2, 2))[..., None]; sc = mix(mix(sc, C['earth'][1], .30 + .45 * wear), C['earth'][0], .5 * chip); lean = fu * (a - .6) + fv * (b - .5)
    hs = .055 * top + .045 * (c - .5) + .16 * lean - .02 * chip; t = there * step(hs + .06 * there - .022 * n2 - H, -.01, .03); H = H + (np.maximum(hs, H - .02) - H) * t; col = mix(col, sc, t * (.25 + .75 * top)); col = mix(col, C['crack'], .5 * t * (1 - top)); rough = rough + (.78 - rough) * t

    # -- the yard of each base: pale, swept, nothing to read there --
    col = mix(col, mix(C['earth'][2], C['clay'][2], .5) * (1 + .05 * n1.clip(-2, 2) + .03 * nf)[..., None], .42 * step(earth, .25, .9) * (1 - .8 * there) * (1 - .4 * ruts))

    # -- coral terraces: a flight of rimmed basins, the lowest still full (the reef only) --
    if id == 'recif':
        q = w.fbm(4.6, 51, 3) + .22 * n1 * .5 + .5 * step(r_out, 3.5, .8) - 3 * earth - 2.2 * way - 1.6 * pan.clip(0, 1) - 2 * step(b_out, 3.6, 2.6) - 3 * step(r_out, .7, .2); q = step(q, .55, 1.75) ** .8 * 4 * land
        k = np.floor(q); f = q - k; lip = (bell(f, .10, .07) + .35 * bell(f, .24, .05)) * (k > 0) + .8 * bell(f, .98, .04) * (q > .5); drop = k + step(f, 0, .10) - 1; on = step(q, .15, .9)
        flat = nd.gaussian_filter(z0, 40) - z0; H = H + ((flat - .075 * drop.clip(0, 3) + .010 * n1) - H) * on * .85 + .055 * lip.clip(0, 1) * (1 + .4 * nf)
        tier = mix(mix(C['pan'][1], C['sand'][0], step(drop + .5 * n1, 0, 1.4)), lin('#b98d78'), .55 * step(drop + .4 * n2, .8, 2.)); col = mix(col, tier * (1 + .06 * nf)[..., None], .72 * on); col = mix(col, C['crust'], .85 * lip.clip(0, 1) * step(n1 + nf, -1.6, .3))
        full = step(q, 2.5, 2.66) * step(n6 + 1.3, 0, .4); deepness = step(q + .15 * n1, 2.5, 4.2); w2 = mix(lin('#b5cdb8'), lin('#5fa9a0'), deepness); knob = step(w.fbm(.45, 52, 2), .9, 1.5) * (1 - deepness * .5); w2 = mix(w2, lin('#b4705f'), .55 * knob)
        col = mix(col, w2 * (1 + .05 * nf)[..., None], .88 * full); H = H + (nd.gaussian_filter(H, 6) + .004 * nf + .03 * knob - H) * full; rough = rough + (.10 + .3 * knob - rough) * full

    # -- pebbles and shells thrown up by the last tides --
    bz = beach * (1 - .85 * way) * (1 - step(earth, .3, .7)); bs = w.cells(.23, 17, X + wx * .5, Y + wy * .5, beach > .1, .95)
    for (e, a, b, c, dx, dy), size, need in ((peb, .115, .42), (bs, .23, .60)):
        rad = np.hypot(dx * (1 + .5 * a), dy * (1.5 - .5 * a)) / (size * (.40 + .16 * a)); dome = np.sqrt(np.clip(np.minimum(1 - rad ** 2, e / (size * .2)), 0, 1)); here = step(bz + .22 * n1 + .45 * (a - .5), need, need + .06) * (dome > .05); pcx = np.stack(C['stone'])[(c * 5.99).astype(int)]
        rib = .5 + .5 * np.sin(np.arctan2(dy, dx + 1e-6) * 9); pcx = mix(pcx, C['earth'][1], .35) * (.72 + .36 * a)[..., None]; pcx = mix(pcx, C['crust'] * (.75 + .3 * rib)[..., None], step(b, .95, .96))
        H += here * dome * size * .34; col = mix(col, C['crack'], .35 * (1 - step(dome, .05, .4)) * step(bz + .22 * n1, need + .1, need + .4)); col = mix(col, pcx * (.62 + .42 * dome)[..., None], here * step(dome, .05, .35)); rough = rough - .2 * here * dome

    # -- terraces: damp earth, tide lines, white rims --
    wetness = step(b_out + .18 * n2 + .10 * n1, 2.7, .1) * land; col = mix(col, C['damp'], .60 * wetness); rough = rough - .34 * wetness
    near = step(b_out, 3.5, 2.7) * land * step(r_out, .1, .6); k = np.floor(level * 4 + .5); tone = mix(C['damp'], C['ochre'], step(level, .1, .6)); tone = mix(tone, C['pan'][0], .55 * step(level, .45, .95)); col = mix(col, tone * (.86 + .22 * (k % 2) + .06 * nf)[..., None], .62 * near * step(n1 + n2 * .5, -2.0, .3))
    gy, gx = np.gradient(nd.gaussian_filter(z0, 2.) * T); stair = step(np.hypot(gx, gy), .18, .5) * step(b_out, 3.4, 2.6) * step(b_out, .02, .15) * step(r_out, .1, .5)
    col = mix(col, C['crust'], .60 * stair * step(n1 + .4 * nf, -.9, .7)); H += .02 * stair * nf.clip(0, 2)
    edge = step(b_out + .13 * n1 + .16 * n2 + .05 * nf, .46, .08) * land; col = mix(col, C['crust'], .92 * edge); H += edge * (.045 + .03 * nf + .03 * n1.clip(-1, 2)); rough = rough + (.8 - rough) * edge

    # -- shell holes --
    for hx, hy, R in w.f['holes']:
        j0, j1, i0, i1 = (int(np.clip(v * T, 0, n)) for v, n in ((hy - y0 - 3.2 * R, w.sh[0]), (hy - y0 + 3.2 * R, w.sh[0]), (hx - x0 - 3.2 * R, w.sh[1]), (hx - x0 + 3.2 * R, w.sh[1])))
        if j0 >= j1 or i0 >= i1: continue
        q = np.s_[j0:j1, i0:i1]; dx, dy = X[q] - hx, Y[q] - hy; ang = np.arctan2(dy, dx); sd = float(hx * 7 + hy); d = np.hypot(dx, dy) / R * (1 + .06 * n1[q] + .05 * np.sin(3 * ang + sd)); ray = (.5 + .5 * np.sin(ang * 11 + sd + 2 * n1[q])) * (.5 + .5 * np.sin(ang * 5 + 2 * sd))
        H[q] = H[q] * (1 - .7 * step(d, 1.05, .8)) - .20 * R * step(d, 1., .1) + .085 * R ** .5 * bell(d, 1.08, .17) * (1 + .5 * n1[q]) + .03 * nf[q] * step(d, 1.9, .9)
        old = .5 + .5 * math.sin(sd * 3.1); col[q] = mix(col[q], C['scorch'], (.42 + .34 * old) * step(d, 1.25 + 1.5 * ray * old, .5) * step(n1[q] + nf[q], -2.2, .2)); col[q] = mix(col[q], C['earth'][2], .45 * bell(d, 1.12, .15) * step(nf[q] + n1[q], -.8, .8))

    # -- where living salt grows: a bleached, sea-green stain with roots of crust --
    P = np.array([(q['x'] + .5 + (((q['x'] * 31 + q['y'] * 17) % 11) * 2 - 10) / 62, q['y'] + .62) for q in w.m['salt']]); d, k = cKDTree(P).query(np.stack([X.ravel(), Y.ravel()], 1), distance_upper_bound=2.2, workers=-1); on = np.isfinite(d).reshape(w.sh); d = np.where(np.isfinite(d), d, 9).reshape(w.sh).astype(F)
    if on.any():
        ang = np.zeros(w.sh, F); ang[on] = np.arctan2(Y[on] - P[k.reshape(w.sh)[on], 1], X[on] - P[k.reshape(w.sh)[on], 0]); sd = np.where(on, k.reshape(w.sh) % 17, 0); root = (.5 + .5 * np.sin(ang * 7 + sd + 2.4 * n1 + .8 * d)) ** 3 * step(d, 1.5, .5); st = step(d + .16 * n1 + .05 * nf, 1.15, .35)
        col = mix(col, mix(C['pan'][0], lin('#7fb5b0'), .45), .62 * st); col = mix(col, C['crust'], .5 * np.maximum(root * step(nf + n1, -1, .6), bell(d + .10 * n1, .80, .10) * step(nf, -.6, .8) * .7)); H += .03 * root + .012 * st * nf; rough = rough - .15 * st

    # -- one light over it all: hollows gather dirt, crests are rubbed clean, broad drifts of tone --
    for s, k in ((2.5, 7.7), (9, 3.4)): col = col * np.clip(1 + k * (H - nd.gaussian_filter(H, s)), .62, 1.28)[..., None]
    rel = z0 - nd.gaussian_filter(z0, T * .8); col = col * np.clip(1 + .8 * rel * (rockm < .1), .8, 1.12)[..., None]
    for n, amt, seed in (('ochre', .26 + .26 * (id == 'naufrage'), 24), ('cool', .30 + .10 * (id == 'naufrage'), 25)): col = mix(col, C[n] * (col.mean(-1, keepdims=True) / C[n].mean()), amt * step(w.fbm(7.5, seed, 3), .2, 1.5))
    col = col * (1 + .10 * w.fbm(9, 26, 3))[..., None] * (1 - .34 * step(r_out + .12 * n1, 1.0, 0) * land)[..., None]; glow = np.zeros(w.sh, F)
    if C['glow'] is not None: glow = (np.maximum(k2 * deep, k3 * t_silt) * step(w.fbm(1.7, 27, 3) + .8 * step(b_out, 4, .5) + .5 * step(cut, .8, -.4), 1.15, 2.2) * (1 - t_sand) * (1 - earth)).clip(0, 1)
    return dict(w=w, z0=z0, H=H * step(rockm, .8, .2) * (1 - .8 * step(b_in, .2, .9)), col=np.clip(col, .004, .95).astype(F), rough=np.clip(rough, .3, 1).astype(F), glow=glow.astype(F), rockm=rockm, C=C, b_in=b_in)


def water(p):
    """Brine: clear over the last step, then dark; salt rafts, foam that follows the shore."""
    w, C, d = p['w'], p['C'], p['b_in']; n1, n2, nf = w.fbm(.8, 31, 4), w.fbm(3, 32, 4, 1.6, .7), w.fbm(.14, 33, 2); dd = d + .10 * n1; depth = step(dd, .0, 1.6); foam = 0; sky = step(w.fbm(4.5, 36, 3, 2.2, .7), .3, 1.6)
    col = mix(mix(C['brine'][2], C['brine'][1], step(dd, .05, .75)), C['brine'][0], .92 * step(dd + .25 * n2, .5, 2.3)); col = mix(col, C['brine'][1], .35 * step(n2 + .5 * n1, .4, 1.6) * depth)
    col = mix(col, C['cool'], .16 * sky * depth)
    for k, a in ((0, 1.), (1, .7), (2, .4)): foam = np.maximum(foam, a * bell(dd, .05 + .30 * k + .07 * np.sin(w.X * 1.3 + w.Y + 2 * k), .028 + .02 * n1.clip(-.8, 1)) * step(n1 + .7 * nf, -.7 + .5 * k, .5 + .5 * k))
    e, a, b, _, _, _ = w.cells(.5, 34, w.X + .1 * n1, w.Y + .1 * n1, d > 0); raft = step(a + .5 * step(1.5 - dd, 0, 1.3) + .34 * n2, 1.30, 1.34) * step(e - .05 * b, .02, .05) * (dd > .16); rim = bell(e, .08, .03) * raft
    col = mix(col, C['foam'], .85 * foam); col = mix(col, mix(C['pan'][0], C['crust'], b) * .62, .85 * raft); g = n2 + .7 * n1
    return dict(col=np.clip(col, .003, .95).astype(F), rough=np.clip(.05 + .5 * foam + .7 * raft, .04, 1).astype(F), H=(.018 * w.fbm(.5, 35, 3, 1.4, .7) * (1 - raft) + .02 * foam + .03 * raft + .03 * rim).astype(F), glow=((bell(w.fbm(1.1, 37, 4, 1.5, .8), 0, .10) + .25 * step(nf, .8, 2.)) * step(g, .2, 1.6) * (1 - raft) * (d > 0) * (C['glow'] is not None)).astype(F))


def sheet(id, box, out):
    """Everything terrain.py needs for one picture: surface, colours, water."""
    p = paint(id, *box); q = water(p); z = p['z0'] + p['H']; z = np.maximum(z, SEA + .05 - .9 * step(p['b_in'], -.04, .30)).astype(F); np.savez(out, box=np.array(box), z=z, low=nd.gaussian_filter(z, 1.5), col=p['col'], rough=p['rough'], glow=p['glow'], rockm=p['rockm'].astype(F), sea=nd.maximum_filter(p['b_in'], T // 3) > .02, wcol=q['col'], wrough=q['rough'], wH=q['H'], wglow=q['glow']); return p, q, z


def daylight(id, x0, y0, x1, y1):
    """The painted ground under a plain sun, without Blender, at the size and slant of the game."""
    from PIL import Image
    p = paint(id, x0, y0, x1, y1); q = water(p); z = p['z0'] + p['H']; sea = (z < SEA) & (p['b_in'] > .02); z = np.where(sea, SEA + q['H'], z); c = np.where(sea[..., None], q['col'], p['col']); gy, gx = np.gradient(z * T)
    n = np.stack([-gx, gy, np.ones_like(gx)], -1); n /= np.linalg.norm(n, axis=-1, keepdims=True); L = np.array([-.78, -.36, .72]); L /= np.linalg.norm(L); lit = np.clip(n @ L, 0, 1)[..., None]
    rock = p['rockm'][..., None]; c = c * (1 - .45 * rock); c = c * (lit * np.array([1, .74, .5]) * 1.9 + np.array([.34, .33, .58]) * 1.1); c = np.where(c < .0031, 12.92 * c, 1.055 * np.clip(c, 0, 9) ** (1 / 2.4) - .055); im = Image.fromarray((np.clip(c, 0, 1) * 255).astype(np.uint8))
    return im.resize((round((x1 - x0) * 62), round((y1 - y0) * 62 * math.sin(math.radians(50)))), Image.LANCZOS)


if __name__ == '__main__':
    id, a, out = sys.argv[1], [float(v) for v in sys.argv[2:6]], sys.argv[6]; daylight(id, *a).save(out)
