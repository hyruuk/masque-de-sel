"""Draws the maps from a few strokes (ridges, lakes, passes, fields) and writes maps/<id>.json.
Usage: python3 tools/mapgen.py [id...]   A preview goes to captures/carte-<id>.png. Coordinates are cells, y down."""
import json, math, os, random, sys
import numpy as np
from scipy import ndimage as nd
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


class Sketch:
    """Signed fields on a fine grid: ridges and lakes are drawn with a wobbling hand, passes are cut clean."""
    S = 4

    def __init__(self, id, name, w, h, seed, wobble=1.0):
        self.id, self.name, self.w, self.h = id, name, w, h; self.r = random.Random(seed); S = self.S
        yy, xx = np.mgrid[0:h * S, 0:w * S]; self.x, self.y = (xx + .5) / S, (yy + .5) / S
        rng = np.random.default_rng(seed)
        def noise(cell, amp):
            n = nd.zoom(rng.normal(size=(int(h / cell) + 4, int(w / cell) + 4)), cell * S, order=3)
            return amp * n[:h * S, :w * S]
        self.wx, self.wy = (noise(5, .9 * wobble) + noise(2, .35 * wobble) for _ in range(2))
        self.rock = np.full(self.x.shape, 9.); self.brine = self.rock.copy(); self.keep = self.rock.copy(); self.nobuild = self.rock.copy(); self.hard = self.rock.copy()
        self.salt, self.relics, self.wrecks, self.decor, self.starts = [], [], [], [], []

    def mirror(self, p): return [(self.w - q[0], self.h - q[1], *q[2:]) for q in p]
    def both(self, f, p, *a, **k): f(p, *a, **k); f(self.mirror(p), *a, **k)

    def dist(self, pts, warp=True):
        X, Y = (self.x + self.wx, self.y + self.wy) if warp else (self.x, self.y)
        if len(pts) == 1: return np.hypot(X - pts[0][0], Y - pts[0][1])
        best = np.full(X.shape, 1e9)
        for (ax, ay), (bx, by) in zip(pts, pts[1:]):
            dx, dy = bx - ax, by - ay; t = np.clip(((X - ax) * dx + (Y - ay) * dy) / (dx * dx + dy * dy + 1e-9), 0, 1)
            best = np.minimum(best, np.hypot(X - ax - t * dx, Y - ay - t * dy))
        return best

    def ridge(self, pts, r): self.rock = np.minimum(self.rock, self.dist(pts) - r)
    def lake(self, pts, r): self.brine = np.minimum(self.brine, self.dist(pts) - r)
    def open(self, pts, r, build=True):
        d = self.dist(pts, False) - r; self.keep = np.minimum(self.keep, d)
        if not build: self.nobuild = np.minimum(self.nobuild, d)
    def rim(self, r):
        edge = np.minimum(np.minimum(self.x, self.w - self.x), np.minimum(self.y, self.h - self.y)) + .55 * self.wx + .55 * self.wy
        self.rock = np.minimum(self.rock, edge - r)

    def field(self, pts, n, amount, spread):
        """Scatters n crystals along a stroke, one per cell, in a loose clump."""
        cells = {(s['x'], s['y']) for s in self.salt}; done = 0
        for _ in range(4000):
            if done == n: break
            a = self.r.randrange(len(pts)); b = min(a + 1, len(pts) - 1); t = self.r.random()
            x = round(pts[a][0] + (pts[b][0] - pts[a][0]) * t + self.r.gauss(0, spread)); y = round(pts[a][1] + (pts[b][1] - pts[a][1]) * t + self.r.gauss(0, spread * .75))
            if not (3 <= x < self.w - 3 and 3 <= y < self.h - 3) or (x, y) in cells or sum((x - u) ** 2 + (y - v) ** 2 <= 1 for u, v in cells) > 1: continue
            cells.add((x, y)); done += 1; self.salt.append({'x': x, 'y': y, 'amount': amount})
            self.keep = np.minimum(self.keep, self.dist([(x + .5, y + .5)], False) - 1.9); self.nobuild = np.minimum(self.nobuild, self.dist([(x + .5, y + .5)], False) - 1.3)

    def relic(self, x, y):
        self.relics.append({'x': x, 'y': y}); self.open([(x + .5, y + .5)], 4.6, build=False)
    def wreck(self, x, y, salt):
        self.wrecks.append({'x': x, 'y': y, 'salt': salt}); self.open([(x + .5, y + .5)], 2.6)
    def start(self, x, y, r):
        self.starts.append({'x': x, 'y': y}); self.open([(x + .5, y + .5)], r)
    def landmark(self, type, x, y, rot=0., s=1., size=None):
        """Art; with a size (length, width) it also blocks the ground under it."""
        self.decor.append({'type': type, 'x': round(x, 2), 'y': round(y, 2), 'rot': round(rot, 3), 's': s})
        if size:
            u, v = self.x - x, self.y - y; c, k = math.cos(rot), -math.sin(rot); a, b = np.abs(u * c + v * k), np.abs(-u * k + v * c)
            self.hard = np.minimum(self.hard, np.maximum(a - size[0] / 2, b - size[1] / 2))

    def grid(self):
        S = self.S; cell = lambda a: a.reshape(self.h, S, self.w, S).mean((1, 3))
        rock, brine, keep = cell((self.rock < 0) & (self.keep > 0)), cell((self.brine < 0) & (self.keep > 0)), cell(self.nobuild < 0)
        g = np.full((self.h, self.w), '.'); g[keep > .4] = ','; g[brine > .5] = '~'; g[rock > .5] = '#'
        g[(cell(self.hard < 0) > .45) & (g != '~')] = '#'
        for e in (g[0], g[-1], g[:, 0], g[:, -1]): e[e != '~'] = '#'
        for ch, least in (('#', 5), ('~', 14)):  # no crumbs
            lab, n = nd.label(g == ch)
            for i in range(1, n + 1):
                if (lab == i).sum() < least: g[lab == i] = '.'
        lab, n = nd.label((g != '#') & (g != '~'))
        for i in range(1, n + 1):  # sealed pockets become rock
            if (lab == i).sum() < 60: g[lab == i] = '#'
        return g

    def room(self, g, r=14):
        """On the small maps the ground around a Nef is kept for building, roads or not."""
        if self.id == 'estran': return
        salt = {(q['x'], q['y']) for q in self.salt}; far = lambda p, x, y: math.hypot(x - p['x'], y - p['y'])
        for y, x in np.argwhere(g == ','):
            if (x, y) not in salt and any(far(q, x, y) <= r for q in self.starts) and all(far(q, x, y) > 4 for q in self.relics): g[y, x] = '.'

    def write(self):
        g = self.grid(); self.room(g); rows = [''.join(r) for r in g]
        path = f'{ROOT}/maps/{self.id}.json'  # amounts already in the file win: they are tuned by hand for balance
        tuned = {(q['x'], q['y']): q['amount'] for q in json.load(open(path))['salt']} if os.path.exists(path) else {}
        for q in self.salt: q['amount'] = tuned.get((q['x'], q['y']), q['amount'])
        data = dict(id=self.id, name=self.name, w=self.w, h=self.h, terrain=rows, starts=self.starts, salt=self.salt, relics=self.relics, wrecks=self.wrecks, decor=self.decor)
        J = lambda v: json.dumps(v, ensure_ascii=False)
        body = ',\n'.join(f'  {J(k)}: ' + ('[\n    ' + ',\n    '.join(J(q) for q in v) + '\n  ]' if isinstance(v, list) and v else J(v)) for k, v in data.items())
        open(path, 'w').write('{\n' + body + '\n}\n')
        im = np.zeros((self.h, self.w, 3), np.uint8)
        for ch, c in (('.', (200, 170, 145)), (',', (180, 150, 128)), ('#', (70, 40, 38)), ('~', (120, 15, 35))): im[g == ch] = c
        for s in self.salt: im[s['y'], s['x']] = (90, 230, 220)
        for s in self.relics: im[s['y'] - 1:s['y'] + 1, s['x'] - 1:s['x'] + 1] = (255, 200, 40)
        for s in self.wrecks: im[s['y'], s['x']] = (30, 90, 255)
        for s, c in zip(self.starts, ((255, 0, 0), (0, 200, 120))): im[s['y'] - 2:s['y'] + 3, s['x'] - 4:s['x'] + 4] = c
        Image.fromarray(im).resize((self.w * 14, self.h * 14), 0).save(f'{ROOT}/captures/carte-{self.id}.png')
        print(self.id, {c: int((g == c).sum()) for c in '.,#~'}, 'salt', len(self.salt), sum(s['amount'] for s in self.salt))


