"""Sound effects made with ElevenLabs: several takes of each, packed in public/audio/bruits.m4a, with src/audio/bruits.json (where each take is).
Usage: bruitages.py make [name...]   asks for the takes that are missing (about 1.7 credits a second), kept in docs/ecoute/bruits/ (not published)
       bruitages.py pack             trims, levels and packs. A group without takes keeps the recipe of sfx.ts."""
import json, os, subprocess, sys, wave
from concurrent.futures import ThreadPoolExecutor
import numpy as np
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); RAW = f'{ROOT}/docs/ecoute/bruits'; SR = 44100
END = ', single sound, close, dry, no music, no voice'
# name: (takes, seconds asked, longest kept, dB for the record, what it is). All are packed equally loud: the game sets each level from sfx.ts.
FX = {
 'tromblon': (8, 1, .75, -13, 'Black powder flintlock musket fired point blank, violent explosive crack, heavy chest-punching thump, burst of gunpowder smoke hiss, cinematic game weapon, very punchy'),
 'petit': (6, .6, .4, -15.5, 'Black powder pistol shot fired point blank, sharp explosive snap with a punchy kick and a short powder hiss, cinematic game weapon'),
 'fusil': (5, 1.6, 1.5, -12.5, 'Powerful heavy sniper rifle shot fired point blank, whip-sharp supersonic crack, massive punch, rolling desert echo, cinematic game weapon'),
 'harpon': (5, .9, .8, -22, 'Crossbow string release, light wooden snap and a thin rope whizzing out, quiet mechanical weapon, no explosion, no gunpowder'),
 'canon': (4, 2.4, 2.4, -13, ''), 'effondrement': (4, 5, 5, -11, ''), 'racle': (4, 2, 1.8, -25, ''), 'alarme': (3, 2.4, 2.4, -14, ''), # chosen among the first trials
 'tour': (4, 1.9, 1.9, -15, 'Heavy fortress gun firing from a stone tower, deep blast with an iron clang of recoil'),
 'mortier': (5, 1.6, 2, -11, 'Gigantic siege mortar firing, massive punchy sub-bass cannon boom with a violent sharp attack, ground shaking, huge iron barrel clang, heavy and brutal, one single blow'),
 'bombe': (6, 3.2, 3, -10.5, 'Enormous heavy artillery shell explosion very close, devastating blast with crushing sub bass, violent sharp attack, earth and rocks thrown up then raining down'),
 'colosse': (4, 3.6, 3.4, -10.5, 'Enormous double naval cannon broadside, earth-shaking blast, bones and chains rattling after'),
 'flammes': (4, 1.4, 1.3, -19, 'Flamethrower burst, roaring whoosh of fire with sizzling salt'),
 'corne': (4, 2, 2, -15, 'Monstrous brass war horn blast, deep foghorn with a shock wave of air'),
 'masse': (4, 1, .9, -16, 'Heavy spiked iron mace swung through the air and smashing into armour'),
 'chair': (6, .6, .4, -20, 'Musket ball smashing into a body, hard punchy thud with wet crunch, gory, cinematic game impact'),
 'metal': (6, .8, .6, -20, 'Musket ball slamming into thick iron armour, hard punchy clang with a ricochet ping, cinematic game impact'),
 'pierre': (6, 1, .9, -22, 'Bullet hitting an old stone wall, chips and dust falling'),
 'obus': (6, 2, 1.8, -12, 'Cannonball explosion point blank, violent instant blast, deep punchy boom, dirt and shrapnel flying, cinematic game explosion'),
 'mort': (6, 1, .9, -21, 'Man killed in battle, short hoarse groan then a body falling on sand'),
 'epave': (5, 3, 2.8, -14, 'Old steam war vehicle exploding, boiler bursting, iron plates and gears crashing down'),
 'geant': (3, 4.5, 4.3, -10.5, 'Colossal giant made of bones and ship wreck collapsing, slow heavy impacts, bones clattering'),
 'depot': (4, 1.6, 1.5, -21, 'Loud heavy load of coarse gravel-like salt crashing down a metal chute into a wooden bin'),
 'butin': (4, 1.8, 1.6, -18, 'Old wooden treasure chest creaking open with a rattle of gold coins'),
 'pose': (4, 1.6, 1.5, -16, 'Massive wooden and iron building frame dropped on the ground, heavy thud, chains rattling'),
 'bati': (3, 2.4, 2.4, -17, 'Three hammer blows on an anvil then a small brass ship bell ring, construction finished'),
 'recrue': (4, 1.2, 1.1, -20, 'Boots stamping to attention on a wooden deck with a rattle of weapons'),
 'soin': (3, 1.4, 1.3, -25, 'Soft gentle healing sound, glass vial uncorked, bubbling liquid, a warm chime'),
 'phare': (3, 3.2, 3.2, -16, 'Ancient lighthouse lamp igniting, whoosh of flame and a deep resonant bell'),
 'panne': (3, 2.2, 2.2, -17, 'Old steam engine and electric dynamo winding down and dying, power failure'),
 'pauvre': (4, 1, .9, -19, 'Empty wooden money box shaken with one single coin inside'),
 'rejeu': (3, 6.5, 6.3, -11.5, 'Ghostly tidal wave of the past rising then crashing, drowned bell tolling, whispering dead sailors, supernatural'),
 'gong': (3, 4.5, 4.3, -15, 'Large old ship bell struck once, long solemn resonance'),
 'brume': (3, 5, 4.9, -17, 'Distant foghorn over a dead sea at night, two low notes'),
 'sabre': (8, .9, .8, -14, 'Violent steel cutlass strike in a sword fight, fast blade whoosh then a hard bright metal clang with ringing steel, brutal, punchy, cinematic game combat'),
 'ui-click': (4, .5, .16, -26, 'Tiny soft wooden click of an antique drawer latch'),
 'ui-select': (4, .5, .3, -25, 'Small brass compass lid tap, tiny and warm'),
 'ui-order': (4, .6, .4, -23, 'Quill tapped firmly once on a wooden map table'),
 'ui-place': (3, 1, .8, -18, 'Heavy wooden game piece set down firmly on a table'),
 'ui-ready': (3, 1.6, 1.6, -18, 'Small brass ship bell, two quick clear strokes'),
 'ui-error': (3, .6, .4, -21, 'Dull muffled double knock on hollow wood, refusal'),
}
FILES = {'effondrement': 'chute'} # name in the game when it differs
OLD = {'canon': [f'bruit-canon-{i}' for i in (1, 2, 3, 4)], 'effondrement': [f'bruit-effondrement-{i}' for i in (1, 2, 3, 4)], 'racle': [f'bruit-racleuse-{i}' for i in (1, 2, 3, 4)], 'alarme': [f'bruit-alarme-{i}' for i in (1, 3, 4)]}
def takes(name): return [f'{ROOT}/docs/ecoute/{f}.mp3' for f in OLD[name]] if name in OLD else [f'{RAW}/{name}-{i + 1}.mp3' for i in range(FX[name][0])]
def ask(job):
    name, f = job; r = subprocess.run(['npx', '-y', '@elevenlabs/cli@latest', 'text-to-sound-effects', 'convert', '--text', FX[name][4] + END, '--duration-seconds', str(max(.5, FX[name][1])), '--prompt-influence', '0.6', '--model-id', 'eleven_text_to_sound_v3', '--output-format', 'mp3_44100_128', '-o', f + '.part'], capture_output=True, text=True)
    if r.returncode or not os.path.getsize(f + '.part'): return f'failed {name}: {(r.stdout + r.stderr)[-200:]}'
    os.replace(f + '.part', f); return None
