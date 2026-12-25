import { type Application, Container, Rectangle, Sprite, Text, Texture, TilingSprite } from 'pixi.js'
import { DEFS } from '../sim/defs.ts'
import { CELL, FP, type Army, type Entity, type Ghost, type Sim, type SimEvent } from '../sim/types.ts'
import { FogView } from './fogview.ts'
import { canvas, makeFx, type FxArt } from './fxart.ts'
import { grade } from './grade.ts'
import { Ground } from './ground.ts'
import { REMAINS, type Look } from './looks.ts'
import { K, LIFT, PPU, type Frame, type Sheets } from './sheets.ts'

const HEADS = 16, TAU = Math.PI * 2, MAX_PARTS = 1100
export const COLORS = { bone: 0xf0dcb4, red: 0xff5a48, teal: 0x45e6dc, brass: 0xd6a75a, good: 0xb7c26a, bad: 0xd8442e, salt: 0xa8f0ea }
interface Actor { body: Sprite; shade: Sprite; head: number; phase: number; key: string; flash: number; alpha: number; crop: Texture | null; scaffold: Sprite | null; label: Text | null; look: Look; seen: boolean; shots: number }
interface Particle { s: Sprite; age: number; life: number; tick: (p: Particle, k: number, dt: number) => void }
interface Collapse { s: Sprite; f: Frame; tex: Texture; bottom: number; age: number; x: number; y: number; w: number; h: number }
export interface Camera { x: number; y: number; zoom: number }

/** Draws one Sim as one army sees it. World space is ground pixels, squashed by K vertically. */
export class WorldView {
  readonly scene = new Container(); readonly root = new Container(); readonly overlay = new Container(); readonly selected = new Set<number>()
  ground: Ground | null = null; fog: FogView | null = null; shake = 0; time = 0; me: 0 | 1 = 0; hover = -1
  private sim: Sim | null = null; private art: FxArt; private grading!: ReturnType<typeof grade>
  private decals = new Container(); private shades = new Container(); private marks = new Container(); private actors = new Container(); private air = new Container(); private lights = new Container(); private bars = new Container()
  private haze: TilingSprite; private clouds: TilingSprite; private vignette: Sprite
  private units = new Map<number, Actor>(); private ghosts = new Map<number, Sprite>(); private parts: Particle[] = []; private falls: Collapse[] = []; private pool: Sprite[] = []
  private salt: { s: Sprite; i: number; base: number; full: number }[] = []; private relics: { s: Sprite; lamp: Sprite; x: number; y: number }[] = []; private wrecks: { s: Sprite; x: number; y: number }[] = []; private fires: { x: number; y: number; until: number }[] = []
  private rects: Sprite[] = []; private rectN = 0; private rings: Sprite[] = []; private ringN = 0; private lampN = 0; private lampPool: Sprite[] = []; private scaffolds = new Map<string, Texture>()
  private box = { l: 0, r: 0, t: 0, b: 0 }

  constructor(readonly app: Application, readonly sheets: Sheets) {
    this.art = makeFx(); this.actors.sortableChildren = true; this.lights.blendMode = 'add'
    this.haze = new TilingSprite({ texture: this.art.haze }); this.haze.tileScale.set(3.4, 1.9); this.haze.alpha = 0.42
    this.clouds = new TilingSprite({ texture: this.art.cloud }); this.clouds.tileScale.set(5, 3.2); this.vignette = new Sprite(this.art.vignette)
    this.scene.addChild(this.root); app.stage.addChild(this.scene, this.overlay, this.vignette); app.stage.eventMode = 'none'
  }
  get height() { return this.sim ? this.sim.map.h * CELL * K : 1 }
  get width() { return this.sim ? this.sim.map.w * CELL : 1 }

  open(sim: Sim, me: 0 | 1, reveal = false) {
    this.close(); this.sim = sim; this.me = me; const m = sim.map
    this.ground = new Ground(m); this.fog = new FogView(m.w, m.h); this.fog.reveal = reveal; this.grading = grade(this.fog.source, this.art.noise); (this.grading.view.uniforms.uGrid as Float32Array).set([m.w, m.h, CELL, CELL * K])
    this.haze.width = this.clouds.width = this.width; this.haze.height = this.clouds.height = this.height
    this.root.addChild(this.ground.root, this.decals, this.shades, this.marks, this.actors, this.air, this.lights, this.clouds, this.haze, this.bars)
    this.scene.filters = [this.grading.filter]; this.scene.filterArea = new Rectangle(0, 0, 1, 1)
    m.salt.forEach((q, i) => { const s = new Sprite(this.art.crystals[(q.x * 7 + q.y * 13) % 6]), j = (q.x * 31 + q.y * 17) % 11; s.anchor.set(0.5, 0.82); s.position.set((q.x + 0.5) * CELL + j * 2 - 10, (q.y + 0.62) * CELL * K + (j % 5) * 3 - 6); s.zIndex = (q.y + 0.6) * CELL; this.actors.addChild(s); this.salt.push({ s, i, base: 0.72 + j * 0.035, full: q.amount || 1 }) })
    m.relics.forEach(q => { const x = (q.x + 0.5) * CELL, y = (q.y + 0.5) * CELL, own = ['relique', 'phare-ancien', 'relic'].find(n => this.sheets.has(n)), set = own ?? this.sheets.sheet('phare', 0), l = this.sheets.look(own ?? 'phare'), s = this.stand(set, x, y, l.mid, this.actors); this.stand(set + '-ombre', x, y, l.mid, this.shades); if (!own) s.tint = 0xb9b2c4; this.relics.push({ s, lamp: this.glow(x, y, 3.9, 260, 0xffffff), x, y }) })
    m.wrecks.forEach((q, k) => { const x = (q.x + 0.5) * CELL, y = (q.y + 0.5) * CELL, set = ['epave-lourd', 'epave-teal'].find(n => this.sheets.has(n)); if (!set) return; const s = this.stand(set, x, y, 0.6, this.actors, `00-0${k % 4}`); this.wrecks.push({ s, x, y }) })
    this.fog.update(sim.fog[me], 0, true)
  }
  close() {
    if (!this.sim) return
    for (const c of [this.decals, this.shades, this.marks, this.actors, this.air, this.lights, this.bars]) for (const q of c.removeChildren()) q.destroy()
    for (const a of this.units.values()) a.crop?.destroy(); for (const f of this.falls) f.tex.destroy()
    this.scene.filters = []; this.grading?.filter.destroy(); this.ground?.root.removeFromParent(); this.ground?.destroy(); this.fog?.source.destroy()
    this.units.clear(); this.ghosts.clear(); this.selected.clear(); this.parts = []; this.falls = []; this.pool = []; this.salt = []; this.relics = []; this.wrecks = []; this.fires = []; this.rects = []; this.rings = []; this.lampPool = []; this.tools = []; this.rectN = this.ringN = this.lampN = 0; this.sim = null; this.shake = 0; this.hover = -1
  }

