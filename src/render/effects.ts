import { Container, Sprite, Texture } from 'pixi.js'
import type { FxArt } from './fxart.ts'
import type { Post } from './post.ts'
import { K, LIFT, type Book, type Sheets } from './sheets.ts'

const TAU = Math.PI * 2, MAX_PARTS = 900, WIND = 30
const rnd = (a = 1, b = 0) => b + Math.random() * (a - b), any = <T>(l: T[]) => l[Math.floor(Math.random() * l.length)]
export interface Particle { s: Sprite; age: number; life: number; tick: (p: Particle, k: number, dt: number) => void }
/** A fire or smoke column that lasts as long as someone asks for it each frame. */
interface Tongue { s: Sprite; next: Sprite | null; book: Book; f: number; rate: number; dx: number; dy: number; kx: number; ky: number }
interface Lasting { tongues: Tongue[]; a: number; asked: boolean; x: number; y: number; z: number; size: number; strength: number; seed: number; fire: boolean; order: number; heart?: Sprite; foot?: Sprite }
export interface Layers { decals: Container; actors: Container; air: Container; glow: Container }

/** Fire, smoke, light, sparks, debris and marks on the ground. x, y = ground pixels, z = height in cells. */
export class Effects {
  shake = 0; time = 0; private parts: Particle[] = []; private pool: Sprite[] = []; private lasting = new Map<string, Lasting>(); private embers: { x: number; y: number; until: number; size: number; key: string }[] = []; private n = 0; private waits: { at: number; f: () => void }[] = []
  readonly art: FxArt; readonly sheets: Sheets; readonly post: Post; readonly layers: Layers; private readonly shows: (x: number, y: number, pad?: number) => boolean
  constructor(art: FxArt, sheets: Sheets, post: Post, layers: Layers, shows: (x: number, y: number, pad?: number) => boolean) { this.art = art; this.sheets = sheets; this.post = post; this.layers = layers; this.shows = shows }
  clear() { this.parts = []; this.pool = []; this.lasting.clear(); this.embers = []; this.waits = []; this.shake = 0 }

  take(t: Texture, layer: Container, order = 0): Sprite { const s = this.pool.pop() ?? new Sprite(); s.texture = t; s.anchor.set(0.5); s.rotation = 0; s.alpha = 1; s.tint = 0xffffff; s.scale.set(1); s.zIndex = order; layer.addChild(s); return s }
  private drop(s: Sprite) { s.removeFromParent(); if (this.pool.length < 1500) this.pool.push(s); else s.destroy() }
  add(s: Sprite, life: number, tick: Particle['tick']) { if (this.parts.length > MAX_PARTS) this.drop(this.parts.shift()!.s); this.parts.push({ s, age: 0, life, tick }) }
  later(t: number, f: () => void) { this.waits.push({ at: this.time + t, f }) }

  // Light
  light(x: number, y: number, z: number, r: number, color: number, a: number) { this.post.lamp(x, y * K - z * LIFT, r, color, a) }
  /** A light that dies down. */
  flare(x: number, y: number, z: number, r: number, color: number, life: number, a = 1) { this.add(this.take(Texture.EMPTY, this.layers.air), life, (_p, k) => this.light(x, y, z, r * (0.75 + 0.25 * k), color, a * (1 - k) ** 1.6)) }
  /** A visible glow in the air, with its light. */
  pop(x: number, y: number, z: number, r: number, color: number, life: number, a = 1) { const s = this.take(this.art.glow, this.layers.glow); s.tint = color; s.position.set(x, y * K - z * LIFT); s.scale.set(r / 64, (r / 64) * 0.8); this.add(s, life, (p, k) => { p.s.alpha = a * 0.4 * (1 - k) ** 2; this.light(x, y, z, r * 1.7, color, a * (1 - k) ** 1.6) }) }

