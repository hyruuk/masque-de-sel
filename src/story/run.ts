// Plays a Mission on any Sim: opening troops, goals, triggers, waves, victory and defeat. No drawing, no clock but the tick.
// const sim = new World(MAPS[m.map], seed, missionSetup(m)); const run = new MissionRun(sim, m)
// each tick: ai?.think(sim); sim.step(); const { say, status } = run.update()
import { DEFS, D } from '../sim/defs.ts'
import { CELL, FP, TICK_RATE, type Entity, type Goal, type Line, type Mission, type Sim, type Trigger } from '../sim/types.ts'

// ---- Memory: what the campaign keeps from one mission to the next. Written on victory, replaced when a mission is replayed.
export type Memory = Record<string, { marks: string[]; dead: number }>
const KEY = 'masque-de-sel-memoire'
const store = (): Storage | null => { try { return typeof localStorage === 'undefined' ? null : localStorage } catch { return null } }
let memory: Memory = {}
try { const m = JSON.parse(store()?.getItem(KEY) ?? '{}'); if (m && typeof m === 'object') memory = m } catch { /* a broken save is an empty one */ }
export const recall = (): Memory => memory
export function keep(mission: string, marks: string[], dead: number): void { memory = { ...memory, [mission]: { marks, dead } }; try { store()?.setItem(KEY, JSON.stringify(memory)) } catch { /* private window: remembered until it closes */ } }
export function forget(): void { memory = {}; try { store()?.removeItem(KEY) } catch { /* same */ } }
/** Was this choice made? `except`: the mission being replayed does not remember its own past. */
export const remembers = (mark: string, except = '') => Object.entries(memory).some(([id, m]) => id !== except && m.marks?.includes(mark))
export const deadSoFar = (except = '') => Object.entries(memory).reduce((n, [id, m]) => n + (id === except ? 0 : m.dead || 0), 0)

