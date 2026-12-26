"""The ballroom orchestra: original tunes in 1920s chamber-jazz style, played by a sampled orchestra, then worn like an old gramophone record in an empty hall.
Usage: orchestre.py [NAME...]   writes public/audio/<name>.m4a. Needs numpy, scipy, ffmpeg and the SoundFont of the Debian package timgm6mb-soundfont."""
import struct, subprocess, sys, os
from multiprocessing import Pool
import numpy as np
from scipy.signal import butter, sosfilt, fftconvolve, resample_poly
SR = 44100; ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); SF = '/usr/share/sounds/sf2/TimGM6mb.sf2'

# ---- SoundFont -------------------------------------------------------------
class Font:
    def __init__(s, path):
        d = open(path, 'rb').read(); s.c = {}
        def walk(a, b):
            while a < b - 8:
                k, n = d[a:a+4], struct.unpack('<I', d[a+4:a+8])[0]
                if k in (b'RIFF', b'LIST'): walk(a + 12, a + 8 + n)
                else: s.c[k] = d[a+8:a+8+n]
                a += 8 + n + (n & 1)
        walk(0, len(d)); s.pcm = np.frombuffer(s.c[b'smpl'], '<i2').astype(np.float32) / 32768; s.zones = {}
        rec = lambda k, f: list(struct.iter_unpack(f, s.c[k]))
        s.ph, s.pb, s.pg = rec(b'phdr', '<20sHHHIII'), rec(b'pbag', '<HH'), rec(b'pgen', '<HH')
        s.ih, s.ib, s.ig, s.sh = rec(b'inst', '<20sH'), rec(b'ibag', '<HH'), rec(b'igen', '<HH'), rec(b'shdr', '<20sIIIIIBbHH')
    def _bags(s, first, last, bag, gen):
        for b in range(first, last): yield {o: v for o, v in gen[bag[b][0]:bag[b+1][0]]}
    def preset(s, bank, prog):
        if (bank, prog) in s.zones: return s.zones[bank, prog]
        i = next(i for i, p in enumerate(s.ph[:-1]) if p[2] == bank and p[1] == prog); out, pg = [], {}
        for z in s._bags(s.ph[i][3], s.ph[i+1][3], s.pb, s.pg):
            if 41 not in z: pg = z; continue
            z = {**pg, **z}; ig = {}
            for y in s._bags(s.ih[z[41]][1], s.ih[z[41]+1][1], s.ib, s.ig):
                if 53 not in y: ig = y; continue
                out.append((z, {**ig, **y}))
        s.zones[bank, prog] = out; return out
