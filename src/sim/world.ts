// The war itself: orders, economy, construction, combat, movement, fog. Deterministic, 20 steps per second, no rendering.
// Entity and Ghost x, y are in 1/FP px; everything else (commands, events, rally, spawn) is in px. An order given now is obeyed on the next step.
import { DEFS, D } from './defs.ts'
import { CELL, FP, TICK_RATE, type Army, type Command, type Def, type Entity, type Ghost, type Hull, type MapData, type Player, type Plot, type QueueItem, type Sim, type SimEvent } from './types.ts'
import { Body, angle, type Pack, type Task, type Way } from './body.ts'
import { Fog } from './fog.ts'
import { CAGE, FAR, Nav, STEP } from './path.ts'
import { Rng } from './rng.ts'
import { RULES as R } from './rules.ts'

type Side = 0 | 1
type Tab = keyof Player['queues']
interface Shell { due: number; x: number; y: number; target: Body; from: Body; army: Army; def: number; damage: number }
interface Fire { x: number; y: number; r: number; left: number; army: Army; def: number }
interface Spot { x: number; y: number; way: Way | null }
const TABS: Tab[] = ['Bâtiments', 'Infanterie', 'Véhicules']
const FINE = 100 // px, side of a square of the grid of infantry: more than the space two of them look at
const BIN = 380 // px, side of a bin of the neighbour grid: more than the space two of the largest want
const seconds = (s: number) => Math.max(1, Math.round(s * TICK_RATE))
const player = (salt: number): Player => ({ salt, made: 0, used: 0, queues: { 'Bâtiments': [], Infanterie: [], 'Véhicules': [] }, kills: 0, losses: 0, mined: 0, rejeu: -1, bounty: 0, repeat: [] })
const has = (d: Def, trait: string) => d.traits.includes(trait)
/** Buildings that take salt in. */
const depot = (b: Body) => b.d.id === 'saline' || b.d.id === 'comptoir'
/** Cells between two footprints, 0 or less if they touch. */
const apart = (b: { cx: number; cy: number; d: Def }, cx: number, cy: number, d: Def) => Math.max(b.cx - cx - d.w!, cx - b.cx - b.d.w!, b.cy - cy - d.h!, cy - b.cy - b.d.h!)
/** A harvester at work. */
const hauls = (u: Body) => u.order === 'harvest'
/** Place in the ranks: 0 armour in front, 1 the crowd, 2 those who shoot far or break fast, 3 those who must be protected. */
const post = (d: Def) => (!d.weapon || has(d, 'siege') || has(d, 'stealth') ? 3 : d.armor === 'lourd' ? 0 : d.weapon.range <= 260 ? 1 : 2)
const wide = (u: Body) => u.d.radius < 40 ? u.d.radius * 2.3 : u.room * 2.12 // px, its share of a rank
const finite = (...v: number[]) => v.every(Number.isFinite)

export class World implements Sim {
  readonly map: MapData
  tick = 0; winner: Army = -1; events: SimEvent[] = []
  readonly entities: ReadonlyMap<number, Entity>
  readonly players: [Player, Player]; readonly controllers: [number[], number[]] = [[0], [1]]
  readonly fog: [Uint8Array, Uint8Array]; readonly saltLeft: Int32Array; readonly relicOwner: Int8Array; readonly wreckTaken: Uint8Array
  readonly nav: Nav
  private bodies = new Map<number, Body>(); private units: Body[] = []; private halls: Body[] = []
  private fogs: [Fog, Fog]; private memory: [Map<number, Ghost>, Map<number, Ghost>] = [new Map(), new Map()]; private shown: [Ghost[], Ghost[]] = [[], []]
  private next = 1; private orders: Command[] = []; private rng: Rng
  private sought = -1; private pairs = new Int32Array(4096); fires: Fire[] = []; hulls: Hull[] = []; private shells: Shell[] = []; private fallen: [{ def: number; tick: number }[], { def: number; tick: number }[]] = [[], []]
  private sweep = -1 /* tick of the second look after a new building */; private had = [false, false]; private bare = [false, false] /* no building left */; private razed = [0, 0] /* buildings each army lost */; private low = [false, false]; private bell = [-9999, -9999]; private bellAt = [{ x: 0, y: 0 }, { x: 0, y: 0 }]
  private relicTimer: Int32Array; private relicClaim: Int8Array
  private heads: Int32Array; private links = new Int32Array(1024); private bw: number; private bh: number; private fw: number; private fh: number; private small: Int32Array; private chain = new Int32Array(1024); private hits: Body[] = []
  private reserved: Uint8Array // cells of relics: nothing is built there

  constructor(map: MapData, seed: number, setup: { salt?: [number, number]; bases?: [boolean, boolean] } = {}) {
    this.map = map; this.entities = this.bodies; this.rng = new Rng(seed)
    const s = setup.salt ?? [R.startSalt, R.startSalt]; this.players = [player(s[0]), player(s[1])]
    this.fogs = [new Fog(map.w, map.h), new Fog(map.w, map.h)]; this.fog = [this.fogs[0].cells, this.fogs[1].cells]
    this.saltLeft = Int32Array.from(map.salt, c => c.amount); this.relicOwner = new Int8Array(map.relics.length).fill(-1); this.wreckTaken = new Uint8Array(map.wrecks.length)
    this.relicTimer = new Int32Array(map.relics.length); this.relicClaim = new Int8Array(map.relics.length).fill(-1)
    this.nav = new Nav(map); this.bw = Math.ceil(map.w * CELL / BIN) + 1; this.bh = Math.ceil(map.h * CELL / BIN) + 1; this.heads = new Int32Array(this.bw * this.bh)
    this.fw = Math.ceil(map.w * CELL / FINE) + 1; this.fh = Math.ceil(map.h * CELL / FINE) + 1; this.small = new Int32Array(this.fw * this.fh)
    this.reserved = new Uint8Array(map.w * map.h); for (const p of map.relics) this.reserved[p.y * map.w + p.x] = 1
    for (const a of [0, 1] as const) if (setup.bases?.[a] ?? true) this.opening(a)
    for (const a of [0, 1] as const) this.look(a)
    this.power()
  }

  private opening(a: Side): void {
    const s = this.map.starts[a], o = this.map.starts[1 - a], X = s.x * CELL, Y = (s.y + 0.5) * CELL
    this.spawn(D.nef, a, X, Y)
    const sx = o.x > s.x ? 1 : -1, sy = o.y > s.y ? 1 : -1
    const put = (id: string, n: number, dx: number, dy: number) => { for (let k = 0; k < n; k++) this.spawn(D[id], a, X + sx * dx + (k % 4 - 1.5) * 64, Y + sy * (dy + Math.floor(k / 4) * 64)) }
    put('pelerin', 6, 60, 300); put('harponneur', 2, 330, 300); put('skiff', 1, 480, 160); put('racleuse', 1, 440, -40)
  }

  // ---- what the others may ask
  ghosts(army: Side): readonly Ghost[] { return this.shown[army] }
  sees(army: Side, id: number): boolean { const b = this.bodies.get(id); return !!b && this.spots(army, b) }
  private spots(army: Army, b: Body): boolean {
    if (b.army === army) return true
    if (b.hidden || army < 0) return false
    if (b.mobile && b.army >= 0 && this.bare[b.army] && has(b.d, 'settle')) return true // all that is left of an army cannot hide
    if (!b.mobile) return this.fogs[army as Side].rect(b.cx, b.cy, b.d.w!, b.d.h!)
    return this.fogs[army as Side].cells[Math.floor(b.y / (CELL * FP)) * this.map.w + Math.floor(b.x / (CELL * FP))] === 2
  }
  private stands(army: Army, def: number): boolean { for (const b of this.halls) if (b.army === army && b.def === def && b.built >= 1000 && !b.dead) return true; return false }
  /** The Nef, or a Comptoir in its stead. */
  private seated(army: Army): boolean { return this.stands(army, D.nef) || this.stands(army, D.comptoir) }
  locked(army: Side, def: number): string {
    const d = DEFS[def]
    if (!d || !d.tab) return 'Inconnu'
    if (d.kind === 'building' && def !== D.nef && !this.seated(army)) return `Il faut : ${DEFS[D.nef].name}`
    for (const n of d.needs) if (n === 'nef' ? !this.seated(army) : !this.stands(army, D[n])) return `Il faut : ${DEFS[D[n]].name}`
    return ''
  }
  canSettle(army: Side, cx: number, cy: number): boolean { return this.canPlace(army, D.comptoir, cx, cy) }
  settleRefusal(army: Side, cx: number, cy: number): string { return this.refusal(army, D.comptoir, cx, cy) }
  /** Footprints that must be kept clear: where our Arches are unfolding. */
  private sites(army: Army, but: Body | null = null): { cx: number; cy: number; d: Def }[] { const out: { cx: number; cy: number; d: Def }[] = []; for (const u of this.units) if (u.unfold && u !== but && u.army === army && !u.dead) out.push({ ...u.site!, d: DEFS[D.comptoir] }); return out }
  /** Buildings of the other side that this army knows of. */
  private foes(army: Side): { cx: number; cy: number; d: Def }[] {
    const out: { cx: number; cy: number; d: Def }[] = []; for (const g of this.memory[army].values()) if (g.army >= 0) { const d = DEFS[g.def]; out.push({ cx: Math.round(g.x / FP / CELL - d.w! / 2), cy: Math.round(g.y / FP / CELL - d.h! / 2), d }) } return out
  }
  /** Close enough to our own buildings; for a Comptoir, far enough from theirs. */
  private reaches(army: Side, def: number, cx: number, cy: number): boolean {
    const d = DEFS[def]; if (def === D.comptoir) return !this.foes(army).some(b => apart(b, cx, cy, d) < R.settleClear)
    return this.halls.some(b => b.army === army && !b.dead && apart(b, cx, cy, d) <= R.buildReach)
  }
  canPlace(army: Side, def: number, cx: number, cy: number, but: Body | null = null): boolean {
    const d = DEFS[def], { w, h, terrain } = this.map
    if (d?.kind !== 'building' || !Number.isInteger(cx) || !Number.isInteger(cy) || cx < 0 || cy < 0 || cx + d.w! > w || cy + d.h! > h) return false
    for (let y = cy; y < cy + d.h!; y++) for (let x = cx; x < cx + d.w!; x++) if (terrain[y][x] !== '.' || !this.fog[army][y * w + x] || this.nav.solid[0][y * w + x] || this.reserved[y * w + x]) return false
    for (let i = 0; i < this.saltLeft.length; i++) { const s = this.map.salt[i]; if (this.saltLeft[i] > 0 && s.x >= cx && s.x < cx + d.w! && s.y >= cy && s.y < cy + d.h!) return false }
    return !this.sites(army, but).some(s => apart(s, cx, cy, d) < 0) && this.reaches(army, def, cx, cy)
  }
  private plots = new Map<number, Plot>()
  /** Every valid place at once, for the ghost and the marks on the ground. Refreshed twice a second and after each new building. */
  plot(army: Side, def: number): Plot {
    const key = def * 2 + army, old = this.plots.get(key), d = DEFS[def], { w, h, terrain } = this.map, bw = d.w!, bh = d.h!
    if (old && old.base === this.nav.version && this.tick - old.tick < 10 && this.tick >= old.tick) return old
    const shut = new Uint8Array(w * h), sum = new Int32Array((w + 1) * (h + 1)), at = new Uint8Array(w * h), cells = new Uint8Array(w * h)
    this.saltLeft.forEach((n, i) => { const s = this.map.salt[i]; if (n > 0) shut[s.y * w + s.x] = 1 })
    for (const s of this.sites(army)) for (let j = 0; j < s.d.h!; j++) shut.fill(1, (s.cy + j) * w + s.cx, (s.cy + j) * w + s.cx + s.d.w!)
    for (let y = 0; y < h; y++) for (let x = 0, row = 0; x < w; x++) { const k = y * w + x; row += shut[k] || terrain[y][x] !== '.' || !this.fog[army][k] || this.nav.solid[0][k] || this.reserved[k] ? 1 : 0; sum[(y + 1) * (w + 1) + x + 1] = sum[y * (w + 1) + x + 1] + row }
    const full = (x: number, y: number) => sum[(y + bh) * (w + 1) + x + bw] - sum[y * (w + 1) + x + bw] - sum[(y + bh) * (w + 1) + x] + sum[y * (w + 1) + x]
    if (def === D.comptoir) { // anywhere but near the other side
      const foes = this.foes(army); for (let y = 0; y <= h - bh; y++) for (let x = 0; x <= w - bw; x++) if (!full(x, y) && !foes.some(b => apart(b, x, y, d) < R.settleClear)) { at[y * w + x] = 1; for (let j = y; j < y + bh; j++) cells.fill(1, j * w + x, j * w + x + bw) }
    } else for (const b of this.halls) if (b.army === army && !b.dead) for (let y = Math.max(0, b.cy - bh - R.buildReach); y <= Math.min(h - bh, b.cy + b.d.h! + R.buildReach); y++) for (let x = Math.max(0, b.cx - bw - R.buildReach); x <= Math.min(w - bw, b.cx + b.d.w! + R.buildReach); x++) {
      if (at[y * w + x] || full(x, y)) continue
      at[y * w + x] = 1; for (let j = y; j < y + bh; j++) cells.fill(1, j * w + x, j * w + x + bw)
    }
    const same = old && old.at.every((v, i) => v === at[i]), p = same ? { ...old, tick: this.tick, base: this.nav.version } : { at, cells, stamp: (old?.stamp ?? 0) + 1, tick: this.tick, base: this.nav.version }
    this.plots.set(key, p); return p
  }
  /** The valid place nearest to a wished one (top-left cell, fractions allowed), within `reach` cells. When it has to move, it rather leaves an alley to the neighbours. */
  nearest(army: Side, def: number, x: number, y: number, reach = 14): { cx: number; cy: number } | null {
    const { at } = this.plot(army, def), { w, h } = this.map, d = DEFS[def], x0 = Math.round(x), y0 = Math.round(y)
    if (at[y0 * w + x0] && x0 >= 0 && y0 >= 0 && x0 < w) return { cx: x0, cy: y0 }
    let best: { cx: number; cy: number } | null = null, record = Infinity
    for (let cy = Math.max(0, y0 - reach); cy <= Math.min(h - 1, y0 + reach); cy++) for (let cx = Math.max(0, x0 - reach); cx <= Math.min(w - 1, x0 + reach); cx++) if (at[cy * w + cx]) {
      let v = Math.sqrt((cx - x) ** 2 + (cy - y) ** 2); if (v >= record || v > reach) continue
      if (this.halls.some(b => cx <= b.cx + b.d.w! && cx + d.w! >= b.cx && cy <= b.cy + b.d.h! && cy + d.h! >= b.cy)) v += 1.1
      if (v < record) { record = v; best = { cx, cy } }
    }
    return best
  }
  refusal(army: Side, def: number, cx: number, cy: number): string {
    if (this.canPlace(army, def, cx, cy)) return ''
    const d = DEFS[def], { w, h, terrain, salt } = this.map, seen: Record<string, number> = {}, note = (s: string) => { seen[s] = (seen[s] ?? 0) + 1 }
    if (def !== D.comptoir && !this.reaches(army, def, cx, cy)) return `Trop loin : à ${R.buildReach} cases au plus d’un de tes bâtiments.`
    for (let y = cy; y < cy + d.h!; y++) for (let x = cx; x < cx + d.w!; x++) {
      const k = y * w + x
      if (x < 0 || y < 0 || x >= w || y >= h) note('Ici, la carte s’arrête.')
      else if (!this.fog[army][k]) note('Personne n’est encore allé voir ici : envoie d’abord une troupe.')
      else if (terrain[y][x] === '#') note('Il y a un rocher : il faut du sol plat.')
      else if (terrain[y][x] === '~') note('C’est de la saumure : ton bâtiment coulerait.')
      else if (this.sites(army).some(s => x >= s.cx && x < s.cx + s.d.w! && y >= s.cy && y < s.cy + s.d.h!)) note('Une Arche se déplie ici : on ne pousse pas.')
      else if (this.nav.solid[0][k]) note('Il y a déjà un bâtiment ici.')
      else if (this.reserved[k]) note('Il y a un vieux phare ici : place réservée.')
      else if (salt.some((s, i) => this.saltLeft[i] > 0 && s.x === x && s.y === y)) note('Il y a du sel ici : on ne bâtit pas sur l’argent.')
      else if (terrain[y][x] === ',') note('C’est un passage : il doit rester libre.')
    }
    return Object.entries(seen).sort((a, b) => b[1] - a[1])[0]?.[0] ?? (this.reaches(army, def, cx, cy) ? 'Pas la place ici.' : `Trop près d’eux : il faut ${R.settleClear} cases entre un Comptoir et leurs murs. Les voisins sont épouvantables.`)
  }
  order(c: Command): void { this.orders.push(c) }

