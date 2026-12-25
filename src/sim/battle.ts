// Deterministic battle: fixed timestep, integer positions, seeded random, every action is a command.
// No rendering and no wall-clock time in here.
import { BLOCKS, DOCK, MAP_H, MAP_W, RALLY, SALT, TOWERS, minY } from './map.ts'
import { T, UNITS } from './units.ts'

export const TICK_RATE = 20
export const FP = 256
const CAP = 900
const seconds = (s: number) => Math.max(1, Math.round(s * TICK_RATE))

/** `player` issues the order; `army` owns the units. Several players may control one army. */
export type Command =
  | { kind: 'move'; player: number; army: number; units: number[]; x: number; y: number }
  | { kind: 'build'; player: number; army: number; type: number }
export type Fx = { kind: 'shot' | 'hit' | 'death'; type: number; army: number; x: number; y: number; tx: number; ty: number; id: number; ticks: number }
interface Shell { due: number; x: number; y: number; target: number; stamp: number; type: number; army: number }

export class Rng {
  private s: number
  constructor(seed: number) { this.s = seed >>> 0 }
  next(): number {
    this.s = (this.s + 0x6d2b79f5) >>> 0
    let t = this.s
    t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return (t ^ (t >>> 14)) >>> 0
  }
  int(n: number): number { return this.next() % n }
  get state(): number { return this.s }
}

const ints = () => new Int32Array(CAP)
export class Battle {
  readonly alive = new Uint8Array(CAP); readonly type = new Uint8Array(CAP); readonly army = new Uint8Array(CAP)
  readonly x = ints(); readonly y = ints(); readonly prevX = ints(); readonly prevY = ints(); readonly goalX = ints(); readonly goalY = ints()
  readonly moving = new Uint8Array(CAP); readonly hp = ints(); readonly target = ints(); readonly ready = ints()
  /** Changes each time a slot is reused, so nobody shoots at a slot's next owner. */
  readonly stamp = ints()
  readonly salt = [900, 0]; readonly controllers: number[][] = [[0], [1]]
  readonly queues: { type: number; left: number }[][] = [[], []]
  readonly rng: Rng
  tick = 0; top = 0; fx: Fx[] = []; kills = [0, 0]
  private orders: Command[] = []; private shells: Shell[] = []

  constructor(seed: number) {
    this.rng = new Rng(seed)
    for (const t of TOWERS) this.spawn(T.phare, 0, t.x, t.y)
  }
  spawn(type: number, army: number, x: number, y: number): number {
    let i = 0
    while (i < CAP && this.alive[i]) i++
    if (i === CAP) return -1
    this.top = Math.max(this.top, i + 1)
    this.alive[i] = 1; this.type[i] = type; this.army[i] = army; this.hp[i] = UNITS[type].hp; this.target[i] = -1; this.ready[i] = 0; this.moving[i] = 0; this.stamp[i]++
    this.x[i] = this.prevX[i] = this.goalX[i] = Math.round(x * FP); this.y[i] = this.prevY[i] = this.goalY[i] = Math.round(y * FP)
    return i
  }
  order(c: Command): void { this.orders.push(c) }
  count(army: number): number { let n = 0; for (let i = 0; i < this.top; i++) if (this.alive[i] && this.army[i] === army && this.type[i] !== T.phare) n++; return n }

  step(): void {
    this.fx = []
    for (const c of this.orders) this.apply(c)
    this.orders.length = 0
    this.prevX.set(this.x); this.prevY.set(this.y)
    this.produce(); this.fight(); this.land(); this.march(); this.separate()
    this.tick++
  }