FONT = None
sg = lambda v: v - 65536 if v > 32767 else v
def note(bank, prog, key, vel, dur, bend=0., vib=0., vr=5.4, slow=0.):
    """One note as a mono array: all matching zones, looped, with envelope, vibrato in semitones and an optional soft attack."""
    if (bank, prog) == I['scie']: # a bowed saw: nearly a pure tone, a slide into the note and a wide slow tremble
        n = int((dur + .5) * SR); t = np.arange(n) / SR; q = key + bend + .45 * np.clip((t - .12) / .4, 0, 1) * np.sin(2 * np.pi * 5.1 * t) - 1.1 * np.exp(-t / .07); f = 2 * np.pi * np.cumsum(440 * 2 ** ((q - 69) / 12)) / SR
        return ((np.sin(f) + .12 * np.sin(2 * f) + .05 * np.sin(3 * f)) * np.minimum(1, t / .09) * np.where(t < dur, 1, np.exp(-(t - dur) / .16)) * .3 * (vel / 127) ** 1.6).astype(np.float32)
    out = np.zeros(1, np.float32); rng = lambda g, k: (g.get(k, 0x7F00) & 255, g.get(k, 0x7F00) >> 8)
    for p, z in FONT.preset(bank, prog):
        if not all(a <= x <= b for x, k in ((key, 43), (vel, 44)) for a, b in (rng(p, k), rng(z, k))): continue
        g = lambda k, d=0: sg(z.get(k, d & 65535)) + (sg(p[k]) if k in p else 0); _, st, en, ls, le, rate, root, corr, _, _ = FONT.sh[z[53]]
        st += sg(z.get(0, 0)) + 32768 * sg(z.get(4, 0)); ls += sg(z.get(2, 0)) + 32768 * sg(z.get(45, 0)); le += sg(z.get(3, 0)) + 32768 * sg(z.get(50, 0)); r0 = z.get(58, root); r0 = root if r0 > 127 else r0
        semis = (key - r0) * sg(z.get(56, 100)) / 100 + g(51) + (g(52) + corr) / 100 + bend; T = lambda k: 2 ** (max(-12000, g(k, -12000)) / 1200)
        rel = min(1.2, max(.06, T(38))); loop = z.get(54, 0) & 1 and le - ls > 8; n = int((dur + rel) * SR); t = np.arange(n) / SR
        pitch = semis + vib * np.clip((t - .18) / .35, 0, 1) * np.sin(2 * np.pi * vr * t) - slow * np.exp(-t / .05)
        pos = np.cumsum(2 ** (pitch / 12)) * rate / SR
        if loop: L = le - ls; a = ls - st; pos = np.where(pos > a + L, a + np.mod(pos - a, L), pos)
        else: ok = pos < en - st - 2; pos = np.where(ok, pos, 0)
        i = pos.astype(np.int64); f = (pos - i).astype(np.float32); x = FONT.pcm[np.clip(st + i, 0, en)] * (1 - f) + FONT.pcm[np.clip(st + i + 1, 0, en)] * f
        if not loop: x = x * ok
        sus = 10 ** (-max(0, g(37)) / 200); dec = max(.02, T(36)); att = max(.004, T(34)); e = np.minimum(1, t / att) * np.maximum(sus, 10 ** (-np.maximum(0, t - att - T(35)) / dec * 5)); e *= np.where(t < dur, 1, np.exp(-(t - dur) / rel * 5))
        x = x * e * 10 ** (-g(48) * .4 / 200); m = max(len(x), len(out)); out = np.pad(out, (0, m - len(out))) + np.pad(x, (0, m - len(x)))
    return out * (vel / 127) ** 1.6

# ---- Tunes: (beats a bar, form, chords by section, melody by section) --------
N = {'C': 0, 'D': 2, 'E': 4, 'F': 5, 'G': 7, 'A': 9, 'B': 11}
def pc(s): return (N[s[0]] + s.count('#') - s[1:].count('b')) % 12
def midi(s): return N[s[0]] + s.count('#') - s[1:].count('b') + 12 * (int(s[-1]) + 1)
KIND = {'': (0, 4, 7), 'm': (0, 3, 7), '7': (0, 4, 7, 10), 'm7': (0, 3, 7, 10), 'o': (0, 3, 6, 9), '6': (0, 4, 7, 9), 'm6': (0, 3, 7, 9)}
def chord(s): r = s[:2] if len(s) > 1 and s[1] in '#b' else s[0]; return pc(r), KIND[s[len(r):]]
VALSE = (3, 'AaBa', {'A': 'F A7 Dm F7 Bb Bbm6 F C7', 'a': 'F A7 Dm F7 Bb Bbm6 C7 F', 'B': 'Dm Gm C7 F D7 G7 C7 C7'}, {
  'A': 'A4:2 C5:1|E5:2 C#5:1|D5:2 F5:1|Eb5:3|D5:2 Bb4:1|Db5:2 Bb4:1|A4:1 C5:1 F5:1|E5:3', 'a': 'A4:2 C5:1|E5:2 C#5:1|D5:2 F5:1|Eb5:3|D5:1 F5:1 A5:1|G5:2 Db5:1|C5:1 E5:1 G4:1|F4:3',
  'B': 'F5:2 E5:1|D5:3|E5:2 D5:1|C5:3|F#5:2 E5:1|D5:2 B4:1|C5:1 Bb4:1 G4:1|C5:3'})
FOX = (4, 'AaBa', {'A': 'Eb6 Eo Fm7 Bb7 Eb Gbo Fm7 Bb7', 'a': 'Eb6 Eo Fm7 Bb7 Eb C7 Bb7 Eb6', 'B': 'Ab Abm6 Eb C7 F7 F7 Bb7 Bb7'}, {
  'A': 'G4:1.5 Bb4:.5 C5:1 Bb4:1|G4:3 R:1|Ab4:1.5 C5:.5 Eb5:1 D5:1|C5:2 Bb4:2|Bb4:1.5 Eb5:.5 G5:1 F5:1|Eb5:3 C5:1|D5:1 C5:1 Ab4:1 F4:1|Bb4:4',
  'a': 'G4:1.5 Bb4:.5 C5:1 Bb4:1|G4:3 R:1|Ab4:1.5 C5:.5 Eb5:1 D5:1|C5:2 Bb4:2|G5:1.5 F5:.5 Eb5:1 Bb4:1|C5:1 E5:1 G5:2|F5:1.5 D5:.5 Ab4:1 D5:1|Eb5:3 R:1',
  'B': 'C5:3 Eb5:1|B4:3 Eb5:1|Bb4:2 G4:2|E5:3 R:1|Eb5:1.5 D5:.5 C5:1 A4:1|C5:4|D5:1 F5:1 Ab5:1 F5:1|D5:2 Bb4:2'})
