"""Trims and packs baked sprites into WebP atlases for the browser. Usage: atlas.py (from the project root)"""
import glob, json, os
from PIL import Image
SRC, OUT = 'captures/bake', 'public/sprites'; os.makedirs(OUT, exist_ok=True); index = {}
for d in sorted(glob.glob(SRC + '/*/')):
    name = os.path.basename(d[:-1]); items = []
    for f in sorted(glob.glob(d + '*.png')):
        im = Image.open(f).convert('RGBA'); alpha = im.getchannel('A').point(lambda v: 0 if v < 14 else v if v > 60 else int((v - 14) * 60 / 46)); im.putalpha(alpha); box = alpha.getbbox() or (0, 0, 1, 1)
        items.append((os.path.basename(f)[:-4], im.crop(box), box, im.width))
    area = sum((i.width + 2) * (i.height + 2) for _, i, _, _ in items); W = min(4096, max(max(i.width for _, i, _, _ in items) + 2, int(area ** .5 * 1.08))); x = y = row = 0; pos = []
    for k in sorted(range(len(items)), key=lambda k: -items[k][1].height):
        im = items[k][1]
        if x + im.width + 2 > W: x, y, row = 0, y + row, 0
        pos.append((k, x + 1, y + 1)); x += im.width + 2; row = max(row, im.height + 2)
    sheet = Image.new('RGBA', (W, y + row)); frames = {}
    for k, px, py in pos:
        n, im, box, size = items[k]; sheet.paste(im, (px, py)); frames[n] = [px, py, im.width, im.height, box[0], box[1]]
    sheet.save(f'{OUT}/{name}.webp', quality=88, method=4); index[name] = {'size': items[0][3], 'frames': frames}
if os.path.exists('captures/plate.png'): Image.open('captures/plate.png').convert('RGB').save(f'{OUT}/plate.webp', quality=88)
json.dump(index, open(f'{OUT}/sprites.json', 'w'), separators=(',', ':'))
print(len(index), 'atlases', sum(os.path.getsize(f) for f in glob.glob(OUT + '/*')) // 1024, 'KB')
