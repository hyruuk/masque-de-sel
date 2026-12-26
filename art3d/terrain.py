"""Renders the ground of a map from its JSON, and the neutral props (salt, lighthouse, lootable wreck).
Usage: python3 seabed.py MAP, then python3 terrain.py sheets MAP [BLOCKS | x0 y0 x1 y1]   (paints the ground, no Blender: see groundpaint.py), then
  blender -b --factory-startup -P terrain.py -- ground MAP OUTDIR SAMPLES [BLOCKS | x0 y0 x1 y1 [SCALE]]   crop in cells, SCALE in percent
  A block is ROW.COLUMN, one row of tiles by five; `python3 terrain.py blocks MAP` lists those of a map.
  blender -b --factory-startup -P terrain.py -- props OUTDIR SAMPLES [NAME...]
A stand-in without Blender, for a layout that has just changed: python3 terrain.py quick MAP
Then: python3 terrain.py tiles MAP   checks that every block is there, then cuts OUTDIR/<map>-bloc-*.png into public/sprites/<map>/<column>-<row>.webp
Same camera and sun as bake.py: 62 px per unit, 50 degrees."""
import sys, os, math, random, json, glob
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(HERE); sys.path.insert(0, HERE)
K = math.sin(math.radians(50)); PPU = 62; MARGIN = 32; SEA = -.32; WEIGHT = 1.9e5; WIDE = 5120  # bytes for one tile; width of a block, px

def blocks(w, h): return [f'{r}.{c}' for r in range(math.ceil(round(h * PPU * K) / 1024)) for c in range(math.ceil(w * PPU / WIDE))]
def frame(w, h, block):
    """Picture of a block in px of the whole map, margins included: x0, y0, width, height."""
    r, c = map(int, block.split('.')); x0 = max(0, WIDE * c - MARGIN); return x0, 1024 * r - MARGIN, min(w * PPU, WIDE * (c + 1) + MARGIN) - x0, 1024 + 2 * MARGIN

def box_of(w, h, *crop):
    """Cells to paint for a picture: the frame, what leans into it from the south, what throws its shadow from the west."""
    W, H = w * PPU, round(h * PPU * K)
    if len(crop) == 1: x, y, a, b = frame(w, h, crop[0]); px = (x, y, x + a, y + b)
    else: px = [float(v) * PPU * (K if i % 2 else 1) for i, v in enumerate(crop[:4])]
    x0, y0, x1, y1 = px[0] / PPU - 3.5, px[1] / PPU / K - 1, px[2] / PPU + 1, px[3] / PPU / K + 3.2; return [math.floor(max(-4.5, x0)), math.floor(max(-4.5, y0)), math.ceil(min(w + 4, x1)), math.ceil(min(h + 4, y1))]

if __name__ == '__main__' and len(sys.argv) > 1 and sys.argv[1] == 'sheets':
    import groundpaint; id, crop = sys.argv[2], sys.argv[3:]; m = json.load(open(f'{ROOT}/maps/{id}.json')); n = blocks(m['w'], m['h'])
    for c in ([crop[:4]] if len(crop) > 1 else [[k] for k in (crop[0].split(',') if crop else n)]):
        b = box_of(m['w'], m['h'], *c); groundpaint.sheet(id, b, f"{ROOT}/captures/sol/{id}-sheet-{c[0] if len(c) == 1 else 'essai'}.npz"); print('painted', id, *c, 'cells', b, flush=True)
    sys.exit()