  private apply(c: Command): void {
    if (!this.controllers[c.army]?.includes(c.player)) return
    if (c.kind === 'build') {
      const u = UNITS[c.type]
      if (!u?.build || this.salt[c.army] < u.cost || this.queues[c.army].length >= 8) return
      this.salt[c.army] -= u.cost; this.queues[c.army].push({ type: c.type, left: seconds(u.build) })
      return
    }
    const ids = c.units.filter(i => this.alive[i] && this.army[i] === c.army && UNITS[this.type[i]].speed).sort((a, b) => UNITS[this.type[a]].radius - UNITS[this.type[b]].radius || a - b)
    let area = 0; for (const i of ids) area += (UNITS[this.type[i]].radius * 2.5) ** 2
    const width = Math.max(120, Math.sqrt(area * 1.7)); let px = 0, py = 0, row = 0
    for (const i of ids) { // ranks: light troops in front, heavy behind
      const w = UNITS[this.type[i]].radius * 2.5
      if (px + w > width) { px = 0; py += row; row = 0 }
      this.send(i, c.x + px + w / 2 - width / 2, c.y + py - Math.sqrt(area) / 3); px += w; row = Math.max(row, w)
    }
  }
  private send(i: number, x: number, y: number): void {
    x = Math.min(MAP_W - 40, Math.max(40, x)); y = Math.min(MAP_H - 50, Math.max(minY(x) + 20, y))
    this.goalX[i] = Math.round(x) * FP; this.goalY[i] = Math.round(y) * FP; this.moving[i] = 1
  }

  private produce(): void {
    this.queues.forEach((q, army) => {
      if (!q.length || --q[0].left > 0) return
      const i = this.spawn(q.shift()!.type, army, RALLY.x - 90 + this.rng.int(60), RALLY.y - 60 + this.rng.int(60))
      if (i >= 0 && this.type[i] !== T.racleuse) this.send(i, RALLY.x + this.rng.int(260), RALLY.y + this.rng.int(260) - 60)
    })
  }

  private near(i: number, j: number): number { const dx = (this.x[i] - this.x[j]) / FP, dy = (this.y[i] - this.y[j]) / FP; return Math.sqrt(dx * dx + dy * dy) }

  private fight(): void {
    for (let i = 0; i < this.top; i++) {
      if (!this.alive[i]) continue
      const u = UNITS[this.type[i]]
      if (this.type[i] === T.racleuse) { this.harvest(i); continue }
      let t = this.target[i]
      if (t >= 0 && (!this.alive[t] || this.army[t] === this.army[i] || this.near(i, t) > u.range + UNITS[this.type[t]].radius)) t = -1
      if (t < 0 && (this.tick + i) % 6 === 0) {
        let best = u.range
        for (let j = 0; j < this.top; j++) if (this.alive[j] && this.army[j] !== this.army[i]) {
          const d = this.near(i, j) - UNITS[this.type[j]].radius
          if (d < best) { best = d; t = j }
        }
      }
      this.target[i] = t
      if (t >= 0 && this.tick >= this.ready[i]) {
        this.ready[i] = this.tick + seconds(u.cooldown) + this.rng.int(6)
        const ticks = Math.max(1, Math.round((this.near(i, t) / u.shell) * TICK_RATE)), miss = u.splash || 14
        const x = this.x[t] / FP + this.rng.int(miss) - miss / 2, y = this.y[t] / FP + this.rng.int(miss) - miss / 2
        this.shells.push({ due: this.tick + ticks, x, y, target: t, stamp: this.stamp[t], type: this.type[i], army: this.army[i] })
        this.fx.push({ kind: 'shot', type: this.type[i], army: this.army[i], x: this.x[i] / FP, y: this.y[i] / FP, tx: x, ty: y, id: i, ticks })
      }
    }
  }
  private harvest(i: number): void {
    if (this.moving[i]) return
    if (this.tick < this.ready[i]) return
    const atSalt = Math.abs(this.x[i] / FP - SALT.x) < 90 && Math.abs(this.y[i] / FP - SALT.y) < 90
    const atDock = Math.abs(this.x[i] / FP - DOCK.x) < 90 && Math.abs(this.y[i] / FP - DOCK.y) < 90
    if (atDock && this.target[i] === -2) { this.salt[this.army[i]] += 250; this.target[i] = -1 }
    if (atSalt) { this.target[i] = -2; this.send(i, DOCK.x, DOCK.y) } else this.send(i, SALT.x, SALT.y)
    this.ready[i] = this.tick + seconds(4)
  }