SEUL = (3, 'AABA', {'A': 'Cm G7 Eb F7 Ab Eb D7 G7', 'B': 'Eb Bb7 Eb G7 Cm Fm G7 Cm'}, {
  'A': 'G4:2 Eb5:1|D5:3|C5:1 Bb4:1 G4:1|A4:3|Ab4:2 C5:1|Bb4:2 G4:1|F#4:2 A4:1|G4:3', 'B': 'Bb4:2 Eb5:1|D5:2 F5:1|G5:3|F5:2 D5:1|Eb5:2 C5:1|Ab4:2 C5:1|B4:2 D5:1|C5:3'})
MARCHE = (4, 'ABAC', {'A': 'Gm D7 Gm D7 Eb Bb A7 D7', 'B': 'Bb F7 Bb G7 Cm Gm A7 D7', 'C': 'Gm D7 Gm G7 Cm Gm D7 Gm'}, {
  'A': 'G4:1 G4:.5 A4:.5 Bb4:1 G4:1|F#4:1 A4:1 D4:2|Bb4:1 Bb4:.5 C5:.5 D5:1 Bb4:1|A4:3 R:1|G5:1.5 F5:.5 Eb5:1 D5:1|D5:1 C5:1 Bb4:2|A4:1 C#5:1 E5:1 G5:1|F#5:2 D5:2',
  'B': 'D5:1.5 D5:.5 F5:1 D5:1|C5:1 Eb5:1 A4:2|Bb4:1.5 C5:.5 D5:1 F5:1|G5:2 B4:2|Eb5:1 D5:1 C5:1 G4:1|Bb4:2 D5:2|C#5:1 E5:1 G5:1 E5:1|D5:3 R:1',
  'C': 'G4:1 G4:.5 A4:.5 Bb4:1 G4:1|F#4:1 A4:1 D5:2|Bb4:1 Bb4:.5 C5:.5 D5:1 G5:1|F5:3 R:1|Eb5:1.5 D5:.5 C5:1 Eb5:1|D5:1 Bb4:1 G4:2|A4:1 F#4:1 C5:1 A4:1|G4:3 R:1'})
I = dict(piano=(0, 0), bastringue=(0, 3), celesta=(0, 8), boite=(0, 10), vibra=(0, 11), cloches=(0, 14), orgue=(0, 19), accordeon=(0, 21), basse=(0, 32), violon=(0, 40), cello=(0, 42), tremolo=(0, 44), pizz=(0, 45), timbales=(0, 47), cordes=(0, 48), choeur=(0, 52), trompette=(0, 56), trombone=(0, 57), tuba=(0, 58), sourdine=(0, 59), sax=(0, 66), basson=(0, 70), clarinette=(0, 71), flute=(0, 73), scie=(0, 78), balai=(128, 40), jazz=(128, 32), orchestre=(128, 48))
SING = {'violon': .28, 'cello': .25, 'scie': .5, 'sourdine': .14, 'clarinette': .1, 'sax': .18, 'trompette': .16, 'flute': .15, 'trombone': .12}