def swap(id, full):
    """Cuts the picture of a map into tiles, as good as the weight allows, and puts the new set in place of the old one in one move."""
    import shutil, io; from PIL import Image; from concurrent.futures import ThreadPoolExecutor
    W, H = full.size; spots = [(x, y) for y in range(0, H, 1024) for x in range(0, W, 1024)]; cut = lambda p: full.crop((*p, min(W, p[0] + 1024), min(H, p[1] + 1024)))
    def press(p, q, m=4): b = io.BytesIO(); cut(p).save(b, 'webp', quality=q, method=m); return b.getvalue()
    for q in (93, 90, 87, 84, 81, 78, 75, 72, 68):
        with ThreadPoolExecutor(8) as ex: size = sum(map(len, ex.map(lambda p: press(p, q), spots[::3]))) * len(spots) / len(spots[::3])
        if size < WEIGHT * W * H / 1024 ** 2: break
    out = f'{ROOT}/public/sprites/{id}'; new = f'{ROOT}/captures/sol/{id}-tiles'; shutil.rmtree(new, True); os.makedirs(new)
    with ThreadPoolExecutor(8) as ex:
        for (x, y), b in zip(spots, ex.map(lambda p: press(p, q, 6), spots)): open(f'{new}/{x // 1024}-{y // 1024}.webp', 'wb').write(b)
    full.resize((W // 8, H // 8), Image.LANCZOS).save(f'{new}/mini.webp', quality=86); full.resize((W // 3, H // 3), Image.LANCZOS).save(f'{ROOT}/captures/sol-{id}.png')
    old = f'{ROOT}/captures/sol/{id}-tiles-old'; shutil.rmtree(old, True)
    if os.path.exists(out): os.rename(out, old)
    os.rename(new, out); print(id, full.size, 'quality', q, sum(os.path.getsize(f) for f in glob.glob(out + '/*')) // 1024, 'KB', flush=True)

if __name__ == '__main__' and len(sys.argv) > 1 and sys.argv[1] in ('tiles', 'quick'):
    from PIL import Image; Image.MAX_IMAGE_PIXELS = None
    for id in sys.argv[2:]:
        m = json.load(open(f'{ROOT}/maps/{id}.json')); W, H = m['w'] * PPU, round(m['h'] * PPU * K); full = Image.new('RGB', (W, H))
        if sys.argv[1] == 'quick':
            import groundpaint; groundpaint.T = 26  # samples per cell: seven times faster than the real sheets
            for y in range(0, m['h'], 12): full.paste(groundpaint.daylight(id, 0, y, m['w'], min(m['h'], y + 12)), (0, round(y * PPU * K)))
        else:
            names = blocks(m['w'], m['h']); files = [f'{ROOT}/captures/sol/{id}-bloc-{k}.png' for k in names]
            if not all(map(os.path.exists, files)): sys.exit(f'{id}: blocks missing')
            for k, f in zip(names, files): x, y, _, _ = frame(m['w'], m['h'], k); r, c = map(int, k.split('.')); left = WIDE * c - x; full.paste(Image.open(f).convert('RGB').crop((left, MARGIN, left + min(WIDE, W - WIDE * c), 1024 + MARGIN)), (WIDE * c, 1024 * r))
        swap(id, full)
    sys.exit()

if __name__ == '__main__' and len(sys.argv) > 2 and sys.argv[1] == 'blocks': m = json.load(open(f'{ROOT}/maps/{sys.argv[2]}.json')); print(*blocks(m['w'], m['h'])); sys.exit()

import bpy, bmesh
import numpy as np
from mathutils import Vector
from kit import *
import kit
from mathutils import Matrix, Euler

ARG = sys.argv[sys.argv.index('--') + 1:]
PAL = {
    'estran': dict(low='#6f5a4e', high='#ad957f', hue='#7d5747', alt='#8f6f63', drift='#cbb8a4', soil0='#32241f', soil1='#70533f', pan='#d8cbbd', rock0='#35222a', rock1='#9a6a58', strata='#c9a48c', brine0='#1a0408', brine1='#5a101a', damp='#4a2a24', crust='#e8d8c8', coral=(('#b98d7c', '#ecd9c8'), ('#6b3f4c', '#b98a86'), ('#c9b7a2', '#f2e6d6')), reef=('#7a5a50', '#d9c4b0'), stone=('#5b4244', '#a58673'), living=(('#8e6c5c', '#d8b8a0'), ('#8a7a4c', '#d8c690'), ('#7a6a7c', '#c4b2be'), ('#c9b4a0', '#f4e8da')), weed=(('#4a4528', '#8a7c48'), ('#5c3a22', '#9a6a40'), ('#33301f', '#6a6238')), glow=None),
    'recif': dict(low='#5c6160', high='#a3a08f', hue='#5a6a68', alt='#7d8078', drift='#cfcab6', soil0='#262a2b', soil1='#5d5a4c', pan='#dcd8c8', rock0='#17222a', rock1='#4f6a6c', strata='#8fa79c', brine0='#021a1e', brine1='#0c5a5c', damp='#25403f', crust='#e6eadc', coral=(('#3a2f3c', '#8d7a86'), ('#1f4a4e', '#7ab5ac'), ('#b46a5c', '#f0c0a8')), reef=('#2b3138', '#8a9c98'), stone=('#3b474a', '#93a09a'), living=(('#c0604c', '#f2b49a'), ('#b2935a', '#ead9a4'), ('#3c7c78', '#9cd4c4'), ('#9a5a7c', '#dcaac0')), weed=(('#4c5a2c', '#94a050'), ('#6a5a2c', '#b09850'), ('#2c4030', '#64805a')), glow=None),
    'naufrage': dict(low='#3d3650', high='#7d7390', hue='#4a3a5e', alt='#5a5478', drift='#a79fba', soil0='#1c1826', soil1='#463c52', pan='#b9b3cc', rock0='#191426', rock1='#5d4f78', strata='#8b7fae', brine0='#03101c', brine1='#0a3f55', damp='#221c38', crust='#cfd0e6', coral=(('#51406e', '#a894c8'), ('#2b2447', '#6f7fb0'), ('#8a7a98', '#d8cce8')), reef=('#332a48', '#8d80ac'), stone=('#352d48', '#8478a0'), living=(('#6a4a98', '#bca4e4'), ('#2f6478', '#84c4cc'), ('#8a4470', '#d490b4'), ('#9088b0', '#e0dcf4')), weed=(('#2a3440', '#5a7484'), ('#3a2a48', '#74608c'), ('#1e2a30', '#46646a')), glow='#3df0d8'),
}


def light(sc):
    sun = bpy.data.lights.new('sun', 'SUN'); sun.energy = 5.4; sun.angle = .025; sun.color = (1, .74, .5)
    so = bpy.data.objects.new('sun', sun); sc.collection.objects.link(so); so.rotation_euler = Vector((.78, .36, -.72)).to_track_quat('-Z', 'Y').to_euler()
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; bg = next(x for x in w.node_tree.nodes if x.type == 'BACKGROUND'); bg.inputs[0].default_value = (.34, .33, .58, 1); bg.inputs[1].default_value = 1.3
    cam = bpy.data.cameras.new('c'); cam.type = 'ORTHO'; cam.clip_end = 400; co = bpy.data.objects.new('c', cam); sc.collection.objects.link(co); sc.camera = co
    sc.render.engine = 'CYCLES'; sc.cycles.use_denoising = True; sc.cycles.max_bounces = 3
    sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'AgX - High Contrast'; sc.view_settings.exposure = 0
    sc.render.image_settings.file_format = 'PNG'; return co

def aim(co, x, y, z, span):
    e = math.radians(50); d = Vector((0, -math.cos(e), math.sin(e))); co.location = Vector((x, y, z)) + d * 120; co.rotation_euler = (-d).to_track_quat('-Z', 'Y').to_euler(); co.data.ortho_scale = span


# ---- ground ------------------------------------------------------------------

class Ground:
    def __init__(self, id, *crop):
        self.id = id; self.map = json.load(open(f'{ROOT}/maps/{id}.json')); self.w, self.h = self.map['w'], self.map['h']; self.f = dict(np.load(f'{ROOT}/captures/sol/{id}.npz')); self.pal = PAL[id]
        self.res = 16; self.pad = 5; self.rng = random.Random(sum(map(ord, id))); self.s = dict(np.load(f"{ROOT}/captures/sol/{id}-sheet-{crop[0] if len(crop) == 1 else 'essai'}.npz")); self.box = [float(v) for v in self.s['box']]; self.T = round(self.s['z'].shape[1] / (self.box[2] - self.box[0]))
    def sample(self, a, u, v):
        u, v = min(max(u, 0), a.shape[1] - 1.001), min(max(v, 0), a.shape[0] - 1.001); i, j = int(u), int(v); p, q = u - i, v - j
        return float((a[j, i] * (1 - p) + a[j, i + 1] * p) * (1 - q) + (a[j + 1, i] * (1 - p) + a[j + 1, i + 1] * p) * q)
    def at(self, name, x, y): return self.sample(self.f[name], (x + self.w / 2 + self.pad) * self.res - .5, (self.h / 2 - y + self.pad) * self.res - .5)  # model space to a sample
    def seen(self, x, y, r=0.): cx, cy = x + self.w / 2, self.h / 2 - y; b = self.box; return b[0] - r <= cx <= b[2] + r and b[1] - r <= cy <= b[3] + r
    def z(self, x, y): return self.sample(self.s['z'], (x + self.w / 2 - self.box[0]) * self.T - .5, (self.h / 2 - y - self.box[1]) * self.T - .5) if self.seen(x, y) else self.at('height', x, y)
    def model(self, cx, cy): return cx - self.w / 2, self.h / 2 - cy

    def grid(self, name, z, step, mat, keep=None):
        """A sheet of the painted window as a mesh, one vertex every `step` samples."""
        z = z[step // 2::step, step // 2::step]; ny, nx = z.shape; X = (np.arange(nx) * step + step // 2 + .5) / self.T + self.box[0] - self.w / 2; Y = self.h / 2 - self.box[1] - (np.arange(ny) * step + step // 2 + .5) / self.T
        co = np.empty((ny, nx, 3), np.float32); co[..., 0] = X[None]; co[..., 1] = Y[:, None]; co[..., 2] = z
        i = np.arange(ny - 1)[:, None] * nx + np.arange(nx - 1)[None]; i = i.ravel() if keep is None else i[keep[step // 2::step, step // 2::step][:-1, :-1]]
        if not len(i): return
        q = np.stack([i, i + nx, i + nx + 1, i + 1], 1).astype(np.int32); me = bpy.data.meshes.new(name); me.vertices.add(nx * ny); me.vertices.foreach_set('co', co.ravel()); me.loops.add(q.size); me.loops.foreach_set('vertex_index', q.ravel())
        me.polygons.add(len(q)); me.polygons.foreach_set('loop_start', np.arange(0, q.size, 4, dtype=np.int32)); me.polygons.foreach_set('use_smooth', np.ones(len(q), bool)); me.update(calc_edges=True); o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); me.materials.append(mat)

    def picture(self, n, name, *planes):
        """Four planes of the window as an image looked up by position."""
        h, w = planes[0].shape; px = np.ones((h, w, 4), np.float32)
        for k, a in enumerate(planes): px[..., k] = a[::-1]
        im = bpy.data.images.new(name, w, h, alpha=True, float_buffer=True); im.colorspace_settings.name = 'Non-Color'; im.alpha_mode = 'CHANNEL_PACKED'; im.pixels.foreach_set(px.ravel()); im.update()
        if not hasattr(n, 'uv'):
            g = n.new('ShaderNodeNewGeometry').outputs['Position']; m = n.new('ShaderNodeVectorMath', operation='MULTIPLY_ADD'); n.link(g, m.inputs[0]); b = self.box; sx, sy = 1 / (b[2] - b[0]), 1 / (b[3] - b[1]); m.inputs[1].default_value = (sx, sy, 0); m.inputs[2].default_value = ((self.w / 2 - b[0]) * sx, (b[3] - self.h / 2) * sy, 0); n.uv = m.outputs[0]; n.pos = g
        t = n.new('ShaderNodeTexImage', interpolation='Cubic', extension='EXTEND'); t.image = im; n.link(n.uv, t.inputs[0]); s = n.new('ShaderNodeSeparateColor'); n.link(t.outputs[0], s.inputs[0]); return t.outputs[0], [*s.outputs, t.outputs[1]]

    def soil(self):
        """The painted sheet on open ground; on the reefs, beds of stone that follow the height."""
        P = {k: c4(v) for k, v in self.pal.items() if isinstance(v, str)}; S = self.s; z = S['z']; low = S['low']
        m = bpy.data.materials.new('ground'); m.use_nodes = True; n = N(m); b = next(x for x in m.node_tree.nodes if x.type == 'BSDF_PRINCIPLED'); c = S['col']; col, (_, _, _, rough) = self.picture(n, 'colour', c[..., 0], c[..., 1], c[..., 2], S['rough']); _, (res, glo, rockm, _) = self.picture(n, 'relief', z - low, S['glow'], S['rockm']); co = n.pos
        mul, add, inv = (lambda a, c: n.math('MULTIPLY', a, c)), (lambda a, c: n.math('ADD', a, c)), (lambda a: n.math('SUBTRACT', 1.0, a)); geo = n.new('ShaderNodeNewGeometry'); nor, sep = n.new('ShaderNodeSeparateXYZ'), n.new('ShaderNodeSeparateXYZ'); n.link(geo.outputs['Normal'], nor.inputs[0]); n.link(co, sep.inputs[0])
        big, mid, fine = n.noise(co, .35, 4), n.noise(co, 1.6, 7, .65), n.noise(co, 8, 7, .7); wz = add(add(sep.outputs[2], mul(mid, .34)), mul(big, .5))
        def bed(scale, seed): t = n.new('ShaderNodeTexNoise', noise_dimensions='1D'); n.put(t.inputs['W'], add(wz, seed)); t.inputs['Scale'].default_value = scale; t.inputs['Detail'].default_value = 3; return t.outputs[0]
        b1, b2 = bed(2.6, 3.), bed(8.5, 17.); steep = inv(n.ramp(nor.outputs[2], .5, .86))
        rc = n.mix(n.ramp(b1, .36, .62), P['rock0'], P['rock1']); rc = n.mix(mul(n.ramp(b2, .55, .68), .60), rc, P['strata']); rc = n.mix(mul(n.ramp(b2, .46, .34), .55), rc, P['rock0']); rc = n.mix(mul(n.ramp(mid, .5, .72), .35), rc, P['hue'])
        rc = n.mix(mul(n.ramp(fine, .52, .72), .30), rc, P['strata']); top = n.mix(n.ramp(mid, .35, .65), P['hue'], P['low']); top = n.mix(mul(n.ramp(add(fine, mul(mid, .5)), .74, .98), .55), top, P['drift']); rk = n.mix(steep, top, rc)
        drip = mul(n.ramp(n.noise(co, 2.6, 3), .56, .70), steep); rk = n.mix(mul(drip, .35), rk, P['crust']); on = n.ramp(add(rockm, mul(n.math('SUBTRACT', mid, .5), .5)), .30, .62); c1 = n.mix(on, col, rk)
        ao = n.new('ShaderNodeAmbientOcclusion', samples=5); ao.inputs['Distance'].default_value = 1.1; c1 = n.mix(mul(inv(n.ramp(ao.outputs['AO'], .30, .97)), .62), c1, P['rock0']); n.put(b.inputs['Base Color'], c1); n.put(b.inputs['Roughness'], n.mix(on, rough, (.86, .86, .86, 1)))
        hgt = add(mul(res, inv(on)), mul(on, add(add(mul(mid, .10), mul(fine, .05)), mul(mul(b2, steep), .09)))); bp = n.new('ShaderNodeBump'); bp.inputs['Strength'].default_value = 1; bp.inputs['Distance'].default_value = 1.; n.link(hgt, bp.inputs['Height']); n.link(bp.outputs[0], b.inputs['Normal'])
        if self.pal['glow']: n.put(b.inputs['Emission Color'], c4(self.pal['glow'])); n.put(b.inputs['Emission Strength'], mul(mul(glo, inv(on)), .75))
        return m

    def brine(self):
        S = self.s
        if not S['sea'].any(): return
        w = bpy.data.materials.new('sea'); w.use_nodes = True; n = N(w); b = next(x for x in w.node_tree.nodes if x.type == 'BSDF_PRINCIPLED'); c = S['wcol']; col, (_, _, _, ro) = self.picture(n, 'brine', c[..., 0], c[..., 1], c[..., 2], S['wrough']); _, (h, g, _, _) = self.picture(n, 'swell', S['wH'], S['wglow'])
        n.put(b.inputs['Base Color'], col); n.put(b.inputs['Roughness'], ro); b.inputs['IOR'].default_value = 1.5; bp = n.new('ShaderNodeBump'); bp.inputs['Strength'].default_value = 1; bp.inputs['Distance'].default_value = 1.; n.link(n.math('ADD', h, n.math('MULTIPLY', n.noise(n.pos, 7, 3), .012)), bp.inputs['Height']); n.link(bp.outputs[0], b.inputs['Normal'])
        if self.pal['glow']: n.put(b.inputs['Emission Color'], c4(self.pal['glow'])); n.put(b.inputs['Emission Strength'], n.math('MULTIPLY', g, .40))
        self.grid('sea', np.full_like(S['z'], SEA), 4, w, S['sea'])

    # -- things lying on the ground --
    def inst(self, data, x, y, s, rot=None, dz=0., tilt=0.):
        r = self.rng; turn = (r.uniform(-tilt, tilt), r.uniform(-tilt, tilt), r.uniform(0, 6.28) if rot is None else rot)
        if not self.seen(x, y): return  # same dice for every block, so neighbours match
        o = bpy.data.objects.new('i', data); self.col.objects.link(o); o.scale = s if isinstance(s, tuple) else (s, s, s); o.rotation_euler = turn; o.location = (x, y, self.z(x, y) + dz); return o

    def species(self, kind, seed, mat):
        """Reef builders other than the ruffled heads: shelves, brains, organ pipes."""
        q = random.Random(seed); bm = bmesh.new()
        if kind == 'shelf':
            for lv in range(q.randint(2, 4)):
                R = q.uniform(.55, 1.) * (1 - .16 * lv); cx, cy, cz = q.gauss(0, .16), q.gauss(0, .16), .22 + .27 * lv; A, B = 44, 6; ph = q.uniform(0, 9); rows = []
                for i in range(B + 1):
                    t = i / B; rows.append([bm.verts.new((cx + math.cos(a) * R * t * (1 + .13 * math.sin(3 * a + ph) + .07 * math.sin(7 * a + 2 * ph) + .035 * math.sin(17 * a)), cy + math.sin(a) * R * t * (1 + .13 * math.sin(3 * a + ph) + .07 * math.sin(7 * a + 2 * ph) + .035 * math.sin(17 * a)), cz + .16 * t * t + .03 * t * math.sin(9 * a + ph))) for a in [2 * math.pi * k / A for k in range(A)]])
                for i in range(B):
                    for k in range(A): bm.faces.new((rows[i][k], rows[i][(k + 1) % A], rows[i + 1][(k + 1) % A], rows[i + 1][k]) if i else (rows[0][k], rows[1][(k + 1) % A], rows[1][k]))
                bmesh.ops.create_cone(bm, segments=9, radius1=.24, radius2=.10, depth=cz, matrix=Matrix.Translation((cx, cy, cz / 2)))
            return finish(bm, mat, (0, 0, -60), smooth=True, solid=.07)
        if kind == 'brain':
            for k in range(q.randint(2, 4)):
                R = q.uniform(.35, .8) * (1 if k == 0 else .6); c = Vector((q.gauss(0, .5), q.gauss(0, .5), 0)) if k else Vector(); v = bmesh.ops.create_icosphere(bm, subdivisions=5, radius=1)['verts']
                for p in v: d = p.co.normalized(); g = math.sin(9 * noise.noise(d * 2.1 + Vector((seed, k, 0))) + 5 * noise.noise(d * 4.2)); p.co = c + Vector((d.x, d.y, d.z * .78)) * R * (1 + .055 * g + .10 * noise.noise(d * 1.3 + Vector((k, seed, 0))))
            return finish(bm, mat, (0, 0, -60), smooth=True)
        for k in range(q.randint(16, 30)):  # pipes
            a, d = q.uniform(0, 6.28), .62 * q.random() ** .6; h, R = q.uniform(.45, 1.15) * (1.15 - d), q.uniform(.06, .115); lean = Vector((math.cos(a) * d * .35, math.sin(a) * d * .35, 1)).normalized(); at = Vector((math.cos(a) * d, math.sin(a) * d, -.1)); rot = Vector((0, 0, 1)).rotation_difference(lean).to_matrix().to_4x4(); last = None
            for rr, zz in ((R * .8, 0), (R * .85, h * .5), (R * 1.12, h), (R * .72, h), (R * .5, h - .16)):
                rg = [bm.verts.new(at + rot @ Vector((rr * math.cos(t), rr * math.sin(t), zz + .02 * math.sin(3 * t + k)))) for t in [2 * math.pi * j / 10 for j in range(10)]]
                if last: [bm.faces.new((last[j], last[(j + 1) % 10], rg[(j + 1) % 10], rg[j])) for j in range(10)]
                last = rg
            bm.faces.new(last)
        return finish(bm, mat, (0, 0, -60), smooth=True)

    def weed(self, seed, mat):
        """A plant of kelp left by the sea: straps thrown the way the water went, dried hard, edges curled."""
        q = random.Random(seed); bm = bmesh.new()
        for k in range(q.randint(6, 11)):
            L, W = q.uniform(1.1, 2.6), q.uniform(.035, .085); a = q.gauss(0, .26); p = Vector((q.gauss(0, .10), q.gauss(0, .16), .02)); ph = q.uniform(0, 9); M_ = 26; prev = None; lift = q.uniform(.01, .06)
            for i in range(M_ + 1):
                t = i / M_; a += q.gauss(0, .17); d = Vector((math.cos(a), math.sin(a), 0)); p = p + d * L / M_; wd = W * (min(1, t * 5 + .3) * (1 - t ** 5)) + .006; nr = Vector((-d.y, d.x, 0)); c = .5 + .5 * math.sin(t * 9 + ph); zz = .025 + lift * c * c + .006 * k; curl = .5 * wd * (.6 + .5 * math.sin(t * 23 + ph))
                row = [bm.verts.new(p + nr * wd * u + Vector((0, 0, zz + curl * abs(u) ** 2 + .018 * math.sin(t * 40 + 3 * u + ph)))) for u in (-1, -.5, 0, .5, 1)]
                if prev: [bm.faces.new((prev[j], prev[j + 1], row[j + 1], row[j])) for j in range(4)]
                prev = row
        return finish(bm, mat, (0, 0, -60), smooth=True, solid=.012)

    def flow(self, x, y):
        """Which way the last water ran here, from the depth of the beds and the shore."""
        e = .3; g = lambda n: (self.at(n, x + e, y) - self.at(n, x - e, y), self.at(n, x, y + e) - self.at(n, x, y - e)); gx, gy = g('cut') if self.at('cut', x, y) < 2 else g('b_out'); return math.atan2(gx, -gy)

    def scatter(self):
        r = self.rng; P = self.pal; self.col = bpy.data.collections.new('scatter'); bpy.context.scene.collection.children.link(self.col); kit._parent = None; hide = []; at = self.at; nz = lambda x, y, s, k: noise.noise(Vector((x * s, y * s, k)))
        def mat(name, c, bump=.9, vary=.5, salt=.35): return worn(name, c[0], 0, .9, c[1], .7, 0, salt, None, bump=bump, vary=vary, stain=P['rock0'])
        def proto(o): hide.append(o); return o.data
        cm = [mat(f'coral{k}', c) for k, c in enumerate(P['coral'])]; corals = [self.coral(random.Random(60 + k), k % 3 == 0, cm[k % 3]) for k in range(12)]
        stone, reef, reef2, reef3, crust = mat('reefstone', P['stone'], 1., .6, .6), mat('reefhead', P['reef'], 1.2, .7, .6), mat('reefhead2', P['coral'][1], 1.2, .6, .5), mat('reefhead3', P['coral'][0], 1.2, .7, .4), mat('crust', (P['crust'], '#fff6ea'), .9, .4, 0); extra = [mat(f'living{k}', c, 1., .6, .25) for k, c in enumerate(P['living'])]
        kinds = {'ruffle': [proto(rock(1.0, (0, 0, -60), (reef, reef2, reef, reef3)[k % 4], 300 + k, 1.25)) for k in range(8)]}
        for j, (kind, n) in enumerate((('shelf', 6), ('brain', 5), ('pipes', 6))): kinds[kind] = [proto(self.species(kind, 40 * j + k, extra[(j + k) % len(extra)])) for k in range(n)]
        stones = [proto(rock(.5, (0, 0, -60), stone, 20 + k, .75)) for k in range(8)]; crusts = [proto(rock(.2, (0, 0, -60), crust, 40 + k, .5)) for k in range(6)]; weeds = [proto(self.weed(700 + k, mat(f'weed{k % 3}', P['weed'][k % 3], .8, .7, .12))) for k in range(9)]
        planks = [proto(box((r.uniform(.3, .9), r.uniform(.07, .15), .05), (0, 0, -60), M('timber'), bevel=.005)) for _ in range(5)]; shards = [proto(plate([(0, 0), (r.uniform(.2, .45), .05), (r.uniform(.2, .4), .3), (.05, r.uniform(.15, .3))], .03, (0, 0, -60), M('iron'))) for _ in range(4)]
        dots = [proto(ball(.05, (0, 0, -60), glow('spore', P['glow'], 7), sub=2))] if P['glow'] else []; self.corals, self.stones, self.planks, self.shards, self.weeds = corals, stones, planks, shards, weeds
        X0, Y0 = self.w / 2 + 3, self.h / 2 + 3; U = lambda: (r.uniform(-X0, X0), r.uniform(-Y0, Y0)); area = self.w * self.h / 6144; inside = lambda x, y: abs(x) < self.w / 2 - .3 and abs(y) < self.h / 2 - .3; placed = []; ruins = [(*self.model(d['x'], d['y']), 1.9 * d['s']) for d in self.map['decor'] if d['type'] == 'ruine']
        # The reef: one builder rules each stretch, bare strata between. As big as the rock allows, so the view north stays open.
        for _ in range(int(9000 * area)):
            x, y = U(); d, no = at('r_in', x, y), at('north', x, y)
            if d < .28 or any(math.dist((x, y), q[:2]) < q[2] for q in ruins): continue
            s = min(d * .95 + .15, no * .62 + .12, 1.35) * r.uniform(.6, 1.05)
            if s < .3 or any((x - a) ** 2 + (y - b) ** 2 < (.74 * (s + c)) ** 2 for a, b, c in placed[-900:]): continue
            if nz(x, y, .19, 3) < -.10 + .10 * (d < .8): continue
            rule = nz(x, y, .13, 21) + .25 * nz(x, y, .9, 22); kind = 'shelf' if rule < -.17 else 'ruffle' if rule < .10 else 'pipes' if rule < .20 else 'brain'
            placed.append((x, y, s)); self.inst(r.choice(kinds[kind]), x, y, (s, s, s * r.uniform(.75, 1.05)), dz=-.05 * s, tilt=.12)
        for _ in range(int(4200 * area)):  # thickets on the rock and spilling from its foot
            x, y = U(); d, out = at('r_in', x, y), at('r_out', x, y)
            if d <= 0 and (out > .75 or r.random() > .5 * math.exp(-out * 2.5)) or at('b_in', x, y) > 0 or at('road', x, y) > .5 or nz(x, y, .3, 9) < .02: continue
            s = r.uniform(.4, 1.0) * (1 if d > .4 else .6); s = min(s, .35 + .8 * at('north', x, y)) if d > 0 else s; self.inst(r.choice(corals), x, y, (s, s, s * r.uniform(.7, 1.05)))
        for _ in range(int(9000 * area)):  # scree: big blocks against the wall, crumbs further out, fans under the gullies
            x, y = U(); out = at('r_out', x, y)
            if 0 < out < 1.5 and r.random() < math.exp(-out * 2.4) * (1.1 if nz(x, y, .5, 12) > 0 else .35) and at('b_in', x, y) <= 0: self.inst(r.choice(stones), x, y, (.10 + .9 * r.random() ** 2.4) * (1.15 - out * .6), dz=-.04, tilt=.6)
        for _ in range(int(26000 * area)):  # salt crust along the shores
            x, y = U(); o, i = at('b_out', x, y), at('b_in', x, y)
            if nz(x, y, .9, 2) > .06 and ((0 < o < .5 and r.random() < .5 - o * .9) or 0 < i < .10 and r.random() < .5): self.inst(r.choice(crusts), x, y, r.uniform(.15, .85) ** 1.5, dz=-.02, tilt=.4)
        for _ in range(int(9000 * area)):  # kelp in drifts, combed by the water that left it
            x, y = U(); k = at('kelp', x, y)
            if not inside(x, y) or k < .4 or nz(x, y, .42, 31) < 0 or r.random() > .6 * k or at('road', x, y) > .45 or at('pan', x, y) > .35: continue
            self.inst(r.choice(weeds), x, y, r.uniform(.45, 1.0), rot=self.flow(x, y) + r.gauss(0, .35), dz=-.01)
        for _ in range(int(5200 * area)):  # stones in family groups: a large one keeps smaller ones in its lee
            x, y = U()
            if not inside(x, y) or at('r_in', x, y) > 0 or at('b_out', x, y) < .4 or at('road', x, y) > .4 or at('earth', x, y) > .5: continue
            if nz(x, y, .22, 5) + .4 * nz(x, y, .8, 1) < .22 or r.random() > .16: continue
            s = r.uniform(.12, .34); self.inst(r.choice(stones), x, y, s, dz=-.02, tilt=.4)
            for _ in range(r.randint(2, 7)): self.inst(r.choice(stones), x + abs(r.gauss(0, .5)) + .1, y + r.gauss(0, .22), s * r.uniform(.15, .5), dz=-.01, tilt=.5)
        if dots:
            for _ in range(int(6500 * area)):
                x, y = U()
                if (at('r_in', x, y) > 0 or 0 < at('r_out', x, y) < .8 or 0 < at('b_out', x, y) < 1.4 or at('kelp', x, y) > .4) and nz(x, y, .35, 7) > .10: self.inst(dots[0], x, y, r.uniform(.4, 1.3), dz=r.uniform(.05, .35))
        self.stories(); n = len(self.col.objects)
        for o in hide: o.hide_render = True
        print('objects', n, 'reef', len(placed))

    # -- small scenes --
    def stories(self):
        """What is left lying about has a reason to be there: along the roads, round the shell holes, at the foot of the wrecks."""
        r = self.rng; free = lambda x, y, d: self.at('r_out', x, y) > d and self.at('b_out', x, y) > d and self.at('earth', x, y) < .75; avoid = [self.model(s['x'], s['y']) for s in self.map['salt'] + self.map['relics'] + self.map['wrecks']]; done = []
        def clear(x, y, d, apart): return free(x, y, d) and all(math.dist((x, y), a) > 1.7 for a in avoid) and all(math.dist((x, y), a) > apart for a in done)
        for road in self.f['roads']:  # carts that gave up, marker posts, spilt loads, on the shoulder and never in the ruts
            p = road[~np.isnan(road[:, 0])]
            for i in range(4, len(p) - 4, 5):
                d = p[i + 2] - p[i - 2]; d = d / (np.hypot(*d) + 1e-9); side = r.choice((-1, 1)); x, y = self.model(p[i][0] - d[1] * side * r.uniform(1.7, 2.2), p[i][1] + d[0] * side * r.uniform(1.7, 2.2)); a = math.atan2(-d[1], d[0]); q = r.random(); z = random.Random(r.random())
                if not clear(x, y, .9, 7.): continue
                done.append((x, y)); [self.cart, self.post, self.spill, self.post][int(q * 4)](x, y, a, z)
        for hx, hy, R in self.f['holes']:  # what the shell threw out
            x, y = self.model(hx, hy)
            for _ in range(int(9 * R) + 3): a, d = r.uniform(0, 6.28), R * r.uniform(1.0, 2.4); self.inst(r.choice(self.stones), x + math.cos(a) * d, y + math.sin(a) * d, r.uniform(.05, .20) * R ** .5, dz=-.01, tilt=.6)
            if R > .6:
                for _ in range(r.randint(2, 5)): a, d = r.uniform(0, 6.28), R * r.uniform(.9, 1.8); self.inst(r.choice(self.shards if r.random() < .6 else self.planks), x + math.cos(a) * d, y + math.sin(a) * d, r.uniform(.5, 1.), dz=.02, tilt=.5)
        for w in self.map['wrecks']:
            x, y = self.model(w['x'] + .5, w['y'] + .5); a0 = r.uniform(0, 6.28)
            for k in range(16): d = 1. + 2.6 * r.random() ** 1.5; a = a0 + r.gauss(0, .5); self.inst(r.choice(self.planks if k % 4 else self.shards), x + math.cos(a) * d, y + math.sin(a) * d, r.uniform(.4, 1.1), rot=a + r.gauss(0, .5), dz=.01, tilt=.12)
    def scene(self, x, y, a, s=1.): return group('story', (x, y, self.z(x, y)), a, s) if self.seen(x, y, -.5) else None
    def wheel(self, R, loc, rot, broken=0):
        g = kit._parent; ring(R, .035, loc, M('timber'), rot); ring(R * .97, .018, loc, M('iron'), rot); ball(.055, loc, M('iron'), sub=2); m = Euler(rot).to_matrix()
        for k in range(8 - broken): t = k * math.pi / 4; e = Vector(loc) + m @ Vector((R * math.cos(t), R * math.sin(t), 0)); tube([loc, tuple((Vector(loc) + e) / 2), tuple(e)], .017, M('timber'))
    def cart(self, x, y, a, z):
        if not self.scene(x, y, a, .9): return
        box((1.25, .62, .06), (0, 0, .16), M('timber'), (.24, .1, 0), .01); [box((1.25, .04, .2), (0, t * .3, .2 + t * .07), M('timber'), (.24, .1, 0), .01) for t in (-1, 1)]; [tube([(.6, t * .2, .1), (1.1, t * .22, .08), (1.6, t * .16, .03)], .03, M('timber'), .02) for t in (-1, 1)]
        self.wheel(.3, (-.2, .42, .26), (1.35, .1, 0)); self.wheel(.3, (.35 + z.uniform(0, .4), -.75, .05), (.08, .05, 1), 3); box((.32, .3, .28), (-.1, 0, .22), M('timber'), (.24, .1, .3), .015); [cyl(.12, .12, .26, (.9 + .3 * k, -.5 - .2 * k, .1), M('timber'), (1.5, 0, z.uniform(0, 3)), 12) for k in range(2)]; ball(.17, (-.75, -.35, .05), M('robe'), (1.2, .9, .7)); kit._parent = None
    def post(self, x, y, a, z):
        """A leaning way-post in a heap of stones, with a rag."""
        if not self.scene(x, y, 0, 1.): return
        for k in range(8): t = k * .8; rock(z.uniform(.09, .17), (.2 * math.cos(t), .18 * math.sin(t), .02), MATS['reefstone'], 800 + k, .8)
        cyl(.045, .03, 1.15, (0, 0, 0), M('timber'), (z.uniform(-.2, .2), z.uniform(-.2, .2), 0), 7); box((.46, .03, .13), (.21, -.05, .86), M('timber'), (0, z.uniform(-.1, .25), z.uniform(-.5, .1)), .008); box((.3, .03, .1), (-.13, -.05, .66), M('timber'), (0, z.uniform(-.3, .1), z.uniform(-.2, .5)), .008); sail(.22, .3, (.02, 0, 1.12), M('robe'), .1, .3, .5, z.randint(0, 99)); kit._parent = None
    def spill(self, x, y, a, z):
        if not self.scene(x, y, a, .9): return
        for k in range(3): box((.36, .3, .26), (.5 * k - .4, z.uniform(-.25, .25), 0), M('timber'), (z.uniform(-.1, .1), .5 * (k == 1), z.uniform(0, 3)), .015)
        [cyl(.13, .13, .32, (.2 + .35 * k, .55 + .1 * k, .13), M('timber'), (1.57, 0, z.uniform(0, 3)), 12) for k in range(2)]; self.wheel(.26, (-.7, -.4, .06), (.12, .1, 0), 2); [rock(z.uniform(.04, .1), (z.gauss(.1, .5), z.gauss(-.4, .25), 0), MATS['crust'], 900 + k, .5) for k in range(9)]; kit._parent = None

    def coral(self, q, fan, mat):
        cu = bpy.data.curves.new('coral', 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = 1; cu.bevel_resolution = 1; cu.use_fill_caps = True
        def grow(p, d, ln, rad, depth):
            pts = [p]; v = d.copy()
            for _ in range(3): v = (v + Vector((q.gauss(0, .22), q.gauss(0, .06 if fan else .22), q.uniform(-.02, .16)))).normalized(); pts.append(pts[-1] + v * ln / 3)
            s = cu.splines.new('NURBS'); s.points.add(3); s.use_endpoint_u = True; s.order_u = 3; s.resolution_u = 2
            for i, c in enumerate(pts): s.points[i].co = (*c, 1); s.points[i].radius = rad * (1 - .1 * i)
            if depth:
                for _ in range(q.randint(2, 3)): grow(pts[-1], (v + Vector((q.gauss(0, .6), q.gauss(0, .12 if fan else .6), q.uniform(-.1, .3)))).normalized(), ln * q.uniform(.6, .85), rad * .68, depth - 1)
        for _ in range(q.randint(2, 4)): grow(Vector((q.gauss(0, .12), q.gauss(0, .12), -.1)), Vector((q.gauss(0, .5), q.gauss(0, .15 if fan else .5), 1)).normalized(), q.uniform(.4, .6), .08, 3)
        cu.materials.append(mat); return cu

    # -- landmarks --
    def around(self, x, y, s, n, sx=3.4, sy=1.5):
        for _ in range(n):
            a, b = x + self.rng.gauss(0, sx * s), y + self.rng.gauss(0, sy * s)
            if float(self.at('b_in', a, b)) > 0: continue
            if self.rng.random() < .6: self.inst(self.corals[self.rng.randrange(12)], a, b, self.rng.uniform(.3, .75))
            else: self.inst(self.stones[self.rng.randrange(8)], a, b, self.rng.uniform(.15, .6), tilt=.5)
    def galion(self, x, y, rot, s, seed):
        z = random.Random(seed); g = group('wreck', (x, y, self.z(x, y) - .3 * s), rot, .92 * s); g.rotation_euler = (z.choice((-1, 1)) * z.uniform(.22, .36), z.uniform(-.1, .06), rot); holes = {(z.randint(8, 42) // 2, z.randint(1, 12) // 2) for _ in range(34)}; br = z.uniform(.36, .5)
        hull(9.2, 3.2, 1.9, (0, 0, 0), M('timber'), gaps=lambda i, j: (int(i * 46) // 2, int(j * 14) // 2) in holes or (br < i < br + .1 and (j > .55 or j < .25)))
        for k in range(12):
            u = -3.7 + k * .66; w = 1.5 * (1 if k < 8 else 1 - (k - 7) * .16); h = z.uniform(1.4, 2.4)
            for t in (-1, 1): tube([(u, 0, .15), (u, t * w * .7, .45), (u, t * w, 1.2), (u, t * w * 1.02, h)], .085, M('timber'), .05)
        for u, h, lean in ((-1.8, 2.9, .3), (1.4, 1.7, -.3)): cyl(.15, .1, h, (u, 0, .5), M('timber'), (lean, .16, 0), 10)
        cyl(.1, .07, 3.6, (-1.6, -.6, 1.8), M('timber'), (1.35, .3, .6), 8); sail(1.7, 1.8, (-1.4, -1.3, 2.4), M('robe'), .3, .3, .9, seed)
        box((3.0, 1.9, .1), (-2.8, 0, 1.55), M('timber'), (0, .05, 0)); box((1.6, 2.1, .95), (-3.8, 0, 1.5), M('timber'), (0, .04, 0), .04, taper=.92); [box((.12, 2.2, .1), (-3.8 + j * .72, 0, 2.45), M('timber'), (0, .04, 0), .02) for j in (-1, 0, 1)]; [box((1.6, .08, .3), (-3.8, j * .98, 2.45), M('timber'), (0, .04, 0), .01) for j in (-1, 1)]
        for k in (-.62, 0, .62): window(.32, .5, (-4.62, k, 1.75), -math.pi / 2, M('brass'))
        for k in range(4): cyl(.11, .13, .75, (-1.2 + k * .75, -.7, .95), M('iron'), (1.35, 0, z.uniform(-.3, .3)), 10)
        kit._parent = None
        for _ in range(16): a, b = x + z.gauss(0, 2.6 * s), y + z.gauss(0, 1.5 * s); box((z.uniform(.5, 1.6), z.uniform(.1, .2), .06), (a, b, self.z(a, b) + .04), M('timber'), (z.uniform(-.2, .2), z.uniform(-.2, .2), z.uniform(0, 3)), .01)
        self.around(x, y, s, 26, 3.0, 1.1)
    def jetee(self, x, y, rot, s, seed):
        """A pier the sea left behind: leaning piles, missing boards, a boat's rope still tied."""
        z = random.Random(seed); g = group('pier', (x, y, SEA), rot, s); L = 3.4  # never long enough to look like a bridge
        for k in range(7):
            u = -L / 2 + k * L / 6; high = z.uniform(.9, 1.35) if k < 5 else z.uniform(.45, .8)
            for t in (-1, 1):
                if z.random() < .12: continue
                cyl(.10, .085, high if z.random() < .8 else .4, (u, t * .56, -.35), M('timber'), (z.uniform(-.1, .1), z.uniform(-.1, .1), 0), 9)
            if k < 6: box((.1, 1.25, .1), (u, 0, .38), M('timber'), (z.uniform(-.05, .05), 0, 0), .01)
        u = -L / 2
        while u < L / 2:
            w = z.uniform(.15, .24)
            if z.random() < .84 - .45 * (u > .8): box((w, z.uniform(1.2, 1.5), .05), (u, z.uniform(-.06, .06), .48), M('timber'), (z.uniform(-.05, .05), z.uniform(-.05, .05), z.uniform(-.06, .06)), .008)
            u += w + .025
        ring(.12, .03, (1.2, .56, .8), M('robe')); tube([(1.2, .6, .8), (1.4, .9, .3), (1.7, 1.2, .05), (2.2, 1.35, .02)], .02, M('robe')); cyl(.15, .15, .34, (-1.35, .3, .53), M('timber'), seg=12); box((.36, .32, .28), (-.95, -.3, .53), M('timber'), (0, 0, .4), .015); kit._parent = None
    def barque(self, x, y, rot, s, seed):
        """A barge gone down by the head in the shallows."""
        z = random.Random(seed); g = group('barge', (x, y, SEA - .22), rot, s); g.rotation_euler = (z.choice((-1, 1)) * z.uniform(.18, .4), z.uniform(-.16, .12), rot); holes = {(z.randint(8, 42) // 2, z.randint(1, 12) // 2) for _ in range(14)}
        hull(4.2, 1.6, .85, (0, 0, 0), M('timber'), gaps=lambda i, j: (int(i * 46) // 2, int(j * 14) // 2) in holes, solid=.06)
        for k in range(8): u = -1.6 + k * .42; w = .74 * (1 if k < 6 else .75); [tube([(u, 0, .1), (u, t * w * .75, .28), (u, t * w, .85)], .04, M('timber'), .03) for t in (-1, 1)]
        for k in range(3): box((.16, 1.35, .05), (-1.1 + k * .9, 0, .62), M('timber'), bevel=.01)
        cyl(.07, .05, 1.5, (.2, 0, .1), M('timber'), (.3, .5, 0), 8); kit._parent = None
    def ruine(self, x, y, rot, s, seed):
        """The stump of a sea wall tower, on the rock it was built from."""
        z = random.Random(seed); g = group('ruin', (x, y, self.z(x, y) - .15), rot, s)
        for k in range(16):
            a = k * math.pi / 8; h = .35 + .75 * abs(math.sin(a * 1.5 + seed)) * z.uniform(.6, 1); box((.46, .34, h), (1.05 * math.cos(a), 1.05 * math.sin(a), 0), self.masonry(), (z.uniform(-.04, .04), z.uniform(-.04, .04), a + math.pi / 2), .025)
        for _ in range(16): a, d = z.uniform(0, 6.28), z.uniform(0, 1.9); box((z.uniform(.2, .42), z.uniform(.18, .3), z.uniform(.12, .24)), (d * math.cos(a), d * math.sin(a), .02), self.masonry(), (z.uniform(-.5, .5), z.uniform(-.5, .5), z.uniform(0, 3)), .025)
        kit._parent = None
    def leviathan(self, x, y, rot, s, seed):
        g = group('ribs', (x, y, self.z(x, y)), rot, .95 * s)
        for k in range(11):
            h = .9 + 1.25 * math.sin((k + 1.5) / 12 * math.pi); u = -3.4 + k * .56; w = .8 * h; tip = .15 if k not in (3, 7) else .8
            for t in (-1, 1): tube([(u, t * w * .7, -.4), (u - .1, t * w * 1.15, h * .5), (u - .15, t * w * .75, h), (u - .2, t * w * tip, h * (1.05 if t > 0 else .98))], .15, M('bone'), .05)
        for k in range(16): u = -4.4 + k * .52; ball(.21, (u, .05 * math.sin(k), .06), M('bone'), (1.0, 1.35, .8), 2); cyl(.07, .02, .34, (u, .05 * math.sin(k), .15), M('bone'), (0, -.4, 0), 6)
        old = M('bonedark'); sk = rock(.62, (3.75, 0, .22), M('bone'), 77, .62); sk.scale = (1.35, .95, 1); cyl(.42, .1, 1.7, (4.1, 0, .24), M('bone'), (0, 1.62, 0), 12, .05)
        for t in (-1, 1): cyl(.17, .12, .1, (4.0, t * .36, .46), old, (-t * .75, .25, 0), 10, .02); tube([(3.5, t * .42, .5), (4.0, t * .5, .62), (4.5, t * .3, .4)], .08, M('bone'), .04)
        for t in (-1, 1):
            tube([(3.7, t * .55, .1), (4.7, t * .62, .02), (5.5, t * .2, .06)], .12, M('bone'), .05)
            for k in range(6): cyl(.05, 0., .22, (4.3 + k * .18, t * (.6 - k * .05), .1), M('bone'), seg=5, bevel=0)
        kit._parent = None; self.around(x, y, s, 20, 3.0, 1.1)
    def port(self, x, y, rot, s, seed):
        """A drowned quay: broken coping, an arcade, steps, bollards, a crane that will not lift again."""
        z = random.Random(seed); g = group('port', (x, y, self.z(x, y) - .12), rot, s); u = -3.9
        while u < 3.9:
            w = z.uniform(.7, 1.3); h = z.uniform(.35, .75) * (1 if z.random() < .85 else .4); box((w, 2.1, h), (u + w / 2, z.uniform(-.06, .06), 0), self.masonry(), (z.uniform(-.05, .05), z.uniform(-.06, .06), z.uniform(-.04, .04)), .04); u += w + .04
        for k, h in ((-3.2, 1.75), (-2.1, 1.75), (-1.0, 1.75), (.1, 1.1), (2.9, 1.3)): box((.36, .36, h), (k, .55, .4), self.masonry(), (0, z.uniform(-.05, .05), 0), .03, taper=.92); box((.5, .5, .14), (k, .55, .4 + h), self.masonry(), bevel=.02)
        for k in (-2.65, -1.55): plate([(-.55, 0), (-.4, 0), (-.28, .26), (0, .4), (.28, .26), (.4, 0), (.55, 0), (.55, .58), (-.55, .58)], .34, (k, .38, 1.95), self.masonry(), bevel=.015)
        for k in range(3): box((1.1, .3, .16), (1.4, -1.15 - .26 * k, .34 - .16 * k), self.masonry(), bevel=.02)
        for k in (-3.4, -1.4, .4, 3.2): cyl(.13, .1, .36, (k, -.75, .6), M('iron'), (z.uniform(-.2, .2), 0, 0), 10); ball(.14, (k, -.75, .98), M('iron'), sub=2)
        box((.7, .7, .5), (2.1, .1, .5), self.masonry(), bevel=.03); cyl(.1, .08, 1.7, (2.1, .1, .9), M('timber'), (0, .12, 0), 8); cyl(.08, .05, 2.4, (2.2, .1, 1.7), M('timber'), (.5, .95, 0), 8); ring(.2, .04, (2.1, -.3, .85), M('iron'), (math.pi / 2, 0, 0))
        for _ in range(12): box((z.uniform(.2, .6), z.uniform(.2, .4), z.uniform(.12, .3)), (z.uniform(-4, 4), z.uniform(-1.7, -1.1), .05), self.masonry(), (z.uniform(-.4, .4), z.uniform(-.4, .4), z.uniform(0, 3)), .03)
        kit._parent = None; self.around(x, y, s, 14, 3.0, 1.0)
    def masonry(self): S = self.pal['stone']; return worn('quay', S[1], 0, .92, self.pal['drift'], .8, 0, .72, 'bricks', (.62, .31), 1.2, .9, stain=S[0])
    def ancre(self, x, y, rot, s, seed):
        g = group('anchor', (x, y, self.z(x, y) + .1), rot, 1.05 * s); g.rotation_euler = (.1, .12, rot); cyl(.15, .11, 3., (0, 0, 0), M('iron'), (0, math.pi / 2, 0), 12); tube([(.6, -1.3, .12), (.1, -.8, 0), (-.12, 0, 0), (.1, .8, 0), (.6, 1.3, .12)], .15, M('iron'), .09)
        for t in (-1, 1): box((.34, .4, .1), (.6, t * 1.28, .08), M('iron'), (0, .3, t * .5), .03)
        ring(.3, .07, (3.2, 0, 0), M('iron')); kit._parent = None
        for k in range(26): t = k * .3; a, b = x + math.cos(rot) * 3.3 + t * math.cos(rot + .5) + .4 * math.sin(t), y + math.sin(rot) * 3.3 + t * math.sin(rot + .5) - .3 * math.sin(t * 1.3); o = ring(.17, .045, (a, b, self.z(a, b) + .05), M('iron'), (0 if k % 2 else 1.2, 0, rot + .5)); o.scale = (1.35, .8, 1)

    def build(self):
        self.grid('ground', self.s['low'], 2, self.soil()); self.brine(); self.scatter()
        for k, d in enumerate(self.map['decor']):
            p = self.model(d['x'], d['y'])
            if self.seen(*p, 6): getattr(self, d['type'])(*p, d['rot'], d['s'], 5 + k)


def ground(id, out, samples, *crop):
    sc = None; shots = [[k] for k in crop[0].split(',')] if len(crop) == 1 else [crop]
    for c in shots:  # one block at a time, so that a stopped render loses little
        reset(); sc = bpy.context.scene; co = light(sc); G = Ground(id, *c); G.build(); sc.cycles.samples = int(samples); W, H = G.w * PPU, round(G.h * PPU * K)
        def shoot(x0, y0, w, h, path, pct=100):  # pixels of the whole map
            aim(co, (x0 + w / 2 - W / 2) / PPU, (H / 2 - y0 - h / 2) / PPU / K, 0, max(w, h) / PPU); sc.render.resolution_x, sc.render.resolution_y, sc.render.resolution_percentage = w, h, pct; sc.render.filepath = path; bpy.ops.render.render(write_still=True)
        if len(c) == 1: shoot(*frame(G.w, G.h, c[0]), f'{out}/{id}-bloc-{c[0]}.png')
        else: a = [float(v) for v in c[:4]]; shoot(int(a[0] * PPU), int(a[1] * PPU * K), int((a[2] - a[0]) * PPU), int((a[3] - a[1]) * PPU * K), f'{out}/{id}-essai.png', int(c[4]) if len(c) > 4 else 100)


# ---- props -------------------------------------------------------------------

def halite():
    """Living salt: sea green in the root, milky in the body, clear white on edges and tips."""
    m = bpy.data.materials.new('halite'); m.use_nodes = True; n = N(m); b = next(x for x in m.node_tree.nodes if x.type == 'BSDF_PRINCIPLED'); g = n.new('ShaderNodeNewGeometry'); p = n.new('ShaderNodeSeparateXYZ'); n.link(g.outputs['Position'], p.inputs[0]); mul = lambda a, c: n.math('MULTIPLY', a, c)
    no = n.noise(g.outputs['Position'], 5, 5); up = n.ramp(n.math('ADD', p.outputs[2], mul(no, .5)), .12, 1.25); col = n.mix(up, c4('#2f8f92'), c4('#a9e6e2')); col = n.mix(mul(n.ramp(no, .56, .66), .45), col, c4('#f3fffb'))
    bv = n.new('ShaderNodeBevel', samples=4); bv.inputs['Radius'].default_value = .03; dt = n.new('ShaderNodeVectorMath', operation='DOT_PRODUCT'); n.link(bv.outputs[0], dt.inputs[0]); n.link(g.outputs['Normal'], dt.inputs[1]); e = n.ramp(n.math('SUBTRACT', 1., dt.outputs['Value']), .01, .09); col = n.mix(mul(e, .85), col, c4('#ffffff'))
    n.put(b.inputs['Base Color'], col); b.inputs['Roughness'].default_value = .14; n.put(b.inputs['Emission Color'], n.mix(up, c4('#0f7f86'), c4('#7fe0dc'))); b.inputs['Emission Strength'].default_value = .20; return m

def prism(at, d, h, w, mat, sides=6, cut=0., roll=0.):
    """One crystal: a prism along `d` with a pointed or broken head."""
    d = Vector(d).normalized(); q = Vector((0, 0, 1)).rotation_difference(d).to_matrix().to_4x4() @ Matrix.Rotation(roll, 4, 'Z'); bm = bmesh.new(); ring_ = lambda r, z, k=0.: [bm.verts.new(q @ Vector((r * math.cos(t), r * math.sin(t) * .86, z + k * math.cos(t - 1)))) for t in [2 * math.pi * j / sides for j in range(sides)]]
    a, b = ring_(w, -.12), ring_(w * .88, h * (.74 if not cut else .9), w * cut); [bm.faces.new((a[j], a[(j + 1) % sides], b[(j + 1) % sides], b[j])) for j in range(sides)]
    if cut: bm.faces.new(b)
    else: tip = bm.verts.new(q @ Vector((w * .22, w * .1, h))); [bm.faces.new((b[j], b[(j + 1) % sides], tip)) for j in range(sides)]
    return finish(bm, mat, at)

def sel(k):
    """Frames SS-VV: three sizes, six habits. Salt never grows the same way twice."""
    size, kind = divmod(k, 6); s = (.52, .78, 1.05)[size]; r = random.Random(17 * k + 3); cry = halite(); crust = worn('crust', '#d9c8b6', 0, .8, '#fff6ea', .5, 0, 0, None, bump=.9, vary=.5); n = (.6, .8, 1.)[size]; U = r.uniform
    def lean(a, t): return (math.cos(a) * t, math.sin(a) * t, 1)
    if kind == 0:  # a spire and its court
        prism((0, 0, 0), lean(U(0, 6), .12), 1.75 * s, .21 * s, cry, roll=U(0, 1))
        for i in range(int(11 * n)): a, d = i * 2.4 + U(0, .5), U(.18, .5) * s; prism((math.cos(a) * d, math.sin(a) * d, 0), lean(a, U(.2, .7)), U(.4, 1.05) * s, U(.07, .14) * s, cry, roll=U(0, 1))
    elif kind == 1:  # a fan blown to one side
        for i in range(int(13 * n)): t = (i + .5) / int(13 * n) - .5; prism((t * .7 * s, U(-.1, .1) * s, 0), (t * 2.1 + .35, U(-.25, .1), 1), (1.35 - 1.3 * abs(t)) * s * U(.8, 1.1), U(.07, .13) * s, cry, 6, roll=U(0, 1))
    elif kind == 2:  # a low rosette of blades
        for i in range(int(20 * n)): a = i * 2.399; q = (i + 1) / (20 * n); prism((math.cos(a) * .12 * s, math.sin(a) * .12 * s, 0), lean(a, .35 + 1.9 * q), U(.62, .82) * s, U(.09, .13) * s, cry, 4, roll=a)
    elif kind == 3:  # hopper cubes grown into each other
        for i in range(int(12 * n)):
            a, d = i * 2.4, .13 * i ** .75 * s; w = U(.22, .46) * s * (1.15 - .05 * i); at = (math.cos(a) * d, math.sin(a) * d, U(-.12, .05) + max(0, .32 - .09 * i) * s); rot = (U(-.4, .4), U(-.4, .4), U(0, 1.5)); g = group('cube', at); g.rotation_euler = rot
            for j in range(3): c = w * (1 - .3 * j); box((c, c, .10 * w), (0, 0, w + .001 - .09 * w * j if j else w * .9), cry, bevel=.008)
            box((w * .96, w * .96, w * .92), (0, 0, 0), cry, bevel=.012); kit._parent = None
    elif kind == 4:  # two broken columns and their splinters
        for a, h, w in ((.4, 1.3, .25), (3.3, .85, .30), (1.9, .55, .2)): prism((math.cos(a) * .24 * s, math.sin(a) * .2 * s, 0), lean(a, .28), h * s, w * s, cry, 6, cut=.5, roll=a)
        for i in range(int(12 * n)): a, d = U(0, 6.28), U(.4, .85) * s; prism((math.cos(a) * d, math.sin(a) * d, .04), (math.cos(a + 1), math.sin(a + 1), U(-.05, .5)), U(.2, .5) * s, U(.04, .09) * s, cry, 5, roll=U(0, 1))
    else:  # a thicket of needles
        for i in range(int(44 * n)): a, d = U(0, 6.28), .62 * r.random() ** .7 * s; prism((math.cos(a) * d, math.sin(a) * d * .8, 0), lean(a, .15 + d * .75), U(.45, 1.25) * s * (1.2 - .6 * d / s), U(.028, .06) * s, cry, 5, roll=U(0, 1))
    for i in range(8 + 8 * size): a, d = U(0, 6.28), U(.25, .85) * s; rock(U(.05, .15) * (.6 + .3 * size), (math.cos(a) * d, math.sin(a) * d * .9, 0), crust, i, .45)
    for i in range(5 + 5 * size): a, d = U(0, 6.28), U(.5, 1.05) * s; prism((math.cos(a) * d, math.sin(a) * d * .9, 0), lean(a, U(.3, 1.)), U(.12, .3) * s, U(.03, .055), cry, 5, roll=U(0, 1))

def relique(_):
    """An old lighthouse, half swallowed by coral; its glass still turns."""
    st = worn('oldstone', '#8f8378', 0, .88, '#e2d5c4', .8, 0, .5, 'bricks', (.42, .19), 1.0, .7); reef = worn('oldreef', '#7a5a50', 0, .95, '#d9c4b0', .9, 0, .6, None, bump=1.2, vary=.7); r = random.Random(8)
    for k in range(9): a = k * .7; rock(r.uniform(.25, .5), (1.15 * math.cos(a), 1.05 * math.sin(a), .02), reef, 500 + k, .7)
    cyl(1.12, .98, .5, (0, 0, 0), st, seg=8, bevel=.04); cyl(.8, .74, .12, (0, 0, .5), M('dark'), seg=16)
    g = group('tower', (0, 0, .5)); g.rotation_euler = (-.03, .05, 0)
    cyl(.76, .47, 2.7, (0, 0, 0), st, seg=20, bevel=0); cyl(.67, .64, .22, (0, 0, 1.0), M('brass'), seg=20); cyl(.74, .66, .16, (0, 0, 2.7), M('stone'), seg=16)
    for k in range(10): a = k * .628; box((.05, .05, .32), (.64 * math.cos(a), .64 * math.sin(a), 2.86), M('brass'), bevel=0)
    ring(.64, .022, (0, 0, 3.16), M('brass')); cyl(.33, .33, .62, (0, 0, 2.86), glow('oldlamp', '#8fe8d8', 3.2), seg=12)
    for k in range(6): a = k * 1.047; box((.05, .05, .66), (.38 * math.cos(a), .38 * math.sin(a), 2.86), M('brass'), bevel=0)
    for z in (3.02, 3.2, 3.38): ring(.38, .022, (0, 0, z), M('brass'))
    cyl(.52, .1, .42, (0, 0, 3.5), M('brass'), seg=12); finial((0, 0, 3.86), .8); window(.26, .5, (0, -.72, .35), 0, M('slate')); window(.2, .34, (0, -.62, 1.55), 0, M('slate'))
    tube([(.7, -.2, .1), (.72, .2, .9), (.4, .5, 1.6), (.1, .58, 2.2)], .07, reef, .03); tube([(-.8, -.2, 0), (-.72, -.3, .8), (-.6, -.2, 1.5)], .09, reef, .03); kit._parent = None
    P = PAL['estran']['coral']; cm = [worn(f'pc{k}', c[0], 0, .9, c[1], .7, 0, .3, None, bump=.9, vary=.5) for k, c in enumerate(P)]
    for k in range(9): a = r.uniform(0, 6.3); o = bpy.data.objects.new('c', Ground.coral(None, random.Random(k), k % 3 == 0, cm[k % 3])); bpy.context.scene.collection.objects.link(o); s = r.uniform(.35, .7); o.scale = (s, s, s); o.location = (1.35 * math.cos(a), 1.25 * math.sin(a), 0)

def epave(looted):
    """A stranded cutter. Full: chests, crystals, a tarpaulin. Looted: prised open and bare."""
    z = random.Random(4); g = group('cutter', (0, 0, -.12), .35); g.rotation_euler = (.3, -.06, .35); holes = {(z.randint(6, 40) // 2, z.randint(2, 12) // 2) for _ in range(12 + 26 * looted)}
    hull(3.4, 1.35, .85, (0, 0, 0), M('timber'), gaps=lambda i, j: (int(i * 46) // 2, int(j * 14) // 2) in holes, solid=.05)
    for k in range(7):
        u = -1.3 + k * .4; w = .6 * (1 if k < 5 else .7)
        for t in (-1, 1): tube([(u, 0, .08), (u, t * w * .75, .25), (u, t * w, .7), (u, t * w, z.uniform(.8, 1.1))], .04, M('timber'), .025)
    cyl(.07, .05, 1.5 if not looted else .7, (-.3, 0, .2), M('timber'), (.25, .1, 0), 8)
    if not looted: sail(.9, .85, (-.25, -.35, 1.45), M('clothred' if False else 'robe'), .25, .2, .6, 3)
    kit._parent = None; r = random.Random(7); cry = worn('crystal', '#bfeee8', 0, .18, '#ffffff', .6, 0, 0, None, bump=.15, vary=.35, stain='#6fa9a6')
    for k, (x, y, a) in enumerate(((.55, -.95, .3), (1.15, -.7, -.4), (-.35, -1.1, .9))):
        box((.46, .32, .26), (x, y, 0), M('timber'), (.0 if not looted else .5 * (k % 2), 0, a), .02); [box((.05, .34, .28), (x + d * math.cos(a), y + d * math.sin(a), 0), M('brass'), (0, 0, a), .008) for d in (-.15, .15)]
        if looted: box((.46, .32, .06), (x + .3, y - .25, .03), M('timber'), (.5, .2, a + .5), .01)
        else: crystal_cluster((x, y, .22), cry, 80 + k, .22)
    if not looted: crystal_cluster((.1, -.35, .35), cry, 5, .42); [cyl(.17, .17, .36, (-1.05 + .36 * k, -1.0 - .12 * k, 0), M('timber'), seg=12) for k in range(2)]
    for _ in range(9 + 9 * looted): a, b = r.gauss(0, 1.1), r.gauss(-.3, .7); box((r.uniform(.25, .7), r.uniform(.07, .12), .04), (a, b, .02), M('timber'), (0, r.uniform(-.1, .1), r.uniform(0, 3)), .005)

PROPS = {'sel': (sel, 18, 4.6, .4), 'relique': (relique, 1, 13, 1.8), 'epave': (epave, 2, 6.4, .4)}
def props(out, samples, *names):
    only = [int(q) for n in names if n[0].isdigit() for q in n.split(',')]
    for name in [n for n in names if not n[0].isdigit()] or PROPS:
        make, frames, span, mid = PROPS[name]; os.makedirs(f'{out}/{name}', exist_ok=True)
        for k in only or range(frames):
            reset(); sc = bpy.context.scene; co = light(sc); sc.cycles.samples = int(samples); sc.render.film_transparent = True; sc.render.image_settings.color_mode = 'RGBA'; aim(co, 0, 0, mid, span); sc.render.resolution_x = sc.render.resolution_y = round(span * PPU)
            kit._parent = None; f = box((60, 60, .01), (0, 0, -.012), M('slab'), bevel=0); f.is_shadow_catcher = True; make(k); sc.render.filepath = f'{os.path.abspath(out)}/{name}/{k // 6:02d}-{k % 6:02d}.png'; bpy.ops.render.render(write_still=True)

{'ground': ground, 'props': props}[ARG[0]](*ARG[1:]); print('BAKED', *ARG)
