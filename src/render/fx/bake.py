"""Bakes the flipbooks of src/render/fx with fluid.c. Usage: bake.py [name...] [--small]
Each sheet is a grid of frames; flipbooks.json gives its cell size, columns, count, rate and foot (anchor)."""
import json, os, shutil, subprocess, sys, tempfile
import numpy as np
from PIL import Image
here = os.path.dirname(os.path.abspath(__file__)); tmp = os.environ.get('FXTMP', tempfile.gettempdir()); exe = f'{tmp}/fluid'
small = '--small' in sys.argv; want = [a for a in sys.argv[1:] if a[0] != '-']
#        kind    seed grid frames pw   ph  fps loop  height of the bottom edge under the foot, in box widths
SETS = {
    **{f'fire-{i}': ('fire', i + 1, 136, 40, 192, 264, 24, 10, .2) for i in range(4)},
    **{f'blast-{i}': ('blast', i + 1, 144, 34, 256, 256, 20, 0, .36) for i in range(3)},
    **{f'plume-{i}': ('plume', i + 1, 112, 52, 160, 232, 12, 12, .16) for i in range(2)},
}
os.environ.update(OMP_NUM_THREADS='12', OMP_WAIT_POLICY='passive')  # more threads than real cores make them wait on each other
subprocess.run(['gcc', '-O3', '-march=native', '-ffast-math', '-fopenmp', f'{here}/fluid.c', '-o', exe, '-lm'], check=True)
def tone(rgb, al):
    """Soot instead of pale smoke, red edges and a white heart in the flame. rgb, al in 0..1."""
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]; y = rgb @ np.array([.3, .59, .11]); s = lambda x, lo, hi: (lambda t: t * t * (3 - 2 * t))(np.clip((x - lo) / (hi - lo), 0, 1))
    hot = np.maximum(s(r - b, .24, .46) * s(al * r, .30, .62), s(al * y, .52, .68))[..., None]
    soot = np.minimum(rgb, .80) ** 1.35 * np.array([.52, .47, .50])
    flame = np.stack([np.clip(.40 + y * 1.15, 0, 1), np.clip(y * 1.28 - .17, 0, 1) ** 1.3, np.clip(y * 1.75 - .86, 0, 1) ** 1.2], -1)
    return soot * (1 - hot) + flame * hot
done = []; index = json.load(open(f'{here}/flipbooks.json')) if os.path.exists(f'{here}/flipbooks.json') else {}
for name, (kind, seed, grid, n, pw, ph, fps, loop, foot) in SETS.items():
    if want and not any(name.startswith(w) for w in want): continue
    if small: grid //= 2
    raw = f'{tmp}/{name}.raw'; subprocess.run(['nice', '-n', '5', exe, kind, str(seed), str(grid), str(n), str(pw), str(ph), raw], check=True)
    q = np.fromfile(raw, np.float32).reshape(n, ph, pw, 4); os.remove(raw)
    for i in range(loop): k = i / loop; q[i] = q[i] * k + q[n - loop + i] * (1 - k)
    q = q[:n - loop]; n = len(q); c = 1 - np.exp(-1.15 * q[..., :3]); c = np.where(c < .0031308, 12.92 * c, 1.055 * np.maximum(c, 1e-6) ** (1 / 2.4) - .055)
    al = np.maximum(q[..., 3], c.max(-1)); yy, xx = np.mgrid[0:ph, 0:pw]; e = np.minimum.reduce([xx, pw - 1 - xx, yy, ph - 1 - yy]) / 10; al = al * np.clip(e, 0, 1)
    if kind == 'plume': al = al * np.clip(yy / ph / .5, 0, 1) ** 1.2 * np.clip((pw - xx) / pw / .35, 0, 1)  # the column thins out as it leaves
    if kind == 'blast': al = al * np.clip(yy / ph / .24, 0, 1) ** 1.3 * np.clip(np.minimum(xx, pw - 1 - xx) / pw / .12, 0, 1)  # no smoke cut flat by the box
    rgb = np.clip(c / np.maximum(np.maximum(q[..., 3], c.max(-1)), 1e-4)[..., None], 0, 1)
    if kind != 'plume': rgb = tone(rgb, al)
    cols = 8; rows = -(-n // cols); sheet = np.zeros((rows * ph, cols * pw, 4), np.uint8)
    for i in range(n): y, x = i // cols * ph, i % cols * pw; sheet[y:y + ph, x:x + pw] = (np.dstack([rgb[i], np.clip(al[i], 0, 1)]) * 255 + .5).astype(np.uint8)
    Image.fromarray(sheet).save(f'{tmp}/{name}.webp', quality=82, method=5); done.append(name); index[name] = dict(w=pw, h=ph, cols=cols, n=n, fps=fps, foot=round(1 - foot * pw / ph, 4)); print(name, n, os.path.getsize(f'{tmp}/{name}.webp') // 1024, 'KB', flush=True)
for name in done: shutil.move(f'{tmp}/{name}.webp', f'{here}/{name}.webp')  # all at once: the game never sees half a set
json.dump(index, open(f'{here}/flipbooks.json', 'w'), indent=1)