  // Small makers
  private dress(s: Sprite, f: Frame) { s.texture = f.texture; s.anchor.set(f.ax, f.ay); s.scale.set(f.scale) }
  private stand(set: string, x: number, y: number, mid: number, layer: Container, f = '00-00'): Sprite { const s = new Sprite(), q = this.sheets.frame(`${set}/${f}`) ?? this.sheets.frame(`${set}/00-00`); if (q) this.dress(s, q); else s.texture = Texture.EMPTY; s.position.set(x, y * K - mid * LIFT); s.zIndex = y; layer.addChild(s); return s }
  private glow(x: number, y: number, z: number, r: number, color: number): Sprite { const s = new Sprite(this.art.glow); s.anchor.set(0.5); s.tint = color; s.position.set(x, y * K - z * LIFT); s.width = r * 2; s.height = r * 1.6; this.lights.addChild(s); return s }
  private take(t: Texture, layer: Container): Sprite { const s = this.pool.pop() ?? new Sprite(); s.texture = t; s.anchor.set(0.5); s.rotation = 0; s.alpha = 1; s.tint = 0xffffff; s.scale.set(1); s.visible = true; layer.addChild(s); return s }
  private add(s: Sprite, life: number, tick: Particle['tick']) { if (this.parts.length > MAX_PARTS) this.drop(this.parts.shift()!.s); this.parts.push({ s, age: 0, life, tick }) }
  private drop(s: Sprite) { s.removeFromParent(); if (this.pool.length < 1500) this.pool.push(s); else s.destroy() }
  /** In sight now, and on screen with some margin. */
  private shows(x: number, y: number, pad = 260): boolean {
    const b = this.box; if (x < b.l - pad || x > b.r + pad || y * K < b.t - pad || y * K > b.b + pad) return false
    return this.lit(x, y)
  }
  lit(x: number, y: number): boolean { const s = this.sim!; if (this.fog!.reveal) return true; const cx = Math.floor(x / CELL), cy = Math.floor(y / CELL); return s.fog[this.me][cy * s.map.w + cx] === 2 }