  /** x, y in px: centre of the unit or of the footprint. Buildings are complete at once and snap to cells. */
  spawn(def: number, army: Army, x: number, y: number): number {
    const d = DEFS[def]
    if (!d || !finite(x, y)) return -1
    if (d.kind === 'building') return this.raise(def, army, Math.round(x / CELL - d.w! / 2), Math.round(y / CELL - d.h! / 2), 1000).id
    x = Math.min(this.map.w * CELL - 40, Math.max(40, x)); y = Math.min(this.map.h * CELL - 40, Math.max(40, y))
    const b = new Body(this.next++, def, d, army, x, y)
    if (!b.air && this.nav.clear[b.layer][this.nav.node(x, y)] < b.size) { const n = this.nav.snap(x, y, b.layer, b.size); if (n >= 0) { b.x = b.px = this.nav.nx(n) * FP; b.y = b.py = this.nav.ny(n) * FP } }
    b.campX = b.postX = b.x / FP; b.campY = b.postY = b.y / FP; b.facing = army === 1 ? 32768 : 0; b.hidden = has(d, 'stealth')
    if (has(d, 'harvest')) b.order = 'harvest'
    this.bodies.set(b.id, b); this.units.push(b)
    return b.id
  }
  private raise(def: number, army: Army, cx: number, cy: number, built: number): Body {
    const d = DEFS[def], b = new Body(this.next++, def, d, army, (cx + d.w! / 2) * CELL, (cy + d.h! / 2) * CELL)
    b.cx = cx; b.cy = cy; b.built = built; if (built < 1000) b.hp = Math.ceil(d.hp / 10)
    this.bodies.set(b.id, b); this.halls.push(b); this.nav.set(cx, cy, d.w!, d.h!, true, this.map.terrain)
    if (army >= 0) { this.had[army] = true; if (built >= 1000 && d.id === 'reliquaire') this.wake(army as Side) }
    return b
  }
  private wake(a: Side): void { if (this.players[a].rejeu < 0) this.players[a].rejeu = R.rejeuEvery }

  private emit(kind: SimEvent['kind'], b: { def: number; army: Army; id: number; x: number; y: number }, amount = 0, tx = 0, ty = 0, ticks = 0): void {
    this.events.push({ kind, def: b.def, army: b.army, id: b.id, x: b.x / FP, y: b.y / FP, tx, ty, ticks, amount })
  }

  // ---- one step
  step(): void {
    this.events = []; this.nav.begin(this.tick)
    this.bin()
    const now = this.orders; this.orders = []
    for (const c of now) this.obey(c)
    if (this.nav.settled) { this.free(); this.sweep = this.tick + 40 } else if (this.tick === this.sweep) this.free()
    this.nav.work()
    for (const u of this.units) { u.px = u.x; u.py = u.y; u.fx = u.fy = 0 }
    this.power(); this.produce(); this.keep()
    for (const u of this.units) if (!u.dead) this.act(u)
    for (const b of this.halls) if (!b.dead && b.d.weapon) this.guard(b)
    this.land(); this.burn()
    for (const u of this.units) if (!u.dead) this.move(u)
    this.separate()
    this.places(); this.boarding(); this.bury()
    this.look((this.tick & 1) as Side)
    this.tick++
  }

  private power(): void {
    const made = [0, 0], used = [0, 0]
    for (const b of this.halls) if (b.army >= 0 && b.built >= 1000 && !b.dead) { const p = b.d.power ?? 0; if (p > 0) made[b.army] += p; else used[b.army] -= p }
    for (const a of [0, 1] as const) {
      this.players[a].made = made[a]; this.players[a].used = used[a]
      const low = used[a] > made[a]
      if (low && !this.low[a]) this.emit('lowpower', { def: -1, army: a, id: -1, x: 0, y: 0 }, used[a] - made[a])
      this.low[a] = low
    }
  }

  private produce(): void {
    for (const a of [0, 1] as const) {
      const p = this.players[a]
      if (this.low[a] && this.tick & 1) continue
      if (p.rejeu > 0) p.rejeu--
      for (const tab of TABS) {
        if (tab !== 'Bâtiments' && !p.queues[tab].length) this.again(a, tab)
        const item = p.queues[tab][0]
        if (!item || item.ready || this.locked(a, item.def)) continue
        item.left = Math.max(0, item.left - this.pace(a, item.def))
        if (item.left > 0) continue
        if (tab === 'Bâtiments') item.ready = true
        else if (this.release(a, item.def)) p.queues[tab].shift()
      }
    }
  }
  /** Standing orders: the next unit on repeat, in turn, as soon as it can be paid. */
  private again(a: Side, tab: Tab): void {
    const p = this.players[a], k = p.repeat.findIndex(i => DEFS[i].tab === tab && !this.locked(a, i)), def = p.repeat[k]
    if (k < 0 || p.salt < DEFS[def].cost) return
    p.repeat.splice(k, 1); p.repeat.push(def); p.salt -= DEFS[def].cost; const total = seconds(DEFS[def].time); p.queues[tab].push({ def, left: total, total, ready: false })
  }
  /** Every further Dortoir or Chantier speeds up its tab. */
  private pace(a: Side, def: number): number {
    const from = DEFS[def].from; let n = 0
    if (from) for (const b of this.halls) if (b.army === a && b.d.id === from && b.built >= 1000 && !b.dead) n++
    return Math.min(R.paceMost, 1 + Math.max(0, n - 1) * R.paceEach)
  }
  /** A trained unit leaves its building and goes to the rally point, or makes room at the door. */
  private release(a: Side, def: number): boolean {
    const from = D[DEFS[def].from!]; let home: Body | null = null
    for (const b of this.halls) if (b.army === a && b.def === from && b.built >= 1000 && !b.dead && (!home || b.primed > home.primed)) home = b
    const u = home && this.door(home, def)
    if (!u) return false
    this.emit('trained', u)
    const r = home!.rally
    if (u.order === 'harvest') { if (r) { u.told = true; u.hintX = r.x; u.hintY = r.y }; return true }
    this.begin(u, { kind: 'move', ...this.room(u, r ? r.x : u.x / FP, r ? r.y : u.y / FP + 60) })
    return true
  }
  private door(b: Body, def: number): Body | null {
    const d = DEFS[def], probe = new Body(0, def, d, b.army, b.x / FP, b.y / FP), fx = b.x / FP, fy = (b.cy + b.d.h!) * CELL + d.radius
    let x = fx, y = fy
    if (!probe.air) {
      let best = -1, record = Infinity
      for (const n of this.round(b, probe.size + 2)) if (this.nav.room(n, probe.layer, probe.size) >= CAGE) {
        const dx = this.nav.nx(n) - fx, dy = this.nav.ny(n) - fy, v = dx * dx + dy * dy
        if (v < record) { record = v; best = n }
      }
      if (best < 0) best = this.nav.snap(fx, fy, probe.layer, probe.size, -1) // hemmed in: it comes out at the nearest open ground
      if (best < 0) return null
      x = this.nav.nx(best); y = this.nav.ny(best)
    }
    const u = this.bodies.get(this.spawn(def, b.army, x, y))!
    u.facing = 49152
    return u
  }
  /** Lattice nodes within `reach` half cells of a footprint, outside it. */
  private round(b: Body, reach: number): number[] {
    const out: number[] = [], i0 = b.cx * 2, i1 = (b.cx + b.d.w!) * 2, j0 = b.cy * 2, j1 = (b.cy + b.d.h!) * 2
    for (let j = Math.max(0, j0 - reach); j <= Math.min(this.nav.nh - 1, j1 + reach); j++) for (let i = Math.max(0, i0 - reach); i <= Math.min(this.nav.nw - 1, i1 + reach); i++) if (i <= i0 || i >= i1 || j <= j0 || j >= j1) out.push(j * this.nav.nw + i)
    return out
  }

