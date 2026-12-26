// The opponent. It plays by the rules of a human: it reads only what its army sees (or remembers having seen)
// and acts only through sim.order. The printed map (terrain, starts) is known; salt, relics, wrecks and enemies must be found.
// Work is spread over ticks; everything is deterministic for a given seed. Distances are in cells unless noted.
import { CELL, FP, TICK_RATE } from './types.ts'
import type { AI, AILevel, Command, Def, Entity, Sim } from './types.ts'
import { D, DEFS } from './defs.ts'

type P = { x: number; y: number }
type Foe = P & { id: number; def: number; hp: number; seen: number; lost: boolean } // lost: no longer where we saw it
type Field = P & { spots: number[]; known: boolean; left: number }
type Squad = { units: number[]; kind: 'assault' | 'raid'; state: 'march' | 'fight' | 'retreat'; path: P[]; goal: P; target: number; since: number; start: number; quiet: number; leave?: number }
type Style = 'rusher' | 'economist' | 'raider'
type Role = 'scout' | 'loot' | 'relic' | 'squad' | 'escort' | 'stroll'
/** What each level may do. No level gets extra resources. */
type Skill = { pace: number; harvesters: number; salines: number; phares: number; firstAttack: number; mass: number; counter: number; caution: number; raids: boolean; focus: boolean; relics: number; idle: number; tech: number; party: number; most: number; rest: number; breath: number; cap: number; sites: number; settleAt: number; escort: number; visits: readonly (readonly [number, number])[] } // sites: Comptoirs it founds at most // settleAt: seconds before the first // escort: units that walk ahead of an Arche // cap: share of the player's army it never outgrows, 0 = no limit // rest: seconds between attacks // breath: seconds between two recruits // party: most units in the first attack, plus half as many each time

const SKILL: Record<AILevel, Skill> = {
  mousse: { pace: 4, harvesters: 3, salines: 1, phares: 1, firstAttack: Infinity, mass: 0.3, counter: 0, caution: 0, raids: false, focus: false, relics: 1, idle: 0.6, tech: Infinity, party: 4, most: 22, rest: 100, breath: 9, cap: 0.6, sites: 1, settleAt: 780, escort: 2, visits: Array.from({ length: 40 }, (_, i) => [600 + i * 150, Math.min(5, 3 + (i >> 1))] as const) },
  matelot: { pace: 4, harvesters: 3, salines: 1, phares: 2, firstAttack: 860, mass: 0.3, counter: 0.4, caution: 0, raids: false, focus: false, relics: 1, idle: 0.6, tech: 900, party: 4, most: 24, rest: 100, breath: 4, cap: 0, sites: 1, settleAt: 420, escort: 4, visits: [[120, 3], [210, 5], [320, 7], [450, 9]] },
  corsaire: { pace: 2, harvesters: 6, salines: 2, phares: 3, firstAttack: 310, mass: 1, counter: 0.6, caution: 0.55, raids: true, focus: false, relics: 2, idle: 0.08, tech: 260, party: 26, most: 90, rest: 50, breath: 0, cap: 0, sites: 2, settleAt: 300, escort: 6, visits: [] },
  amiral: { pace: 1, harvesters: 8, salines: 2, phares: 4, firstAttack: 150, mass: 1.1, counter: 1, caution: 0.75, raids: true, focus: true, relics: 4, idle: 0, tech: 220, party: 999, most: 110, rest: 25, breath: 0, cap: 0, sites: 3, settleAt: 240, escort: 8, visits: [] },
}
/** Buildings wanted in this order, before the free choices of midgame. Power is added when needed. */
const OPENING: Record<Style, string[]> = {
  rusher: ['condenseur', 'dortoir', 'saline', 'chantier'],
  raider: ['condenseur', 'saline', 'dortoir', 'chantier'],
  economist: ['condenseur', 'saline', 'dortoir', 'chantier', 'phare'],
}
const TASTE: Record<Style, Record<string, number>> = {
  rusher: { pelerin: 0.5, penitent: 0.6, brulesel: 0.3 },
  raider: { skiff: 0.7, goeland: 0.5, brulesel: 0.4, veuve: 0.4 },
  economist: { carene: 0.3, bombarde: 0.5, ossuaire: 0.5 },
}
/** First wave, in salt. Later ones grow. */
const MASS: Record<Style, number> = { rusher: 2200, raider: 4000, economist: 6000 }
/** What the army should look like, whatever the odds say on paper. */
const BIAS: Record<string, number> = { carene: 0.9, penitent: 0.2, corne: 1, goeland: 0.4, skiff: -0.4, bombarde: -0.2, brulesel: -0.1 }
const WORTH: Record<string, number> = { nef: 4, comptoir: 6, saline: 6, chantier: 5, condenseur: 4, dortoir: 4, forge: 5, reliquaire: 6, phare: 2 }
const FAST = new Set(['skiff', 'goeland', 'brulesel'])
const S = TICK_RATE, BLOCK = 4, LOOK = 8

const cell = (e: { x: number; y: number }): P => ({ x: e.x / (FP * CELL), y: e.y / (FP * CELL) })
const far = (a: P, b: P) => Math.sqrt((a.x - b.x) ** 2 + (a.y - b.y) ** 2)
const armed = (d: Def) => d.weapon !== undefined

/** Damage per second of one a against one b. */
function dps(a: Def, b: Def): number {
  const w = a.weapon
  if (!w || (b.air ? !w.air : !w.ground)) return 0
  return w.damage * (w.bonus[b.armor] ?? 1) / w.cooldown * (1 + (b.kind === 'unit' && b.armor === 'chair' ? w.splash / 80 : 0))
}
/** How well the same money spent on a does against b: 0 even, positive good. Lanchester's square law, bounded. */
function matchup(a: Def, b: Def): number {
  const mine = dps(a, b) * a.hp / (a.cost * a.cost), theirs = dps(b, a) * b.hp / (b.cost * b.cost)
  if (mine === 0) return -1.5
  const reach = ((a.weapon?.range ?? 0) - (b.weapon?.range ?? 0)) / 600
  return Math.max(-1.5, Math.min(1.5, (theirs === 0 ? 1 : Math.log(mine / theirs) / 2) + reach))
}

class Brain implements AI {
  readonly me: 0 | 1; readonly foe: 0 | 1; readonly skill: Skill; readonly style: Style
  private seed: number
  private sim!: Sim
  private ready = false
  // what we own, refreshed by look()
  private units: Entity[] = []; private buildings: Entity[] = []; private own = new Map<number, Entity>()
  private roles = new Map<number, Role>()
  private count: number[] = []
  // what we know of them
  private foes = new Map<number, Foe>(); private near: Entity[] = [] // near: seen right now
  private fields: Field[] = []; private saltSeen: number[] = []; private relicSeen: number[] = []; private wreckLeft: boolean[] = []
  private lookW = 0; private lookH = 0; private lookAt = new Int32Array(0) // last tick each block was in sight
  // plans
  private home: P = { x: 0, y: 0 }; private guess: P = { x: 0, y: 0 }; private rallyAt: P = { x: 0, y: 0 }
  private squads: Squad[] = []
  private scouts = new Map<number, { goal: P; until: number }>()
  private posts = new Map<number, number[]>() // relic index -> its garrison
  private looters = new Map<number, number>() // unit -> wreck index
  private orders = new Map<number, { key: string; at: number }>()
  private saving = 0; private recruited = -9999; private lastAttack = 0; private attacks = 0; visits = 0; yields = false; private tall = 0 /* most buildings it ever had */; private wide = 1 /* size of the map against the first ones we made: distances weigh less on a large one */; private span = 1 /* how far apart the two homes are: neighbours need more hands at the door */; private alarm = -9999; private nextBuild = 0; private idleUntil = 0
  // expansion
  private colony: { field: Field | null; at: P; since: number; gone: boolean } | null = null; private escort: number[] = []; private stay = 0; private nextColony = 0
  private strolls: { units: number[]; goal: P; until: number; stops: number }[] = []; private nextHut = 0
  private hoard = false /* saving for an Arche */; private income: number[] = [] /* salt mined, every ten seconds */; private works = new Map<number, Field>() /* harvester -> its field */; private shifted = 0
  private grave: { x: number; y: number; at: number }[] = []; private lastPos = new Map<number, P>()
  private siting: { def: number; spots: number[]; score: (cx: number, cy: number) => number; at: number; list: { cx: number; cy: number; v: number }[] } | null = null
  private badSpot = new Map<string, number>(); private rallied = new Set<number>(); private repairs = new Map<number, { hp: number; at: number }>()
  private gridW = 0; private gridH = 0; private grid = new Float64Array(0); private worn = new Float64Array(0)

  private firm: boolean
  /** firm: never gives up before the last building, for missions, where the story decides. */
  constructor(army: 0 | 1, level: AILevel, seed: number, firm = false) {
    this.firm = firm;     this.me = army; this.foe = army === 0 ? 1 : 0; this.skill = { ...SKILL[level] }; if (firm) { this.skill.sites = 0; if (level === 'mousse') this.skill.harvesters = 2 } // missions are written for the bases they start with: no Comptoir, no growing village, no strolls
    this.seed = (seed * 2654435761 + 12345) >>> 0
    const styles: Style[] = ['rusher', 'economist', 'raider']
    this.style = styles[((seed % 3) + 3) % 3]
  }
  private rnd(): number { // mulberry32
    let t = this.seed = (this.seed + 0x6d2b79f5) >>> 0
    t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }

  think(sim: Sim): void {
    this.sim = sim
    if (!this.ready) this.start()
    const t = sim.tick + this.me * 3, pace = this.skill.pace
    if (t % 10 === 0) this.look()
    if (this.siting) this.weigh()
    if (this.survey) this.scan()
    if (t % (20 * pace) === 5) this.build()
    if (t % (10 * pace) === 6) this.train()
    if (t % 20 === 7) this.defend()
    if (t % (10 * pace) === 8) this.lead()
    if (t % (40 * pace) === 9) this.muster()
    if (t % 40 === 11) this.explore()
    if (t % 60 === 13) this.outposts()
    if (t % 20 === 14) this.harvesters()
    if (t % 40 === 16) this.upkeep()
    if (t % 20 === 18) this.settlers()
    if (t % 20 === 19) this.stroll()
    if (t % (10 * pace) === 17) this.special()
  }