  // Effects
  puff(x: number, y: number, z: number, size: number, life: number, tint: number, alpha: number, vx = 26, vz = 30) {
    const s = this.take(this.art.puffs[Math.floor(Math.random() * 4)], this.air); s.position.set(x, y * K - z * LIFT); s.tint = tint; s.rotation = Math.random() * 6; s.alpha = 0; const spin = Math.random() * 0.5 - 0.25
    this.add(s, life, (p, k, dt) => { p.s.x += vx * dt; p.s.y -= vz * (1 - k * 0.6) * dt; p.s.rotation += spin * dt; p.s.scale.set((size / 128) * (0.4 + 1.3 * Math.sqrt(k))); p.s.alpha = alpha * Math.min(1, k * 7) * (1 - k) ** 1.3 })
  }
  private pop(x: number, y: number, z: number, r: number, color: number, life: number, a = 1) { const s = this.take(this.art.glow, this.lights); s.tint = color; s.position.set(x, y * K - z * LIFT); s.scale.set(r / 64, (r / 64) * 0.8); this.add(s, life, (p, k) => { p.s.alpha = a * (1 - k) ** 2 }) }
  private flame(x: number, y: number, z: number, size: number) { const s = this.take(this.art.flames[Math.floor(Math.random() * 3)], this.lights); s.anchor.set(0.5, 0.8); s.position.set(x, y * K - z * LIFT); const m = Math.random() < 0.5 ? -1 : 1, q = size / 96; s.alpha = 0; this.add(s, 0.45 + Math.random() * 0.3, (p, k, dt) => { p.s.y -= 26 * dt; p.s.scale.set(q * m * (0.7 + k * 0.3), q * (0.7 + k * 0.7)); p.s.alpha = Math.min(1, k * 6) * (1 - k) }) }
  private decal(t: Texture, x: number, y: number, r: number, alpha: number) { const s = new Sprite(t); s.anchor.set(0.5); s.position.set(x, y * K); s.width = r * 2; s.height = r * 2 * K; if (Math.random() < 0.5) s.scale.x *= -1; s.alpha = alpha; this.keep(s) }
  private keep(s: Sprite) { this.decals.addChild(s); if (this.decals.children.length > 420) this.decals.removeChildAt(0).destroy() }
  private sparks(x: number, y: number, n: number, color = 0xffb060, force = 1) {
    for (let i = 0; i < n; i++) { const e = this.take(this.art.glow, this.lights); e.tint = color; e.scale.set((5 + Math.random() * 8) / 128); e.position.set(x, y * K - 20); const a = Math.random() * TAU, q = (60 + Math.random() * 260) * force; let vy = (-120 - Math.random() * 260) * force; this.add(e, 0.5 + Math.random() * 0.6, (p, k, dt) => { vy += 620 * dt; p.s.x += Math.cos(a) * q * dt; p.s.y += (Math.sin(a) * q * K * 0.5 + vy) * dt; p.s.alpha = 1 - k }) }
  }
  burst(x: number, y: number, size: number, scorch = true) {
    const v = Math.floor(Math.random() * 3), first = this.sheets.frame(`burst-${v}/00-00`)
    if (first) { const s = this.take(first.texture, this.air), m = Math.random() < 0.5 ? -1 : 1; s.position.set(x, y * K - 1.2 * LIFT * size); s.alpha = 0; this.add(s, 1.5, (p, k) => { const f = this.sheets.frame(`burst-${v}/${String(Math.min(17, Math.floor(k * 18))).padStart(2, '0')}-00`); if (f) { this.dress(p.s, f); p.s.alpha = 1; p.s.scale.set(size * m, size) } }) }
    this.pop(x, y, 0.4, 330 * size, 0xff8a3a, 0.5, 0.9); this.pop(x, y, 0.8, 120 * size, 0xfff0d0, 0.16, 1); if (scorch) this.decal(this.art.scorches[v], x, y, 78 * size, 0.85); this.sparks(x, y, Math.round(10 * size))
    for (let i = 0; i < 6 * size; i++) { const a = Math.random() * TAU; this.puff(x + Math.cos(a) * 30, y + Math.sin(a) * 30, 0.2, 90 * size, 1.4, 0xcaa88e, 0.5, Math.cos(a) * 95, -Math.sin(a) * 55 + 14) }
  }
  private shot(f: SimEvent) {
    const d = DEFS[f.def], id = d.id, v = this.units.get(f.id), look = this.sheets.look(id), guns = (v && this.sim!.entities.get(f.id)?.deployed && look.deployedGuns) || look.guns, [gr, gl, gz0] = guns[(v ? v.shots++ : 0) % (guns.length || 1)] ?? [0.8, 0, 1], gz = gz0 + (d.air && this.sheets.borrowed(id) ? 3 : 0), a = Math.atan2(f.ty - f.y, f.tx - f.x), x = f.x + (Math.cos(a) * gr + Math.sin(a) * gl) * PPU, y = f.y + (Math.sin(a) * gr - Math.cos(a) * gl) * PPU, heavy = (d.weapon?.splash ?? 0) > 0, sa = Math.atan2((f.ty - y) * K + gz * LIFT, f.tx - x)
    if (id === 'brulesel') { for (let i = 0; i < 5; i++) { const s = this.take(this.art.flames[i % 3], this.lights), dx = f.tx - x, dy = (f.ty - y) * K + gz * LIFT, j = Math.random() * 30 - 15; s.position.set(x, y * K - gz * LIFT); s.alpha = 0; s.rotation = Math.random() * 6; this.add(s, 0.36 + i * 0.05, (p, k) => { p.s.position.set(x + dx * k + j * k, y * K - gz * LIFT + dy * k + j * k * 0.5); p.s.scale.set(0.2 + k * 0.95); p.s.alpha = Math.min(1, k * 8) * (1 - k) * 0.95 }) } this.pop(x, y, 0.5, 170, 0xff7a30, 0.35, 0.6); return }
    const s = this.take(this.art.flashes[Math.floor(Math.random() * 3)], this.lights); s.anchor.set(0.2, 0.5); s.rotation = sa; s.scale.set(heavy ? 1.05 : 0.42, heavy ? 0.8 : 0.32); s.position.set(x, y * K - gz * LIFT); this.add(s, heavy ? 0.13 : 0.08, (p, k) => { p.s.alpha = 1 - k * k })
    this.pop(x, y, 0.3, heavy ? 230 : 90, id === 'corne' ? 0x9fe8ff : 0xff9a48, heavy ? 0.2 : 0.1, heavy ? 0.75 : 0.35)
    const x1 = f.tx, y0 = y * K - gz * LIFT, y1 = f.ty * K - 0.6 * LIFT, life = Math.max(0.05, f.ticks / 20)
    if (id === 'corne') { for (let i = 0; i < 3; i++) { const r = this.take(this.art.ring, this.lights); r.tint = 0xa8e4ff; r.rotation = sa; r.alpha = 0; this.add(r, 0.45 + i * 0.12, (p, k) => { p.s.position.set(x + (x1 - x) * k, y0 + (y1 - y0) * k); p.s.scale.set(0.05 + k * 0.12, 0.12 + k * 0.4); p.s.alpha = (1 - k) * 0.7 }) } return }
    if (id === 'penitent') { this.sparks(x, y, 5, 0xffd090, 0.5); return }
    const lob = id === 'bombarde' ? 260 : 0, t = this.take(this.art.tracer, this.lights); t.anchor.set(1, 0.5); t.rotation = sa; t.position.set(x, y0); t.scale.set(heavy ? 0.9 : id === 'veuve' ? 1.2 : 0.5, heavy ? 0.8 : 0.35); if (id === 'harponneur') t.tint = 0xd8d0c8
    this.add(t, life, (p, k) => { const px = p.s.x, py = p.s.y; p.s.position.set(x + (x1 - x) * k, y0 + (y1 - y0) * k - Math.sin(k * Math.PI) * lob); if (lob) p.s.rotation = Math.atan2(p.s.y - py, p.s.x - px) })
    if (heavy) { for (let i = 0; i < 4; i++) this.puff(x + Math.cos(a) * i * 14, y + Math.sin(a) * i * 14, gz, 70, 1.1, 0xb9a494, 0.5, Math.cos(a) * 50 + 14, 16); if (v && d.kind === 'unit') v.flash = 1; if (id === 'ossuaire' || id === 'bombarde') this.shake = Math.max(this.shake, 4) } else if (Math.random() < 0.5) this.puff(x, y, gz, 34, 0.7, 0xc8b8a8, 0.4)
  }
  private event(f: SimEvent) {
    const d = DEFS[f.def]
    if (f.kind === 'shot') { if (this.shows(f.x, f.y) || this.shows(f.tx, f.ty)) this.shot(f); return }
    if (f.kind === 'death') { this.death(f); return }
    if (!this.shows(f.x, f.y)) return
    if (f.kind === 'hit') {
      if (d?.id === 'brulesel') { this.fires.push({ x: f.x, y: f.y, until: this.time + 1.2 }); if (this.fires.length > 60) this.fires.shift(); if (Math.random() < 0.2) this.decal(this.art.scorches[0], f.x, f.y, 44, 0.5) }
      else if (d?.id === 'corne') this.pop(f.x, f.y, 0.4, 120, 0x9fe8ff, 0.3, 0.6)
      else if (d?.weapon?.splash) { this.burst(f.x, f.y, d.id === 'ossuaire' || d.id === 'bombarde' ? 1.2 : d.id === 'phare' || d.id === 'penitent' ? 0.55 : 0.78); if (d.id === 'ossuaire' || d.id === 'bombarde') this.shake = Math.max(this.shake, 4) }
      else { this.puff(f.x, f.y, 0.4, 30, 0.6, 0xd8c0a8, 0.5); if (Math.random() < 0.4) this.pop(f.x, f.y, 0.6, 26, 0xffb060, 0.1) }
    } else if (f.kind === 'heal') { const s = this.take(this.art.glow, this.lights), x = f.tx || f.x, y = f.ty || f.y; s.tint = 0x9af0a0; s.scale.set(0.16); s.position.set(x + Math.random() * 24 - 12, y * K - 30); this.add(s, 0.8, (p, k, dt) => { p.s.y -= 40 * dt; p.s.alpha = 1 - k }) }
    else if (f.kind === 'deposit') { for (let i = 0; i < 5; i++) this.puff(f.x + Math.random() * 40 - 20, f.y, 0.8, 50, 1.1, 0xeafffb, 0.6, Math.random() * 40 - 20, 30) }
    else if (f.kind === 'loot') { this.sparks(f.x, f.y, 14, COLORS.salt, 0.7); this.pop(f.x, f.y, 0.5, 200, COLORS.salt, 0.7, 0.8) }
    else if (f.kind === 'relic') this.pop(f.x, f.y, 3.6, 460, f.army === 1 ? COLORS.teal : COLORS.red, 1.6, 0.9)
    else if (f.kind === 'sold') { const w = (d?.w ?? 3) * 31, h = (d?.h ?? 3) * 31; for (let i = 0; i < 30; i++) this.puff(f.x + (Math.random() * 2 - 1) * w, f.y + (Math.random() * 2 - 1) * h, 0.3 + Math.random(), 120, 1.6, 0xd8b89c, 0.65, Math.random() * 80 - 40, 26); this.sparks(f.x, f.y, 12, COLORS.salt, 0.6) }
    else if (f.kind === 'placed') { const w = ((d?.w ?? 2) * CELL) / 2, h = ((d?.h ?? 2) * CELL) / 2; for (let i = 0; i < 26; i++) { const a = Math.random() * TAU; this.puff(f.x + Math.cos(a) * w, f.y + Math.sin(a) * h, 0.1, 110, 1.5, 0xd8b89c, 0.6, Math.cos(a) * 60, 14 - Math.sin(a) * 26) } this.shake = Math.max(this.shake, 3) }
    else if (f.kind === 'rejeu') { this.pop(f.x, f.y, 0.5, 700, 0xb48aff, 1.8, 1); for (let i = 0; i < 40; i++) { const a = Math.random() * TAU, r = Math.random() * 280; this.puff(f.x + Math.cos(a) * r, f.y + Math.sin(a) * r, 0.1, 100, 2.4, 0xb9a0e8, 0.6, 0, 60) } this.shake = 8 }
  }
  private death(f: SimEvent) {
    const d = DEFS[f.def], v = this.units.get(f.id)
    if (!(v ? v.seen : true) || !this.lit(f.x, f.y)) return
    if (d.kind === 'building') { this.collapse(f, v); return }
    if (d.radius < 30) { this.decal(this.art.bloods[Math.floor(Math.random() * 2)], f.x, f.y, 34 + Math.random() * 16, 0.9); this.remains('mort', f, 0xe0d2c8); return }
    this.burst(f.x, f.y, d.id === 'ossuaire' ? 2 : 1.3); this.shake = Math.max(this.shake, 9); this.remains(this.sheets.look(d.id).remains, f, 0xc0b0a8)
    this.fires.push({ x: f.x, y: f.y, until: this.time + 9 })
  }
  private remains(kind: string, f: SimEvent, tint: number) {
    const r = REMAINS[kind], army = f.army === 1 ? 'teal' : 'red', set = [r?.army ? `${kind}-${army}` : kind, kind.startsWith('epave') ? 'epave-teal' : ''].find(n => n && this.sheets.has(n)); if (!set) return
    const s = this.stand(set, f.x, f.y, r?.mid ?? 0.6, this.decals, `00-0${Math.floor(Math.random() * (r?.heads ?? 4))}`); s.tint = set === 'epave-teal' ? 0x8a7a72 : tint; this.keep(s)
  }
  private collapse(f: SimEvent, v?: Actor) {
    const d = DEFS[f.def], w = d.w! * CELL, h = d.h! * CELL, q = this.sheets.frame(`${this.sheets.sheet(d.id, f.army)}/00-00`); this.shake = Math.max(this.shake, 14)
    for (let i = 0; i < 2 + d.w! / 2; i++) { const x = f.x + (Math.random() - 0.5) * w * 0.7, y = f.y + (Math.random() - 0.5) * h * 0.6; let done = false; this.add(this.take(Texture.EMPTY, this.air), 0.1 + i * 0.16, (_p, k) => { if (k > 0.7 && !done) { done = true; this.burst(x, y, 1 + Math.random() * 0.7) } }) }
    for (let i = 0; i < 5; i++) this.decal(this.art.scorches[i % 3], f.x + (Math.random() - 0.5) * w * 0.6, f.y + (Math.random() - 0.5) * h * 0.6, 90 + Math.random() * 60, 0.95)
    this.remains(this.sheets.look(d.id).remains, f, 0xffffff)
    for (let i = 0; i < 4; i++) this.fires.push({ x: f.x + (Math.random() - 0.5) * w * 0.6, y: f.y + (Math.random() - 0.5) * h * 0.6, until: this.time + 8 + Math.random() * 8 })
    if (q) { const r = q.texture.frame, tex = new Texture({ source: q.texture.source, frame: r.clone(), dynamic: true }), s = new Sprite(tex); s.anchor.set(q.ax, 1); s.zIndex = f.y; s.tint = 0xb8a8a0; this.actors.addChild(s); this.falls.push({ s, f: q, tex, bottom: f.y * K - (v?.look.mid ?? this.sheets.look(d.id).mid) * LIFT + (1 - q.ay) * r.height, age: 0, x: f.x, y: f.y, w, h }) }
  }
  private scaffold(w: number, h: number, z: number): Texture {
    const key = `${w}x${h}`, old = this.scaffolds.get(key); if (old) return old
    const W = w * CELL, H = h * CELL * K, Z = z * LIFT, [c, g] = canvas(W + 40, Math.ceil(H + Z + 40)); g.translate(20, Z + 20); g.lineCap = 'round'
    const line = (x0: number, y0: number, x1: number, y1: number, t: number) => { for (const [s, l, o] of [['rgba(28,14,18,.85)', t + 3, 0], ['#a07a58', t, 0], ['rgba(255,220,170,.5)', 1, -1]] as [string, number, number][]) { g.strokeStyle = s; g.lineWidth = l; g.beginPath(); g.moveTo(x0 + o, y0 + o); g.lineTo(x1 + o, y1 + o); g.stroke() } }
    for (const y of [0, H]) { for (let i = 0; i <= w; i++) line(i * CELL, y, i * CELL + ((i * 7) % 5) - 2, y - Z * (0.8 + ((i * 13) % 7) / 30), 5); for (let q = 1; q <= 3; q++) line(-8, y - (Z * q) / 4, W + 8, y - (Z * q) / 4 + (q % 2 ? 4 : -3), 4); for (let i = 0; i < w; i += 2) line(i * CELL, y, (i + 1) * CELL, y - Z * 0.5, 3) }
    for (const x of [0, W]) for (let q = 1; q <= 3; q++) line(x, -(Z * q) / 4, x, H - (Z * q) / 4, 4)
    const t = Texture.from(c); this.scaffolds.set(key, t); return t
  }

