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
        self.salt, self.relics, self.wrecks, self.decor, self.starts = [], [], [], [], []; self.sites = []; self.moved = {}  # crystals shifted once the ground is settled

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
    def pair(self, type, other, x, y, rot=0., s=1.):
        """A wreck that blocks and its counterpart on the other side, of another kind if need be."""
        self.hull(type, x, y, rot, s); self.hull(other, self.w - x, self.h - y, rot + math.pi, s)
    def site(self, x, y, salt, n, amount, w=18, h=13, spread=1.2):
        """A place worth a second base: level ground to build on, and a field beside it. The same for the other side."""
        for u, v in ((x, y), (self.w - 1 - x, self.h - 1 - y)): self.sites.append({'x': u, 'y': v})
        for u, v in ((x + .5, y + .5), (self.w - x - .5, self.h - y - .5)): self.keep = np.minimum(self.keep, np.maximum(np.abs(self.x - u) - w / 2, np.abs(self.y - v) - h / 2))
        self.field(salt, n, amount, spread)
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
        if self.sites: data['sites'] = self.sites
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
        for s in self.sites: d.rectangle([(s['x'] - 7) * Z, (s['y'] - 6) * Z, (s['x'] + 7) * Z, (s['y'] + 6) * Z], outline=(255, 255, 0))
        for q in self.decor: d.text((q['x'] * Z - 12, q['y'] * Z - 5), q['type'][:5], fill=(255, 255, 255))
        for v in range(0, self.w, 10): d.text((v * Z + 1, 0), str(v), fill=(255, 255, 0)); d.line([v * Z, 0, v * Z, 6], fill=(255, 255, 0))
        for v in range(10, self.h, 10): d.text((9, v * Z - 5), str(v), fill=(255, 255, 0)); d.line([0, v * Z, 6, v * Z], fill=(255, 255, 0))
        pic.save(f'{ROOT}/captures/carte-{self.id}.png')
        print(self.id, {c: int((g == c).sum()) for c in '.,#~'}, 'salt', len(self.salt), sum(s['amount'] for s in self.salt))


