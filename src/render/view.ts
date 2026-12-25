import { Application, Container, Graphics, Rectangle, Sprite, Texture, TilingSprite } from 'pixi.js'
import { Battle, FP, type Fx } from '../sim/battle.ts'
import { BUILDINGS, MAP_H, MAP_W, PPU } from '../sim/map.ts'
import { T, UNITS } from '../sim/units.ts'
import { makeFx, type FxArt } from './fxart.ts'

/** The camera looks down at 50 degrees: ground depth shrinks by K, height rises by LIFT. */
export const K = Math.sin((50 * Math.PI) / 180), LIFT = Math.cos((50 * Math.PI) / 180) * PPU
export const VIEW_H = MAP_H * K
const HEADS = 16
/** Height, in world units, of each sprite's frame centre (see art3d/bake.py) and of the gun. */
const MID: Record<string, number> = { carene: 0.6, pelerin: 0.5, harponneur: 0.5, skiff: 1, racleuse: 0.8, ossuaire: 2.3, nef: 2.2, condenseur: 1.8, saline: 1.2, dortoir: 1, phare: 1.8, epave: 0.6, mort: 0.1 }
const GUN: Record<string, [number, number]> = { carene: [1.7, 1.35], pelerin: [1, 0.95], harponneur: [1, 0.95], skiff: [1.2, 0.95], ossuaire: [2.3, 2.5], phare: [0, 4.2] }
interface Frame { texture: Texture; ax: number; ay: number }
interface View { body: Sprite; head: number; phase: number; key: string; stamp: number; flash: number }
interface Particle { s: Sprite; age: number; life: number; tick: (p: Particle, k: number, dt: number) => void }

async function image(url: string): Promise<HTMLImageElement> { const i = new Image(); i.src = url; await i.decode(); return i }

export class BattleView {
  readonly root = new Container()
  readonly selected = new Set<number>()
  plate!: HTMLImageElement
  private decals = new Container(); private marks = new Graphics(); private actors = new Container(); private air = new Container(); private lights = new Container(); private bars = new Graphics()
  private haze!: TilingSprite; private vignette!: Sprite; private art!: FxArt
  private frames = new Map<string, Frame>(); private views: (View | null)[] = []; private parts: Particle[] = []; private lamps: Sprite[] = []; private time = 0
  shake = 0

  static async load(app: Application, progress: (f: number) => void): Promise<BattleView> {
    const v = new BattleView(), index = (await (await fetch('sprites/sprites.json')).json()) as Record<string, { size: number; frames: Record<string, number[]> }>
    const names = Object.keys(index); let done = 0
    const sheets = await Promise.all([...names, 'plate'].map(async n => { const i = await image(`sprites/${n}.webp`); progress(++done / (names.length + 1)); return i }))
    names.forEach((n, k) => {
      const source = Texture.from(sheets[k]).source; source.autoGenerateMipmaps = true; source.scaleMode = 'linear'
      for (const [f, [x, y, w, h, ox, oy]] of Object.entries(index[n].frames)) v.frames.set(`${n}/${f}`, { texture: new Texture({ source, frame: new Rectangle(x, y, w, h) }), ax: (index[n].size / 2 - ox) / w, ay: (index[n].size / 2 - oy) / h })
    })
    v.plate = sheets[names.length]; v.build(app); return v
  }

  private build(app: Application) {
    this.art = makeFx()
    const plate = new Sprite(Texture.from(this.plate)); plate.width = MAP_W; plate.height = VIEW_H; plate.texture.source.autoGenerateMipmaps = true
    this.actors.sortableChildren = true; this.lights.blendMode = 'add'
    this.root.addChild(plate, this.decals, this.marks, this.actors, this.air, this.lights, this.bars)
    this.haze = new TilingSprite({ texture: this.art.haze, width: MAP_W, height: VIEW_H }); this.haze.tileScale.set(3.4, 1.9); this.haze.alpha = 0.5; this.root.addChild(this.haze)
    app.stage.addChild(this.root); this.vignette = new Sprite(this.art.vignette); app.stage.addChild(this.vignette)
    for (const b of BUILDINGS) this.place(b.id, '00-00', b.x, b.y, MID[b.id], this.actors)
    const lamp = (x: number, y: number, z: number, r: number, color: number, a: number) => { const s = this.light(x, y, z, r, color); s.alpha = a; (s as Sprite & { base: number }).base = a; this.lamps.push(s) }
    const [n, c, s, d] = BUILDINGS
    lamp(n.x - 200, n.y + 160, 0.6, 330, 0xff7a30, 0.5); lamp(n.x - 200, n.y + 130, 3, 180, 0xff5a24, 0.35); lamp(d.x, d.y + 110, 0.4, 230, 0xff7a30, 0.45); lamp(c.x, c.y, 1.6, 230, 0x28d8d0, 0.35); lamp(s.x - 60, s.y + 60, 0.8, 250, 0xff6a28, 0.35)
    for (const [x, y] of [[-2.5, -2.0], [-1.75, -2.0]]) this.chimneys.push([s.x + x * PPU, s.y + y * PPU, 4.3])
    this.chimneys.push([n.x + 90, n.y - 30, 2.8])
  }
  private chimneys: [number, number, number][] = []