  // Marks reused every frame
  private rect(x: number, y: number, w: number, h: number, color: number, alpha = 1) { let s = this.rects[this.rectN]; if (!s) { s = new Sprite(Texture.WHITE); this.rects.push(s); this.bars.addChild(s) } this.rectN++; s.visible = true; s.position.set(x, y); s.width = w; s.height = h; s.tint = color; s.alpha = alpha }
  private ring(x: number, y: number, r: number, color: number, alpha = 1) { let s = this.rings[this.ringN]; if (!s) { s = new Sprite(this.art.ring); s.anchor.set(0.5); this.rings.push(s); this.marks.addChild(s) } this.ringN++; s.visible = true; s.position.set(x, y * K); s.scale.set(r / 118, (r / 118) * K); s.tint = color; s.alpha = alpha }
  private tools: Sprite[] = []; private toolN = 0; private toolArt: Texture | null = null
  private wrench(x: number, y: number) {
    if (!this.toolArt) { const [c, g] = canvas(64, 64); g.lineJoin = 'round'; for (const [w, col] of [[7, '#17121a'], [0, '#ffd98a']] as [number, string][]) { g.beginPath(); g.moveTo(10, 54); g.lineTo(32, 32); g.bezierCurveTo(26, 16, 40, 4, 54, 9); g.lineTo(43, 20); g.lineTo(46, 27); g.lineTo(53, 28); g.lineTo(60, 16); g.bezierCurveTo(63, 32, 50, 44, 38, 38); g.lineTo(17, 60); g.closePath(); if (w) { g.lineWidth = w; g.strokeStyle = col; g.stroke() } else { g.fillStyle = col; g.fill() } } this.toolArt = Texture.from(c) }
    let s = this.tools[this.toolN]; if (!s) { s = new Sprite(this.toolArt); s.anchor.set(0.3, 0.7); this.tools.push(s); this.bars.addChild(s) } this.toolN++; s.visible = true; s.position.set(x, y); s.rotation = Math.sin(this.time * 6) * 0.35; s.scale.set(1.1)
  }
  private lamp(x: number, y: number, z: number, r: number, color: number, a: number) { let s = this.lampPool[this.lampN]; if (!s) { s = new Sprite(this.art.glow); s.anchor.set(0.5); this.lampPool.push(s); this.lights.addChildAt(s, 0) } this.lampN++; s.visible = true; s.position.set(x, y * K - z * LIFT); s.scale.set(r / 64, r / 80); s.tint = color; s.alpha = a }