SNAP = {'tromblon': .1, 'petit': .06, 'harpon': .09, 'fusil': .22, 'canon': .16, 'mortier': .24, 'bombe': .32, 'tour': .16, 'colosse': .3, 'obus': .17, 'sabre': .2, 'chair': .08, 'metal': .1, 'pierre': .1, 'masse': .15, 'epave': .4} # starts on the blow itself; seconds of decay: long tails pile up in a battle and drown the next blow
# What makes a blow land: a crack of a few ms, a short fall in the chest that small speakers still render, brightness, saturation
BLOW = {'tromblon': (.8, .55, .5, 2.2), 'petit': (.7, .35, .6, 2), 'fusil': (1, .5, .7, 2.2), 'canon': (.7, .5, .8, 2.2), 'tour': (.7, .6, .4, 2.2), 'colosse': (.8, .7, .6, 2.4), 'mortier': (.6, 0, .8, 1.4), 'harpon': (.3, .25, 0, 1.4),
        'sabre': (.35, .2, .9, 1.8), 'masse': (.5, .5, .4, 2), 'chair': (.3, .3, .5, 1.8), 'metal': (.6, .2, .9, 1.8), 'pierre': (.5, .3, .4, 1.8), 'obus': (.8, .3, 1, 2), 'bombe': (.8, 0, 1, 1.5), 'epave': (.7, .5, .5, 2), 'effondrement': (.4, .5, .3, 1.6)}
def blow(x, name, seed):
    crack, chest, bright, drive = BLOW[name]; r = np.random.default_rng(seed); t = np.arange(len(x)) / SR; x = x / np.abs(x).max(); high = x - np.convolve(x, np.ones(16) / 16, 'same'); x = x + bright * 1.6 * high
    n = r.normal(0, 1, len(x)); n -= np.convolve(n, np.ones(12) / 12, 'same'); x += crack * n * .5 * (np.exp(-t / .0025) + .22 * np.exp(-t / .022))
    f0, f1 = (150, 58) if name not in ('petit', 'harpon', 'chair', 'metal', 'sabre') else (240, 105); x += chest * np.sin(2 * np.pi * (f1 * t + (f0 - f1) * .03 * (1 - np.exp(-t / .03)))) * np.exp(-t / .075) * np.minimum(1, t / .0015)
    cut = 45 if name in ('canon', 'tour', 'colosse', 'mortier', 'obus', 'bombe', 'epave', 'effondrement') else 85; F = np.fft.rfftfreq(2 * len(x), 1 / SR); x = np.fft.irfft(np.fft.rfft(x, 2 * len(x)) / np.sqrt(1 + (cut / np.maximum(F, 1)) ** 6))[:len(x)] # what no speaker plays only pushes the rest down
    return np.tanh(drive * x / np.abs(x).max() * 1.15)
