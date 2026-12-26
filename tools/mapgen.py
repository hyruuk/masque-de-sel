"""Draws the maps from a few strokes (ridges, lakes, passes, fields) and writes maps/<id>.json.
Usage: python3 tools/mapgen.py [id...]   A preview goes to captures/carte-<id>.png. Coordinates are cells, y down."""
import json, math, os, random, sys
import numpy as np
from scipy import ndimage as nd
from PIL import Image, ImageDraw

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


class Sketch:
    """Signed fields on a fine grid: ridges and lakes are drawn with a wobbling hand, passes are cut clean."""
    S = 4

    def __init__(self, id, name, w, h, seed, wobble=1.0, even=False):
        self.even = even  # the right half is the left one turned by 180 degrees: nobody can call it unfair
        self.id, self.name, self.w, self.h = id, name, w, h; self.r = random.Random(seed); S = self.S
        yy, xx = np.mgrid[0:h * S, 0:w * S]; self.x, self.y = (xx + .5) / S, (yy + .5) / S
        rng = np.random.default_rng(seed)
        def noise(cell, amp):
            n = nd.zoom(rng.normal(size=(int(h / cell) + 4, int(w / cell) + 4)), cell * S, order=3)
            return amp * n[:h * S, :w * S]
        self.wx, self.wy = (noise(7.5, 1.3 * wobble) + noise(3, .5 * wobble) + noise(1.6, .16 * wobble) for _ in range(2))
        self.rock = np.full(self.x.shape, 9.); self.brine = self.rock.copy(); self.keep = self.rock.copy(); self.nobuild = self.rock.copy(); self.hard = self.rock.copy()
        self.salt, self.relics, self.wrecks, self.decor, self.starts = [], [], [], [], []; self.moved = {}  # crystals shifted once the ground is settled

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
        """Scatters n crystals along a stroke, one per cell, in a loose clump, and the same for the other side."""
        cells = {(s['x'], s['y']) for s in self.salt}; done = 0
        for _ in range(4000):
            if done == n: break
            a = self.r.randrange(len(pts)); b = min(a + 1, len(pts) - 1); t = self.r.random()
            x = round(pts[a][0] + (pts[b][0] - pts[a][0]) * t + self.r.gauss(0, spread)); y = round(pts[a][1] + (pts[b][1] - pts[a][1]) * t + self.r.gauss(0, spread * .75))
            if not (3 <= x < self.w - 3 and 3 <= y < self.h - 3) or (x, y) in cells or sum((x - u) ** 2 + (y - v) ** 2 <= 1 for u, v in cells) > 1: continue
            cells.add((x, y)); done += 1
            for u, v in ((x, y), (self.w - 1 - x, self.h - 1 - y)):
                self.salt.append({'x': u, 'y': v, 'amount': amount}); d = self.dist([(u + .5, v + .5)], False); self.keep = np.minimum(self.keep, d - 1.9); self.nobuild = np.minimum(self.nobuild, d - 1.3)

    def relic(self, x, y):
        self.relics.append({'x': x, 'y': y}); self.open([(x + .5, y + .5)], 5.6, build=False)
    def wreck(self, x, y, salt):
        self.wrecks.append({'x': x, 'y': y, 'salt': salt}); self.open([(x + .5, y + .5)], 3.)
    def start(self, x, y, r):
        self.starts.append({'x': x, 'y': y}); self.open([(x + .5, y + .5)], r)
    def hull(self, type, x, y, rot=0., s=1.):
        """A landmark that blocks the ground under it, at its own scale."""
        a, b = {'galion': (8, 3), 'leviathan': (7.8, 3.3), 'port': (7.6, 2.4)}[type]; self.landmark(type, x, y, rot, s, (a * s, b * s))
    def landmark(self, type, x, y, rot=0., s=1., size=None):
        """Art; with a size (length, width) it also blocks the ground under it."""
        self.decor.append({'type': type, 'x': round(x, 2), 'y': round(y, 2), 'rot': round(rot, 3), 's': s})
        if size:
            u, v = self.x - x, self.y - y; c, k = math.cos(rot), -math.sin(rot); a, b = np.abs(u * c + v * k), np.abs(-u * k + v * c)
            self.hard = np.minimum(self.hard, np.maximum(a - size[0] / 2, b - size[1] / 2))

    def grid(self):
        if self.even: self.hard = np.minimum(self.hard, self.hard[::-1, ::-1])
        g = self.marks()
        if self.even: g[:, self.w // 2:] = g[::-1, ::-1][:, self.w // 2:]
        return g

    def marks(self):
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

    def room(self, g, r=19):
        """The ground around a Nef is kept for building, roads or not."""
        salt = {(q['x'], q['y']) for q in self.salt}; far = lambda p, x, y: math.hypot(x - p['x'], y - p['y'])
        for y, x in np.argwhere(g == ','):
            if (x, y) not in salt and any(far(q, x, y) <= r for q in self.starts) and all(far(q, x, y) > 4 for q in self.relics): g[y, x] = '.'

    def write(self):
        g = self.grid(); self.room(g); rows = [''.join(r) for r in g]
        for q in self.salt: q['x'], q['y'] = self.moved.get((q['x'], q['y']), (q['x'], q['y']))
        path = f'{ROOT}/maps/{self.id}.json'  # amounts already in the file win: they are tuned by hand for balance
        old = json.load(open(path)) if os.path.exists(path) else {}; tuned = {(q['x'], q['y']): q['amount'] for q in old['salt']} if old.get('w') == self.w else {}
        for q in self.salt: q['amount'] = tuned.get((q['x'], q['y']), q['amount'])
        data = dict(id=self.id, name=self.name, w=self.w, h=self.h, terrain=rows, starts=self.starts, salt=self.salt, relics=self.relics, wrecks=self.wrecks, decor=self.decor)
        J = lambda v: json.dumps(v, ensure_ascii=False)
        body = ',\n'.join(f'  {J(k)}: ' + ('[\n    ' + ',\n    '.join(J(q) for q in v) + '\n  ]' if isinstance(v, list) and v else J(v)) for k, v in data.items())
        open(path, 'w').write('{\n' + body + '\n}\n')
        im = np.zeros((self.h, self.w, 3), np.uint8); Z = 8
        for ch, c in (('.', (200, 170, 145)), (',', (180, 150, 128)), ('#', (70, 40, 38)), ('~', (120, 15, 35))): im[g == ch] = c
        for s in self.salt: im[s['y'], s['x']] = (90, 230, 220)
        for s in self.relics: im[s['y'] - 1:s['y'] + 1, s['x'] - 1:s['x'] + 1] = (255, 200, 40)
        for s in self.wrecks: im[s['y'], s['x']] = (30, 90, 255)
        for s, c in zip(self.starts, ((255, 0, 0), (0, 200, 120))): im[s['y'] - 2:s['y'] + 3, s['x'] - 4:s['x'] + 4] = c
        pic = Image.fromarray(im).resize((self.w * Z, self.h * Z), 0); d = ImageDraw.Draw(pic)
        for s in self.starts: d.ellipse([(s['x'] - 16) * Z, (s['y'] - 16) * Z, (s['x'] + 16) * Z, (s['y'] + 16) * Z], outline=(255, 255, 255))
        for q in self.decor: d.text((q['x'] * Z - 12, q['y'] * Z - 5), q['type'][:5], fill=(255, 255, 255))
        for v in range(0, self.w, 10): d.text((v * Z + 1, 0), str(v), fill=(255, 255, 0)); d.line([v * Z, 0, v * Z, 6], fill=(255, 255, 0))
        for v in range(10, self.h, 10): d.text((9, v * Z - 5), str(v), fill=(255, 255, 0)); d.line([0, v * Z, 6, v * Z], fill=(255, 255, 0))
        pic.save(f'{ROOT}/captures/carte-{self.id}.png')
        print(self.id, {c: int((g == c).sum()) for c in '.,#~'}, 'salt', len(self.salt), sum(s['amount'] for s in self.salt))


# Cells here are 1.5 times those of the first version (new = round(old * 1.5)): the missions rely on it.
def estran():
    """The strand. Two bases in opposite corners; a rich basin in the middle, ringed by reefs; a sea road along each long side."""
    m = Sketch('estran', 'L’Estran', 144, 96, 11, even=True); both = m.both; m.rim(1.6)
    # Base wall: north door (to the expansion), east door (wide, to the war).
    both(m.ridge, [(0, 56), (8, 56)], 1.7); both(m.ridge, [(25, 54.5), (34, 53), (43, 56.5), (46.5, 61)], 2.1); both(m.ridge, [(48.5, 78), (47, 81.5)], 1.9)
    both(m.ridge, [(0, 31), (13, 28.5), (23.5, 29.5)], 2.); both(m.ridge, [(37, 28), (43.5, 25.5)], 1.9)  # wall between the expansion and the far corner
    # Reefs around the central basin, four ways in.
    m.ridge([(55.5, 34), (65, 28.5), (76.5, 29)], 2.6); m.ridge([(89, 62), (78, 67.5), (67.5, 67)], 2.6)
    both(m.ridge, [(50, 46.5), (52, 54)], 2.)
    # Brine: a long lake leads from each outer lighthouse into a base; a pond by each expansion.
    m.lake([(43.5, 88.5), (54, 86.5), (66, 87), (73.5, 85)], 4.4); m.lake([(100.5, 7.5), (90, 9.5), (78, 8), (70.5, 11)], 4.3)
    both(m.lake, [(40.5, 36), (45, 34.5)], 2.8)
    # Lone reefs that split the wide lanes.
    m.ridge([(61.5, 77), (65, 76)], 1.2); m.ridge([(80, 19), (82.5, 20)], 1.2); m.ridge([(33, 13.5), (36, 10.5)], 1.4); m.ridge([(110, 82), (108, 85)], 1.4)
    m.hull('leviathan', 43, 15, .35, 1.15); m.hull('galion', 101, 81, .35, 1.12); m.hull('port', 37.5, 4.6, 0, 1.); m.hull('port', 106.5, 91.4, 0, 1.); m.hull('galion', 109.5, 42.4, 3.25, 1.05)
    # What must stay open, whatever the hand does.
    m.start(21, 75, 17); m.start(122, 20, 17)
    both(m.open, [(21, 75), (36, 68)], 9); both(m.open, [(13, 84), (33, 83)], 5); both(m.open, [(16.5, 66), (16.5, 47)], 4.8, False); both(m.open, [(36, 69), (51, 69.5), (60, 60)], 5, False)
    both(m.open, [(15, 43), (31, 45)], 7); both(m.open, [(30.5, 40), (30.5, 21)], 4.6, False); both(m.open, [(33, 46), (48, 41), (59, 41)], 4.4); both(m.open, [(51, 70), (72, 74.5), (87, 79)], 4.5); both(m.open, [(28, 20), (42, 21.5), (57, 15)], 4.4)
    m.open([(61, 40.5), (82, 40.5)], 5, False); m.open([(61, 54), (82, 54)], 5, False); both(m.open, [(87, 80), (112, 74.5), (124, 70)], 4.5)
    m.field([(10.5, 66), (9.5, 75), (12, 84)], 18, 800, 1.0)  # home
    m.field([(7, 39), (17, 37)], 14, 800, 1.3)  # first expansion
    m.field([(65, 41.5), (72, 39), (80, 41.5)], 16, 1300, 1.6)  # the prize
    m.field([(12, 11), (22, 9)], 12, 700, 1.3)  # second expansion, far corners
    m.relic(57, 14); m.relic(86, 81); m.relic(72, 48)
    for x, y, s in ((44, 47, 300), (99, 48, 300), (60, 23, 350), (83, 72, 350), (8, 21, 400), (135, 74, 400), (54, 77, 250), (89, 18, 250), (86, 47, 300), (57, 48, 300)): m.wreck(x, y, s)
    m.landmark('ancre', 39, 50, .5, 1.); m.landmark('ancre', 115.5, 66, 2.2, 1.)
    # Art on ground that blocks already: piers and barges in the brine, ruins on the reefs.
    m.landmark('jetee', 59.5, 84.4, -1.571, 1.0); m.landmark('jetee', 84.5, 10, 1.571, 0.9); m.landmark('barque', 46, 87, 0.5, 1.0); m.landmark('barque', 97, 7, 2.8, 1.0); m.landmark('ruine', 72.5, 29.2, 0, 1.); m.landmark('ruine', 75.5, 66.8, 2, 1.)
    m.write()


def recif():
    """The reef: small, open, fast. Bases left and right, three lanes, thin cover."""
    m = Sketch('recif', 'Le Récif', 96, 72, 23, even=True); both = m.both; m.rim(1.5)
    both(m.ridge, [(32.5, 19), (33, 27.5)], 1.9); both(m.ridge, [(33, 45), (32.5, 51)], 1.9)
    both(m.ridge, [(42, 19.5), (50, 18)], 1.6); m.lake([(44, 34), (51, 38)], 3.1); both(m.ridge, [(31, 0), (34, 4)], 1.9)
    m.lake([(21, 68), (36, 67)], 3.2); m.lake([(75, 4), (60, 5)], 3.2)
    m.hull('leviathan', 58, 55, .3, 1.15)
    m.start(15, 38, 16.5); m.start(80, 33, 16.5)
    both(m.open, [(12, 22), (12, 53)], 5.5); both(m.open, [(21, 36.5), (38, 36.5)], 4.6, False); both(m.open, [(18, 17), (36, 13), (54, 13), (72, 16)], 4.6); both(m.open, [(18, 54), (33, 58)], 4.5)
    m.open([(36, 26.5), (60, 26.5)], 4.4); m.open([(36, 45.5), (60, 45.5)], 4.4)
    m.field([(4, 27), (4.5, 38), (4, 47)], 16, 800, .9)
    m.field([(15, 60), (24, 60)], 11, 800, 1.1)
    m.field([(9, 7), (18, 6)], 10, 700, 1.1)
    m.field([(42, 26), (52, 26)], 12, 1200, 1.3)
    m.relic(47, 11); m.relic(48, 60)
    for x, y, s in ((23, 11, 300), (72, 60, 300), (38, 53, 250), (57, 18, 250), (38, 35, 200), (57, 36, 200)): m.wreck(x, y, s)
    # Art on ground that blocks already: piers and barges in the brine, ruins on the reefs.
    m.landmark('jetee', 67, 6, 1.571, 0.9); m.landmark('barque', 73, 4, 0.5, 0.9); m.landmark('barque', 48.3, 36.3, 2.4, 0.9); m.landmark('ruine', 32.8, 20.6, 0, 0.9)
    m.write()


def naufrage():
    """The graveyard of ships: hulls make the walls. Starts face each other along the diagonal, three lighthouses in a line."""
    m = Sketch('naufrage', 'Le Naufrage', 120, 84, 37, even=True); both = m.both; m.rim(1.6)
    both(m.ridge, [(23.5, 33.5), (33, 33)], 1.8); both(m.ridge, [(40.5, 0), (39.5, 6)], 1.8); both(m.ridge, [(0, 37.5), (6, 37.5)], 1.7); both(m.ridge, [(41.5, 20.5), (40, 26)], 1.6)
    both(m.ridge, [(18, 55), (27, 52)], 1.7); m.lake([(55.5, 7.5), (70, 7), (82, 9.5)], 4.); m.lake([(64.5, 76), (50, 77), (38, 75)], 4.); both(m.lake, [(56, 31), (58, 32)], 2.7); m.lake([(5, 53), (5, 59)], 2.7); m.lake([(115, 31), (115, 25)], 2.7)
    m.hull('galion', 49, 34, .9, 1.35); m.hull('galion', 71, 50, .9, 1.35); m.hull('galion', 53, 59.5, -.3, 1.25); m.hull('galion', 67, 24.5, -.3, 1.25)
    m.hull('galion', 30, 63, .4, 1.1); m.hull('leviathan', 90, 21, .4, 1.1); m.hull('port', 24, 80.4, 0, 1.); m.hull('port', 96, 3.6, 0, 1.); m.hull('galion', 91.5, 50.7, 3.1, 1.05)
    m.start(18, 15, 17); m.start(101, 68, 17)
    both(m.open, [(18, 15), (30, 18)], 8.5); both(m.open, [(30, 13.5), (51, 15)], 4.6, False); both(m.open, [(14, 24), (14, 46)], 4.6, False); both(m.open, [(14, 46), (33, 42), (42, 41)], 4.8); both(m.open, [(51, 16), (57, 18), (78, 17.5), (93, 30), (105, 36)], 4.4); both(m.open, [(42, 41), (45, 49.5), (51, 51)], 4.4)
    m.field([(6, 8), (6, 22)], 16, 800, .9)
    m.field([(19, 43), (26, 46)], 12, 800, 1.2)
    m.field([(14, 70), (23, 73)], 11, 700, 1.2)
    m.field([(52, 43), (55, 50)], 11, 1300, 1.2)
    m.relic(36, 53); m.relic(83, 30); m.relic(60, 42)
    for x, y, s in ((45, 9, 300), (74, 74, 300), (9, 66, 450), (110, 17, 450), (39, 38, 350), (80, 45, 350), (45, 65, 300), (74, 18, 300), (24, 38, 250), (95, 45, 250), (66, 60, 400), (53, 23, 400)): m.wreck(x, y, s)
    m.landmark('ancre', 45, 54, 1.0, 1.); m.landmark('ancre', 75, 36, 2.6, 1.)
    # Art on ground that blocks already: piers and barges in the brine, ruins on the reefs.
    m.landmark('jetee', 69.5, 7.4, 1.571, 1.0); m.landmark('jetee', 52, 74.6, -1.571, 0.9); m.landmark('barque', 61, 6.5, 0.4, 1.0); m.landmark('barque', 42, 76, 2.6, 1.0); m.landmark('ruine', 28, 33.2, 1, 0.9)
    m.write()


if __name__ == '__main__':
    for n in sys.argv[1:] or ('estran', 'recif', 'naufrage'): globals()[n]()
