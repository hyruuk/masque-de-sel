// One unit or building. The public part is Entity; the rest is private to the simulation.
import { CELL, FP, type Army, type Def, type Entity } from './types.ts'
import { sizeOf } from './path.ts'

/** A shared way to a goal: units with the same key share one flow field. */
export interface Way { key: string; nodes: () => number[] }
export interface Task { kind: 'move' | 'amove'; x: number; y: number; way: Way | null; pack?: Pack | null }
/** Troops that left together. mean: how far they still have to go, in px, as of the last tick. */
export interface Pack { x: number; y: number; tick: number; sum: number; n: number; mean: number }

export class Body implements Entity {
  id: number; def: number; army: Army; x: number; y: number; px: number; py: number
  facing = 0; hp: number; order: Entity['order'] = 'idle'; target = -1; cargo = 0; built = 1000
  rally: { x: number; y: number } | null = null; deployed = false; hidden = false
  rank = 0; kills = 0; worth = 0; prize = false
  repairing = false; revenant = false; fades = 0 // fades: tick at which a unit raised by the Rejeu falls again
  readonly d: Def; dead = false
  // buildings
  cx = 0; cy = 0; primed = 0
  // movement
  readonly radius: number; readonly size: number; readonly layer: number; readonly hard: number; readonly air: boolean
  readonly room: number; readonly grip: number // room: half the space it wants round itself; grip: how close to an enemy's edge it must stay to fight
  moving = false; vx = 0; vy = 0; wx = 0; wy = 0; hasW = false; think = 0
  gx = 0; gy = 0; short = 0; way: Way | null = null // where it is going now
  pack: Pack | null = null; left = 0; crew = -1 // left: px to go; crew: hull it walks to
  fx = 0; fy = 0; ax = 0; ay = 0 // pushes of this tick, sidestep for the next
  berth: { f: Body; x: number; y: number; way: Way; until: number } | null = null // its own place round a building under attack
  flank = 0; hand = 1 // until when, and on which side, it walks round the friends in front
  slip = 0; squeeze = 0; shoved = 0; stall = 0; mx = 0; my = 0; atEnd = 0
  // orders
  tx = 0; ty = 0; tway: Way | null = null; pend = false; list: Task[] = []
  foe: Body | null = null; chase: Body | null = null; repath = 0; ban = -1; banUntil = 0; lx = 0; ly = 0
  postX = 0; postY = 0; returns = 0; campX = 0; campY = 0 /* where it was told to stand; post: where it stands now, a little aside */; away = false; home = false
  ready = 0; loud = 0; stun = 0; rest = 0; setting = 0; want = false; alarm = 0
  unfold = 0; halt = 0 /* last tick it stood on its site, turning */; site: { cx: number; cy: number } | null = null // an Arche on its way to become a Comptoir, or busy at it
  phase = 0; dock = -1; vein = -1; told = false; hintX = -1; hintY = -1; timer = 0

  constructor(id: number, def: number, d: Def, army: Army, x: number, y: number) {
    this.id = id; this.def = def; this.d = d; this.army = army; this.hp = d.hp
    this.x = this.px = Math.round(x * FP); this.y = this.py = Math.round(y * FP)
    this.radius = d.radius; this.air = !!d.air; this.layer = d.hover ? 1 : 0; this.size = sizeOf(d.radius); this.hard = Math.min(d.radius, this.size * (CELL / 2) - 5)
    this.room = d.radius < 40 ? d.radius : d.radius * (d.traits.includes('harvest') ? 1.08 : d.air || (d.weapon && d.weapon.range < 150) ? 1.1 : 1.3); this.grip = d.weapon ? d.weapon.range * 0.85 : 1e4
  }
  get mobile(): boolean { return this.d.kind === 'unit' }
  /** Distance in px from a point (px) to the edge of this body. */
  gap(x: number, y: number): number {
    let dx = this.x / FP - x, dy = this.y / FP - y
    if (this.d.kind === 'unit') return Math.sqrt(dx * dx + dy * dy) - this.d.radius
    dx = Math.max(0, Math.abs(dx) - this.d.w! * CELL / 2); dy = Math.max(0, Math.abs(dy) - this.d.h! * CELL / 2)
    return Math.sqrt(dx * dx + dy * dy)
  }
}

/** 0..65535, 0 = east, counter-clockwise on screen. Within half a degree, without trigonometry. */
export function angle(dx: number, dy: number): number {
  const ax = Math.abs(dx), ay = Math.abs(dy)
  if (!ax && !ay) return 0
  const t = ax > ay ? ay / ax : ax / ay, a = t * (8192 + 2847 * (1 - t))
  let r = ax > ay ? a : 16384 - a
  if (dx < 0) r = 32768 - r
  if (dy > 0) r = 65536 - r
  return Math.round(r) & 65535
}