  // ---------------------------------------------------------------- orders
  private give(c: { kind: string } & Record<string, unknown>): void {
    this.sim.order({ player: this.sim.controllers[this.me][0] ?? this.me, army: this.me, ...c } as unknown as Command)
  }
  /** Sends units somewhere, skipping those already doing it. */
  private go(kind: 'move' | 'amove', ids: number[], to: P, again = 8): void {
    const x = Math.round(to.x * CELL), y = Math.round(to.y * CELL), key = kind + (x >> 6) + ',' + (y >> 6), now = this.sim.tick
    const todo = ids.filter(id => {
      const o = this.orders.get(id), e = this.own.get(id)
      if (!e) return false
      return !o || o.key !== key || (now - o.at > again * S && e.order === 'idle' && far(cell(e), to) > 6)
    })
    if (!todo.length) return
    for (const id of todo) this.orders.set(id, { key, at: now })
    this.give({ kind, units: todo, x, y })
  }
  private hit(ids: number[], target: number): void {
    const key = 'hit' + target, now = this.sim.tick
    const todo = ids.filter(id => { const o = this.orders.get(id), e = this.own.get(id); return e && (!o || o.key !== key || (now - o.at > 4 * S && e.order === 'idle')) })
    if (!todo.length) return
    for (const id of todo) this.orders.set(id, { key, at: now })
    this.give({ kind: 'attack', units: todo, target })
  }

