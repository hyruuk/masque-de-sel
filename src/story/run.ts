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
  to?: { x: number; y: number } // the spawned troops walk there
  follow?: boolean // our spawned troops appear by the bearer and follow it, whatever the player says
  gift?: boolean // our spawned troops are on loan
  reclaim?: string // every gift still alive turns enemy; this mark if five or more did
  seen?: boolean // `at` counts from the moment the enemy sees one of ours
  loop?: number // waits for the start of this loop, see `loop` below
  toll?: number // salt taken from us
  runaway?: boolean // the spawned enemies flee to `to` and never fight
  stalled?: number // waits until so many seconds have gone by without the enemy losing a building
  defect?: { units: number; halls?: string } // that many enemy units join us, and every building of this kind with them
  rescue?: boolean // waits until one of ours has caught up with a runaway: it stops, on our side
  fate?: { alive: string; dead: string } // mark, by what became of the runaways
}
/** One picture, one sentence. `image` is a file of public/portraits. */
export interface Card { text: string; image: string; seconds: number }
export interface Prop { sprite: string; frame: number; x: number; y: number; mark?: string; then?: number }
export interface StoryMission extends Mission {
  start: (Group & When)[]; triggers: StoryTrigger[]
  /** Must stay alive. Only it counts for `reach` goals, and enemy waves go for it. */
  bearer?: string
  /** One of the required `reach` goals is enough: the player picks. The others are still due. */
  either?: boolean
  /** Scenery of this mission only, in cells like the goals (+ 0.5 for the middle of the cell). It blocks nobody. Frame `then` once `mark` is set (MissionRun.marks). */
  props?: Prop[]
  /** Enemy rounds: they walk the path and start again. */
  patrols?: ({ troops: Omit<Group, 'army'>[]; path: { x: number; y: number }[] } & When)[]
  /** Whoever holds this lighthouse (index in map.relics) receives these troops, every `every` seconds. */
  guests?: { relic: number; every: number; troops: { def: string; n: number }[] }[]
  /** Cards shown once the mission is won and its last lines are said, like the opening ones. */
  epilogue?: Card[]
  /** Until the enemy sees us, our troops fire only on an explicit attack order, and walk instead of attack-moving. */
  hush?: boolean
  /** The last n goals of the list count only once every required goal before them is met. */
  last?: number
  /** Le Rejeu, by loops of so many seconds: our squad starts again, and its last two loops play again beside it, by themselves.
   *  Lost after `most` loops. Time stops looping once the goals before `last` are met.
   *  `relics` goals then count the lighthouses where one of ours stands at this very moment. */
  loop?: { seconds: number; most: number; squad: Omit<Group, 'army'>[] }
  /** Enemy columns: they appear at `at` seconds and follow `path`. If one `cargo` reaches the end, the mission is lost. */
  convoys?: { at: number; cargo: string; troops: Omit<Group, 'army'>[]; path: { x: number; y: number }[] }[]
}
/** The lines that hold today, for briefings and endings. */
export const heard = (lines: StoryLine[]): Line[] => lines.filter(l => (!l.if || remembers(l.if)) && (!l.unless || !remembers(l.unless))).map(({ who, text, mood }) => ({ who, text, mood }))

