import { type Application, Container, Graphics, Sprite, Text, Texture, type WebGLRenderer } from 'pixi.js'
import { D, DEFS } from '../sim/defs.ts'
import { RULES } from '../sim/rules.ts'
import type { Prop } from '../story/run.ts'
import { CELL, FP, type Army, type Entity, type Ghost, type Sim, type SimEvent } from '../sim/types.ts'
import { Ambience } from './ambience.ts'
import { Effects } from './effects.ts'
import { FogView } from './fogview.ts'
import { canvas, makeFx, type FxArt } from './fxart.ts'
import { Ground, mini } from './ground.ts'
import { MAPS } from '../sim/maps.ts'
import { REMAINS, type Look } from './looks.ts'
import { Harpoons } from './harpoon.ts'
import { Motion, Mover, person, pose } from './motion.ts'
import { Crowd, Crowds } from './crowd.ts'
import { deaths, type End, ending, Gore } from './gore.ts'
import { MOODS, Post } from './post.ts'
import { K, LIFT, PPU, type Frame, type Sheets } from './sheets.ts'

const TAU = Math.PI * 2
export const COLORS = { bone: 0xf0dcb4, red: 0xff5a48, teal: 0x45e6dc, brass: 0xd6a75a, good: 0xb7c26a, bad: 0xd8442e, salt: 0xa8f0ea }
/** ox, oy = drawn beside its true place, so that units give each other room. m, legs, f, code: units only, see motion.ts; code = which picture. */
interface Actor { parts: Sprite[] | null; m: Motion | null; legs: Sprite | null; f: Frame | null; code: number; next: Actor | null; body: Sprite; shade: Sprite; foot: Sprite | null; ox: number; oy: number; gx: number; gy: number; r: number; key: string; alpha: number; crop: Texture | null; scaffold: Sprite | null; look: Look; seen: boolean; shots: number }
interface Collapse { s: Sprite; f: Frame; tex: Texture; bottom: number; age: number; x: number; y: number; w: number; h: number }
export interface Camera { x: number; y: number; zoom: number }

/** Draws one Sim as one army sees it. World space is ground pixels, squashed by K vertically. */
export class WorldView {
  readonly scene = new Container(); readonly root = new Container(); readonly overlay = new Container(); readonly selected = new Set<number>()
  ground: Ground | null = null; fog: FogView | null = null; time = 0; me: 0 | 1 = 0; hover = -1
  private sim: Sim | null = null; private art: FxArt; readonly fx: Effects; readonly post: Post; private readonly life: Ambience; readonly mover: Mover; readonly gore: Gore; readonly harpoons: Harpoons
  private decals = new Container(); private shades = new Container(); private marks = new Container(); private actors = new Container(); private air = new Container(); private glows = new Container(); bars = new Container()
  /** These five layers are never on the stage: their sprites are plain data, and `crowds` draws them. See crowd.ts. */
  private readonly crowds = new Crowds([new Crowd(this.shades), new Crowd(this.marks), new Crowd(this.actors, true), new Crowd(this.air), new Crowd(this.glows, false, true)])
  private units = new Map<number, Actor>(); private ghosts = new Map<number, Sprite>(); private falls: Collapse[] = []
  private salt: { s: Sprite; shade: Sprite; i: number; v: number; size: number; full: number }[] = []; private relics: { s: Sprite; x: number; y: number }[] = []; private wrecks: { s: Sprite; x: number; y: number }[] = []; private props: { s: Sprite; shade: Sprite; q: Prop; n: number; mid: number }[] = []; private marks_: ReadonlySet<string> = new Set()
  private rects: Sprite[] = []; private rectN = 0; private rings: Sprite[] = []; private ringN = 0; private scaffolds = new Map<string, Texture>()
  private box = { l: 0, r: 0, t: 0, b: 0 }

  constructor(readonly app: Application, readonly sheets: Sheets) {
    this.art = makeFx(); this.decals.isRenderGroup = true; this.post = new Post(app, this.art, Texture.WHITE.source)
    this.fx = new Effects(this.art, sheets, this.post, { decals: this.decals, actors: this.actors, air: this.air, glow: this.glows }, (x, y, pad) => this.shows(x, y, pad))
    this.mover = new Mover(this.art); this.gore = new Gore(this.art, sheets, this.fx, this.mover, this.actors); this.harpoons = new Harpoons(this.actors, this.mover)
    for (const id of new Set(Object.values(MAPS).map(m => m.id))) void mini(id) // the lesson borrows the ground of a real map
    sheets.changed = () => { for (const [id, v] of this.units) { const e = this.sim?.entities.get(id); v.code = -1; v.key = ''; if (e) v.look = this.sheets.look(DEFS[e.def].id) } }
    this.life = new Ambience(this.art, { shades: this.shades, actors: this.actors, air: this.air, glow: this.glows, low: this.marks })
    this.scene.addChild(this.root); this.post.scene.addChild(this.scene); app.stage.addChild(this.post.view, this.bars, this.overlay); app.stage.eventMode = 'none'
    // Pixi drops a texture unused for a minute and sends it again when it comes back: a hitch in mid-scroll. Nothing of ours is ever dropped.
    for (const t of Object.values(this.art).flat() as Texture[]) if (t?.source) t.source.autoGarbageCollect = false
    
  }
  get height() { return this.sim ? this.sim.map.h * CELL * K : 1 }
  get width() { return this.sim ? this.sim.map.w * CELL : 1 }

  open(sim: Sim, me: 0 | 1, reveal = false) {
    const room = matchMedia('(pointer: coarse)').matches ? 90 : Math.max(180, 865 - this.sheets.MB); this.post.texel = this.sheets.frame('pelerin-red/00-00')?.scale ?? 1
    this.close(); this.sim = sim; this.me = me; const m = sim.map
    const g = this.ground; if (!g || g.map.id !== m.id || g.map.w !== m.w || g.map.h !== m.h) { g?.destroy(); this.ground = new Ground(m, this.app.renderer as WebGLRenderer, room) } // the next game on the same map starts at once
    this.fog = new FogView(m.w, m.h); this.fog.reveal = reveal; this.post.mood(m.id); this.post.open(this.fog.source, [m.w, m.h, CELL, CELL * K])
    const [shades, marks, actors, air, glows] = this.crowds.layers.map(c => c.view); this.root.addChild(this.ground!.root, this.mover.tracks.mesh, this.gore.stains.mesh, this.decals, shades, marks, this.mover.low.mesh, actors, air, this.mover.high.mesh, glows); this.ground!.root.tint = (MOODS[m.id] ?? MOODS.estran).ground
    m.salt.forEach((q, i) => { const j = (q.x * 31 + q.y * 17) % 11, x = (q.x + 0.5) * CELL + j * 2 - 10, y = (q.y + 0.62) * CELL + ((j % 5) * 3 - 6) / K, shade = this.stand('sel-ombre', x, y, 0.4, this.shades, '02-00'), s = this.stand('sel', x, y, 0.4, this.actors, '02-00'); this.salt.push({ s, shade, i, v: (q.x * 7 + q.y * 13) % 6, size: 2, full: q.amount || 1 }) })
    m.relics.forEach(q => { const x = (q.x + 0.5) * CELL, y = (q.y + 0.5) * CELL, own = ['relique', 'phare-ancien', 'relic'].find(n => this.sheets.has(n)), set = own ?? this.sheets.sheet('phare', 0), l = this.sheets.look(own ?? 'phare'), s = this.stand(set, x, y, l.mid, this.actors); this.stand(set + '-ombre', x, y, l.mid, this.shades); if (!own) s.tint = 0xb9b2c4; this.relics.push({ s, x, y }) })
    m.wrecks.forEach((q, k) => { const x = (q.x + 0.5) * CELL, y = (q.y + 0.5) * CELL, set = ['epave-lourd', 'epave-teal'].find(n => this.sheets.has(n)); if (!set) return; const s = this.stand(set, x, y, 0.6, this.actors, `00-0${k % 4}`); this.wrecks.push({ s, x, y }) })
    this.fog.update(sim.fog[me], 0, true)
  }
  /** Scenery of a mission (cisterns, the great valve). Call after `open`. A prop shows its frame `then` once `mark` is in `marks`. */
  furnish(props: Prop[], marks: ReadonlySet<string>) {
    this.marks_ = marks
    for (const q of props) { if (!this.sheets.has(q.sprite)) continue; const x = (q.x + 0.5) * CELL, y = (q.y + 0.5) * CELL, mid = this.sheets.look(q.sprite).mid, f = `0${q.frame}-00`; this.props.push({ s: this.stand(q.sprite, x, y, mid, this.actors, f), shade: this.stand(q.sprite + '-ombre', x, y, mid, this.shades, f), q, n: q.frame, mid }) }
  }
  close() {
    if (!this.sim) return
    for (const c of [this.decals, this.shades, this.marks, this.actors, this.air, this.glows, this.bars]) for (const q of c.removeChildren()) q.destroy()
    for (const a of this.units.values()) a.crop?.destroy(); for (const f of this.falls) f.tex.destroy()
    this.post.close(Texture.WHITE); this.fx.clear(); this.life.clear(); this.mover.clear(); this.harpoons.clear(); this.gore.clear(); this.ground?.root.removeFromParent(); this.fog?.source.destroy()
    this.units.clear(); this.ghosts.clear(); this.selected.clear(); this.falls = []; this.salt = []; this.relics = []; this.wrecks = []; this.props = []; this.rects = []; this.rings = []; this.tools = []; this.words = []; this.wreckage = []; this.arcs = new Graphics(); this.rectN = this.ringN = 0; this.sim = null; this.hover = -1
  }