  // Smoke and dust
  puff(x: number, y: number, z: number, size: number, life: number, tint: number, alpha: number, vx = WIND, vz = 30) {
    const s = this.take(any(this.art.puffs), this.layers.actors, y + 6); s.position.set(x, y * K - z * LIFT); s.tint = tint; s.rotation = rnd(6); s.alpha = 0; const spin = rnd(0.35, -0.35), grow = rnd(1.5, 1.1)
    this.add(s, life, (p, k, dt) => { p.s.x += (vx * (1 - k * 0.5) + WIND * k) * dt; p.s.y -= vz * (1 - k * 0.6) * dt; p.s.rotation += spin * dt; p.s.scale.set((size / 128) * (0.4 + grow * Math.sqrt(k))); p.s.alpha = alpha * Math.min(1, k * 7) * (1 - k) ** 1.3 })
  }
  /** Dust thrown out along the ground. */
  ring(x: number, y: number, r: number, n: number, tint = 0x9c7d6c, alpha = 0.4) { for (let i = 0; i < n; i++) { const a = ((i + rnd()) / n) * TAU, q = rnd(1.2, 0.7); this.puff(x + Math.cos(a) * r * 0.4, y + Math.sin(a) * r * 0.4, 0.05, r * rnd(1.1, 0.7), rnd(1.7, 1), tint, alpha, Math.cos(a) * r * q * 1.5, -Math.sin(a) * r * q * K * 1.1 + 8) } }
  sparks(x: number, y: number, n: number, color = 0xffb060, force = 1, z = 0.5) {
    for (let i = 0; i < n; i++) {
      const e = this.take(this.art.streak, this.layers.glow), a = rnd(TAU), q = rnd(330, 60) * force, vx = Math.cos(a) * q, size = rnd(0.42, 0.16); let vy = Math.sin(a) * q * K * 0.5 - rnd(400, 120) * force; e.tint = color; e.anchor.set(0.85, 0.5); e.position.set(x, y * K - z * LIFT)
      this.add(e, rnd(1, 0.4), (p, k, dt) => { vy += 620 * dt; p.s.x += vx * dt; p.s.y += vy * dt; p.s.rotation = Math.atan2(vy, vx); p.s.scale.set(size * (0.4 + Math.hypot(vx, vy) / 420), size * 0.6); p.s.alpha = (1 - k) ** 0.7 })
    }
  }
  /** Glowing flecks that ride the hot air. */
  private fleck(x: number, y: number, z: number, spread: number) { const s = this.take(this.art.glow, this.layers.glow), w = rnd(6), up = rnd(95, 45), size = rnd(0.055, 0.025); s.position.set(x + rnd(spread, -spread), y * K - z * LIFT); this.add(s, rnd(2, 0.9), (p, k, dt) => { p.s.x += (WIND * (0.5 + k) + Math.sin(p.age * 5 + w) * 26) * dt; p.s.y -= up * (1 - k * 0.5) * dt; p.s.scale.set(size * (1 - k * 0.5)); p.s.tint = k < 0.35 ? 0xffd890 : k < 0.65 ? 0xff9038 : 0xd84418; p.s.alpha = Math.min(1, (1 - k) * 2) }) }
  private debris(x: number, y: number, n: number, force: number, tint = 0xffffff) {
    for (let i = 0; i < n; i++) {
      const s = this.take(any(this.art.chunks), this.layers.actors, y + 30), a = rnd(TAU), q = rnd(150, 30) * force, spin = rnd(16, -16), size = rnd(0.75, 0.25) * Math.sqrt(force); let h = 12, v = rnd(330, 130) * force, gx = x, gy = y; s.tint = tint; const smoky = i < n / 4; let trail = 0
      this.add(s, rnd(1.9, 1.2), (p, k, dt) => { if (h > 0 || v > 0) { v -= 640 * dt; h += v * dt; gx += Math.cos(a) * q * dt; gy += Math.sin(a) * q * dt; p.s.rotation += spin * dt; if (h < 0) { h = 0; v = v < -120 ? -v * 0.28 : 0 } if (smoky && (trail += dt) > 0.05) { trail = 0; this.puff(gx, gy, h / LIFT, 26, 0.7, 0x5a4a48, 0.45, 0, 8) } } p.s.position.set(gx, gy * K - h); p.s.zIndex = gy; p.s.scale.set(size); p.s.alpha = Math.min(1, (1 - k) * 5) })
    }
  }
  decal(t: Texture, x: number, y: number, r: number, alpha: number, turn = 0) { const s = new Sprite(t); s.anchor.set(0.5); s.position.set(x, y * K); if (turn) s.rotation = turn; s.width = r * 2; s.height = r * 2 * (turn ? 1 : K); if (!turn && Math.random() < 0.5) s.scale.x *= -1; s.alpha = alpha; this.keep(s) }
  keep(s: Sprite) { this.layers.decals.addChild(s); if (this.layers.decals.children.length > 460) this.layers.decals.removeChildAt(0).destroy() }

