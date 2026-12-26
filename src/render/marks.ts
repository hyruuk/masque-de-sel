import { Graphics, Sprite } from 'pixi.js'
import { D, DEFS } from '../sim/defs.ts'
import { CELL, FP, type Sim } from '../sim/types.ts'
import { K, LIFT } from './sheets.ts'
import { COLORS, type Camera, type WorldView } from './view.ts'

const PING: Record<string, number> = { move: COLORS.bone, attack: COLORS.red, amove: 0xff6a4a, repli: 0xe8f0ff, harvest: COLORS.salt, loot: COLORS.brass, capture: 0xffd27a, rally: COLORS.bone, no: 0x9a8a88, settle: 0x9ee06a }
/** free: the place needs no building nearby (an Arche unfolds). */
export interface Placing { def: number; cx: number; cy: number; ok?: boolean; free?: boolean }
export interface Circle { x: number; y: number; r: number; color: number }
/** Order marks, placement ghost and rally lines, drawn above the fog. */
export class Marks {
  private g = new Graphics(); private reach = new Graphics(); private sprite = new Sprite(); private pings: { x: number; y: number; kind: string; age: number }[] = []; private nearKey = ''
  private view: WorldView
  constructor(view: WorldView) { this.view = view; this.sprite.alpha = 0.72; view.overlay.addChild(this.reach, this.sprite, this.g) }
  ping(x: number, y: number, kind: string) { this.pings.push({ x, y, kind, age: 0 }); if (this.pings.length > 12) this.pings.shift() }
  clear() { this.pings = []; this.free = []; this.g.clear(); this.reach.clear(); this.nearKey = ''; this.sprite.visible = false }