  // Small makers
  private dress(s: Sprite, f: Frame) { s.texture = f.texture; s.anchor.set(f.ax, f.ay); s.scale.set(f.scale) }
  private stand(set: string, x: number, y: number, mid: number, layer: Container, f = '00-00'): Sprite { const s = new Sprite(), q = this.sheets.frame(`${set}/${f}`) ?? this.sheets.frame(`${set}/00-00`); if (q) this.dress(s, q); else s.texture = Texture.EMPTY; s.position.set(x, y * K - mid * LIFT); s.zIndex = y; layer.addChild(s); return s }
  /** In sight now, and on screen with some margin. */
  private shows(x: number, y: number, pad = 260): boolean {
    const b = this.box; if (x < b.l - pad || x > b.r + pad || y * K < b.t - pad || y * K > b.b + pad) return false
    return this.lit(x, y)
  }
  lit(x: number, y: number): boolean { const s = this.sim!; if (this.fog!.reveal) return true; const cx = Math.floor(x / CELL), cy = Math.floor(y / CELL); return s.fog[this.me][cy * s.map.w + cx] === 2 }

  // Effects
  private shot(f: SimEvent) {
    const d = DEFS[f.def], id = d.id, v = this.units.get(f.id), look = this.sheets.look(id), guns = (v && this.sim!.entities.get(f.id)?.deployed && look.deployedGuns) || (look.muzzle && [look.muzzle[f.army === 1 ? 1 : 0]]) || look.guns, [gr, gl, gz0] = guns[(v ? v.shots++ : 0) % (guns.length || 1)] ?? [0.8, 0, 1], gz = gz0 + (d.air && this.sheets.borrowed(id) ? 3 : 0), a = Math.atan2(f.ty - f.y, f.tx - f.x), m = v?.m && v.body.visible && !v.m.fresh ? v.m : null, x = (m ? m.x : f.x) + (Math.cos(a) * gr + Math.sin(a) * gl) * PPU, y = (m ? m.y : f.y) + (Math.sin(a) * gr - Math.cos(a) * gl) * PPU, heavy = (d.weapon?.splash ?? 0) > 0, sa = Math.atan2((f.ty - y) * K + gz * LIFT, f.tx - x)
    if (m) this.mover.recoil(m, Math.cos(a), Math.sin(a), id === 'penitent' ? -1.6 : id === 'brulesel' ? 0.12 : Math.min(1.5, 0.25 + (d.weapon?.damage ?? 0) / 62))
    if (id === 'brulesel') { this.fx.jet(x, y, gz, f.tx, f.ty * K - 0.3 * LIFT); return }
    if (id === 'harponneur') { this.harpoon(f, x, y, gz * LIFT); return }
    this.fx.muzzle(x, y, gz, sa, heavy, id === 'corne' ? 0x9fe8ff : undefined)
    const x1 = f.tx, y0 = y * K - gz * LIFT, y1 = f.ty * K - 0.6 * LIFT, life = Math.max(0.05, f.ticks / 20)
    if (id === 'corne') { for (let i = 0; i < 3; i++) { const r = this.fx.take(this.art.ring, this.glows); r.tint = 0xa8e4ff; r.rotation = sa; r.alpha = 0; this.fx.add(r, 0.45 + i * 0.12, (p, k) => { p.s.position.set(x + (x1 - x) * k, y0 + (y1 - y0) * k); p.s.scale.set(0.05 + k * 0.12, 0.12 + k * 0.4); p.s.alpha = (1 - k) * 0.7 }) } return }
    if (id === 'penitent') { this.fx.sparks(x, y, 5, 0xffd090, 0.5); return }
    const lob = id === 'bombarde' ? 260 : 0, t = this.fx.take(this.art.tracer, this.glows); t.anchor.set(1, 0.5); t.rotation = sa; t.position.set(x, y0); t.scale.set(heavy ? 0.9 : id === 'veuve' ? 1.2 : 0.5, heavy ? 0.8 : 0.35)
    this.fx.add(t, life, (p, k) => { const px = p.s.x, py = p.s.y; p.s.position.set(x + (x1 - x) * k, y0 + (y1 - y0) * k - Math.sin(k * Math.PI) * lob); if (lob) p.s.rotation = Math.atan2(p.s.y - py, p.s.x - px); if (heavy) this.post.lamp(p.s.x, p.s.y + 24, 120, 0xffa050, 0.55) })
    if (heavy) { for (let i = 0; i < 5; i++) this.fx.puff(x + Math.cos(a) * i * 16, y + Math.sin(a) * i * 16, gz, 78, 1.3, 0xb9a494, 0.55, Math.cos(a) * 50 + 14, 16); if (id === 'ossuaire' || id === 'bombarde') this.fx.shake = Math.max(this.fx.shake, 4) } else if (Math.random() < 0.22) this.fx.puff(x, y, gz, 40, 0.8, 0xc8b8a8, 0.5)
  }
  /** Throws a harpoon at whoever the shooter has in his sights, or at the place if nobody is there. */
  private harpoon(f: SimEvent, x: number, y: number, z: number) {
    const sim = this.sim!, near = (e: Entity | undefined) => { if (!e || e.army === f.army) return 1e9; const d = DEFS[e.def], q = Math.hypot(e.x / FP - f.tx, e.y / FP - f.ty); return q < (d.kind === 'building' ? Math.max(d.w!, d.h!) * CELL * 0.6 : 110) ? q : 1e9 }
    let e = sim.entities.get(sim.entities.get(f.id)?.target ?? -1); if (near(e) > 1e8) { let best = 1e8; for (const o of sim.entities.values()) { const q = near(o); if (q < best) { best = q; e = o } } if (best >= 1e8) e = undefined }
    const v = e && this.units.get(e.id), d = e && DEFS[e.def], top = d ? this.sheets.look(d.id).top : 0, m = v?.m && v.body.visible && !v.m.fresh ? v.m : null
    this.harpoons.fire(x, y, z, f.tx, f.ty, Math.max(0.05, f.ticks / 20), { id: e ? e.id : -1, m, z: (!d ? 0 : d.air ? top * 0.72 : d.radius && d.radius < 30 ? 0.95 : d.kind === 'building' ? 0.7 : top * 0.36) * LIFT, r: d && d.radius >= 30 ? d.radius * 0.5 : 0 })
  }
  private event(f: SimEvent) {
    const d = DEFS[f.def]
    if (f.kind === 'hit' && d?.id === 'harponneur') { const e = f.id >= 0 ? this.sim!.entities.get(f.id) : undefined; this.harpoons.land(f.id, f.x, f.y, !!e, !!e && DEFS[e.def].armor === 'chair'); this.struck(f, 0); return }
    if (f.kind === 'shot') { if (this.shows(f.x, f.y) || this.shows(f.tx, f.ty)) this.shot(f); return }
    if (f.kind === 'death') { this.death(f); return }
    if (!this.shows(f.x, f.y)) return
    if (f.kind === 'hit') {
      this.struck(f, d?.weapon?.splash ?? 0)
      if (d?.id === 'brulesel') { if (Math.random() < 0.35) this.fx.leave(f.x + Math.random() * 40 - 20, f.y + Math.random() * 30 - 15, 26 + Math.random() * 26, 1.6 + Math.random()); if (Math.random() < 0.2) this.fx.decal(this.art.scorches[0], f.x, f.y, 44, 0.5) }
      else if (d?.id === 'corne') this.fx.pop(f.x, f.y, 0.4, 120, 0x9fe8ff, 0.3, 0.6)
      else if (d?.weapon?.splash) { this.fx.burst(f.x, f.y, d.id === 'ossuaire' || d.id === 'bombarde' ? 1.2 : d.id === 'phare' || d.id === 'penitent' ? 0.55 : 0.78); if (d.id === 'ossuaire' || d.id === 'bombarde') this.fx.shake = Math.max(this.fx.shake, 4) }
      else if (Math.random() < 0.35) { this.fx.puff(f.x, f.y, 0.4, 34, 0.7, 0xd8c0a8, 0.55); this.fx.sparks(f.x, f.y, 1, 0xffb060, 0.4) }
    } else if (f.kind === 'heal') { const s = this.fx.take(this.art.glow, this.glows), x = f.tx || f.x, y = f.ty || f.y; s.tint = 0x9af0a0; s.scale.set(0.16); s.position.set(x + Math.random() * 24 - 12, y * K - 30); this.fx.add(s, 0.8, (p, k, dt) => { p.s.y -= 40 * dt; p.s.alpha = 1 - k }) }
    else if (f.kind === 'deposit') { for (let i = 0; i < 5; i++) this.fx.puff(f.x + Math.random() * 40 - 20, f.y, 0.8, 50, 1.1, 0xeafffb, 0.6, Math.random() * 40 - 20, 30) }
    else if (f.kind === 'loot') { this.fx.sparks(f.x, f.y, 14, COLORS.salt, 0.7); this.fx.pop(f.x, f.y, 0.5, 200, COLORS.salt, 0.7, 0.8) }
    else if (f.kind === 'bounty') { if (f.army === this.me) this.word(`+${f.amount}`, f.x, f.y * K - 50, COLORS.salt) }
    else if (f.kind === 'promoted') { this.fx.pop(f.x, f.y, 0.9, 110, 0xffc860, 0.6, 0.9); this.fx.sparks(f.x, f.y, 8, 0xffd890, 0.45, 1) }
    else if (f.kind === 'boarded') { // the wreck drives away under a new flag
      const c = f.army === 1 ? COLORS.teal : COLORS.red; this.fx.pop(f.x, f.y, 0.7, 260, c, 1, 1); this.fx.sparks(f.x, f.y, 16, c, 0.7, 0.8); this.fx.ring(f.x, f.y, 70, 10); this.fx.douse(f.x, f.y, 90)
      this.wreckage = this.wreckage.filter(q => { if (Math.hypot(q.x - f.x, q.y - f.y) > 40) return true; if (!q.s.destroyed) q.s.destroy(); return false })
    }
    else if (f.kind === 'relic') this.fx.pop(f.x, f.y, 3.6, 460, f.army === 1 ? COLORS.teal : COLORS.red, 1.6, 0.9)
    else if (f.kind === 'unfold') { this.fx.ring(f.x, f.y, 90, 12); this.fx.shake = Math.max(this.fx.shake, 2) }
    else if (f.kind === 'built' && d?.id === 'comptoir') { for (let i = 0; i < 34; i++) { const a = Math.random() * TAU; this.fx.puff(f.x + Math.cos(a) * d.w! * 31, f.y + Math.sin(a) * d.h! * 31, 0.2 + Math.random(), 130, 1.7, 0xd8b89c, 0.65, Math.cos(a) * 70, 20 - Math.sin(a) * 26) } this.fx.shake = Math.max(this.fx.shake, 5) }
    else if (f.kind === 'sold') { const w = (d?.w ?? 3) * 31, h = (d?.h ?? 3) * 31; for (let i = 0; i < 30; i++) this.fx.puff(f.x + (Math.random() * 2 - 1) * w, f.y + (Math.random() * 2 - 1) * h, 0.3 + Math.random(), 120, 1.6, 0xd8b89c, 0.65, Math.random() * 80 - 40, 26); this.fx.sparks(f.x, f.y, 12, COLORS.salt, 0.6) }
    else if (f.kind === 'placed') { const w = ((d?.w ?? 2) * CELL) / 2, h = ((d?.h ?? 2) * CELL) / 2; for (let i = 0; i < 26; i++) { const a = Math.random() * TAU; this.fx.puff(f.x + Math.cos(a) * w, f.y + Math.sin(a) * h, 0.1, 110, 1.5, 0xd8b89c, 0.6, Math.cos(a) * 60, 14 - Math.sin(a) * 26) } this.fx.shake = Math.max(this.fx.shake, 3) }
    else if (f.kind === 'rejeu') { this.fx.pop(f.x, f.y, 0.5, 700, 0xb48aff, 1.8, 1); this.fx.flare(f.x, f.y, 0.6, 1100, 0xa07aff, 2.6, 1); for (let i = 0; i < 40; i++) { const a = Math.random() * TAU, r = Math.random() * 280; this.fx.puff(f.x + Math.cos(a) * r, f.y + Math.sin(a) * r, 0.1, 100, 2.4, 0xb9a0e8, 0.6, 0, 60) } this.fx.shake = 8 }
  }
  /** Those a shot reaches stagger. */
  private struck(f: SimEvent, splash: number) {
    if (!splash) { const m = this.units.get(f.id)?.m; if (m && !m.fresh) this.mover.flinch(m, f.tx, f.ty, f.amount); return }
    for (const v of this.units.values()) if (v.m && v.body.visible && Math.abs(v.m.x - f.x) < splash + 20 && Math.abs(v.m.y - f.y) < splash + 20) this.mover.flinch(v.m, f.x, f.y, f.amount)
  }
  /** A soldier dies: thrown by the shell that killed him, or felled by the shot. */
  private fell(f: SimEvent, v: Actor) {
    const m = v.m!, id = m.def.id, kinds = v.look.kinds ?? 1, person = this.person(f.id, kinds), walk = v.look.walk || 1, set = this.sheets.sheet(id, f.army), g = this.sheets.frame(`${set}/${String(person * walk).padStart(2, '0')}-${String(m.head).padStart(2, '0')}`) ?? v.f; if (!g) { this.remains('mort', f, 0xe0d2c8); return }
    let end: End = 'shot', dx = Math.random() - 0.5, dy = Math.random() - 0.5, near = 0.5, best = 0
    for (const q of this.sim!.events) if (q.kind === 'hit') { // the worst thing that has just come down here
      const d = DEFS[q.def], w = d?.weapon, r = Math.hypot(q.x - m.x, q.y - m.y); if (!w || r > Math.max(60, w.splash + 40)) continue; const e = ending(d.id, w.splash), worth = w.damage * (1.2 - r / 260); if (worth <= best) continue
      best = worth; end = e; const far = e === 'blast' && r > 6; dx = m.x - (far ? q.x : q.tx); dy = m.y - (far ? q.y : q.ty); near = Math.max(0.3, 1 - r / (w.splash + 60))
    }
    const l = Math.hypot(dx, dy) || 1, chute = `${id}-chute-${f.army === 1 ? 'teal' : 'red'}`
    this.gore.die({ set, chute, falls: this.sheets.has(chute) ? v.look.poses?.chute ?? 0 : 0, person, walk, head: m.head, f: g, mid: v.look.mid, x: m.x, y: m.y, id, army: f.army, film: v.look.film }, end, dx / l, dy / l, near)
  }
  private person(id: number, kinds: number) { return person(id, kinds) }
  private death(f: SimEvent) {
    const d = DEFS[f.def], v = this.units.get(f.id)
    if (!(v ? v.seen : true) || !this.lit(f.x, f.y)) return
    if (d.kind === 'building') { this.collapse(f, v); return }
    if (d.radius < 30 && v?.m && v.body.visible) { this.fell(f, v); return }
    if (d.radius < 30) { this.fx.decal(this.art.bloods[Math.floor(Math.random() * 2)], f.x, f.y, 34 + Math.random() * 16, 0.9); this.remains('mort', f, 0xe0d2c8); return }
    const g = v?.f, look = v?.look, m = v?.m; if (g && m && look?.film?.chute && v.body.visible && this.gore.topple({ set: '', chute: '', falls: 0, person: this.person(f.id, look.kinds ?? 1), walk: look.walk, head: m.head, f: g, mid: look.mid, x: m.x, y: m.y, id: d.id, army: f.army, film: look.film }, () => this.burst(f), s => { if (s) this.wreckage.push({ s, x: f.x, y: f.y, t: this.time }); else this.remains(look.remains, f, 0xc0b0a8) })) return
    this.burst(f); this.remains(this.sheets.look(d.id).remains, f, 0xc0b0a8)
  }
  /** A machine blows up. */
  private burst(f: SimEvent) {
    const d = DEFS[f.def]; this.fx.burst(f.x, f.y, d.id === 'ossuaire' ? 2 : 1.25); this.fx.shake = Math.max(this.fx.shake, 9)
    const big = d.id === 'ossuaire' ? 1.7 : 1; this.fx.leave(f.x - 10, f.y - 20, (54 + Math.random() * 26) * big, 11 + Math.random() * 7); this.fx.leave(f.x + (Math.random() * 90 - 45) * big, f.y + (8 + Math.random() * 18) * big, 24 + Math.random() * 14, 6 + Math.random() * 6)
  }
  private remains(kind: string, f: SimEvent, tint: number) {
    const r = REMAINS[kind], army = f.army === 1 ? 'teal' : 'red', set = [r?.army ? `${kind}-${army}` : kind, kind.startsWith('epave') ? 'epave-teal' : ''].find(n => n && this.sheets.has(n)); if (!set) return
    const s = this.stand(set, f.x, f.y, r?.mid ?? 0.6, this.decals, this.sheets.any(set)); s.tint = set === 'epave-teal' ? 0x8a7a72 : tint; this.fx.keep(s); if (kind.startsWith('epave')) { const y0 = s.y, tilt = Math.random() < 0.5 ? -1 : 1; this.fx.add(this.fx.take(Texture.EMPTY, this.air), 0.9, (_p, k) => { if (s.destroyed) return; const q = k < 0.35 ? 1 - (k / 0.35) ** 2 : 0.22 * Math.sin(((k - 0.35) / 0.65) * Math.PI) * (1 - k); s.y = y0 - 20 * q; s.rotation = tilt * 0.13 * (k < 0.35 ? q : -q) }); this.wreckage.push({ s, x: f.x, y: f.y, t: this.time }); if (this.wreckage.length > 60) this.wreckage.shift() }
  }
  private collapse(f: SimEvent, v?: Actor) {
    const d = DEFS[f.def], w = d.w! * CELL, h = d.h! * CELL, q = this.sheets.frame(`${this.sheets.sheet(d.id, f.army)}/00-00`); this.fx.shake = Math.max(this.fx.shake, 14)
    for (let i = 0; i < 2 + d.w! / 2; i++) { const x = f.x + (Math.random() - 0.5) * w * 0.7, y = f.y + (Math.random() - 0.5) * h * 0.6; this.fx.later(0.08 + i * 0.17, () => this.fx.burst(x, y, 0.9 + Math.random() * 0.8)) }
    for (let i = 0; i < 5; i++) this.fx.decal(this.art.scorches[i % 3], f.x + (Math.random() - 0.5) * w * 0.6, f.y + (Math.random() - 0.5) * h * 0.6, 90 + Math.random() * 60, 0.95)
    this.remains(this.sheets.look(d.id).remains, f, 0xffffff)
    this.fx.ring(f.x, f.y, Math.max(w, h) * 0.8, 22, 0xc0a088, 0.6); for (let i = 0; i < 5; i++) this.fx.leave(f.x + (Math.random() - 0.5) * w * 0.7, f.y + (Math.random() - 0.5) * h * 0.7, 40 + Math.random() * 60, 10 + Math.random() * 12)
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
  // Small signs above the field: a wrench, chevrons, a grapple
  private tools: Sprite[] = []; private toolN = 0; private signs = new Map<string, Texture>(); private arcs = new Graphics(); private words: { t: Text; age: number }[] = []; private wreckage: { s: Sprite; x: number; y: number; t: number }[] = []
  private badge(t: Texture, x: number, y: number, scale: number, alpha = 1, turn = 0) { let s = this.tools[this.toolN]; if (!s) { s = new Sprite(); s.anchor.set(0.5); this.tools.push(s); this.bars.addChild(s) } this.toolN++; s.visible = true; s.texture = t; s.position.set(x, y); s.rotation = turn; s.scale.set(scale); s.alpha = alpha }
  private sign(name: string, w: number, h: number, draw: (g: CanvasRenderingContext2D) => void): Texture { let t = this.signs.get(name); if (!t) { const [c, g] = canvas(w, h); g.lineJoin = g.lineCap = 'round'; draw(g); t = Texture.from(c); this.signs.set(name, t) } return t }
  /** Strokes a dark outline, then the brass on top. */
  private brass(g: CanvasRenderingContext2D, path: () => void, w: number) { for (const [l, c] of [[w + 6, '#17121a'], [w, '#e8b45e'], [w * 0.35, '#fff0c0']] as [number, string][]) { g.lineWidth = l; g.strokeStyle = c; g.beginPath(); path(); g.stroke() } }
  private chevrons(n: number) { return this.sign(`rank${n}`, 40, 46, g => { for (let i = 0; i < n; i++) this.brass(g, () => { g.moveTo(8, 38 - i * 12); g.lineTo(20, 28 - i * 12); g.lineTo(32, 38 - i * 12) }, 5) }) }
  private wrench(x: number, y: number) {
    this.badge(this.sign('wrench', 64, 64, g => { g.beginPath(); g.moveTo(10, 54); g.lineTo(32, 32); g.bezierCurveTo(26, 16, 40, 4, 54, 9); g.lineTo(43, 20); g.lineTo(46, 27); g.lineTo(53, 28); g.lineTo(60, 16); g.bezierCurveTo(63, 32, 50, 44, 38, 38); g.lineTo(17, 60); g.closePath(); g.lineWidth = 7; g.strokeStyle = '#17121a'; g.stroke(); g.fillStyle = '#ffd98a'; g.fill() }), x, y, 1.1, 1, Math.sin(this.time * 6) * 0.35)
  }
  private grapple() { return this.sign('grapple', 72, 84, g => { this.brass(g, () => { g.moveTo(36, 24); g.lineTo(36, 72); g.moveTo(14, 50); g.quadraticCurveTo(16, 74, 36, 74); g.quadraticCurveTo(56, 74, 58, 50); g.moveTo(8, 58); g.lineTo(14, 48); g.lineTo(23, 55); g.moveTo(49, 55); g.lineTo(58, 48); g.lineTo(64, 58); g.moveTo(24, 34); g.lineTo(48, 34) }, 6); this.brass(g, () => g.arc(36, 15, 8, 0, TAU), 5) }) }
  /** Wrecks our infantry can still board: gold ring, grapple above, and a second ring that fills while they work. */
  private hulls(sim: Sim, zoom: number) {
    const g = this.arcs; g.clear(); if (g.parent !== this.bars) this.bars.addChild(g)
    for (const h of sim.hulls ?? []) {
      if (h.army === this.me || !this.shows(h.x, h.y)) continue
      const d = DEFS[h.def], x = h.x, y = h.y * K, r = d.radius * 1.35, a = h.left < 100 ? (h.left / 100) * (0.6 + 0.4 * Math.sin(this.time * 14)) : 1, w = 2.6 / zoom, beat = 0.5 + 0.5 * Math.sin(this.time * 3 + h.id)
      this.ring(x, h.y, r * (1 + beat * 0.06), 0xffc860, a * 0.85); this.fx.light(x, h.y, 0.2, r * 2, 0xffc870, 0.32 * a)
      this.badge(this.grapple(), x, y - 70 - beat * 8, Math.max(0.62, 0.42 / zoom), a)
      if (h.claim > 0) { const n = 40, m = Math.max(1, Math.round(n * Math.min(1, h.claim))); for (const [l, c] of [[w * 2.6, 0x17121a], [w * 1.5, 0xfff0b0]]) { g.moveTo(x, y - r * K); for (let i = 1; i <= m; i++) { const q = (i / n) * TAU; g.lineTo(x + Math.sin(q) * r, y - Math.cos(q) * r * K) } g.stroke({ width: l, color: c, alpha: a }) } }
    }
  }
  private word(text: string, x: number, y: number, color: number) { const t = new Text({ text, style: { fontFamily: 'Spectral, Georgia, serif', fontSize: 30, fontWeight: '700', fill: color, stroke: { color: 0x17121a, width: 6 } } }); t.anchor.set(0.5, 1); t.position.set(x, y); this.bars.addChild(t); this.words.push({ t, age: 0 }); if (this.words.length > 14) this.words.shift()!.t.destroy() }
  private speak(dt: number, zoom: number) { this.words = this.words.filter(q => { if ((q.age += dt) > 1.5) { q.t.destroy(); return false } q.t.y -= dt * 34; q.t.scale.set(Math.min(1.4, 0.75 / zoom)); q.t.alpha = Math.min(1, (1.5 - q.age) * 2.5); return true }) }
  private lamp(x: number, y: number, z: number, r: number, color: number, a: number) { this.fx.light(x, y, z, r, color, a) }
  /** Units drawn on top of each other step aside a little; the simulation knows nothing of it. */
  private readonly cells: (Actor | null)[] = new Array(1024).fill(null); private readonly near: Actor[] = []
  private spread(dt: number) {
    const { cells, near } = this, C = 100, slot = (i: number, j: number) => (Math.imul(i, 73) + Math.imul(j, 151)) & 1023; near.length = 0; cells.fill(null)
    for (const v of this.units.values()) if (v.r && v.body.visible) { near.push(v); const k = slot(Math.floor((v.gx + v.ox) / C), Math.floor((v.gy + v.oy) / C)); v.next = cells[k]; cells[k] = v }
    const q = Math.min(1, dt * 7)
    for (const v of near) {
      const i = Math.floor((v.gx + v.ox) / C), j = Math.floor((v.gy + v.oy) / C); let px = 0, py = 0
      for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (let o = cells[slot(i + a, j + b)]; o; o = o.next) { if (o === v) continue; const dx = v.gx + v.ox - o.gx - o.ox, dy = (v.gy + v.oy - o.gy - o.oy) * 0.84, d = Math.hypot(dx, dy) || 0.1, gap = v.r + o.r - d; if (gap > 0) { const m = (gap * o.r) / (v.r + o.r) / d; px += dx * m; py += dy * m } }
      v.ox += (px - v.ox * 0.12) * q; v.oy += (py - v.oy * 0.12) * q; const l = Math.hypot(v.ox, v.oy), m = v.r < 30 ? 12 : 4; if (l > m) { v.ox *= m / l; v.oy *= m / l }
    }
  }

  private make(e: Entity): Actor {
    { const id = DEFS[e.def].id; const l = this.sheets.look(id), c = e.army === 1 ? 'teal' : 'red'; if (l.poses?.chute || l.film?.chute || l.film?.deaths) this.sheets.has(`${id}-chute-${c}`); for (const s of deaths(id, e.army, l.film)) this.sheets.has(s); if (l.film?.deaths) this.sheets.has(`${id}-morceaux-${c}`); if (DEFS[e.def].armor === 'chair') this.sheets.has(`morceaux-${e.army === 1 ? 'teal' : 'red'}`) } // asked for now, so that the first to die does not wait for its pictures
    const d = DEFS[e.def], body = new Sprite(), shade = new Sprite(); this.actors.addChild(body); this.shades.addChild(shade);
    const unit = d.kind === 'unit', wide = d.radius < 30 ? 2.9 : 3.1, foot = unit && !d.air ? new Sprite(this.art.contact) : null; if (foot) { foot.anchor.set(0.5); foot.scale.set((d.radius * wide) / 64, (d.radius * wide * K) / 64); this.shades.addChild(foot) }
    const m = unit ? new Motion(e.id, e.def) : null, legs = m && ['pelerin', 'harponneur', 'fossoyeuse', 'veuve', 'penitent', 'ossuaire'].includes(d.id) ? new Sprite() : null; if (legs) this.actors.addChild(legs)
    return { parts: null, m, legs, f: null, code: -1, next: null, body, shade, foot, ox: 0, oy: 0, gx: 0, gy: 0, r: !unit || d.air ? 0 : d.radius < 30 ? 26 : d.radius * 1.3, key: '', alpha: this.time < 0.1 ? 1 : 0, crop: null, scaffold: null, look: this.sheets.look(d.id), seen: false, shots: 0 }
  }
  private free(id: number, v: Actor) { if (v.m) this.harpoons.forget(v.m); if (v.parts) for (const s of v.parts) s.destroy(); v.body.destroy(); v.legs?.destroy(); v.shade.destroy(); v.foot?.destroy(); v.scaffold?.destroy(); v.crop?.destroy(); this.units.delete(id); this.selected.delete(id) }
  private hide(v: Actor) { if (v.parts) for (const s of v.parts) s.visible = false; if (v.m) v.m.fresh = true; if (v.legs) v.legs.visible = false; v.body.visible = v.shade.visible = false; if (v.foot) v.foot.visible = false; if (v.scaffold) v.scaffold.visible = false; }

  /** `a` blends the last two ticks, so motion is smooth at any refresh rate. */
  draw(a: number, dt: number, cam: Camera, w: number, h: number) {
    const sim = this.sim; if (!sim) return
    this.time += dt; this.rectN = this.ringN = this.toolN = 0
    const px = this.app.renderer.resolution, sx = Math.round((w / 2 - cam.x * cam.zoom + (Math.random() - 0.5) * this.fx.shake) * px) / px, sy = Math.round((h / 2 - cam.y * cam.zoom + (Math.random() - 0.5) * this.fx.shake) * px) / px // whole pixels of the screen: the ground slides without shimmering
    for (const c of [this.root, this.overlay, this.bars]) { c.scale.set(cam.zoom); c.position.set(sx, sy) }
    const box = (this.box = { l: cam.x - w / 2 / cam.zoom, r: cam.x + w / 2 / cam.zoom, t: cam.y - h / 2 / cam.zoom, b: cam.y + h / 2 / cam.zoom })
    this.post.begin(w, h, sx, sy, cam.zoom, this.time); this.fog!.update(sim.fog[this.me], dt)
    if (!this.ground!.aim(box, dt)) this.sheets.pour()
    for (const [id, v] of this.units) if (!sim.entities.has(id)) this.free(id, v)
    for (const e of sim.entities.values()) this.actor(sim, e, a, dt, cam.zoom)
    for (const q of this.wreckage) { const k = (this.time - q.t - 25) / 60; if (k > 0 && k < 1.1 && !q.s.destroyed) q.s.alpha = 1 - 0.42 * Math.min(1, k) } // the salt slowly takes the old wrecks
    this.spread(dt); this.scenery(sim, dt); this.hulls(sim, cam.zoom); this.speak(dt, cam.zoom); this.mover.step(dt); this.gore.step(dt); this.harpoons.step(dt); this.fx.step(dt); this.life.step(dt, box, this.width, this.height); this.tumble(dt)
    for (let i = this.rectN; i < this.rects.length; i++) this.rects[i].visible = false
    for (let i = this.ringN; i < this.rings.length; i++) this.rings[i].visible = false
    for (let i = this.toolN; i < this.tools.length; i++) this.tools[i].visible = false
    this.crowds.fill(box.l - 20, box.t - 20, box.r + 20, box.b + 20)
  }

  private actor(sim: Sim, e: Entity, a: number, dt: number, zoom: number) {
    const d = DEFS[e.def]; let v = this.units.get(e.id); const mine = e.army === this.me, seen = mine || this.fog!.reveal || sim.sees(this.me, e.id)
    if (!v) { if (!seen) return; v = this.make(e); this.units.set(e.id, v) }
    v.seen = seen; v.alpha = Math.min(1, Math.max(0, v.alpha + (seen ? dt : -dt) * 4)); if (!v.alpha && !seen) { this.hide(v); return }
    // Soldiers keep a small place of their own, so ranks look like a crowd
    const m = v.m, foot = !!m && d.radius < 30, gx = (e.px + (e.x - e.px) * a) / FP + (foot ? ((e.id * 37) % 23) - 11 : 0), gy = (e.py + (e.y - e.py) * a) / FP + (foot ? ((e.id * 53) % 23) - 11 : 0), big = m ? d.radius * 2 + 120 : d.w! * CELL * 0.8, z = d.air ? (this.sheets.borrowed(d.id) ? 3.1 : 0) + Math.sin(this.time * 2 + e.id) * 0.12 : 0, b = this.box
    if (gx < b.l - big || gx > b.r + big || gy * K < b.t - big || gy * K > b.b + big + 200) { this.hide(v); return }
    v.body.visible = v.shade.visible = true; v.gx = gx; v.gy = gy
    const up = m ? 1 : e.built / 1000, f1 = Math.max(0, e.hp / d.hp); let x = gx, y = gy
    if (m) {
      m.dig = e.order === 'harvest' && !m.walking && d.traits.includes('harvest') && Math.hypot(e.x - e.px, e.y - e.py) < 60 ? 1 : 0
      const aiming = e.target >= 0 && !m.walking; this.mover.advance(m, v.look, gx + v.ox, gy + v.oy, (e.facing / 65536) * TAU, dt, aiming, seen, e.army); x = m.x; y = m.y; this.wear(e, v, m, aiming, z)
    } else this.raise(e, v, x, y, up)
    v.body.zIndex = d.air ? y + 20000 : y; v.body.alpha = v.alpha * (e.hidden ? 0.45 : 1); v.shade.alpha = v.alpha * up * (d.air ? 0.6 : 1); v.body.tint = e.revenant ? 0x86a4ff : !foot && f1 < 0.5 ? (f1 < 0.25 ? 0xa8948c : 0xc8b6ae) : 0xffffff; if (e.revenant) { v.body.alpha *= 0.62; v.shade.alpha *= 0.3; if (Math.random() < dt * 5) this.fx.puff(x, y, 0.7, 44, 1.4, 0xcfe0ff, 0.55, Math.random() * 30 - 15, 34) }
    if (!m && v.look.parts && up >= 1) this.turn(v, e.army, y)
    if (v.legs?.visible) { v.legs.zIndex = y - 0.01; v.legs.alpha = v.body.alpha; v.legs.tint = v.body.tint }
    if (e.revenant) this.lamp(x, y, 0.4, 130, 0x7a8cff, 0.55)
    if (v.foot) { v.foot.visible = true; v.foot.position.set(x + d.radius * 0.18, y * K + d.radius * 0.1); v.foot.alpha = v.body.alpha * (foot ? 0.7 : 0.85) }
    if (d.kind === 'building') this.building(e, v, x, y, up, f1, dt)
    else {
      const ang = m!.turn
      if (!foot && f1 < 0.45) { this.fx.column(`u${e.id}`, x, y, (v.look.top * 0.45) + z, 46, 0.85, 0x8c8286, y + 2); if (f1 < 0.33) this.fx.hull(`u${e.id}`, x, y, d.radius, v.look.top + z * 2, ang, Math.min(1, 1.3 - f1 * 3)) }
      if (m!.dig && seen) this.mover.scrape(m!, dt)
      if (e.deployed) this.ring(x, y, d.radius * 1.3, COLORS.brass, 0.5)
    }
    const sel = this.selected.has(e.id), hov = this.hover === e.id, color = mine ? COLORS.bone : e.army < 0 ? COLORS.brass : COLORS.red, top = y * K - ((e.unfold ? this.sheets.look('comptoir').top : v.look.top) + z) * LIFT - 14
    if ((sel || hov) && d.kind === 'unit') this.ring(x, y, d.radius * 1.15, color, sel ? 0.95 : 0.5)
    if ((sel || hov) && d.kind === 'building') { const W = (d.w! * CELL) / 2 + 6, H = ((d.h! * CELL) / 2) * K + 6, l = 26, t = 3 / zoom, al = sel ? 0.95 : 0.5, cy = y * K; for (const i of [-1, 1]) for (const j of [-1, 1]) { this.rect(i < 0 ? x - W : x + W - l, cy + j * H - (j > 0 ? t : 0), l, t, color, al); this.rect(x + i * W - (i > 0 ? t : 0), j < 0 ? cy - H : cy + H - l, t, l, color, al) } }
    if (e.unfold) {
      const q = 1 - e.unfold / RULES.unfold, W = 150, bh = Math.max(8, 7 / zoom), t2 = top - bh - 10; this.rect(x - W / 2 - 3, t2 - 3, W + 6, bh + 6, 0x120b10, 0.9 * v.alpha); this.rect(x - W / 2, t2, W * q, bh, COLORS.brass, v.alpha); this.ring(x, y, d.radius * (1.2 + q * 0.6), mine ? COLORS.brass : COLORS.teal, 0.55)
      if (seen && dt) { const w = DEFS[D.comptoir]; if (Math.random() < dt * 16) { const a = Math.random() * TAU, r = 0.35 + q * 0.65; this.fx.puff(x + (Math.cos(a) * w.w! * CELL * r) / 2, y + (Math.sin(a) * w.h! * CELL * r) / 2, 0.1, 80, 1.5, 0xd8b89c, 0.5, Math.cos(a) * 34, 16) } if (Math.random() < dt * 6) this.fx.sparks(x + Math.random() * 120 - 60, y, 3, 0xffc070, 0.4) }
    }
    if (sel || hov || f1 < 0.6 || (up < 1 && mine)) {
      const W = d.kind === 'building' ? d.w! * 34 : Math.max(38, d.radius * 1.5), bh = Math.max(5, 4 / zoom), q = up < 1 ? up : f1
      this.rect(x - W / 2 - 2, top - 2, W + 4, bh + 4, 0x120b10, 0.85 * v.alpha); this.rect(x - W / 2, top, W * q, bh, up < 1 ? COLORS.brass : f1 > 0.6 ? COLORS.good : f1 > 0.3 ? 0xe0a03c : COLORS.bad, v.alpha)
      if (!mine) this.rect(x - W / 2 - 2, top + bh + 2, W + 4, 2, COLORS.teal, v.alpha)
      if (d.traits.includes('harvest') && e.cargo > 0) for (let i = 0; i < Math.min(5, Math.ceil(e.cargo / RULES.cargo * 5)); i++) this.rect(x - W / 2 + i * 9, top + bh + 5, 7, 7, COLORS.salt)
    }
    if (e.rank > 0) this.badge(this.chevrons(e.rank), x + (d.kind === 'building' ? d.w! * 34 : Math.max(38, d.radius * 1.5)) / 2 + 12 / zoom, top + 2, 0.5 / zoom, v.alpha)
  }
  /** Picks and places the picture of a unit. Names are made only when the picture changes. */
  private wear(e: Entity, v: Actor, m: Motion, aiming: boolean, z: number) {
    const { look } = v, deep = e.deployed && !!look.deployed && this.sheets.has(`${look.deployed}-red`), p = e.unfold ? this.opening(e, m) : pose(this.sheets, m, look, e.army, aiming, this.time, deep ? look.deployed! : m.def.id), walk = look.walk || 1
    const k = p ? p.k : m.gait ? (m.step >= 0 ? m.step : look.stride ? Math.round(walk / 4) : 0) : walk > 1 ? Math.floor(m.phase) % walk : 0, code = ((p ? p.set.length * 64 + p.n : 0) * 2 + +deep) * 4096 + k * 32 + m.head + (e.army === 1 ? 0.5 : 0)
    if (code !== v.code) {
      const set = p ? p.set : this.sheets.sheet(deep ? look.deployed! : m.def.id, e.army), hd = String(m.head).padStart(2, '0'), h2 = String(Math.round(m.head / 2) % 8).padStart(2, '0'), at = (n: number, half = false) => `${String(n).padStart(2, '0')}-${half ? h2 : hd}`, who = this.person(e.id, look.kinds ?? 1), half = !!p && this.sheets.eight(set), own = at(who * (p ? p.n : walk) + k, half), base = this.sheets.sheet(m.def.id, e.army)
      v.code = code; v.key = `${set}/${own}`; let f = this.sheets.frame(v.key); if (!f) { v.key = `${set}/${at(k, half)}`; f = this.sheets.frame(v.key) } if (!f) { v.key = `${set}/${at(0, half)}`; f = this.sheets.frame(v.key) } if (!f) { v.key = `${base}/${at(0)}`; f = this.sheets.frame(v.key) ?? this.sheets.frame(`${base}/00-00`) }
      if (!f) { v.body.texture = Texture.WHITE; v.body.anchor.set(0.5, 0.8); v.body.width = v.body.height = m.def.radius * 1.6; v.f = null; v.body.position.set(m.x, m.y * K); return }
      v.f = f; this.dress(v.body, f); const s = this.sheets.frame(`${set}-ombre/${own}`) ?? this.sheets.frame(`${set}-ombre/${at(k, half)}`) ?? this.sheets.frame(`${set}-ombre/${at(0, half)}`) ?? this.sheets.frame(`${base}-ombre/${at(0)}`); if (s) this.dress(v.shade, s); else v.shade.texture = Texture.EMPTY
    }
    const f = v.f; if (!f) { v.body.position.set(m.x, m.y * K); return }
    if (v.legs) { const on = this.mover.figure(m, v.key, f, look.mid, v.body, v.legs, v.shade, m.def.radius < 30 ? 0.95 + ((e.id * 41) % 13) / 100 : 1); v.legs.visible = on; if (on) return; v.body.anchor.set(f.ax, f.ay); v.body.texture = f.texture }
    this.mover.hull(m, f, look.mid, z * LIFT, v.body, v.shade)
  }
  /** Eight pictures of the Arche opening, played over the time it takes. */
  /** Pictures of an Arche that unfolds, in its own colours only. */
  private opening(e: Entity, m: Motion) { const set = `${m.def.id}-tir-${e.army === 1 ? 'teal' : 'red'}`; return this.sheets.has(set) ? { set, k: Math.min(7, Math.floor((1 - e.unfold! / RULES.unfold) * 8)), n: 8 } : null }
  /** Wheels, pumps and bellows of a building. */
  private turn(v: Actor, army: number, y: number) {
    const list = v.look.parts!; if (!v.parts) v.parts = list.map(() => { const s = new Sprite(Texture.EMPTY); this.actors.addChild(s); return s })
    for (let i = 0; i < list.length; i++) { const p = list[i], s = v.parts[i], f = this.sheets.frame(`${p.set}-${army === 1 ? 'teal' : 'red'}/${String(Math.floor(this.time * p.fps) % p.n).padStart(2, '0')}-00`); s.visible = !!f; if (!f) continue; this.dress(s, f); s.position.copyFrom(v.body.position); s.zIndex = y + (p.z ?? 1) * 0.1; s.alpha = v.body.alpha; s.tint = v.body.tint }
  }
  /** The picture of a building, or the part of it that already stands. */
  private raise(e: Entity, v: Actor, x: number, y: number, up: number) {
    const d = DEFS[e.def], set = this.sheets.sheet(d.id, e.army), key = `${set}/00-00`, mid = v.look.mid; v.body.position.set(x, y * K - mid * LIFT); v.shade.position.set(x, y * K - mid * LIFT); if (up >= 1 && key === v.key) return
    const f = this.sheets.frame(key); if (!f) { v.body.texture = Texture.WHITE; v.body.anchor.set(0.5, 0.8); v.body.width = v.body.height = 200; v.key = key; return }
    if (v.key !== key) { const s = this.sheets.frame(`${set}-ombre/00-00`); if (s) { this.dress(v.shade, s); v.shade.scale.set(s.scale * v.look.scale) } else v.shade.texture = Texture.EMPTY }
    if (up < 1) {
      const r = f.texture.frame, p = Math.max(0.03, Math.min(1, up * 1.06)); if (!v.crop) v.crop = new Texture({ source: f.texture.source, frame: r.clone(), dynamic: true })
      v.crop.frame.y = r.y + r.height * (1 - p); v.crop.frame.height = r.height * p; v.crop.update(); v.body.texture = v.crop; v.body.scale.set(f.scale * v.look.scale); v.body.anchor.set(f.ax, (f.ay - (1 - p)) / p); v.key = ''
    } else { this.dress(v.body, f); v.body.scale.set(f.scale * v.look.scale); v.key = key; v.crop?.destroy(); v.crop = null }
  }
  private building(e: Entity, v: Actor, x: number, y: number, up: number, hp: number, dt: number) {
    const d = DEFS[e.def], w = d.w! * CELL, h = d.h! * CELL
    if (up < 1) {
      if (!v.scaffold) { const s = new Sprite(this.scaffold(d.w!, d.h!, Math.min(3.4, v.look.top * 0.7))); s.anchor.set(0.5, 1); this.actors.addChild(s); v.scaffold = s }
      v.scaffold.visible = true; v.scaffold.position.set(x, y * K + (h * K) / 2 + 20); v.scaffold.zIndex = y + 1; v.scaffold.alpha = Math.min(1, up * 12, (1 - up) * 6) * v.alpha
      if (Math.random() < dt * 14) { const a = Math.random() * TAU; this.fx.puff(x + (Math.cos(a) * w) / 2, y + (Math.sin(a) * h) / 2, 0.1 + Math.random() * up * 2, 80, 1.5, 0xd8b89c, 0.5, Math.cos(a) * 24, 18) }
      if (Math.random() < dt * 5) this.fx.sparks(x + (Math.random() - 0.5) * w * 0.7, y, 2, 0xffc070, 0.35)
      return
    }
    if (e.repairing && v.seen) { if (Math.random() < dt * 7) this.fx.sparks(x + (Math.random() - 0.5) * w * 0.7, y + h * 0.2, 4, 0xffd890, 0.4); this.wrench(x, y * K - v.look.top * LIFT * 0.55) }
    if (v.scaffold) { v.scaffold.destroy(); v.scaffold = null; for (let i = 0; i < 14; i++) this.fx.puff(x + (Math.random() - 0.5) * w, y + (Math.random() - 0.5) * h, 0.2, 100, 1.6, 0xd8b89c, 0.5, Math.random() * 60 - 30, 20) }
    if (!v.alpha || !v.seen) return
    const spot = (i: number): [number, number, number] => [x + (((e.id * 37 + i * 61) % 100) / 100 - 0.5) * w * 0.6, y + (((e.id * 53 + i * 29) % 100) / 100 - 0.5) * h * 0.4, 0.6 + (((i * 47 + e.id) % 10) / 9) * v.look.top * 0.35]
    if (hp < 0.66) { const n = hp < 0.33 ? 4 : hp < 0.5 ? 3 : 1; for (let i = 0; i < n; i++) { const [px, py, pz] = spot(i); this.fx.column(`b${e.id}:${i}`, px, py, pz + 0.4, 60 + ((e.id * 7 + i * 23) % 40), hp < 0.4 ? 0.95 : 0.65, 0x90868a, y + 2) } }
    if (hp < 0.5) for (let i = 0; i < (hp < 0.25 ? 5 : hp < 0.37 ? 3 : 2); i++) { const [px, py, pz] = spot(i), back = i % 2 === 0; this.fx.burn(`b${e.id}:${i}`, px, back ? y - h * 0.3 : py, back ? v.look.top * 0.26 : pz, back ? 62 + ((e.id * 13 + i * 31) % 40) : 24 + ((e.id * 13 + i * 31) % 18), back ? y - 1 : y + 3 + i) } // big ones rise from behind the roof, small ones come out of the front
    ;(v.look.smoke ?? []).forEach(([cx, cy, cz], i) => this.fx.column(`c${e.id}:${i}`, x + cx * PPU, y - cy * PPU, cz, 62 + ((e.id * 7 + i * 13) % 22), 0.78, 0xcfc0be, y + 1))
    const dim = d.id === 'phare' && e.army === this.me && this.sim!.players[this.me].used > this.sim!.players[this.me].made ? 0.1 : 1
    this.life.home(e.id, d.id, v.body.x, v.body.y, y, e.army === 1 ? 0x2fb8ae : 0xc8262c, v.alpha, dim < 1)
    for (const [cx, cy, cz, r, c] of v.look.lights ?? []) this.lamp(x + cx * PPU, y - cy * PPU, cz * 0.8, r * 1.35, c, 0.6 * dim * (0.85 + 0.15 * Math.sin(this.time * 7 + e.id + cx)))
  }

  private scenery(sim: Sim, dt: number) {
    const b = this.box, inside = (x: number, y: number, p: number) => x > b.l - p && x < b.r + p && y * K > b.t - p && y * K < b.b + p, w = sim.map.w, fog = sim.fog[this.me], reveal = this.fog!.reveal
    const twinkle = (x: number, y: number, tint: number, size: number) => { const s = this.fx.take(this.art.glow, this.glows); s.position.set(x, y); s.tint = tint; s.alpha = 0; this.fx.add(s, 0.75, (t, k) => { const m = Math.sin(k * Math.PI); t.s.scale.set(0.03 + m * 0.02 * size, m * 0.36 * size); t.s.alpha = m }) }
    for (const q of this.salt) { const left = sim.saltLeft[q.i], f = left / q.full, p = sim.map.salt[q.i]; q.s.visible = q.shade.visible = left > 0 && inside(q.s.x, q.s.y / K, 90) && (reveal || fog[p.y * w + p.x] > 0); if (q.s.visible) { const n = f > 0.66 ? 2 : f > 0.3 ? 1 : 0; if (n !== q.size || !q.s.label) { q.size = n; q.s.label = 'sel'; for (const [t, o] of [['sel', q.s], ['sel-ombre', q.shade]] as [string, Sprite][]) { const g = this.sheets.frame(`${t}/0${n}-0${q.v}`); if (g) this.dress(o, g) } } if (Math.random() < dt * 0.06 && this.lit(q.s.x, q.s.y / K)) twinkle(q.s.x + Math.random() * 30 - 15, q.s.y - 30 - Math.random() * 30, 0xdffffa, 1) } }
    this.relics.forEach((r, i) => { const o = sim.relicOwner[i], known = reveal || fog[Math.floor(r.y / CELL) * w + Math.floor(r.x / CELL)] > 0, on = known && inside(r.x, r.y, 400); r.s.visible = on; if (!on) return; const c = o === 0 ? 0xff6a50 : o === 1 ? 0x45e6dc : 0xcfc4e8, a = (o < 0 ? 0.4 : 0.85) * (0.85 + 0.15 * Math.sin(this.time * 3)); this.lamp(r.x, r.y, 3.9, 150, c, a); this.lamp(r.x, r.y + 30, 0.4, 300, c, a * 0.6); this.ring(r.x, r.y, 4 * CELL, o === 0 ? COLORS.red : o === 1 ? COLORS.teal : COLORS.bone, 0.28) })
    this.wrecks.forEach((q, i) => { q.s.visible = inside(q.x, q.y, 300); q.s.tint = sim.wreckTaken[i] ? 0x8a7c7a : 0xb09a8a; if (q.s.visible && !sim.wreckTaken[i] && Math.random() < dt * 5 && this.lit(q.x, q.y)) twinkle(q.x + Math.random() * 120 - 60, q.y * K - Math.random() * 70, 0xffe0a0, 1.4) })
    for (const p of this.props) {
      const { q } = p, x = p.s.x, y = p.s.zIndex, on = inside(x, y, 460) && (reveal || fog[Math.floor(q.y) * w + Math.floor(q.x)] > 0); p.s.visible = p.shade.visible = on
      const n = q.mark && q.then !== undefined && this.marks_.has(q.mark) ? q.then : q.frame; if (n !== p.n) { p.n = n; for (const [t, o] of [[q.sprite, p.s], [q.sprite + '-ombre', p.shade]] as [string, Sprite][]) { const g = this.sheets.frame(`${t}/0${n}-00`); if (g) this.dress(o, g) } if (this.lit(x, y)) this.fx.pop(x, y, 1.4, 320, COLORS.salt, 1.2, 0.8) }
      if (on && q.sprite === 'vanne' && n === 1 && Math.random() < dt * 9) this.fx.puff(x + 130 + Math.random() * 50 - 25, y + 120 + Math.random() * 30, 0.1, 60, 1.1, 0xdffcf6, 0.55, Math.random() * 60 - 30, 34) // spray where the water lands
      if (on && q.sprite === 'citerne' && q.frame === 1 && Math.random() < dt * 2.5) this.fx.puff(x + Math.random() * 120 - 60, y, 4.2, 80, 2.4, 0xf0e4e0, 0.35, 10, 26) // a warm bath
    }
    for (const f of sim.fires ?? []) if (this.shows(f.x, f.y)) this.fx.burn(`s${Math.round(f.x)}:${Math.round(f.y)}`, f.x, f.y, 0, 34 + ((f.x * 7 + f.y * 3) % 26))
    // Buildings remembered under the fog
    const live = new Set<number>()
    if (!reveal) for (const g of sim.ghosts(this.me)) { const v = this.units.get(g.id); if (v?.seen) continue; live.add(g.id); let s = this.ghosts.get(g.id); if (!s) { s = this.ghost(g); this.ghosts.set(g.id, s) } s.visible = inside(g.x / FP, g.y / FP, 500) }
    for (const [id, s] of this.ghosts) if (!live.has(id)) { s.destroy(); this.ghosts.delete(id) }
  }
  private ghost(g: Ghost): Sprite { const id = DEFS[g.def].id, l = this.sheets.look(id), s = this.stand(this.sheets.sheet(id, g.army), g.x / FP, g.y / FP, l.mid, this.actors); if (l.scale !== 1) s.scale.set(s.scale.x * l.scale); return s }
  /** Buildings going down. */
  private tumble(dt: number) {
    this.falls = this.falls.filter(f => {
      f.age += dt; const p = 1 - (f.age / 1.5) ** 1.8, r = f.f.texture.frame; if (p <= 0.02) { f.s.destroy(); f.tex.destroy(); return false }
      f.tex.frame.height = r.height * p; f.tex.update(); f.s.position.set(f.x + (Math.random() - 0.5) * 8, f.bottom)
      if (Math.random() < dt * 40) { const a = Math.random() * TAU; this.fx.puff(f.x + (Math.cos(a) * f.w) / 2.4, f.y + (Math.sin(a) * f.h) / 2.2, 0.2, 160, 2.2, 0xc8a88e, 0.7, Math.cos(a) * 70, 20) } return true
    })
  }
  events() { if (this.sim) for (const f of this.sim.events) this.event(f) }

  /** Entity drawn under a ground point: sprites stand tall, so the test follows the body, not only the feet. */
  pick(x: number, y: number, ok: (e: Entity) => boolean): number {
    const sim = this.sim!; let best = 1e9, id = -1
    for (const e of sim.entities.values()) {
      if (!ok(e) || !(e.army === this.me || this.fog!.reveal || sim.sees(this.me, e.id))) continue
      const d = DEFS[e.def], v = this.units.get(e.id), on = v?.m && !v.m.fresh ? v.m : null, ex = on ? on.x : e.x / FP, ey = (on ? on.y : e.y / FP) - (d.air ? (3.1 * LIFT) / K : 0); let q: number
      if (d.kind === 'building') { const dx = Math.max(0, Math.abs(x - ex) - (d.w! * CELL) / 2), dy = Math.max(0, y > ey ? y - ey - (d.h! * CELL) / 2 : ey - y - (d.h! * CELL) / 2 - 60); q = dx || dy ? 1e9 : 60 }
      else { const tall = d.radius < 30 ? 44 : 34; q = Math.hypot(x - ex, Math.max(0, Math.abs(y - (ey - tall / 2)) - tall / 2)) - d.radius; if (q > (d.radius < 30 ? 14 : 8)) q = 1e9 }
      if (q < best) { best = q; id = e.id }
    }
    return id
  }
  count(army: Army) { let n = 0; for (const e of this.sim!.entities.values()) if (e.army === army && DEFS[e.def].kind === 'unit') n++; return n }
}
