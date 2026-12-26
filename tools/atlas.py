"""Trims and packs baked sprites into WebP atlases for the browser. Usage: atlas.py [NAME ...] (from the project root)
Only complete sets are packed, only when their bake is newer than their atlas, so it can run while a bake is going on.
Units are baked red: the teal set is the same image with the army paint and cloth moved to teal."""
import glob, json, os, re, sys
import numpy as np
from PIL import Image
SRC, OUT = os.environ.get('SRC', 'captures/anim'), os.environ.get('OUT', 'public/sprites'); os.makedirs(OUT, exist_ok=True)
index = json.load(open(f'{OUT}/sprites.json')) if os.path.exists(f'{OUT}/sprites.json') else {}
# Red to teal, fitted on models rendered in both colours (mean error 4 levels out of 255).
TEAL = np.array([[.14, .69, .58], [1.84, -.27, -.75], [-.78, .37, .94]]); BIAS = np.array([4.1, -5.5, 1.8])
def smooth(v, lo, hi): t = np.clip((v - lo) / (hi - lo), 0, 1); return t * t * (3 - 2 * t)
def teal(im):
    a = np.array(im); c = a[..., :3].astype(float); mx, mn = c.max(-1), c.min(-1); d = mx - mn + 1e-6; r, g, b = (c[..., k] for k in range(3))
    hue = np.where(mx == r, (g - b) / d * 60, 180); sat = d / (mx + 1e-6)  # paint sits within 25 degrees of pure red and is far more saturated than rust, fire or bone
    w = smooth(sat, .48, .66) * smooth(hue, -30, -20) * (1 - smooth(hue, 8, 13)) * (1 - smooth(mx, 205, 235)); a[..., :3] = np.clip(c + (c @ TEAL + BIAS - c) * w[..., None], 0, 255); return Image.fromarray(a)
LIT = {'teal': (196, 226, 200, .55), 'red': (255, 190, 140, .62)}
def moved(a, dx, dy):
    """A mask shifted by a fraction of a texel."""
    x, y = int(np.floor(dx)), int(np.floor(dy)); u, v = dx - x, dy - y; at = lambda i, j: np.pad(a, 8)[8 - j:8 - j + a.shape[0], 8 - i:8 - i + a.shape[1]]
    return (at(x, y) * (1 - u) + at(x + 1, y) * u) * (1 - v) + (at(x, y + 1) * (1 - u) + at(x + 1, y + 1) * u) * v
def edge(name, items, scale):
    """The drawn edge of units: dark on the shadow side, lit on the sun side, so that they stand out of a crowd. Sheets.edge() does the same in the page for sets packed without it."""
    # Small figures get more shadow and hardly any light: a bright outline on each soldier turns a company into knitting
    small = len(items) > 64 and max(i.height for _, i, _ in items) * scale < 160; z = 1 / scale; PAD = int(np.ceil(2.4 * z)) + 1; r, g, b, lit = LIT['teal' if name.endswith('-teal') else 'red']; out = []
    for n, im, (ox, oy) in items:
        q = Image.new('RGBA', (im.width + 2 * PAD, im.height + 2 * PAD)); q.paste(im, (PAD, PAD)); a = np.array(q) / 255.0; m = a[..., 3]; body = a[..., :3] * m[..., None]; c = np.zeros_like(body); k = np.zeros_like(m)
        for dx, dy in [(1, 2.4), (2.4, 1.2), (-1, 1.6)] + ([(-2, -.6), (1.6, -1.4)] if small else []): w = moved(m, dx * z, dy * z) * .5; c = np.array([20, 9, 22]) / 255 * w[..., None] + c * (1 - w[..., None]); k = w + k * (1 - w)
        w = moved(m, -1.3 * z, -1.3 * z) * lit * (.25 if small else 1); c = np.array([r, g, b]) / 255 * w[..., None] + c * (1 - w[..., None]); k = w + k * (1 - w)
        c = body + c * (1 - m[..., None]); k = m + k * (1 - m); c = np.divide(c, k[..., None], out=np.zeros_like(c), where=k[..., None] > 0)
        out.append((n, Image.fromarray((np.clip(np.dstack([c, k]), 0, 1) * 255 + .5).astype('uint8')), (ox - PAD, oy - PAD)))
    return out