  // ---------------------------------------------------------------- knowledge
  private start(): void {
    const { map } = this.sim
    this.ready = true; this.wide = Math.max(1, Math.hypot(map.w, map.h) / 130)
    this.lookW = Math.ceil(map.w / LOOK); this.lookH = Math.ceil(map.h / LOOK); this.lookAt = new Int32Array(this.lookW * this.lookH).fill(-99999)
    this.saltSeen = map.salt.map(() => -1); this.relicSeen = map.relics.map(() => -1); this.wreckLeft = map.wrecks.map(() => true)
    for (let i = 0; i < map.salt.length; i++) { // salt crystals close together make one field
      const s = map.salt[i], f = this.fields.find(f => f.spots.some(j => far(map.salt[j], s) < 5))
      if (f) f.spots.push(i); else this.fields.push({ x: 0, y: 0, spots: [i], known: false, left: 0 })
    }
    for (const f of this.fields) { f.x = f.spots.reduce((a, i) => a + map.salt[i].x + 0.5, 0) / f.spots.length; f.y = f.spots.reduce((a, i) => a + map.salt[i].y + 0.5, 0) / f.spots.length }
    this.gridW = Math.ceil(map.w / BLOCK); this.gridH = Math.ceil(map.h / BLOCK)
    this.grid = new Float64Array(this.gridW * this.gridH); this.worn = new Float64Array(this.grid.length)
    for (let y = 0; y < this.gridH; y++) for (let x = 0; x < this.gridW; x++) {
      let shut = 0, all = 0
      for (let j = 0; j < BLOCK; j++) for (let i = 0; i < BLOCK; i++) { all++; if (!this.walkable(x * BLOCK + i, y * BLOCK + j)) shut++ }
      this.grid[y * this.gridW + x] = shut === all ? Infinity : 1 + 8 * shut / all
    }
    this.look()
    const nef = this.buildings.find(b => b.def === D.nef) ?? this.buildings[0] ?? this.units[0]
    this.home = nef ? cell(nef) : map.starts[this.me] ?? { x: 0, y: 0 }
    if (this.skill.breath && map.starts.length > 1) { this.span = Math.min(1.5, (far(map.starts[0], map.starts[1]) / 58) ** 2); if (this.span < 0.7) this.skill.phares++
      if (!this.skill.cap && this.span === 1.5) { // Matelot, measured with tools/novice.mjs: fewer recruits where its parties are at the door at once, and on a middling road; more where the road is short or endless
        const road = far(map.starts[0], map.starts[1]); this.span = Math.hypot(map.w, map.h) < 150 ? 1.3 : road > 140 ? 1.1 : road < 105 ? 0.85 : 1
      } }
    this.guess = [...map.starts].sort((a, b) => far(b, this.home) - far(a, this.home))[0] ?? { x: map.w - this.home.x, y: map.h - this.home.y }
    this.rallyAt = this.towards(this.home, this.guess, 13)
  }
  private walkable(x: number, y: number): boolean {
    const c = this.sim.map.terrain[Math.floor(y)]?.[Math.floor(x)]
    return c === '.' || c === ','
  }
  /** Nearest walkable cell to a point. */
  /** The camp: open ground in front of the base, clear of the buildings, where the reserve waits in squads, one place each: men in front, machines behind. In a heap nobody could tell what is coming. */
  private camp: { spots: { p: P; big: boolean; id: number }[]; built: number; at: number } | null = null
  private survey: { at: number; best: { spots: { p: P; big: boolean; id: number }[]; mid: P } | null; record: number } | null = null // grounds still to be looked at
  private clearing(): (p: P, r: number) => boolean {
    const rects = this.buildings.map(b => this.rect(b)); return (p: P, r: number) => !rects.some(o => p.x > o.x0 - r && p.x < o.x0 + o.w + r && p.y > o.y0 - r && p.y < o.y0 + o.h + r) && [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]].every(([x, y]) => this.walkable(p.x + x, p.y + y))
  }
  private pitch(): void {
    if (this.survey) return
    if (this.camp) { // a new building may have risen on some places: only those are lost
      const clear = this.clearing(); this.camp.spots = this.camp.spots.filter(s => clear(s.p, s.big ? 1.6 : 0.8)); this.camp.built = this.buildings.length; if (this.camp.spots.length > 45) return
    }
    this.survey = { at: 0, best: null, record: 0 }
  }
  /** Looks at two grounds a tick, then takes the best. */
  private scan(): void {
    const s = this.survey!, clear = this.clearing(), salt = this.sim.map.salt, main = Math.atan2(this.guess.y - this.home.y, this.guess.x - this.home.x), turns = [0, 0.35, -0.35, 0.7, -0.7, 1.05, -1.05], end = Math.min(35, s.at + 2)
    for (; s.at < end; s.at++) {
      const d = 14 + 3 * Math.floor(s.at / 7), turn = turns[s.at % 7]
      const fx = Math.cos(main + turn), fy = Math.sin(main + turn), mid = { x: this.home.x + fx * d, y: this.home.y + fy * d }, spots: { p: P; big: boolean; id: number }[] = []
      if (!this.walkable(mid.x, mid.y)) continue
      const add = (deep: number, side: number, big: boolean) => {
        const p = { x: mid.x + fx * deep - fy * side, y: mid.y + fy * deep + fx * side }; if (!clear(p, big ? 1.6 : 0.8) || salt.some(s => far(s, p) < 2.5)) return
        for (let k = 0.2; k < 1; k += 0.2) if (!this.walkable(mid.x + (p.x - mid.x) * k, mid.y + (p.y - mid.y) * k)) return // the other side of a wall
        spots.push({ p, big, id: -1 })
      }
      // Squads of ten with a lane between them, from the middle outwards; then two or three ranks of machines
      for (const row of [0, 1]) for (const squad of [0, -1, 1, -2, 2]) for (let j = 0; j < 2; j++) for (let i = 0; i < 5; i++) add(6 - row * 4.2 - j * 1.6, squad * 9.4 + (i - 2) * 1.6, false)
      for (const row of [0, 1, 2]) for (const col of [0, -1, 1, -2, 2, -3, 3, -4, 4]) add(-3.2 - row * 3.8, col * 3.7, true)
      const v = Math.min(70, spots.filter(s => !s.big).length) + 2.4 * Math.min(22, spots.filter(s => s.big).length) - d * 0.8 - Math.abs(turn) * 12
      if (!s.best || v > s.record) { s.record = v; s.best = { spots, mid } }
    }
    if (s.at < 35) return
    const best = s.best; this.survey = null; this.camp = { spots: best?.spots ?? [], built: this.buildings.length, at: this.sim.tick }; if (best) { this.rallyAt = this.open(best.mid); this.rallied.clear() }
  }
  /** Sends the reserve to its places, a few units at a time. */
  private settle(): void {
    const now = this.sim.tick
    if (!this.camp || this.camp.built !== this.buildings.length && now > this.camp.at + 10 * S) this.pitch()
    if (!this.camp) return
    const spots = this.camp.spots, idle = this.reserve, here = new Set(idle), placed = new Set<number>(); let n = 0
    for (const s of spots) if (s.id >= 0) { if (here.has(s.id)) placed.add(s.id); else s.id = -1 }
    for (const id of idle) {
      if (placed.has(id)) continue
      const big = DEFS[this.own.get(id)!.def].radius >= 40, s = spots.find(q => q.id < 0 && q.big === big) ?? spots.find(q => q.id < 0 && q.big)
      if (s) { s.id = id; if (++n >= 8) break } else if (now % 100 < 20 && far(cell(this.own.get(id)!), this.rallyAt) > 9) this.go('amove', [id], this.rallyAt)
    }
    for (const s of spots) if (s.id >= 0) this.go('amove', [s.id], s.p)
  }
  private open(p: P): P {
    const { w, h } = this.sim.map, x = Math.max(1, Math.min(w - 2, p.x)), y = Math.max(1, Math.min(h - 2, p.y))
    for (let r = 0; r < 12; r++) for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++)
      if (Math.max(Math.abs(i), Math.abs(j)) === r && this.walkable(x + i, y + j) && this.walkable(x + i + 1, y + j) && this.walkable(x + i, y + j + 1)) return { x: Math.floor(x + i) + 0.5, y: Math.floor(y + j) + 0.5 }
    return { x, y }
  }
  private towards(a: P, b: P, d: number): P {
    const l = far(a, b) || 1
    return this.open({ x: a.x + (b.x - a.x) * d / l, y: a.y + (b.y - a.y) * d / l })
  }
  private lit(p: P): number { return this.sim.fog[this.me][Math.floor(p.y) * this.sim.map.w + Math.floor(p.x)] ?? 0 }

  private look(): void {
    const sim = this.sim, now = sim.tick, me = this.me
    this.units = []; this.buildings = []; this.near = []; this.own.clear(); this.count = DEFS.map(() => 0)
    for (const id of sim.entities.keys()) {
      if (!sim.sees(me, id)) continue
      const e = sim.entities.get(id)!
      if (e.army === me) {
        this.own.set(id, e); this.count[e.def]++
        if (DEFS[e.def].kind === 'unit') this.units.push(e); else this.buildings.push(e)
      } else if (e.army === this.foe) {
        this.near.push(e)
        this.foes.set(id, { id, def: e.def, ...cell(e), hp: e.hp, seen: now, lost: false })
      }
    }
    // buildings under the fog come from ghosts; a unit missing from a place we can see has left or died
    const ghosts = new Set<number>()
    for (const g of sim.ghosts(me)) if (g.army === this.foe) { ghosts.add(g.id); if (!this.foes.has(g.id)) this.foes.set(g.id, { id: g.id, def: g.def, ...cell(g), hp: DEFS[g.def].hp, seen: now, lost: false }) }
    for (const f of this.foes.values()) {
      if (f.seen === now) continue
      if (DEFS[f.def].kind === 'building') { if (!ghosts.has(f.id)) this.foes.delete(f.id) }
      else if (this.lit(f) === 2 && !f.lost) { if (now - f.seen <= 20) this.foes.delete(f.id); else f.lost = true }
      else if (now - f.seen > 150 * S) this.foes.delete(f.id)
    }
    const { map } = sim
    if (now % 20 < 10) {
      for (const f of this.fields) {
        f.left = 0
        for (const i of f.spots) { const l = this.lit(map.salt[i]); if (l) f.known = true; if (l === 2) this.saltSeen[i] = sim.saltLeft[i]; f.left += this.saltSeen[i] >= 0 ? this.saltSeen[i] : 0 }
      }
      map.relics.forEach((r, i) => { if (this.lit(r) === 2) this.relicSeen[i] = sim.relicOwner[i] })
      map.wrecks.forEach((r, i) => { if (this.lit(r) === 2) this.wreckLeft[i] = !sim.wreckTaken[i] })
      for (let y = 0; y < this.lookH; y++) for (let x = 0; x < this.lookW; x++) if (this.lit({ x: Math.min(map.w - 1, x * LOOK + LOOK / 2), y: Math.min(map.h - 1, y * LOOK + LOOK / 2) }) === 2) this.lookAt[y * this.lookW + x] = now
    }
    // our dead, for the Rejeu
    for (const [id, p] of this.lastPos) if (!this.own.has(id)) { this.grave.push({ ...p, at: now }); this.lastPos.delete(id); this.roles.delete(id); this.orders.delete(id); this.scouts.delete(id); this.looters.delete(id) }
    while (this.grave.length && now - this.grave[0].at > 60 * S) this.grave.shift()
    for (const u of this.units) this.lastPos.set(u.id, cell(u))
  }
  private worth(e: { def: number; hp: number }): number {
    const d = DEFS[e.def]
    if (!armed(d)) return 0
    return (d.kind === 'building' ? 900 : d.cost) * (0.3 + 0.7 * e.hp / d.hp)
  }
  private strength(ids: number[]): number { let s = 0; for (const id of ids) { const e = this.own.get(id); if (e) s += this.worth(e) } return s }
  /** Strength of what we know stands around a point. */
  private danger(p: P, r: number, maxAge = 45): number {
    let s = 0
    for (const f of this.foes.values()) if (!f.lost && far(f, p) < r && (DEFS[f.def].kind === 'building' || this.sim.tick - f.seen < maxAge * S)) s += this.worth(f)
    return s
  }
  private foeArmy(): number { let s = 0; for (const f of this.foes.values()) if (DEFS[f.def].kind === 'unit') s += this.worth(f); return s }
  /** The one thing Mousse knows without having seen it: how many soldiers the player has. It serves to stay weaker, never to strike. */
  private get theirs(): Entity[] { return [...this.sim.entities.values()].filter(e => e.army === this.foe && armed(DEFS[e.def]) && DEFS[e.def].kind === 'unit') }
  private has(id: string): number { return this.buildings.reduce((n, b) => n + (b.def === D[id] ? 1 : 0), 0) }
  /** A Nef, or a Comptoir in its stead: without either, nothing can be built any more. */
  private get seated(): boolean { return this.has('nef') + this.has('comptoir') > 0 }
  private get fighters(): Entity[] { return this.units.filter(u => armed(DEFS[u.def]) || DEFS[u.def].traits.includes('heal')) }
  private get reserve(): number[] { return this.fighters.filter(u => !this.roles.has(u.id)).map(u => u.id) }

  // ---------------------------------------------------------------- base
  private build(): void {
    const { sim, me } = this, p = sim.players[me], now = sim.tick, q = p.queues['Bâtiments']
    const done = q.find(i => i.ready)
    if (this.siting) return
    if (done) { this.site(done.def); return }
    if (q.length || now < this.nextBuild || !this.buildings.length) return
    const want = this.wish()
    this.saving = 0
    if (want < 0) return
    if (this.hoard && !['saline', 'condenseur', 'nef'].includes(DEFS[want].id)) return
    if (p.salt < DEFS[want].cost) { this.saving = DEFS[want].cost; return }
    this.give({ kind: 'train', def: want })
    this.nextBuild = now + Math.round(this.skill.idle * 15 * S * (0.5 + this.rnd()))
  }
  /** The next building, or -1. */
  private wish(): number {
    const { sim, me, skill } = this, p = sim.players[me], t = sim.tick / S
    const can = (id: string) => sim.locked(me, D[id]) === ''
    /** Add power first when the wish would drain it. */
    const powered = (id: string) => p.made - p.used + (DEFS[D[id]].power ?? 0) < 0 && can('condenseur') ? D.condenseur : D[id]
    if (!this.has('nef') && (p.salt >= DEFS[D.nef].cost && can('nef') || !this.seated)) return can('nef') && p.salt >= DEFS[D.nef].cost ? D.nef : -1 // a Comptoir keeps the rest going meanwhile
    const need: Record<string, number> = {}
    if (skill.cap && t > 1200 && this.has('saline')) return -1 // discouraged: what falls now stays down
    for (const id of OPENING[this.style]) {
      need[id] = (need[id] ?? 0) + 1
      if (this.has(id) < need[id]) return can(id) ? powered(id) : -1
    }
    if (p.used > p.made && can('condenseur')) return D.condenseur
    const phares = this.has('phare'), haulers = this.count[D.racleuse]
    const now = sim.tick, pressed = now - this.alarm < 60 * S
    if (pressed && phares < Math.min(2, skill.phares) && can('phare')) return powered('phare')
    if (haulers < Math.min(2, skill.harvesters)) return -1 // harvesters come before stones
    if (t > skill.tech * (this.style === 'rusher' ? 1.2 : 1) && !this.has('forge') && can('forge')) return powered('forge')
    const salines = this.has('saline')
    if (this.has('forge') && skill.caution && t > skill.tech * 1.6 && now - this.alarm > 10 * S && !this.has('reliquaire') && can('reliquaire')) return powered('reliquaire')
    if (salines < skill.salines + this.has('comptoir') && t > (this.style === 'economist' ? 200 : 300) && haulers >= salines * 2 && this.expansion()) return this.expand()
    if (phares < Math.min(skill.phares, 1 + Math.floor(t / 240)) + this.has('comptoir') && can('phare') && p.salt > 900) return powered('phare')
    if (p.salt > 3500 && this.has('chantier') < 2 && can('chantier')) return powered('chantier')
    if (p.salt > 3000 && this.has('dortoir') < 2 && can('dortoir')) return powered('dortoir')
    // The gentle levels have more salt than soldiers: their village grows, one harmless house at a time.
    if (skill.breath && !this.firm && p.salt > 2500 && now > Math.max(210 * S, this.nextHut)) {
      this.nextHut = now + (60 + this.rnd() * 50) * S; const beds = this.has('dortoir'), stills = this.has('condenseur')
      if (beds < 4 && beds <= stills && can('dortoir')) return powered('dortoir'); if (stills < 5 && can('condenseur')) return D.condenseur; if (beds < 4 && can('dortoir')) return powered('dortoir')
    }
    return -1
  }
  /** The best known field without a Saline of ours close by. */
  private expansion(): Field | null {
    let best: Field | null = null, top = Infinity
    for (const f of this.fields) {
      if (!f.known || f.left < 1500 || this.buildings.some(b => b.def === D.saline && far(cell(b), f) < 14)) continue
      if (this.skill.sites && !this.buildings.some(b => far(cell(b), f) < 19)) continue // too far for the building right: an Arche's business
      const v = far(f, this.home) + this.danger(f, 14) / 60 - f.left / 1000
      if (v < top && far(f, this.home) < far(f, this.guess) * 1.3) { top = v; best = f }
    }
    return best
  }
  private expand(): number {
    const f = this.expansion()!
    const close = Math.min(...this.buildings.map(b => far(cell(b), f)))
    if (close < 19) return this.sim.locked(this.me, D.saline) === '' ? D.saline : -1
    return this.sim.players[this.me].made - this.sim.players[this.me].used > 130 ? -1 : D.condenseur // a stepping stone; site() leans it towards the field
  }
  private rect(e: Entity) { const d = DEFS[e.def], c = cell(e), w = d.w ?? 1, h = d.h ?? 1; return { x0: Math.round(c.x - w / 2), y0: Math.round(c.y - h / 2), w, h } }
  private site(def: number): void {
    const { sim, me } = this, d = DEFS[def]
    let goal: P, veins: P[] = [], ideal: number, margin = 4 // cells between buildings: the widest machines need three
    const front = this.towards(this.home, this.guess, 11)
    if (d.id === 'saline') {
      ideal = 0; margin = 3
      const spare = this.fields.filter(f => f.known && f.left > 500 && !this.buildings.some(b => b.def === def && far(cell(b), f) < 14))
      const pool = spare.length ? spare : this.fields.filter(f => f.known)
      const reach = (f: Field) => this.has('saline') ? Math.min(...this.buildings.map(o => far(cell(o), f))) : far(this.home, f) - Math.min(4, f.left / 5000) // the first one serves the field at the door, whatever else was built
      goal = pool.sort((a, b) => reach(a) - reach(b))[0] ?? this.home
      veins = this.fields.includes(goal as Field) ? (goal as Field).spots.filter(i => this.saltSeen[i] !== 0).map(i => sim.map.salt[i]) : []
    } else if (d.id === 'phare') {
      // guard the building that lacks one most, on the enemy's side
      const guarded = this.buildings.filter(b => b.def === def).map(cell)
      const weak = this.buildings.filter(b => ['saline', 'nef', 'chantier', 'comptoir'].includes(DEFS[b.def].id)).map(cell).sort((a, b) => Math.min(99, ...guarded.map(g => far(g, b))) - Math.min(99, ...guarded.map(g => far(g, a))))[0] ?? this.home
      goal = this.towards(weak, this.guess, 6); ideal = 0; margin = 3
    } else if (d.id === 'chantier' || d.id === 'dortoir') { goal = front; ideal = 0 }
    else {
      const f = d.id === 'condenseur' && this.has('chantier') && !this.skill.sites && this.has('saline') < this.skill.salines && sim.players[me].made - sim.players[me].used > 15 ? this.expansion() : null
      goal = f ?? this.towards(this.home, this.guess, -10); ideal = f ? 5 : 2
    }
    const w = d.w!, h = d.h!, mw = sim.map.w, seen = new Set<number>(), spots: number[] = [], valid = sim.plot?.(me, def).at
    const rects = this.buildings.map(b => this.rect(b)), terrain = sim.map.terrain, wide = this.units.filter(u => DEFS[u.def].radius > 60).map(cell), out = d.id === 'saline' && this.has('saline') ? 12 : 6
    for (const b of rects) for (let cy = Math.max(1, b.y0 - h - out); cy <= Math.min(sim.map.h - h - 1, b.y0 + b.h + out); cy++) for (let cx = Math.max(1, b.x0 - w - out); cx <= Math.min(mw - w - 1, b.x0 + b.w + out); cx++) {
      const k = cy * mw + cx
      if (seen.has(k)) continue
      seen.add(k)
      if (valid ? !valid[k] : terrain[cy][cx] !== '.' || terrain[cy + h - 1][cx + w - 1] !== '.' || terrain[cy][cx + w - 1] !== '.' || terrain[cy + h - 1][cx] !== '.') continue
      if ((this.badSpot.get(def + ':' + k) ?? 0) <= sim.tick) spots.push(k)
    }
    const near = d.id === 'saline' ? [] : this.fields.filter(f => f.known && f.left > 0).flatMap(f => f.spots.map(i => sim.map.salt[i]))
    const score = (cx: number, cy: number) => {
      const mid = { x: cx + w / 2, y: cy + h / 2 }
      let v = Math.abs(far(mid, goal) - ideal) + this.rnd() * 1.5
      if (veins.length) { // the Saline stands as close to its crystals as a Racleuse can turn
        v = veins.reduce((n, s) => n + far(s, mid), 0) / veins.length
        for (const s of veins) if (s.x > cx - 2 && s.x < cx + w + 1 && s.y > cy - 2 && s.y < cy + h + 1) v += 1.5
        // a building in the way costs a detour on every trip
        for (let q = 0.2; q < 0.9; q += 0.2) { const x = mid.x + (goal.x - mid.x) * q, y = mid.y + (goal.y - mid.y) * q; if (rects.some(o => x > o.x0 - 1 && x < o.x0 + o.w + 1 && y > o.y0 - 1 && y < o.y0 + o.h + 1)) v += 2.5 }
      }
      for (const o of rects) if (cx < o.x0 + o.w + margin && cx + w > o.x0 - margin && cy < o.y0 + o.h + margin && cy + h > o.y0 - margin) v += 25
      if (near.some(s => far(s, mid) < 5 + w / 2)) v += 30
      const room = veins.length ? 0.5 : 2
      for (const u of wide) if (u.x > cx - room && u.x < cx + w + room && u.y > cy - room && u.y < cy + h + room) v += 25
      // leave a way round: rock three cells off would make a trap
      for (const [x, y] of [[cx - 3, cy - 3], [cx + w + 2, cy - 3], [cx - 3, cy + h + 2], [cx + w + 2, cy + h + 2], [mid.x, cy - 3], [mid.x, cy + h + 2], [cx - 3, mid.y], [cx + w + 2, mid.y]]) if (!this.walkable(x, y)) v += veins.length ? 1 : 3
      return v
    }
    this.siting = { def, spots, score, at: 0, list: [] }
  }
  /** Weighs some of the places for the building in hand, a few each tick, then puts it down. */
  private weigh(): void {
    const s = this.siting!, { sim, me } = this, mw = sim.map.w, end = Math.min(s.spots.length, s.at + 120)
    for (; s.at < end; s.at++) { const k = s.spots[s.at], cx = k % mw, cy = Math.floor(k / mw); s.list.push({ cx, cy, v: s.score(cx, cy) }) }
    if (s.at < s.spots.length) return
    this.siting = null; s.list.sort((a, b) => a.v - b.v || a.cy - b.cy || a.cx - b.cx)
    for (const p of s.list.slice(0, 150)) if (sim.canPlace(me, s.def, p.cx, p.cy)) {
      this.badSpot.set(s.def + ':' + (p.cy * mw + p.cx), sim.tick + 10 * S) // if it is still in hand next time, try elsewhere
      this.give({ kind: 'place', def: s.def, cx: p.cx, cy: p.cy }); return
    }
    if (s.list.length && this.rnd() < 0.05) this.give({ kind: 'cancel', def: s.def })
  }

  // ---------------------------------------------------------------- production
  private train(): void {
    const { sim, me, skill } = this, p = sim.players[me], now = sim.tick
    if (now < this.idleUntil) return
    if (skill.idle && this.rnd() < skill.idle * 0.2) { this.idleUntil = now + Math.round(skill.idle * 12 * S); return }
    const seats = this.has('comptoir'), wanted = Math.min(skill.harvesters + seats * (skill.pace > 2 ? 1 : 2), Math.max(2, seats * 2 + this.has('saline') * (this.style === 'economist' ? 4 : 3) + (now > 420 * S ? 1 : 0)))
    const haulers = this.count[D.racleuse] + p.queues['Véhicules'].filter(i => i.def === D.racleuse).length
    const pressed = now - this.alarm < 15 * S
    for (const tab of ['Véhicules', 'Infanterie'] as const) {
      if (p.queues[tab].length > (p.salt > 2500 ? 1 : 0)) continue
      if (tab === 'Véhicules' && haulers < wanted && sim.locked(me, D.racleuse) === '' && this.fields.some(f => f.known && f.left > 0) && !(pressed && haulers > 0)) {
        if (p.salt >= DEFS[D.racleuse].cost) this.give({ kind: 'train', def: D.racleuse })
        continue
      }
      if (tab === 'Véhicules' && this.hoard && !pressed) { if (p.salt >= DEFS[D.arche].cost) { this.give({ kind: 'train', def: D.arche }); this.hoard = false } continue }
      if (this.fighters.length >= skill.most * (tab === 'Infanterie' ? 0.85 : 1)) continue
      if (skill.cap) { // always the smaller army, and one that melts away after a quarter of an hour, so that even a dreamer ends up winning
        if (tab === 'Véhicules' && this.fighters.filter(u => DEFS[u.def].armor === 'chair').length < 6) continue // visitors go on foot
        const money = (us: Entity[]) => us.reduce((n, u) => n + DEFS[u.def].cost, 0)
        if (money(this.fighters) > Math.max(now > 1500 * S ? 0 : 400, Math.min(skill.cap * money(this.theirs), 2200 - Math.max(0, now / S - 840) * 2))) continue
      }
      const rest = skill.breath * this.span * S * (1 + Math.max(0, now / S - 480) / 200); if (now - this.recruited < rest) continue // the beginner's enemy tires, so that no game drags on
      const def = this.pick(tab)
      if (def < 0) continue
      // money kept for the next building, unless the base is under attack; a trickle of infantry always passes
      const poor = this.fighters.length < 6 && DEFS[def].cost < 200
      const money = (kind: string) => this.fighters.reduce((n, u) => n + (DEFS[u.def].tab === kind ? DEFS[u.def].cost : 0), 0)
      const machines = tab === 'Infanterie' && this.has('chantier') > 0 && money('Infanterie') > 900 + money('Véhicules') * 0.6 // the crowd must not eat the machines' share
      const broke = this.saving > 0 && (!this.has('saline') || !this.seated) // without a Saline nothing else matters
      const keep = broke ? this.saving : pressed || poor ? 0 : this.saving + (tab === 'Infanterie' && haulers < wanted ? 500 : 0) + (machines ? 500 : 0) + (this.hoard ? DEFS[D.arche].cost : 0)
      if (p.salt >= DEFS[def].cost + keep) { this.give({ kind: 'train', def }); this.recruited = skill.cap ? now : Math.max(this.recruited + rest, now - 10 * skill.pace) } // it looks only every two seconds: what it waited too long counts for the next one
    }
  }
  /** The unit that best answers what we have seen, with some variety. */
  private pick(tab: Def['tab']): number {
    const { sim, me, skill } = this, mix = DEFS.map(() => 0)
    let total = 0
    for (const f of this.foes.values()) { const d = DEFS[f.def]; if (armed(d) && d.kind === 'unit') { mix[f.def] += d.cost; total += d.cost } }
    const prior: [string, number][] = [['pelerin', 0.35], ['harponneur', 0.2], ['carene', 0.25], ['skiff', 0.1], ['brulesel', 0.1]]
    const faith = 900 / (900 + total * skill.counter) // how much we still guess
    const share = (id: number) => (total ? mix[id] / total * (1 - faith) : 0)
    let phares = 0; for (const f of this.foes.values()) if (f.def === D.phare) phares++
    const army = this.fighters, spent = Math.max(600, army.reduce((s, u) => s + DEFS[u.def].cost, 0)), foot = army.filter(u => DEFS[u.def].armor === 'chair').length
    let best = -1, top = -Infinity
    DEFS.forEach((d, id) => {
      if (d.tab !== tab || d.traits.includes('harvest') || d.traits.includes('settle') || sim.locked(me, id) !== '') return
      let v = 0
      if (d.traits.includes('heal')) v = foot > 6 && this.count[id] < foot / 14 ? 1.2 : -9
      else {
        for (const [e, w] of prior) v += matchup(d, DEFS[D[e]]) * w * faith
        for (let e = 0; e < DEFS.length; e++) if (mix[e]) v += matchup(d, DEFS[e]) * share(e)
        const siege = dps(d, DEFS[D.phare]) / d.cost * 40
        v += Math.min(0.8, siege * (0.4 + 0.2 * phares)) + (d.traits.includes('siege') && phares ? 0.4 : 0)
      }
      v += (TASTE[this.style][d.id] ?? 0) + (BIAS[d.id] ?? 0) - 2.2 * this.count[id] * d.cost / spent + this.rnd() * (0.5 + (1 - skill.counter))
      if (d.traits.includes('siege') && this.count[id] >= Math.max(2, army.length / 9)) v -= 3 // helpless against aircraft and at close quarters: a few behind the others, never a crowd
      if (d.id === 'ossuaire') v += this.count[id] < 2 ? 3 : -3
      if (v > top) { top = v; best = id }
    })
    return best
  }

  // ---------------------------------------------------------------- war
  /** Finds a way over a coarse grid that avoids known towers and armies, and roads used before. */
  private route(from: P, to: P): P[] {
    const w = this.gridW, h = this.gridH, n = w * h, cost = new Float64Array(n), dist = new Float64Array(n).fill(Infinity), prev = new Int32Array(n).fill(-1), shut = new Uint8Array(n)
    const at = (p: P) => Math.max(0, Math.min(h - 1, Math.floor(p.y / BLOCK))) * w + Math.max(0, Math.min(w - 1, Math.floor(p.x / BLOCK)))
    const threats = [...this.foes.values()].filter(f => !f.lost && armed(DEFS[f.def]) && far(f, to) > 8)
    for (let i = 0; i < n; i++) cost[i] = this.grid[i] + this.worn[i]
    if (this.skill.caution) for (const f of threats) for (let j = -3; j <= 3; j++) for (let i = -3; i <= 3; i++) {
      const x = Math.floor(f.x / BLOCK) + i, y = Math.floor(f.y / BLOCK) + j
      if (x >= 0 && y >= 0 && x < w && y < h) cost[y * w + x] += this.worth(f) / 150 * this.skill.caution
    }
    const a = at(from), b = at(to), heap: [number, number][] = [[0, a]]
    dist[a] = 0
    while (heap.length) {
      const [, c] = heap[0], last = heap.pop()!
      if (heap.length) { heap[0] = last; for (let i = 0; ;) { let m = i; for (const k of [2 * i + 1, 2 * i + 2]) if (k < heap.length && heap[k][0] < heap[m][0]) m = k; if (m === i) break; [heap[i], heap[m]] = [heap[m], heap[i]]; i = m } }
      if (shut[c]) continue
      shut[c] = 1
      if (c === b) break
      const cx = c % w, cy = (c - cx) / w
      for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
        const x = cx + i, y = cy + j
        if ((!i && !j) || x < 0 || y < 0 || x >= w || y >= h) continue
        const k = y * w + x, step = dist[c] + (cost[k] === Infinity ? (k === b ? 1 : Infinity) : cost[k]) * (i && j ? 1.42 : 1)
        if (step >= dist[k]) continue
        dist[k] = step; prev[k] = c
        heap.push([step, k])
        for (let q = heap.length - 1; q > 0;) { const u = (q - 1) >> 1; if (heap[u][0] <= heap[q][0]) break; [heap[u], heap[q]] = [heap[q], heap[u]]; q = u }
      }
    }
    const way: number[] = []
    for (let c = b; c !== -1 && c !== a; c = prev[c]) way.push(c)
    for (let i = 0; i < n; i++) this.worn[i] *= 0.6
    for (const c of way) this.worn[c] += 1.5
    way.reverse()
    const out: P[] = []
    for (let i = 3; i < way.length - 2; i += 4) out.push(this.open({ x: (way[i] % w + 0.5) * BLOCK, y: (Math.floor(way[i] / w) + 0.5) * BLOCK }))
    out.push(this.open(to))
    return out
  }
  /** A weak and valuable place we know of, or a place to look for one. */
  private aim(kind: Squad['kind'], from: P): { p: P; id: number } {
    let best: Foe | null = null, top = -Infinity
    for (const f of this.foes.values()) {
      const d = DEFS[f.def], hauler = d.traits.includes('harvest'), ark = d.traits.includes('settle')
      if (f.lost || (d.kind === 'unit' && !(hauler && kind === 'raid') && !(ark && this.skill.raids))) continue
      let v = ark ? 13 : hauler ? 9 : WORTH[d.id] ?? 3
      if (kind === 'raid' && (d.id === 'saline' || d.id === 'comptoir')) v += 3
      if (this.skill.caution) v -= this.danger(f, 11) / (kind === 'raid' ? 250 : 450)
      v -= far(f, from) / (25 * this.wide)
      if (v > top) { top = v; best = f }
    }
    // a lighthouse of theirs is worth a visit too
    let relic: P | null = null
    this.sim.map.relics.forEach((r, i) => {
      if (this.relicSeen[i] !== this.foe) return
      const v = (kind === 'raid' ? 9 : 7 - 4 * this.attacks) - (this.skill.caution ? this.danger(r, 11) / 300 : 0) - far(r, from) / (25 * this.wide) // the first assaults open the way, the later ones go for the walls
      if (v > top) { top = v; relic = { x: r.x + 0.5, y: r.y + 1.5 } }
    })
    if (relic) return { p: relic, id: -1 }
    if (best) return { p: { x: best.x, y: best.y }, id: best.id }
    const lookedAt = this.lookAt[Math.floor(this.guess.y / LOOK) * this.lookW + Math.floor(this.guess.x / LOOK)]
    if (this.sim.tick - lookedAt > 120 * S) return { p: this.guess, id: -1 }
    return { p: this.dark(from), id: -1 }
  }
  /** The block of the map unseen for longest, with a taste for near ones. */
  private dark(from: P, taken: P[] = []): P {
    let best: P = this.guess, top = -Infinity
    for (let y = 0; y < this.lookH; y++) for (let x = 0; x < this.lookW; x++) {
      const p = { x: x * LOOK + LOOK / 2, y: y * LOOK + LOOK / 2 }
      if (!this.walkable(p.x, p.y) || taken.some(q => far(p, q) < 12)) continue
      const age = Math.min(240, (this.sim.tick - this.lookAt[y * this.lookW + x]) / S)
      const v = age - (far(p, from) * 1.5 + far(p, this.guess) * 0.4) / this.wide - this.danger(p, 11, 60) / 15 + this.rnd() * 25
      if (v > top) { top = v; best = p }
    }
    return best
  }
  private send(kind: Squad['kind'], ids: number[]): void {
    const now = this.sim.tick, c = this.centre(ids), t = this.aim(kind, c)
    for (const id of ids) this.roles.set(id, 'squad')
    this.squads.push({ units: ids, kind, state: 'march', path: this.route(c, t.p), goal: t.p, target: t.id, since: now, start: this.strength(ids), quiet: now })
  }
  /** Twice the army it knows of on the other side, and more destroyed than lost: time to finish, all together, or a game that is over would last ten minutes more. */
  private get winning() { const p = this.sim.players[this.me], all = this.strength(this.fighters.map(u => u.id)); return this.skill.caution > 0 && this.sim.tick > 420 * S && all > 4500 && all > this.foeArmy() * 1.4 && p.kills > p.losses }
  /** From a quarter of an hour on, the bold levels want an end: 0 at first, 1 five minutes later. They go all together, and turn back less and less. */
  private get haste(): number { return this.skill.caution && !this.firm ? Math.max(0, Math.min(1, (this.sim.tick / S - 780) / 300)) : 0 }
  /** Decides when to leave home, with whom. */
  private muster(): void {
    const { sim, skill } = this, now = sim.tick, t = now / S, home = this.reserve
    if (!home.length) return
    const visit = skill.visits[this.visits]
    if (skill.cap && visit && t > visit[0] && this.theirs.length * skill.cap < 2) return // nobody to receive them: they would rather wait
    if (visit && t > visit[0]) { // a small party on foot, announced by its master: straight to our enemy's door
      const cost = (id: number) => DEFS[this.own.get(id)!.def].cost, foot = home.filter(id => { const d = DEFS[this.own.get(id)!.def]; return armed(d) && (!skill.cap || d.armor === 'chair') }).sort((a, b) => cost(a) - cost(b) || a - b).slice(0, skill.cap ? Math.min(visit[1], Math.floor(this.theirs.length * skill.cap)) : visit[1])
      if (foot.length < Math.min(skill.cap ? 2 : 3, visit[1])) return
      this.visits++; for (const id of foot) this.roles.set(id, 'squad')
      const c = this.centre(foot), prey = !skill.cap && this.visits % 2 === 0 ? [...this.foes.values()].filter(f => !f.lost && (f.def === D.racleuse || f.def === D.saline)).sort((a, b) => far(a, c) - far(b, c))[0] : undefined, to = prey ? { x: prey.x, y: prey.y } : this.guess // Matelot: every other party is after the harvesters it has seen
      this.squads.push({ units: foot, kind: prey ? 'raid' : 'assault', state: 'march', path: this.route(c, to), goal: to, target: prey?.id ?? -1, since: now, start: this.strength(foot), quiet: now }); return
    }
    if (now - this.alarm < 8 * S && this.buildings.length) return
    const force = this.strength(home)
    if (skill.raids && t > skill.firstAttack * 0.8 && !this.squads.some(s => s.kind === 'raid')) {
      const fast = home.filter(id => FAST.has(DEFS[this.own.get(id)!.def].id))
      if (this.strength(fast) > (this.style === 'raider' ? 750 : 1300) && fast.length > 2) { this.send('raid', fast); return }
    }
    // An Arche on the road is a gift: whoever is quick goes after it.
    if (skill.raids && !this.squads.some(s => s.target >= 0 && this.foes.get(s.target)?.def === D.arche)) {
      const ark = [...this.foes.values()].find(f => f.def === D.arche && !f.lost && now - f.seen < 20 * S), c = this.centre(home)
      if (ark && far(ark, c) < 70) {
        const team = [...home].sort((a, b) => DEFS[this.own.get(b)!.def].speed - DEFS[this.own.get(a)!.def].speed || a - b).slice(0, 8), force = this.strength(team)
        if (force > 600 && force > this.danger(ark, 10, 20) * 0.8) { for (const id of team) this.roles.set(id, 'squad'); this.squads.push({ units: team, kind: 'raid', state: 'march', path: this.route(this.centre(team), ark), goal: { x: ark.x, y: ark.y }, target: ark.id, since: now, start: force, quiet: now }); return }
      }
    }
    if (t < skill.firstAttack * (this.style === 'rusher' ? 0.8 : this.style === 'economist' ? 1.4 : 1)) return
    if (this.squads.some(s => s.kind === 'assault' && s.state !== 'retreat')) { // reinforce in groups, not one by one
      const s = this.squads.find(s => s.kind === 'assault' && s.state !== 'retreat')!
      if (force > s.start * 0.4 && s.state === 'fight') { const c = this.centre(s.units); this.squads.push({ units: home, kind: 'assault', state: 'march', path: this.route(this.centre(home), c), goal: s.goal, target: s.target, since: now, start: force, quiet: now }); for (const id of home) this.roles.set(id, 'squad') }
      else if ((this.haste > 0 || this.winning) && force > 5000 && now - this.lastAttack > 35 * S) { this.send('assault', home); this.lastAttack = now } // late in the war nobody waits for the first wave to be over
      return
    }
    if (this.attacks && !this.winning && now - this.lastAttack < skill.rest * S) return
    const need = MASS[this.style] * skill.mass * (1 + 0.4 * Math.min(4, this.attacks)), known = this.foeArmy(), all = this.winning || this.haste > 0 && force > 7000 || skill.caution > 0 && sim.players[this.me].salt > 5000 && force > 9000 // what is lost can be paid for: everybody goes
    const bored = (now - this.lastAttack) / S > 260 && force > need * 0.5
    const rich = sim.players[this.me].salt > 4000 && force > need * 0.6
    if ((force > need && force > known * (skill.caution ? 1.1 : 0)) || (bored && force > known * 0.7) || rich || (all && force > 3000) || !this.buildings.length) {
      // keep a small guard at home
      const guard = this.buildings.length && force > 2500 ? home.slice(-Math.ceil(home.length * 0.12)) : []
      this.send('assault', this.mixed(home.filter(id => !guard.includes(id)), all ? 999 : skill.party + (this.attacks * skill.party >> 1)))
      this.lastAttack = now; this.attacks++
    }
  }
  /** n units at most, machines and crowd in equal parts. */
  private mixed(ids: number[], n: number): number[] {
    if (ids.length <= n) return ids
    const cost = (id: number) => DEFS[this.own.get(id)!.def].cost, sorted = [...ids].sort((a, b) => cost(b) - cost(a) || a - b)
    return [...sorted.slice(0, n >> 1), ...sorted.slice(sorted.length - (n - (n >> 1)))]
  }
  private centre(ids: number[]): P {
    const ps = ids.map(id => this.own.get(id)).filter(e => e !== undefined).map(cell)
    if (!ps.length) return this.home
    const mid = (v: number[]) => v.sort((a, b) => a - b)[v.length >> 1]
    return { x: mid(ps.map(p => p.x)), y: mid(ps.map(p => p.y)) }
  }
  private lead(): void {
    const { sim, skill } = this, now = sim.tick
    for (const s of this.squads) {
      s.units = s.units.filter(id => this.own.has(id) && this.roles.get(id) === 'squad')
      if (!s.units.length) continue
      const c = this.centre(s.units), ours = this.strength(s.units)
      const around = this.near.filter(e => far(cell(e), c) < 13), theirs = around.reduce((v, e) => v + this.worth(e), 0)
      if (skill.cap && s.state !== 'retreat') { // Mousse: after half a minute at the player's door they go home, whatever they have or have not done
        if (!s.leave && this.near.some(e => DEFS[e.def].kind === 'building' && far(cell(e), c) < 10)) s.leave = now + 30 * S
        if (s.leave && now > s.leave) { s.state = 'retreat'; s.since = now }
      }
      if (s.state === 'retreat') {
        const safe = this.buildings.length ? this.rallyAt : this.home
        this.go('move', s.units, safe)
        if (far(c, safe) < 9 || now - s.since > 70 * S) { for (const id of s.units) { this.roles.delete(id); this.orders.delete(id) } s.units = [] }
        continue
      }
      if (skill.caution && this.buildings.length && theirs > 0 && (ours < theirs * skill.caution * (1 - 0.6 * this.haste) || (ours < s.start * 0.3 * (1 - this.haste) && ours < theirs))) { s.state = 'retreat'; s.since = now; continue }
      const guns = around.filter(e => armed(DEFS[e.def]))
      if (guns.length) s.quiet = now
      if (s.state === 'march') {
        const next = s.path[0]
        if (!next) { s.state = 'fight'; s.since = now; continue }
        const tight = skill.caution > 0 && s.kind === 'assault' && s.path.length === 2, there = s.units.filter(id => far(cell(this.own.get(id)!), next) < (tight ? 5 + Math.sqrt(s.units.length) * 0.8 : 6 + Math.sqrt(s.units.length))).length // before the last stretch the quick wait for the slow: a column that arrives in pieces dies in pieces
        if (guns.length && theirs > ours * 0.15 && s.kind === 'assault') { this.fight(s, c, around, guns); s.since = now }
        else if (there >= s.units.length * (tight ? 0.85 : 0.6) || now - s.since > 40 * S) { s.path.shift(); s.since = now; if (s.path[0]) this.go('amove', s.units, s.path[0]) }
        else this.go(s.kind === 'raid' ? 'move' : 'amove', s.units, next)
      } else this.fight(s, c, around, guns)
    }
    this.squads = this.squads.filter(s => s.units.length)
  }
  private fight(s: Squad, c: P, around: Entity[], guns: Entity[]): void {
    const now = this.sim.tick
    if (s.kind === 'raid') { // harvesters first, then whatever is soft
      const prey = around.filter(e => DEFS[e.def].traits.includes('harvest') || [D.arche, D.comptoir, D.saline, D.condenseur].includes(e.def)).sort((a, b) => (b.def === D.arche ? 1 : 0) - (a.def === D.arche ? 1 : 0) || (DEFS[b.def].kind === 'unit' ? 1 : 0) - (DEFS[a.def].kind === 'unit' ? 1 : 0) || a.id - b.id)[0]
      if (prey) { this.hit(s.units, prey.id); return }
    }
    if (guns.length) {
      if (this.skill.focus) this.focus(s.units, guns)
      else this.go('amove', s.units, cell(this.closest(guns, c)), 2)
      return
    }
    const soft = around.filter(e => e.army === this.foe)
    if (soft.length) { this.hit(s.units, this.closest(soft, c).id); return }
    const post = this.sim.map.relics.findIndex(r => far(r, s.goal) < 3)
    if (post >= 0 && far(c, s.goal) < 7) { // stand there until the light is ours, then leave a garrison
      if (this.relicSeen[post] !== this.me && now - s.since < 15 * S) { this.go('amove', s.units, s.goal, 3); return }
      const foot = s.units.filter(id => DEFS[this.own.get(id)!.def].armor === 'chair').slice(0, 3)
      if (this.relicSeen[post] === this.me && !this.posts.has(post) && foot.length && foot.length < s.units.length) { this.posts.set(post, foot); for (const id of foot) this.roles.set(id, 'relic') }
    }
    // nothing here: next target
    if (now - s.since > 6 * S || far(c, s.goal) < 7) {
      const t = this.aim(s.kind, c)
      s.goal = t.p; s.target = t.id; s.since = now
      if (far(c, t.p) > 22) { s.path = this.route(c, t.p); s.state = 'march' } else this.go('amove', s.units, this.open(t.p), 3)
    }
  }
  /** The gentle levels: soldiers go for a walk in pairs from house to house, stop, look around, and take turns. Never outside the base; an alarm ends it. */
  private stroll(): void {
    const { skill } = this, now = this.sim.tick; if (!skill.breath || this.firm) return
    const free = (w: { units: number[] }) => { for (const id of w.units) if (this.roles.get(id) === 'stroll') { this.roles.delete(id); this.orders.delete(id) } }
    for (const w of this.strolls) w.units = w.units.filter(id => this.own.has(id) && this.roles.get(id) === 'stroll')
    if (now - this.alarm < 12 * S || !this.buildings.length || this.yields) { for (const w of this.strolls) free(w); this.strolls = []; return }
    const next = (from: P): P => { const near = this.buildings.filter(b => far(cell(b), this.home) < 22), b = near[Math.floor(this.rnd() * near.length)], d = DEFS[b?.def ?? D.nef], c = b ? cell(b) : from, a = this.rnd() * 6.283; return this.open({ x: c.x + Math.cos(a) * (d.w! / 2 + 1.8), y: c.y + Math.sin(a) * (d.h! / 2 + 1.8) }) }
    this.strolls = this.strolls.filter(w => { if (w.units.length && w.stops > 0) return true; free(w); return false })
    const foot = this.reserve.filter(id => DEFS[this.own.get(id)!.def].armor === 'chair' && far(cell(this.own.get(id)!), this.home) < 26)
    if (this.strolls.length < Math.min(3, Math.floor((foot.length + this.strolls.length * 2) / 3)) && foot.length >= 2) { // whoever has stood longest: they take turns
      const pair = [foot.splice(Math.floor(this.rnd() * foot.length), 1)[0], foot.splice(Math.floor(this.rnd() * foot.length), 1)[0]]
      for (const id of pair) this.roles.set(id, 'stroll'); this.strolls.push({ units: pair, goal: next(this.home), until: now + 40 * S, stops: 5 })
    }
    for (const w of this.strolls) {
      if (far(this.centre(w.units), w.goal) < 2.5 && w.until > now + 9 * S) w.until = now + Math.round((3 + this.rnd() * 5) * S) // arrived: a look around
      if (now > w.until) { w.goal = next(this.home); w.until = now + 40 * S; w.stops-- }
      this.go('amove', w.units, w.goal, 6)
    }
  }
  private closest(list: Entity[], p: P): Entity { return list.reduce((a, b) => far(cell(b), p) < far(cell(a), p) ? b : a) }
  /** Each kind of unit shoots what it hurts most, within reach. */
  private focus(ids: number[], guns: Entity[]): void {
    const kinds = new Map<number, number[]>()
    for (const id of ids) { const d = this.own.get(id)!.def; kinds.set(d, [...kinds.get(d) ?? [], id]) }
    for (const [def, group] of kinds) {
      const d = DEFS[def], c = this.centre(group), reach = (d.weapon?.range ?? 0) / CELL + 2.5
      let best: Entity | null = null, top = 0
      for (const e of guns) {
        const b = DEFS[e.def], l = far(cell(e), c)
        if (l > reach) continue
        const v = dps(d, b) / (e.hp + 40) * b.cost / (1 + l / reach)
        if (v > top) { top = v; best = e }
      }
      if (best) this.hit(group, best.id); else this.go('amove', group, cell(this.closest(guns, c)), 2)
    }
  }
  private defend(): void {
    const { sim } = this, now = sim.tick
    const keep = [...this.buildings.map(b => ({ p: cell(b), r: 12 })), ...this.units.filter(u => u.def === D.racleuse).map(u => ({ p: cell(u), r: 8 }))]
    const threats = this.near.filter(e => armed(DEFS[e.def]) && DEFS[e.def].kind === 'unit' && keep.some(k => far(k.p, cell(e)) < k.r))
    if (!threats.length) {
      // the reserve waits at the rally point
      this.settle()
      return
    }
    this.alarm = now
    const force = threats.reduce((v, e) => v + this.worth(e), 0), home = this.reserve, c = this.centre(home)
    const at = this.closest(threats, home.length ? c : this.home)
    if (this.skill.caution && this.strength(home) < force * 1.2) for (const s of this.squads) { // call the army back if it can still help
      const d = far(this.centre(s.units), cell(at))
      if (s.kind === 'assault' && force > 600 && (s.state === 'march' && d < 60 || d < 25)) { for (const id of s.units) this.roles.delete(id); s.units = [] }
    }
    if (!home.length) return
    if (this.skill.focus && far(c, cell(at)) < 10) this.focus(home, threats)
    else this.go('amove', home, cell(at), 2)
  }

  // ---------------------------------------------------------------- errands
  private explore(): void {
    const { sim, skill } = this, now = sim.tick, wanted = skill.pace > 2 ? 1 : now < 200 * S ? 1 : 2
    if (this.scouts.size < wanted && now > 25 * S * skill.pace) {
      const free = this.fighters.filter(u => !this.roles.has(u.id)), rank = (u: Entity) => ({ skiff: 0, goeland: 1, pelerin: 2 })[DEFS[u.def].id] ?? 9
      const u = free.sort((a, b) => rank(a) - rank(b) || a.id - b.id)[0]
      if (u && rank(u) < 9 && (free.length > 3 || now < 120 * S)) { this.roles.set(u.id, 'scout'); this.scouts.set(u.id, { goal: this.dark(cell(u), [...this.scouts.values()].map(s => s.goal)), until: now + 60 * S * this.wide }) }
    }
    for (const [id, s] of this.scouts) {
      const u = this.own.get(id)
      if (!u) { this.scouts.delete(id); continue }
      const p = cell(u), threat = this.near.filter(e => armed(DEFS[e.def]) && far(cell(e), p) < (DEFS[e.def].weapon!.range / CELL) + 2)
      if (threat.length && skill.caution) { const e = cell(this.closest(threat, p)); this.go('move', [id], this.open({ x: p.x + (p.x - e.x) * 2 + (this.home.x - p.x) * 0.15, y: p.y + (p.y - e.y) * 2 + (this.home.y - p.y) * 0.15 })); s.until = now + 4 * S; continue }
      if (far(p, s.goal) < 5 || now > s.until) { s.goal = this.dark(p, [...this.scouts.values()].filter(o => o !== s).map(o => o.goal)); s.until = now + 60 * S * this.wide }
      this.go('move', [id], this.open(s.goal), 3)
    }
  }
  /** Squads of infantry take the relics; single ones search the wrecks. */
  private outposts(): void {
    const { sim, skill } = this, { map } = sim, now = sim.tick
    if (now < 60 * S * skill.pace) return
    for (const [i, ids] of this.posts) {
      const alive = ids.filter(id => this.own.has(id))
      if (!alive.length) { this.posts.delete(i); continue }
      this.posts.set(i, alive)
      const danger = this.danger(map.relics[i], 12, 5), hold = this.strength(alive)
      if (danger > hold * 2.5 && skill.caution) { for (const id of alive) this.roles.delete(id); this.posts.delete(i); continue }
      this.go('amove', alive, { x: map.relics[i].x + 0.5, y: map.relics[i].y + 1.5 }, 3)
    }
    const foot = this.reserve.filter(id => ['pelerin', 'harponneur'].includes(DEFS[this.own.get(id)!.def].id))
    const pull = now - this.alarm > 10 * S
    if (pull && this.posts.size < skill.relics && foot.length >= 4) {
      let best = -1, top = Infinity
      map.relics.forEach((r, i) => {
        if (this.posts.has(i) || !this.lit(r) || this.danger(r, 12, 30) > 500) return
        const v = far(r, this.home) + (this.relicSeen[i] === this.me ? 60 : 0)
        if (v < top) { top = v; best = i }
      })
      if (best >= 0) { const team = foot.splice(0, 3); for (const id of team) this.roles.set(id, 'relic'); this.posts.set(best, team) }
    }
    for (const [id, i] of this.looters) {
      if (!this.wreckLeft[i] || !this.own.has(id)) { this.looters.delete(id); this.roles.delete(id); continue }
      this.go('move', [id], { x: map.wrecks[i].x + 0.5, y: map.wrecks[i].y + 0.5 }, 3)
    }
    if (pull && foot.length && this.looters.size < 2) {
      let best = -1, top = Infinity
      map.wrecks.forEach((r, i) => { if (this.wreckLeft[i] && this.lit(r) && ![...this.looters.values()].includes(i) && this.danger(r, 10, 30) < 200 && far(r, this.home) < top) { top = far(r, this.home); best = i } })
      if (best >= 0) { this.roles.set(foot[0], 'loot'); this.looters.set(foot[0], best) }
    }
  }
  // ---------------------------------------------------------------- expansion
  /** Fields with a finished depot of ours beside them. */
  private get worked(): Field[] { const ds = this.buildings.filter(b => b.built >= 1000 && (b.def === D.saline || b.def === D.comptoir)).map(cell); return this.fields.filter(f => f.known && f.left > 300 && ds.some(d => far(d, f) < 14)) }
  /** Is it time to save for an Arche? When the salt at the door runs out, when less comes in, or when there is money to spare. */
  private restless(): boolean {
    const { sim, skill } = this, now = sim.tick, p = sim.players[this.me], l = this.income
    if (this.yields || this.colony || !this.buildings.length || this.has('comptoir') >= skill.sites || now < Math.max(skill.settleAt * S, this.nextColony) || now - this.alarm < 20 * S) return false
    if (this.count[D.arche] || p.queues['Véhicules'].some(i => i.def === D.arche) || sim.locked(this.me, D.arche) !== '' || !this.has('saline') || !this.frontier()) return false
    const left = this.worked.reduce((n, f) => n + f.left, 0), last = l.length > 6 ? l[l.length - 1] - l[l.length - 7] : Infinity; let best = 0
    for (let i = 6; i < l.length; i++) best = Math.max(best, l[i] - l[i - 6])
    return left < Math.max(1, this.count[D.racleuse]) * 750 * 5 || last < best * 0.45 || p.salt > 3500 || (skill.raids && now > skill.settleAt * 1.5 * S)
  }
  /** The field most worth a Comptoir: rich, near, quiet. */
  private frontier(): Field | null {
    const ours = this.buildings.filter(b => b.def === D.saline || b.def === D.comptoir).map(cell), theirs = [...this.foes.values()].filter(f => DEFS[f.def].kind === 'building'); let best: Field | null = null, top = Infinity
    for (const f of this.fields) {
      if (!f.known || f.left < 4000 || ours.some(b => far(b, f) < 14) || theirs.some(b => far(b, f) < 20) || far(f, this.home) > far(f, this.guess) * 1.2) continue
      const v = far(f, this.home) - f.left / 1500 + this.danger(f, 14, 90) / 40; if (v < top) { top = v; best = f }
    }
    return best
  }
  /** Room for a Comptoir beside a field, or around a point: its centre. */
  private berth(p: P, veins: P[]): P | null {
    const flat = veins.length ? this.sim.map.sites?.filter(s => far(s, p) < 24).sort((a, b) => far(a, p) - far(b, p))[0] : undefined // level ground made for a base: lean towards it, but stay near the salt
    const d = DEFS[D.comptoir], w = d.w!, h = d.h!; let best: P | null = null, top = Infinity
    for (let y = -13; y <= 13; y++) for (let x = -13; x <= 13; x++) {
      const cx = Math.round(p.x) + x, cy = Math.round(p.y) + y, mid = { x: cx + w / 2, y: cy + h / 2 }
      let v = veins.length ? veins.reduce((n, s) => n + far(s, mid), 0) / veins.length + (flat ? far(mid, flat) * 0.35 : far(mid, this.home) * 0.1) : far(mid, p)
      for (const s of veins) if (s.x > cx - 3 && s.x < cx + w + 2 && s.y > cy - 3 && s.y < cy + h + 2) v += 2
      if (v < top && this.sim.canPlace(this.me, D.comptoir, cx, cy)) { top = v; best = mid }
    }
    return best
  }
  private settlers(): void {
    const { sim, skill } = this, now = sim.tick, ark = this.units.find(u => u.def === D.arche)
    if (now % 200 < 20) { this.income.push(sim.players[this.me].mined); if (this.income.length > 60) this.income.shift() }
    this.escort = this.escort.filter(id => this.own.has(id) && this.roles.get(id) === 'escort')
    if (!ark) {
      if (this.colony) { // it became a Comptoir, or it is lost
        const at = this.colony.at, ok = this.buildings.some(b => b.def === D.comptoir && far(cell(b), at) < 10)
        this.colony = null; this.stay = ok ? now + 80 * S : 0; this.nextColony = now + (ok ? 100 : 120) * S * (skill.pace > 2 ? 2 : 1)
      }
      if (this.escort.length && now > this.stay) { for (const id of this.escort) { this.roles.delete(id); this.orders.delete(id) } this.escort = [] }
      this.hoard = skill.sites > 0 && this.restless(); return
    }
    this.hoard = false
    if (ark.unfold || this.yields) return
    const here = cell(ark)
    if (!this.buildings.length) { if (!ark.site) { const at = this.berth(here, []); if (at) this.give({ kind: 'settle', units: [ark.id], x: Math.round(at.x * CELL), y: Math.round(at.y * CELL) }) } return } // the last hope unfolds where it stands
    if (!this.colony) {
      if (now < this.nextColony) return
      const f = this.frontier(), at = f && this.berth(f, f.spots.filter(i => this.saltSeen[i] !== 0).map(i => sim.map.salt[i])); if (!f || !at) { this.nextColony = now + 15 * S; return }
      this.colony = { field: f, at, since: now, gone: false }
      const cost = (id: number) => DEFS[this.own.get(id)!.def].cost, team = this.reserve.filter(id => armed(DEFS[this.own.get(id)!.def])).sort((a, b) => cost(b) - cost(a) || a - b).slice(0, skill.escort)
      for (const id of team) { this.roles.set(id, 'escort'); this.escort.push(id) }
    }
    const c = this.colony, front = this.towards(c.at, this.guess, 5), guns = this.danger(here, 11, 3), force = this.strength(this.escort.filter(id => far(cell(this.own.get(id)!), here) < 14))
    if (this.escort.length) this.go('amove', this.escort, front, 4)
    if (skill.caution && guns > force * 1.3 + 100) { // ambushed: home, and somewhere else next time
      this.go('move', [ark.id], this.home); this.colony = null; this.nextColony = now + 25 * S; for (const id of this.escort) { this.roles.delete(id); this.orders.delete(id) } this.escort = []; return
    }
    // The escort walks ahead; the Arche follows once the road is open.
    if (!c.gone && this.escort.length && far(this.centre(this.escort), c.at) > Math.max(12, far(here, c.at) - 9) && now - c.since < 30 * S) return
    if (ark.site) return
    if (c.gone && now - c.since > 150 * S) { this.colony = null; return } // it never got there: think again
    if (!c.gone) { c.gone = true; c.since = now }
    this.orders.delete(ark.id); this.give({ kind: 'settle', units: [ark.id], x: Math.round(c.at.x * CELL), y: Math.round(c.at.y * CELL) })
  }
  /** Spreads the harvesters over the fields we work: one each few seconds. */
  private share(): void {
    const { sim } = this, now = sim.tick, fields = this.worked; if (fields.length < 2 && !this.works.size) return
    for (const [id, f] of this.works) if (!this.own.has(id) || !fields.includes(f)) this.works.delete(id)
    if (now - this.shifted < 4 * S || !fields.length) return
    const us = this.units.filter(u => u.def === D.racleuse), load = (f: Field, more = 0) => { let n = more; for (const o of this.works.values()) if (o === f) n++; return n / Math.min(9000, f.left) }
    const thin = [...fields].sort((a, b) => load(a, 1) - load(b, 1) || a.x - b.x)[0]
    let u = us.find(u => !this.works.has(u.id))
    if (u) { const near = [...fields].sort((a, b) => far(a, cell(u!)) - far(b, cell(u!)))[0]; if (load(near, 1) <= load(thin, 1) * 1.5) { this.works.set(u.id, near); if (u.order === 'harvest') return } } // already where it is needed
    else { const full = [...fields].sort((a, b) => load(b) - load(a) || a.x - b.x)[0]; if (full === thin || load(full) <= load(thin, 1) * 1.2) return; u = us.filter(o => this.works.get(o.id) === full && o.cargo === 0)[0]; if (!u) return }
    const f = this.works.get(u.id) && load(this.works.get(u.id)!) <= load(thin, 1) * 1.2 ? this.works.get(u.id)! : thin, live = f.spots.filter(i => this.saltSeen[i] > 0), s = sim.map.salt[live[u.id % live.length]]; if (!s) return
    this.works.set(u.id, f); this.shifted = now; this.orders.set(u.id, { key: 'salt', at: now }); this.give({ kind: 'harvest', units: [u.id], x: Math.round((s.x + 0.5) * CELL), y: Math.round((s.y + 0.5) * CELL) })
  }
  private harvesters(): void {
    const { sim, skill } = this, now = sim.tick; this.share()
    for (const u of this.units) {
      if (!DEFS[u.def].traits.includes('harvest')) continue
      const p = cell(u), o = this.orders.get(u.id)
      if (skill.caution && this.danger(p, 8, 2) > 0) { // run to the guns
        const refuge = this.buildings.filter(b => ['phare', 'nef', 'comptoir'].includes(DEFS[b.def].id)).map(cell).sort((a, b) => far(a, p) - far(b, p))[0]
        if (refuge && far(refuge, p) > 7) { this.go('move', [u.id], this.towards(refuge, p, 5)); continue }
      }
      if (u.order === 'harvest' || (o && now - o.at < 6 * S)) continue
      let best = -1, top = Infinity
      sim.map.salt.forEach((s, i) => { if (this.saltSeen[i] <= 0) return; const v = far(s, p) + this.danger(s, 10, 30) / 20; if (v < top) { top = v; best = i } })
      if (best < 0) continue
      const s = sim.map.salt[best]
      this.orders.set(u.id, { key: 'salt', at: now })
      this.give({ kind: 'harvest', units: [u.id], x: Math.round((s.x + 0.5) * CELL), y: Math.round((s.y + 0.5) * CELL) })
    }
  }
  private upkeep(): void {
    const now = this.sim.tick
    this.tall = Math.max(this.tall, this.buildings.length)
    if (this.skill.cap && this.buildings.length && (!this.seated || this.tall - this.buildings.length >= (now > 1500 * S ? 3 : 5))) this.yields = true // the Commodore gives up: nobody has to hunt his last shed
    // The others fight to the end of their army; but once it is gone and the base with it, they too know how to lose.
    if (!this.skill.cap && !this.firm && now > 480 * S && this.buildings.length && (!this.seated || this.tall - this.buildings.length >= 4) && this.strength(this.fighters.map(u => u.id)) < 1500 && this.sim.players[this.me].salt < 4000) this.yields = true
    if (this.skill.cap && now > 1500 * S && !this.yields) return // too tired to mend
    if (this.yields) { for (const b of this.buildings) this.give({ kind: 'sell', building: b.id }); for (const u of this.units) if (u.def === D.arche) this.give({ kind: 'sell', building: u.id }); return }
    if (this.buildings.length && !this.buildings.some(b => far(cell(b), this.home) < 8)) this.home = cell(this.buildings.find(b => b.def === D.nef || b.def === D.comptoir) ?? this.buildings[0]), this.rallyAt = this.towards(this.home, this.guess, 13)
    for (const b of this.buildings) {
      const d = DEFS[b.def], r = this.repairs.get(b.id)
      if (b.built >= 1000 && (d.id === 'dortoir' || d.id === 'chantier') && !this.rallied.has(b.id)) { this.rallied.add(b.id); this.give({ kind: 'rally', building: b.id, x: Math.round(this.rallyAt.x * CELL), y: Math.round(this.rallyAt.y * CELL) }) }
      if (b.built < 1000 || b.hp > d.hp * 0.7 || this.sim.players[this.me].salt < 200) { if (b.hp > d.hp * 0.95) this.repairs.delete(b.id); continue }
      // repair is a switch: press it once, and again only if the building stopped mending
      if (!r || (now - r.at > 12 * S && b.hp <= r.hp)) { this.repairs.set(b.id, { hp: b.hp, at: now }); this.give({ kind: 'repair', building: b.id }) }
      else if (now - r.at > 12 * S) this.repairs.set(b.id, { hp: b.hp, at: now })
    }
  }
  /** Siege engines anchor when they have a target; the Mask is used where our dead lie and the fight goes on. */
  private special(): void {
    const { sim, me } = this
    for (const u of this.units) {
      const d = DEFS[u.def]
      if (!d.traits.includes('siege') || !d.weapon) continue
      const p = cell(u), reach = d.weapon.range / CELL, min = (d.weapon.min ?? 0) / CELL
      const ds = this.near.filter(e => !DEFS[e.def].air).map(e => far(cell(e), p) - (DEFS[e.def].w ?? 0) / 2)
      const good = ds.some(l => l < reach - 0.5 && l > min), close = ds.some(l => l < min)
      if (good && !close !== u.deployed) this.give({ kind: 'deploy', units: [u.id] })
      else if (!good && u.deployed && !ds.some(l => l < reach + 3)) this.give({ kind: 'deploy', units: [u.id] })
    }
    if (sim.players[me].rejeu === 0 && this.grave.length >= (this.skill.pace > 2 ? 4 : 8)) {
      const guns = this.near.filter(e => armed(DEFS[e.def]))
      for (const g of [...this.grave].reverse()) if (guns.some(e => far(cell(e), g) < 10)) { this.give({ kind: 'rejeu', x: Math.round(g.x * CELL), y: Math.round(g.y * CELL) }); break }
    }
  }
}

export function createAI(army: 0 | 1, level: AILevel, seed: number, firm = false): AI { return new Brain(army, level, seed, firm) }
