"""Sound effects, shaped in the spectrum rather than with a few oscillators: blasts, struck metal and wood, rubble, fire, wind.
Usage: bruits.py   writes public/audio/bruits.m4a (all effects in one file), src/audio/bruits.json (where each one is) and public/audio/vent.m4a (ambience). Needs numpy, scipy, ffmpeg."""
import json, os, subprocess, wave
import numpy as np
from scipy.signal import stft, istft, butter, sosfilt, fftconvolve
SR = 44100; ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); R = np.random.default_rng(1925)
u = lambda a, b: float(R.uniform(a, b))
def T(sec): return np.arange(int(sec * SR)) / SR
def add(x, y, t=0., g=1.):
    i = int(t * SR); y = y[:max(0, len(x) - i)]; x[i:i+len(y)] += y * g; return x
def norm(x): return x / (np.abs(x).max() + 1e-9)
def cloud(sec, layers):
    """Noise whose spectrum evolves. layers: (centre Hz, width in octaves, attack s, decay s, gain, glide in octaves a second)."""
    n = 512; f, t, Z = stft(R.normal(0, 1, int(sec * SR) + n), SR, nperseg=n, noverlap=n * 3 // 4); lf = np.log2(np.maximum(f, 30))[:, None]; E = np.zeros(Z.shape)
    for c, w, a, d, g, gl in layers: E += g * np.exp(-.5 * ((lf - np.log2(c) - gl * t[None]) / w) ** 2) * (1 - np.exp(-t / max(a, 1e-3))) * np.exp(-t / d) / np.sqrt(w)
    x = istft(Z * E, SR, nperseg=n, noverlap=n * 3 // 4)[1][:int(sec * SR)]; return x / (np.abs(x).max() + 1e-9)
def thump(sec, f0, f1, d, k=.03):
    t = T(sec); f = f1 + (f0 - f1) * np.exp(-t / k); return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / d) * np.minimum(1, t / .0015)
def struck(sec, f, n, d, spread=1.55, bright=.6):
    """A struck body with n inharmonic modes, each split in two so that it beats like real iron."""
    t = T(sec); x = np.zeros_like(t); q = f
    for i in range(n):
        dd = d / (1 + i * .35) * u(.6, 1.4); g = (bright ** (i * .5)) * u(.5, 1)
        for e in (1, 1 + u(.001, .006)): x += g * np.sin(2 * np.pi * q * e * t + u(0, 6)) * np.exp(-t / dd)
        q *= u(1.12, spread)
        if q > 9000: break
    return norm(x) * np.minimum(1, t / .0008)
def grains(sec, n, t0, t1, lo, hi, g=1., wood=False):
    x = np.zeros(int(sec * SR))
    for _ in range(n):
        at = t0 + (t1 - t0) * R.random() ** 1.7; f = np.exp(u(np.log(lo), np.log(hi))); s = u(.02, .09)
        y = struck(s * 3, f, 3, s * .5) if wood else cloud(s * 2, [(f, .45, .001, s * .5, 1, 0)]); add(x, y, at, g * u(.2, 1) * (1 - .7 * (at - t0) / (t1 - t0)))
    return x
def outdoors(x, tail=.9, g=.3):
    """Echoes of a salt plain: a few late slaps, then a dull tail."""
    n = int(tail * 3 * SR); t = np.arange(n) / SR; ir = R.normal(0, 1, n) * np.exp(-t / tail) * np.minimum(1, t / .06); ir = sosfilt(butter(2, [120, 1500], 'band', fs=SR, output='sos'), ir); ir /= np.sqrt((ir ** 2).sum())
    for d, a in ((.09, .5), (.17, .35), (.29, .25)): ir[int(d * u(.8, 1.2) * SR)] += a
    return x + g * fftconvolve(x, ir)[:len(x)]
sat = lambda x, k: np.tanh(k * norm(x)) / np.tanh(k)
def blast(sec, size, crack=.7, tail=.5):
    x = cloud(sec, [(2600 / size, 1.3, .0005, .035 * size, crack, -4), (700 / size, 1.2, .001, .13 * size, 1, -2.2), (170 / size ** .5, .9, .004, .34 * size, 1.3, -.5), (90, .7, .02, .6 * size, .6, 0)])
    add(x, thump(sec, 210 / size, 34 + 8 / size, .2 * size), 0, 1.1); return outdoors(sat(x, 2.6), .5 * size + .2, tail)
def gun(sec, bright, body, d):
    x = cloud(sec, [(bright, 1.1, .0004, .016, 1.4, -6), (bright * .38, 1, .001, d, 1, -5), (260, .8, .002, d * 1.6, .7, -1)]); add(x, thump(sec, body, 62, .06, .012), 0, .9); return outdoors(sat(x, 3), .35, .3)
def click(x, t, f=1700, g=.35): return add(x, struck(.12, f * u(.9, 1.1), 5, .02), t, g)
S = {}
def fx(name, n, db):
    def w(fn): S[name] = (db, [fn(v) for v in range(n)]); return fn
    return w
@fx('tromblon', 6, -17)
def _(v): x = gun(1.1, u(1900, 2700), 190, .075); click(x, .16 + u(0, .05)); return x
@fx('petit', 5, -20)
def _(v): return gun(.7, u(1500, 2100), 230, .04)
@fx('fusil', 4, -16)
def _(v): x = gun(1.8, u(2700, 3300), 170, .06); x = outdoors(x, 1., .5); click(x, .42, 1300, .16); click(x, .55, 1700, .16); return x
@fx('harpon', 4, -18)
def _(v):
    x = np.zeros(int(1. * SR)); add(x, struck(.5, u(120, 150), 7, .09), 0, 1); t = T(.5); add(x, np.sin(2 * np.pi * np.cumsum(u(290, 340) * (1 - .25 * t) + 9 * np.sin(2 * np.pi * 24 * t)) / SR) * np.exp(-t / .1), .004, .4)
    add(x, cloud(.6, [(900, .5, .04, .15, 1, 2)]), .02, .5); add(x, grains(.8, 14, .05, .5, 1300, 3200, .4, True), 0, .5); return outdoors(x, .3, .2)
@fx('canon', 5, -13)
def _(v): x = blast(2.4, u(1., 1.25), .8, .5); add(x, struck(1.2, u(85, 110), 14, .4), .006, .3); add(x, cloud(1.4, [(420, .7, .12, .4, 1, -.6)]), .1, .1); return x
@fx('tour', 4, -15)
def _(v): x = blast(1.9, u(.75, .9), 1, .45); add(x, struck(1.3, u(310, 380), 12, .4), .002, .24); return x
@fx('mortier', 3, -12)
def _(v): x = np.zeros(int(3 * SR)); add(x, thump(1.6, 150, 36, .32, .05), 0, 1.2); add(x, cloud(2.4, [(500, 1, .002, .1, 1, -3), (140, .8, .01, .5, 1, -.3)]), 0, .8); add(x, struck(1.4, 72, 14, .5), .004, .35); return outdoors(sat(x, 2), .9, .5)
@fx('colosse', 3, -10.5)
def _(v):
    x = np.zeros(int(3.8 * SR))
    for t in (0, .07 + u(0, .03)): add(x, blast(3.6, u(1.5, 1.8), .8, .5), t, .8)
    add(x, struck(2.6, 52, 20, 1.), .02, .4); return x
@fx('flammes', 4, -19)
def _(v): x = cloud(1.4, [(380, 1, .09, .5, 1, .2), (1300, .8, .06, .35, .45, -.4), (110, .6, .1, .5, .8, 0)]); t = T(1.4); x *= 1 + .35 * np.interp(t, np.linspace(0, 1.4, 40), R.normal(0, 1, 40)); add(x, grains(1.4, 34, .03, 1.1, 1600, 5200, .5), 0, .5); return x
@fx('obus', 5, -15)
def _(v): x = blast(2.2, u(.85, 1.15), .9, .4); add(x, grains(2.2, 26, .08, 1.5, 350, 2600), 0, .3); return x
@fx('metal', 6, -23)
def _(v): x = np.zeros(int(.9 * SR)); add(x, struck(.9, u(240, 620), 14, u(.12, .26)), 0, 1); add(x, cloud(.1, [(2600, 1, .0004, .01, 1, 0)]), 0, .7); add(x, thump(.2, 200, 80, .04), 0, .5); return x
@fx('pierre', 6, -22)
def _(v): x = np.zeros(int(1. * SR)); add(x, cloud(.5, [(900, 1, .0006, .04, 1, -3), (250, .8, .001, .07, 1, 0)]), 0, 1); add(x, grains(1., 14, .02, .7, 500, 3200), 0, .45); return x
@fx('chair', 6, -24)
def _(v): x = cloud(.4, [(330, .8, .001, .035, 1, -4), (1100, .6, .004, .02, .5, -8)]); add(x, thump(.3, 140, 60, .05), 0, .8); add(x, cloud(.3, [(700, .3, .01, .03, 1, 5)]), u(.02, .06), .3); return x
@fx('epave', 4, -14)
def _(v):
    x = blast(3, 1.15, .8, .45)
    for i in range(9): add(x, struck(1.2, u(110, 640), 12, u(.1, .4)), u(.03, 1.3), .32 * (1 - i * .07))
    add(x, grains(3, 30, .1, 2.2, 400, 3000), 0, .25); return x
@fx('chute', 3, -11)
def _(v):
    x = np.zeros(int(5 * SR))
    for t, s in ((0, 1.5), (.5 + u(0, .1), 1.2), (1.1 + u(0, .15), 1.7)): add(x, blast(3.6, s, .7, .45), t, .7)
    for i in range(10): add(x, struck(.8, u(70, 260), 9, .16, 1.9), .2 + i * u(.1, .2), .35)
    add(x, grains(5, 110, .2, 4.2, 250, 2600), 0, .35); add(x, cloud(4.5, [(300, 1.1, .6, 1.3, 1, -.2)]), .3, .22); return x
@fx('pose', 3, -16)
def _(v): x = np.zeros(int(1.5 * SR)); add(x, thump(.8, 120, 40, .16), 0, 1.2); add(x, struck(.7, u(92, 116), 10, .12, 1.9), 0, .8); add(x, struck(1.1, u(280, 340), 14, .3), .03, .2); add(x, grains(1.4, 28, .03, .9, 500, 3000), 0, .4); return outdoors(x, .4, .25)
@fx('bati', 2, -17)
def _(v):
    x = np.zeros(int(2.6 * SR))
    for t in (0, .19, .4): add(x, struck(.6, u(420, 470), 14, .13), t, .6); add(x, struck(.3, u(125, 150), 8, .06, 1.9), t, .7)
    for f, t in ((587, .62), (440, .62), (293.7, .62)): add(x, struck(1.9, f, 5, .8, 2.1, .45), t, .3)
    return outdoors(x, .7, .3)
@fx('racle', 5, -25)
def _(v): x = cloud(1.5, [(1000, .6, .15, .5, 1, -.4), (2600, .5, .1, .3, .4, 0), (180, .6, .1, .5, .5, 0)]); add(x, grains(1.5, 60, .03, 1.2, 1100, 4200), 0, .5); return x
@fx('depot', 4, -21)
def _(v): x = cloud(1.5, [(1500, .8, .05, .35, 1, -.7)]) * .6; add(x, grains(1.5, 80, 0, 1., 900, 4000), 0, .5); [add(x, struck(.7, u(500, 800), 8, .14), t, .22) for t in (.1, .24, .37)]; return x
@fx('butin', 3, -18)
def _(v): x = np.zeros(int(1.9 * SR)); add(x, struck(.5, 118, 9, .1, 1.9), 0, .8); [add(x, struck(.6, u(1500, 3400), 5, u(.05, .16)), .06 + 1.1 * R.random() ** 1.5, u(.1, .32)) for _ in range(26)]; return outdoors(x, .4, .2)
@fx('ui-ready', 1, -18)
def _(v): x = np.zeros(int(2.2 * SR)); [add(x, struck(1.9, f, 5, .7, 2.1, .4), t, .5) for f, t in ((587.3, 0), (880, .15))]; return outdoors(x, .6, .3)

def write(name, x, rate):
    w = f'{ROOT}/captures/audio/{name}.wav'
    with wave.open(w, 'wb') as h: h.setnchannels(1 if x.ndim == 1 else 2); h.setsampwidth(2); h.setframerate(SR); h.writeframes((np.clip(x.T, -1, 1) * 32767).astype('<i2').tobytes())
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', w, '-c:a', 'aac', '-b:a', rate, '-movflags', '+faststart', f'{ROOT}/public/audio/{name}.m4a'], check=True)
if __name__ == '__main__':
    sync = np.zeros(int(.3 * SR)); sync[int(.2 * SR)] = .9; parts, at, table = [sync], len(sync), {} # the lone click lets the game cancel the encoder's delay
    for name, (db, takes) in S.items():
        table[name] = []
        for x in takes:
            x = sosfilt(butter(2, 34, 'high', fs=SR, output='sos'), x); x = sosfilt(butter(1, 9500, fs=SR, output='sos'), x); n = len(x); x[-2000:] *= np.linspace(1, 0, 2000)
            loud = max(np.sqrt((x[i:i+4410] ** 2).mean()) for i in range(0, max(1, n - 4410), 1100)); x *= .25 / loud; p = np.abs(x).max(); x = np.tanh(x / .92) * .92 if p > .92 else x
            table[name].append([round((at - .2 * SR) / SR, 4), round(n / SR, 3)]); parts += [x, np.zeros(int(.06 * SR))]; at += n + int(.06 * SR)
    write('bruits', np.concatenate(parts), '96k'); json.dump(table, open(f'{ROOT}/src/audio/bruits.json', 'w'), separators=(',', ':'))
    # Ambience, 64 s that loop: wind over salt, a hull that creaks, very far bells
    sec = 70; t = T(sec); g = lambda k, lo, hi: np.interp(t, np.linspace(0, sec, k), R.uniform(lo, hi, k)); w = np.zeros((2, len(t)))
    for c in (0, 1):
        for f, q, a in ((260, .5, 1), (620, .3, .6), (1500, .5, .25)): w[c] += sosfilt(butter(2, [f * 2 ** -q, f * 2 ** q], 'band', fs=SR, output='sos'), R.normal(0, 1, len(t))) * g(24, .15, 1) * a
    for _ in range(9):
        s = u(.5, 1.3); q = T(s); f = u(90, 170); saw = np.sign(np.sin(2 * np.pi * np.cumsum(f * (1 + .3 * np.sin(np.pi * q / s)) * (1 + .1 * R.normal(0, 1, len(q)))) / SR)) * np.sin(np.pi * q / s) ** 2; y = sosfilt(butter(2, [300, 1400], 'band', fs=SR, output='sos'), saw); p = u(.2, .8); at = u(3, 60)
        for c in (0, 1): add(w[c], norm(y), at, .22 * (p if c else 1 - p))
    for _ in range(4):
        y = struck(5, u(210, 330), 6, 1.8, 2, .4); at = u(3, 58)
        for c in (0, 1): add(w[c], y, at, .1)
    n = int(6 * SR); r = np.linspace(0, 1, n); w[:, :n] = w[:, :n] * np.sqrt(r) + w[:, -n:] * np.sqrt(1 - r); w = w[:, :-n]; write('vent', w / np.abs(w).max() * .7, '48k')
    print(sum(len(v) for v in table.values()), 'takes', round(at / SR, 1) if at > 1000 else '', [(f, os.path.getsize(f'{ROOT}/public/audio/{f}.m4a') // 1024) for f in ('bruits', 'vent')])
