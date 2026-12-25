"""Trims and packs baked sprites into WebP atlases for the browser. Usage: atlas.py [NAME ...] (from the project root)
Only complete sets are packed, only when their bake is newer than their atlas, so it can run while a bake is going on.
Units are baked red: the teal set is the same image with the army paint and cloth moved to teal."""
import glob, json, os, re, sys
import numpy as np
from PIL import Image
SRC, OUT = os.environ.get('SRC', 'captures/bake'), 'public/sprites'; os.makedirs(OUT, exist_ok=True)
index = json.load(open(f'{OUT}/sprites.json')) if os.path.exists(f'{OUT}/sprites.json') else {}
LOOKS = {m[0]: (int(m[1]), int(m[2])) for m in re.findall(r"^  (\w+): \{ mid: [\d.]+, walk: (\d+), pace: \d+, heads: (\d+)", open('src/render/looks.ts').read(), re.M)}
KINDS = {m[0]: int(m[1]) for m in re.findall(r"'(\w+)': (\d+)", re.search(r'^KINDS = \{(.*?)\}', open('art3d/bake.py').read(), re.M)[1])}  # different people in one set
# Red to teal, fitted on models rendered in both colours (mean error 4 levels out of 255).
TEAL = np.array([[.14, .69, .58], [1.84, -.27, -.75], [-.78, .37, .94]]); BIAS = np.array([4.1, -5.5, 1.8])
def smooth(v, lo, hi): t = np.clip((v - lo) / (hi - lo), 0, 1); return t * t * (3 - 2 * t)
def teal(im):
    a = np.array(im); c = a[..., :3].astype(float); mx, mn = c.max(-1), c.min(-1); d = mx - mn + 1e-6; r, g, b = (c[..., k] for k in range(3))
    hue = np.where(mx == r, (g - b) / d * 60, 180); sat = d / (mx + 1e-6)  # paint sits within 25 degrees of pure red and is far more saturated than rust, fire or bone
    w = smooth(sat, .48, .66) * smooth(hue, -30, -20) * (1 - smooth(hue, 8, 13)) * (1 - smooth(mx, 205, 235)); a[..., :3] = np.clip(c + (c @ TEAL + BIAS - c) * w[..., None], 0, 255); return Image.fromarray(a)
def pack(name, items, size, scale=1):
    area = sum((i.width + 2) * (i.height + 2) for _, i, _ in items); W = min(4096, max(max(i.width for _, i, _ in items) + 2, int(area ** .5 * 1.08))); x = y = row = 0; pos = []
    for k in sorted(range(len(items)), key=lambda k: -items[k][1].height):
        im = items[k][1]
        if x + im.width + 2 > W: x, y, row = 0, y + row, 0
        pos.append((k, x + 1, y + 1)); x += im.width + 2; row = max(row, im.height + 2)
    sheet = Image.new('RGBA', (W, y + row)); frames = {}
    if y + row > 4096: print('WARNING', name, 'is', W, 'x', y + row)
    for k, px, py in pos:
        n, im, (ox, oy) = items[k]; sheet.paste(im, (px, py)); frames[n] = [px, py, im.width, im.height, ox, oy]
    sheet.save(f'{OUT}/.{name}.webp', quality=QUALITY, method=4); os.replace(f'{OUT}/.{name}.webp', f'{OUT}/{name}.webp'); index[name] = {'size': size, 'scale': scale, 'frames': frames}
QUALITY = int(os.environ.get('QUALITY', 84))
def trim(im):
    a = np.array(im); v = a[..., 3].astype(float); a[..., 3] = np.where(v < 14, 0, np.where(v > 60, v, (v - 14) * 60 / 46)); im = Image.fromarray(a); box = im.getchannel('A').getbbox() or (0, 0, 1, 1); return im.crop(box), box[:2]
for d in sorted(glob.glob(SRC + '/*/')):
    name = os.path.basename(d[:-1]); files = sorted(f for f in glob.glob(d + '*.png') if '-ombre' not in f); base, _, army = name.rpartition('-')
    if not files or sys.argv[1:] and name not in sys.argv[1:]: continue
    walk, heads = LOOKS.get(base.removesuffix('-ancre'), (1, 1)); walk *= KINDS.get(base, 1); fine = 62 / float(open(d + 'ppu').read()) if os.path.exists(d + 'ppu') else 1  # texel size in world pixels: bodies are finer than their shadows
    if base in LOOKS or base.endswith('-ancre'):
        if len(files) < walk * heads and SRC == 'captures/bake': print('skipped, incomplete:', name, len(files)); continue
    if os.path.exists(f'{OUT}/{name}.webp') and name in index and os.path.getmtime(f'{OUT}/{name}.webp') > max(map(os.path.getmtime, files)) and not sys.argv[1:]: continue
    body, shade = [], []; split = not name.startswith(('burst', 'mort', 'epave-', 'ruine'))  # remains are decals: their shadow stays in
    for f in files:
        im = Image.open(f).convert('RGBA'); n = os.path.basename(f)[:-4]; size = im.width; small = size // 2
        if split and os.path.exists(f[:-4] + '-ombre.png'): o = Image.open(f[:-4] + '-ombre.png').convert('RGBA'); small = o.width; shade.append((n, *trim(o)))  # baked apart, already half size
        elif split:
            a = np.array(im); dark = (a[..., :3].max(-1) < 10) & (a[..., 3] < 235); s = a.copy(); s[~dark] = 0; s[..., :3] = 0; a[dark] = 0; im = Image.fromarray(a); sh = Image.fromarray(s).resize((size // 2, size // 2), Image.BOX); shade.append((n, *trim(sh)))
        if base == 'mort': n = f'00-{len(body):02d}'  # the fallen: any image will do
        body.append((n, *trim(im)))
    twin = base + '-teal' if army == 'red' and heads == 16 and len(glob.glob(f'{SRC}/{base}-teal/??-??.png')) < walk * heads else None  # no twin where Varangue has a model of its own
    pack(name, body, size, round(fine, 4))
    if twin: pack(twin, [(n, teal(i), o) for n, i, o in body], size, round(fine, 4))
    if split:
        pack(name + '-ombre', shade, small, 2)
        if twin: pack(twin + '-ombre', shade, small, 2)
    print('packed', name, twin or '', flush=True)
index = {n: v for n, v in sorted(index.items()) if os.path.exists(f'{OUT}/{n}.webp')}
json.dump(index, open(f'{OUT}/.sprites.json', 'w'), separators=(',', ':')); os.replace(f'{OUT}/.sprites.json', f'{OUT}/sprites.json')
print(len(index), 'atlases', sum(os.path.getsize(f) for f in glob.glob(OUT + '/*.*')) // 1024, 'KB')
