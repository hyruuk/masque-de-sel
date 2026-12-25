"""Finishing pass: explosions, smoke, bloom, grade. Usage: post.py IN.png OUT.jpg"""
import sys, json
import numpy as np
from PIL import Image, ImageFilter

src, out = sys.argv[1:3]
im = np.asarray(Image.open(src).convert('RGB')).astype(np.float32) / 255
H, W, _ = im.shape; rng = np.random.default_rng(4); U = W / 1400

def fbm(h, w, base, seed):
    r = np.random.default_rng(seed); acc = np.zeros((h, w), np.float32); amp = 1.0; tot = 0
    for k in range(6):
        n = base * 2 ** k; g = Image.fromarray((r.random((n + 1, n + 1)) * 255).astype(np.uint8)).resize((w, h), Image.BICUBIC)
        acc += amp * np.asarray(g, np.float32) / 255; tot += amp; amp *= 0.55
    return acc / tot

yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
for k, (u, v, s) in enumerate(json.load(open(src + '.json'))):
    cx, cy = u * W, (1 - v) * H
    if s > 0.7:  # shell burst: smoke column leaning with the wind, then the fire
        R = 62 * s * U; x0, x1, y0, y1 = [int(q) for q in (max(0, cx - 2.2 * R), min(W, cx + 3 * R), max(0, cy - 3.6 * R), min(H, cy + R))]
        X, Y = xx[y0:y1, x0:x1], yy[y0:y1, x0:x1]; n = fbm(y1 - y0, x1 - x0, 5, 10 + k)
        up = np.clip((cy - Y) / (3 * R), 0, 1); px = cx + up * R * 1.2 + (n - 0.5) * R * 0.9; wid = R * (0.36 + 0.75 * up)
        d = np.abs(X - px) / wid + np.clip((Y - cy) / (0.3 * R), 0, 9)
        a = np.clip(1.5 - d + (n - 0.5) * 2.6, 0, 1) * np.clip(1.15 - up, 0, 1) ** 1.3 * 0.86
        lit = np.clip(0.5 + (px - X) / wid * 0.4 + (n - 0.5) * 1.6, 0, 1)[..., None]
        smoke = np.array([0.10, 0.07, 0.09]) * (1 - lit) + np.array([0.56, 0.42, 0.37]) * lit
        smoke = smoke + np.array([1.0, 0.32, 0.06]) * np.clip(1 - up * 3.2, 0, 1)[..., None] * 0.55
        reg = im[y0:y1, x0:x1]; reg[:] = reg * (1 - a[..., None]) + smoke * a[..., None]
        r = np.hypot((X - cx) / 1.25, Y - cy + 0.18 * R) / (0.6 * R); f = np.clip(0.95 - r + (n - 0.5) * 1.5, 0, 1)
        for c, (lo, hi) in enumerate(((0.05, 0.4), (0.3, 0.85), (0.65, 1.1))):
            g = np.clip((f - lo) / (hi - lo), 0, 1); reg[..., c] = np.maximum(reg[..., c] * (1 - np.clip(f * 2, 0, 1)), g) if c else np.maximum(reg[..., 0], g)
        for _ in range(int(46 * s)):  # sparks
            a0, l = rng.uniform(-np.pi, 0), rng.uniform(0.4, 1.7) * R
            for t in np.linspace(0.3, 1, 9):
                x, y = int(cx + np.cos(a0) * l * t), int(cy + np.sin(a0) * l * t * 0.8 + 0.25 * R * t * t)
                if 0 <= x < W - 2 and 0 <= y < H - 2: im[y:y + max(1, int(U)), x:x + max(1, int(U))] = (1, 0.75 - 0.3 * t, 0.3 - 0.2 * t)
    else:
        r = np.hypot((xx - cx) / 1.7, yy - cy) / (13 * U); g = np.clip(1 - r, 0, 1)[..., None]
        im = np.clip(im + g * np.array([1.6, 1.0, 0.45]), 0, 1.4)

# Haze: thin dust sheets carried by the wind, lit warm, thicker away from the camera.
dust = np.clip((fbm(H, W, 2, 77) - 0.42) * 2.6, 0, 1) * (0.16 + 0.2 * (1 - yy / H)) + 0.05 * (1 - yy / H)
im = im * (1 - dust[..., None]) + np.array([0.74, 0.56, 0.45]) * dust[..., None]
for _ in range(260):  # embers near the fighting
    x, y = int(W * np.clip(rng.normal(0.8, 0.09), 0, 0.995)), int(H * np.clip(rng.normal(0.42, 0.14), 0, 0.99)); q = max(1, int(U * rng.uniform(0.6, 1.6))); im[y:y + q, x:x + q] = (1, 0.55, 0.2)

lum = im.max(-1, keepdims=True); hot = im * np.clip((lum - 0.78) / 0.22, 0, 1) * (np.ptp(im, -1, keepdims=True) > 0.16)
hi = Image.fromarray((np.clip(hot, 0, 1) * 255).astype(np.uint8))
for r, a in ((4, 0.3), (14, 0.24), (40, 0.18)):
    im = im + np.asarray(hi.filter(ImageFilter.GaussianBlur(r * U)), np.float32) / 255 * a
l = im.mean(-1, keepdims=True); im = l + (im - l) * 0.96
im = im * (1 - 0.34 * np.clip(np.hypot((xx - W / 2) / (W * 0.62), (yy - H / 2) / (H * 0.66)) - 0.55, 0, 1))[..., None]
o = Image.fromarray((np.clip(im, 0, 1) * 255).astype(np.uint8)).filter(ImageFilter.UnsharpMask(1.2 * U, 60, 2))
o.save(out, quality=93)