  private make(e: Entity): Actor {
    const d = DEFS[e.def], body = new Sprite(), shade = new Sprite(); this.actors.addChild(body); this.shades.addChild(shade); let label: Text | null = null
    if (this.sheets.borrowed(d.id)) { label = new Text({ text: d.name, style: { fontFamily: 'Spectral, Georgia, serif', fontSize: 17, fontWeight: '600', fill: 0xf4e6cc, stroke: { color: 0x17121a, width: 4 } } }); label.anchor.set(0.5, 1); this.bars.addChild(label) }
    return { body, shade, head: (e.facing / 65536) * HEADS, phase: Math.random() * 6, key: '', flash: 0, alpha: this.time < 0.1 ? 1 : 0, crop: null, scaffold: null, label, look: this.sheets.look(d.id), seen: false, shots: 0 }
  }
  private free(id: number, v: Actor) { v.body.destroy(); v.shade.destroy(); v.scaffold?.destroy(); v.label?.destroy(); v.crop?.destroy(); this.units.delete(id); this.selected.delete(id) }
  private hide(v: Actor) { v.body.visible = v.shade.visible = false; if (v.scaffold) v.scaffold.visible = false; if (v.label) v.label.visible = false }

  /** `a` blends the last two ticks, so motion is smooth at any refresh rate. */
  draw(a: number, dt: number, cam: Camera, w: number, h: number) {
    const sim = this.sim; if (!sim) return
    this.time += dt; this.rectN = this.ringN = this.lampN = this.toolN = 0
    const sx = w / 2 - cam.x * cam.zoom + (Math.random() - 0.5) * this.shake, sy = h / 2 - cam.y * cam.zoom + (Math.random() - 0.5) * this.shake
    for (const c of [this.root, this.overlay]) { c.scale.set(cam.zoom); c.position.set(sx, sy) }
    this.scene.filterArea!.width = w; this.scene.filterArea!.height = h; this.vignette.width = w; this.vignette.height = h
    const box = (this.box = { l: cam.x - w / 2 / cam.zoom, r: cam.x + w / 2 / cam.zoom, t: cam.y - h / 2 / cam.zoom, b: cam.y + h / 2 / cam.zoom })
    const u = this.grading.view.uniforms; (u.uCam as Float32Array).set([sx, sy, cam.zoom, 0]); u.uTime = this.time; this.grading.view.update(); this.fog!.update(sim.fog[this.me], dt)
    if (this.ground!.baked) for (const t of this.ground!.root.children.slice(1)) t.visible = t.x < box.r && t.x + 1024 > box.l && t.y < box.b && t.y + 1024 > box.t
    for (const [id, v] of this.units) if (!sim.entities.has(id)) this.free(id, v)
    for (const e of sim.entities.values()) this.actor(sim, e, a, dt, cam.zoom)
    this.scenery(sim, dt); this.particles(dt)
    for (let i = this.rectN; i < this.rects.length; i++) this.rects[i].visible = false
    for (let i = this.ringN; i < this.rings.length; i++) this.rings[i].visible = false
    for (let i = this.toolN; i < this.tools.length; i++) this.tools[i].visible = false
    for (let i = this.lampN; i < this.lampPool.length; i++) this.lampPool[i].visible = false
    this.haze.tilePosition.x += dt * 16; this.haze.tilePosition.y += dt * 2; this.clouds.tilePosition.x += dt * 22; this.clouds.tilePosition.y += dt * 5; this.shake = Math.max(0, this.shake - dt * 26)
  }