def pack(name, items, size, scale=1):
    drawn = len(items) >= 16 and not name.endswith('-ombre')
    if drawn: items = edge(name, items, scale)
    area = sum((i.width + 2) * (i.height + 2) for _, i, _ in items); W = min(4096, max(max(i.width for _, i, _ in items) + 2, int(area ** .5 * 1.08))); x = y = row = 0; pos = []
    for k in sorted(range(len(items)), key=lambda k: -items[k][1].height):
        im = items[k][1]
        if x + im.width + 2 > W: x, y, row = 0, y + row, 0
        pos.append((k, x + 1, y + 1)); x += im.width + 2; row = max(row, im.height + 2)
    sheet = Image.new('RGBA', (W, y + row)); frames = {}
    if y + row > 4096: print('WARNING', name, 'is', W, 'x', y + row)
    for k, px, py in pos:
        n, im, (ox, oy) = items[k]; sheet.paste(im, (px, py)); frames[n] = [px, py, im.width, im.height, ox, oy]
    if drawn or name.endswith('-ombre'): a = np.array(sheet); a[..., 3] = np.round(a[..., 3] / 17.0) * 17; sheet = Image.fromarray(a)  # WebP keeps alpha without loss, half the weight of a sheet: 16 levels are enough for an edge or a shadow
    sheet.save(f'{OUT}/.{name}.webp', quality=QUALITY, method=4); os.replace(f'{OUT}/.{name}.webp', f'{OUT}/{name}.webp'); index[name] = {'size': size, 'scale': scale, **({'edged': 1} if drawn else {}), 'frames': frames}