# The skirmish maps. Only the left half is drawn: the right one is its copy turned by 180 degrees. Each side has its Nef and several places
# worth a Comptoir: a field, level ground beside it, one or two ways in. The richest salt lies in the middle, for whoever dares.
def estran():
    """The strand: walled bases in opposite corners, a string of coves up each side, brine roads along the shores, a rich basin in the middle."""
    m = Sketch('estran', 'L’Estran', 224, 152, 11, even=True); both = m.both; m.rim(1.8)
    # Home wall: north door to the first cove, east door to the war. Skiffs also leave by the lake.
    both(m.ridge, [(0, 103), (10, 102.5)], 2.); both(m.ridge, [(27, 101), (38, 98.5), (49, 101), (53, 106)], 2.3); both(m.ridge, [(56, 123), (58, 131), (56, 141)], 2.3)
    # Two coves up the shore.
    both(m.ridge, [(0, 74), (12, 73)], 2.); both(m.ridge, [(29, 75), (40, 72), (50, 75.5), (54, 81)], 2.2); both(m.ridge, [(46, 60), (48, 68), (50, 75.5)], 2.)
    both(m.ridge, [(0, 43), (11, 42)], 2.); both(m.ridge, [(27, 43.5), (39, 40.5)], 2.1)
    both(m.ridge, [(49, 0), (48, 8)], 2.1); both(m.ridge, [(49, 27), (45, 34)], 2.1)  # the far corner
    both(m.ridge, [(66, 5), (68, 16)], 2.1); both(m.ridge, [(72, 32), (84, 31)], 2.)  # north shore
    both(m.ridge, [(72, 126), (74, 135)], 2.1); both(m.ridge, [(80, 110.5), (92, 109)], 2.)  # south shore
    both(m.ridge, [(61, 90), (65, 82), (75, 79.5), (84, 83)], 2.3)  # the horseshoe
    both(m.ridge, [(87, 62.5), (97, 55.5), (110, 54.5)], 2.8); both(m.ridge, [(89.5, 74), (91.5, 82)], 2.2)  # the basin
    both(m.ridge, [(106, 26), (111, 34)], 1.9); both(m.ridge, [(58, 58), (63, 61)], 1.4); both(m.ridge, [(104, 116), (109, 118)], 1.5); both(m.ridge, [(38, 58.5), (39, 60)], 1.)
    both(m.lake, [(47, 147), (60, 145.5), (74, 143.5), (90, 145), (104, 143.5), (114, 146)], 4.4)
    both(m.lake, [(51, 38), (60, 47.5)], 2.9); both(m.lake, [(73, 53), (80, 56), (90, 67)], 2.9)
    m.pair('leviathan', 'galion', 92, 47, .2, 1.15); m.pair('galion', 'galion', 64, 109, -.35, 1.25); m.pair('port', 'port', 32, 5, 0, 1.1); m.pair('galion', 'leviathan', 99, 41.5, .5, 1.15); m.pair('galion', 'galion', 40, 100.5, .1, 1.05); m.pair('port', 'port', 85, 4, 0, .9)
    m.start(24, 126, 18); m.start(199, 25, 18)
    both(m.open, [(24, 126), (42, 116)], 10); both(m.open, [(18.5, 112), (18.5, 92)], 5.4); both(m.open, [(42, 114.5), (66, 114.5)], 5.4); both(m.open, [(20.5, 84), (20.5, 62)], 5.2); both(m.open, [(19, 52), (19, 30)], 5.4); both(m.open, [(40, 90), (56, 90.5)], 5.6); both(m.open, [(36, 51), (52, 53)], 5.2)
    both(m.open, [(36, 18), (56, 18)], 6); both(m.open, [(66.5, 51)], 5.6); both(m.open, [(58, 72), (76, 69), (84, 73)], 5.); both(m.open, [(66, 100), (100, 98)], 5.2)
    m.field([(13, 116), (12, 126), (14, 135)], 20, 1600, 1.0)
    m.site(28, 88, [(9, 93), (10, 84)], 15, 1600); m.site(28, 58, [(10, 62), (10, 53)], 14, 1600); m.site(32, 22, [(12, 21), (17, 11)], 14, 1600)
    m.site(82, 20, [(77, 10.5), (90, 10)], 14, 1600, 20, 12); m.site(90, 121, [(83, 132.5), (96, 132)], 14, 1600, 20, 12)
    m.field([(69, 89), (76, 92)], 10, 2600, 1.2); m.field([(100, 68), (110, 64), (118, 66.5)], 16, 2600, 1.6)
    m.relic(112, 76)
    for x, y in ((60, 34), (99, 98)): m.relic(x, y); m.relic(224 - x, 152 - y)
    for x, y, s in ((57, 96, 300), (42, 65, 350), (8, 36, 400), (58, 12, 400), (100, 33, 350), (74, 72, 300), (70, 120, 300), (112, 124, 400), (103, 48, 300), (84, 92, 350)): m.wreck(x, y, s); m.wreck(223 - x, 151 - y, s)
    for x, y, r in ((56, 54, .5), (88, 101, 2.2), (152, 100, 1.4), (101, 22, 2.8)): m.landmark('ancre', x, y, r)
    for t, x, y, r, s in (('jetee', 68, 141.4, -1.571, 1.), ('jetee', 128, 10, 1.571, .9), ('jetee', 162, 9.6, 1.571, 1.), ('jetee', 101, 141, -1.571, .9), ('barque', 53, 146.6, .5, 1.), ('barque', 88, 146, 2.7, 1.), ('barque', 144, 7, 2.8, 1.), ('barque', 57, 44.6, .8, .9), ('barque', 143, 95.5, .7, .9), ('ruine', 98, 55.4, 0, 1.), ('ruine', 126, 96, 2, 1.), ('ruine', 74, 79.6, 1, .95), ('ruine', 185, 53.4, 3, 1.), ('ruine', 34, 73.8, 2, .9)): m.landmark(t, x, y, r, s)
    m.write()