  private actor(sim: Sim, e: Entity, a: number, dt: number, zoom: number) {
    const d = DEFS[e.def]; let v = this.units.get(e.id); const mine = e.army === this.me, seen = mine || this.fog!.reveal || sim.sees(this.me, e.id)
    if (!v) { if (!seen) return; v = this.make(e); this.units.set(e.id, v) }
    v.seen = seen; v.alpha = Math.min(1, Math.max(0, v.alpha + (seen ? dt : -dt) * 4)); if (!v.alpha && !seen) { this.hide(v); return }
    // Soldiers keep a small offset and heading of their own, so ranks look like a crowd
    const loose = d.kind === 'unit' && d.radius < 30, x = (e.px + (e.x - e.px) * a) / FP + (loose ? ((e.id * 37) % 23) - 11 : 0), y = (e.py + (e.y - e.py) * a) / FP + (loose ? ((e.id * 53) % 23) - 11 : 0), big = d.kind === 'building' ? d.w! * CELL * 0.8 : d.radius * 2 + 120, z = d.air ? (v.label ? 3.1 : 0) + Math.sin(this.time * 2 + e.id) * 0.12 : 0, b = this.box
    if (x < b.l - big || x > b.r + big || y * K < b.t - big || y * K > b.b + big + 200) { this.hide(v); return }
    v.body.visible = v.shade.visible = true
    const foot = d.radius < 30 && d.kind === 'unit', dx = (e.x - e.px) / FP, dy = (e.y - e.py) / FP, moving = Math.hypot(dx, dy) > 0.4, want = ((e.facing / 65536) * HEADS + (loose && !moving ? ((e.id * 29) % 5) * 0.4 - 0.8 : 0) + HEADS) % HEADS
    const turn = ((want - v.head + HEADS * 1.5) % HEADS) - HEADS / 2; v.head = (v.head + Math.sign(turn) * Math.min(Math.abs(turn), dt * (foot ? 30 : 14)) + HEADS) % HEADS
    if (v.look.walk > 1 && moving) v.phase = (v.phase + dt * (v.look.pace || 9)) % (v.look.walk || 1)
    const set = this.sheets.sheet(e.deployed && v.look.deployed && this.sheets.has(`${v.look.deployed}-red`) ? v.look.deployed : d.id, e.army), hd = String(Math.round(v.head) % HEADS).padStart(2, '0'), fr = d.kind === 'building' ? '00-00' : `${v.look.walk > 1 ? `0${Math.floor(v.phase)}` : '00'}-${hd}`, key = `${set}/${fr}`, mid = v.look.mid, up = d.kind === 'building' ? e.built / 1000 : 1
    if (up < 1 || key !== v.key) {
      const f = this.sheets.frame(key) ?? this.sheets.frame(`${set}/00-${hd}`) ?? this.sheets.frame(`${set}/00-00`)
      if (!f) { v.body.texture = Texture.WHITE; v.body.anchor.set(0.5, 0.8); v.body.width = v.body.height = d.radius * 1.6 || 200; v.key = key }
      else {
        if (v.key !== key) { const s = this.sheets.frame(`${set}-ombre/${fr}`) ?? this.sheets.frame(`${set}-ombre/00-${hd}`); if (s) this.dress(v.shade, s); else v.shade.texture = Texture.EMPTY }
        if (up < 1) {
          const r = f.texture.frame, p = Math.max(0.03, Math.min(1, up * 1.06)); if (!v.crop) v.crop = new Texture({ source: f.texture.source, frame: r.clone(), dynamic: true })
          v.crop.frame.y = r.y + r.height * (1 - p); v.crop.frame.height = r.height * p; v.crop.update(); v.body.texture = v.crop; v.body.scale.set(f.scale); v.body.anchor.set(f.ax, (f.ay - (1 - p)) / p); v.key = ''
        } else { this.dress(v.body, f); v.key = key; v.crop?.destroy(); v.crop = null }
      }
    }
    v.flash = Math.max(0, v.flash - dt * 7); const back = v.flash * 7, ang = (v.head / HEADS) * TAU, sway = d.id === 'ossuaire' && moving ? Math.abs(Math.sin(this.time * 2.6)) * 5 : 0, f1 = Math.max(0, e.hp / d.hp)
    v.body.position.set(x - Math.cos(ang) * back, y * K - (mid + z) * LIFT + Math.sin(ang) * back * K - sway); v.shade.position.set(x + z * 34, y * K - mid * LIFT + z * 26); v.body.zIndex = d.air ? y + 20000 : y
    v.body.alpha = v.alpha * (e.hidden ? 0.45 : 1); v.shade.alpha = v.alpha * up * (d.air ? 0.6 : 1); v.body.tint = e.revenant ? 0xa8c4ff : d.kind === 'building' && f1 < 0.5 ? 0xc4b0a8 : 0xffffff; if (e.revenant) { v.body.alpha *= 0.62; v.shade.alpha *= 0.3; if (Math.random() < dt * 5) this.puff(x, y, 0.7, 44, 1.4, 0xcfe0ff, 0.55, Math.random() * 30 - 15, 34) }
    if (d.kind === 'building') this.building(e, v, x, y, up, f1, dt)
    else {
      if (moving && !foot && !d.air && Math.random() < dt * 9) this.puff(x - Math.cos(ang) * d.radius, y + Math.sin(ang) * d.radius * 0.6, 0.1, 62, 1.5, 0xd2b299, 0.42, 8, 9)
      if (!foot && f1 < 0.4 && Math.random() < dt * 6) { this.puff(x, y, 1 + z, 60, 1.8, 0x5a4c4a, 0.5, 26, 44); if (f1 < 0.2) this.flame(x, y, 0.8 + z, 44) }
      if (e.order === 'harvest' && !moving && d.traits.includes('harvest') && Math.random() < dt * 14) this.puff(x + Math.cos(ang) * 90, y - Math.sin(ang) * 90, 0.2, 46, 0.9, 0xdffcf6, 0.6, Math.random() * 60 - 30, 40)
      if (e.deployed) this.ring(x, y, d.radius * 1.3, COLORS.brass, 0.5)
    }
    const sel = this.selected.has(e.id), hov = this.hover === e.id, color = mine ? COLORS.bone : e.army < 0 ? COLORS.brass : COLORS.red, top = y * K - (v.look.top + z) * LIFT - 14
    if ((sel || hov) && d.kind === 'unit') this.ring(x, y, d.radius * 1.15, color, sel ? 0.95 : 0.5)
    if ((sel || hov) && d.kind === 'building') { const W = (d.w! * CELL) / 2 + 6, H = ((d.h! * CELL) / 2) * K + 6, l = 26, t = 3 / zoom, al = sel ? 0.95 : 0.5, cy = y * K; for (const i of [-1, 1]) for (const j of [-1, 1]) { this.rect(i < 0 ? x - W : x + W - l, cy + j * H - (j > 0 ? t : 0), l, t, color, al); this.rect(x + i * W - (i > 0 ? t : 0), j < 0 ? cy - H : cy + H - l, t, l, color, al) } }
    if (sel || hov || f1 < 0.6 || (up < 1 && mine)) {
      const W = d.kind === 'building' ? d.w! * 34 : Math.max(38, d.radius * 1.5), bh = Math.max(5, 4 / zoom), q = up < 1 ? up : f1
      this.rect(x - W / 2 - 2, top - 2, W + 4, bh + 4, 0x120b10, 0.85 * v.alpha); this.rect(x - W / 2, top, W * q, bh, up < 1 ? COLORS.brass : f1 > 0.6 ? COLORS.good : f1 > 0.3 ? 0xe0a03c : COLORS.bad, v.alpha)
      if (!mine) this.rect(x - W / 2 - 2, top + bh + 2, W + 4, 2, COLORS.teal, v.alpha)
      if (d.traits.includes('harvest') && e.cargo > 0) for (let i = 0; i < Math.min(5, Math.ceil(e.cargo / 140)); i++) this.rect(x - W / 2 + i * 9, top + bh + 5, 7, 7, COLORS.salt)
    }
    if (v.label) { v.label.visible = true; v.label.position.set(x, top - 4); v.label.alpha = v.alpha * 0.9; v.label.scale.set(Math.min(1.6, 1 / zoom) * 0.8) }
  }
  private building(e: Entity, v: Actor, x: number, y: number, up: number, hp: number, dt: number) {
    const d = DEFS[e.def], w = d.w! * CELL, h = d.h! * CELL
    if (up < 1) {
      if (!v.scaffold) { const s = new Sprite(this.scaffold(d.w!, d.h!, Math.min(3.4, v.look.top * 0.7))); s.anchor.set(0.5, 1); this.actors.addChild(s); v.scaffold = s }
      v.scaffold.visible = true; v.scaffold.position.set(x, y * K + (h * K) / 2 + 20); v.scaffold.zIndex = y + 1; v.scaffold.alpha = Math.min(1, up * 12, (1 - up) * 6) * v.alpha
      if (Math.random() < dt * 14) { const a = Math.random() * TAU; this.puff(x + (Math.cos(a) * w) / 2, y + (Math.sin(a) * h) / 2, 0.1 + Math.random() * up * 2, 80, 1.5, 0xd8b89c, 0.5, Math.cos(a) * 24, 18) }
      if (Math.random() < dt * 5) this.sparks(x + (Math.random() - 0.5) * w * 0.7, y, 2, 0xffc070, 0.35)
      return
    }
    if (e.repairing && v.seen) { if (Math.random() < dt * 7) this.sparks(x + (Math.random() - 0.5) * w * 0.7, y + h * 0.2, 4, 0xffd890, 0.4); this.wrench(x, y * K - v.look.top * LIFT * 0.55) }
    if (v.scaffold) { v.scaffold.destroy(); v.scaffold = null; for (let i = 0; i < 14; i++) this.puff(x + (Math.random() - 0.5) * w, y + (Math.random() - 0.5) * h, 0.2, 100, 1.6, 0xd8b89c, 0.5, Math.random() * 60 - 30, 20) }
    if (!v.alpha || !v.seen) return
    const spot = (i: number): [number, number, number] => [x + (((e.id * 37 + i * 61) % 100) / 100 - 0.5) * w * 0.6, y + (((e.id * 53 + i * 29) % 100) / 100 - 0.5) * h * 0.4, 0.6 + (((i * 47 + e.id) % 10) / 9) * v.look.top * 0.35]
    if (hp < 0.66) { const n = hp < 0.33 ? 4 : hp < 0.5 ? 3 : 1; for (let i = 0; i < n; i++) if (Math.random() < dt * 5) { const [px, py, pz] = spot(i); this.puff(px, py, pz + 0.4, 100, 2.8, hp < 0.4 ? 0x4c4042 : 0x7a6a66, 0.55, 30, 52) } }
    if (hp < 0.5) for (let i = 0; i < (hp < 0.25 ? 4 : 2); i++) if (Math.random() < dt * 12) { const [px, py, pz] = spot(i); this.flame(px + Math.random() * 18 - 9, py, pz, 70 + Math.random() * 40); if (Math.random() < 0.2) this.pop(px, py, pz, 180, 0xff7a30, 0.5, 0.35) }
    for (const [cx, cy, cz] of v.look.smoke ?? []) if (Math.random() < dt * 3) this.puff(x + cx * PPU, y - cy * PPU, cz, 90, 3.6, 0x7d6a66, 0.5, 34, 38)
    const dim = d.id === 'phare' && e.army === this.me && this.sim!.players[this.me].used > this.sim!.players[this.me].made ? 0.1 : 1
    for (const [cx, cy, cz, r, c] of v.look.lights ?? []) this.lamp(x + cx * PPU, y - cy * PPU, cz, r * 1.1, c, 0.27 * dim * (0.85 + 0.15 * Math.sin(this.time * 7 + e.id + cx)))
  }