  /** Buildings: rising, repair; revenants fall; stealth. */
  private keep(): void {
    for (const b of this.halls) {
      if (b.dead) continue
      const max = b.d.hp
      if (b.built < 1000) {
        const was = b.built; b.built = Math.min(1000, was + Math.ceil(1000 / R.rise))
        const at = (k: number) => Math.ceil(max / 10) + Math.floor((max - Math.ceil(max / 10)) * k / 1000)
        b.hp = Math.min(max, b.hp + at(b.built) - at(was))
        if (b.built >= 1000) {
          this.emit('built', b)
          if (b.d.id === 'saline') { const u = this.door(b, D.racleuse); if (u) this.emit('trained', u) }
          if (b.d.id === 'reliquaire' && b.army >= 0) this.wake(b.army as Side)
        }
      } else if (b.repairing && b.army >= 0) {
        if (b.hp >= max) { b.repairing = false; continue }
        if (this.tick % 10) continue
        const p = this.players[b.army as Side], price = Math.max(1, Math.round(b.d.cost * R.repairCost * 10 / R.repairTicks))
        if (p.salt < price) { if (this.tick % 100 === 0) this.emit('nomoney', b); continue }
        p.salt -= price; b.hp = Math.min(max, b.hp + Math.ceil(max * 10 / R.repairTicks))
      }
    }
    for (const u of this.units) {
      if (u.revenant && this.tick >= u.fades && !u.dead) this.fell(u, null)
      if (u.rank === R.ranks.length && !u.dead && u.hp < u.d.hp && this.tick >= u.loud && (this.tick + u.id) % R.mendEvery === 0) u.hp = Math.min(u.d.hp, u.hp + Math.ceil(u.d.hp / 100))
      if (has(u.d, 'stealth') && !u.dead) u.hidden = this.tick >= u.loud && !this.spied(u)
    }
  }

  /** A veiled unit is given away by an enemy within a few steps, or by the light of an enemy Phare. */
  private spied(u: Body): boolean {
    const X = u.x / FP, Y = u.y / FP
    for (const o of this.near(X, Y, R.spyReach)) if (o.army !== u.army && o.army >= 0 && (o.x / FP - X) ** 2 + (o.y / FP - Y) ** 2 <= R.spyReach ** 2) return true
    for (const b of this.halls) if (b.army !== u.army && b.army >= 0 && b.built >= 1000 && !b.dead && (b.d.weapon ? !this.low[b.army] && b.gap(X, Y) <= b.d.sight * CELL : b.gap(X, Y) <= R.spyReach)) return true
    return false
  }

  // ---- orders
  private obey(c: Command): void {
    if (!c || (c.army !== 0 && c.army !== 1) || !this.controllers[c.army].includes(c.player)) return
    const a: Side = c.army, p = this.players[a]
    if ('units' in c) {
      if (!Array.isArray(c.units)) return
      const us: Body[] = []; for (const id of new Set(c.units)) { const u = this.bodies.get(id); if (u && u.mobile && u.army === a && !u.dead && !u.unfold) us.push(u) }
      us.sort((q, r) => q.id - r.id)
      switch (c.kind) {
        case 'move': case 'amove': {
          if (!finite(c.x, c.y)) return
          const plan = this.plan(us, c.x, c.y), kind = c.kind, packs: Pack[] = []
          us.forEach((u, i) => { const t: Task = { kind, ...plan[i], pack: kind === 'amove' && us.length > 2 ? this.packOf(u, packs) : null }; if (c.queue && u.pend && u.list.length < 16 && (u.order === 'move' || u.order === 'amove')) u.list.push(t); else { u.list = []; this.begin(u, t) } })
          return
        }
        case 'attack': {
          const t = this.bodies.get(c.target), ghost = this.memory[a].get(c.target), seen = t ?? ghost
          if (!seen || (t && (t.army === a || (!ghost && !this.spots(a, t))))) return
          for (const u of us) {
            if (!t || has(u.d, 'heal')) { u.list = []; this.begin(u, { kind: 'amove', ...this.plan([u], seen.x / FP, seen.y / FP)[0] }); continue }
            if (!this.canHit(u.d, t)) continue
            this.clear(u); u.order = 'attack'; u.foe = t; u.lx = t.x / FP; u.ly = t.y / FP
          }
          return
        }
        case 'harvest':
          if (!finite(c.x, c.y)) return
          for (const u of us) if (has(u.d, 'harvest')) {
            this.clear(u); u.order = 'harvest'; u.vein = -1; u.timer = 0
            const dock = this.halls.find(b => b.army === a && depot(b) && b.gap(c.x, c.y) <= 0)
            if (dock) { u.phase = u.cargo > 0 ? 2 : 0; u.told = true; u.hintX = dock.x / FP; u.hintY = dock.y / FP } // it brings its salt, and works from there from now on
            else { u.phase = 0; u.told = true; u.hintX = c.x; u.hintY = c.y }
          }
          return
        case 'settle': {
          if (!finite(c.x, c.y)) return
          const booked: { cx: number; cy: number }[] = []
          for (const u of us) if (has(u.d, 'settle')) { const s = this.berthOf(a, u, c.x, c.y, booked); if (s) { booked.push(s); this.sail(u, s) } }
          return
        }
        case 'stop': for (const u of us) this.clear(u); return
        case 'hold': for (const u of us) { this.clear(u); if (!has(u.d, 'harvest')) u.order = 'hold' } return
        case 'deploy': for (const u of us) if (has(u.d, 'siege')) { const to = u.setting ? !u.want : !u.deployed; this.clear(u); this.anchor(u, to) } return
      }
      return
    }
    switch (c.kind) {
      case 'train': {
        const d = DEFS[c.def]
        if (!d || this.locked(a, c.def)) return
        const q = p.queues[d.tab as Tab]
        if (q.length >= R.queueMax) return
        if (p.salt < d.cost) { this.emit('nomoney', { def: c.def, army: a, id: -1, x: 0, y: 0 }, d.cost); return }
        p.salt -= d.cost; const total = seconds(d.time); q.push({ def: c.def, left: total, total, ready: false }); return
      }
      case 'repeat': { const k = p.repeat.indexOf(c.def); if (k >= 0) p.repeat.splice(k, 1); else if (DEFS[c.def]?.from) p.repeat.push(c.def); return }
      case 'cancel': {
        const d = DEFS[c.def], q: QueueItem[] | undefined = d && p.queues[d.tab as Tab]
        if (!q) return
        let k = q.length - 1; while (k >= 0 && q[k].def !== c.def) k--
        if (k >= 0) { q.splice(k, 1); p.salt += d.cost }
        return
      }
      case 'place': {
        const q = p.queues['Bâtiments'], k = q.findIndex(i => i.ready && i.def === c.def)
        if (k < 0 || !this.canPlace(a, c.def, c.cx, c.cy)) return
        q.splice(k, 1); this.emit('placed', this.raise(c.def, a, c.cx, c.cy, 0)); return
      }
      case 'rally': case 'repair': case 'sell': {
        const b = this.bodies.get(c.building)
        if (!b || b.army !== a || b.dead || b.mobile && !(c.kind === 'sell' && has(b.d, 'settle') && !b.unfold)) return // an Arche can be sold too: a beaten army must be able to end the war
        if (c.kind === 'rally') { if (finite(c.x, c.y)) { b.rally = { x: Math.min(this.map.w * CELL, Math.max(0, c.x)), y: Math.min(this.map.h * CELL, Math.max(0, c.y)) }; b.primed = this.tick + 1 } }
        else if (c.kind === 'repair') b.repairing = !b.repairing && b.hp < b.d.hp
        else { const back = Math.round(b.d.cost * R.sellBack * b.hp / b.d.hp); p.salt += back; this.emit('sold', b, back); b.dead = true }
        return
      }
      case 'rejeu': if (p.rejeu === 0 && finite(c.x, c.y)) this.rejeu(a, c.x, c.y); return
    }
  }
  /** Neighbours form one pack; those far behind form another, so that nobody waits for them. */
  private packOf(u: Body, packs: Pack[]): Pack | null {
    if (!u.d.weapon && !has(u.d, 'heal')) return null
    const X = u.x / FP, Y = u.y / FP; let p = packs.find(q => (q.x - X) ** 2 + (q.y - Y) ** 2 < R.packReach ** 2)
    if (!p) packs.push(p = { x: X, y: Y, tick: -1, sum: 0, n: 0, mean: Infinity })
    return p
  }
  private rejeu(a: Side, x: number, y: number): void {
    const cx = Math.floor(x / CELL), cy = Math.floor(y / CELL)
    if (cx < 0 || cy < 0 || cx >= this.map.w || cy >= this.map.h || !this.fog[a][cy * this.map.w + cx]) return
    const dead = this.fallen[a].filter(f => this.tick - f.tick <= R.rejeuMemory).slice(-R.rejeuCount)
    if (!dead.length) return
    const raised = dead.map(f => this.bodies.get(this.spawn(f.def, a, x, y))!), plan = this.plan(raised, x, y)
    raised.forEach((u, i) => { u.x = u.px = Math.round(plan[i].x * FP); u.y = u.py = Math.round(plan[i].y * FP); u.campX = u.postX = plan[i].x; u.campY = u.postY = plan[i].y; u.revenant = true; u.fades = this.tick + R.rejeuLife })
    this.fallen[a] = []; this.players[a].rejeu = R.rejeuEvery
    this.emit('rejeu', { def: D.reliquaire, army: a, id: -1, x: x * FP, y: y * FP }, raised.length)
  }
  /** Room for a Comptoir near a point (px), away from those already promised. */
  private berthOf(a: Side, u: Body, x: number, y: number, booked: { cx: number; cy: number }[] = []): { cx: number; cy: number } | null {
    const d = DEFS[D.comptoir], x0 = Math.round(x / CELL - d.w! / 2), y0 = Math.round(y / CELL - d.h! / 2), reach = R.settleSeek; let best: { cx: number; cy: number } | null = null, record = Infinity
    for (let cy = y0 - reach; cy <= y0 + reach; cy++) for (let cx = x0 - reach; cx <= x0 + reach; cx++) {
      const v = (cx + d.w! / 2 - x / CELL) ** 2 + (cy + d.h! / 2 - y / CELL) ** 2
      if (v < record && v <= reach * reach && !booked.some(b => apart({ ...b, d }, cx, cy, d) < 1) && this.canPlace(a, D.comptoir, cx, cy, u)) { record = v; best = { cx, cy } }
    }
    return best
  }
  private sail(u: Body, s: { cx: number; cy: number }): void {
    const d = DEFS[D.comptoir]; u.list = []; this.begin(u, { kind: 'move', ...this.plan([u], (s.cx + d.w! / 2) * CELL, (s.cy + d.h! / 2) * CELL)[0] }); u.site = s
  }
  /** An Arche with a place in mind. True once it stands there and unfolds. */
  private settle(u: Body, close = 60): boolean {
    const s = u.site!, d = DEFS[D.comptoir], X = (s.cx + d.w! / 2) * CELL, Y = (s.cy + d.h! / 2) * CELL, dx = X - u.x / FP, dy = Y - u.y / FP
    if (u.unfold) {
      u.moving = false; u.x += Math.round(dx * FP / u.unfold); u.y += Math.round(dy * FP / u.unfold)
      if (--u.unfold) return true
      u.site = null
      if (!this.canPlace(u.army as Side, D.comptoir, s.cx, s.cy)) { return this.shift(u, X, Y) } // somebody built there meanwhile
      u.dead = true; const b = this.raise(D.comptoir, u.army, s.cx, s.cy, 1000); b.hp = Math.max(1, Math.round(b.d.hp * u.hp / u.d.hp)); this.emit('built', b); return true
    }
    if (!u.moving && u.halt) close = u.d.radius * 2 // it has stopped to turn: friends may jostle it a little
    if (dx * dx + dy * dy > close * close) {
      if (this.tick % 10 === 0 && !this.canPlace(u.army as Side, D.comptoir, s.cx, s.cy, u)) return this.shift(u, X, Y) // taken while it was on its way: a wall would stop it too far to notice
      if (!u.moving && u.halt) this.sail(u, s); return false
    }
    if (!this.canPlace(u.army as Side, D.comptoir, s.cx, s.cy, u)) { return this.shift(u, X, Y) }
    // It turns east on the spot first: the pictures of the unfolding end on the Comptoir seen that way.
    u.moving = u.pend = false; u.vx = u.vy = 0; u.halt = this.tick; if (this.turn(u, 0) > 0) return true
    u.halt = 0; u.facing = 0; u.unfold = R.unfold; u.list = []; this.emit('unfold', u, 0, X, Y, R.unfold); return true
  }
  /** Its place is taken: the nearest free one, or it gives up and says so. */
  private shift(u: Body, x: number, y: number): true {
    const o = this.berthOf(u.army as Side, u, x, y); if (o) this.sail(u, o); else { this.emit('nosite', u); this.clear(u) } return true
  }
  private clear(u: Body): void {
    u.site = null; u.halt = 0; u.order = 'idle'; u.foe = u.chase = null; u.list = []; u.pend = u.moving = u.away = u.home = false; u.stall = u.atEnd = 0; u.campX = u.postX = u.x / FP; u.campY = u.postY = u.y / FP
  }
  private begin(u: Body, t: Task): void {
    u.site = null; u.halt = 0; u.order = t.kind === 'amove' && has(u.d, 'harvest') ? 'move' : t.kind; u.tx = t.x; u.ty = t.y; u.tway = t.way; u.pack = t.pack ?? null; u.crew = -1
    u.foe = u.chase = null; u.pend = true; u.away = u.home = false; u.stall = u.atEnd = u.slip = u.flank = 0; u.berth = null; u.think = 0; u.hasW = false; u.moving = false; u.returns = 0
    if (t.way && !this.nav.line(u.x / FP, u.y / FP, t.x, t.y, u.layer, u.size)) this.nav.field(t.way.key, u.layer, u.size, t.way.nodes) // asked for at once, so that it is ready when the unit starts
  }
  /** After a change of the buildings: nobody stays walled in by them. */
  private free(): void {
    for (const u of this.units) {
      if (u.air || u.dead || this.nav.solid[u.layer][Math.floor(u.y / (FP * CELL)) * this.map.w + Math.floor(u.x / (FP * CELL))]) continue // it is walking out: see separate()
      const nav = this.nav, X = u.x / FP, Y = u.y / FP, step = nav.snap(X, Y, u.layer, u.size)
      const wedged = step < 0 || (nav.nx(step) - X) ** 2 + (nav.ny(step) - Y) ** 2 > (STEP * 2.2) ** 2 // squeezed where it cannot even turn
      if (wedged || nav.caged(step, u.layer, u.size)) {
        const n = nav.snap(X, Y, u.layer, u.size, -1)
        if (n < 0) continue
        u.x = u.px = nav.nx(n) * FP; u.y = u.py = nav.ny(n) * FP; u.think = 0; u.hasW = false; u.chase = null; if (!u.pend) { u.campX = u.postX = u.x / FP; u.campY = u.postY = u.y / FP }
      }
    }
    this.bin()
  }
  private finish(u: Body): void { const t = u.list.shift(); if (t) this.begin(u, t); else this.clear(u) }

