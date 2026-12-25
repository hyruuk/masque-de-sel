"""Turns a map's grid into what the renderer needs: heights, ground masks, natural roads. Plain numpy, no Blender.
Usage: python3 art3d/seabed.py MAP_ID   ->  captures/sol/<id>.npz
What blocks on the grid rises, brine sinks, and nothing on open ground stands high enough to hide a unit."""
import heapq, json, math, os, sys
import numpy as np
from scipy import ndimage as nd

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PAD, RES = 5, 16  # cells added around the map, samples per cell
SEE = 1.19  # a slope of 1.19 going north is exactly edge-on for a camera at 50 degrees


def noise(shape, cell, seed):
    r = np.random.default_rng(seed); n = nd.zoom(r.normal(size=(int(shape[0] / cell) + 4, int(shape[1] / cell) + 4)), cell, order=3)
    return n[:shape[0], :shape[1]]
def fbm(shape, cell, seed, octaves=4):
    out = 0; amp = 1.
    for k in range(octaves):
        c = cell / 2 ** k
        if c < 2: break
        out = out + amp * noise(shape, c, seed + k); amp *= .5
    return out / 1.6
def step(x, a, b): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)


def roads(m, blocked):
    """Least-effort paths between the places people go: bases, crystals, lighthouses."""
    free = nd.distance_transform_edt(~blocked); h, w = blocked.shape
    def path(a, b):
        D = np.full((h, w), np.inf); prev = {}; D[a[1], a[0]] = 0; q = [(0, a)]
        while q:
            d, (x, y) = heapq.heappop(q)
            if (x, y) == b: break
            if d > D[y, x]: continue
            for dx in (-1, 0, 1):
                for dy in (-1, 0, 1):
                    u, v = x + dx, y + dy
                    if not (dx or dy) or not (0 <= u < w and 0 <= v < h) or blocked[v, u]: continue
                    c = d + math.hypot(dx, dy) * (1 + 5 / free[v, u] ** 1.5)
                    if c < D[v, u]: D[v, u] = c; prev[u, v] = (x, y); heapq.heappush(q, (c, (u, v)))
        p = [b]
        while p[-1] in prev: p.append(prev[p[-1]])
        p = np.array(p[::-1], float) + .5
        return np.stack([nd.gaussian_filter1d(p[:, k], 2.2, mode='nearest') for k in (0, 1)], 1) if len(p) > 4 else None
    S = [(s['x'], s['y']) for s in m['starts']]; R = [(s['x'], s['y']) for s in m['relics']]
    salt = [(s['x'], s['y']) for s in m['salt']]; far = salt[len(salt) // 2:] + salt[::9]
    pairs = [(S[0], S[1])] + [(s, r) for s in S for r in R] + [(R[i], R[j]) for i in range(len(R)) for j in range(i)] + [(min(S, key=lambda s: math.dist(s, c)), c) for c in salt[::9] + far[::8]]
    return [p for p in (path(a, b) for a, b in pairs) if p is not None]


def build(id):
    m = json.load(open(f'{ROOT}/maps/{id}.json')); w, h = m['w'], m['h']; g = np.array([list(r) for r in m['terrain']])
    seed = sum(map(ord, id)); blocked = (g == '#') | (g == '~')
    lm = np.zeros((h, w), bool); yy, xx = np.mgrid[0:h, 0:w] + .5  # cells blocked by a wreck or a skeleton, not by rock
    for d in m['decor']:
        size = {'galion': (8.4, 3.4), 'leviathan': (8.4, 3.8), 'port': (8.4, 2.8)}.get(d['type'])
        if size:
            u, v = xx - d['x'], yy - d['y']; c, k = math.cos(d['rot']), -math.sin(d['rot'])
            lm |= (abs(u * c + v * k) < size[0] * d['s'] / 2 + .5) & (abs(-u * k + v * c) < size[1] * d['s'] / 2 + .5)
    lm &= g == '#'
    P = lambda a: np.pad(a, PAD, mode='edge'); up = lambda a: np.kron(P(a).astype(np.float32), np.ones((RES, RES), np.float32))
    H, W = (h + 2 * PAD) * RES, (w + 2 * PAD) * RES; sh = (H, W); C = float(RES)
    wob = fbm(sh, C * 1.5, seed, 4)
    def shape(mask, amp): return nd.gaussian_filter(up(mask), C * .42) + amp * wob > .5
    rock, brine = shape((g == '#') & ~lm, .11), shape(g == '~', .09); land = up(lm) > .5
    din = lambda a: nd.distance_transform_edt(a) / C
    r_in, r_out, b_in, b_out, l_out = din(rock), din(~rock), din(brine), din(~brine), din(~land)
    # Rows of samples between here and the next open ground to the north.
    north = np.zeros(sh, np.float32); run = np.full(W, 3 * C, np.float32)
    for y in range(H):
        run = np.where(rock[y], run + 1, 0); north[y] = run
    north = nd.gaussian_filter(north / C, C * .12)
    big, mid = fbm(sh, C * 7, seed + 10, 3), fbm(sh, C * 2.2, seed + 20, 4)
    flute, grit = (1 - 2 * abs(fbm(sh, C * c, seed + s, 3)) for c, s in ((.75, 30), (.34, 35))); d = r_in + (.2 * flute + .08 * grit) * step(r_in, 0, .25)
    tall = np.clip(1.75 + .5 * big + .3 * mid, 1., 2.7); prof = step(d, -.05, .62)
    t = prof * 3.2; prof = .55 * prof + .45 * (np.floor(t) + np.minimum(1, (t % 1) * 2.2)) / 3.2  # ledges
    height = np.minimum(tall * np.clip(prof, 0, 1), SEE * .92 * north + .12) * (r_in > 0) + rock * (.14 * mid + .12 * flute + .05 * grit) * step(r_in, .15, .8)
    height += .22 * step(r_out, .9, 0) * (.6 + .5 * mid) * (r_out > 0)  # scree at the foot
    height += .28 * step(l_out, 1.0, 0)
    ground = .07 * fbm(sh, C * 5, seed + 40, 3) + .035 * fbm(sh, C * 1.6, seed + 50, 3)
    height += ground * step(r_out, 0, 1.5) - .62 * step(b_in, -.02, 1.0) + .07 * step(b_out, .5, .1) * (b_out > 0) * np.clip(.7 + 1.2 * mid, 0, 2)
    height[brine] -= .06

    # Masks, all 0 to 1.
    Y, X = np.mgrid[0:H, 0:W].astype(np.float32); X, Y = X / C - PAD, Y / C - PAD
    base = np.max([1.25 - np.hypot(X - s['x'], (Y - s['y']) * 1.15) / 12 for s in m['starts']], 0); earth = np.clip(base, 0, 1)
    sal = np.zeros(sh, np.float32)
    for s in m['salt']: sal = np.maximum(sal, np.exp(-((X - s['x'] - .5) ** 2 + (Y - s['y'] - .5) ** 2) / 9) * (1.0 if s['amount'] > 1000 else .62))
    rd = roads(m, blocked); line = np.zeros(sh, bool)
    for p in rd:
        for a, b in zip(p, p[1:]):
            for t in np.linspace(0, 1, 24): q = a + (b - a) * t; line[min(H - 1, int((q[1] + PAD) * C)), min(W - 1, int((q[0] + PAD) * C))] = True
    dr = nd.distance_transform_edt(~line) / C; road = step(dr + .35 * mid, 1.7, .3)
    lee = np.zeros(sh, np.float32); hi = ((height > .5) & rock).astype(np.float32)  # salt blown behind obstacles, wind from the west
    for k in range(1, 40): lee = np.maximum(lee, np.roll(hi, (int(k * 1.0), k * 3), (0, 1)) * (1 - k / 40))
    lee = nd.gaussian_filter(lee, C * .3) * (~rock)
    wet = step(b_out, 2.6, .2) * (~brine) + brine; shore = step(b_out, .75, .1) * (b_out > 0); foot = step(r_out, 1.6, 0) * (~rock) + rock
    region = step(big + .8 * np.sin(X / 17 + seed) * np.cos(Y / 13), -.8, .9)
    f32 = lambda *a: np.stack(a, -1).astype(np.float32)
    np.savez(f'{ROOT}/captures/sol/{id}.npz', height=height.astype(np.float32), m0=f32(earth, sal, road, wet), m1=f32(rock, shore, lee, region), r_in=r_in.astype(np.float32), r_out=np.minimum(r_out, l_out).astype(np.float32),
             b_in=b_in.astype(np.float32), b_out=b_out.astype(np.float32), north=north.astype(np.float32), foot=foot.astype(np.float32), road=road.astype(np.float32), roads=np.array([np.pad(p, ((0, 400 - len(p)), (0, 0)), constant_values=np.nan) for p in rd]))
    print('fields', id, sh, 'height', height.min().round(2), height.max().round(2), 'roads', len(rd))


if __name__ == '__main__':
    os.makedirs(f'{ROOT}/captures/sol', exist_ok=True); [build(i) for i in sys.argv[1:]]
