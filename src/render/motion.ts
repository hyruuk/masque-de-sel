// How units move on screen: feet that grip the ground, hulls that have weight. Only the picture: the simulation knows nothing of it.
//
// Feet. The distance covered turns the step, never the clock. One foot is planted at a point of the ground and stays there; a figure is drawn as two
// pieces cut at the hip, the body gliding on while the legs are stretched from the hip to the planted foot. So eight pictures per cycle are enough for
// a foot that does not slide and a body that does not jump.
// Hulls. One picture, bent a little each frame: nose up when it starts, down when it brakes, over the dunes, back when it fires, and turned by what is
// missing between two of the sixteen headings.
import { Container, Rectangle, Sprite, Texture } from 'pixi.js'
import { DEFS } from '../sim/defs.ts'
import type { Def } from '../sim/types.ts'
import type { FxArt } from './fxart.ts'
import type { Look } from './looks.ts'
import { K, LIFT, PPU, type Frame, type Sheets } from './sheets.ts'
import { flecks, Mark, prints, Swarm } from './swarm.ts'

const TAU = Math.PI * 2, HEADS = 16, SLOPE = LIFT / PPU, DUST = 0xf2dcc6, SALT = 0xe6fff9, BLOOD = 0x7a0c12
const clamp = (v: number, m: number) => Math.max(-m, Math.min(m, v))
/** A repeatable number 0..1 for a unit: k tells which of its habits. */
const habit = (id: number, k: number) => ((Math.imul(id * 31 + k * 17 + 7, 0x9e3779b1) >>> 8) & 0xffff) / 65536

/** How a definition walks. `ahead` = where the planted foot is in each step, px in front of the hip; `side` = which foot. */
export interface Gait { n: number; stride: number; ahead: Float32Array; side: Int8Array; hip: number; wide: number; reach: number; /** Turn of the bob: the body is lowest when a foot lands. */ up: number }
/** Reach of the foot (px) and height of the hip (cells) in the baked models: see `stride`, `penitent`, `ossuaire` in art3d/. `from`: the step in which the first foot lands. */
const LEGS: Record<string, { reach: number; hip: number; wide: number; wave: 'sin' | 'cos'; stride: number }> = {
  pelerin: { reach: 19.8, hip: 0.72, wide: 9, wave: 'sin', stride: 88 }, harponneur: { reach: 19.8, hip: 0.72, wide: 9, wave: 'sin', stride: 88 },
  fossoyeuse: { reach: 17.7, hip: 0.76, wide: 8, wave: 'sin', stride: 70 }, veuve: { reach: 17.7, hip: 0.8, wide: 8, wave: 'sin', stride: 70 },
  penitent: { reach: 27, hip: 1.25, wide: 28, wave: 'cos', stride: 109 }, ossuaire: { reach: 40, hip: 1.95, wide: 70, wave: 'cos', stride: 161 },
}
const gaits = new Map<string, Gait | null>()
export function gait(id: string, look: Look): Gait | null {
  let g = gaits.get(id); if (g !== undefined) return g
  const l = LEGS[id], n = look.walk; g = null
  if (l && n > 1) {
    const ahead = new Float32Array(n), side = new Int8Array(n), linear = !!look.stride, reach = linear ? look.stride! / 4 : l.reach
    for (let k = 0; k < n; k++) {
      const t = k / n, a = t * TAU
      if (linear) { const second = t >= 0.5 - 1e-6; side[k] = second ? -1 : 1; ahead[k] = reach * (1 - 4 * (second ? t - 0.5 : t)) } // baked with a planted foot that goes back at an even speed
      else if (l.wave === 'cos') { side[k] = t >= 0.5 ? 1 : -1; ahead[k] = -side[k] * reach * Math.cos(a) }
      else if (n === 6) { side[k] = k > 1 && k < 5 ? 1 : -1; ahead[k] = [-4.8, -19.5, 27.6, 12.9, -1.8, 9.8][k] } // first soldiers: one foot always a little in front of the other
      else if (k === 0) { side[k] = -1; ahead[k] = -7.8 } // step 0 is the figure at rest, feet apart
      else { side[k] = k <= n / 2 ? 1 : -1; ahead[k] = side[k] * reach * Math.sin(a) }
    }
    // `rise` is a cosine of twice the phase, positive = lower: brought to its top at the step where a foot lands
    let first = 0; while (first < n && side[first] === side[(first + n - 1) % n]) first++
    g = { n, up: (-(first - 0.5) / n) * TAU * 2, stride: look.stride || l.stride, ahead, side, hip: l.hip * LIFT, wide: l.wide, reach }
  }
  gaits.set(id, g); return g
}