  private point(node: number, layer: number, size: number): Way {
    return { key: 'n' + node, nodes: () => [this.nav.clear[layer][node] >= size ? node : this.nav.snap(this.nav.nx(node), this.nav.ny(node), layer, size, this.nav.mainRegion(layer, size))] }
  }
  private label(u: Body): number { const n = this.nav.snap(u.x / FP, u.y / FP, u.layer, u.size); return n < 0 ? 0 : this.nav.region(u.layer, u.size)[n] }

  /** A place for everyone at the goal: ranks facing the way they go, armour in front, healers and siege engines behind, each on ground it can reach. */
  private plan(us: Body[], x: number, y: number): Spot[] {
    const nav = this.nav, W = this.map.w * CELL, H = this.map.h * CELL
    x = Math.min(W - 31, Math.max(31, x)); y = Math.min(H - 31, Math.max(31, y))
    if (!us.length) return []
    let mx = 0, my = 0, area = 0
    for (const u of us) { mx += u.x / FP; my += u.y / FP; area += wide(u) ** 2 }
    let dx = x - mx / us.length, dy = y - my / us.length; const len = Math.sqrt(dx * dx + dy * dy)
    if (len < 40) { dx = 1; dy = 0 } else { dx /= len; dy /= len }
    const many = us.length > 1, width = Math.max(130, Math.sqrt(area * 1.8)), side = (u: Body) => -u.x * dy + u.y * dx
    const rows: { us: Body[]; deep: number; wide: number }[] = []; let row = { us: [] as Body[], deep: 0, wide: 0 }
    for (const u of [...us].sort((a, b) => post(a.d) - post(b.d) || b.d.radius - a.d.radius || a.id - b.id)) {
      const s = wide(u)
      if (row.us.length && row.wide + s > width) { rows.push(row); row = { us: [], deep: 0, wide: 0 } }
      row.us.push(u); row.wide += s; row.deep = Math.max(row.deep, s)
    }
    rows.push(row)
    const anchors = new Map<string, { node: number; x: number; y: number; way: Way; reach: ReturnType<Nav['spread']> | null; at: number; lab: number }>()
    const taken: { x: number; y: number; r: number; air: boolean }[] = [], out = new Map<number, Spot>()
    const free = (px: number, py: number, u: Body) => { for (const t of taken) if (t.air === u.air) { const r = (t.r + u.room) * 1.04, ex = t.x - px, ey = (t.y - py) * 0.87; if (ex * ex + ey * ey < r * r) return false } return true }
    const full = new Map<number, Uint8Array>() // for each radius, the nodes where such a unit would touch one already placed
    const mark = (grid: Uint8Array, r: number, t: { x: number; y: number; r: number }) => {
      const R2 = (t.r + r) * 1.04, i0 = Math.max(0, Math.ceil((t.x - R2) / STEP)), i1 = Math.min(nav.nw - 1, Math.floor((t.x + R2) / STEP)), j0 = Math.max(0, Math.ceil((t.y - R2 / 0.87) / STEP)), j1 = Math.min(nav.nh - 1, Math.floor((t.y + R2 / 0.87) / STEP))
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const ex = i * STEP - t.x, ey = (j * STEP - t.y) * 0.87; if (ex * ex + ey * ey < R2 * R2) grid[j * nav.nw + i] = 1 }
    }
    const grid = (r: number) => { let g = full.get(r); if (!g) { full.set(r, g = new Uint8Array(nav.nw * nav.nh)); for (const t of taken) if (!t.air) mark(g, r, t) } return g }
    let front = 0; for (const r of rows) front += r.deep / 2
    for (const r of rows) {
      r.us.sort((a, b) => side(a) - side(b) || a.id - b.id); let across = -r.wide / 2; front -= r.deep / 2
      for (const u of r.us) {
        const s = wide(u), f = many ? front : 0, l = many ? across + s / 2 : 0; across += s
        let sx = x + dx * f - dy * l, sy = y + dy * f + dx * l, way: Way | null = null
        if (u.air) { sx = Math.min(W - 40, Math.max(40, sx)); sy = Math.min(H - 40, Math.max(40, sy)) }
        else {
          const lab = this.label(u), k = `${u.layer}/${u.size}/${lab}/${u.room}`, reg = nav.region(u.layer, u.size); let an = anchors.get(k)
          if (!an) {
            let node = nav.node(x, y), ax = x, ay = y
            if (!lab || reg[node] !== lab || nav.clear[u.layer][node] < u.size) { node = nav.snap(x, y, u.layer, u.size, lab); if (node < 0) node = nav.node(u.x / FP, u.y / FP); ax = nav.nx(node); ay = nav.ny(node) }
            anchors.set(k, an = { node, x: ax, y: ay, way: this.point(node, u.layer, u.size), reach: null, at: 0, lab })
          }
          sx += an.x - x; sy += an.y - y; way = an.way
          if (!nav.line(an.x, an.y, sx, sy, u.layer, u.size) || reg[nav.node(sx, sy)] !== lab || !free(sx, sy, u)) {
            an.reach ??= nav.spread(an.node, u.layer, u.size); sx = an.x; sy = an.y
            // one list for each radius, so a node refused once stays refused
            const g = grid(u.room); for (let n; (n = an.reach.at(an.at)) >= 0; an.at++) if (!g[n]) { sx = nav.nx(n); sy = nav.ny(n); break }
          }
        }
        const t = { x: sx, y: sy, r: u.room, air: u.air }; taken.push(t); if (!u.air) for (const [r, g] of full) mark(g, r, t)
        out.set(u.id, { x: sx, y: sy, way })
      }
      front -= r.deep / 2
    }
    return us.map(u => out.get(u.id)!)
  }
  /** A free place near a point for one unit that joins others already standing there. */
  private room(u: Body, x: number, y: number): Spot {
    const p = this.plan([u], x, y)[0]
    if (u.air || !p.way) return p
    const list = this.nav.spread(this.nav.node(p.x, p.y), u.layer, u.size), spots = this.units.filter(o => o !== u && !o.dead && !o.air).map(o => ({ x: o.pend ? o.tx : o.x / FP, y: o.pend ? o.ty : o.y / FP, r: ((o.room + u.room) * 1.05) ** 2 })).filter(o => Math.abs(o.x - p.x) < 1400 && Math.abs(o.y - p.y) < 1400)
    for (let k = 0, m; k < 900 && (m = list.at(k)) >= 0; k++) {
      const X = this.nav.nx(m), Y = this.nav.ny(m); let ok = true
      for (const o of spots) if ((o.x - X) ** 2 + ((o.y - Y) * 0.87) ** 2 < o.r) { ok = false; break }
      if (ok) return { x: X, y: Y, way: this.point(m, u.layer, u.size) }
    }
    return p
  }

  // ---- neighbours
  private bin(): void {
    this.heads.fill(-1); if (this.links.length < this.units.length) this.links = new Int32Array(this.units.length * 2)
    for (let i = this.units.length - 1; i >= 0; i--) { const u = this.units[i], k = Math.floor(u.y / (BIN * FP)) * this.bw + Math.floor(u.x / (BIN * FP)); this.links[i] = this.heads[k]; this.heads[k] = i }
  }
  /** Living units whose edge may be within r px of a point. The list is reused by the next call. */
  private near(x: number, y: number, r: number): Body[] {
    const out = this.hits; out.length = 0; r += 130
    const i0 = Math.max(0, Math.floor((x - r) / BIN)), i1 = Math.min(this.bw - 1, Math.floor((x + r) / BIN)), j0 = Math.max(0, Math.floor((y - r) / BIN)), j1 = Math.min(this.bh - 1, Math.floor((y + r) / BIN))
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) for (let k = this.heads[j * this.bw + i]; k >= 0; k = this.links[k]) if (!this.units[k].dead) out.push(this.units[k])
    return out
  }

  // ---- behaviour
  private anchor(u: Body, down: boolean): void { if (u.want === down && (u.setting || u.deployed === down)) return; u.want = down; u.setting = R.deploy; u.deployed = false; u.moving = false }
  private act(u: Body): void {
    if (u.site && this.settle(u)) { u.target = -1; return }
    if (this.tick < u.stun) { u.moving = false; u.target = -1; return }
    if (u.setting > 0) { u.moving = false; if (--u.setting === 0) u.deployed = u.want; return }
    if (u.order === 'move') { this.drive(u); this.snipe(u) }
    else if (u.order === 'harvest') this.harvest(u)
    else if (u.order === 'attack') this.assault(u)
    else if (has(u.d, 'heal')) this.nurse(u)
    else if (u.d.weapon) this.watch(u)
    else if (u.pend && !u.home) this.drive(u)
    else this.back(u)
    u.target = u.foe && !u.foe.dead ? u.foe.id : -1
  }
  /** Goes on towards the goal of the order. */
  private drive(u: Body): void {
    if (!u.pend) { u.moving = false; return }
    if (u.deployed) { this.anchor(u, false); return }
    if (u.chase || !u.moving) { u.chase = null; u.think = 0; u.stall = 0; u.atEnd = 0 }
    u.gx = u.tx; u.gy = u.ty; u.way = u.tway; u.short = 0; u.moving = true
  }
  /** On a plain move: shoots at what comes in range, at half the rate, without stopping. Hidden and siege units keep quiet. */
  private snipe(u: Body): void {
    const w = u.d.weapon
    if (!w || !u.moving || u.hidden || has(u.d, 'siege') || has(u.d, 'stealth')) return
    if (u.foe && (u.foe.dead || !this.spots(u.army, u.foe) || u.foe.gap(u.x / FP, u.y / FP) > w.range)) u.foe = null
    if (!u.foe && (this.tick + u.id) % 8 === 0) u.foe = this.scan(u, w.range)
    if (u.foe && this.tick >= u.ready) { this.fire(u, u.foe); u.ready += seconds(w.cooldown) }
  }
  private follow(u: Body, f: Body, short: number): void {
    const X = u.x / FP, Y = u.y / FP
    if (f.mobile) { u.gx = f.x / FP; u.gy = f.y / FP; u.short = short + f.d.radius }
    else { const w = f.d.w! * CELL / 2, h = f.d.h! * CELL / 2; u.gx = Math.min(f.x / FP + w, Math.max(f.x / FP - w, X)); u.gy = Math.min(f.y / FP + h, Math.max(f.y / FP - h, Y)); u.short = short }
    if (u.berth && u.berth.f === f && !f.mobile) { if (u.chase !== f) { u.think = u.stall = u.atEnd = 0; u.hasW = false } u.chase = f; u.gx = u.berth.x; u.gy = u.berth.y; u.short = 0; u.way = u.berth.way; u.moving = true; return }
    if (u.chase !== f || (f.mobile && this.tick >= u.repath)) {
      if (u.chase !== f) { u.think = 0; u.stall = 0; u.atEnd = 0; u.hasW = false }
      u.chase = f; u.repath = this.tick + 15 + u.id % 5
      if (!u.air) u.way = f.mobile ? this.point(this.snapTo(u, u.gx, u.gy), u.layer, u.size) : this.wayTo(f, u)
    }
    u.moving = true
  }
  /** Many vehicles against one building: each gets its own place round it, the first ones close to the walls, or those behind would never fire. */
  private seat(u: Body, f: Body, d: number): boolean {
    const w = u.d.weapon!, b = u.berth, siege = has(u.d, 'siege'), least = w.min ? w.min + 80 : u.room // those who anchor go past the first ones, before these take root
    if (f.mobile || u.d.radius < 40 || u.air || u.deployed || w.range < 150 || has(u.d, 'stealth')) return false
    if (b && b.f === f && this.tick < b.until) return (u.x / FP - b.x) ** 2 + (u.y / FP - b.y) ** 2 > 40 * 40
    if (this.sought === this.tick || (this.tick + u.id) % 10 || d > w.range + 400 || (b && b.f === f && d <= w.range) || d < least) return false
    this.sought = this.tick; u.berth = null
    const nav = this.nav, X = u.x / FP, Y = u.y / FP, fx = f.x / FP, fy = f.y / FP, most = w.range * 0.92, lab = this.label(u), reg = nav.region(u.layer, u.size), taken: { x: number; y: number; r: number }[] = []; let crowd = 0
    for (const o of this.units) if (o !== u && !o.dead && !o.air && o.army === u.army) {
      if (o.foe === f && o.d.radius >= 40) crowd++
      const at = o.berth && o.berth.f === f && o.foe === f ? o.berth : { x: o.x / FP, y: o.y / FP }
      if (Math.abs(at.x - fx) < 900 + w.range && Math.abs(at.y - fy) < 900 + w.range && (o.d.radius >= 40 || !o.moving)) taken.push({ x: at.x, y: at.y, r: o.room + u.room })
    }
    if (crowd < (siege ? 2 : 7)) return false
    const rx = f.d.w! * CELL / 2 + most, ry = f.d.h! * CELL / 2 + most; let best = -1, record = Infinity
    for (let y = fy - ry; y <= fy + ry; y += STEP) for (let x = fx - rx; x <= fx + rx; x += STEP) {
      if (x < 0 || y < 0 || x > this.map.w * CELL || y > this.map.h * CELL) continue
      const n = nav.node(x, y), nx = nav.nx(n), ny = nav.ny(n), g = f.gap(nx, ny)
      if (g > most || g < least || nav.clear[u.layer][n] < u.size || reg[n] !== lab) continue
      const cost = Math.sqrt((nx - X) ** 2 + (ny - Y) ** 2) + g * 1.5
      if (cost < record && !taken.some(t => (t.x - nx) ** 2 + ((t.y - ny) * 0.87) ** 2 < t.r * t.r)) { record = cost; best = n }
    }
    if (best < 0) return false
    u.berth = { f, x: nav.nx(best), y: nav.ny(best), way: this.point(best, u.layer, u.size), until: this.tick + (siege ? 800 : 300) }; u.chase = null
    return true
  }
  private snapTo(u: Body, x: number, y: number): number {
    const x2 = Math.round(x / CELL) * CELL, y2 = Math.round(y / CELL) * CELL, lab = this.label(u), n = this.nav.node(x2, y2)
    if (lab && this.nav.region(u.layer, u.size)[n] === lab && this.nav.clear[u.layer][n] >= u.size) return n
    const m = this.nav.snap(x2, y2, u.layer, u.size, lab); return m < 0 ? this.nav.node(u.x / FP, u.y / FP) : m
  }
  private wayTo(b: Body, u: Body): Way {
    return { key: 'b' + b.id, nodes: () => {
      const clear = this.nav.clear[u.layer], list = this.round(b, u.size + 1).filter(n => clear[n] >= u.size)
      return list.length ? list : [this.nav.snap(b.x / FP, b.y / FP, u.layer, u.size, this.nav.mainRegion(u.layer, u.size))]
    } }
  }

  private canHit(d: Def, t: Body): boolean { const w = d.weapon; return !!w && (t.air ? w.air : w.ground) }
  private assault(u: Body): void {
    const f = u.foe
    if (!f || f.dead) { this.finish(u); return }
    if (this.spots(u.army, f)) { u.lx = f.x / FP; u.ly = f.y / FP }
    else if (f.mobile) { // out of sight: look where it was last seen
      if (!u.away) { const p = this.plan([u], u.lx, u.ly)[0]; u.tx = p.x; u.ty = p.y; u.tway = p.way; u.pend = u.away = true }
      this.drive(u); return
    }
    u.away = false; u.pend = false
    this.engage(u, f, true)
    if (u.atEnd > 60) this.finish(u)
  }
  /** Shoots if it can, comes closer if it must. */
  private engage(u: Body, f: Body, mayMove: boolean): boolean {
    const w = u.d.weapon!, X = u.x / FP, Y = u.y / FP, d = f.gap(X, Y)
    const goes = mayMove && this.seat(u, f, d)
    if (d <= w.range && d >= (w.min ?? 0)) {
      if (goes || mayMove && u.moving && u.chase === f && d > w.range * 0.8 && w.range > 150 && !u.deployed && !has(u.d, 'siege') && !has(u.d, 'stealth')) { // a few more steps while shooting: they leave room for those behind
        this.follow(u, f, w.range * 0.78); if (!has(u.d, 'siege') && this.tick >= u.ready && (u.d.radius < 40 || Math.abs(((angle(f.x - u.x, f.y - u.y) - u.facing + 98304) & 65535) - 32768) < 9000)) this.fire(u, f); return true
      }
      u.moving = false; u.chase = null; u.atEnd = 0; u.flank = 0
      if (has(u.d, 'siege') && !u.deployed) { if (u.order !== 'idle' && u.order !== 'hold') this.anchor(u, true); return true }
      const off = this.turn(u, angle(f.x - u.x, f.y - u.y))
      if (this.tick >= u.ready && (off < 6000 || u.d.radius < 40)) this.fire(u, f)
      return true
    }
    if (!mayMove || d < (w.min ?? 0)) { u.moving = false; return false }
    if (u.deployed) { if (u.order !== 'attack') return false; this.anchor(u, false); return true }
    this.follow(u, f, w.range * 0.9)
    return true
  }
  /** Idle, hold and attack-move: finds its own targets. */
  private watch(u: Body): void {
    const w = u.d.weapon!, X = u.x / FP, Y = u.y / FP; let f = u.foe
    const beat = (this.tick + u.id) % 8 === 0, still = u.order === 'hold' || u.deployed || u.home
    if (f) {
      const d = f.gap(X, Y), far = still ? w.range : u.order === 'amove' ? R.joinReach * 1.15 : u.d.sight * CELL * 1.35, strayed = u.order === 'idle' && u.away && (X - u.postX) ** 2 + (Y - u.postY) ** 2 > R.leash * R.leash
      if (f.dead || !this.spots(u.army, f) || d > Math.max(far, w.range) || d < (w.min ?? 0) || (strayed && d > w.range)) { if (strayed) u.home = true; f = null }
      else if (u.atEnd > 40) { u.ban = f.id; u.banUntil = this.tick + 100; f = null }
    }
    if (beat && (!f || f.gap(X, Y) > w.range)) {
      const reach = still ? w.range : u.order === 'amove' ? Math.max(w.range, u.stall > 0 || u.left < 600 ? R.joinReach : (u.d.sight - 0.5) * CELL) : Math.max(w.range, 4 * CELL)
      f = this.scan(u, reach) ?? f
    }
    if (f !== u.foe) { u.foe = f; u.atEnd = 0 }
    if (f && this.engage(u, f, !still)) { if (u.moving) { u.home = false; u.pend = u.order === 'amove'; if (u.order === 'idle') u.away = true } return }
    u.foe = null
    if (u.order === 'amove') { if (u.deployed && this.tick < u.ready + 40) return; this.drive(u); return }
    if (this.back(u)) return
    if (beat && u.order === 'idle' && u.army >= 0 && this.salvage(u)) return
  }
  /** At rest. Friends who arrive push it aside: a little, and it stays where it is; far, and it returns to its place once they have gone. True on the way back. */
  private back(u: Body): boolean {
    if (u.order === 'idle' && u.away && !u.deployed) {
      if (!u.pend) { const p = this.room(u, u.postX, u.postY); u.tx = p.x; u.ty = p.y; u.tway = p.way; u.pend = u.home = true }
      this.drive(u); return true
    }
    u.moving = false
    if (u.order === 'idle' && !u.deployed && this.tick - u.shoved > 25) {
      const X = u.x / FP, Y = u.y / FP
      const off = (X - u.campX) ** 2 + (Y - u.campY) ** 2; u.postX = X; u.postY = Y
      if (off > (u.returns || u.radius < 40 ? u.radius + 200 : 90) ** 2 && (this.tick + u.id) % 20 === 0) {
        const p = this.room(u, u.campX, u.campY) // its place may be taken now
        if ((p.x - u.campX) ** 2 + (p.y - u.campY) ** 2 < off * 0.4) { u.away = true; u.returns++; u.postX = u.campX; u.postY = u.campY } else { u.campX = X; u.campY = Y }
      }
    }
    return false
  }
  private scan(u: Body, reach: number): Body | null {
    const w = u.d.weapon!, X = u.x / FP, Y = u.y / FP; let best: Body | null = null, record = Infinity, close: Body | null = null, closest = Infinity
    for (const list of [this.near(X, Y, reach), this.halls]) for (const t of list) {
      if (t.army === u.army || t.army < 0 || t.dead || t.hidden || !this.canHit(u.d, t) || (t.id === u.ban && this.tick < u.banUntil)) continue
      const d = t.gap(X, Y)
      if (d > reach || d < (w.min ?? 0) || !this.spots(u.army, t)) continue
      const v = d + (t.d.weapon ? 0 : t.mobile ? 120 : 450) + Math.min(260, (1 / (w.bonus[t.d.armor] ?? 1) - 1) * 90)
      if (d <= w.range) { if (v < closest) { closest = v; close = t } } else if (v < record) { record = v; best = t }
    }
    if (close || !best || u.air) return close ?? best
    const w2 = best.mobile ? 0 : best.d.w! * CELL / 2, h2 = best.mobile ? 0 : best.d.h! * CELL / 2, bx = best.x / FP, by = best.y / FP
    return this.nav.line(X, Y, Math.min(bx + w2, Math.max(bx - w2, X)), Math.min(by + h2, Math.max(by - h2, Y)), u.layer, u.size, w.range * 0.9) ? best : null // no detours for a target nobody asked for
  }
  /** Defence towers. */
  private guard(b: Body): void {
    const w = b.d.weapon!, X = b.x / FP, Y = b.y / FP
    if (b.built < 1000 || (b.army >= 0 && this.low[b.army])) { b.foe = null; b.target = -1; return }
    if (b.foe && (b.foe.dead || !this.spots(b.army, b.foe) || b.foe.gap(X, Y) > w.range)) b.foe = null
    if (!b.foe && (this.tick + b.id) % 4 === 0) b.foe = this.scan(b, w.range)
    b.target = b.foe ? b.foe.id : -1
    if (b.foe) { b.facing = angle(b.foe.x - b.x, b.foe.y - b.y); if (this.tick >= b.ready) this.fire(b, b.foe) }
  }
  private nurse(u: Body): void {
    const X = u.x / FP, Y = u.y / FP, seek = u.order === 'hold' ? R.healReach : R.healSeek; let f = u.foe
    const hurt = (t: Body) => !t.dead && t.army === u.army && t !== u && t.mobile && t.d.armor === 'chair' && t.hp < t.d.hp
    if (f && (!hurt(f) || f.gap(X, Y) > seek * 1.3)) f = null
    if ((this.tick + u.id) % 8 === 0) {
      let low = f ? f.hp / f.d.hp - 0.25 : 1
      for (const t of this.near(X, Y, R.healSeek)) {
        if (t.army !== u.army && t.army >= 0 && t.d.weapon && this.spots(u.army, t)) u.timer = this.tick + 20 // stay behind the fight
        if (hurt(t) && t.hp / t.d.hp < low && t.gap(X, Y) <= seek) { low = t.hp / t.d.hp; f = t }
      }
    }
    u.foe = f
    if (f) {
      if (f.gap(X, Y) <= R.healReach) {
        u.moving = false; u.chase = null; this.turn(u, angle(f.x - u.x, f.y - u.y))
        if (this.tick >= u.ready) { u.ready = this.tick + R.healEvery; f.hp = Math.min(f.d.hp, f.hp + R.heal); this.emit('heal', f, R.heal, X, Y) }
        return
      }
      if (u.order !== 'hold') { this.follow(u, f, R.healReach * 0.8); if (u.atEnd < 40) return; u.foe = null }
    }
    if (u.order === 'amove' && this.tick >= u.timer) this.drive(u); else u.moving = false
  }

  private harvest(u: Body): void {
    if (u.army < 0) return
    const p = this.players[u.army as Side], X = u.x / FP, Y = u.y / FP
    if (u.phase === 0) {
      u.moving = false
      if (u.cargo >= R.cargo) u.phase = 2
      else if (u.timer > this.tick) return
      else {
        u.vein = this.pick(u)
        if (u.vein < 0) { if (u.cargo > 0) u.phase = 2; else { u.timer = this.tick + 40; if (!this.saltLeft.some(s => s > 0)) this.clear(u) } return }
        const s = this.map.salt[u.vein]; u.hintX = (s.x + 0.5) * CELL; u.hintY = (s.y + 0.5) * CELL; u.phase = 1; u.chase = null; u.think = 0; u.stall = u.atEnd = 0; u.hasW = false
        u.way = this.point(this.snapTo(u, u.hintX, u.hintY), u.layer, u.size)
      }
    }
    if (u.phase === 1) {
      if (this.saltLeft[u.vein] <= 0) { u.phase = 0; u.timer = 0; return }
      const dx = u.hintX - X, dy = u.hintY - Y
      if (Math.sqrt(dx * dx + dy * dy) <= u.d.radius + (u.moving ? 45 : 85)) { // once at work, a push from a neighbour does not send it walking again
        u.moving = false; this.turn(u, angle(dx, dy))
        const take = Math.min(R.scrape, this.saltLeft[u.vein], R.cargo - u.cargo); this.saltLeft[u.vein] -= take; u.cargo += take
        if (u.cargo >= R.cargo) u.phase = 2
      } else {
        u.gx = u.hintX; u.gy = u.hintY; u.short = u.d.radius + 35; u.moving = true
        if (u.atEnd > 30) { u.ban = u.vein; u.banUntil = this.tick + 400; u.phase = 0; u.timer = 0; u.atEnd = 0 }
      }
    }
    if (u.phase === 2) {
      if (!u.foe || u.foe.dead || (this.tick + u.id) % 60 === 0) {
        let best: Body | null = null, record = Infinity
        for (const b of this.halls) if (b.army === u.army && depot(b) && b.built >= 1000 && !b.dead) { const d = b.gap(X, Y); if (d < record) { record = d; best = b } }
        u.foe = best
      }
      if (!u.foe) { u.moving = false; return }
      if (u.atEnd > 40 && u.dock < 0) { // the Saline is hemmed in: unload from the nearest place that can be reached
        const n = this.nav.snap(u.foe.x / FP, u.foe.y / FP, u.layer, u.size, this.label(u)); u.dock = n >= 0 && u.foe.gap(this.nav.nx(n), this.nav.ny(n)) < 20 * CELL ? n : -1; u.atEnd = 0; u.think = 0
      }
      const nx = this.nav.nx(u.dock), ny = this.nav.ny(u.dock)
      if (u.foe.gap(X, Y) <= u.d.radius + 40 || (u.dock >= 0 && (nx - X) ** 2 + (ny - Y) ** 2 < 60 * 60)) { u.phase = 3; u.timer = this.tick + R.unload * (u.foe.d.id === 'comptoir' ? R.depotSlow : 1); u.moving = false; u.chase = null; u.dock = -1 }
      else if (u.dock >= 0) { u.gx = nx; u.gy = ny; u.short = 30; u.way = this.point(u.dock, u.layer, u.size); u.chase = null; u.moving = true; if (u.atEnd > 40) u.dock = -1 }
      else this.follow(u, u.foe, u.d.radius + 20)
    }
    if (u.phase === 3) {
      if (!u.foe || u.foe.dead) { u.phase = 2; return }
      u.moving = false; this.turn(u, angle(u.foe.x - u.x, u.foe.y - u.y))
      if (this.tick >= u.timer) { p.salt += u.cargo; p.mined += u.cargo; this.emit('deposit', u, u.cargo); u.cargo = 0; u.phase = 0; u.foe = null; u.timer = 0 }
    }
  }
  /** Nearest known crystal that this harvester can reach, away from the others. */
  private pick(u: Body): number {
    if (u.told && !this.map.salt.some((s, i) => this.saltLeft[i] > 0 && ((s.x + 0.5) * CELL - u.hintX) ** 2 + ((s.y + 0.5) * CELL - u.hintY) ** 2 < (13 * CELL) ** 2)) u.told = false // the field it was shown is worked out
    let X = u.told ? u.hintX : u.x / FP, Y = u.told ? u.hintY : u.y / FP
    const docks = u.told ? [] : this.halls.filter(b => b.army === u.army && !b.dead && b.built >= 1000 && depot(b))
    if (!u.told && !docks.length) { // nobody showed it a field: the nearest to a Saline, or to the Nef
      let record = Infinity
      for (const b of this.halls) if (b.army === u.army && !b.dead && (depot(b) || b.d.id === 'nef')) { const d = b.gap(u.x / FP, u.y / FP) + (b.d.id === 'nef' ? 1e5 : 0); if (d < record) { record = d; X = b.x / FP; Y = b.y / FP } }
    }
    const lab = this.label(u), reg = this.nav.region(u.layer, u.size), fog = this.fog[u.army as Side]; let best = -1, record = Infinity
    const busy = this.units.filter(o => o !== u && !o.dead && o.order === 'harvest' && o.phase === 1 && o.vein >= 0).map(o => this.map.salt[o.vein])
    for (let i = 0; i < this.saltLeft.length; i++) {
      const s = this.map.salt[i]
      if (this.saltLeft[i] <= 0 || !fog[s.y * this.map.w + s.x] || (i === u.ban && this.tick < u.banUntil)) continue
      const x = (s.x + 0.5) * CELL, y = (s.y + 0.5) * CELL; let v = docks.length ? docks.reduce((m, b) => Math.min(m, b.gap(x, y)), Infinity) * 1.5 : Math.sqrt((x - X) ** 2 + (y - Y) ** 2)
      v += 0.3 * Math.sqrt((x - u.x / FP) ** 2 + (y - u.y / FP) ** 2)
      for (const t of busy) { const d = Math.max(Math.abs(t.x - s.x), Math.abs(t.y - s.y)); if (d < 4) v += (4 - d) * 90 }
      if (v >= record) continue
      if (reg[this.nav.node(x, y)] !== lab) { const n = this.nav.snap(x, y, u.layer, u.size, lab); if (n < 0 || (this.nav.nx(n) - x) ** 2 + (this.nav.ny(n) - y) ** 2 > (u.d.radius + 20) ** 2) continue }
      record = v; best = i
    }
    return best
  }

  // ---- fire
  private fire(u: Body, f: Body): void {
    const w = u.d.weapon!, X = u.x / FP, Y = u.y / FP
    u.ready = this.tick + seconds(w.cooldown) + this.rng.int(3); u.loud = this.tick + R.veil; u.hidden = false
    let x = f.x / FP, y = f.y / FP
    if (!f.mobile) { const a = f.d.w! * CELL * 0.35, b = f.d.h! * CELL * 0.35; x = Math.min(x + a, Math.max(x - a, X)); y = Math.min(y + b, Math.max(y - b, Y)) }
    const dx = x - X, dy = y - Y, ticks = Math.max(1, Math.round(Math.sqrt(dx * dx + dy * dy) / w.shell * TICK_RATE))
    if (f.mobile && !has(u.d, 'siege')) { x += (f.x - f.px) / FP * ticks; y += (f.y - f.py) / FP * ticks }
    const miss = w.splash ? Math.round(w.splash / 3) : 10; x += this.rng.int(miss) - miss / 2; y += this.rng.int(miss) - miss / 2
    const damage = Math.round(w.damage * (has(u.d, 'rage') ? 2 - u.hp / u.d.hp : 1) * (1 + u.rank * R.rankDamage))
    this.shells.push({ due: this.tick + ticks, x, y, target: f, from: u, army: u.army, def: u.def, damage })
    this.emit('shot', u, damage, x, y, ticks)
  }
  private land(): void {
    const flying: Shell[] = [], now = this.shells
    for (const s of now) {
      if (s.due > this.tick) { flying.push(s); continue }
      const d = DEFS[s.def], w = d.weapon!, by = s.from, t = s.target
      if (!w.splash && !t.dead && t.mobile) { s.x = t.x / FP; s.y = t.y / FP }
      this.events.push({ kind: 'hit', def: s.def, army: s.army, id: t.dead ? -1 : t.id, x: s.x, y: s.y, tx: by.x / FP, ty: by.y / FP, ticks: 0, amount: s.damage })
      if (!w.splash) { if (!t.dead) this.hurt(t, s.damage * (w.bonus[t.d.armor] ?? 1), by, s.army); continue }
      const strike = (b: Body) => {
        if (b.dead || b.army === s.army || b.air !== t.air) return
        const g = b.gap(s.x, s.y)
        if (g >= w.splash) return
        this.hurt(b, s.damage * (w.bonus[b.d.armor] ?? 1) * (g <= 0 ? 1 : 1 - g / w.splash), by, s.army)
        if (has(d, 'stun') && b.mobile && !b.air && this.tick >= b.rest) { b.stun = this.tick + (b.d.armor === 'lourd' ? R.stun / 2 : R.stun); b.rest = this.tick + R.stunRest }
      }
      for (const b of [...this.near(s.x, s.y, w.splash)]) strike(b)
      if (!t.air) for (const b of this.halls) strike(b)
      if (has(d, 'burn')) {
        const old = this.fires.find(f => f.army === s.army && (f.x - s.x) ** 2 + (f.y - s.y) ** 2 < 1600)
        if (old) old.left = R.fireLife; else this.fires.push({ x: s.x, y: s.y, r: R.fireRadius, left: R.fireLife, army: s.army, def: s.def })
      }
    }
    this.shells = flying
  }
  private burn(): void {
    if (!this.fires.length) return
    this.fires = this.fires.filter(f => --f.left > 0)
    if (this.tick % 10) return
    for (const f of this.fires) { const bonus = DEFS[f.def].weapon!.bonus; for (const u of [...this.near(f.x, f.y, R.fireRadius)]) if (!u.dead && !u.air && u.army !== f.army && u.gap(f.x, f.y) < R.fireRadius) this.hurt(u, R.fireDamage * (bonus[u.d.armor] ?? 1), null, f.army) }
  }
  private hurt(b: Body, amount: number, by: Body | null, army: Army): void {
    if (b.dead) return
    b.hp -= Math.max(1, Math.round(amount * (1 - b.rank * R.rankArmor))); b.loud = this.tick + R.veil
    if (b.hp <= 0) { b.hp = 0; this.fell(b, army, by); return }
    if (b.army >= 0) {
      const at = this.bellAt[b.army], quiet = this.tick - this.bell[b.army]
      if (quiet > 200 || (quiet > 60 && (at.x - b.x / FP) ** 2 + (at.y - b.y / FP) ** 2 > 900 * 900)) { this.bell[b.army] = this.tick; at.x = b.x / FP; at.y = b.y / FP; this.emit('underattack', b) }
    }
    if (!by || by.dead || this.tick < b.alarm) return
    b.alarm = this.tick + 20 // the victim and its idle neighbours answer
    if (!this.spots(b.army, by)) return
    for (const u of this.near(b.x / FP, b.y / FP, 4 * CELL)) if (u.army === b.army && !u.foe && !u.home && (u.order === 'idle' || u.order === 'amove') && u.d.weapon && !u.deployed && u.gap(b.x / FP, b.y / FP) < 4 * CELL && this.canHit(u.d, by) && !(by.id === u.ban && this.tick < u.banUntil)) u.foe = by
  }
  private fell(b: Body, army: Army | null, by: Body | null = null): void {
    b.dead = true; this.emit('death', b); if (!b.mobile && b.army >= 0) this.razed[b.army as Side]++
    if (army !== null && army >= 0) {
      const p = this.players[army as Side]; p.kills++
      if (b.army >= 0 && b.army !== army && !b.revenant) {
        const pay = Math.round(b.d.cost * R.bounty); p.salt += pay; p.bounty += pay; this.emit('bounty', { def: b.def, army, id: b.id, x: b.x, y: b.y }, pay)
        if (by) this.credit(by, b.d.cost)
      }
    }
    if (b.mobile && b.army >= 0 && army !== null && !b.air && !b.revenant && !b.prize && b.d.armor !== 'chair' && b.d.cost >= R.hullCost && !has(b.d, 'feast')) this.hulls.push({ id: b.id, def: b.def, army: b.army, x: b.x / FP, y: b.y / FP, facing: b.facing, left: R.hullLife, claim: 0 })
    if (b.army >= 0 && !b.revenant) {
      this.players[b.army as Side].losses++
      if (b.mobile && !has(b.d, 'harvest') && !has(b.d, 'settle')) { const f = this.fallen[b.army as Side]; f.push({ def: b.def, tick: this.tick }); if (f.length > R.rejeuCount) f.shift() }
    }
    if (b.mobile) for (const k of this.units) if (!k.dead && has(k.d, 'feast') && k.hp < k.d.hp && k.gap(b.x / FP, b.y / FP) < R.feastReach) { k.hp = Math.min(k.d.hp, k.hp + R.feast); this.emit('heal', k, R.feast, b.x / FP, b.y / FP) }
  }

  private credit(u: Body, price: number): void {
    u.kills++; u.worth += price
    if (u.dead || !u.mobile || u.revenant) return
    while (u.rank < R.ranks.length && u.worth >= R.ranks[u.rank] * u.d.cost) { u.rank++; u.hp = Math.min(u.d.hp, u.hp + Math.round(u.d.hp * 0.25)); this.emit('promoted', u, u.rank) }
  }

  // ---- movement
  /** Turns towards an angle; returns how far it still is. */
  private turn(u: Body, to: number): number {
    const rate = u.d.radius < 40 ? 7000 : u.d.armor === 'lourd' ? 1500 : 2600; let off = ((to - u.facing + 98304) & 65535) - 32768
    const by = Math.max(-rate, Math.min(rate, off)); u.facing = (u.facing + by) & 65535; off -= by
    return Math.abs(off)
  }
  /** Picks the point to walk to: the goal if the way is clear, else the farthest visible point of the shared way. */
  private aim(u: Body, X: number, Y: number): void {
    const nav = this.nav, dx = u.gx - X, dy = u.gy - Y
    u.think = this.tick + 5
    if (u.air || !u.way || (dx * dx + dy * dy < (36 * STEP) ** 2 && nav.line(X, Y, u.gx, u.gy, u.layer, u.size, u.short))) { u.wx = u.gx; u.wy = u.gy; u.hasW = true; u.atEnd = 0; u.left = Math.sqrt(dx * dx + dy * dy); return }
    const dist = nav.field(u.way.key, u.layer, u.size, u.way.nodes)
    if (!dist) { u.think = this.tick + 1; if (!u.hasW) { u.wx = u.gx; u.wy = u.gy; u.hasW = true } return }
    const n = nav.ahead(dist, X, Y, u.layer, u.size)
    if (n < 0) { // cut off: go as near as possible
      u.atEnd += 20; u.wx = X; u.wy = Y; u.hasW = true
      if (u.short === 0 && u.pend) { const p = this.plan([u], u.gx, u.gy)[0]; if (p.way && p.way.key !== u.tway?.key) { u.tx = p.x; u.ty = p.y; u.tway = p.way } else if (u.atEnd > 80) this.arrive(u) }
      return
    }
    u.wx = nav.nx(n); u.wy = nav.ny(n); u.hasW = true; u.left = dist[n] * STEP / 5 + Math.sqrt((u.wx - X) ** 2 + (u.wy - Y) ** 2)
    if (dist[n] === 0 && (u.wx - X) ** 2 + (u.wy - Y) ** 2 < 32 * 32) { // the end of the shared way
      if (u.short) { u.atEnd += 5; return }
      const own = nav.node(u.gx, u.gy), reg = nav.region(u.layer, u.size)
      if (u.way.key !== 'n' + own && reg[own] && reg[own] === reg[n]) { u.way = this.point(own, u.layer, u.size); if (u.pend) u.tway = u.way; u.think = this.tick + 1 } else this.arrive(u)
      return
    }
    u.atEnd = 0
    if (u.short === 0 && dist[n] > 0 && u.way.key[0] === 'n') { // keep the shape of the group where there is space
      const an = +u.way.key.slice(1); let ox = u.gx - nav.nx(an), oy = u.gy - nav.ny(an); const l = Math.sqrt(ox * ox + oy * oy)
      if (l > 280) { ox *= 280 / l; oy *= 280 / l }
      const m = nav.node(u.wx + ox, u.wy + oy), here = dist[nav.node(X, Y)]
      if (l > 8 && dist[m] < here - 25 && here < FAR && nav.line(X, Y, u.wx + ox, u.wy + oy, u.layer, u.size) && nav.line(u.wx, u.wy, u.wx + ox, u.wy + oy, u.layer, u.size)) { u.wx += ox; u.wy += oy } // only if it still brings us nearer
    }
  }
  private arrive(u: Body): void {
    u.moving = false; u.vx = u.vy = 0
    if (u.site) { if (this.settle(u, u.d.radius * 2)) return; this.emit('nosite', u) } // friends who hold their ground stand in the way
    if (u.order !== 'idle') this.finish(u); else { u.pend = u.home = u.away = false; u.campX = u.postX = u.x / FP; u.campY = u.postY = u.y / FP }
  }
  private move(u: Body): void {
    if (!u.moving || u.deployed || u.setting) { u.vx = u.vy = 0; u.ax = u.ay = 0; return }
    const X = u.x / FP, Y = u.y / FP, pace = u.d.speed / TICK_RATE
    if (this.tick >= u.think || (u.hasW && (u.wx - X) ** 2 + (u.wy - Y) ** 2 < 400 && (u.wx !== u.gx || u.wy !== u.gy))) this.aim(u, X, Y)
    if (!u.moving) return
    let dx = u.wx - X, dy = u.wy - Y; const d = Math.sqrt(dx * dx + dy * dy)
    if (!u.short && u.wx === u.gx && u.wy === u.gy && d <= Math.max(5, pace)) { if (u.pend) this.arrive(u); return }
    if ((this.tick + u.id) % 20 === 0) { // is it getting anywhere?
      const gone = Math.sqrt((X - u.mx) ** 2 + (Y - u.my) ** 2); u.mx = X; u.my = Y
      if (gone < pace * 20 * 0.25) u.stall++; else u.stall = 0
      if (u.foe && u.chase && u.stall >= 1) { // friends hold the front: walk round them, along an arc; the other way if that fails
        u.hand = u.flank ? -u.hand : u.id & 1 ? 1 : -1; u.flank = this.tick + 80; if (u.stall > 3) u.stall = 0
      } else if (u.stall >= 2) {
        if (!u.short && u.pend && Math.sqrt((u.gx - X) ** 2 + (u.gy - Y) ** 2) < u.d.radius * 3 + 40) { this.arrive(u); return }
        if (u.stall >= 3) { // jammed: walk through the others long enough to come out on the far side
          u.slip = this.tick + 30 + Math.round(u.d.radius * 4 / pace); u.stall = 0; u.think = 0; if (!u.foe && [0, 130, 260, 390].some(k => this.narrow(X + dx * k / (d || 1), Y + dy * k / (d || 1), u))) u.squeeze = u.slip = u.slip + 40 }
      }
    }
    if (d > 0.5) { dx /= d; dy /= d } else dx = dy = 0
    if (u.flank > this.tick) { const h = u.hand * 0.92, ex = dx * 0.4 - dy * h; dy = dy * 0.4 + dx * h; dx = ex }
    dx += u.ax; dy += u.ay; const l = Math.sqrt(dx * dx + dy * dy); u.ax *= 0.6; u.ay *= 0.6
    if (l > 1) { dx /= l; dy /= l }
    let speed = Math.min(pace, Math.max(d, 2))
    if (u.pack && u.order === 'amove' && !u.foe) { // those ahead slow down for the others
      const q = u.pack; if (q.tick !== this.tick) { q.mean = q.tick === this.tick - 1 && q.n > 1 ? q.sum / q.n : Infinity; q.tick = this.tick; q.sum = q.n = 0 }
      q.sum += u.left; q.n++; if (u.left < q.mean - R.packAhead + post(u.d) * 45) speed *= R.packPace
    }
    if (l > 0.05) { const off = this.turn(u, angle(dx, dy)); if (u.d.radius >= 40) speed *= off > 14000 ? 0.35 : off > 6000 ? 0.7 : 1 }
    const k = u.d.radius < 40 ? 0.6 : 0.4; u.vx += (dx * speed - u.vx) * k; u.vy += (dy * speed - u.vy) * k
    u.x += Math.round(u.vx * FP); u.y += Math.round(u.vy * FP)
  }

  /** Rock on two opposite sides, too close for two such machines: the only place where vehicles may squeeze past each other. */
  private narrow(x: number, y: number, u: Body): boolean {
    const solid = this.nav.solid[u.layer], w = this.map.w, h = this.map.h, reach = Math.ceil(u.room * 4 / CELL) + 1, cx = Math.floor(x / CELL), cy = Math.floor(y / CELL)
    const rock = (dx: number, dy: number) => { for (let k = 1; k <= reach; k++) { const i = cx + dx * k, j = cy + dy * k; if (i < 0 || j < 0 || i >= w || j >= h || solid[j * w + i]) return k } return 99 }
    return [[1, 0], [0, 1], [1, 1], [1, -1]].some(([dx, dy]) => rock(dx, dy) + rock(-dx, -dy) <= reach)
  }
  /** Bodies push each other apart, walls push bodies back. Vehicles never walk through vehicles. */
  private separate(): void {
    const us = this.units, now = this.tick, W = this.map.w * CELL, H = this.map.h * CELL, nav = this.nav, mw = this.map.w; let n = 0
    for (const u of us) { u.x = Math.min(W * FP - 1, Math.max(0, u.x)); u.y = Math.min(H * FP - 1, Math.max(0, u.y)) }
    this.bin()
    // Numbers read by the inner loops, side by side in memory: bodies are visited hundreds of thousands of times a second.
    if (this.flat.length < us.length * 8) this.flat = new Float64Array(us.length * 16)
    const F = this.flat; for (let i = 0, o = 0; i < us.length; i++, o += 8) { const u = us[i]; F[o] = u.x / FP; F[o + 1] = u.y / FP; F[o + 2] = u.fx; F[o + 3] = u.fy; F[o + 4] = u.room; F[o + 5] = u.radius; F[o + 6] = this.mass(u, false); F[o + 7] = this.mass(u, true) }
    /** Two bodies close enough to matter: they dodge now, and are kept as a pair if they may touch. */
    const meet = (a: Body, b: Body, p: number, q: number) => {
      const o = p * 8, e = q * 8, look = F[o + 4] + F[e + 4] + 45, dx = F[o] - F[e], dy = F[o + 1] - F[e + 1]
      if (dx > look || dx < -look || dy > look || dy < -look || b.air !== a.air) return
      if (a.army === b.army && (a.moving || b.moving) && (hauls(a) || hauls(b))) return // a harvester at work passes through its own side: no jam at the Saline nor in the fields
      const d2 = dx * dx + dy * dy
      if (d2 >= look * look || ((a.slip > now || b.slip > now) && (a.radius < 40 || b.radius < 40 || a.squeeze > now || b.squeeze > now))) return
      const d = Math.max(0.5, Math.sqrt(d2))
      if ((a.moving || b.moving) && d < (a.radius + b.radius) * 0.94 + 45) { if (a.moving) this.dodge(a, b, -dx / d, -dy / d); if (b.moving) this.dodge(b, a, dx / d, dy / d) }
      if (d > a.room + b.room + 20) return // out of touch even after the pushes of this tick
      if (n + 2 > this.pairs.length) { const more = new Int32Array(this.pairs.length * 2); more.set(this.pairs); this.pairs = more }
      this.pairs[n++] = p; this.pairs[n++] = q
    }
    // The crowd on a fine grid of its own, each pair once: same square, then half of the neighbours.
    const fw = this.fw, fh = this.fh, heads = this.small, links = this.chain.length < us.length ? this.chain = new Int32Array(us.length * 2) : this.chain; heads.fill(-1)
    for (let i = us.length - 1; i >= 0; i--) { const u = us[i]; if (u.radius >= 40 || u.dead) continue; const k = Math.floor(u.y / (FINE * FP)) * fw + Math.floor(u.x / (FINE * FP)); links[i] = heads[k]; heads[k] = i }
    for (let p = 0; p < us.length; p++) {
      const a = us[p]; if (a.dead) continue
      if (a.radius < 40) {
        const i = Math.floor(a.x / (FINE * FP)), j = Math.floor(a.y / (FINE * FP)); for (let q = links[p]; q >= 0; q = links[q]) meet(a, us[q], p, q)
        for (let e = 0; e < 4; e++) { const ni = i + (e ? e - 2 : 1), nj = j + (e ? 1 : 0); if (ni >= 0 && ni < fw && nj < fh) for (let q = heads[nj * fw + ni]; q >= 0; q = links[q]) meet(a, us[q], p, q) }
        continue
      }
      const i = Math.floor(a.x / (BIN * FP)), j = Math.floor(a.y / (BIN * FP)) // a vehicle looks at everybody round it
      for (let nj = Math.max(0, j - 1); nj <= Math.min(this.bh - 1, j + 1); nj++) for (let ni = Math.max(0, i - 1); ni <= Math.min(this.bw - 1, i + 1); ni++) for (let q = this.heads[nj * this.bw + ni]; q >= 0; q = this.links[q]) { const b = us[q]; if (q !== p && !b.dead && (b.radius < 40 || q > p)) meet(a, b, p, q) }
    }
    // Three rounds, each starting from where the last one left the bodies: one is not enough in a crowd.
    for (let round = 0; round < 3; round++) for (let k = 0; k < n; k += 2) {
      const p = this.pairs[k], q = this.pairs[k + 1], o = p * 8, e = q * 8
      let wish = F[o + 4] + F[e + 4], dx = F[o] - F[e] + F[o + 2] - F[e + 2]; const dy = F[o + 1] - F[e + 1] + F[o + 3] - F[e + 3], flat = dy * 0.87, s2 = dx * dx + flat * flat // the camera flattens depth: a little more space north to south
      if (s2 >= wish * wish) continue
      const a = us[p], b = us[q], core = (F[o + 5] + F[e + 5]) * 0.96; if (a.army !== b.army) wish = Math.max(core, Math.min(wish, a.grip + b.radius, b.grip + a.radius)) // never out of each other's reach
      if (s2 >= wish * wish) continue
      if (dx * dx + dy * dy < 0.01) dx = (a.id + b.id) & 1 ? 1 : -1
      const d = Math.max(0.5, Math.sqrt(dx * dx + dy * dy)), soft = wish - Math.sqrt(s2), deep = core - d
      if (deep <= 0 && soft < 12 && !a.moving && !b.moving) continue // close enough: standing bodies do not fidget
      const by = (deep > 0 ? deep * 0.45 : 0) + Math.min(1.2, soft * 0.06), kin = a.army === b.army, ma = F[o + (kin && b.moving ? 7 : 6)], mb = F[e + (kin && a.moving ? 7 : 6)], f = by / d / (ma + mb)
      F[o + 2] += dx * f * mb; F[o + 3] += dy * f * mb; F[e + 2] -= dx * f * ma; F[e + 3] -= dy * f * ma
    }
    for (let i = 0; i < us.length; i++) {
      const u = us[i]; if (u.dead) continue
      u.fx = F[i * 8 + 2]; u.fy = F[i * 8 + 3]
      const f = Math.sqrt(u.fx * u.fx + u.fy * u.fy); if (f > 0) u.shoved = now
      const cap = f > 8 ? 8 / f : 1, m = u.air ? 40 : 20
      let x = Math.min(W - m, Math.max(m, u.x / FP + u.fx * cap)), y = Math.min(H - m, Math.max(m, u.y / FP + u.fy * cap))
      if (!u.air) {
        const solid = nav.solid[u.layer], inside = (px: number, py: number) => solid[Math.floor(py / CELL) * mw + Math.floor(px / CELL)] === 1
        if (inside(x, y)) { // a building rose here, or a crowd pushed it in
          const bx = u.px / FP, by = u.py / FP
          if (!inside(bx, by)) { x = bx; y = by }
          else { const n = nav.snap(x, y, u.layer, u.size, -1); if (!u.pend) { u.campX = u.postX = x; u.campY = u.postY = y } if (n >= 0) { const ex = nav.nx(n) - x, ey = nav.ny(n) - y, s = Math.min(1, 14 / (Math.sqrt(ex * ex + ey * ey) || 1)); x += ex * s; y += ey * s } }
        }
        if (!inside(x, y) && nav.push(x, y, u.hard, u.layer)) { const ex = nav.out.x - x, ey = nav.out.y - y, l = Math.sqrt(ex * ex + ey * ey), s = l > 14 ? 14 / l : 1; if (!inside(x + ex * s, y + ey * s)) { x += ex * s; y += ey * s } }
      }
      u.x = Math.round(x * FP); u.y = Math.round(y * FP)
    }
  }
  /** How hard it is to push: standing friends give way to those who walk; anchored ones never move. */
  private flat = new Float64Array(4096)
  /** pushed: by a friend who walks. */
  private mass(u: Body, pushed: boolean): number {
    const m = u.radius * u.radius
    if (u.deployed || u.setting || u.unfold) return m * 1e6
    if (u.moving) return m
    if (u.order === 'hold') return m * 20
    return pushed ? u.foe ? m * 12 : m * 0.25 : m * 3
  }
  /** Sidestep round someone in front who will not move out of the way. n = unit vector from u to o. */
  private dodge(u: Body, o: Body, nx: number, ny: number): void {
    let hx = u.wx - u.x / FP, hy = u.wy - u.y / FP; const l = Math.sqrt(hx * hx + hy * hy)
    if (l < o.d.radius + u.d.radius) return
    hx /= l; hy /= l
    if (hx * nx + hy * ny < 0.45) return
    if (o.moving ? o.vx * hx + o.vy * hy > -0.3 : o.army === u.army && !o.foe && !o.deployed && o.order !== 'hold' && o.d.radius <= u.d.radius) return
    const cross = hx * ny - hy * nx, s = o.moving || Math.abs(cross) < 0.12 ? 1 : cross > 0 ? -1 : 1
    u.ax += (-hy * s * 0.9 - u.ax) * 0.5; u.ay += (hx * s * 0.9 - u.ay) * 0.5
  }

  // ---- places, dead, fog
  private places(): void {
    const { relics, wrecks } = this.map
    if (this.tick % 5 === 0) relics.forEach((r, i) => {
      const x = (r.x + 0.5) * CELL, y = (r.y + 0.5) * CELL, here = [0, 0]
      for (const u of this.near(x, y, R.relicReach)) if (u.army >= 0 && (u.x / FP - x) ** 2 + (u.y / FP - y) ** 2 <= R.relicReach ** 2) here[u.army]++
      const claim: Army = here[0] && !here[1] ? 0 : here[1] && !here[0] ? 1 : -1
      if (claim < 0 || claim === this.relicOwner[i]) { this.relicTimer[i] = 0; this.relicClaim[i] = -1 }
      else {
        if (this.relicClaim[i] !== claim) { this.relicClaim[i] = claim; this.relicTimer[i] = 0 }
        if ((this.relicTimer[i] += 5) > R.relicHold) { this.relicOwner[i] = claim; this.relicTimer[i] = 0; this.emit('relic', { def: -1, army: claim, id: i, x: x * FP, y: y * FP }) }
      }
      const o = this.relicOwner[i]; if (o >= 0 && this.tick % TICK_RATE === 0) this.players[o as Side].salt += Math.round(R.relicSalt)
    })
    if (this.tick % 5 === 2) wrecks.forEach((r, i) => {
      if (this.wreckTaken[i]) return
      const x = (r.x + 0.5) * CELL, y = (r.y + 0.5) * CELL
      for (const u of this.near(x, y, R.wreckReach)) if (u.army >= 0 && u.d.armor === 'chair' && (u.x / FP - x) ** 2 + (u.y / FP - y) ** 2 <= R.wreckReach ** 2) {
        this.wreckTaken[i] = 1; this.players[u.army as Side].salt += r.salt; this.emit('loot', { def: u.def, army: u.army, id: u.id, x: x * FP, y: y * FP }, r.salt); return
      }
    })
  }
  /** Boarding: enemy infantry that holds a wrecked vehicle for a moment puts one man in and drives it away. */
  private boarding(): void {
    if (this.tick % 5 !== 1 || !this.hulls.length) return
    for (const h of this.hulls) {
      h.left -= 5; let crew: Body | null = null, record: number = R.hullReach, held = false
      for (const u of this.near(h.x, h.y, R.hullReach)) {
        const d = Math.sqrt((u.x / FP - h.x) ** 2 + (u.y / FP - h.y) ** 2); if (d > R.hullReach || u.air) continue
        if (u.army === h.army) held = true; else if (u.army >= 0 && has(u.d, 'board') && !u.revenant && d < record) { record = d; crew = u }
      }
      h.claim = crew && !held ? h.claim + 5 / R.hullHold : 0
      if (!crew || h.claim < 1) continue
      h.left = 0; crew.dead = true
      const v = this.bodies.get(this.spawn(h.def, crew.army, h.x, h.y))!; v.hp = Math.round(v.d.hp * R.hullHp); v.facing = h.facing; v.prize = true
      this.emit('boarded', v)
    }
    this.hulls = this.hulls.filter(h => h.left > 0)
  }
  /** Idle infantry crews what lies close by, one man for each vehicle. */
  private salvage(u: Body): boolean {
    const X = u.x / FP, Y = u.y / FP; if (!this.hulls.length || !has(u.d, 'board') || u.revenant) return false
    const h = this.hulls.find(q => q.army !== u.army && (q.x - X) ** 2 + (q.y - Y) ** 2 < R.hullSeek ** 2 && this.fogs[u.army as Side].cells[Math.floor(q.y / CELL) * this.map.w + Math.floor(q.x / CELL)] === 2 && !this.units.some(o => o.crew === q.id && !o.dead))
    if (!h) return false
    this.begin(u, { kind: 'move', ...this.plan([u], h.x, h.y)[0] }); u.crew = h.id; return true
  }
  private bury(): void {
    let gone = this.units.some(u => u.dead && has(u.d, 'settle'))
    for (const b of this.halls) if (b.dead) { gone = true; this.bodies.delete(b.id); this.nav.set(b.cx, b.cy, b.d.w!, b.d.h!, false, this.map.terrain) }
    if (gone) {
      this.halls = this.halls.filter(b => !b.dead)
      for (const a of [0, 1] as const) if (!this.halls.some(b => b.army === a && b.d.id === 'reliquaire')) this.players[a].rejeu = -1
      for (const a of [0, 1] as const) this.bare[a] = this.had[a] && !this.halls.some(b => b.army === a)
      // The first side that owned buildings and has none left loses, unless an Arche can still found another base. The war can be watched further.
      if (this.winner < 0) for (const a of [0, 1] as const) if (this.bare[a] && !this.units.some(u => u.army === a && !u.dead && has(u.d, 'settle'))) { this.winner = (1 - a) as Side; this.emit('win', { def: -1, army: this.winner, id: -1, x: 0, y: 0 }); break }
    }
    let n = 0
    for (const u of this.units) if (u.dead) this.bodies.delete(u.id); else this.units[n++] = u
    this.units.length = n
  }
  private look(a: Side): void {
    const f = this.fogs[a]; f.dim()
    for (const u of this.units) if (u.army === a && !u.dead) f.light(u.x, u.y, u.d.sight)
    for (const b of this.halls) if (b.army === a) f.light(b.x, b.y, b.built < 1000 ? 3 : b.d.weapon && this.low[a] ? 4 : b.d.sight)
    this.map.relics.forEach((r, i) => { if (this.relicOwner[i] === a) f.light((r.x + 0.5) * CELL * FP, (r.y + 0.5) * CELL * FP, R.relicSight) })
    const mem = this.memory[a]
    for (const b of this.halls) if (b.army !== a && !mem.has(b.id) && f.rect(b.cx, b.cy, b.d.w!, b.d.h!)) mem.set(b.id, { id: b.id, def: b.def, army: b.army, x: b.x, y: b.y })
    const list: Ghost[] = []
    for (const g of mem.values()) {
      const d = DEFS[g.def], cx = Math.round(g.x / FP / CELL - d.w! / 2), cy = Math.round(g.y / FP / CELL - d.h! / 2)
      if (!f.rect(cx, cy, d.w!, d.h!)) list.push(g); else if (!this.bodies.has(g.id)) mem.delete(g.id)
    }
    const left = this.halls.filter(b => b.army === 1 - a && !b.dead) // the end of a war is not a treasure hunt
    if (this.razed[1 - a] >= 3 && left.length <= R.lastStand) for (const b of left) if (!this.spots(a, b) && !list.some(g => g.id === b.id)) list.push({ id: b.id, def: b.def, army: b.army, x: b.x, y: b.y })
    this.shown[a] = list
  }

  checksum(): number {
    let h = 2166136261 ^ this.tick ^ this.rng.state
    const mix = (v: number) => { h = Math.imul(h ^ v, 16777619) }
    for (const b of this.bodies.values()) { mix(b.id); mix(b.x); mix(b.y); mix(b.hp); mix(b.facing); mix(b.cargo); mix(b.built); mix(b.target); mix(b.worth) }
    for (const p of this.players) { mix(p.salt); mix(p.kills); mix(p.losses); mix(p.rejeu) }
    for (const s of this.saltLeft) mix(s)
    return h >>> 0
  }
}