  // Fire
  private tongue(book: Book, dx: number, dy: number, kx: number, ky: number, smooth: boolean): Tongue { const s = this.take(book.frames[0], this.layers.actors), next = smooth ? this.take(book.frames[0], this.layers.actors) : null; for (const q of [s, next]) { q?.anchor.set(smooth ? 0.26 : 0.5, book.foot); if (q) q.alpha = 0 } return { s, next, book, f: rnd(book.frames.length), rate: book.fps * rnd(1.2, 0.85), dx, dy, kx, ky } }
  private ask(key: string, fire: boolean, x: number, y: number, z: number, size: number, strength: number, order: number, tint: number) {
    let b = this.lasting.get(key)
    if (!b) {
      const books = this.sheets.books[fire ? 'fire' : 'plume']; if (!books.length) return
      const m = () => (Math.random() < 0.5 ? -1 : 1), q = (size / 52) * (128 / books[0].w), tongues: Tongue[] = []
      if (!fire) tongues.push(this.tongue(any(books), 0, 0, (size / 100) * rnd(1.15, 0.85), (size / 100) * rnd(1.15, 0.9), true))
      else {
        // One main fire, then smaller ones beside and before it: never twice the same outline
        const i = Math.floor(rnd(books.length)), pick = (j: number) => books[(i + j) % books.length]
        tongues.push(this.tongue(pick(0), 0, 0, q * m() * rnd(1.25, 0.9), q * rnd(0.9, 0.62), false))
        if (size > 34) tongues.push(this.tongue(pick(1), size * rnd(0.75, 0.4) * m(), size * rnd(0.2, -0.1), q * m() * rnd(0.75, 0.45), q * rnd(0.7, 0.4), false))
        if (size > 54) tongues.push(this.tongue(pick(2), size * rnd(0.5, -0.5), size * rnd(0.45, 0.25), q * m() * rnd(0.62, 0.35), q * rnd(0.5, 0.3), false))
        if (size > 80) tongues.push(this.tongue(pick(3), -tongues[1].dx * rnd(1.2, 0.7), size * rnd(0.25, 0), q * m() * rnd(0.8, 0.5), q * rnd(0.85, 0.5), false))
      }
      b = { tongues, a: 0, asked: true, x, y, z, size, strength, seed: rnd(100), fire, order }; this.lasting.set(key, b); for (const t of tongues) { t.s.tint = tint; if (t.next) t.next.tint = tint }
    }
    b.asked = true; b.x = x; b.y = y; b.z = z; b.strength = strength; b.order = order
  }
  /** Keeps a fire burning. `size` = its width in pixels; `order` = what it stands in front of. */
  burn(key: string, x: number, y: number, z: number, size: number, order = y, strength = 1) { this.ask(key, true, x, y, z, size, strength, order, 0xffffff) }
  /** A hull on fire: flames behind it that rise over its back, smaller ones out of its hatches, and its own light on its plates. `heat` 0 to 1. */
  hull(key: string, x: number, y: number, r: number, top: number, turn: number, heat: number) {
    const c = Math.cos(turn), s = Math.sin(turn), at = (f: number, side: number): [number, number] => [x + (c * f - s * side) * r, y - (s * f + c * side) * r]
    const [bx, by] = at(-0.55, 0.1), [hx, hy] = at(-0.1, -0.15), [px, py] = at(0.4, 0.3)
    this.burn(`${key}b`, bx, by - r * 0.3, top * 0.42, r * 0.78, y - r * 0.8, 0.45 + 0.5 * heat)
    this.burn(`${key}h`, hx, hy, top * 0.5, r * 0.3, y + 2, 0.4 + 0.6 * heat); if (heat > 0.5) this.burn(`${key}p`, px, py, top * 0.36, r * 0.25, y + 3, heat)
    const w = this.time * 8 + x, fl = 0.8 + 0.14 * Math.sin(w) + 0.09 * Math.sin(w * 2.7); this.light(x, y, top * 0.4, r * 2.8, 0xff8238, 0.62 * heat * fl); this.light(bx, by, top * 0.5, r * 1.3, 0xffb070, 0.6 * heat * fl)
  }
  /** Keeps a column of smoke rising; `size` 100 = about four cells tall. */
  column(key: string, x: number, y: number, z: number, size: number, alpha: number, tint = 0xffffff, order = y) { this.ask(`s${key}`, false, x, y, z, size, alpha, order, tint) }
  /** A fire on the ground that lasts `t` seconds. */
  leave(x: number, y: number, size: number, t: number) { this.embers.push({ x, y, size, until: this.time + t, key: `g${this.n++}` }); if (this.embers.length > 60) this.embers.shift() }

  /** Puts out the ground fires around a point. */
  douse(x: number, y: number, r: number) { this.embers = this.embers.filter(f => Math.hypot(f.x - x, f.y - y) > r) }