def load(f, longest, name=''):
    x = np.frombuffer(subprocess.run(['ffmpeg', '-loglevel', 'error', '-i', f, '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True).stdout, 'f4').astype(float)
    top = np.abs(x).max() + 1e-9; loud = np.flatnonzero(np.abs(x) > top * .03); first = np.flatnonzero(np.abs(x) > top * (.5 if name == 'fusil' else .22))[0] - 260 if name in SNAP else loud[0] - 90; x = x[max(0, first):loud[-1] + 900][:int(longest * SR)].copy() # an effect must answer at once
    if SNAP.get(name): k = min(int(np.argmax(np.abs(x))), int(.12 * SR)) + int(.03 * SR); x[k:] *= np.exp(-np.arange(len(x[k:])) / SR / SNAP[name])
    if name in ('mortier', 'bombe'): # weight: a cannon played lower, a falling sub, then saturation so that small speakers feel it too
        k = 1 + (sum(map(ord, os.path.basename(f))) % 4); c = np.frombuffer(subprocess.run(['ffmpeg', '-loglevel', 'error', '-i', f'{ROOT}/docs/ecoute/bruit-canon-{k}.mp3', '-ac', '1', '-ar', str(int(SR * (1.45 if name == 'mortier' else 1.4))), '-f', 'f32le', '-'], capture_output=True, check=True).stdout, 'f4').astype(float)
        c = c[max(0, np.flatnonzero(np.abs(c) > np.abs(c).max() * .22)[0] - 260):]; x = x / np.abs(x).max(); y = np.zeros(int(longest * SR)); m = min(len(x), len(y)); y[:m] += x[:m]; m = min(len(c), len(y)); y[:m] += .9 * c[:m] / np.abs(c).max()
        t = np.arange(len(y)) / SR; y += (.35 if name == 'bombe' else .5) * np.sin(2 * np.pi * (34 * t + 55 * .16 * (1 - np.exp(-t / .16)))) * np.exp(-t / (.45 if name == 'bombe' else .3)) * np.minimum(1, t / .004); x = np.tanh(1.7 * y)
    if name in BLOW: x = blow(x, name, sum(map(ord, os.path.basename(f))))
    n = min(len(x) // 4, int(.12 * SR)); x[-n:] *= np.linspace(1, 0, n) ** 2; x[:40] *= np.linspace(0, 1, 40)
    e = np.convolve(x * x, np.ones(SR // 10) / (SR // 10), 'full').max() ** .5; return np.clip(x * min(.25 / (e + 1e-9), .89 / (np.abs(x).max() + 1e-9)), -1, 1)
def pack():
    sync = np.zeros(int(.7 * SR)); sync[int(.2 * SR)] = .9; parts, at, table = [sync], len(sync), {} # the lone click lets the game cancel the encoder's delay: nothing else may sound in the first .35 s, where the game looks for it
    gap = np.zeros(int(.06 * SR))
    for name, (_, _, longest, _, _) in FX.items():
        have = [f for f in takes(name) if os.path.exists(f)]
        for f in have: x = load(f, longest, name); table.setdefault(FILES.get(name, name), []).append([round((at - .2 * SR) / SR, 5), round(len(x) / SR, 4)]); parts += [x, gap]; at += len(x) + len(gap)
    w = f'{ROOT}/captures/bruits.wav'; os.makedirs(os.path.dirname(w), exist_ok=True)
    with wave.open(w, 'wb') as h: h.setnchannels(1); h.setsampwidth(2); h.setframerate(SR); h.writeframes((np.concatenate(parts) * 32767).astype('<i2').tobytes())
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', w, '-c:a', 'aac', '-b:a', '96k', '-movflags', '+faststart', f'{ROOT}/public/audio/bruits.m4a'], check=True)
    json.dump(table, open(f'{ROOT}/src/audio/bruits.json', 'w'), separators=(',', ':')); print({k: len(v) for k, v in table.items()}, round(at / SR), 's', os.path.getsize(f'{ROOT}/public/audio/bruits.m4a') // 1024, 'kB')
if __name__ == '__main__':
    os.makedirs(RAW, exist_ok=True)
    if sys.argv[1] == 'pack': pack()
    else:
        jobs = [(n, f) for n in (sys.argv[2:] or FX) if n not in OLD for f in takes(n) if not os.path.exists(f)]; print(len(jobs), 'takes,', round(sum(1.7 * FX[n][1] for n, _ in jobs)), 'credits', flush=True)
        with ThreadPoolExecutor(4) as p: print(*[r for r in p.map(ask, jobs) if r] or ['done'], sep='\n')