  private scenery(sim: Sim, dt: number) {
    const b = this.box, inside = (x: number, y: number, p: number) => x > b.l - p && x < b.r + p && y * K > b.t - p && y * K < b.b + p, w = sim.map.w, fog = sim.fog[this.me], reveal = this.fog!.reveal
    const twinkle = (x: number, y: number, tint: number, size: number) => { const s = this.take(this.art.glow, this.lights); s.position.set(x, y); s.tint = tint; s.alpha = 0; this.add(s, 0.75, (t, k) => { const m = Math.sin(k * Math.PI); t.s.scale.set(0.03 + m * 0.02 * size, m * 0.36 * size); t.s.alpha = m }) }
    for (const q of this.salt) { const left = sim.saltLeft[q.i], f = left / q.full, p = sim.map.salt[q.i]; q.s.visible = left > 0 && inside(q.s.x, q.s.y / K, 90) && (reveal || fog[p.y * w + p.x] > 0); if (q.s.visible) { q.s.scale.set(q.base * (0.45 + 0.55 * f)); if (Math.random() < dt * 0.06 && this.lit(q.s.x, q.s.y / K)) twinkle(q.s.x + Math.random() * 30 - 15, q.s.y - 30 - Math.random() * 30, 0xdffffa, 1) } }
    this.relics.forEach((r, i) => { const o = sim.relicOwner[i], known = reveal || fog[Math.floor(r.y / CELL) * w + Math.floor(r.x / CELL)] > 0, on = known && inside(r.x, r.y, 400); r.s.visible = r.lamp.visible = on; if (!on) return; r.lamp.tint = o === 0 ? 0xff6a50 : o === 1 ? 0x45e6dc : 0xcfc4e8; r.lamp.alpha = (o < 0 ? 0.35 : 0.8) * (0.85 + 0.15 * Math.sin(this.time * 3)); this.ring(r.x, r.y, 4 * CELL, o === 0 ? COLORS.red : o === 1 ? COLORS.teal : COLORS.bone, 0.28) })
    this.wrecks.forEach((q, i) => { q.s.visible = inside(q.x, q.y, 300); q.s.tint = sim.wreckTaken[i] ? 0x8a7c7a : 0xb09a8a; if (q.s.visible && !sim.wreckTaken[i] && Math.random() < dt * 5 && this.lit(q.x, q.y)) twinkle(q.x + Math.random() * 120 - 60, q.y * K - Math.random() * 70, 0xffe0a0, 1.4) })
    this.fires = this.fires.filter(f => { if (f.until < this.time) return false; if (this.shows(f.x, f.y)) { if (Math.random() < dt * 14) this.flame(f.x + Math.random() * 40 - 20, f.y + Math.random() * 20 - 10, 0.2, 56 + Math.random() * 30); if (Math.random() < dt * 4) this.puff(f.x, f.y, 0.8, 95, 2.6, 0x5c4e4c, 0.45, 34, 48) } return true })
    for (const f of sim.fires ?? []) if (Math.random() < dt * 9 && this.shows(f.x, f.y)) this.flame(f.x + Math.random() * 60 - 30, f.y + Math.random() * 40 - 20, 0.1, 46 + Math.random() * 26)
    // Buildings remembered under the fog
    const live = new Set<number>()
    if (!reveal) for (const g of sim.ghosts(this.me)) { const v = this.units.get(g.id); if (v?.seen) continue; live.add(g.id); let s = this.ghosts.get(g.id); if (!s) { s = this.ghost(g); this.ghosts.set(g.id, s) } s.visible = inside(g.x / FP, g.y / FP, 500) }
    for (const [id, s] of this.ghosts) if (!live.has(id)) { s.destroy(); this.ghosts.delete(id) }
  }
  private ghost(g: Ghost): Sprite { const id = DEFS[g.def].id, l = this.sheets.look(id); return this.stand(this.sheets.sheet(id, g.army), g.x / FP, g.y / FP, l.mid, this.actors) }
  private particles(dt: number) {
    const old = this.parts; this.parts = [] // a particle may add others while it runs
    for (const p of old) { p.age += dt; if (p.age >= p.life) { this.drop(p.s); continue } p.tick(p, p.age / p.life, dt); this.parts.push(p) }
    this.falls = this.falls.filter(f => {
      f.age += dt; const p = 1 - (f.age / 1.5) ** 1.8, r = f.f.texture.frame; if (p <= 0.02) { f.s.destroy(); f.tex.destroy(); return false }
      f.tex.frame.height = r.height * p; f.tex.update(); f.s.position.set(f.x + (Math.random() - 0.5) * 8, f.bottom)
      if (Math.random() < dt * 40) { const a = Math.random() * TAU; this.puff(f.x + (Math.cos(a) * f.w) / 2.4, f.y + (Math.sin(a) * f.h) / 2.2, 0.2, 160, 2.2, 0xc8a88e, 0.7, Math.cos(a) * 70, 20) } return true
    })
  }
  events() { if (this.sim) for (const f of this.sim.events) this.event(f) }