  private place(set: string, f: string, x: number, y: number, mid: number, layer: Container): Sprite {
    const s = new Sprite(); this.dress(s, `${set}/${f}`); s.position.set(x, y * K - mid * LIFT); s.zIndex = y; layer.addChild(s); return s
  }
  private dress(s: Sprite, key: string) { const f = this.frames.get(key); if (!f) throw new Error(`missing sprite ${key}`); s.texture = f.texture; s.anchor.set(f.ax, f.ay) }
  private light(x: number, y: number, z: number, r: number, color: number): Sprite { const s = new Sprite(this.art.glow); s.anchor.set(0.5); s.tint = color; s.position.set(x, y * K - z * LIFT); s.width = r * 2; s.height = r * 1.6; this.lights.addChild(s); return s }

  private add(s: Sprite, life: number, tick: Particle['tick']) { this.parts.push({ s, age: 0, life, tick }) }
  private puff(x: number, y: number, z: number, size: number, life: number, tint: number, alpha: number, vx = 26, vz = 30) {
    const s = new Sprite(this.art.puffs[Math.floor(Math.random() * 4)]); s.anchor.set(0.5); s.position.set(x, y * K - z * LIFT); s.tint = tint; s.rotation = Math.random() * 6; this.air.addChild(s); const spin = Math.random() * 0.5 - 0.25
    this.add(s, life, (p, k, dt) => { p.s.x += vx * dt; p.s.y -= vz * (1 - k * 0.6) * dt; p.s.rotation += spin * dt; p.s.scale.set((size / 128) * (0.4 + 1.3 * Math.sqrt(k))); p.s.alpha = alpha * Math.min(1, k * 7) * (1 - k) ** 1.3 })
  }
  private pop(x: number, y: number, z: number, r: number, color: number, life: number, a = 1) { const s = this.light(x, y, z, r, color); this.add(s, life, (p, k) => { p.s.alpha = a * (1 - k) ** 2 }) }
  private decal(t: Texture, x: number, y: number, r: number, alpha: number) {
    const s = new Sprite(t); s.anchor.set(0.5); s.position.set(x, y * K); s.rotation = 0; s.width = r * 2 * (Math.random() < 0.5 ? -1 : 1); s.height = r * 2 * K; s.alpha = alpha; this.keep(s)
  }
  private keep(s: Sprite) { this.decals.addChild(s); if (this.decals.children.length > 520) this.decals.removeChildAt(0).destroy() }
  private burst(x: number, y: number, size: number) {
    const v = Math.floor(Math.random() * 3), s = new Sprite(); this.dress(s, `burst-${v}/00-00`); s.position.set(x, y * K - 1.2 * LIFT * size); s.scale.set(size * (Math.random() < 0.5 ? -1 : 1), size); this.air.addChild(s)
    this.add(s, 1.5, (p, k) => this.dress(p.s, `burst-${v}/${String(Math.min(17, Math.floor(k * 18))).padStart(2, '0')}-00`))
    this.pop(x, y, 0.4, 300 * size, 0xff8a3a, 0.45, 0.9); this.decal(this.art.scorches[v], x, y, 78 * size, 0.85)
    for (let i = 0; i < 12 * size; i++) {
      const e = new Sprite(this.art.glow); e.anchor.set(0.5); e.tint = 0xffb060; e.width = e.height = 5 + Math.random() * 8; e.position.set(x, y * K - 20); this.lights.addChild(e)
      const a = Math.random() * 6.28, q = 60 + Math.random() * 260; let vy = -120 - Math.random() * 260
      this.add(e, 0.5 + Math.random() * 0.6, (p, k, dt) => { vy += 620 * dt; p.s.x += Math.cos(a) * q * dt; p.s.y += (Math.sin(a) * q * K * 0.5 + vy) * dt; p.s.alpha = 1 - k })
    }
    for (let i = 0; i < 7 * size; i++) { const a = Math.random() * 6.28; this.puff(x + Math.cos(a) * 30, y + Math.sin(a) * 30, 0.2, 90 * size, 1.4, 0xcaa88e, 0.5, Math.cos(a) * 95, -Math.sin(a) * 55 + 14) }
  }

