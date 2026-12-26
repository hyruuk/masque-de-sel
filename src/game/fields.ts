// Fields of salt, and where an Arche can unfold. The simulation knows cells only; the player thinks in fields.
import { D, DEFS } from '../sim/defs.ts'
import { CELL, FP, type Entity, type MapData, type Sim } from '../sim/types.ts'

/** A knot of crystals. x, y: its middle, in cells. r: from there to the farthest crystal. salt: indices in map.salt. */
export interface Field { x: number; y: number; r: number; salt: number[] }
const GAP = 3, HELD = 9, known = new WeakMap<MapData, Field[]>()
/** Crystals at most GAP cells apart belong together. */
export function fields(map: MapData): Field[] {
  let out = known.get(map); if (out) return out; out = []; const left = new Set(map.salt.keys())
  while (left.size) {
    const first = left.values().next().value!, salt = [first]; left.delete(first)
    for (const i of salt) for (const j of left) if (Math.max(Math.abs(map.salt[i].x - map.salt[j].x), Math.abs(map.salt[i].y - map.salt[j].y)) <= GAP) { left.delete(j); salt.push(j) }
    const x = salt.reduce((s, i) => s + map.salt[i].x + 0.5, 0) / salt.length, y = salt.reduce((s, i) => s + map.salt[i].y + 0.5, 0) / salt.length
    out.push({ x, y, salt, r: Math.max(...salt.map(i => Math.hypot(map.salt[i].x + 0.5 - x, map.salt[i].y + 0.5 - y))) + 0.7 })
  }
  known.set(map, out); return out
}
/** Salt still there, 0 to 1. */
export const rest = (sim: Sim, f: Field) => f.salt.reduce((s, i) => s + sim.saltLeft[i], 0) / Math.max(1, f.salt.reduce((s, i) => s + sim.map.salt[i].amount, 0))
const takes = (e: Entity) => e.def === D.saline || e.def === D.comptoir || e.def === D.nef, apart = (e: Entity, f: Field) => Math.hypot(e.x / FP / CELL - f.x, e.y / FP / CELL - f.y) - f.r
/** Fields the army has seen, worth a base, with nobody's Saline or Comptoir beside them (as far as it knows). */
export function unclaimed(sim: Sim, me: 0 | 1): Field[] {
  const seen = (x: number, y: number) => sim.fog[me][Math.floor(y) * sim.map.w + Math.floor(x)] > 0, halls = [...sim.entities.values()].filter(e => takes(e) && (e.army === me || sim.sees(me, e.id))).concat(sim.ghosts(me).filter(q => takes(q as Entity)) as Entity[])
  return fields(sim.map).filter(f => f.salt.some(i => sim.saltLeft[i] > 0 && seen(sim.map.salt[i].x, sim.map.salt[i].y)) && rest(sim, f) > 0.12 && !halls.some(e => apart(e, f) < HELD))
}
/** The field the first base lives on: the nearest one to the Nef. */
export function homeField(sim: Sim, me: 0 | 1): Field | null {
  let nef: Entity | undefined; for (const e of sim.entities.values()) if (e.army === me && e.def === D.nef) { nef = e; break } if (!nef) return null
  let best: Field | null = null; for (const f of fields(sim.map)) if (!best || apart(nef, f) < apart(nef, best)) best = f; return best
}
/** The field under a point, given in cells. */
export const fieldAt = (sim: Sim, me: 0 | 1, x: number, y: number, r: number) => fields(sim.map).find(f => Math.hypot(f.x - x, f.y - y) < f.r + r && f.salt.some(i => { const s = sim.map.salt[i]; return sim.saltLeft[i] > 0 && sim.fog[me][s.y * sim.map.w + s.x] > 0 && Math.hypot(s.x + 0.5 - x, s.y + 0.5 - y) < r })) ?? null

const { w: W, h: H } = DEFS[D.comptoir] as { w: number; h: number }
/** The best place beside a field: close, but with an alley for the Racleuses between the walls and the crystals. */
export function settleBeside(sim: Sim, me: 0 | 1, f: Field): { cx: number; cy: number } | null {
  const near = f.salt.filter(i => sim.saltLeft[i] > 0).map(i => sim.map.salt[i])
  const x0 = Math.round(f.x - W / 2), y0 = Math.round(f.y - H / 2), reach = Math.ceil(f.r) + 10, l: { cx: number; cy: number; v: number }[] = []
  for (let cy = y0 - reach; cy <= y0 + reach; cy++) for (let cx = x0 - reach; cx <= x0 + reach; cx++) l.push({ cx, cy, v: Math.hypot(cx + W / 2 - f.x, cy + H / 2 - f.y) + (near.some(s => s.x >= cx - 2 && s.x < cx + W + 2 && s.y >= cy - 2 && s.y < cy + H + 2) ? 6 : 0) })
  return l.sort((a, b) => a.v - b.v).find(q => sim.canSettle?.(me, q.cx, q.cy)) ?? null
}
/** Middle of the footprint in px, as the order wants it. */
export const settlePoint = (q: { cx: number; cy: number }) => ({ x: Math.round((q.cx + W / 2) * CELL), y: Math.round((q.cy + H / 2) * CELL) })