  /** Entity drawn under a ground point: sprites stand tall, so the test follows the body, not only the feet. */
  pick(x: number, y: number, ok: (e: Entity) => boolean): number {
    const sim = this.sim!; let best = 1e9, id = -1
    for (const e of sim.entities.values()) {
      if (!ok(e) || !(e.army === this.me || this.fog!.reveal || sim.sees(this.me, e.id))) continue
      const d = DEFS[e.def], ex = e.x / FP, ey = e.y / FP - (d.air ? (3.1 * LIFT) / K : 0); let q: number
      if (d.kind === 'building') { const dx = Math.max(0, Math.abs(x - ex) - (d.w! * CELL) / 2), dy = Math.max(0, y > ey ? y - ey - (d.h! * CELL) / 2 : ey - y - (d.h! * CELL) / 2 - 60); q = dx || dy ? 1e9 : 60 }
      else { const tall = d.radius < 30 ? 44 : 34; q = Math.hypot(x - ex, Math.max(0, Math.abs(y - (ey - tall / 2)) - tall / 2)) - d.radius; if (q > (d.radius < 30 ? 14 : 8)) q = 1e9 }
      if (q < best) { best = q; id = e.id }
    }
    return id
  }
  count(army: Army) { let n = 0; for (const e of this.sim!.entities.values()) if (e.army === army && DEFS[e.def].kind === 'unit') n++; return n }
}