  private land(): void {
    const flying: Shell[] = []
    for (const s of this.shells) {
      if (s.due > this.tick) { flying.push(s); continue }
      const u = UNITS[s.type]
      this.fx.push({ kind: 'hit', type: s.type, army: s.army, x: s.x, y: s.y, tx: 0, ty: 0, id: -1, ticks: 0 })
      if (u.splash) {
        for (let j = 0; j < this.top; j++) if (this.alive[j] && this.army[j] !== s.army) {
          const d = Math.sqrt((this.x[j] / FP - s.x) ** 2 + (this.y[j] / FP - s.y) ** 2) - UNITS[this.type[j]].radius
          if (d < u.splash) this.hurt(j, d <= 0 ? u.damage : Math.round(u.damage * (1 - d / u.splash)))
        }
      } else if (this.alive[s.target] && this.stamp[s.target] === s.stamp) this.hurt(s.target, u.damage)
    }
    this.shells = flying
  }
  private hurt(j: number, d: number): void {
    this.hp[j] -= d
    if (this.hp[j] > 0) return
    this.alive[j] = 0; this.kills[1 - this.army[j]]++
    this.fx.push({ kind: 'death', type: this.type[j], army: this.army[j], x: this.x[j] / FP, y: this.y[j] / FP, tx: 0, ty: 0, id: j, ticks: 0 })
    for (let k = 0; k < this.top; k++) if (this.alive[k] && this.type[k] === T.ossuaire && this.near(k, j) < 260) this.hp[k] = Math.min(UNITS[T.ossuaire].hp, this.hp[k] + 25)
  }

  private march(): void {
    for (let i = 0; i < this.top; i++) {
      if (!this.alive[i] || !this.moving[i]) continue
      const u = UNITS[this.type[i]]
      if (this.target[i] >= 0 && this.type[i] !== T.skiff) continue // stop to shoot; skiffs fire on the move
      const dx = this.goalX[i] - this.x[i], dy = this.goalY[i] - this.y[i], dist = Math.sqrt(dx * dx + dy * dy), step = (u.speed * FP) / TICK_RATE
      if (dist <= step * 2) { this.moving[i] = 0; continue }
      let vx = dx / dist, vy = dy / dist
      for (const [bx, by, r] of BLOCKS) { // slide round obstacles
        const ox = bx * FP - this.x[i], oy = by * FP - this.y[i], reach = (r + u.radius + 30) * FP, d = Math.sqrt(ox * ox + oy * oy)
        if (d > reach || d < 1 || dist < d || ox * vx + oy * vy <= 0) continue // behind us, or beyond the goal
        const side = ox * vy - oy * vx > 0 ? 1 : -1; vx = (-oy / d) * -side * -1; vy = (ox / d) * -side * -1
        const n = Math.sqrt(vx * vx + vy * vy) || 1; vx /= n; vy /= n
      }
      this.x[i] += Math.round(vx * step); this.y[i] += Math.round(vy * step)
    }
  }