  private event(f: Fx, b: Battle) {
    const id = UNITS[f.type].id
    if (f.kind === 'shot') {
      const [gr, gz] = GUN[id] ?? [0, 1], a = Math.atan2(f.ty - f.y, f.tx - f.x), x = f.x + Math.cos(a) * gr * PPU, y = f.y + Math.sin(a) * gr * PPU, heavy = UNITS[f.type].splash > 0, sa = Math.atan2((f.ty - y) * K + gz * LIFT, f.tx - x)
      const s = new Sprite(this.art.flashes[Math.floor(Math.random() * 3)]); s.anchor.set(0.2, 0.5); s.rotation = sa; s.scale.set(heavy ? 1.05 : 0.42, heavy ? 0.8 : 0.32); s.position.set(x, y * K - gz * LIFT); this.lights.addChild(s); this.add(s, heavy ? 0.13 : 0.08, (p, k) => { p.s.alpha = 1 - k * k })
      this.pop(x, y, 0.3, heavy ? 230 : 90, 0xff9a48, heavy ? 0.2 : 0.1, heavy ? 0.75 : 0.35)
      const t = new Sprite(this.art.tracer); t.anchor.set(1, 0.5); t.rotation = sa; t.scale.set(heavy ? 0.9 : 0.5, heavy ? 0.8 : 0.35); if (id === 'harponneur') t.tint = 0xd8d0c8; this.lights.addChild(t)
      const x1 = f.tx, y0 = y * K - gz * LIFT, y1 = f.ty * K - 0.6 * LIFT; this.add(t, Math.max(0.05, f.ticks / 20), (p, k) => p.s.position.set(x + (x1 - x) * k, y0 + (y1 - y0) * k))
      if (heavy) { for (let i = 0; i < 4; i++) this.puff(x + Math.cos(a) * i * 14, y + Math.sin(a) * i * 14, gz, 70, 1.1, 0xb9a494, 0.5, Math.cos(a) * 50 + 14, 16); const v = this.views[f.id]; if (v) v.flash = 1; if (id === 'ossuaire') this.shake = Math.max(this.shake, 4) }
      else if (Math.random() < 0.5) this.puff(x, y, gz, 34, 0.7, 0xc8b8a8, 0.4)
    } else if (f.kind === 'hit') {
      if (UNITS[f.type].splash) { this.burst(f.x, f.y, f.type === T.ossuaire ? 1.25 : f.type === T.phare ? 0.6 : 0.8); if (f.type === T.ossuaire) this.shake = Math.max(this.shake, 5) }
      else { this.puff(f.x, f.y, 0.4, 30, 0.6, 0xd8c0a8, 0.5); if (Math.random() < 0.4) this.pop(f.x, f.y, 0.6, 26, 0xffb060, 0.1) }
    } else {
      const army = f.army ? 'teal' : 'red', small = UNITS[f.type].radius < 30
      if (small) { this.decal(this.art.bloods[Math.floor(Math.random() * 2)], f.x, f.y, 34 + Math.random() * 16, 0.9); const s = this.place(`mort-${army}`, `00-0${Math.floor(Math.random() * 6)}`, f.x, f.y, MID.mort, this.decals); s.tint = 0xc9b7ad; this.keep(s) }
      else {
        this.burst(f.x, f.y, f.type === T.ossuaire ? 2 : 1.35); this.shake = 9; const s = this.place('epave-teal', `00-0${Math.floor(Math.random() * 4)}`, f.x, f.y, MID.epave, this.decals); s.tint = 0x5a4a46; this.keep(s)
        for (let i = 0; i < 26; i++) setTimeout(() => b.top && this.puff(f.x + Math.random() * 30 - 15, f.y, 0.8, 120, 3.2, i % 3 ? 0x4a3f3e : 0x6a5850, 0.65, 34, 44), i * 420)
      }
    }
  }