def estran():
    """The strand. Two bases in opposite corners; a rich basin in the middle, ringed by reefs; a sea road along each long side."""
    m = Sketch('estran', 'L’Estran', 96, 64, 11); both = m.both
    m.rim(1.3)
    # Base wall: north door (narrow, to the expansion), east door (wide, to the war).
    both(m.ridge, [(0, 38), (6.5, 38)], 1.3); both(m.ridge, [(15.5, 37.5), (23, 36), (28.5, 38), (31, 41.5)], 1.5); both(m.ridge, [(32, 51.5), (31, 54.5)], 1.4)
    both(m.ridge, [(0, 20.5), (9, 19), (16.5, 20)], 1.4); both(m.ridge, [(24, 18.5), (29, 17)], 1.3)  # wall between the expansion and the far corner
    # Reefs around the central basin, four ways in.
    m.ridge([(37, 22.5), (43.5, 18.8), (51, 19.2)], 1.9); m.ridge([(59.5, 41.5), (52, 45), (45, 44.6)], 1.9)
    both(m.ridge, [(33.6, 31), (34.8, 36)], 1.4)
    # Brine: a long lake leads from each outer lighthouse into a base; a pond by each expansion.
    m.lake([(29, 58.5), (36, 57), (44, 57.5), (49, 56)], 3.4); m.lake([(67, 5.5), (60, 7), (52, 5.5), (47, 8)], 3.3)
    m.lake([(27, 23.5), (30, 22.3)], 2.1); m.lake([(69, 40.5), (66, 41.5)], 2.1)
    # Lone reefs that split the wide lanes.
    m.ridge([(41, 51), (43.5, 50.3)], .8); m.ridge([(53.5, 13), (55, 13.6)], .8); m.ridge([(22, 10.5), (24, 8)], 1.0); m.ridge([(73.5, 54), (72, 56)], 1.0)
    m.landmark('galion', 63.5, 49.5, .5, 1.0, (8, 3)); m.landmark('leviathan', 29.2, 11.2, .35, 1.0, (8, 3.4)); m.landmark('port', 25, 4.2, 0, 1.0, (8, 2.4)); m.landmark('galion', 72.6, 24.6, 2.5, .8, (6, 2.6))
    m.landmark('port', 70, 60.2, 0, 1.0, (7, 2.4))
    # What must stay open, whatever the hand does.
    m.start(14, 50, 8.5); m.start(81, 13, 8.5)
    both(m.open, [(14, 50), (24, 45)], 6.5); both(m.open, [(9, 56), (22, 56)], 3.5); both(m.open, [(11, 44), (11, 32)], 3.1, False); both(m.open, [(24, 46.5), (28, 46.5)], 3.3); both(m.open, [(28, 46.5), (34, 46.5), (40, 40)], 3.3, False)
    both(m.open, [(10, 29), (21, 30)], 5); both(m.open, [(20.5, 27), (20.5, 14)], 3.0, False); both(m.open, [(22, 31), (32, 26), (38, 27)], 3.0); both(m.open, [(34, 47), (48, 49.5), (58, 53)], 3.2); both(m.open, [(20, 13.5), (28, 15.5), (38, 10)], 3.1)
    m.open([(41, 27), (54, 27)], 3.3, False); m.open([(41, 36), (54, 36)], 3.3, False); both(m.open, [(58, 53), (75, 50), (83, 47)], 3.2)
    m.field([(5, 45), (6, 53), (8, 57)], 14, 800, 1.1); m.field([(90, 18), (89, 10), (87, 6)], 14, 800, 1.1)  # home
    m.field([(5, 26), (12, 24.5)], 11, 800, 1.1); m.field([(90, 37), (83, 38.5)], 11, 800, 1.1)  # expansion
    m.field([(43, 28), (47, 26.5), (52, 28)], 13, 1300, 1.3); m.field([(44, 36), (49, 37), (53, 35)], 13, 1300, 1.3)  # the prize
    m.field([(10, 8), (15, 6)], 8, 550, 1.0); m.field([(85, 55), (80, 57)], 8, 550, 1.0)  # far corners, poor
    m.relic(36, 9); m.relic(57, 54); m.relic(46, 32)
    for x, y, s in ((29, 31, 300), (66, 32, 300), (40, 15, 350), (55, 48, 350), (5, 14, 400), (90, 49, 400), (36, 51, 250), (60, 12, 250), (57, 31, 300), (39, 32, 300)): m.wreck(x, y, s)
    m.landmark('ancre', 26, 34, .5, 1.); m.landmark('ancre', 77, 44, 2.2, 1.)
    # Art on ground that blocks already: piers and barges in the brine, ruins on the reefs.
    m.landmark('jetee', 39.5, 56.2, -1.571, 1.0); m.landmark('jetee', 56.2, 6.4, 1.571, 0.9); m.landmark('barque', 30.5, 57.4, 0.5, 1.0); m.landmark('barque', 64.2, 4.8, 2.8, 1.0); m.landmark('ruine', 48.5, 19.6, 0, 0.9); m.landmark('ruine', 50.5, 43.7, 2, 0.9)
    m.write()