  private separate(): void {
    const cell = 180 * FP, grid = new Map<number, number[]>()
    for (let i = 0; i < this.top; i++) if (this.alive[i]) {
      const k = Math.floor(this.y[i] / cell) * 1000 + Math.floor(this.x[i] / cell), g = grid.get(k); if (g) g.push(i); else grid.set(k, [i])
    }
    const px = new Int32Array(this.top), py = new Int32Array(this.top)
    for (let i = 0; i < this.top; i++) {
      if (!this.alive[i]) continue
      const a = UNITS[this.type[i]], cx = Math.floor(this.x[i] / cell), cy = Math.floor(this.y[i] / cell)
      for (let v = cy - 1; v <= cy + 1; v++) for (let h = cx - 1; h <= cx + 1; h++) for (const j of grid.get(v * 1000 + h) ?? []) {
        if (j <= i) continue
        const b = UNITS[this.type[j]], min = (a.radius + b.radius) * FP; let dx = this.x[i] - this.x[j]; const dy = this.y[i] - this.y[j], d2 = dx * dx + dy * dy
        if (d2 >= min * min) continue
        if (!d2) dx = 1
        const d = Math.sqrt(d2) || 1, f = (min - d) / d / 2, wa = !a.speed ? 0 : !b.speed ? 1 : b.radius / (a.radius + b.radius), wb = 1 - wa
        px[i] += Math.round(dx * f * wa); py[i] += Math.round(dy * f * wa); px[j] -= Math.round(dx * f * wb); py[j] -= Math.round(dy * f * wb)
      }
    }
    const cap = 5 * FP, clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))
    for (let i = 0; i < this.top; i++) {
      const u = UNITS[this.type[i]]
      if (!this.alive[i] || !u.speed) continue
      this.x[i] = clamp(this.x[i] + clamp(px[i], -cap, cap), 0, MAP_W * FP); this.y[i] = clamp(this.y[i] + clamp(py[i], -cap, cap), Math.round(minY(this.x[i] / FP)) * FP, MAP_H * FP)
      for (const [bx, by, r] of BLOCKS) {
        const dx = this.x[i] - bx * FP, dy = this.y[i] - by * FP, min = (r + u.radius * 0.7) * FP, d = Math.sqrt(dx * dx + dy * dy)
        if (d < min && d > 0) { this.x[i] = Math.round(bx * FP + (dx / d) * min); this.y[i] = Math.round(by * FP + (dy / d) * min) }
      }
    }
  }

  checksum(): number {
    let h = 2166136261 ^ this.tick ^ this.rng.state
    for (let i = 0; i < this.top; i++) for (const v of [this.alive[i], this.x[i], this.y[i], this.hp[i]]) h = Math.imul(h ^ v, 16777619)
    return h >>> 0
  }
}

/** The enemy: waves that grow, sent with the same orders a player uses. */
export function enemy(b: Battle): void {
  const wave = Math.floor(b.tick / seconds(16))
  if (b.tick % seconds(16) === 0 && b.count(1) < 110) {
    const n = 9 + Math.min(16, wave * 2), tanks = 2 + Math.min(5, Math.floor(wave / 2)), y0 = 700 + b.rng.int(800)
    for (let k = 0; k < n; k++) b.spawn(k % 3 ? T.pelerin : T.harponneur, 1, MAP_W - 60 - b.rng.int(260), y0 + b.rng.int(420) - 210)
    for (let k = 0; k < tanks; k++) b.spawn(T.carene, 1, MAP_W - 60 - b.rng.int(160), y0 + (k - tanks / 2) * 150)
  }
  if (b.tick % seconds(4) === 1) {
    const units: number[] = []
    for (let i = 0; i < b.top; i++) if (b.alive[i] && b.army[i] === 1 && !b.moving[i]) units.push(i)
    if (units.length) b.order({ kind: 'move', player: 1, army: 1, units, x: RALLY.x + 100, y: RALLY.y + b.rng.int(500) - 200 })
  }
}

/** Opening position of the first battle. */
export function opening(b: Battle): void {
  const put = (id: string, n: number, x: number, y: number, s: number) => { for (let k = 0; k < n; k++) b.spawn(T[id], 0, x + b.rng.int(s) - s / 2, y + b.rng.int(s) - s / 2) }
  put('pelerin', 22, 1950, 1090, 420); put('harponneur', 12, 1980, 1330, 340); put('carene', 5, 1990, 1180, 560); put('skiff', 3, 2150, 1480, 300); put('ossuaire', 1, 2160, 900, 20); put('racleuse', 2, DOCK.x + 160, DOCK.y + 60, 300)
}