# name: tune, beats a minute, transpose, repeats, lead by section (cycled), comping, bass, pads, extras, wear 0..1, hall 0..1
PIECES = {
 'titre':     (VALSE, 92, 0, 2, ['scie', 'violon', 'sourdine', 'violon', 'clarinette', 'violon+flute', 'sourdine', 'violon+scie'], 'piano', 'basse', 'cordes', {'celesta', 'reponse'}, .75, .8),
 'calme-1':   (FOX, 88, 0, 2, ['clarinette', 'sourdine', 'violon', 'clarinette', 'sax', 'celesta', 'sourdine', 'clarinette+violon'], 'piano', 'basse', 'cordes', {'balai', 'reponse'}, .7, .55),
 'calme-2':   (SEUL, 84, 0, 2, ['cello', 'violon', 'clarinette', 'cello', 'sourdine', 'scie', 'violon', 'cello+flute'], 'piano', 'basse', 'cordes', {'celesta'}, .85, .85),
 'calme-3':   (VALSE, 104, -3, 2, ['accordeon', 'clarinette', 'violon', 'accordeon', 'sourdine', 'celesta', 'sax', 'accordeon+violon'], 'bastringue', 'pizz', None, {'balai', 'reponse'}, .65, .5),
 'tension':   (MARCHE, 76, -5, 1, ['basson', 'clarinette', 'cello', 'basson+scie'], 'pizz', 'cello', 'tremolo', {'timbales'}, .9, .9),
 'bataille-1': (MARCHE, 152, 0, 2, ['trompette+trombone', 'clarinette+violon', 'trompette+sax', 'trompette+violon', 'trombone+basson', 'violon+flute', 'sax+trompette', 'trompette+trombone+violon'], 'bastringue', 'tuba', 'tremolo', {'jazz', 'timbales', 'cloches'}, .6, .4),
 'bataille-2': (FOX, 196, 2, 2, ['clarinette+trompette', 'violon+sax', 'trompette', 'trompette+clarinette', 'trombone', 'violon+flute', 'sax+trompette', 'trompette+trombone+violon'], 'bastringue', 'tuba', 'tremolo', {'jazz', 'timbales', 'minor'}, .6, .4),
 'briefing':  (FOX, 76, -2, 1, ['boite', 'accordeon', 'violon', 'accordeon+clarinette'], 'accordeon', 'basse', 'cordes', {'reponse'}, .6, .5),
 'mechants':  (MARCHE, 104, -2, 1, ['tuba+basson', 'trompette', 'trombone+basson', 'trompette+tuba+orgue'], 'orgue', 'tuba', None, {'orchestre', 'timbales'}, .7, .7),
 'victoire':  (FOX, 138, 0, 1, ['trompette+clarinette', 'violon+flute', 'sax+sourdine', 'trompette+violon+clarinette'], 'piano', 'tuba', 'cordes', {'jazz', 'celesta', 'reponse'}, .5, .5),
 'defaite':   (SEUL, 66, -3, 1, ['scie', 'cello', 'violon', 'scie+boite'], 'piano', None, 'choeur', set(), 1., 1.)}