interface Habit { spring: number; tilt: number; damp: number; accel: number; flat: number; steam: number; dust: number; mark: number; sway: number }
const HULL: Habit = { spring: 8, tilt: 7.5, damp: 0.3, accel: 2.2e-4, flat: 0.7, steam: 0.5, dust: 1, mark: Mark.Tread, sway: 0 }
const HULLS: Record<string, Partial<Habit>> = {
  racleuse: { spring: 6.5, tilt: 6, accel: 2.4e-4, steam: 1.1, dust: 1.3 }, carene: { spring: 7, tilt: 7, accel: 2.8e-4, steam: 0.7, dust: 1.1 }, brulesel: { mark: Mark.Rut }, corne: { flat: 0.45, sway: 0.012, mark: Mark.Rut, steam: 0.3 },
  bombarde: { spring: 6, accel: 3e-4, mark: Mark.Rut, steam: 0.3 }, skiff: { spring: 6.5, tilt: 4.2, damp: 0.24, accel: 2.4e-4, flat: 0.3, steam: 0, dust: 1.2, mark: Mark.Wake, sway: 0.035 }, goeland: { spring: 5, tilt: 4, damp: 0.6, accel: 3.4e-4, flat: 0.5, steam: 0, dust: 0, sway: 0.03 },
  penitent: { spring: 9, tilt: 9, accel: -1.4e-4, steam: 0.2, dust: 0.6, mark: Mark.Claw }, ossuaire: { spring: 5, tilt: 4.5, accel: -2e-4, steam: 1.6, dust: 1.6, mark: Mark.Claw },
}
const SOLDIER: Habit = { spring: 13, tilt: 13, damp: 0.5, accel: -2.6e-4, flat: 0, steam: 0, dust: 0.35, mark: Mark.Foot, sway: 0 }

/** What a unit's picture remembers from one frame to the next. Angles in radians, counter-clockwise on screen; lengths in ground px. */
export class Motion {
  readonly def: Def; readonly habit: Habit; gait: Gait | null | undefined; fresh = true
  x = 0; y = 0; vx = 0; vy = 0; ax = 0; ay = 0; turn = 0; spin = 0; head = 0; speed = 0
  phase: number; step = 0; walking = false; foot = 0; px = 0; py = 0; shuffle = 0; still = 9
  tx = 0; ty = 0; wx = 0; wy = 0; kx = 0; ky = 0; lift = 0; run = 0; puff = 0; steam = 0; since = 9; hurt = 9; glance = 0; glanceAt = 0; dig = 0
  readonly pace: number; readonly beat: number; /** Own way of standing: nobody at rest faces quite the same way. */ readonly rest: number
  readonly id: number
  constructor(id: number, def: number) {
    this.id = id; this.def = DEFS[def]; this.habit = this.def.radius < 30 ? SOLDIER : { ...HULL, ...HULLS[this.def.id] }; this.phase = habit(id, 1) * 8; this.beat = habit(id, 2) * TAU; this.rest = (habit(id, 6) - 0.5) * 1.1; this.pace = 0.93 + habit(id, 3) * 0.14; this.glanceAt = 2 + habit(id, 4) * 9; this.steam = habit(id, 5) * 2
  }
}

/** Half pictures of a figure, cut at the hip. */
interface Halves { top: Texture; legs: Texture; topY: number; hip: number; f: Frame }
interface Fallen { s: Sprite; blob: Sprite; on: boolean; x: number; y: number; h: number; vx: number; vy: number; vh: number; spin: number; age: number; thrown: boolean; way: number; set: string; person: number; hd: string; n: number; scale: number; mid: number; land: (x: number, y: number) => void }

