"""Blind trial: mixes our frames with reference frames under random letters.
Usage: gauntlet.py ROUND OUR_IMAGE...   -> prints the folder for the judge; the key is kept elsewhere."""
import json, os, random, sys
from PIL import Image
CURATED = ['act-of-aggression-2', 'act-of-aggression-4', 'age-of-empires-iv-2', 'age-of-empires-iv-3', 'age-of-mythology-retold-1', 'company-of-heroes-3-2', 'iron-harvest-0', 'northgard-3',
           'stormgate-5', 'stormgate-3', 'tempest-rising-2', 'tempest-rising-3', 'tempest-rising-4', 'they-are-billions-2', 'they-are-billions-0', 'warhammer-40-000-dawn-of-war-iii-1',
           'warhammer-40-000-dawn-of-war-iii-3', 'command-conquer-remastered-collection-4', 'age-of-empires-ii-definitive-edition-3']
rnd, ours = sys.argv[1], sys.argv[2:]
r = random.Random('trial' + rnd); refs = [f'references/{n}.jpg' for n in r.sample(CURATED, 6)]
items = [(p, True) for p in ours] + [(p, False) for p in refs]; r.shuffle(items)
base = os.environ.get('TRIALS', 'captures/trials'); out = f'{base}/set-{rnd}'; os.makedirs(out, exist_ok=True); os.makedirs(base + '-keys', exist_ok=True); key = {}
for letter, (p, mine) in zip('ABCDEFGHIJ', items):
    im = Image.open(p).convert('RGB'); w, h = im.size; cw, ch = (w * .88, w * .88 * 9 / 16) if w * 9 / 16 <= h else (h * .88 * 16 / 9, h * .88)
    x, y = (w - cw) / 2, (h - ch) / 2; im.crop((int(x), int(y), int(x + cw), int(y + ch))).resize((1280, 720), Image.LANCZOS).save(f'{out}/{letter}.jpg', quality=92)
    key[letter] = ('OURS ' if mine else '') + p
json.dump(key, open(f'{base}-keys/{rnd}.json', 'w'), indent=1); print(out, sorted(os.listdir(out)))