def recif():
    """The reef: small, open, fast. Bases left and right, three lanes, thin cover."""
    m = Sketch('recif', 'Le Récif', 64, 48, 23); both = m.both; m.rim(1.2)
    both(m.ridge, [(18.5, 13.5), (19, 19)], 1.4); both(m.ridge, [(19, 29), (18.5, 33)], 1.4)
    both(m.ridge, [(28, 13.5), (33.5, 12)], 1.2); m.lake([(29.5, 22.5), (34, 25.5)], 2.2)
    m.lake([(14, 45), (24, 44)], 2.5); m.lake([(50, 3), (40, 4)], 2.5)
    m.landmark('leviathan', 38.5, 36.6, .3, .9, (7, 3))
    m.start(10, 25, 8.5); m.start(53, 22, 8.5)
    both(m.open, [(8, 15), (8, 35)], 4); both(m.open, [(14, 24), (25, 24.5)], 3.4, False); both(m.open, [(12, 12), (24, 8.5), (36, 8.5), (48, 10)], 3.3); both(m.open, [(12, 36), (22, 38)], 3.2)
    m.open([(24, 17.5), (40, 17.5)], 2.8); m.open([(24, 30.5), (40, 30.5)], 2.8)
    m.field([(4, 17), (4.5, 25), (4, 31)], 13, 800, .9); m.field([(59.6, 30), (59.4, 22), (59.6, 16)], 13, 800, .9)
    m.field([(10, 40), (16, 40)], 8, 800, .9); m.field([(53, 8), (47, 8)], 8, 800, .9)
    m.field([(28, 17), (35, 17)], 9, 1200, 1.); m.field([(35, 30), (28, 30)], 9, 1200, 1.)
    m.relic(31, 7); m.relic(32, 40)
    for x, y, s in ((15, 7, 300), (48, 41, 300), (25, 35, 250), (39, 13, 250), (25, 23, 200), (38, 25, 200)): m.wreck(x, y, s)
    # Art on ground that blocks already: piers and barges in the brine, ruins on the reefs.
    m.landmark('jetee', 44.5, 4.6, 1.571, 0.9); m.landmark('barque', 48.5, 2.8, 0.5, 0.9); m.landmark('barque', 32.2, 24.2, 2.4, 0.9); m.landmark('ruine', 18.8, 15, 0, 0.85)
    m.write()