def naufrage():
    """The graveyard of ships: hulls make the walls, brine runs between them, five lighthouses still stand."""
    m = Sketch('naufrage', 'Le Naufrage', 192, 136, 37, even=True); both = m.both; m.rim(1.8)
    both(m.lake, [(0, 45), (6.5, 45.5)], 2.8); both(m.ridge, [(26, 47.5), (36, 45.5), (46, 41), (51, 33), (52.5, 26)], 2.2); both(m.ridge, [(50.5, 0), (49.5, 7)], 2.1)  # home
    both(m.ridge, [(0, 84), (9, 84)], 2.); both(m.ridge, [(47, 56), (49, 63)], 2.); both(m.ridge, [(46, 92), (44.5, 100)], 2.1); both(m.ridge, [(39, 120), (41, 131)], 2.1); both(m.ridge, [(81, 30), (88, 33)], 2.)
    both(m.ridge, [(54, 55), (62, 51.5), (71, 53.5)], 2.1); both(m.ridge, [(80, 107), (84, 113)], 1.9); both(m.ridge, [(15, 119), (26, 121)], 1.5); both(m.ridge, [(90, 22), (92, 27)], 1.5)
    both(m.lake, [(89, 6), (100, 7), (112, 5.5)], 4.); both(m.lake, [(85, 73), (88, 77)], 3.); both(m.lake, [(63, 91), (68, 88), (75, 84)], 2.8); both(m.lake, [(4, 112), (4, 124)], 2.8)
    m.pair('galion', 'galion', 31, 84.5, .12, 1.45); m.pair('galion', 'leviathan', 66, 34.5, -.15, 1.35); m.pair('galion', 'galion', 56.5, 102, .22, 1.35); m.pair('galion', 'galion', 50, 68, 1.35, 1.2); m.pair('galion', 'galion', 78, 58.5, 1.3, 1.2); m.pair('leviathan', 'galion', 92, 47, .2, 1.15)
    m.pair('port', 'port', 26, 131.6, 0, 1.1); m.pair('port', 'port', 76, 3.6, 0, 1.); m.pair('galion', 'leviathan', 40, 104.5, 1.35, 1.1); m.pair('galion', 'galion', 37, 45, -.3, 1.1)
    m.start(24, 22, 18); m.start(167, 113, 18)
    both(m.open, [(24, 22), (42, 17)], 10); both(m.open, [(42, 16.5), (60, 17)], 5.6); both(m.open, [(17, 36), (17, 58)], 5.6); both(m.open, [(17, 76), (17, 94)], 5.4); both(m.open, [(36, 77), (54, 79)], 5.8); both(m.open, [(37, 111), (52, 112)], 5.2)
    both(m.open, [(66, 42), (80, 43)], 5.); both(m.open, [(56, 76), (68, 74), (78, 68), (96, 68)], 5.6); both(m.open, [(66, 95), (72, 98)], 5.)
    m.field([(12.5, 13), (12, 31)], 20, 1600, 1.0)
    m.site(29, 66, [(9, 61), (10, 71)], 15, 1600); m.site(71, 19, [(63, 8), (74, 9)], 14, 1600, 20, 12); m.site(28, 103, [(9, 97), (10, 107)], 14, 1600, 18, 12); m.site(58, 116, [(52, 128), (64, 127)], 14, 1600, 20, 12)
    m.field([(63, 58), (68, 62)], 10, 2600, 1.2); m.field([(86, 59), (94, 56)], 13, 2600, 1.4)
    m.relic(96, 68)
    for x, y in ((56, 85), (77, 42)): m.relic(x, y); m.relic(192 - x, 136 - y)
    for x, y, s in ((57, 10, 300), (40, 54, 350), (8, 78, 450), (34, 93, 300), (72, 88, 350), (47, 125, 450), (72, 66, 300), (84, 38, 300), (74, 110, 400), (92, 80, 400)): m.wreck(x, y, s); m.wreck(191 - x, 135 - y, s)
    for x, y, r in ((52, 48, 1.), (105, 49, 2.6), (74, 100, .4), (140, 84, 1.9)): m.landmark('ancre', x, y, r)
    for t, x, y, r, s in (('jetee', 98, 9.2, 1.571, 1.), ('jetee', 90, 126.8, -1.571, .9), ('barque', 92, 5.6, .4, 1.), ('barque', 103, 130, 2.6, 1.), ('barque', 69, 87.4, .5, .9), ('barque', 105.5, 61, 2.2, .9), ('ruine', 63, 51.8, 1, 1.), ('ruine', 142, 95.6, 1, 1.), ('ruine', 129, 84.6, 2, .95)): m.landmark(t, x, y, r, s)
    m.write()