QUALITY = int(os.environ.get('QUALITY', 80))
FINE = {**dict.fromkeys(('pelerin', 'harponneur', 'fossoyeuse', 'veuve', 'morceaux'), .75), **dict.fromkeys(('racleuse', 'skiff', 'brulesel', 'carene', 'corne', 'bombarde', 'penitent', 'goeland', 'ossuaire'), .7)}  # graphics memory: texels per world pixel (the game opens at zoom .63 to .7)
OWN = ('pelerin', 'harponneur', 'carene', 'mort', 'morceaux')  # Varangue has models of its own
SHADE = 2.7  # world pixels per texel of a shadow
FLESH = ('pelerin', 'harponneur', 'fossoyeuse', 'veuve', 'morceaux')
def weather(im, seed):
    """Soldiers on campaign: cloth loses its fresh dye, boots and hems take the mud, folds go deep. Fresh colours make toy soldiers."""
    a = np.array(im).astype(float); c = a[..., :3] / 255; h, w = c.shape[:2]; l = (c @ [.3, .59, .11])[..., None]
    c = l + (c - l) * (.62 + .2 * (1 - l)); c = c ** 1.22 * 1.04; l = (c @ [.3, .59, .11])[..., None]
    n = np.random.default_rng(seed).random((h // 3 + 2, w // 3 + 2)); n = np.array(Image.fromarray((n * 255).astype('uint8')).resize((w, h), Image.BICUBIC)) / 255.0; c *= (1 + (n - .5) * .3)[..., None]  # grime
    low = np.clip((np.arange(h) / h - .55) / .45, 0, 1)[:, None, None]; c = c * (1 - low * .34) + np.array([.2, .13, .1]) * l * low * .5
    a[..., :3] = np.clip(c, 0, 1) * 255; return Image.fromarray(a.astype('uint8'))
def shrink(im, off, f):
    """A trimmed picture and its offset, f times smaller, on whole texels of the smaller frame."""
    if f > .99: return im, off
    x, y = int(off[0] * f), int(off[1] * f); w, h = int(np.ceil((off[0] + im.width) * f)) + 1 - x, int(np.ceil((off[1] + im.height) * f)) + 1 - y; pad = Image.new('RGBa', (im.width + 10, im.height + 10)); pad.paste(im.convert('RGBa'), (5, 5)); u, v = x / f - off[0] + 5, y / f - off[1] + 5
    return pad.resize((w, h), Image.LANCZOS, (u, v, u + w / f, v + h / f)).convert('RGBA'), (x, y)
def trim(im):
    a = np.array(im); v = a[..., 3].astype(float); a[..., 3] = np.where(v < 14, 0, np.where(v > 60, v, (v - 14) * 60 / 46)); im = Image.fromarray(a); box = im.getchannel('A').getbbox() or (0, 0, 1, 1); return im.crop(box), box[:2]
for d in sorted(glob.glob(SRC + '/*/')):
    name = os.path.basename(d[:-1]); files = sorted(f for f in glob.glob(d + '*.png') if '-ombre' not in f); base, _, army = name.rpartition('-')
    if not files or sys.argv[1:] and name not in sys.argv[1:]: continue
    root = name.split('-')[0]; fine = 62 / float(open(d + 'ppu').read()) if os.path.exists(d + 'ppu') else 1  # texel size in world pixels
    if os.path.exists(d + 'plan') and len(files) < int(open(d + 'plan').read()): print('skipped, incomplete:', name, len(files)); continue
    if os.path.exists(f'{OUT}/{name}.webp') and name in index and os.path.getmtime(f'{OUT}/{name}.webp') > max(map(os.path.getmtime, files)) and not sys.argv[1:]: continue
    body, shade = [], []; f_ = min(1, FINE.get(root, 9) * fine); split = not name.startswith(('burst', 'mort', 'epave-', 'ruine', 'morceaux'))  # remains are decals: their shadow stays in
    apart = any(os.path.exists(f[:-4] + '-ombre.png') for f in files)  # shadows baked on their own; a step without one (turning wheels) uses that of step 0, the game sees to it
    small = 0
    for f in files:
        im = Image.open(f).convert('RGBA'); n = os.path.basename(f)[:-4]; size = im.width; small = small if apart else size // 2  # steps without a shadow of their own must not undo the size of step 0's
        if split and os.path.exists(f[:-4] + '-ombre.png'): o = Image.open(f[:-4] + '-ombre.png').convert('RGBA'); small = o.width; shade.append((n, *trim(o)))  # baked apart, already half size
        elif split and not apart:
            a = np.array(im); dark = (a[..., :3].max(-1) < 10) & (a[..., 3] < 235); s = a.copy(); s[~dark] = 0; s[..., :3] = 0; a[dark] = 0; im = Image.fromarray(a); sh = Image.fromarray(s).resize((size // 2, size // 2), Image.BOX); shade.append((n, *trim(sh)))
        if base == 'mort': n = f'00-{len(body):02d}'  # the fallen: any image will do
        im, at = trim(im); body.append((n, *shrink(weather(im, len(body)) if root in FLESH else im, at, f_)))
    size, fine = size * f_, fine / f_; g_ = 2 / SHADE; shade = [(n, *shrink(i, o, g_)) for n, i, o in shade]; small *= g_
    twin = base + '-teal' if army == 'red' and (os.path.exists(d + '00-15.png') or os.path.exists(d + '00-07.png') and base.split('-')[-1] in ('repos', 'chute')) and not os.path.isdir(f'{SRC}/{base}-teal') and root not in OWN else None  # no twin where Varangue has a model of its own
    pack(name, body, size, round(fine, 4))
    if twin: pack(twin, [(n, teal(i), o) for n, i, o in body], size, round(fine, 4))
    if split:
        pack(name + '-ombre', shade, small, SHADE)
        if twin: index[twin + '-ombre'] = {**index[name + '-ombre'], 'file': name + '-ombre'}; os.path.exists(f'{OUT}/{twin}-ombre.webp') and os.remove(f'{OUT}/{twin}-ombre.webp')  # one picture for both armies
    print('packed', name, twin or '', flush=True)
index = {n: v for n, v in sorted(index.items()) if os.path.exists(f"{OUT}/{v.get('file', n)}.webp")}
json.dump(index, open(f'{OUT}/.sprites.json', 'w'), separators=(',', ':')); os.replace(f'{OUT}/.sprites.json', f'{OUT}/sprites.json')
print(len(index), 'atlases', sum(os.path.getsize(f) for f in glob.glob(OUT + '/*.*')) // 1024, 'KB')