  /** One shell or a whole magazine: `size` 1 = a cannon shell. */
  burst(x: number, y: number, size: number, scorch = true) {
    const b = any(this.sheets.books.blast), one = (dx: number, dy: number, q: number) => {
      if (!b) return; const book = any(this.sheets.books.blast), s = this.take(book.frames[0], this.layers.actors, y + dy + 40), m = Math.random() < 0.5 ? -1 : 1; s.anchor.set(0.5, book.foot); s.position.set(x + dx, (y + dy) * K); s.scale.set(q * m, q); const n = book.frames.length, speed = rnd(1.15, 0.9)
      this.add(s, n / book.fps / speed, (p, k) => { p.s.texture = book.frames[Math.min(n - 1, Math.floor(k * n))]; p.s.alpha = Math.min(1, (1 - k) * 2.2); const q = Math.max(0, Math.min(1, (k - 0.22) * 3.4)); p.s.tint = (Math.round(255 - 60 * q) << 16) | (Math.round(255 - 72 * q) << 8) | Math.round(255 - 66 * q); p.s.x += WIND * 0.4 * k * 0.016 })
    }
    one(0, 0, size * 1.15); if (size > 1.15) { this.later(0.09, () => one(rnd(70, 30) * size, rnd(10, -30), size * 0.7)); this.later(0.17, () => one(-rnd(70, 30) * size, rnd(24, -10), size * 0.8)) }
    this.pop(x, y, 0.8, 95 * size, 0xfff2d8, 0.14, 1); this.flare(x, y, 0.5, 380 * size, 0xff9850, 0.55, 0.8); this.flare(x, y, 0.4, 170 * size, 0xffc078, 0.35, 0.8)
    if (scorch) this.decal(any(this.art.craters), x, y, 62 * size, 0.92); this.sparks(x, y, Math.round(14 * size)); this.debris(x, y, Math.round(6 * size), Math.sqrt(size))
    this.ring(x, y, 78 * size, Math.round(8 * size)); if (size > 0.7) for (let i = 0; i < 2; i++) this.leave(x + rnd(46, -46) * size, y + rnd(36, -36) * size, rnd(34, 18), rnd(4.5, 1.5))
  }
  /** Muzzle flash of a gun pointing at screen angle `sa`. */
  muzzle(x: number, y: number, z: number, sa: number, heavy: boolean, color = 0xff9a48) {
    const s = this.take(any(this.art.flashes), this.layers.glow); s.anchor.set(0.2, 0.5); s.rotation = sa + rnd(0.1, -0.1); const q = rnd(1.2, 0.85); s.scale.set((heavy ? 1.15 : 0.44) * q, (heavy ? 0.85 : 0.32) * (Math.random() < 0.5 ? -q : q)); s.position.set(x, y * K - z * LIFT)
    this.add(s, heavy ? 0.13 : 0.08, (p, k) => { p.s.alpha = 1 - k * k }); this.flare(x, y, z * 0.5, heavy ? 330 : 125, color, heavy ? 0.24 : 0.13, heavy ? 1 : 0.6); if (heavy) this.sparks(x, y, 4, 0xffc070, 0.5, z)
  }
  /** One gust of a flame thrower. */
  jet(x: number, y: number, z: number, x1: number, y1: number) {
    const books = this.sheets.books.fire; if (!books.length) return; const x0 = x, y0 = y * K - z * LIFT, dx = x1 - x, dy = y1 - y0, a = Math.atan2(dy, dx) + Math.PI / 2
    for (let i = 0; i < 4; i++) { const b = any(books), s = this.take(b.frames[0], this.layers.actors, y + 60), j = rnd(16, -16), f = rnd(b.frames.length), m = Math.random() < 0.5 ? -1 : 1; s.anchor.set(0.5, 0.7); s.rotation = a + rnd(0.3, -0.3); s.alpha = 0; this.add(s, 0.4 + i * 0.06, (p, k) => { p.s.texture = b.frames[Math.floor(f + p.age * 40) % b.frames.length]; p.s.position.set(x0 + dx * k + j * k, y0 + dy * k + j * k * 0.5); const z = 128 / b.w; p.s.scale.set((0.35 + k * 0.9) * m * z, (0.4 + k * 0.7) * z); p.s.alpha = Math.min(1, k * 10) * (1 - k) ** 0.7 }) }
    this.flare(x + dx * 0.4, y + (y1 / K - y) * 0.4, 0.3, 260, 0xff7a30, 0.4, 0.8); if (Math.random() < 0.4) this.puff(x1, y1 / K, 0.6, 70, 1.6, 0x4a3e3e, 0.45)
  }