def recif():
    """The reef: the smallest and the fastest. Bases left and right, coral terraces, a lagoon in the middle."""
    m = Sketch('recif', 'Le Récif', 144, 104, 23, even=True); both = m.both; m.rim(1.6)
    both(m.ridge, [(44, 33), (46.5, 42)], 2.2); both(m.ridge, [(46, 63), (43.5, 71)], 2.2)
    both(m.ridge, [(0, 73), (7, 73.5)], 1.8); both(m.ridge, [(31, 73.5), (43.5, 71)], 1.9); both(m.ridge, [(45, 84), (45.5, 93)], 1.9)
    both(m.ridge, [(0, 33), (7, 32.5)], 1.8); both(m.ridge, [(31, 32.5), (44, 33)], 1.9); both(m.ridge, [(44.5, 5), (43.5, 15)], 1.9)
    both(m.ridge, [(54, 31), (64, 30)], 1.8)
    both(m.lake, [(60, 47), (66, 45.5), (72, 52)], 3.1); both(m.lake, [(71, 89), (72, 99)], 3.); both(m.lake, [(30, 100), (38, 98.5)], 2.8)
    m.pair('leviathan', 'galion', 58, 74, .1, 1.25); m.pair('galion', 'galion', 40, 45.5, 1.2, 1.05)
    m.start(22, 54, 17.5); m.start(121, 49, 17.5)
    both(m.open, [(19, 40), (19, 24)], 5.6); both(m.open, [(19, 68), (19, 84)], 5.6); both(m.open, [(30, 53), (54, 53.5)], 5.2); both(m.open, [(34, 21), (52, 22)], 5.2); both(m.open, [(34, 78), (52, 79)], 5.)
    m.field([(11, 45), (10.5, 54), (11, 64)], 18, 1600, .9)
    m.site(23, 19, [(12, 9), (23, 8)], 13, 1600, 20, 12, 1.1); m.site(23, 82, [(12, 93), (23, 94)], 13, 1600, 20, 11, 1.1)
    m.site(60, 19, [(55, 8), (66, 8)], 13, 1600, 20, 12, 1.1); m.site(57, 85, [(52, 96), (62, 95)], 13, 1600, 20, 12, 1.1)
    m.field([(55, 62), (65, 60)], 13, 2400, 1.3)
    for x, y in ((72, 36), (52, 45)): m.relic(x, y); m.relic(144 - x, 104 - y)
    for x, y, s in ((38, 26, 300), (38, 84, 300), (70, 24, 350), (50, 68, 250), (68, 80, 350), (60, 38, 250), (8, 24, 400)): m.wreck(x, y, s); m.wreck(143 - x, 103 - y, s)
    for t, x, y, r, s in (('jetee', 72, 90, 0., .85), ('barque', 72, 8, 1.4, .9), ('barque', 65, 45.6, .3, .95), ('barque', 82, 58, 2.6, .9), ('barque', 34, 99, .2, .9), ('ruine', 59, 30.4, 0, .9), ('ruine', 107, 70.8, 1, .95), ('ancre', 50, 58, .8, 1.), ('ancre', 95, 47, 2.4, 1.)): m.landmark(t, x, y, r, s)
    m.write()


# The maps of the story ("-ancien"): the missions rely on every cell of them. Do not touch.
def estran_ancien():
    """The strand. Two bases in opposite corners; a rich basin in the middle, ringed by reefs; a sea road along each long side."""
    m = Sketch('estran-ancien', 'L’Estran', 144, 96, 11, even=True); both = m.both; m.rim(1.6)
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


def recif_ancien():
    """The reef: small, open, fast. Bases left and right, three lanes, thin cover."""
    m = Sketch('recif-ancien', 'Le Récif', 96, 72, 23, even=True); both = m.both; m.rim(1.5)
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


def naufrage_ancien():
    """The graveyard of ships: hulls make the walls. Starts face each other along the diagonal, three lighthouses in a line."""
    m = Sketch('naufrage-ancien', 'Le Naufrage', 120, 84, 37, even=True); both = m.both; m.rim(1.6)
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
    for n in sys.argv[1:] or ('estran', 'recif', 'naufrage'): globals()[n.replace('-', '_')]()
