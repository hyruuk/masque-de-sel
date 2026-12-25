"""Fetches store screenshots of landmark RTS games as a private, local quality yardstick (git-ignored).
Used to judge rendering quality only: nothing here is copied into the game or published."""
import json, os, re, sys, urllib.parse, urllib.request
from concurrent.futures import ThreadPoolExecutor
GAMES = ['Company of Heroes 3', 'Age of Empires IV', 'Age of Mythology: Retold', 'Tempest Rising', 'Iron Harvest', 'Northgard', 'They Are Billions',
         'Stormgate', 'Command & Conquer Remastered Collection', 'Warhammer 40,000: Dawn of War III', 'Homeworld: Deserts of Kharak', 'Supreme Commander: Forged Alliance',
         'Age of Empires II: Definitive Edition', 'Diplomacy is Not an Option', 'Halo Wars: Definitive Edition', 'Act of Aggression']
OUT = 'references'
def get(u):
    return urllib.request.urlopen(urllib.request.Request(u, headers={'User-Agent': 'Mozilla/5.0'}), timeout=25).read()
def one(name):
    try:
        hits = json.loads(get('https://store.steampowered.com/api/storesearch/?cc=US&l=english&term=' + urllib.parse.quote(name)))['items']
        if not hits: return name, None, 0
        app = hits[0]; d = json.loads(get(f"https://store.steampowered.com/api/appdetails?appids={app['id']}&l=english"))[str(app['id'])]['data']
        slug = re.sub(r'\W+', '-', name.lower()).strip('-'); n = 0
        for k, s in enumerate(d.get('screenshots', [])[:6]):
            open(f'{OUT}/{slug}-{k}.jpg', 'wb').write(get(s['path_full'])); n += 1
        return name, app['name'], n
    except Exception as e:
        return name, repr(e)[:90], 0
os.makedirs(OUT, exist_ok=True)
with ThreadPoolExecutor(5) as p:
    for r in p.map(one, GAMES): print(r)