def naufrage():
    """The graveyard of ships: hulls make the walls. Starts face each other along the diagonal, three lighthouses in a line."""
    m = Sketch('naufrage', 'Le Naufrage', 80, 56, 37); both = m.both; m.rim(1.4)
    both(m.ridge, [(14, 18.5), (21, 21)], 1.3); both(m.ridge, [(27, 0), (26, 5)], 1.4); both(m.ridge, [(0, 25), (4.5, 25)], 1.3); both(m.ridge, [(27.5, 13), (26.5, 17.5)], 1.2)
    both(m.ridge, [(12, 36), (18, 34)], 1.2); m.lake([(37, 6), (47, 5.5), (55, 7)], 3.); m.lake([(43, 50), (33, 50.5), (25, 49)], 3.); m.lake([(39, 27.5), (41.5, 29)], 2.4); m.lake([(4, 35.5), (4, 39)], 2.); m.lake([(76, 20.5), (76, 17)], 2.)
    m.landmark('galion', 32.5, 22.5, .9, 1.1, (9, 3.2)); m.landmark('galion', 48, 34, .75, 1.1, (9, 3.2)); m.landmark('galion', 36.5, 39, -.25, 1., (8, 3)); m.landmark('galion', 44.5, 16, -.3, 1., (8, 3))
    m.landmark('galion', 20, 41.5, .4, .8, (6, 2.6)); m.landmark('leviathan', 60, 13.6, .25, .9, (7, 3)); m.landmark('port', 63, 53, 0, 1., (7, 2.4)); m.landmark('galion', 60.5, 39.5, 2.2, .8, (6, 2.6))
    m.start(12, 10, 8.5); m.start(67, 45, 8.5)
    both(m.open, [(12, 10), (20, 12)], 6); both(m.open, [(20, 9), (34, 9.5)], 3.2, False); both(m.open, [(9, 16), (9, 31)], 3.2, False); both(m.open, [(9, 31), (22, 28), (28, 27)], 3.6); both(m.open, [(34, 10), (38, 12), (52, 12), (62, 20), (70, 24)], 3.1); both(m.open, [(28, 27), (30, 33), (40, 34)], 3.1)
    m.field([(4, 8), (6, 15)], 13, 800, 1.1); m.field([(75, 47), (73, 40)], 13, 800, 1.1)
    m.field([(13, 28), (17, 30)], 9, 800, 1.); m.field([(66, 27), (62, 25)], 9, 800, 1.)
    m.field([(35, 29), (37, 33)], 9, 1300, 1.); m.field([(44, 26), (42, 22)], 9, 1300, 1.); m.field([(10, 47), (15, 48)], 8, 600, 1.); m.field([(69, 8), (64, 7)], 8, 600, 1.)
    m.relic(24, 35); m.relic(55, 20); m.relic(39, 23)
    for x, y, s in ((30, 6, 300), (49, 49, 300), (6, 44, 450), (73, 11, 450), (26, 25, 350), (53, 30, 350), (30, 43, 300), (49, 12, 300), (16, 25, 250), (63, 30, 250), (44, 40, 400), (35, 15, 400)): m.wreck(x, y, s)
    m.landmark('ancre', 30, 36, 1.0, 1.); m.landmark('ancre', 50, 24, 2.6, 1.)
    # Art on ground that blocks already: piers and barges in the brine, ruins on the reefs.
    m.landmark('jetee', 46.5, 6.3, 1.571, 1.0); m.landmark('jetee', 34.5, 48.4, -1.571, 0.9); m.landmark('barque', 40.5, 4.6, 0.4, 1.0); m.landmark('barque', 27.6, 50.2, 2.6, 1.0); m.landmark('ruine', 17, 20.2, 1, 0.9)
    m.write()


if __name__ == '__main__':
    for n in sys.argv[1:] or ('estran', 'recif', 'naufrage'): globals()[n]()
