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


def channels(m, blocked, brine, seed):
    """Beds left by the sea: winding trunks from lake to lake and to the edge, and thinner arms that join them."""
    h, w = blocked.shape; rng = np.random.default_rng(seed); free = nd.distance_transform_edt(~(blocked & ~brine)); cost = np.exp(1.1 * nd.zoom(rng.normal(size=(h // 4 + 2, w // 4 + 2)), 4, order=3)[:h, :w]) + 6 / np.maximum(free, .5) ** 1.5
    for s in m['starts']: yy, xx = np.mgrid[0:h, 0:w]; cost += 9 * np.exp(-((xx - s['x']) ** 2 + (yy - s['y']) ** 2) / 260)
    stone = blocked & ~brine
    def path(a, goal):
        D = np.full((h, w), np.inf); prev = {}; D[a[1], a[0]] = 0; q = [(0, a)]
        while q:
            d, (x, y) = heapq.heappop(q)
            if goal[y, x]: break
            if d > D[y, x]: continue
            for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1), (1, 1), (1, -1), (-1, 1), (-1, -1)):
                u, v = x + dx, y + dy
                if not (0 <= u < w and 0 <= v < h) or stone[v, u]: continue
                c = d + math.hypot(dx, dy) * cost[v, u]
                if c < D[v, u]: D[v, u] = c; prev[u, v] = (x, y); heapq.heappush(q, (c, (u, v)))
        else: return None
        p = [(x, y)]
        while p[-1] in prev: p.append(prev[p[-1]])
        p = np.array(p[::-1], float) + .5
        if len(p) < 6: return None
        p = np.stack([nd.gaussian_filter1d(p[:, k], 1.6, mode='nearest') for k in (0, 1)], 1); g = np.random.default_rng(len(p) * 97 + int(p[0, 0] * 7)).normal(size=(len(p), 2)); return p + 2.6 * nd.gaussian_filter1d(g, 2.4, axis=0) * np.minimum(1, np.minimum(np.arange(len(p)), np.arange(len(p))[::-1]) / 4)[:, None]
    lab, n = nd.label(brine); out = []; bed = np.zeros((h, w), bool)
    if not n: return out
    size = nd.sum(brine, lab, range(1, n + 1)); order = np.argsort(-size); inner = [i + 1 for i in order if size[i] > 12]
    for k, i in enumerate(inner):  # each lake pours into another
        j = inner[(k + 1) % len(inner)]
        if j == i: continue
        ys, xs = np.nonzero(lab == i); c = rng.integers(len(xs)); p = path((int(xs[c]), int(ys[c])), lab == j)
        if p is not None: out.append((p, .95, .8)); bed[p[:, 1].astype(int).clip(0, h - 1), p[:, 0].astype(int).clip(0, w - 1)] = True
    for _ in range(int(26 * w * h / 6144)):  # arms
        x, y = int(rng.integers(3, w - 3)), int(rng.integers(3, h - 3))
        if stone[y, x] or brine[y, x] or bed[max(0, y - 4):y + 5, max(0, x - 4):x + 5].any(): continue
        p = path((x, y), bed)
        if p is not None and len(p) < 26: out.append((p, .12, .5)); bed[p[:, 1].astype(int).clip(0, h - 1), p[:, 0].astype(int).clip(0, w - 1)] = True
    return out


def scars(m, rd, blocked, seed):
    """Shell holes where people have fought before: on the way from base to base and round the lighthouses."""
    rng = np.random.default_rng(seed + 7); free = nd.distance_transform_edt(~blocked); out = []; main = rd[0]; h, w = blocked.shape
    foci = [main[int(len(main) * t)] for t in (.3, .5, .7)] + [np.array((r['x'], r['y'])) for r in m['relics']]
    for _ in range(4000):
        if len(out) >= int(46 * w * h / 6144): break
        f = foci[rng.integers(len(foci))]; x, y = f + rng.normal(size=2) * (4.6, 4.0); r = .42 + .85 * rng.random() ** 2.4
        if not (3 < x < w - 3 and 3 < y < h - 3) or free[int(y), int(x)] < r + 1.2: continue
        if any(math.hypot(x - s['x'] - .5, y - s['y'] - .5) < r + 1.1 for s in m['salt'] + m['relics']) or any(math.hypot(x - s['x'], y - s['y']) < 17 for s in m['starts']) or any(abs(x - s['x']) < 10 and abs(y - s['y']) < 8 for s in m.get('sites', [])) or any(math.hypot(x - a, y - b) < (r + c) * 1.05 for a, b, c in out): continue
        out.append((x, y, r))
    return out


def carve(sh, C, polys):
    """Distance to a set of polylines minus their width, growing downstream, plus flow direction left for the painter."""
    H, W = sh; best = np.full(sh, 9., np.float32)
    for p, wid0, wid1 in polys:
        q = np.concatenate([a + (b - a) * np.linspace(0, 1, 16, endpoint=False)[:, None] for a, b in zip(p, p[1:])]); t = np.linspace(0, 1, len(q)); line = np.full(sh, True); v = np.zeros(sh, np.float32)
        i, j = ((q[:, 1] + PAD) * C).astype(int).clip(0, H - 1), ((q[:, 0] + PAD) * C).astype(int).clip(0, W - 1); line[i, j] = False; v[i, j] = wid0 + (wid1 - wid0) * t
        y0, y1, x0, x1 = max(0, i.min() - 64), i.max() + 64, max(0, j.min() - 64), j.max() + 64
        d, (a, b) = nd.distance_transform_edt(line[y0:y1, x0:x1], return_indices=True); best[y0:y1, x0:x1] = np.minimum(best[y0:y1, x0:x1], d / C - v[y0:y1, x0:x1][a, b])
    return best


MOOD = {'estran': dict(dune=0., pan=0., clay=0.), 'naufrage': dict(dune=-.25, pan=-.35, clay=.25), 'recif': dict(dune=.55, pan=.1, clay=-.7)}  # leanings of each map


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
    YY, XX = np.mgrid[0:H, 0:W].astype(np.float32) / C - PAD; yard = np.clip(np.max([1.55 - np.hypot(XX - s['x'], (YY - s['y']) * 1.08) / 14.5 for s in m['starts']] + [1.45 - np.hypot(XX - s['x'], (YY - s['y']) * 1.3) / 8.5 for s in m.get('sites', [])], 0), 0, 1)  # calm ground to build on
    rd = roads(m, blocked); C2 = channels(m, blocked, g == '~', seed + 3); cut = carve(sh, C, C2) + .42 * mid; holes = scars(m, rd, blocked, seed)
    ground = .10 * fbm(sh, C * 6, seed + 40, 3) + .035 * fbm(sh, C * 1.6, seed + 50, 3); calm = step(r_out, 0, 1.5) * (1 - .6 * yard)
    height += ground * calm - .17 * step(cut, .55, -.75) * calm * step(b_out, 0, .4) + .035 * np.exp(-((cut - .75) / .35) ** 2) * calm
    # The lake went down by stages: a flight of shallow steps, broken here and there.
    bw = b_out + .30 * mid + .12 * wob; t = np.clip(bw / 2.7, 0, 1) * 4; stair = (np.floor(t) + step(t % 1, .0, .28)) / 4
    height += (.26 * stair - .30) * step(b_out, 3.3, 2.2) * (~brine) * calm - .66 * step(b_in, -.02, 1.1)
    height[brine] -= .30

    # Masks, all 0 to 1.
    Y, X = np.mgrid[0:H, 0:W].astype(np.float32); X, Y = X / C - PAD, Y / C - PAD
    base = np.max([1.55 - np.hypot(X - s['x'], (Y - s['y']) * 1.08) / 14.5 for s in m['starts']] + [.62 * np.clip(1.5 - np.hypot(X - s['x'], (Y - s['y']) * 1.3) / 8.5, 0, 1) for s in m.get('sites', [])], 0); earth = np.clip(base, 0, 1)
    sal = np.zeros(sh, np.float32)
    for s in m['salt']: sal = np.maximum(sal, np.exp(-((X - s['x'] - .5) ** 2 + (Y - s['y'] - .5) ** 2) / 9) * (1.0 if s['amount'] > 1000 else .62))
    line = np.zeros(sh, bool)
    for p in rd:
        for a, b in zip(p, p[1:]):
            for t in np.linspace(0, 1, 24): q = a + (b - a) * t; line[min(H - 1, int((q[1] + PAD) * C)), min(W - 1, int((q[0] + PAD) * C))] = True
    dr = nd.distance_transform_edt(~line) / C; road = step(dr + .35 * mid, 1.7, .3)
    lee = np.zeros(sh, np.float32); hi = ((height > .5) & rock).astype(np.float32)  # salt blown behind obstacles, wind from the west
    for k in range(1, 40): lee = np.maximum(lee, np.roll(hi, (int(k * 1.0), k * 3), (0, 1)) * (1 - k / 40))
    lee = nd.gaussian_filter(lee, C * .3) * (~rock)
    wet = step(b_out, 2.6, .2) * (~brine) + brine; shore = step(b_out, .75, .1) * (b_out > 0); foot = step(r_out, 1.6, 0) * (~rock) + rock
    mo = MOOD[id]; big2 = fbm(sh, C * 9, seed + 60, 4); big3 = fbm(sh, C * 11, seed + 70, 4); edge = np.minimum(np.minimum(X, w - X), np.minimum(Y, h - Y))
    away = 1 - np.clip(base * 1.1, 0, 1)
    pan = 1.35 * sal + .30 * big3 + mo['pan'] * .5 - .1
    dune = .75 * lee + .62 * big2 - .06 + .35 * step(edge, 9, 3) + mo['dune'] - .5 * earth - .55 * road
    clay = .6 * big + .2 * big3 + mo['clay'] - .1 - .7 * earth
    beach = step(b_out, 5.0, 3.6) * step(b_out, 2.0, 3.0) * (.55 + .55 * mid + .35 * big3) + .55 * step(abs(cut - .7), .55, .1) * step(mid, -.2, .8) + .45 * step(r_out, 1.3, .1) * step(mid, .1, 1.)
    kelp = (np.exp(-((cut - .55) / .55) ** 2) * step(big2, -.7, .3) + .95 * np.exp(-((b_out - 2.9) / .5) ** 2) * step(big, -.6, .3) + .6 * step(r_out, 1.1, .1) * step(big3, 0, .8)) * (r_out > 0) * (b_out > .8) * (1 - road) * (1 - earth * .8)
    f32 = lambda *a: np.stack(a, -1).astype(np.float32); one = lambda a: np.asarray(a, np.float32)
    height = nd.gaussian_filter(height, .6)
    np.savez(f'{ROOT}/captures/sol/{id}-new.npz', height=one(height), rockm=one(nd.gaussian_filter(one(rock), 1.2)), earth=one(earth), sal=one(sal), road=one(road), wet=one(wet), lee=one(lee), cut=one(cut), pan=one(pan), dune=one(dune), clay=one(clay), beach=one(beach), kelp=one(kelp), stair=one(np.where(brine, 0, stair)), macro=one(big), macro2=one(big2),
             r_in=one(r_in), r_out=one(np.minimum(r_out, l_out)), b_in=one(b_in), b_out=one(b_out), north=one(north), holes=np.array(holes, np.float32).reshape(-1, 3),
             roads=np.array([np.pad(p, ((0, 400 - len(p)), (0, 0)), constant_values=np.nan) for p in rd]), beds=np.array([np.pad(p, ((0, 400 - len(p)), (0, 0)), constant_values=np.nan) for p, _, _ in C2]).reshape(-1, 400, 2))
    os.replace(f'{ROOT}/captures/sol/{id}-new.npz', f'{ROOT}/captures/sol/{id}.npz'); print('fields', id, sh, 'height', height.min().round(2), height.max().round(2), 'roads', len(rd), 'beds', len(C2), 'holes', len(holes))


if __name__ == '__main__':
    os.makedirs(f'{ROOT}/captures/sol', exist_ok=True); [build(i) for i in sys.argv[1:]]