  /** `a` blends the last two ticks, so motion is smooth at any refresh rate. */
  draw(b: Battle, a: number, dt: number, zoom: number, w: number, h: number) {
    this.time += dt; this.marks.clear(); this.bars.clear(); const seen = this.selected
    for (let i = 0; i < b.top; i++) {
      let v = this.views[i]
      if (v && (!b.alive[i] || v.stamp !== b.stamp[i])) { v.body.destroy(); v = this.views[i] = null; seen.delete(i) }
      if (!b.alive[i]) continue
      const u = UNITS[b.type[i]], army = b.army[i] ? 'teal' : 'red', set = u.id === 'phare' ? 'phare' : `${u.id}-${army}`
      const x = (b.prevX[i] + (b.x[i] - b.prevX[i]) * a) / FP, y = (b.prevY[i] + (b.y[i] - b.prevY[i]) * a) / FP, dx = (b.x[i] - b.prevX[i]) / FP, dy = (b.y[i] - b.prevY[i]) / FP, speed = Math.hypot(dx, dy)
      if (!v) { const body = new Sprite(); this.actors.addChild(body); v = this.views[i] = { body, head: b.army[i] ? 8 : 0, phase: Math.random() * 6, key: '', stamp: b.stamp[i], flash: 0 } }
      const t = b.target[i]; let want = v.head
      if (t >= 0 && b.alive[t] && u.damage) want = (Math.atan2(-(b.y[t] - b.y[i]), b.x[t] - b.x[i]) / (2 * Math.PI)) * HEADS; else if (b.moving[i] && speed > 0.4) want = (Math.atan2(-dy, dx) / (2 * Math.PI)) * HEADS
      const turn = ((want - v.head + HEADS * 1.5) % HEADS) - HEADS / 2; v.head = (v.head + Math.sign(turn) * Math.min(Math.abs(turn), dt * (u.radius < 30 ? 30 : 11)) + HEADS) % HEADS
      const walk = u.radius < 30 && b.moving[i] && speed > 0.6; if (walk) v.phase = (v.phase + dt * 9) % 6
      const key = set === 'phare' ? 'phare/00-00' : `${set}/${u.radius < 30 ? `0${Math.floor(v.phase)}` : '00'}-${String(Math.round(v.head) % HEADS).padStart(2, '0')}`
      if (key !== v.key) { this.dress(v.body, key); v.key = key }
      v.flash = Math.max(0, v.flash - dt * 7); const back = v.flash * 7, ang = (v.head / HEADS) * 2 * Math.PI, sway = u.id === 'ossuaire' && b.moving[i] ? Math.abs(Math.sin(this.time * 2.6)) * 5 : 0
      v.body.position.set(x - Math.cos(ang) * back, y * K - MID[u.id] * LIFT + Math.sin(ang) * back * K - sway); v.body.zIndex = y
      if (b.moving[i] && u.radius > 30 && t < 0 && Math.random() < dt * 9) this.puff(x - Math.cos(ang) * u.radius, y + Math.sin(ang) * u.radius * 0.6, 0.1, 62, 1.5, 0xd2b299, 0.42, 8, 9)
      if (seen.has(i)) { this.marks.ellipse(x, y * K, u.radius * 1.15, u.radius * 1.15 * K).stroke({ width: 2 / zoom + 0.6, color: 0xf0dcb4, alpha: 0.9 }) }
      if (seen.has(i) || b.hp[i] < u.hp * 0.6) {
        const W = Math.max(34, u.radius * 1.5), f = Math.max(0, b.hp[i] / u.hp), top = y * K - (u.radius < 30 ? 82 : u.id === 'ossuaire' ? 262 : u.id === 'phare' ? 250 : 105)
        this.bars.rect(x - W / 2 - 1, top - 1, W + 2, 6).fill({ color: 0x120b10, alpha: 0.8 }).rect(x - W / 2, top, W * f, 4).fill(b.army[i] ? 0x2fa39c : f > 0.5 ? 0xb7c26a : 0xd8742e)
      }
    }
    for (const c of this.chimneys) if (Math.random() < dt * 4) this.puff(c[0], c[1], c[2], 90, 3.6, 0x7d6a66, 0.5, 34, 38)
    for (const s of this.lamps) s.alpha = (s as Sprite & { base: number }).base * (0.9 + 0.1 * Math.sin(this.time * 7 + s.x))
    this.parts = this.parts.filter(p => { p.age += dt; if (p.age >= p.life) { p.s.destroy(); return false } p.tick(p, p.age / p.life, dt); return true })
    this.haze.tilePosition.x += dt * 16; this.haze.tilePosition.y += dt * 2; this.vignette.width = w; this.vignette.height = h; this.shake = Math.max(0, this.shake - dt * 26)
  }
  events(b: Battle) { for (const f of b.fx) this.event(f, b) }
  icon(id: string): HTMLCanvasElement {
    const f = this.frames.get(`${id}-red/00-14`)!, r = f.texture.frame, c = document.createElement('canvas'); c.width = r.width; c.height = r.height
    c.getContext('2d')!.drawImage(f.texture.source.resource as CanvasImageSource, r.x, r.y, r.width, r.height, 0, 0, r.width, r.height); return c
  }
}
