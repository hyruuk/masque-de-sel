// Plays a Mission on any Sim: opening troops, goals, triggers, waves, victory and defeat. No drawing, no clock but the tick.
// const sim = new World(MAPS[m.map], seed, missionSetup(m)); const run = new MissionRun(sim, m)
// each tick: ai?.think(sim); sim.step(); const { say, status } = run.update()
import { DEFS, D } from '../sim/defs.ts'
import { CELL, FP, TICK_RATE, type Entity, type Goal, type Line, type Mission, type Sim } from '../sim/types.ts'

export type Status = 'playing' | 'won' | 'lost'
export interface Progress { done: boolean; value: number; max: number }
export const missionSetup = (m: Mission) => ({ salt: m.salt, bases: [false, false] as [boolean, boolean] })
/** May the player order this in the mission? (AI players are not concerned.) */
export const allowed = (m: Mission, def: string) => !m.allow || m.allow.includes(def)

/** Cells for n things of this radius (px) round x, y: open ground, off the buildings, nearest first. */
export function places(sim: Sim, x: number, y: number, n: number, radius: number): { x: number; y: number }[] {
  const step = Math.max(1, Math.ceil(radius * 2 / CELL)), out: { x: number; y: number }[] = [], { map } = sim, taken: Entity[] = []
  for (const e of sim.entities.values()) if (DEFS[e.def].kind === 'building') taken.push(e)
  const free = (cx: number, cy: number) => {
    if (cx < 1 || cy < 1 || cx >= map.w - 1 || cy >= map.h - 1 || '#~'.includes(map.terrain[cy][cx])) return false
    return taken.every(e => { const d = DEFS[e.def]; return Math.abs((cx + 0.5) * CELL - e.x / FP) >= (d.w! + 1) / 2 * CELL || Math.abs((cy + 0.5) * CELL - e.y / FP) >= (d.h! + 1) / 2 * CELL })
  }
  for (let ring = 0; ring < 12 && out.length < n; ring++)
    for (let j = -ring; j <= ring && out.length < n; j++) for (let i = -ring; i <= ring && out.length < n; i++)
      if (Math.max(Math.abs(i), Math.abs(j)) === ring && free(x + i * step, y + j * step)) out.push({ x: x + i * step, y: y + j * step })
  return out
}

export class MissionRun {
  status: Status = 'playing'
  readonly progress: Progress[]
  readonly mission: Mission
  private sim: Sim
  private met: number[] // tick when each goal was first met, -1 before
  private holdFrom = -1; private fired = new Set<number>(); private waves = new Set<number>(); private hadBase = false; private seen = new Set<string>()

  constructor(sim: Sim, mission: Mission) {
    this.sim = sim; this.mission = mission
    this.met = mission.goals.map(() => -1)
    for (const g of [...mission.start].sort((a, b) => Number(DEFS[D[b.def]].kind === 'building') - Number(DEFS[D[a.def]].kind === 'building'))) this.put(g)
    for (const e of sim.entities.values()) if (e.army === 0 && DEFS[e.def].kind === 'building') this.hadBase = true
    this.progress = mission.goals.map((_, i) => this.measure(i))
  }

  /** Once after every sim.step(). */
  update(): { say: Line[]; status: Status } {
    const say: Line[] = [], { sim, mission } = this
    if (this.status !== 'playing') return { say, status: this.status }
    for (const e of sim.events) {
      if (e.kind === 'death' && e.army === 1) this.seen.add('firstblood')
      if (e.army !== 0) continue
      if (e.kind === 'loot' || e.kind === 'relic') this.seen.add(e.kind)
      if (e.kind === 'underattack') this.seen.add('basehit')
      if (e.kind === 'nomoney') this.seen.add('lowsalt')
    }
    // Goals every 5 ticks: nobody sees a quarter of a second, and it costs nothing.
    if (sim.tick % 5 === 0) {
      mission.goals.forEach((_, i) => { const p = this.progress[i] = this.measure(i); if (p.done && this.met[i] < 0) this.met[i] = sim.tick })
      if (sim.tick % 200 === 0) this.march([...this.waves].filter(id => { const e = sim.entities.get(id); if (!e) this.waves.delete(id); return e?.order === 'idle' }))
    }
    mission.triggers.forEach((t, i) => {
      if (this.fired.has(i)) return
      const from = t.goal === undefined ? 0 : this.met[t.goal]
      if (from < 0 || (t.event && !this.seen.has(t.event)) || sim.tick < from + (t.at ?? 0) * TICK_RATE) return
      this.fired.add(i)
      if (t.say) say.push(...t.say)
      const fresh: number[] = []
      for (const g of t.spawn ?? []) { const ids = this.put(g); if (g.army === 1) fresh.push(...ids) }
      if (!mission.ai) { for (const id of fresh) this.waves.add(id); this.march(fresh) }
    })
    if (sim.tick % 5 === 0) {
      let units = 0, base = 0
      for (const e of sim.entities.values()) if (e.army === 0) { if (DEFS[e.def].kind === 'building') base++; else units++ }
      const canTrain = !mission.allow || mission.allow.length > 0
      if (this.hadBase ? !base || (!units && !canTrain) : !units) this.status = 'lost'
      else if (mission.goals.every((g, i) => g.optional || this.progress[i].done)) this.status = 'won'
    }
    return { say, status: this.status }
  }