export class Mover {
  readonly tracks: Swarm; /** Under the units. */ readonly low: Swarm; /** Over them. */ readonly high: Swarm
  time = 0; private halves = new Map<string, Halves | null>(); private fallen: Fallen[] = []
  private readonly art: FxArt; private readonly sheets: Sheets
  constructor(art: FxArt, sheets: Sheets) { this.art = art; this.sheets = sheets; const f = flecks(art); this.tracks = new Swarm(prints(), 5, 6000, true); this.low = new Swarm(f, 5, 1600, false); this.high = new Swarm(f, 5, 1200, false) }
  clear() { this.tracks.clear(); this.low.clear(); this.high.clear(); this.fallen = [] }

  // Small things on the ground and in the air. x, y = ground px, z = px above it
  puff(x: number, y: number, z: number, size: number, life: number, alpha: number, vx: number, vy: number, tint = DUST, over = false) { const a = Math.random() * TAU, s = size / 2; (over ? this.high : this.low).add(x, y * K - z, Math.cos(a) * s, Math.sin(a) * s, vx, vy, 1.25, life, alpha, Math.floor(Math.random() * 4), tint) }
  drops(x: number, y: number, z: number, n: number, dx: number, dy: number, force: number, tint = BLOOD) { for (let i = 0; i < n; i++) { const s = 1.4 + Math.random() * 2.6, a = Math.random() * TAU, q = Math.random() * force; this.high.add(x, y * K - z, s, 0, dx * force * 0.7 + Math.cos(a) * q * 0.6, dy * force * 0.5 * K + Math.sin(a) * q * 0.4 - force * (0.3 + Math.random() * 0.5), 0, 0.35 + Math.random() * 0.3, 0.95, 4, tint) } }

  // What happens to a unit
  /** It fires towards `a`. power 1 = a tank gun. */
  recoil(m: Motion, dx: number, dy: number, power: number) { const l = Math.hypot(dx, dy) || 1, soldier = m.def.radius < 30; m.since = 0; dx /= l; dy /= l; m.kx -= dx * (soldier ? 3.5 : 11 * power); m.ky -= dy * (soldier ? 3.5 : 11 * power); const w = soldier ? 2.6 : 0.62 * power; m.wx -= dx * w; m.wy -= dy * w }
  /** It is hit from a point. */
  flinch(m: Motion, fromX: number, fromY: number, damage: number) {
    const dx = m.x - fromX, dy = m.y - fromY, l = Math.hypot(dx, dy) || 1, ux = dx / l, uy = dy / l
    if (m.def.radius < 30) { if (m.hurt < 0.12) return; m.hurt = 0; m.wx += ux * 2.4; m.wy += uy * 2.4; m.kx += ux * 3; m.ky += uy * 3; if (m.def.armor === 'chair') this.drops(m.x, m.y, 40, 3 + Math.floor(Math.random() * 3), ux, uy, 90) }
    else { m.hurt = 0; const w = Math.min(0.5, (damage / m.def.hp) * 4); m.wx += ux * w; m.wy += uy * w }
  }