  /** Every cell where this building may stand, repainted only when that changes. */
  private plots(sim: Sim, def: number) {
    const p = sim.plot!(this.view.me, def), key = `${def}:${p.stamp}`; if (key === this.nearKey) return
    this.nearKey = key; const { w, h } = sim.map, c = p.cells, s = CELL, q = CELL * K, g = this.reach, has = (x: number, y: number) => x >= 0 && y >= 0 && x < w && y < h && c[y * w + x] === 1; g.clear()
    /** Straight runs of cells are drawn in one stroke. */
    const runs = (f: (x: number, y: number) => boolean, n: number, m: number, put: (a: number, b: number, j: number) => void) => { for (let j = 0; j <= m; j++) for (let i = 0; i <= n; i++) if (f(i, j)) { const a = i; while (i <= n && f(i, j)) i++; put(a, i, j) } }
    runs(has, w, h, (a, b, y) => g.rect(a * s, y * q, (b - a) * s, q)); g.fill({ color: 0x9ee06a, alpha: 0.13 })
    runs((x, y) => has(x, y) && has(x, y - 1), w, h, (a, b, y) => g.moveTo(a * s, y * q).lineTo(b * s, y * q)); runs((y, x) => has(x, y) && has(x - 1, y), h, w, (a, b, x) => g.moveTo(x * s, a * q).lineTo(x * s, b * q)); g.stroke({ width: 1.5, color: 0xd8ffb0, alpha: 0.2 })
    runs((x, y) => has(x, y) !== has(x, y - 1), w, h, (a, b, y) => g.moveTo(a * s, y * q).lineTo(b * s, y * q)); runs((y, x) => has(x, y) !== has(x - 1, y), h, w, (a, b, x) => g.moveTo(x * s, a * q).lineTo(x * s, b * q)); g.stroke({ width: 5, color: 0xc4f58a, alpha: 0.8 })
  }
  private time = 0
  /** Where to go: rings and a bouncing arrow on the spot, or an arrow at the edge of the screen. */
  private beacon(o: { x: number; y: number }, cam: Camera, w: number, h: number) {
    const g = this.g, z = 1 / cam.zoom, y = o.y * K, dx = (o.x - cam.x) * cam.zoom, dy = (y - cam.y) * cam.zoom, X = w / 2 - 60, Y = h / 2 - 60, c = 0xffd882
    if (Math.abs(dx) < X + 40 && Math.abs(dy) < Y + 40) {
      for (const q of [(this.time * 0.6) % 1, (this.time * 0.6 + 0.5) % 1]) g.ellipse(o.x, y, 40 + q * 130, (40 + q * 130) * K).stroke({ width: 3.5 * z, color: c, alpha: (1 - q) * 0.9 })
      const b = y - 90 - Math.abs(Math.sin(this.time * 3)) * 26; g.poly([o.x, b + 40 * z, o.x - 26 * z, b, o.x - 10 * z, b, o.x - 10 * z, b - 34 * z, o.x + 10 * z, b - 34 * z, o.x + 10 * z, b, o.x + 26 * z, b]).fill({ color: c, alpha: 0.95 }).stroke({ width: 3 * z, color: 0x17121a, alpha: 0.9 }); return
    }
    const k = Math.min(X / Math.max(1, Math.abs(dx)), Y / Math.max(1, Math.abs(dy))), a = Math.atan2(dy, dx), px = cam.x + dx * k * z, py = cam.y + dy * k * z, r = (26 + Math.sin(this.time * 5) * 4) * z, at = (t: number, q: number) => [px + Math.cos(a + t) * r * q, py + Math.sin(a + t) * r * q]
    g.poly([...at(0, 1.2), ...at(2.5, 1.1), ...at(Math.PI, 0.4), ...at(-2.5, 1.1)]).fill({ color: c, alpha: 0.95 }).stroke({ width: 3 * z, color: 0x17121a })
  }
  /** Fields without a base, and the places where Arches on their way will unfold. */
  free: { x: number; y: number; r: number }[] = [];
  private claims(sim: Sim, zoom: number, bold: boolean) {
    const g = this.g, z = Math.min(2.6, 1 / zoom), a = bold ? 1 : 0.6, c = COLORS.salt
    for (const f of this.free) {
      const x = f.x * CELL, y = f.y * CELL * K, r = (f.r + 1.4) * CELL, n = 28; for (let i = 0; i < n; i++) { const t = ((i + this.time * 0.12) / n) * Math.PI * 2, u = t + (Math.PI / n) * 0.9; g.moveTo(x + Math.cos(t) * r, y + Math.sin(t) * r * K).lineTo(x + Math.cos(u) * r, y + Math.sin(u) * r * K) } g.stroke({ width: (bold ? 3 : 2) * z, color: c, alpha: a * 0.7 })
      const b = y - r * K - (20 + Math.sin(this.time * 2) * 3) * z, s = 11 * z; g.poly([x, b - s * 1.5, x + s, b, x, b + s * 1.5, x - s, b]).fill({ color: c, alpha: a }).stroke({ width: 2 * z, color: 0x17121a, alpha: a })
    }
    for (const e of sim.entities.values()) { const q = e.site; if (!q || e.army !== this.view.me) continue; const d = DEFS[D.comptoir], x = q.cx * CELL, y = q.cy * CELL * K, w = d.w! * CELL, h = d.h! * CELL * K, l = 46; for (const [X, Y, i, j] of [[x, y, 1, 1], [x + w, y, -1, 1], [x, y + h, 1, -1], [x + w, y + h, -1, -1]]) g.moveTo(X + i * l, Y).lineTo(X, Y).lineTo(X, Y + j * l * K); g.stroke({ width: 3.5 * z, color: 0xc4f58a, alpha: 0.6 + Math.sin(this.time * 4) * 0.25 }) }
  }
  draw(sim: Sim, dt: number, zoom: number, placing: Placing | null, circle: Circle | null, goal: { x: number; y: number } | null, cam: Camera, w0: number, h0: number) {
    const g = this.g, W = 2.4 / zoom; g.clear(); this.time += dt; this.claims(sim, zoom, !!placing?.free); if (goal) this.beacon(goal, cam, w0, h0)
    for (const p of this.pings) {
      p.age += dt; const k = p.age / (p.kind === 'repli' ? 1.1 : 0.7), y = p.y * K, c = PING[p.kind] ?? COLORS.bone; if (k >= 1) continue
      if (p.kind === 'repli') { // pale footprints walking away
        for (let i = 0; i < 6; i++) { const q = Math.min(1, Math.max(0, k * 2.2 - i * 0.16)) * (1 - k); if (q > 0) g.ellipse(p.x - 60 + i * 24, y + (i % 2 ? 9 : -9), 10, 5.5).fill({ color: c, alpha: Math.min(1, q * 1.8) }) } continue
      }
      const r = 46 * (1 - k) ** 1.5 + 8; g.ellipse(p.x, y, r, r * K).stroke({ width: W * 1.4, color: c, alpha: 1 - k * k })
      for (let i = 0; i < 4; i++) { const ux = [0, 1, 0, -1][i], uy = [-1, 0, 1, 0][i], d = r + 6, t = 13; g.poly([p.x + ux * d, y + uy * d * K, p.x + ux * (d + t) + uy * 8, y + (uy * (d + t) + ux * 8) * K, p.x + ux * (d + t) - uy * 8, y + (uy * (d + t) - ux * 8) * K]).fill({ color: c, alpha: 1 - k * k }) }
      if (p.kind === 'attack') g.circle(p.x, y, 5).fill({ color: c, alpha: 1 - k })
    }
    this.pings = this.pings.filter(p => p.age < 1.1)
    for (const id of this.view.selected) {
      const e = sim.entities.get(id); if (!e?.rally || e.army !== this.view.me) continue
      const x = e.x / FP, y = (e.y / FP) * K, rx = e.rally.x, ry = e.rally.y * K, n = Math.max(2, Math.hypot(rx - x, ry - y) / 26)
      for (let i = 1; i < n; i += 2) g.moveTo(x + ((rx - x) * i) / n, y + ((ry - y) * i) / n).lineTo(x + ((rx - x) * (i + 1)) / n, y + ((ry - y) * (i + 1)) / n)
      g.stroke({ width: W, color: COLORS.bone, alpha: 0.7 }); g.ellipse(rx, ry, 12, 9).stroke({ width: W, color: COLORS.bone }); g.moveTo(rx, ry).lineTo(rx, ry - 52).stroke({ width: W * 1.4, color: COLORS.bone }); g.poly([rx, ry - 52, rx + 30, ry - 43, rx, ry - 33]).fill(0xc8383a)
    }
    if (circle) g.ellipse(circle.x, circle.y * K, circle.r, circle.r * K).fill({ color: circle.color, alpha: 0.13 }).stroke({ width: W * 1.4, color: circle.color, alpha: 0.9 })
    this.reach.visible = !!placing && !placing.free; this.sprite.visible = !!placing; if (!placing) return
    if (!placing.free) this.plots(sim, placing.def); const d = DEFS[placing.def], me = this.view.me, ok = placing.ok, { w, h, terrain } = sim.map, solid = new Set<number>()
    if (!ok) for (const e of sim.entities.values()) { const b = DEFS[e.def]; if (b.kind === 'building' && (e.army === me || sim.sees(me, e.id))) { const x0 = Math.round(e.x / FP / CELL - b.w! / 2), y0 = Math.round(e.y / FP / CELL - b.h! / 2); for (let y = y0; y < y0 + b.h!; y++) for (let x = x0; x < x0 + b.w!; x++) solid.add(y * w + x) } }
    if (!ok) sim.map.salt.forEach((s, i) => { if (sim.saltLeft[i] > 0) solid.add(s.y * w + s.x) })
    const spots = placing.free && !ok ? [false] : [true, false] // an Arche refuses a place as a whole: the enemy may be too near
    for (const pass of spots) {
      let any = false
      for (let y = placing.cy; y < placing.cy + d.h!; y++) for (let x = placing.cx; x < placing.cx + d.w!; x++) { const i = y * w + x, bad = x < 0 || y < 0 || x >= w || y >= h || terrain[y][x] !== '.' || !sim.fog[me][i] || solid.has(i); if (spots.length > 1 && (ok || !bad) !== pass) continue; any = true; g.rect(x * CELL + 3, y * CELL * K + 3, CELL - 6, CELL * K - 6) }
      if (any) g.fill({ color: pass ? ok ? 0x9ee06a : 0xd8b04a : 0xff4a38, alpha: 0.45 }).stroke({ width: W * 0.7, color: pass ? 0xd8ffb0 : 0xffb0a0, alpha: 0.9 })
    }
    const f = this.view.sheets.frame(`${this.view.sheets.sheet(d.id, me)}/00-00`), x = (placing.cx + d.w! / 2) * CELL, y = (placing.cy + d.h! / 2) * CELL
    if (f) { this.sprite.texture = f.texture; this.sprite.anchor.set(f.ax, f.ay); const l = this.view.sheets.look(d.id); this.sprite.scale.set(f.scale * l.scale); this.sprite.position.set(x, y * K - l.mid * LIFT); this.sprite.tint = ok ? 0xe4ffd0 : 0xff9a8a }
  }
}