REF = {'basse': 40, 'tuba': 40, 'timbales': 43, 'cello': 55, 'trombone': 55, 'basson': 50, 'pizz': 55, 'cordes': 62, 'tremolo': 58, 'choeur': 60, 'orgue': 55, 'celesta': 79, 'boite': 79, 'scie': 79, 'cloches': 60}
def play(name):
    global FONT
    even = {}
    if FONT is None: FONT = Font(SF)
    (beats, form, CH, ME), bpm, tr, reps, leads, comp, bass, pad, ex, wear, hall = PIECES[name]; b = 60 / bpm; r = np.random.default_rng(sum(map(ord, name)) * 77); total = len(form) * reps * 8 * beats * b
    L = int((total + 7) * SR); dry, far = np.zeros(L, np.float32), np.zeros(L, np.float32); swing = beats == 4 and bpm < 145
    def put(inst, key, t, d, v, send=.3, **k):
        if inst not in even: # every instrument is brought to the same loudness first, so that velocities alone set the balance
            y = note(*I[inst], REF.get(inst, 67), 90, .8)[:SR // 2] if inst not in ('balai', 'jazz', 'orchestre') else None; even[inst] = 1. if y is None else .09 / max(1e-4, float(np.sqrt((y ** 2).mean())))
        t = max(0, t + r.normal(0, .009)); x = even[inst] * note(*I[inst], int(key), int(np.clip(v * (1 + r.normal(0, .05)), 8, 127)), d, bend=r.normal(0, .035), **k); i = int(t * SR); x = x[:L - i]; dry[i:i+len(x)] += x * (1 - send * .5); far[i:i+len(x)] += x * send
    v3 = [52, 57, 61]
    for q, sec in enumerate(form * reps):
        lead = leads[q % len(leads)].split('+'); last = q == len(form) * reps - 1; big = 1.12 if q % len(form) == len(form) - 1 else 1
        for m, (c, mel) in enumerate(zip(CH[sec].split(), ME[sec].split('|'))):
            root, kind = chord(c)
            if 'minor' in ex and kind[1] == 4 and kind[-1] != 10: kind = (0, 3, 7)
            t0 = (q * 8 + m) * beats * b; tones = [(root + tr + k) % 12 for k in kind]; ease = 1 + (.5 * b if last and m == 7 else 0)
            # voice leading: each voice goes to the nearest tone still free
            new = []; want = [x for x in tones if x != (root + tr) % 12][:3] if len(tones) > 3 else tones
            for v in v3: free = [x for x in want if x not in [n % 12 for n in new]] or want; new.append(min((k for k in range(48, 68) if k % 12 in free), key=lambda k: abs(k - v)))
            v3 = sorted(new); lo = 36 + (root + tr) % 12; lo -= 12 if lo > 43 and bass != 'pizz' else 0; fifth = lo + (kind[2] if lo + 7 < 48 else kind[2] - 12)
            if bass:
                for k, beat in enumerate([0] if beats == 3 else [0, 2]): put(bass, (lo if not k else fifth) + (12 if bass in ('pizz', 'cello') else 0), t0 + beat * b, b * (.9 if bass != 'cello' else beats * .95), 84 if bass != 'tuba' else 78, .15)
            for beat in ([1, 2] if beats == 3 else [1, 3]):
                for j, k in enumerate(v3): put(comp, k + (12 if comp == 'pizz' else 0), t0 + beat * b + j * .008, b * (.5 if bpm > 90 else .8), 46 + 6 * (beat == 1), .35)
            if pad:
                for k in (v3[1], v3[2] + (12 if m % 4 > 1 else 0)): put(pad, k + (12 if pad == 'cordes' else 0), t0, beats * b * .98, 44 if pad != 'tremolo' else 52, .6)
            t = 0.
            for w in mel.split():
                p, d = w.split(':'); d = float(d); at = t + (1/6 if swing and t % 1 == .5 else 0)
                if p != 'R':
                    key = midi(p) + tr
                    if 'minor' in ex and sec != 'B' and key % 12 in ((7 + tr) % 12, ): key -= 1
                    arc = 1 + .16 * np.sin(np.pi * (m % 4 + t / beats) / 4)
                    for j, inst in enumerate(lead):
                        o = {'cello': -12, 'accordeon': -12, 'trombone': -12, 'basson': -12, 'tuba': -24, 'boite': 12, 'celesta': 12, 'scie': 12, 'flute': 12, 'sax': -12 if key > 74 else 0}.get(inst, 0)
                        lay = r.uniform(0, .05) if bpm < 100 else 0; put(inst, key + o, t0 + at * b + lay, d * b * (.93 if bpm < 120 else .8) * ease, (92 if not j else 74) * arc * big, .4, vib=SING.get(inst, 0), slow=.5 if inst in ('violon', 'scie', 'sourdine', 'cello') and d >= 2 and r.random() < .5 else 0)
                    if d >= 3 and 'reponse' in ex:
                        who = ['celesta', 'clarinette', 'violon', 'piano'][(q + m) % 4]; who = 'celesta' if who in lead else who; up = [k for k in range(70, 90) if k % 12 in tones]; s = int(r.integers(0, 3))
                        for j, k in enumerate(up[s:s+3] if m % 2 else up[s:s+3][::-1]): put(who, k, t0 + (at + 1.5 + j * .5) * b, b * .5, 50, .7)
                t += d
            if 'celesta' in ex and m % 2:
                for j, k in enumerate([v3[0] + 24, v3[1] + 24, v3[2] + 24][:beats]): put('celesta', k, t0 + j * b, b * 1.4, 40, .8)
            kit = 'balai' if 'balai' in ex else 'jazz' if 'jazz' in ex else 'orchestre' if 'orchestre' in ex else None
            if kit:
                for beat in range(beats):
                    if beat == 0 or beats == 4 and beat == 2: put(kit, 36, t0 + beat * b, .2, 62 if kit == 'balai' else 96, .2)
                    if beat % 2 or beats == 3 and beat: put(kit, 38, t0 + beat * b, .2, 44 if kit == 'balai' else 84, .3)
                    if kit == 'jazz': put(kit, 51, t0 + beat * b, .3, 60, .3); put(kit, 51, t0 + (beat + .66) * b, .2, 42, .3) if beat % 2 else None
                if m == 7 and kit != 'balai':
                    for j in range(6): put(kit, [38, 38, 48, 47, 45, 41][j], t0 + (beats - 1.5 + j * .25) * b, .2, 70 + j * 7, .4)
                if m == 0 and kit != 'balai': put(kit, 49, t0, 1.5, 88, .5)
            if 'timbales' in ex and (m % 2 == 0 or bpm > 120):
                for j in range(1 if bpm > 120 else 6): put('timbales', lo + 12 if lo < 36 else lo, t0 + j * .09, .5, (92 if bpm > 120 else 34 + j * 7), .6)
            if 'cloches' in ex and m == 0: put('cloches', 60 + (root + tr) % 12, t0, 3, 70, .8)
    # ---- the hall, the record, the years
    n = int((2.2 + 3.4 * hall) * SR); t = np.arange(n) / SR; ir = r.normal(0, 1, (2, n)) * np.exp(-t / (.45 + .75 * hall)) * np.minimum(1, t / .02); ir = sosfilt(butter(2, [180, 2600 - 900 * wear], 'band', fs=SR, output='sos'), ir); ir /= np.sqrt((ir ** 2).sum(1, keepdims=True))
    lv = np.abs(dry).max() or 1; dry /= lv; far /= lv; wet = np.stack([fftconvolve(dry * .35 + far, h)[:L] for h in ir]); x = dry * (1 - .45 * hall) + wet * (.35 + .75 * hall)
    tt = np.arange(L) / SR; drift = .0016 * (.4 + wear) * np.sin(2 * np.pi * .55 * tt) / (2 * np.pi * .55) + .0006 * wear * np.sin(2 * np.pi * 6.3 * tt + 1) / (2 * np.pi * 6.3) + .0022 * wear * np.sin(2 * np.pi * .11 * tt) / (2 * np.pi * .11)
    x = np.stack([np.interp(tt + drift + .02, tt, c) for c in x]); x /= np.percentile(np.abs(x), 99.7); x = np.tanh(x * (1.1 + .7 * wear)) / np.tanh(1.1 + .7 * wear)
    x = sosfilt(butter(2, [110 + 60 * wear, 6200 - 2600 * wear], 'band', fs=SR, output='sos'), x); horn = sosfilt(butter(1, [700, 1500], 'band', fs=SR, output='sos'), x); x = x * .85 + horn * .35 * wear
    mid = x.mean(0); x = mid + (x - mid) * .8; clicks = np.zeros(L); k = r.integers(0, L, int(L / SR * (5 + 16 * wear))); clicks[k] = r.exponential(.05, len(k)) * r.choice([-1, 1], len(k))
    turn = np.arange(.4, L / SR, 60 / 78); k = (turn * SR).astype(int); k = k[k < L]; clicks[k] += r.uniform(.06, .13, len(k)); clicks = sosfilt(butter(2, [900, 7000], 'band', fs=SR, output='sos'), clicks) * 1.6
    hiss = sosfilt(butter(1, [1500, 6500], 'band', fs=SR, output='sos'), r.normal(0, 1, (2, L))) * .006 * (1 + .25 * np.sin(2 * np.pi * 1.3 * tt)); rumble = sosfilt(butter(2, 90, fs=SR, output='sos'), r.normal(0, 1, L)) * .05
    x = x * .62 + (clicks * .5 + hiss + rumble) * (.5 + .7 * wear); fade = np.minimum(1, tt / .5) * np.clip((L / SR - tt) / 4, 0, 1); x *= fade
    f = f'{ROOT}/captures/audio/{name}.wav'; import wave
    x = (np.clip(x / np.abs(x).max() * .9, -1, 1) * 32767).astype('<i2')
    with wave.open(f, 'wb') as w: w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes(x.T.tobytes())
    loud = {'bataille-1': -15, 'bataille-2': -15, 'defaite': -19, 'tension': -19}.get(name, -18)
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', f, '-af', f'loudnorm=I={loud}:TP=-1.5:LRA=11', '-ar', '44100', '-c:a', 'aac', '-b:a', '80k', '-movflags', '+faststart', f'{ROOT}/public/audio/{name}.m4a'], check=True)
    return name, round(L / SR, 1), os.path.getsize(f'{ROOT}/public/audio/{name}.m4a') // 1024

if __name__ == '__main__':
    with Pool(4) as p:
        for r in p.imap_unordered(play, sys.argv[1:] or list(PIECES)): print(*r, flush=True)