  /** Moves the picture towards where the simulation says the unit is. */
  advance(m: Motion, look: Look, gx: number, gy: number, facing: number, dt: number, aiming: boolean, seen: boolean) {
    const h = m.habit, d = m.def, soldier = d.radius < 30, g = m.gait === undefined ? (m.gait = gait(d.id, look)) : m.gait
    if (m.fresh || Math.abs(gx - m.x) + Math.abs(gy - m.y) > 260) { m.fresh = false; m.x = gx; m.y = gy; m.vx = m.vy = 0; m.turn = facing; m.head = Math.round((facing / TAU) * HEADS) % HEADS; m.px = gx; m.py = gy; m.foot = 0; m.tx = m.ty = m.wx = m.wy = m.kx = m.ky = 0; m.walking = false; m.step = -1 }
    if (dt <= 0) return
    m.since += dt; m.hurt += dt; if (m.lift < 0) m.lift = Math.min(0, m.lift + dt * 3.5)
    const ox = m.x, oy = m.y, w = h.spring * (soldier ? m.pace * m.pace : 1), parts = dt > 0.034 ? 3 : 1, q = dt / parts; let ax = 0, ay = 0
    for (let i = 0; i < parts; i++) { ax = w * w * (gx - m.x) - 2 * w * m.vx; ay = w * w * (gy - m.y) - 2 * w * m.vy; m.vx += ax * q; m.vy += ay * q; m.x += m.vx * q; m.y += m.vy * q }
    m.ax += (ax - m.ax) * Math.min(1, dt * 14); m.ay += (ay - m.ay) * Math.min(1, dt * 14); m.speed = Math.hypot(m.vx, m.vy)
    // Where it looks. People at rest glance about; hulls swing round and settle
    let want = facing; if (soldier && !m.walking && !aiming) { m.glanceAt -= dt; if (m.glanceAt < 0) { m.glance = m.glance ? 0 : (Math.random() < 0.5 ? -1 : 1) * (0.42 + Math.random() * 0.5); m.glanceAt = m.glance ? 0.9 + Math.random() * 1.6 : 1.5 + Math.random() * 5 } want += m.rest + m.glance } else m.glance = 0
    let off = ((want - m.turn + TAU * 1.5) % TAU) - Math.PI; if (off < -Math.PI) off += TAU
    if (soldier) m.turn += off * (1 - Math.exp(-dt * (m.glance ? 6 : 13))); else { const a = 11; for (let i = 0; i < parts; i++) { m.spin += (a * a * off - 1.7 * a * m.spin) * q; m.turn += m.spin * q; off -= m.spin * q } }
    m.turn = (m.turn + TAU) % TAU; const hd = (m.turn / TAU) * HEADS, gap = ((hd - m.head + HEADS * 1.5) % HEADS) - HEADS / 2; if (Math.abs(gap) > 0.58) m.head = Math.round(hd) % HEADS // a picture holds a little past the middle, so it never flickers between two
    const c = Math.cos(m.turn), s = -Math.sin(m.turn), fwd = (m.x - ox) * c + (m.y - oy) * s, moved = Math.hypot(m.x - ox, m.y - oy); m.run += moved
    // Weight
    const slope = !d.air && !d.hover && !soldier ? 1 : 0, sx = slope * (0.018 * Math.cos(m.x * 0.019 + m.y * 0.011) + 0.013 * Math.cos(m.x * 0.041 - m.y * 0.017)), sy = slope * (0.018 * Math.cos(m.y * 0.023 + m.x * 0.008) + 0.011 * Math.cos(m.y * 0.047 - m.x * 0.02))
    const swing = h.sway * (0.6 + Math.min(1, m.speed / 120)), lean = soldier && m.walking ? 0.05 : 0, dig = m.dig ? 0.035 * Math.sin(this.time * 9) : 0, limit = soldier ? 0.24 : 0.1
    const qx = clamp(-m.ax * h.accel, limit) + sx + swing * Math.sin(this.time * 1.7 + m.beat) + (lean + dig) * c, qy = clamp(-m.ay * h.accel, limit) + sy + swing * Math.sin(this.time * 1.27 + m.beat * 2) + (lean + dig) * s, r = h.tilt
    for (let i = 0; i < parts; i++) { m.wx += (r * r * (qx - m.tx) - 2 * h.damp * r * m.wx) * q; m.wy += (r * r * (qy - m.ty) - 2 * h.damp * r * m.wy) * q; m.tx = clamp(m.tx + m.wx * q, 0.3); m.ty = clamp(m.ty + m.wy * q, 0.3) }
    const back = Math.exp(-dt * (soldier ? 9 : 5)); m.kx *= back; m.ky *= back
    // Steps
    const was = m.walking; if (m.speed > (was ? 9 : 16) && Math.abs(fwd) > moved * 0.35) { m.still = 0; m.walking = true } else if ((m.still += dt) > 0.12) m.walking = false
    if (g) this.steps(m, g, fwd, c, s, dt, seen); else if (look.walk > 1 && look.stride) m.phase = (m.phase + (fwd / look.stride) * look.walk + look.walk) % look.walk; else if (look.walk > 1) m.phase = (m.phase + dt * look.pace) % look.walk
    if (seen && !g) this.wake(m, moved, c, s)
    if (seen && h.steam && (m.steam -= dt * h.steam * (m.walking || m.dig ? 3 : 1)) < 0) { m.steam = 0.7 + Math.random() * 0.9; const z = look.top * 0.72 * LIFT; this.puff(m.x - c * d.radius * 0.35, m.y - s * d.radius * 0.35, z, 34, 1.5, 0.42, 6, -34, 0xcbbcbc, true) }
  }
  private steps(m: Motion, g: Gait, fwd: number, c: number, s: number, dt: number, seen: boolean) {
    const hx = Math.cos((m.head / HEADS) * TAU), hy = -Math.sin((m.head / HEADS) * TAU), per = (g.stride * m.pace) / g.n
    if (!m.walking) {
      // At rest: the feet stay where they are while the body shifts; too far off balance, a small step
      m.step = -1; m.foot = 0; const dx = m.x - m.px, dy = m.y - m.py, l = Math.hypot(dx, dy); if (l > 30) { m.px = m.x; m.py = m.y } else if (!m.shuffle && l > (g.hip > 50 ? 12 : 5)) m.shuffle = 0.18; if (m.shuffle) { m.shuffle = Math.max(0, m.shuffle - dt); const q = Math.min(1, dt * 16); m.px += dx * q; m.py += dy * q } return
    }
    m.shuffle = 0; m.phase = (m.phase + fwd / per + g.n) % g.n; const k = Math.round(m.phase) % g.n, over = (m.phase - Math.round(m.phase)) * per, a = g.ahead[k]
    if (g.side[k] !== m.foot) {
      m.foot = g.side[k]; m.px = m.x + hx * (a - over); m.py = m.y + hy * (a - over)
      if (seen) this.print(m, g, m.px, m.py, hx, hy, c, s)
    } else { // the planted foot holds; only a turn or a push beyond the length of the leg lets it go
      const ex = m.px - m.x - hx * a, ey = m.py - m.y - hy * a, l = Math.hypot(ex, ey), most = per * 0.5 + g.reach * 0.55; if (l > most) { m.px -= (ex / l) * (l - most); m.py -= (ey / l) * (l - most) }
    }
    m.step = k
  }
  private print(m: Motion, g: Gait, x: number, y: number, hx: number, hy: number, c: number, s: number) {
    const w = g.wide * m.foot, X = x + hy * w, Y = y - hx * w, big = g.hip > 50; // left foot (+1) lies to the left of the way it goes
    if (!big) { this.tracks.add(X, Y * K, hx * 15, hy * 15, 0, 0, 0.72, 40, 1, Mark.Foot); if (m.speed > 30) this.puff(X - c * 9, Y - s * 9, 3, 40 + Math.random() * 18, 1, 0.85, -c * 20, -9 - s * 8) }
    else { const q = g.reach; this.tracks.add(X + hx * q * 0.3, (Y + hy * q * 0.3) * K, hx * q * 0.8, hy * q * 0.8, 0, 0, 0.9, 44, 0.8, Mark.Claw); m.lift = -1; const n = q > 30 ? 9 : 4; for (let i = 0; i < n; i++) { const a = (i / n) * TAU; this.puff(X + Math.cos(a) * q * 0.5, Y + Math.sin(a) * q * 0.4, 3, q * 1.5, 1.1, 0.5, Math.cos(a) * q * 1.7, Math.sin(a) * q - 10, DUST, Math.sin(a) > 0) } }
  }
  /** Marks and dust behind a hull, one for each stretch of ground covered. */
  private wake(m: Motion, moved: number, c: number, s: number) {
    const d = m.def, h = m.habit, r = d.radius; if (d.air) return
    m.lift += moved; const every = 22; if (m.lift > every) { m.lift = Math.min(m.lift - every, every); const l = m.speed || 1, ux = m.vx / l, uy = m.vy / l, q = h.mark === Mark.Wake ? 30 : 12; this.tracks.add(m.x - c * r * 0.35, (m.y - s * r * 0.35) * K, ux * q, uy * q, 0, 0, (r * (h.mark === Mark.Wake ? 0.34 : 0.56)) / q, h.mark === Mark.Wake ? 9 : 42, h.mark === Mark.Wake ? 0.55 : 0.95, h.mark) }
    m.puff += moved * h.dust; const gap = 17; if (m.puff > gap && m.speed > 14) {
      m.puff = Math.min(m.puff - gap, gap); const side = Math.random() < 0.5 ? -1 : 1, f = Math.min(1.5, 0.5 + m.speed / 130), bx = m.x - c * r * 0.75 - s * side * r * 0.5, by = m.y - s * r * 0.75 + c * side * r * 0.5
      this.puff(bx, by, 4, 62 * f, 1.1 + f * 0.8, 0.55 + 0.25 * f, -c * m.speed * 0.28 - s * side * 16, -s * m.speed * 0.2 - 12, DUST, s < -0.2)
    }
  }