  private measure(i: number): Progress {
    const { sim, mission } = this, g: Goal = mission.goals[i].goal
    const keep = (value: number, max: number): Progress => ({ done: this.met[i] >= 0 || value >= max, value: this.met[i] >= 0 ? max : Math.min(value, max), max })
    if (g.kind === 'relics') { let n = 0; for (const o of sim.relicOwner) if (o === 0) n++; return { done: n >= g.count, value: Math.min(n, g.count), max: g.count } }
    if (g.kind === 'survive') {
      if (this.holdFrom < 0 && mission.goals.every((o, j) => j >= i || o.optional || this.met[j] >= 0)) this.holdFrom = sim.tick
      return keep(this.holdFrom < 0 ? 0 : Math.floor((sim.tick - this.holdFrom) / TICK_RATE), g.seconds)
    }
    if (g.kind === 'mine') return keep(sim.players[0].mined, g.amount)
    let left = 0, built = 0, near = 0
    for (const e of sim.entities.values()) {
      const d = DEFS[e.def]
      if (e.army === 1 && g.kind === 'destroy' && (g.def ? d.id === g.def : true)) left++
      if (e.army === 0 && g.kind === 'build' && d.id === g.def && (d.kind === 'unit' || e.built >= 1000)) built++
      if (e.army === 0 && g.kind === 'reach' && d.kind === 'unit') { const x = e.x / FP / CELL - g.x - 0.5, y = e.y / FP / CELL - g.y - 0.5; if (x * x + y * y <= g.r * g.r) near = 1 }
    }
    if (g.kind === 'destroy') { const max = Math.max(this.progress?.[i]?.max ?? 0, left, 1); return keep(max - left, max) }
    return g.kind === 'build' ? keep(built, g.count) : keep(near, 1)
  }

  private put(g: Mission['start'][number]): number[] {
    const d = DEFS[D[g.def]]
    // Same rule as the Nef of a skirmish: the footprint starts at x - floor(w / 2), y - floor(h / 2).
    if (d.kind === 'building') return [this.sim.spawn(D[g.def], g.army, (g.x - Math.floor(d.w! / 2) + d.w! / 2) * CELL, (g.y - Math.floor(d.h! / 2) + d.h! / 2) * CELL)]
    return places(this.sim, g.x, g.y, g.n, d.radius).map(p => this.sim.spawn(D[g.def], g.army, (p.x + 0.5) * CELL, (p.y + 0.5) * CELL))
  }

  /** Waves go to the lighthouse we hold, else to our nearest troops, else to our base. */
  private march(ids: number[]): void {
    const { sim } = this, lead = ids.length ? sim.entities.get(ids[0]) : undefined
    if (!lead) return
    let goal: { x: number; y: number } | null = null, best = Infinity
    const look = (x: number, y: number, far = 0) => { const d = Math.hypot(x - lead.x / FP, y - lead.y / FP) + far; if (d < best) { best = d; goal = { x: Math.round(x), y: Math.round(y) } } }
    if (this.mission.goals.some(g => g.goal.kind === 'relics')) sim.map.relics.forEach((r, i) => { if (sim.relicOwner[i] === 0) look((r.x + 0.5) * CELL, (r.y + 1.5) * CELL) })
    if (!goal) for (const e of sim.entities.values()) if (e.army === 0) look(e.x / FP, e.y / FP, DEFS[e.def].kind === 'building' ? 1e5 : 0)
    if (goal) sim.order({ kind: 'amove', player: sim.controllers[1][0] ?? 1, army: 1, units: ids, x: (goal as { x: number }).x, y: (goal as { y: number }).y })
  }
}