export type Status = 'playing' | 'won' | 'lost'
/** closed: the road not taken. Neither done nor due any more. */
export interface Progress { done: boolean; value: number; max: number; closed?: boolean }
/** The few private fields of a sim Body that missions need (src/sim/body.ts). */
type Inner = Entity & { ready: number; tx: number; ty: number; revenant: boolean; fades: number; ban: number; banUntil: number }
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
  private runaways: { ids: number[]; to: { x: number; y: number } }[] = []; private rounds: { ids: number[]; path: { x: number; y: number }[]; leg: number }[] = []; private glimpsed = 0; private exposed = -1
  private razed = 0; private saved = false
  private lap = 0; private squad: number[] = []; private tape: ({ x: number; y: number } | null)[][] = []; private tapes: ({ x: number; y: number } | null)[][][] = []; private ghosts: { ids: number[]; tape: ({ x: number; y: number } | null)[][] }[] = []
  private holdFrom = -1; private fired = new Set<number>(); private waves = new Set<number>(); private hadBase = false; private seen = new Set<string>()

  constructor(sim: Sim, mission: StoryMission) {
    this.sim = sim; this.mission = mission
    this.met = mission.goals.map(() => -1)
    for (const g of mission.start.filter(g => this.holds(g)).sort((a, b) => Number(DEFS[D[b.def]].kind === 'building') - Number(DEFS[D[a.def]].kind === 'building'))) this.put(g)
    for (const e of sim.entities.values()) if (e.army === 0 && DEFS[e.def].kind === 'building') this.hadBase = true
    for (const c of mission.convoys ?? []) this.columns.push({ ...c, leg: -1, ids: [] })
    this.halt(0, this.carriers().map(e => e.id)) // a Racleuse starts harvesting by itself: this one has another job
    for (const c of mission.patrols ?? []) if (this.holds(c)) this.rounds.push({ path: c.path, leg: -1, ids: c.troops.flatMap(g => this.put({ ...g, army: 1 })) })
    if (mission.loop) this.squad = mission.loop.squad.flatMap(g => this.put({ ...g, army: 0 }))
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
      if (e.kind === 'death' && e.army === 1) { this.seen.add('firstblood'); if (DEFS[e.def]?.kind === 'building') this.razed = sim.tick }
      if (e.army !== 0) continue
      if (e.kind === 'loot' || e.kind === 'relic') this.seen.add(e.kind)
      if (e.kind === 'underattack') this.seen.add('basehit')
      if (e.kind === 'nomoney') this.seen.add('lowsalt')
    }
    if (mission.hush && this.exposed < 0) this.silence()
    if (this.runaways.length && sim.tick % 5 === 0) this.spare()
    if (mission.loop) this.rewind(mission.loop.seconds)
    // Goals every 5 ticks: nobody sees a quarter of a second, and it costs nothing.
    if (sim.tick % 5 === 0) {
      mission.goals.forEach((_, i) => { const p = this.progress[i] = this.measure(i); if (p.done && this.met[i] < 0) this.met[i] = sim.tick })
      if (mission.either) mission.goals.forEach((_, i) => { this.progress[i] = this.measure(i) }) // one more look, or the road before the one taken stays open
      if (sim.tick % 200 === 0) this.march([...this.waves].filter(id => { const e = sim.entities.get(id); if (!e) this.waves.delete(id); return e && (mission.bearer || e.order === 'idle') }))
      if (sim.tick % 20 === 0) { this.roll(); this.patrol(); this.flee() }
      if (this.exposed < 0 && (mission.hush || mission.triggers.some(t => t.seen))) this.spot()
      for (const g of mission.guests ?? []) if (sim.tick % (g.every * TICK_RATE) === 0 && sim.tick) { const a = sim.relicOwner[g.relic], at = sim.map.relics[g.relic]; if (a === 0 || a === 1) for (const t of g.troops) this.put({ def: t.def, n: t.n, army: a, x: Math.floor(at.x), y: Math.floor(at.y) + 3 }) }
      if (this.runaways.length && mission.triggers.some(t => t.rescue)) this.rescue()
      if (sim.tick % 80 === 0) { this.flock = this.flock.filter(id => sim.entities.has(id)); const b = this.carriers()[0]; if (b) this.go('amove', 0, this.flock, b.x / FP, b.y / FP) }
    }
    mission.triggers.forEach((t, i) => {
      if (this.fired.has(i)) return
      const from = t.seen ? this.exposed : t.goal === undefined ? 0 : this.met[t.goal]
      if (from < 0 || (t.event && !this.seen.has(t.event)) || sim.tick < from + (t.at ?? 0) * TICK_RATE || !this.holds(t) || (t.loop && this.lap < t.loop) || (t.stalled && sim.tick < this.razed + t.stalled * TICK_RATE) || (t.rescue && !this.saved)) return
      this.fired.add(i)
      if (t.mark) this.marks.add(t.mark)
      if (t.reclaim) this.reclaim(t.reclaim)
      if (t.defect) this.defect(t.defect.units, t.defect.halls)
      if (t.toll) sim.players[0].salt = Math.max(0, sim.players[0].salt - t.toll)
      if (t.fate) this.marks.add(this.runaways.some(q => q.ids.some(id => sim.entities.has(id))) ? t.fate.alive : t.fate.dead)
      if (t.say) say.push(...t.say.filter(l => this.holds(l)).map(({ who, text, mood, first }) => ({ who, text, mood, ...(first && { first }) })))
      const fresh: number[] = []
      for (const g of t.spawn ?? []) {
        const b = t.follow ? this.carriers()[0] : undefined, ids = this.put(b ? { ...g, x: Math.floor(b.x / FP / CELL), y: Math.floor(b.y / FP / CELL) } : g)
        if (t.runaway && t.to) { this.runaways.push({ ids, to: t.to }); this.flee(); continue }
        if (g.army === 1) { fresh.push(...ids); continue }
        if (t.gift) this.gifts.push(...ids)
        if (t.follow) this.flock.push(...ids)
        if (t.to) this.go('amove', 0, ids, (t.to.x + 0.5) * CELL, (t.to.y + 0.5) * CELL)
      }
      if (!mission.ai) { for (const id of fresh) this.waves.add(id); this.march(fresh) }
    })
    if (sim.tick % 5 === 0) {
      let units = 0, base = 0
      for (const e of sim.entities.values()) if (e.army === 0) { if (DEFS[e.def].kind === 'building' || DEFS[e.def].id === 'arche') base++; else units++ } // an Arche can still found a base
      const canTrain = !mission.allow || mission.allow.length > 0
      if ((this.hadBase ? !base || (!units && !canTrain) : !units && !mission.loop) || (mission.bearer && !this.carriers().length) || this.escaped() || (mission.loop && this.lap >= mission.loop.most)) this.status = 'lost'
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
  private patrol(): void {
    for (const c of this.rounds) {
      const men = c.ids.map(id => this.sim.entities.get(id)).filter(e => !!e) as Entity[], fresh = c.leg < 0 || men.some(e => this.near(e, c.path[c.leg], 1.5))
      if (fresh) c.leg = (c.leg + 1) % c.path.length
      const to = c.path[c.leg]; this.go('amove', 1, men.filter(e => fresh || e.order === 'idle').map(e => e.id), (to.x + 0.5) * CELL, (to.y + 0.5) * CELL)
    }
  }
  private flee(): void { // every second: an AI may have other plans for them
    for (const c of this.runaways) this.go('move', 1, c.ids.filter(id => { const e = this.sim.entities.get(id); return !!e && !this.near(e, c.to, 2) }), (c.to.x + 0.5) * CELL, (c.to.y + 0.5) * CELL)
  }
  /** One of ours has caught up with the runaway: it changes sides and stands still. */
  private rescue(): void {
    const { sim } = this
    for (const c of this.runaways) for (const id of c.ids) {
      const e = sim.entities.get(id); if (!e || e.army !== 1) continue
      for (const u of sim.entities.values()) if (u.army === 0 && DEFS[u.def].kind === 'unit' && Math.hypot(u.x - e.x, u.y - e.y) < 1.6 * CELL * FP) { this.halt(1, [id]); e.army = 0; this.saved = true; c.ids = c.ids.filter(q => q !== id); break }
    }
  }
  private defect(n: number, halls?: string): void {
    const { sim } = this, mine = [...sim.entities.values()].filter(e => e.army === 1), units = mine.filter(e => DEFS[e.def].kind === 'unit' && DEFS[e.def].weapon).slice(0, n)
    for (const e of [...units, ...mine.filter(e => DEFS[e.def].id === halls)]) e.army = 0
    for (const a of [0, 1] as const) this.halt(a, [...sim.entities.values()].filter(e => e.army === a && DEFS[e.def].kind === 'unit' && !DEFS[e.def].traits.includes('harvest')).map(e => e.id))
  }
  private silence(): void {
    for (const e of this.sim.entities.values()) if (e.army === 0 && e.order !== 'attack') {
      const u = e as Inner; u.ready = Math.max(u.ready, this.sim.tick + 3)
      if (e.order === 'amove') this.go('move', 0, [e.id], u.tx, u.ty)
      else if (e.order === 'idle') this.sim.order({ kind: 'hold', player: this.player(0), army: 0, units: [e.id] }) // idle troops walk up to what they see
    }
  }
  /** The alarm goes off when one of ours stays in sight for two seconds: a guard needs a moment to believe his eyes. */
  private spot(): void {
    const { sim } = this; let seen = false
    for (const e of sim.entities.values()) if (e.army === 0 && !e.hidden && sim.sees(1, e.id)) { seen = true; break }
    this.glimpsed = seen ? this.glimpsed + 5 : 0
    if (this.glimpsed < 2 * TICK_RATE) return
    this.exposed = sim.tick; if (!this.mission.hush) return
    this.halt(0, [...sim.entities.values()].filter(e => e.army === 0 && e.order === 'hold').map(e => e.id))
    const guards = this.rounds.flatMap(c => c.ids); this.rounds = []; for (const id of guards) this.waves.add(id); this.march(guards)
  }
  /** Nobody of ours shoots at a runaway without being told to. */
  private spare(): void {
    const ids = this.runaways.flatMap(c => c.ids).filter(id => this.sim.entities.has(id))
    if (ids.length) for (const e of this.sim.entities.values()) if (e.army === 0 && e.order !== 'attack') { const u = e as Inner; u.ban = ids[0]; u.banUntil = this.sim.tick + 20 }
  }
  /** Each second is recorded; at the end of a loop everybody fades, then the last two recordings and a new squad set out. */
  private rewind(seconds: number): void {
    const { sim } = this, long = seconds * TICK_RATE, t = sim.tick % long
    if (this.told()) { // the truth is out: no more loops, but always somebody to walk away with it
      if (!this.squad.some(id => sim.entities.has(id))) this.squad = this.mission.loop!.squad.flatMap(g => this.put({ ...g, army: 0 }))
      return
    }
    if (t === 0 && sim.tick) {
      this.tapes = [...this.tapes, this.tape].slice(-2); this.tape = []; this.lap++
      for (const id of [...this.squad, ...this.ghosts.flatMap(g => g.ids)]) { const u = sim.entities.get(id) as Inner | undefined; if (u) { u.revenant = true; u.fades = 0 } }
      const again = () => this.mission.loop!.squad.flatMap(g => this.put({ ...g, army: 0 }))
      this.ghosts = this.tapes.map(tape => { const ids = again(); for (const id of ids) { const u = sim.entities.get(id) as Inner; u.revenant = true; u.fades = sim.tick + long + 40 } return { ids, tape } })
      this.squad = again()
    }
    if (t % TICK_RATE) return
    this.tape.push(this.squad.map(id => { const e = sim.entities.get(id); return e ? { x: e.x / FP, y: e.y / FP } : null }))
    for (const g of this.ghosts) { const step = g.tape[Math.min(t / TICK_RATE + 1, g.tape.length - 1)]; g.ids.forEach((id, i) => { const p = step?.[i]; const was = g.tape[t / TICK_RATE]?.[i]; if (p && sim.entities.has(id) && !(was && Math.hypot(was.x - p.x, was.y - p.y) < 8 && sim.entities.get(id)!.order === 'amove')) this.go('amove', 0, [id], p.x, p.y) }) }
  }
  /** Are all the goals before the `last` ones met? */
  private told(): boolean { const { goals, last } = this.mission; return goals.slice(0, goals.length - (last ?? 0)).every((g, i) => g.optional || this.met[i] >= 0) }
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
    if (g.kind === 'relics' && mission.loop) {
      const n = sim.map.relics.filter((q, k) => { if (sim.relicOwner[k] !== 0) return false; for (const e of sim.entities.values()) if (e.army === 0 && this.near(e, q, 4)) return true; return false }).length
      return keep(n, g.count)
    }
    if (mission.last && i >= mission.goals.length - mission.last && !this.told()) return { done: false, value: 0, max: 1 }
    if (g.kind === 'relics') { let n = 0; for (const o of sim.relicOwner) if (o === 0) n++; return { done: n >= g.count, value: Math.min(n, g.count), max: g.count } }
    // The road not taken: closed as soon as the other one is, for good.
    if (g.kind === 'reach' && mission.either && mission.goals.some((o, j) => j !== i && o.goal.kind === 'reach' && this.met[j] >= 0)) return { done: false, value: 0, max: 1, closed: true }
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
