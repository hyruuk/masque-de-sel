"""Renders the ground of a map from its JSON, and the neutral props (salt, lighthouse, lootable wreck).
Usage: python3 seabed.py MAP first, then
  blender -b --factory-startup -P terrain.py -- ground MAP OUTDIR SAMPLES [x0 y0 x1 y1 [SCALE]]   crop in cells, SCALE in percent
  blender -b --factory-startup -P terrain.py -- props OUTDIR SAMPLES [NAME...]
Then: python3 terrain.py tiles MAP   cuts OUTDIR/<map>-strip-*.png into public/sprites/<map>/<column>-<row>.webp
Same camera and sun as bake.py: 62 px per unit, 50 degrees."""
import sys, os, math, random, json, glob
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(HERE); sys.path.insert(0, HERE)
K = math.sin(math.radians(50)); PPU = 62; MARGIN = 32

if __name__ == '__main__' and len(sys.argv) > 1 and sys.argv[1] == 'tiles':
    from PIL import Image
    Image.MAX_IMAGE_PIXELS = None
    for id in sys.argv[2:]:
        m = json.load(open(f'{ROOT}/maps/{id}.json')); W, H = m['w'] * PPU, round(m['h'] * PPU * K); full = Image.new('RGB', (W, H))
        for f in glob.glob(f'{ROOT}/captures/sol/{id}-strip-*.png'): full.paste(Image.open(f).convert('RGB').crop((0, MARGIN, W, 1024 + MARGIN)), (0, 1024 * int(f[:-4].split('-')[-1])))
        out = f'{ROOT}/public/sprites/{id}'; os.makedirs(out, exist_ok=True)
        for y in range(0, H, 1024):
            for x in range(0, W, 1024): full.crop((x, y, min(W, x + 1024), min(H, y + 1024))).save(f'{out}/{x // 1024}-{y // 1024}.webp', quality=86, method=5)
        full.resize((W // 8, H // 8), Image.LANCZOS).save(f'{out}/mini.webp', quality=86); full.resize((W // 3, H // 3), Image.LANCZOS).save(f'{ROOT}/captures/sol-{id}.png')
        print(id, full.size, sum(os.path.getsize(f) for f in glob.glob(out + '/*')) // 1024, 'KB')
    sys.exit()

import bpy, bmesh
import numpy as np
from mathutils import Vector
from kit import *
import kit

ARG = sys.argv[sys.argv.index('--') + 1:]
PAL = {
    'estran': dict(low='#6f5a4e', high='#ad957f', hue='#7d5747', alt='#8f6f63', drift='#cbb8a4', soil0='#32241f', soil1='#70533f', pan='#d8cbbd', rock0='#35222a', rock1='#9a6a58', strata='#c9a48c', brine0='#1a0408', brine1='#5a101a', damp='#4a2a24', crust='#e8d8c8', coral=(('#b98d7c', '#ecd9c8'), ('#6b3f4c', '#b98a86'), ('#c9b7a2', '#f2e6d6')), reef=('#7a5a50', '#d9c4b0'), stone=('#5b4244', '#a58673'), glow=None),
    'recif': dict(low='#5c6160', high='#a3a08f', hue='#5a6a68', alt='#7d8078', drift='#cfcab6', soil0='#262a2b', soil1='#5d5a4c', pan='#dcd8c8', rock0='#17222a', rock1='#4f6a6c', strata='#8fa79c', brine0='#021a1e', brine1='#0c5a5c', damp='#25403f', crust='#e6eadc', coral=(('#3a2f3c', '#8d7a86'), ('#1f4a4e', '#7ab5ac'), ('#b46a5c', '#f0c0a8')), reef=('#2b3138', '#8a9c98'), stone=('#3b474a', '#93a09a'), glow=None),
    'naufrage': dict(low='#3d3650', high='#7d7390', hue='#4a3a5e', alt='#5a5478', drift='#a79fba', soil0='#1c1826', soil1='#463c52', pan='#b9b3cc', rock0='#191426', rock1='#5d4f78', strata='#8b7fae', brine0='#03101c', brine1='#0a3f55', damp='#221c38', crust='#cfd0e6', coral=(('#51406e', '#a894c8'), ('#2b2447', '#6f7fb0'), ('#8a7a98', '#d8cce8')), reef=('#332a48', '#8d80ac'), stone=('#352d48', '#8478a0'), glow='#3df0d8'),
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
    def __init__(self, id):
        self.id = id; self.map = json.load(open(f'{ROOT}/maps/{id}.json')); self.w, self.h = self.map['w'], self.map['h']; self.f = dict(np.load(f'{ROOT}/captures/sol/{id}.npz')); self.H = self.f['height']; self.pal = PAL[id]
        self.res = 16; self.pad = 5; self.rng = random.Random(sum(map(ord, id)))
    def at(self, name, x, y):  # model space to a sample
        a = self.f[name]; u, v = (x + self.w / 2 + self.pad) * self.res - .5, (self.h / 2 - y + self.pad) * self.res - .5
        u, v = min(max(u, 0), a.shape[1] - 1.001), min(max(v, 0), a.shape[0] - 1.001); i, j = int(u), int(v); p, q = u - i, v - j
        return (a[j, i] * (1 - p) + a[j, i + 1] * p) * (1 - q) + (a[j + 1, i] * (1 - p) + a[j + 1, i + 1] * p) * q
    def z(self, x, y): return float(self.at('height', x, y))
    def model(self, cx, cy): return cx - self.w / 2, self.h / 2 - cy

    def mesh(self):
        ny, nx = self.H.shape; X = (np.arange(nx) + .5) / self.res - self.pad - self.w / 2; Y = self.h / 2 - ((np.arange(ny) + .5) / self.res - self.pad)
        co = np.empty((ny, nx, 3), np.float32); co[..., 0] = X[None]; co[..., 1] = Y[:, None]; co[..., 2] = self.H
        me = bpy.data.meshes.new('ground'); me.vertices.add(nx * ny); me.vertices.foreach_set('co', co.ravel())
        i = (np.arange(ny - 1)[:, None] * nx + np.arange(nx - 1)[None]).ravel(); q = np.stack([i, i + nx, i + nx + 1, i + 1], 1).astype(np.int32)
        me.loops.add(q.size); me.loops.foreach_set('vertex_index', q.ravel()); me.polygons.add(len(q)); me.polygons.foreach_set('loop_start', np.arange(0, q.size, 4, dtype=np.int32)); me.polygons.foreach_set('use_smooth', np.ones(len(q), bool)); me.update(calc_edges=True)
        for n in ('m0', 'm1'): a = me.color_attributes.new(n, 'FLOAT_COLOR', 'POINT'); a.data.foreach_set('color', self.f[n].ravel())
        o = bpy.data.objects.new('ground', me); bpy.context.scene.collection.objects.link(o); me.materials.append(self.soil())

    def soil(self):
        P = {k: c4(v) for k, v in self.pal.items() if isinstance(v, str)}
        m = bpy.data.materials.new('ground'); m.use_nodes = True; n = N(m); b = next(x for x in m.node_tree.nodes if x.type == 'BSDF_PRINCIPLED'); geo = n.new('ShaderNodeNewGeometry'); co = geo.outputs['Position']
        def masks(name):
            a = n.new('ShaderNodeAttribute', attribute_name=name); s = n.new('ShaderNodeSeparateColor'); n.link(a.outputs['Color'], s.inputs[0]); return [*s.outputs, a.outputs['Alpha']]
        (earth, pan, road, wet), (rockm, shore, lee, region) = masks('m0'), masks('m1')
        mul, add, inv = (lambda a, c: n.math('MULTIPLY', a, c)), (lambda a, c: n.math('ADD', a, c)), (lambda a: n.math('SUBTRACT', 1.0, a))
        sep, nor = n.new('ShaderNodeSeparateXYZ'), n.new('ShaderNodeSeparateXYZ'); n.link(co, sep.inputs[0]); n.link(geo.outputs['Normal'], nor.inputs[0])
        warp = n.new('ShaderNodeTexNoise'); n.link(co, warp.inputs['Vector']); warp.inputs['Scale'].default_value = 1.2
        wv = n.new('ShaderNodeVectorMath', operation='MULTIPLY_ADD'); n.link(warp.outputs[1], wv.inputs[0]); wv.inputs[1].default_value = (.5, .5, 0); n.link(co, wv.inputs[2])
        def crack(scale, w):
            v = n.new('ShaderNodeTexVoronoi', feature='DISTANCE_TO_EDGE', voronoi_dimensions='2D'); n.link(wv.outputs[0], v.inputs['Vector']); v.inputs['Scale'].default_value = scale; return inv(n.ramp(v.outputs[0], 0., w))
        big, mid, fine, zone = n.noise(co, .13, 5), n.noise(co, 1.1, 9, .65), n.noise(co, 9, 9, .75), n.ramp(n.noise(co, .23, 4), .46, .54)
        ridge0, small0 = crack(.42, .05), n.mix(zone, crack(1.25, .035), crack(3.1, .06))
        st = n.new('ShaderNodeVectorMath', operation='MULTIPLY'); n.link(co, st.inputs[0]); st.inputs[1].default_value = (.35, 1.1, 1)
        dn = add(add(n.noise(st.outputs[0], .42, 8, .6), mul(fine, .12)), add(mul(lee, .3), mul(n.math('SUBTRACT', region, .5), .10)))
        drift = mul(n.ramp(dn, .5, .66), inv(mul(road, .75))); bare = inv(drift)
        ridge, small = mul(ridge0, bare), mul(small0, bare)
        col = n.mix(mid, P['low'], P['high']); col = n.mix(mul(region, .5), col, P['alt']); col = n.mix(mul(n.ramp(big, .42, .62), .6), col, P['hue'])
        col = n.mix(mul(drift, add(.35, mul(fine, .6))), col, P['drift']); col = n.mix(mul(mul(ridge, .4), n.ramp(big, .46, .6)), col, P['crust']); col = n.mix(mul(small, .42), col, P['soil0'])
        # Salt pan under the crystals: pale plates edged with raised white rims.
        cell = crack(.95, .09); pm = n.ramp(add(pan, mul(n.math('SUBTRACT', mid, .5), 1.1)), .28, .72); pc = n.mix(mid, P['high'], P['pan']); pc = n.mix(mul(cell, .75), pc, P['crust']); col = n.mix(mul(pm, .72), col, pc)
        # Trodden earth of the bases.
        sc = n.mix(fine, P['soil0'], P['soil1']); sc = n.mix(mul(small, .6), sc, P['soil0'])
        em = mul(n.ramp(add(mul(earth, 1.0), add(mul(n.math('SUBTRACT', big, .5), 1.0), mul(n.math('SUBTRACT', mid, .5), 1.3))), .3, .75), inv(mul(drift, .7))); col = n.mix(mul(em, .85), col, sc)
        rm = mul(n.ramp(add(road, mul(n.math('SUBTRACT', mid, .5), .9)), .35, .95), .42); col = n.mix(rm, col, n.mix(fine, P['soil1'], P['hue']))
        # Rock: strata on the faces, dust on the tops.
        steep = inv(n.ramp(nor.outputs[2], .62, .9)); wz = add(mul(sep.outputs[2], 3.4), mul(mid, 1.6)); band = n.ramp(n.math('PINGPONG', wz, 1.0), .25, .8)
        rc = n.mix(n.ramp(add(mul(mid, .6), mul(n.noise(co, 3.2, 8, .7), .4)), .36, .64), P['rock0'], P['rock1']); rc = n.mix(mul(band, .22), rc, P['strata']); top = n.mix(mid, P['hue'], P['high']); top = n.mix(mul(n.ramp(fine, .5, .7), .4), top, P['drift'])
        col = n.mix(rockm, col, n.mix(.5, top, rc)); col = n.mix(steep, col, rc)
        damp = n.ramp(add(wet, mul(n.math('SUBTRACT', mid, .5), .8)), .15, .9); col = n.mix(mul(damp, .8), col, P['damp'])
        tide = mul(mul(n.ramp(n.math('PINGPONG', add(mul(wet, 7.), mul(mid, 3.2)), 1.), .62, .95), n.ramp(wet, .12, .5)), n.ramp(big, .36, .56)); col = n.mix(mul(tide, .55), col, P['crust'])  # rings left as the lake dried
        col = n.mix(mul(n.ramp(add(shore, mul(n.math('SUBTRACT', mid, .5), 3.0)), .5, 1.05), .9), col, P['crust'])
        ao = n.new('ShaderNodeAmbientOcclusion', samples=4); ao.inputs['Distance'].default_value = .9; col = n.mix(mul(inv(n.ramp(ao.outputs['AO'], .25, .95)), .55), col, P['rock0'])
        n.put(b.inputs['Base Color'], col); n.put(b.inputs['Roughness'], n.math('SUBTRACT', .92, mul(damp, .4)))
        hgt = add(add(mul(ridge, mul(n.ramp(big, .44, .6), .45)), mul(small, -.4)), add(add(mul(drift, .8), mul(fine, .6)), mul(mid, .9))); hgt = add(hgt, add(mul(mul(cell, pm), .9), mul(mul(steep, n.noise(co, 3.2, 8, .7)), 3.2)))
        bp = n.new('ShaderNodeBump'); bp.inputs['Strength'].default_value = .85; bp.inputs['Distance'].default_value = .13; n.link(hgt, bp.inputs['Height']); n.link(bp.outputs[0], b.inputs['Normal'])
        if self.pal['glow']:  # living veins in the deep clay, near water and rock
            v = n.math('MULTIPLY', mul(small0, n.ramp(n.noise(co, .5, 4), .56, .7)), inv(steep)); n.put(b.inputs['Emission Color'], c4(self.pal['glow'])); n.put(b.inputs['Emission Strength'], mul(v, mul(add(wet, .12), .9)))
        return m

    def brine(self):
        w = bpy.data.materials.new('sea'); w.use_nodes = True; b = next(x for x in w.node_tree.nodes if x.type == 'BSDF_PRINCIPLED'); n = N(w); g = n.new('ShaderNodeNewGeometry').outputs['Position']; P = self.pal
        s = n.new('ShaderNodeVectorMath', operation='MULTIPLY'); n.link(g, s.inputs[0]); s.inputs[1].default_value = (.55, 1.2, 1)
        dm = n.new('ShaderNodeAttribute', attribute_name='deep').outputs['Fac']; deep = n.math('MULTIPLY', dm, .85)
        veil = n.ramp(n.noise(s.outputs[0], 1.1, 9, .7), .56, .72); col = n.mix(n.math('MULTIPLY', n.ramp(n.noise(g, .45, 7), .32, .7), n.math('SUBTRACT', 1.15, deep)), c4(P['brine0']), c4(P['brine1'])); col = n.mix(n.math('MULTIPLY', n.ramp(n.noise(s.outputs[0], .5, 3), .5, .75), .16), col, c4('#8d86a8')); n.put(b.inputs['Base Color'], n.mix(n.math('MULTIPLY', veil, .3), col, c4(P['crust']))); n.put(b.inputs['Roughness'], n.math('ADD', .07, n.math('MULTIPLY', veil, .5)))
        if P['glow']: n.put(b.inputs['Emission Color'], c4(P['glow'])); n.put(b.inputs['Emission Strength'], n.math('MULTIPLY', n.ramp(n.noise(s.outputs[0], 1.7, 8, .7), .54, .74), .5))
        bp = n.new('ShaderNodeBump'); bp.inputs['Strength'].default_value = .6; bp.inputs['Distance'].default_value = .1; n.link(n.math('ADD', n.noise(s.outputs[0], 2.6, 5), n.math('MULTIPLY', n.noise(g, 9, 3), .35)), bp.inputs['Height']); n.link(bp.outputs[0], b.inputs['Normal'])
        kit._parent = None; q = 4; D = self.f['b_in'][::q, ::q]; ny, nx = D.shape; bm = bmesh.new(); bmesh.ops.create_grid(bm, x_segments=nx - 1, y_segments=ny - 1, size=.5); o = finish(bm, w); me = o.data
        c = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', c); c = c.reshape(-1, 3); i, j = np.rint((c[:, 0] + .5) * (nx - 1)).astype(int), np.rint((.5 - c[:, 1]) * (ny - 1)).astype(int)
        c[:, 0] = (i * q + .5) / self.res - self.pad - self.w / 2; c[:, 1] = self.h / 2 - ((j * q + .5) / self.res - self.pad); c[:, 2] = -.2; me.vertices.foreach_set('co', c.ravel())
        me.attributes.new('deep', 'FLOAT', 'POINT').data.foreach_set('value', np.clip(D[j, i] / 2.4, 0, 1).astype(np.float32)); me.update()

    # -- things lying on the ground --
    def inst(self, data, x, y, s, rot=None, dz=0., tilt=0.):
        o = bpy.data.objects.new('i', data); self.col.objects.link(o); r = self.rng; o.scale = s if isinstance(s, tuple) else (s, s, s)
        o.rotation_euler = (r.uniform(-tilt, tilt), r.uniform(-tilt, tilt), r.uniform(0, 6.28) if rot is None else rot); o.location = (x, y, self.z(x, y) + dz); return o

    def scatter(self):
        r = self.rng; P = self.pal; self.col = bpy.data.collections.new('scatter'); bpy.context.scene.collection.children.link(self.col); kit._parent = None; hide = []
        def mat(name, c, bump=.9, vary=.5, salt=.35): return worn(name, c[0], 0, .9, c[1], .7, 0, salt, None, bump=bump, vary=vary, stain=P['rock0'])
        corals = [self.coral(random.Random(60 + k), k % 3 == 0, mat(f'coral{k % 3}', P['coral'][k % 3])) for k in range(12)]
        stone, reef, reef2, reef3, crust = mat('reefstone', P['stone'], 1., .6, .6), mat('reefhead', P['reef'], 1.2, .7, .6), mat('reefhead2', P['coral'][1], 1.2, .6, .5), mat('reefhead3', P['coral'][0], 1.2, .7, .4), mat('crust', (P['crust'], '#fff6ea'), .9, .4, 0)
        def proto(o): hide.append(o); return o.data
        heads = [proto(rock(1.0, (0, 0, -60), (reef, reef2, reef, reef3)[k % 4], 300 + k, 1.25)) for k in range(8)]; stones = [proto(rock(.5, (0, 0, -60), stone, 20 + k, .75)) for k in range(8)]; crusts = [proto(rock(.2, (0, 0, -60), crust, 40 + k, .5)) for k in range(6)]
        planks = [proto(box((r.uniform(.3, .9), r.uniform(.07, .15), .05), (0, 0, -60), M('timber'), bevel=.005)) for _ in range(5)]; shards = [proto(plate([(0, 0), (r.uniform(.2, .45), .05), (r.uniform(.2, .4), .3), (.05, r.uniform(.15, .3))], .03, (0, 0, -60), M('iron'))) for _ in range(4)]
        ribs = [proto(tube([(0, 0, 0), (.1, 0, .3), (.4, 0, .42), (.7, 0, .3)], .045, M('bone'), .02)) for _ in range(2)]
        dots = [proto(ball(.05, (0, 0, -60), glow('spore', P['glow'], 7), sub=2))] if P['glow'] else []
        X0, Y0 = self.w / 2 + 3, self.h / 2 + 3; U = lambda: (r.uniform(-X0, X0), r.uniform(-Y0, Y0)); area = self.w * self.h / 6144; inside = lambda x, y: abs(x) < self.w / 2 - .3 and abs(y) < self.h / 2 - .3
        # Coral heads: the mass of every reef. As big as the rock under them allows, so the view north stays open.
        placed = []
        for _ in range(int(9000 * area)):
            x, y = U(); d = float(self.at('r_in', x, y)); no = float(self.at('north', x, y))
            if d < .28: continue
            s = min(d * .95 + .15, no * .62 + .12, 1.35) * r.uniform(.75, 1.05)
            if s < .3 or any((x - a) ** 2 + (y - b) ** 2 < (.72 * (s + c)) ** 2 for a, b, c in placed[-900:]): continue
            if noise.noise(Vector((x * .16, y * .16, 3))) < -.12 and s > .5: continue  # some stretches stay bare cliff
            placed.append((x, y, s)); self.inst(r.choice(heads), x, y, (s, s, s * r.uniform(.7, 1.1)), dz=-.05 * s)
        # Coral thickets on the rock and spilling from its foot.
        for _ in range(int(5200 * area)):
            x, y = U(); d, out = float(self.at('r_in', x, y)), float(self.at('r_out', x, y))
            if d <= 0 and (out > .75 or r.random() > .5 * math.exp(-out * 2.5)) or float(self.at('b_in', x, y)) > 0 or float(self.at('road', x, y)) > .5: continue
            if noise.noise(Vector((x * .3, y * .3, 9))) < -.16: continue
            s = r.uniform(.4, 1.05) * (1 if d > .4 else .6)
            if d > 0: s = min(s, .35 + .8 * float(self.at('north', x, y)))
            self.inst(r.choice(corals), x, y, (s, s, s * r.uniform(.7, 1.05)))
        for _ in range(int(6500 * area)):  # fallen stones at the foot
            x, y = U(); out = float(self.at('r_out', x, y))
            if 0 < out < 1.3 and r.random() < math.exp(-out * 2.2) and float(self.at('b_in', x, y)) <= 0: self.inst(r.choice(stones), x, y, (.12 + .85 * r.random() ** 2.2) * (1.15 - out * .6), dz=-.03, tilt=.5)
        for _ in range(int(30000 * area)):  # salt crust along the shores
            x, y = U(); o, i = float(self.at('b_out', x, y)), float(self.at('b_in', x, y))
            if noise.noise(Vector((x * .9, y * .9, 2))) > -.02 and ((0 < o < .7 and r.random() < .5 - o * .7) or 0 < i < .12 and r.random() < .5): self.inst(r.choice(crusts), x, y, r.uniform(.15, 1.0) ** 1.4, dz=-.02, tilt=.4)
        # Open ground: small, low, in loose drifts, thinner on the roads.
        for _ in range(int(9000 * area)):
            x, y = U()
            if not inside(x, y) or float(self.at('r_in', x, y)) > 0 or float(self.at('b_in', x, y)) > -0 and float(self.at('b_out', x, y)) <= 0 or float(self.at('road', x, y)) > .55: continue
            c = noise.noise(Vector((x * .22, y * .22, 5))) + .5 * noise.noise(Vector((x * .8, y * .8, 1)))
            if c < .12 or r.random() > .25 + c: continue
            q = r.random()
            if q < .72: self.inst(r.choice(stones), x, y, r.uniform(.05, .2) * (1 if r.random() < .93 else 2), dz=-.01, tilt=.5)
            elif q < .8: self.inst(r.choice(corals), x, y, r.uniform(.14, .3))
            elif q < .9: self.inst(r.choice(planks), x, y, r.uniform(.6, 1.2), dz=.01, tilt=.2)
            elif q < .96: self.inst(r.choice(shards), x, y, r.uniform(.5, 1.), dz=.02, tilt=.8)
            else: self.inst(r.choice(ribs), x, y, r.uniform(.5, 1.1), dz=-.04, tilt=.3)
        if dots:
            for _ in range(int(5200 * area)):
                x, y = U()
                if float(self.at('r_in', x, y)) > 0 or 0 < float(self.at('r_out', x, y)) < .8 or 0 < float(self.at('b_out', x, y)) < 1.2:
                    if noise.noise(Vector((x * .35, y * .35, 7))) > .08: self.inst(dots[0], x, y, r.uniform(.4, 1.3), dz=r.uniform(.05, .35))
        self.corals, self.stones = corals, stones
        for o in hide: o.hide_render = True
        print('objects', len(self.col.objects), 'heads', len(placed))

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

    def tracks(self):
        """Ruts of carts and tanks along the natural roads."""
        m = bpy.data.materials.new('tread'); m.use_nodes = True; n = N(m); b = next(x for x in m.node_tree.nodes if x.type == 'BSDF_PRINCIPLED'); b.inputs['Roughness'].default_value = 1
        uv = n.new('ShaderNodeUVMap', uv_map='u'); s = n.new('ShaderNodeSeparateXYZ'); n.link(uv.outputs[0], s.inputs[0]); g = n.new('ShaderNodeNewGeometry').outputs['Position']; mul = lambda a, c: n.math('MULTIPLY', a, c)
        fv = n.new('ShaderNodeUVMap', uv_map='fade'); fs = n.new('ShaderNodeSeparateXYZ'); n.link(fv.outputs[0], fs.inputs[0]); fade = n.ramp(fs.outputs[0], 0., 1.)
        bars = n.ramp(n.math('PINGPONG', mul(s.outputs[1], 5.5), 1.), .25, .7); e = mul(n.ramp(s.outputs[0], 0, .25), n.math('SUBTRACT', 1., n.ramp(s.outputs[0], .75, 1)))
        b.inputs['Base Color'].default_value = c4(self.pal['soil0']); n.put(b.inputs['Alpha'], mul(mul(mul(e, fade), n.math('ADD', .07, mul(bars, .15))), n.ramp(n.noise(g, .8, 8, .7), .42, .6)))
        r = self.rng; bm = bmesh.new(); bm.loops.layers.uv.new('u'); bm.loops.layers.uv.new('fade'); uvl, fdl = bm.loops.layers.uv['u'], bm.loops.layers.uv['fade']  # a new layer moves the older ones
        used = []
        for road in self.f['roads']:
            p = road[~np.isnan(road[:, 0])]
            fresh = np.array([min((math.dist(c, u) for u in used), default=9) > 1.6 for c in p]); used += [tuple(c) for c in p[::2]]
            if fresh.sum() < 5: continue
            i = np.flatnonzero(fresh); p = p[max(0, i[0] - 2):i[-1] + 3]; L = np.r_[0, np.cumsum(np.hypot(*np.diff(p, axis=0).T))]
            for _ in range(2):
                off, ph, gap, wid0 = r.uniform(-1.0, 1.0), r.uniform(0, 9), r.choice((.4, .62, .68, .85)), r.choice((.07, .13, .17)); t = np.arange(0, L[-1], .2); q = np.stack([np.interp(t, L, p[:, 0]) - self.w / 2, self.h / 2 - np.interp(t, L, p[:, 1])], 1)
                d = np.gradient(q, axis=0) if len(q) > 2 else None
                if d is None: continue
                d /= np.hypot(*d.T)[:, None] + 1e-9; nr = np.stack([-d[:, 1], d[:, 0]], 1); q = q + nr * (off + .5 * np.sin(t * .23 + ph) + .2 * np.sin(t * .61 + 2 * ph))[:, None]
                for sd in (-1, 1):
                    prev = None
                    for k in range(len(q)):
                        wid = wid0; row = [bm.verts.new((*(q[k] + nr[k] * (sd * gap + w)), self.z(*(q[k] + nr[k] * (sd * gap + w))) + .022)) for w in (-wid, wid)]
                        if prev:
                            f = bm.faces.new((prev[0], prev[1], row[1], row[0]))
                            for lp, u in zip(f.loops, ((0, t[k - 1]), (1, t[k - 1]), (1, t[k]), (0, t[k]))): lp[uvl].uv = u; lp[fdl].uv = (min(1, min(u[1], t[-1] - u[1]) / 4.), 0)
                        prev = row
        kit._parent = None; finish(bm, m)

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
            w = z.uniform(.7, 1.3); h = z.uniform(.35, .75) * (1 if z.random() < .85 else .4); box((w, 2.1, h), (u + w / 2, z.uniform(-.06, .06), 0), M('stone'), (z.uniform(-.05, .05), z.uniform(-.06, .06), z.uniform(-.04, .04)), .04); u += w + .04
        for k, h in ((-3.2, 1.75), (-2.1, 1.75), (-1.0, 1.75), (.1, 1.1), (2.9, 1.3)): box((.36, .36, h), (k, .55, .4), M('stone'), (0, z.uniform(-.05, .05), 0), .03, taper=.92); box((.5, .5, .14), (k, .55, .4 + h), M('stone'), bevel=.02)
        for k in (-2.65, -1.55): plate([(-.55, 0), (-.4, 0), (-.28, .26), (0, .4), (.28, .26), (.4, 0), (.55, 0), (.55, .58), (-.55, .58)], .34, (k, .38, 1.95), M('stone'), bevel=.015)
        for k in range(3): box((1.1, .3, .16), (1.4, -1.15 - .26 * k, .34 - .16 * k), M('stone'), bevel=.02)
        for k in (-3.4, -1.4, .4, 3.2): cyl(.13, .1, .36, (k, -.75, .6), M('iron'), (z.uniform(-.2, .2), 0, 0), 10); ball(.14, (k, -.75, .98), M('iron'), sub=2)
        box((.7, .7, .5), (2.1, .1, .5), M('stone'), bevel=.03); cyl(.1, .08, 1.7, (2.1, .1, .9), M('timber'), (0, .12, 0), 8); cyl(.08, .05, 2.4, (2.2, .1, 1.7), M('timber'), (.5, .95, 0), 8); ring(.2, .04, (2.1, -.3, .85), M('iron'), (math.pi / 2, 0, 0))
        for _ in range(12): box((z.uniform(.2, .6), z.uniform(.2, .4), z.uniform(.12, .3)), (z.uniform(-4, 4), z.uniform(-1.7, -1.1), .05), M('stone'), (z.uniform(-.4, .4), z.uniform(-.4, .4), z.uniform(0, 3)), .03)
        kit._parent = None; self.around(x, y, s, 14, 3.0, 1.0)
    def ancre(self, x, y, rot, s, seed):
        g = group('anchor', (x, y, self.z(x, y) + .1), rot, 1.05 * s); g.rotation_euler = (.1, .12, rot); cyl(.15, .11, 3., (0, 0, 0), M('iron'), (0, math.pi / 2, 0), 12); tube([(.6, -1.3, .12), (.1, -.8, 0), (-.12, 0, 0), (.1, .8, 0), (.6, 1.3, .12)], .15, M('iron'), .09)
        for t in (-1, 1): box((.34, .4, .1), (.6, t * 1.28, .08), M('iron'), (0, .3, t * .5), .03)
        ring(.3, .07, (3.2, 0, 0), M('iron')); kit._parent = None
        for k in range(26): t = k * .3; a, b = x + math.cos(rot) * 3.3 + t * math.cos(rot + .5) + .4 * math.sin(t), y + math.sin(rot) * 3.3 + t * math.sin(rot + .5) - .3 * math.sin(t * 1.3); o = ring(.17, .045, (a, b, self.z(a, b) + .05), M('iron'), (0 if k % 2 else 1.2, 0, rot + .5)); o.scale = (1.35, .8, 1)

    def build(self):
        self.mesh(); self.brine(); self.scatter(); self.tracks()
        for k, d in enumerate(self.map['decor']): getattr(self, d['type'])(*self.model(d['x'], d['y']), d['rot'], d['s'], 5 + k)


def ground(id, out, samples, *crop):
    reset(); sc = bpy.context.scene; co = light(sc); G = Ground(id); G.build(); sc.cycles.samples = int(samples); sc.render.use_persistent_data = True; W, H = G.w * PPU, round(G.h * PPU * K)
    def shoot(x0, y0, w, h, path, pct=100):  # pixels of the whole map
        aim(co, (x0 + w / 2 - W / 2) / PPU, (H / 2 - y0 - h / 2) / PPU / K, 0, max(w, h) / PPU); sc.render.resolution_x, sc.render.resolution_y, sc.render.resolution_percentage = w, h, pct; sc.render.filepath = path; bpy.ops.render.render(write_still=True)
    if len(crop) == 1:  # some strips only, so the lock is not held for long
        for k in crop[0].split(','): shoot(0, 1024 * int(k) - MARGIN, W, 1024 + 2 * MARGIN, f'{out}/{id}-strip-{k}.png')
    elif crop:
        a = [float(v) for v in crop[:4]]; shoot(int(a[0] * PPU), int(a[1] * PPU * K), int((a[2] - a[0]) * PPU), int((a[3] - a[1]) * PPU * K), f'{out}/{id}-essai.png', int(crop[4]) if len(crop) > 4 else 100)
    else:
        for k in range(math.ceil(H / 1024)): shoot(0, 1024 * k - MARGIN, W, 1024 + 2 * MARGIN, f'{out}/{id}-strip-{k}.png')


# ---- props -------------------------------------------------------------------

def sel(size):
    cry = worn('crystal', '#bfeee8', 0, .18, '#ffffff', .6, 0, 0, None, bump=.15, vary=.35, stain='#6fa9a6'); crust = worn('crust', '#d9c8b6', 0, .8, '#fff6ea', .5, 0, 0, None, bump=.9, vary=.5); r = random.Random(3 + size); s, n = ((.42, 3), (.72, 5), (1.0, 8))[size]
    crystal_cluster((0, 0, 0), cry, 11 + size, s * 1.05)
    for k in range(n): a = k * 2.4 + r.random(); d = r.uniform(.35, .62) * (.7 + .4 * size); crystal_cluster((math.cos(a) * d, math.sin(a) * d * .9, 0), cry, 30 + 7 * size + k, s * r.uniform(.28, .5))
    for k in range(10 + 9 * size): a, d = r.uniform(0, 6.3), r.uniform(.1, .5 + .24 * size); rock(r.uniform(.05, .16), (math.cos(a) * d, math.sin(a) * d, 0), crust, k, .45)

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

PROPS = {'sel': (sel, 3, 4.6, .4), 'relique': (relique, 1, 13, 1.8), 'epave': (epave, 2, 6.4, .4)}
def props(out, samples, *names):
    for name in names or PROPS:
        make, frames, span, mid = PROPS[name]; os.makedirs(f'{out}/{name}', exist_ok=True)
        for k in range(frames):
            reset(); sc = bpy.context.scene; co = light(sc); sc.cycles.samples = int(samples); sc.render.film_transparent = True; sc.render.image_settings.color_mode = 'RGBA'; aim(co, 0, 0, mid, span); sc.render.resolution_x = sc.render.resolution_y = round(span * PPU)
            kit._parent = None; f = box((60, 60, .01), (0, 0, -.012), M('slab'), bevel=0); f.is_shadow_catcher = True; make(k); sc.render.filepath = f'{os.path.abspath(out)}/{name}/00-{k:02d}.png'; bpy.ops.render.render(write_still=True)

{'ground': ground, 'props': props}[ARG[0]](*ARG[1:]); print('BAKED', *ARG)