/** `if` and `unless` name a mark: the line, troops or trigger exist only then. */
export interface When { if?: string; unless?: string }
/** `first`: cuts off whoever is speaking and drops the lines still waiting. */
export type Said = Line & { first?: boolean }
export type StoryLine = Said & When
type Group = Mission['start'][number]
export type StoryTrigger = Omit<Trigger, 'say'> & When & {
  say?: StoryLine[]
  mark?: string // remembered if the mission is won
  to?: { x: number; y: number } // our spawned troops walk there
  follow?: boolean // our spawned troops appear by the bearer and follow it, whatever the player says
  gift?: boolean // our spawned troops are on loan
  reclaim?: string // every gift still alive turns enemy; this mark if five or more did
}
export interface StoryMission extends Mission {
  start: (Group & When)[]; triggers: StoryTrigger[]
  /** Must stay alive. Only it counts for `reach` goals, and enemy waves go for it. */
  bearer?: string
  /** One of the required `reach` goals is enough: the player picks. The others are still due. */
  either?: boolean
  /** Enemy columns: they appear at `at` seconds and follow `path`. If one `cargo` reaches the end, the mission is lost. */
  convoys?: { at: number; cargo: string; troops: Omit<Group, 'army'>[]; path: { x: number; y: number }[] }[]
}
/** The lines that hold today, for briefings and endings. */
export const heard = (lines: StoryLine[]): Line[] => lines.filter(l => (!l.if || remembers(l.if)) && (!l.unless || !remembers(l.unless))).map(({ who, text, mood }) => ({ who, text, mood }))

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
  readonly mission: StoryMission
  readonly marks = new Set<string>()
  private gifts: number[] = []; private flock: number[] = []; private columns: { at: number; cargo: string; path: { x: number; y: number }[]; troops: Omit<Group, 'army'>[]; ids: number[]; leg: number }[] = []
  private sim: Sim
  private met: number[] // tick when each goal was first met, -1 before
  private holdFrom = -1; private fired = new Set<number>(); private waves = new Set<number>(); private hadBase = false; private seen = new Set<string>()

  constructor(sim: Sim, mission: StoryMission) {
    this.sim = sim; this.mission = mission
    this.met = mission.goals.map(() => -1)
    for (const g of mission.start.filter(g => this.holds(g)).sort((a, b) => Number(DEFS[D[b.def]].kind === 'building') - Number(DEFS[D[a.def]].kind === 'building'))) this.put(g)
    for (const e of sim.entities.values()) if (e.army === 0 && DEFS[e.def].kind === 'building') this.hadBase = true
    for (const c of mission.convoys ?? []) this.columns.push({ ...c, leg: -1, ids: [] })
    this.halt(0, this.carriers().map(e => e.id)) // a Racleuse starts harvesting by itself: this one has another job
    this.progress = mission.goals.map((_, i) => this.measure(i))
  }
  private holds(w: When) { const yes = (m: string) => this.marks.has(m) || remembers(m, this.mission.id); return (!w.if || yes(w.if)) && (!w.unless || !yes(w.unless)) }
  private carriers(): Entity[] { const out: Entity[] = []; if (this.mission.bearer) for (const e of this.sim.entities.values()) if (e.army === 0 && DEFS[e.def].id === this.mission.bearer) out.push(e); return out }
  private player(army: 0 | 1) { return this.sim.controllers[army][0] ?? army }
  private halt(army: 0 | 1, units: number[]) { if (units.length) this.sim.order({ kind: 'stop', player: this.player(army), army, units }) }
  private go(kind: 'move' | 'amove', army: 0 | 1, units: number[], x: number, y: number) { if (units.length) this.sim.order({ kind, player: this.player(army), army, units, x: Math.round(x), y: Math.round(y) }) }

  /** Once after every sim.step(). */
  update(): { say: Said[]; status: Status } {
    const say: Said[] = [], { sim, mission } = this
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
      if (sim.tick % 200 === 0) this.march([...this.waves].filter(id => { const e = sim.entities.get(id); if (!e) this.waves.delete(id); return e && (mission.bearer || e.order === 'idle') }))
      if (sim.tick % 20 === 0) this.roll()
      if (sim.tick % 80 === 0) { this.flock = this.flock.filter(id => sim.entities.has(id)); const b = this.carriers()[0]; if (b) this.go('amove', 0, this.flock, b.x / FP, b.y / FP) }
    }
    mission.triggers.forEach((t, i) => {
      if (this.fired.has(i)) return
      const from = t.goal === undefined ? 0 : this.met[t.goal]
      if (from < 0 || (t.event && !this.seen.has(t.event)) || sim.tick < from + (t.at ?? 0) * TICK_RATE || !this.holds(t)) return
      this.fired.add(i)
      if (t.mark) this.marks.add(t.mark)
      if (t.reclaim) this.reclaim(t.reclaim)
      if (t.say) say.push(...t.say.filter(l => this.holds(l)).map(({ who, text, mood, first }) => ({ who, text, mood, ...(first && { first }) })))
      const fresh: number[] = []
      for (const g of t.spawn ?? []) {
        const b = t.follow ? this.carriers()[0] : undefined, ids = this.put(b ? { ...g, x: Math.floor(b.x / FP / CELL), y: Math.floor(b.y / FP / CELL) } : g)
        if (g.army === 1) { fresh.push(...ids); continue }
        if (t.gift) this.gifts.push(...ids)
        if (t.follow) this.flock.push(...ids)
        if (t.to) this.go('amove', 0, ids, (t.to.x + 0.5) * CELL, (t.to.y + 0.5) * CELL)
      }
      if (!mission.ai) { for (const id of fresh) this.waves.add(id); this.march(fresh) }
    })
    if (sim.tick % 5 === 0) {
      let units = 0, base = 0
      for (const e of sim.entities.values()) if (e.army === 0) { if (DEFS[e.def].kind === 'building') base++; else units++ }
      const canTrain = !mission.allow || mission.allow.length > 0
      if ((this.hadBase ? !base || (!units && !canTrain) : !units) || (mission.bearer && !this.carriers().length) || this.escaped()) this.status = 'lost'
      else if (this.settled(mission.goals.length, i => this.progress[i].done)) { this.status = 'won'; keep(mission.id, [...this.marks], sim.players[0].losses) }
    }
    return { say, status: this.status }
  }

  /** Columns: next leg when the first cart gets there; stragglers are told again. */
  private roll(): void {
    for (const c of this.columns) {
      if (this.sim.tick < c.at * TICK_RATE) continue
      if (c.leg < 0) c.ids = c.troops.flatMap(g => this.put({ ...g, army: 1 }))
      c.ids = c.ids.filter(id => this.sim.entities.has(id))
      const carts = c.ids.map(id => this.sim.entities.get(id)!).filter(e => DEFS[e.def].id === c.cargo), at = c.path[Math.max(c.leg, 0)]
      const fresh = c.leg < 0 || (c.leg < c.path.length - 1 && carts.some(e => this.near(e, at, 3)))
      if (fresh) c.leg++
      const to = c.path[c.leg], told = c.ids.map(id => this.sim.entities.get(id)!).filter(e => fresh || e.order === 'idle')
      this.go('move', 1, told.filter(e => carts.includes(e)).map(e => e.id), (to.x + 0.5) * CELL, (to.y + 0.5) * CELL)
      this.go('amove', 1, told.filter(e => !carts.includes(e)).map(e => e.id), (to.x + 0.5) * CELL, (to.y + 0.5) * CELL)
    }
  }
  private near(e: Entity, p: { x: number; y: number }, r: number) { return Math.hypot(e.x / FP / CELL - p.x - 0.5, e.y / FP / CELL - p.y - 0.5) <= r }
  private escaped(): boolean { return this.columns.some(c => c.leg === c.path.length - 1 && c.ids.some(id => { const e = this.sim.entities.get(id); return !!e && DEFS[e.def].id === c.cargo && this.near(e, c.path[c.leg], 3) })) }

  /** Midnight: gifts change sides on the spot. Everybody drops their target first, or old friends would go on shooting. */
  private reclaim(mark: string): void {
    const alive = this.gifts.map(id => this.sim.entities.get(id)).filter(e => !!e && e.army === 0) as Entity[]
    if (alive.length >= 5) this.marks.add(mark)
    for (const e of alive) { e.army = 1; this.waves.add(e.id) }
    this.gifts = []; this.halt(1, [...this.sim.entities.values()].filter(e => e.army === 1 && DEFS[e.def].kind === 'unit').map(e => e.id))
    this.march(alive.map(e => e.id))
  }

  /** Are the required goals before `end` met? With `either`, one `reach` is enough. */
  private settled(end: number, done: (i: number) => boolean): boolean {
    const { goals, either } = this.mission; let ways = 0, taken = 0
    for (let i = 0; i < end; i++) {
      if (goals[i].optional) continue
      if (either && goals[i].goal.kind === 'reach') { ways++; if (done(i)) taken++ } else if (!done(i)) return false
    }
    return !ways || taken > 0
  }

  private measure(i: number): Progress {
    const { sim, mission } = this, g: Goal = mission.goals[i].goal
    const keep = (value: number, max: number): Progress => ({ done: this.met[i] >= 0 || value >= max, value: this.met[i] >= 0 ? max : Math.min(value, max), max })
    if (g.kind === 'relics') { let n = 0; for (const o of sim.relicOwner) if (o === 0) n++; return { done: n >= g.count, value: Math.min(n, g.count), max: g.count } }
    // The road not taken: closed as soon as the other one is, so that no arrow points to it.
    if (g.kind === 'reach' && mission.either && mission.goals.some((o, j) => j !== i && o.goal.kind === 'reach' && this.met[j] >= 0)) return { done: true, value: 1, max: 1 }
    if (g.kind === 'survive') {
      if (this.holdFrom < 0 && this.settled(i, j => this.met[j] >= 0)) this.holdFrom = sim.tick
      return keep(this.holdFrom < 0 ? 0 : Math.floor((sim.tick - this.holdFrom) / TICK_RATE), g.seconds)
    }
    if (g.kind === 'mine') return keep(sim.players[0].mined, g.amount)
    let left = 0, built = 0, near = 0
    for (const e of sim.entities.values()) {
      const d = DEFS[e.def]
      if (e.army === 1 && g.kind === 'destroy' && (g.def ? d.id === g.def : true)) left++
      if (e.army === 0 && g.kind === 'build' && d.id === g.def && (d.kind === 'unit' || e.built >= 1000)) built++
      if (e.army === 0 && g.kind === 'reach' && d.kind === 'unit' && (!mission.bearer || mission.bearer === d.id)) { const x = e.x / FP / CELL - g.x - 0.5, y = e.y / FP / CELL - g.y - 0.5; if (x * x + y * y <= g.r * g.r) near = 1 }
    }
    if (g.kind === 'destroy') {
      if (mission.goals.some((o, j) => j < i && !o.optional && o.goal.kind === 'survive' && this.met[j] < 0)) return { done: false, value: 0, max: 1 }
      for (const id of this.gifts) { const e = sim.entities.get(id); if (e && (!g.def || DEFS[e.def].id === g.def)) left++ } // ours until midnight
      for (const c of this.columns) if (c.leg < 0) for (const t of c.troops) if (!g.def || t.def === g.def) left += t.n // still to come
      const max = Math.max(this.progress?.[i]?.max ?? 0, left, 1); return keep(max - left, max)
    }
    return g.kind === 'build' ? keep(built, g.count) : keep(near, 1)
  }

  private put(g: Group): number[] {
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
    for (const b of this.carriers()) look(b.x / FP, b.y / FP)
    if (!goal && this.mission.goals.some(g => g.goal.kind === 'relics')) sim.map.relics.forEach((r, i) => { if (sim.relicOwner[i] === 0) look((r.x + 0.5) * CELL, (r.y + 1.5) * CELL) })
    if (!goal) for (const e of sim.entities.values()) if (e.army === 0) look(e.x / FP, e.y / FP, DEFS[e.def].kind === 'building' ? 1e5 : 0)
    if (goal) this.go('amove', 1, ids, (goal as { x: number }).x, (goal as { y: number }).y)
  }
}