  /** Salt thrown up by a harvester at work. */
  scrape(m: Motion, dt: number) {
    const c = Math.cos(m.turn), s = -Math.sin(m.turn), r = m.def.radius * 0.95; if (Math.random() < dt * 24) this.puff(m.x + c * r + Math.random() * 50 - 25, m.y + s * r + Math.random() * 30 - 15, 14, 74, 1.1, 0.85, Math.random() * 60 - 30, -46, SALT, s > -0.3)
    if (Math.random() < dt * 30) this.drops(m.x + c * r + Math.random() * 40 - 20, m.y + s * r, 24, 2, -c * 0.5, -s * 0.5, 190, SALT)
  }

  // Drawing
  private cut(key: string, f: Frame, y0: number, hip: number): Halves | null {
    let v = this.halves.get(key); if (v !== undefined) return v
    const r = f.texture.frame, row = Math.round(f.ay * r.height + (y0 - hip) / f.scale); v = null
    if (row > 4 && row < r.height - 4) v = { top: new Texture({ source: f.texture.source, frame: new Rectangle(r.x, r.y, r.width, row) }), legs: new Texture({ source: f.texture.source, frame: new Rectangle(r.x, r.y + row, r.width, r.height - row) }), topY: row, hip: y0 - (row - f.ay * r.height) * f.scale, f }
    this.halves.set(key, v); return v
  }
  /** Places a walker: the body over the hip, the legs from the hip to the planted foot. Returns false if this picture cannot be cut. */
  figure(m: Motion, key: string, f: Frame, mid: number, body: Sprite, legs: Sprite, shade: Sprite, size: number): boolean {
    const g = m.gait; if (!g) return false; const v = this.cut(key, f, mid * LIFT, g.hip); if (!v) return false
    const gx = m.x, gy = m.y * K, big = g.hip > 50, still = m.step < 0, a = (m.head / HEADS) * TAU, k = still ? 0 : g.ahead[m.step]
    // The boot in the picture, from the point where the figure stands, and where it must be: the leg is stretched so that the one falls on the other
    const c = Math.cos(a), n = Math.sin(a), side = still ? 0 : g.wide * g.side[m.step], by = (-n * k - c * side) * K, fx = m.px - c * k - m.x, fy = (m.py + n * k - m.y) * K
    const w = still ? 0 : (m.phase / g.n) * TAU, t = this.time, sway = still ? Math.sin(t * 0.55 + m.beat) * (big ? 3 : 3.2) : Math.sin(w) * (big ? 5 : 1.5), rise = still ? 0 : (big ? 4 : 2.2) * Math.cos(w * 2 + g.up)
    const hx = gx + m.kx + Math.abs(n) * sway, hy = gy + m.ky * K - v.hip * size + rise + (m.lift < 0 ? 6 * Math.sin(-m.lift * Math.PI) : 0), breath = 1 + (still ? 0.03 : 0.008) * Math.sin(t * (big ? 1.3 : 2.1) + m.beat) - m.ty * 0.6
    body.texture = v.top; body.anchor.set(f.ax, 1); body.position.set(hx, hy); const q = m.tx; body.skew.set(-Math.atan2(q, breath), 0); body.scale.set(f.scale * size, f.scale * size * Math.hypot(q, breath)); body.rotation = 0
    const leg = Math.max(v.hip * 0.3, v.hip + by) * size, dx = gx + fx - hx, dy = (gy + fy + by - hy) / leg, q2 = dx / leg; legs.texture = v.legs; legs.anchor.set(f.ax, 0); legs.position.set(hx, hy); legs.skew.set(Math.atan2(q2, dy), 0); legs.scale.set(f.scale * size, f.scale * size * Math.hypot(q2, dy))
    shade.position.set(gx + fx, gy + fy - mid * LIFT); return true
  }
  /** Places a hull: the picture leans, rolls and turns about the point where it stands. z = height above the ground, px. */
  hull(m: Motion, f: Frame, mid: number, z: number, body: Sprite, shade: Sprite) {
    const h = m.habit; let yaw = ((m.turn / TAU) * HEADS - m.head + HEADS * 1.5) % HEADS; yaw = ((yaw - HEADS / 2) / HEADS) * TAU * h.flat
    const s = f.scale, a = 1, b = m.tx * SLOPE - yaw * K, c = -m.tx * 0.8 + yaw / K, d = 1 - m.ty * 0.6, y0 = mid * LIFT, heave = m.def.hover ? Math.sin(this.time * 2.1 + m.beat) * 2.4 : 0, x = m.x + m.kx, y = (m.y + m.ky) * K - z + heave
    body.rotation = 0; body.skew.set(Math.atan2(c, d), Math.atan2(b, a)); body.scale.set(s * Math.hypot(a, b), s * Math.hypot(c, d)); body.position.set(x - c * y0, y - d * y0)
    shade.rotation = 0; shade.position.set(m.x + z * 0.85, m.y * K - y0 + z * 0.65)
  }