  step(dt: number) {
    this.time += dt; this.shake = Math.max(0, this.shake - dt * 26)
    const due = this.waits.filter(w => w.at <= this.time); if (due.length) { this.waits = this.waits.filter(w => w.at > this.time); for (const w of due) w.f() }
    this.embers = this.embers.filter(f => { const left = f.until - this.time; if (left < 0) return false; if (this.shows(f.x, f.y)) { this.burn(f.key, f.x, f.y, 0, f.size, f.y, Math.min(1, left)); if (f.size > 44) this.column(f.key, f.x, f.y - 4, 0.5, f.size * 1.35, 0.95 * Math.min(1, left / 2), 0x8c8286) } return true })
    for (const [key, b] of this.lasting) {
      const on = b.asked; b.asked = false; b.a = Math.max(0, Math.min(1, b.a + (on ? dt * 2.5 : -dt * 1.2))); if (!b.a && !on) { for (const t of b.tongues) { this.drop(t.s); if (t.next) this.drop(t.next) } if (b.heart) this.drop(b.heart); if (b.foot) this.drop(b.foot); this.lasting.delete(key); continue }
      const a = b.a * b.strength, grow = b.fire ? 0.35 + 0.65 * a : 0.7 + 0.3 * b.a, px = b.x, py = b.y * K - b.z * LIFT
      b.tongues.forEach((t, i) => {
        t.f = (t.f + t.rate * dt) % t.book.frames.length; const n = Math.floor(t.f), s = t.s; s.texture = t.book.frames[n]; s.position.set(px + t.dx, py + t.dy); s.scale.set(t.kx * grow, t.ky * grow); s.zIndex = b.order + 1 + i * 0.1 + Math.max(0, t.dy); s.alpha = Math.min(1, a * (b.fire ? 1.6 : 1))
        if (t.next) { t.next.texture = t.book.frames[(n + 1) % t.book.frames.length]; t.next.position.copyFrom(s.position); t.next.scale.copyFrom(s.scale); t.next.zIndex = s.zIndex + 0.01; t.next.alpha = s.alpha * (t.f - n); s.alpha *= 1 - (t.f - n) * 0.5 }
      })
      if (!b.fire) continue
      // The hottest tongue is drawn once more as pure light: a white core in an orange fire
      const lead = b.tongues[0].s; if (!b.heart) b.heart = this.take(lead.texture, this.layers.glow); b.heart.texture = lead.texture; b.heart.anchor.copyFrom(lead.anchor); b.heart.position.copyFrom(lead.position); b.heart.scale.copyFrom(lead.scale); b.heart.tint = 0xffe2b0; b.heart.alpha = 0.6 * a
      // Soot rolls over the foot of the flames, so a fire comes out of something instead of standing on it
      if (!b.foot) { b.foot = this.take(any(this.art.puffs), this.layers.actors); b.foot.tint = 0x2e2325; b.foot.rotation = b.seed } const sway = Math.sin(this.time * 1.7 + b.seed); b.foot.position.set(px + sway * b.size * 0.08, py - b.size * 0.06); b.foot.scale.set((b.size / 128) * (1.5 + sway * 0.12), (b.size / 128) * (0.95 - sway * 0.08)); b.foot.zIndex = b.order + 1.6; b.foot.alpha = 0.75 * a
      const w = this.time * 9 + b.seed, fl = 0.8 + 0.12 * Math.sin(w) + 0.1 * Math.sin(w * 2.3 + 1) + 0.06 * Math.sin(w * 5.1)
      this.light(b.x + Math.sin(w * 1.3) * 3, b.y + 12, b.z, 70 + b.size * 2.7, 0xff9048, a * fl * 0.46); this.light(b.x, b.y, b.z + b.size / 90, 24 + b.size * 1.3, 0xffb878, a * fl * 0.45)
      if (Math.random() < dt * (2 + b.size * 0.07) * a) this.fleck(b.x, b.y, b.z + b.size / 70, b.size * 0.5)
      if (Math.random() < dt * b.size * 0.022) this.puff(b.x + rnd(b.size, -b.size) * 0.3, b.y + 14, b.z + b.size / 30, b.size * 1.1, 2.4, 0x3a3030, 0.55 * a, WIND, 52)
    }
    const old = this.parts; this.parts = [] // a particle may add others while it runs
    for (const p of old) { p.age += dt; if (p.age >= p.life) { this.drop(p.s); continue } p.tick(p, p.age / p.life, dt); this.parts.push(p) }
  }
}