  // The dead
  /** A soldier goes down: thrown by a blast at (bx, by), or felled by a shot from there. `land` is called where the body comes to rest. */
  fell(m: Motion, layer: Container, shades: Container, set: string, person: number, hd: string, f: Frame, mid: number, bx: number, by: number, thrown: boolean, land: Fallen['land']) {
    let v = this.fallen.find(q => !q.on); if (!v) { if (this.fallen.length > 80) { land(m.x, m.y); return } v = { s: new Sprite(), blob: new Sprite(this.art.contact), on: false } as Fallen; v.blob.anchor.set(0.5); layer.addChild(v.s); shades.addChild(v.blob); this.fallen.push(v) }
    let dx = m.x - bx, dy = m.y - by; const l = Math.hypot(dx, dy) || 1, near = Math.max(0.35, 1 - l / 190); dx /= l; dy /= l; const n = this.sheets.has(set) ? 3 : 0
    v.on = true; v.age = thrown ? 0 : -Math.random() * 0.14; v.thrown = thrown; v.x = m.x; v.y = m.y; v.h = thrown ? 6 : 0; const push = thrown ? 90 + 170 * near + Math.random() * 60 : 26 + Math.random() * 20; v.vx = dx * push; v.vy = dy * push; v.vh = thrown ? 190 + 230 * near + Math.random() * 70 : 0
    v.way = dx < 0 ? -1 : 1; v.spin = thrown ? v.way * (5 + Math.random() * 7) : 0; v.set = set; v.person = person; v.hd = hd; v.n = n; v.scale = f.scale; v.mid = mid; v.land = land
    v.s.visible = v.blob.visible = true; v.s.texture = f.texture; v.s.alpha = 1; v.s.skew.set(0); v.s.rotation = 0; v.s.scale.set(f.scale); const foot = f.ay + (mid * LIFT) / f.scale / f.texture.frame.height; v.s.anchor.set(f.ax, thrown ? foot - (0.75 * LIFT) / f.scale / f.texture.frame.height : foot); v.s.position.set(v.x, v.y * K)
    this.drops(m.x, m.y, 36, thrown ? 12 : 7, dx, dy, thrown ? 190 : 120)
  }
  private fall(dt: number) {
    for (const v of this.fallen) {
      if (!v.on) continue; v.age += dt; const s = v.s
      if (v.thrown) {
        v.vh -= 980 * dt; v.h += v.vh * dt; v.x += v.vx * dt; v.y += v.vy * dt; s.rotation += v.spin * dt
        if (v.h <= 0 && v.vh < 0) { v.h = 0; for (let i = 0; i < 4; i++) this.puff(v.x + Math.random() * 30 - 15, v.y + 4, 2, 40, 0.9, 0.45, Math.random() * 60 - 30, -12); if (v.vh < -210) { v.vh *= -0.26; v.vx *= 0.45; v.vy *= 0.45; v.spin *= 0.4; this.drops(v.x, v.y, 4, 4, 0, 0, 80) } else { this.rest(v); continue } }
      } else {
        const T = v.n ? 0.48 : 0.42, k = Math.max(0, Math.min(1, v.age / T)); v.vx *= Math.exp(-dt * 4); v.vy *= Math.exp(-dt * 4); v.x += v.vx * dt; v.y += v.vy * dt
        if (v.n) { const f = this.sheets.frame(`${v.set}/${String(v.person * v.n + Math.min(v.n - 1, Math.floor(k * v.n))).padStart(2, '0')}-${v.hd}`); if (f && s.texture !== f.texture) { s.texture = f.texture; s.anchor.set(f.ax, f.ay + (v.mid * LIFT) / f.scale / f.texture.frame.height); s.scale.set(f.scale) } }
        else { s.rotation = v.way * 1.45 * k * k; s.scale.y = v.scale * (1 - 0.25 * k * k) }
        if (k >= 1) { for (let i = 0; i < 2; i++) this.puff(v.x + v.way * (10 + i * 22), v.y + 3, 2, 34, 0.8, 0.4, v.way * 14, -8); this.rest(v); continue }
      }
      s.position.set(v.x, v.y * K - v.h - (v.thrown ? 0.75 * LIFT * 0.4 : 0)); s.zIndex = v.y; const q = Math.max(0.3, 1 - v.h / 160); v.blob.position.set(v.x, v.y * K); v.blob.scale.set(0.9 * q, 0.55 * q); v.blob.alpha = 0.8 * q
    }
  }
  private rest(v: Fallen) { v.on = false; v.s.visible = v.blob.visible = false; v.land(v.x, v.y) }

  step(dt: number) { this.time += dt; this.fall(dt); this.tracks.step(dt); this.low.step(dt); this.high.step(dt) }
}
/** Sets of poses that may or may not be baked yet. */
export function pose(sheets: Sheets, m: Motion, look: Look, army: number, aiming: boolean, time: number): { set: string; k: number; n: number } | null {
  const c = army === 1 ? 'teal' : 'red', p = look.poses; if (!p) return null
  if (m.dig && p.racle) { const s = `${m.def.id}-racle-${c}`; if (sheets.has(s)) return at(s, Math.floor(time * 8) % p.racle, p.racle) }
  if (m.walking) return null
  if (p.tir && (aiming || m.since < 0.6)) { const s = `${m.def.id}-tir-${c}`; if (sheets.has(s)) return at(s, p.tir > 3 ? (m.since < 0.5 ? Math.min(p.tir - 1, Math.floor((m.since / 0.5) * p.tir)) : 0) : m.since < 0.09 ? 1 : m.since < 0.3 ? Math.min(2, p.tir - 1) : 0, p.tir) }
  if (p.repos) { const s = `${m.def.id}-repos-${c}`; if (sheets.has(s)) return at(s, m.glance ? 1 + (m.id % Math.max(1, p.repos - 1)) : 0, p.repos) }
  return null
}
const found = { set: '', k: 0, n: 1 }
function at(set: string, k: number, n: number) { found.set = set; found.k = k; found.n = n; return found }
