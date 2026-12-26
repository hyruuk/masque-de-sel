// How soldiers die. The weapon decides: a ball folds them, a sniper takes the head, a sabre cuts them in two, a shell tears them apart, fire makes them run, a harpoon nails them down.
// Only the picture: the simulation has already forgotten them.
import { type Container, Rectangle, Sprite, Texture } from 'pixi.js'
import type { Effects } from './effects.ts'
import { canvas, type FxArt } from './fxart.ts'
import type { Mover } from './motion.ts'
import type { Death, Film } from './looks.ts'
import { K, LIFT, PPU, type Frame, type Sheets } from './sheets.ts'
import { Swarm } from './swarm.ts'

const TAU = Math.PI * 2, HIP = 0.74 * LIFT, NECK = 1.24 * LIFT, HEADS = 16, MAX = 260
const rnd = (a = 1, b = 0) => b + Math.random() * (a - b), any = <T>(l: readonly T[]) => l[Math.floor(Math.random() * l.length)]
export type End = 'shot' | 'head' | 'blade' | 'blast' | 'burn' | 'pierce'
/** The baked pieces, set `morceaux-<army>`, pictures PP-VV. Loose ones: VV = eighths of a tumble. */
const BAKED = { skull: [1], hatted: [0], arm: [2], boot: [3], ribs: [4], meat: [5, 6, 7], gun: [8], hat: [9] } as const
/** Halves of a soldier, from 10 on, ten for each of the three persons: +0 to 2 tumbling, +3 to 5 upright, +6 to 8 lying on the back (VV = heading / 2). `z` = height of the centre when upright, px. */
const HALF = { top: { n: 0, z: (71 / PPU) * LIFT }, legs: { n: 1, z: (34 / PPU) * LIFT }, headless: { n: 2, z: (50 / PPU) * LIFT } } as const
/** Those whose halves are baked; the ladies are still cut out of their own picture. */
const HALVED = /^(pelerin|harponneur)-/
/** What a weapon does to flesh, by the unit or tower that carries it. */
const ENDS: Record<string, End> = { veuve: 'head', penitent: 'blade', harponneur: 'pierce', brulesel: 'burn' }
export const ending = (id: string, splash: number): End => ENDS[id] ?? (splash >= 40 ? 'blast' : 'shot')

/** Sets of the deaths keyed for a unit. */
export const deaths = (id: string, army: number, film?: Film) => Object.keys(film?.deaths ?? {}).map(d => `${id}-${d}-${army === 1 ? 'teal' : 'red'}`)

/** The soldier who dies: its picture, where it stands, where it looks. */
export interface Victim { set: string; chute: string; falls: number; person: number; walk: number; head: number; f: Frame; mid: number; x: number; y: number; id: string; army: number; film?: Film }

/** Something that was a soldier, or a part of one. `h` = height above the ground, `len` = px from the pivot up to the open wound. */
interface Piece {
  s: Sprite; cap: Sprite | null; mode: 'stand' | 'fly' | 'film' | 'run'; x: number; y: number; h: number; vx: number; vy: number; vh: number; rot: number; spin: number; age: number
  hold: number; time: number; way: number; len: number; spurt: number; next: number; scale: number; bled: number; v: Victim | null; film: Death | null; name: string; /** What to do when a big one is down: its picture then goes. */ done: ((stays: Sprite | null) => void) | null; key: string; dir: number; bounced: boolean
  /** Baked pieces: the set, the picture, the view and how fast it turns; `half` = lies down at the end; `up` = height of its centre while it stands. */
  set: string; pic: number; view: number; roll: number; half: number; up: number; small: number
}
/** Kinds of loose pieces in the drawn sheet. */
const BITS = { meat: [0, 1, 2], ribs: [3], bone: [4], arm: [5], boot: [6], skull: [7], hat: [8], harpoon: [9], gash: [10] } as const

export class Gore {
  readonly stains: Swarm; private pieces: Piece[] = []; private readonly bits: Texture[]; private readonly cuts = new Map<string, Texture>(); private n = 0
  private readonly fx: Effects; private readonly mover: Mover; private readonly sheets: Sheets; private readonly actors: Container
  constructor(_art: FxArt, sheets: Sheets, fx: Effects, mover: Mover, actors: Container) { this.fx = fx; this.mover = mover; this.sheets = sheets; this.actors = actors; this.bits = drawBits(); this.stains = new Swarm(drawStains(), 7, 5000, true) }
  clear() { this.pieces = []; this.stains.clear() }

  // Blood
  /** A stain on the ground. `a` = the way it was thrown, `long` = how far it is drawn out. */
  private stain(x: number, y: number, r: number, a = rnd(TAU), long = 1, alpha = 0.9) { this.stains.add(x, y * K, Math.cos(a) * r * long, Math.sin(a) * r * long * K, 0, 0, 1 / long, 110, alpha, long > 1.6 ? 4 + Math.floor(rnd(2)) : Math.floor(rnd(4))) }
  /** Blood thrown one way: drops in the air, long stains where they come down. */
  private spray(x: number, y: number, h: number, dx: number, dy: number, n: number, force: number) {
    this.mover.drops(x, y, h, n, dx, dy, force); const a = Math.atan2(dy, dx)
    for (let i = 0; i < n / 3; i++) { const b = a + rnd(0.45, -0.45), q = force * rnd(0.75, 0.15); this.fx.later(0.12 + q / 900, () => this.stain(x + Math.cos(b) * q, y + Math.sin(b) * q, rnd(9, 3), b, rnd(3.4, 1.7))) }
  }
  private mist(x: number, y: number, h: number, size: number) { for (let i = 0; i < 3; i++) this.mover.puff(x + rnd(12, -12), y, h + rnd(10, -10), size * rnd(1.2, 0.7), rnd(0.7, 0.4), 0.75, rnd(40, -40), rnd(6, -30), 0x8c1218, true) }
  /** A pool that spreads under a body for a few seconds. */
  private pool(x: number, y: number, r: number) { const a = rnd(TAU); for (let i = 0; i < 12; i++) this.fx.later(i * i * 0.035, () => { const q = r * (0.35 + 0.65 * Math.sqrt(i / 11)) * 1.25; this.stains.add(x + i * 0.4, (y + i * 0.3) * K, Math.cos(a) * q, Math.sin(a) * q * K, 0, 0, 0.8, 110, 0.6, 6) }) }

  // Bodies
  /** The part of a picture between two heights above the ground (px), and its place. */
  private slice(v: Victim, key: string, f: Frame, lo: number, hi: number): Texture | null {
    const r = f.texture.frame, row = (z: number) => Math.round(Math.max(0, Math.min(r.height, f.ay * r.height + (v.mid * LIFT - z) / f.scale))), a = row(hi), b = row(lo); if (b - a < 3) return null
    const id = `${key}/${a}/${b}`; let t = this.cuts.get(id); if (!t || t.source !== f.texture.source) { t = new Texture({ source: f.texture.source, frame: new Rectangle(r.x, r.y + a, r.width, b - a) }); this.cuts.set(id, t) } return t
  }
  private piece(t: Texture, scale: number, mode: Piece['mode'], x: number, y: number): Piece {
    if (this.pieces.length > MAX) this.lay(this.pieces.shift()!)
    const s = new Sprite(t); s.scale.set(scale); this.actors.addChild(s)
    const p: Piece = { s, cap: null, mode, x, y, h: 0, vx: 0, vy: 0, vh: 0, rot: 0, spin: 0, age: 0, hold: 0, time: 0.4, way: 1, len: 0, spurt: 0, next: 0, scale, bled: 0, v: null, film: null, name: '', done: null, key: '', dir: 0, bounced: false, set: '', pic: 0, view: 0, roll: 0, half: -1, up: 0, small: 1 }
    this.pieces.push(p); return p
  }
  /** Raw flesh over a cut. */
  private wound(p: Piece, len: number, size: number) { const c = new Sprite(this.bits[BITS.gash[0]]); c.anchor.set(0.5); c.scale.set(size / 58, size / 74); this.actors.addChild(c); p.cap = c; p.len = len }
  /** Puts the right baked picture on a piece. */
  private show(p: Piece) { const f = this.sheets.frame(`${p.set}/${String(p.pic).padStart(2, '0')}-0${((Math.floor(p.view) % 8) + 8) % 8}`); if (!f) return; if (p.s.texture !== f.texture) p.s.texture = f.texture; p.s.anchor.set(f.ax, f.ay + p.up / f.scale / f.texture.frame.height); p.scale = f.scale * p.small }
  /** Half a soldier: `flying`, or still on its feet. */
  private half(set: string, v: Victim, which: keyof typeof HALF, flying: boolean): Piece {
    const p = this.piece(Texture.EMPTY, 1, flying ? 'fly' : 'stand', v.x, v.y), h = HALF[which]; p.set = set; p.half = 10 + (v.person % 3) * 10 + h.n + 6; p.pic = p.half - (flying ? 6 : 3); p.view = flying ? rnd(8) : Math.round(v.head / 2) % 8; if (flying) p.h = h.z; else p.up = h.z; this.show(p); return p
  }
  private bit(kind: keyof typeof BITS | 'gun' | 'hatted', x: number, y: number, h: number, size: number, dx: number, dy: number, force: number, set = '') {
    const own = kind in BAKED && set, p = this.piece(own ? Texture.EMPTY : this.bits[any(BITS[kind as 'meat'] ?? BITS.bone)], size / 64, 'fly', x, y), a = Math.atan2(dy, dx) + rnd(1.1, -1.1), q = force * rnd(1, 0.35); p.s.anchor.set(0.5); p.h = h; p.vx = Math.cos(a) * q; p.vy = Math.sin(a) * q; p.vh = rnd(330, 130) * Math.min(1.25, force / 170); p.rot = rnd(TAU); p.spin = rnd(15, 5) * (Math.random() < 0.5 ? -1 : 1); p.bled = kind === 'hat' || kind === 'harpoon' || kind === 'gun' ? 0 : 1
    if (own) { p.set = set; if (kind === 'meat') p.small = Math.min(1, size / 22); p.pic = any(BAKED[kind as 'meat']); p.view = rnd(8); p.roll = p.spin; p.spin *= 0.12; p.rot = rnd(0.6, -0.6); this.show(p) }
  }

  /** One soldier dies. (dx, dy) = the way the blow goes, `near` 0..1 = how close the blast was. */
  die(v: Victim, end: End, dx: number, dy: number, near: number) {
    const { x, y, f, set, person, walk, head } = v, key = `${set}/${person * walk}-${head}`, foot = f.ay + (v.mid * LIFT) / f.scale / f.texture.frame.height, bits = set.endsWith('-teal') ? 'morceaux-teal' : 'morceaux-red', baked = this.sheets.has(bits) ? bits : '', mine = `${v.id}-morceaux-${v.army === 1 ? 'teal' : 'red'}`, whole = this.sheets.has(mine) ? mine : HALVED.test(set) ? baked : ''
    if (end === 'blast') {
      const force = 120 + 190 * near; this.mist(x, y, 34, 70); this.mist(x, y, 20, 90); this.spray(x, y, 36, dx, dy, 18, force); this.stain(x, y, rnd(34, 24), rnd(TAU), 1)
      if (whole && near > 0.62) { // nothing left in one piece
        for (const [k, h, q] of [['ribs', 44, 0.7], ['hatted', 62, 1.1], ['arm', 46, 1.3], ['arm', 46, 1], ['boot', 18, 0.9], ['boot', 18, 1.2], ['gun', 40, 1.2]] as const) this.bit(k, x, y, h, 30, dx, dy, force * q, baked)
        for (let i = 0; i < 6; i++) this.bit('meat', x, y, rnd(46, 12), rnd(20, 11), dx, dy, force * 1.2, baked)
        this.pool(x, y, 40); return
      }
      if (whole) for (const [k, up] of [['legs', 0.6], ['top', 1.1]] as const) { const p = this.half(whole, v, k, true), a = Math.atan2(dy, dx) + rnd(0.7, -0.7), q = force * rnd(1.1, 0.5); p.vx = Math.cos(a) * q; p.vy = Math.sin(a) * q; p.vh = (170 + 210 * near) * up * rnd(1.15, 0.8); p.roll = rnd(15, 9) * (dx < 0 ? -1 : 1); p.bled = 2 }
      else for (const [lo, hi, up] of [[-30, HIP, 0.5], [HIP, NECK, 1], [NECK, 90, 1.25]] as const) {
        const t = this.slice(v, key, f, lo, hi); if (!t) continue; const p = this.piece(t, f.scale, 'fly', x, y), a = Math.atan2(dy, dx) + rnd(0.7, -0.7), q = force * rnd(1.1, 0.5)
        p.s.anchor.set(f.ax, 0.5); p.h = (Math.max(0, lo) + Math.min(hi, 68)) / 2; p.vx = Math.cos(a) * q; p.vy = Math.sin(a) * q; p.vh = (170 + 210 * near) * up * rnd(1.15, 0.8); p.spin = rnd(13, 5) * (dx < 0 ? -1 : 1); p.bled = 2; this.wound(p, lo > 0 ? -10 : 12, lo === NECK ? 18 : 34)
      }
      this.bit('arm', x, y, 40, 30, dx, dy, force * 1.2, baked); this.bit('boot', x, y, 14, 28, dx, dy, force, baked); if (!baked) this.bit('ribs', x, y, 34, 28, dx, dy, force * 0.8); this.bit('bone', x, y, 24, 22, dx, dy, force * 1.2)
      for (let i = 0; i < 4; i++) this.bit('meat', x, y, rnd(46, 12), rnd(20, 11), dx, dy, force * 1.1, baked)
      return
    }
    if (end === 'blade') {
      const legs = whole ? null : this.slice(v, key, f, -30, HIP), top = whole ? null : this.slice(v, key, f, HIP, 90), way = dx < 0 ? -1 : 1; this.spray(x, y, HIP, dx, dy, 20, 190); this.mist(x, y, HIP, 60)
      if (whole) {
        const p = this.half(whole, v, 'legs', false), q = this.half(whole, v, 'top', true); p.hold = rnd(0.95, 0.6); p.time = 0.34; p.way = -way; p.dir = Math.atan2(dy * 0.5, -way); p.spurt = 1.3; p.vx = dx * 10; p.vy = dy * 10; p.len = HIP - 2
        q.pic += 3; q.view = Math.round(v.head / 2) % 8; q.vx = dx * rnd(105, 75); q.vy = dy * rnd(105, 75); q.vh = rnd(140, 80); q.spin = way * rnd(4.2, 3); q.dir = Math.atan2(dy, dx); q.bled = 3; this.bit('gun', x, y, 40, 30, dx, dy, 90, baked)
      }
      if (legs) { const p = this.piece(legs, f.scale, 'stand', x, y); p.s.anchor.set(f.ax, HIP / f.scale / legs.frame.height) /* the boots reach below the point where it stands */; p.hold = rnd(0.9, 0.55); p.time = 0.38; p.way = -way; p.spurt = 1; p.vx = dx * 10; p.vy = dy * 10; this.wound(p, HIP - 2, 38) }
      if (top) { const p = this.piece(top, f.scale, 'fly', x, y); p.s.anchor.set(f.ax, 0.62); p.h = HIP + 14; p.vx = dx * rnd(105, 70); p.vy = dy * rnd(105, 70); p.vh = rnd(150, 90); p.spin = way * rnd(5.5, 3.5); p.bled = 3; this.wound(p, -15, 38) }
      this.bit('meat', x, y, HIP, 18, dx, dy, 110, baked); this.bit('meat', x, y, HIP, 13, dx, dy, 150, baked); return
    }
    if (end === 'head') {
      const t = whole ? null : this.slice(v, key, f, -30, NECK), off = !!baked && Math.random() < 0.5; this.mist(x, y, NECK + 8, 62); this.spray(x, y, NECK + 8, dx, dy, 22, 250)
      if (whole) { const p = this.half(whole, v, 'headless', false); p.hold = rnd(0.85, 0.45); p.time = 0.42; p.way = dx < 0 ? -1 : 1; p.dir = Math.atan2(dy, dx); p.spurt = 1.8; p.vx = dx * 22; p.vy = dy * 22; p.len = NECK - 2 }
      if (off) this.bit('hatted', x, y, NECK + 8, 26, dx, dy, 190, baked); else this.bit('hat', x, y, NECK + 16, 34, dx * 0.4, dy * 0.4, 110, baked); for (let i = 0; i < 3; i++) this.bit('meat', x, y, NECK + 6, rnd(13, 8), dx, dy, 220, baked)
      if (t) { const p = this.piece(t, f.scale, 'stand', x, y); p.s.anchor.set(f.ax, NECK / f.scale / t.frame.height); p.hold = rnd(0.75, 0.4); p.time = 0.45; p.way = dx < 0 ? -1 : 1; p.spurt = 1.6; p.vx = dx * 22; p.vy = dy * 22; this.wound(p, NECK - 2, 20) } return
    }
    if (end === 'burn') { const p = this.piece(f.texture, f.scale, 'run', x, y); p.s.anchor.set(f.ax, foot); p.v = v; p.time = rnd(1.9, 1.1); p.key = `mort${this.n++}`; p.dir = Math.atan2(dy, dx) + rnd(0.9, -0.9); return }
    // A ball in the body, or a harpoon through it
    const nailed = end === 'pierce', p = this.piece(f.texture, f.scale, 'film', x, y), push = nailed ? rnd(290, 220) : rnd(95, 60); p.s.anchor.set(f.ax, foot); p.v = v; p.hold = nailed ? 0.05 : rnd(0.3, 0.14); p.time = nailed ? 0.32 : 0.46; p.way = dx < 0 ? -1 : 1; p.vx = dx * push; p.vy = dy * push; p.spurt = 0.7; p.len = 36; this.cast(p, v, nailed)
    this.spray(x, y, 38, dx, dy, nailed ? 16 : 13, nailed ? 210 : 170); this.mist(x, y, 38, nailed ? 46 : 38); this.bit('meat', x, y, 38, rnd(11, 7), dx, dy, 170, baked)
    if (nailed) { const q = new Sprite(this.bits[BITS.harpoon[0]]); q.anchor.set(0.62, 0.5); q.scale.set(1); q.rotation = Math.atan2(dy * K, dx); this.actors.addChild(q); p.cap = q; p.key = 'harpoon' }
  }

  step(dt: number) {
    this.stains.step(dt); if (dt <= 0) return
    for (let i = this.pieces.length - 1; i >= 0; i--) if (this.move(this.pieces[i], dt)) { const p = this.pieces[i]; this.pieces.splice(i, 1); this.lay(p) }
  }
  /** Chooses a keyed death among those of this person, if its pictures are loaded: a harpoon throws him on his back whenever he can. */
  private cast(p: Piece, v: Victim, back: boolean) {
    const all = v.film?.deaths; if (!all) return; const c = v.army === 1 ? 'teal' : 'red', own = (v.film!.who?.[v.person] ?? Object.keys(all)).filter(d => all[d] && this.sheets.has(`${v.id}-${d}-${c}`)); if (!own.length) return
    const d = back ? own.reduce((a, b) => (all[b].push > all[a].push ? b : a)) : any(own), f = all[d]; p.film = f; p.name = `${v.id}-${d}-${c}`; p.hold = 0; p.time = f.t.reduce((a, b) => a + b, 0); p.vx *= f.push; p.vy *= f.push; this.play(p)
  }
  /** A big one goes down, picture by picture; `boom` when it bursts, `done` when it lies there. Returns false if its fall is not baked or not loaded. */
  topple(v: Victim, boom: () => void, done: (stays: Sprite | null) => void): boolean {
    const f = v.film?.chute, set = `${v.id}-chute-${v.army === 1 ? 'teal' : 'red'}`; if (!f || !this.sheets.has(set)) return false
    const p = this.piece(v.f.texture, v.f.scale, 'film', v.x, v.y); p.v = v; p.name = set; p.film = { t: f.t, at: [0, 0], push: 0, down: 99 }; p.done = done
    let u = 0; for (let k = 0; k < (f.boom ?? f.t.length); k++) u += f.t[k] ?? 0; this.fx.later(u, boom); this.play(p); return true
  }
  /** Shows the picture of the moment; true when only the last is left. */
  private play(p: Piece): boolean {
    const v = p.v!, { t, down } = p.film!, eight = this.sheets.eight(p.name); let k = 0, u = p.age; while (k < t.length && u >= t[k]) u -= t[k++]
    const f = this.sheets.frame(`${p.name}/${String(v.person * (t.length + 1) + k).padStart(2, '0')}-${String(eight ? Math.round(v.head / 2) % 8 : v.head).padStart(2, '0')}`), s = p.s
    if (f && (s.texture !== f.texture || !p.age)) { s.texture = f.texture; s.anchor.set(f.ax, f.ay + (v.mid * LIFT) / f.scale / f.texture.frame.height); p.scale = f.scale }
    if (k >= down && p.spurt) { p.spurt = 0; const [x, y] = this.where(p); this.mover.puff(x, y + 3, 2, 40, 0.8, 0.5, 0, -8); this.stain(x, y, rnd(16, 10), rnd(TAU), rnd(1.8, 1)) }
    return k >= t.length
  }
  /** Where the wound of a body on the ground is. */
  private where(p: Piece): [number, number] { const [f, l] = p.film!.at, a = ((Math.round(p.v!.head / 2) % 8) / 8) * TAU, c = Math.cos(a), s = -Math.sin(a); return [p.x + c * f + s * l, p.y + s * f - c * l] }
  private bleed(p: Piece) { const [x, y] = this.where(p); this.pool(x, y, 48) }
  /** Moves a piece; true when it has come to rest. */
  private move(p: Piece, dt: number): boolean {
    p.age += dt; const { s } = p; let done = false, squash = 1, sway = 0
    if (p.mode === 'fly') {
      p.vh -= 900 * dt; p.h += p.vh * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.spin * dt; if (p.set) { p.view += p.roll * dt; this.show(p) }
      if (p.bled && (p.next -= dt) < 0) { p.next = 0.045; this.mover.drops(p.x, p.y, p.h, p.bled, p.vx / 400, p.vy / 400, 34) }
      if (p.h <= 0 && p.vh < 0) {
        p.h = 0; const hard = -p.vh; if (p.bled) this.stain(p.x, p.y, 5 + p.bled * 5 + rnd(5), Math.atan2(p.vy, p.vx), rnd(2, 1)); this.mover.puff(p.x, p.y + 3, 2, 22 + p.bled * 8, 0.7, 0.4, 0, -10)
        if (!p.bounced && hard > 110) { p.bounced = true; p.vh = hard * 0.3; p.vx *= 0.5; p.vy *= 0.5; p.spin *= 0.45; p.roll *= 0.45; if (p.half >= 0) this.down(p, p.dir || Math.atan2(p.vy, p.vx)) } else { if (p.half >= 0) this.down(p, p.dir || Math.atan2(p.vy, p.vx)); if (p.bled > 1) this.pool(p.x, p.y, 22 + p.bled * 6); done = true }
      }
    } else {
      const q = Math.exp(-dt * (p.mode === 'film' ? 5.5 : 3)); p.vx *= q; p.vy *= q; p.x += p.vx * dt; p.y += p.vy * dt; const k = Math.max(0, Math.min(1, (p.age - p.hold) / p.time))
      if (p.spurt && k < 0.9 && (p.next -= dt) < 0) { // the heart still beats: one jet, a pause, a weaker one
        p.next = 0.05; const beat = Math.max(0, Math.sin(p.age * 17)) * Math.exp(-p.age * 1.1); if (beat > 0.25) { const L = p.len * Math.cos(p.rot), X = p.x + Math.sin(p.rot) * p.len; this.mover.drops(X, p.y, L, Math.ceil(3 * p.spurt), rnd(0.35, -0.35), 0, 70 + 130 * beat * p.spurt); if (Math.random() < 0.5) this.fx.later(0.35, () => this.stain(X + rnd(26, -26), p.y + rnd(18, -18), rnd(6, 2.5))) }
      }
      if (p.mode === 'stand') { sway = k > 0 ? 0 : 0.07 * Math.sin(p.age * 21) * Math.min(1, p.age * 6); p.rot = p.way * 1.5 * k * k * k; squash = 1 - 0.18 * k; done = k >= 1; if (done && p.half >= 0) { const X = p.x + p.way * p.up * 0.8; this.down(p, p.dir); p.x = X; squash = 1 } }
      else if (p.film) done = this.play(p)
      else if (p.mode === 'film') {
        const v = p.v!; { const f = !v.falls ? null : this.sheets.frame(`${v.chute}/${String(v.person * v.falls + Math.min(v.falls - 1, Math.floor(k * v.falls))).padStart(2, '0')}-${String(v.head).padStart(2, '0')}`); if (f && s.texture !== f.texture) { s.texture = f.texture; s.anchor.set(f.ax, f.ay + (v.mid * LIFT) / f.scale / f.texture.frame.height); p.scale = f.scale } if (!f) { p.rot = p.way * 1.45 * k * k; squash = 1 - 0.2 * k } } // its falling pictures may not be loaded yet
        sway = p.way * 0.3 * Math.exp(-p.age * 9) * Math.min(1, p.age * 40); done = k >= 1
      } else done = this.blaze(p, dt)
      if (done) { for (let i = 0; i < 3; i++) this.mover.puff(p.x + p.way * i * 16, p.y + 3, 2, 36, 0.8, 0.45, p.way * 16, -8); if (p.done) return true; if (p.film) this.bleed(p); else if (p.mode !== 'run') this.pool(p.x + Math.sin(p.rot) * p.len * 0.8, p.y, p.mode === 'stand' ? 44 : 48) }
    }
    s.position.set(p.x, p.y * K - p.h); s.rotation = p.rot + sway; s.scale.set(p.scale, p.scale * squash); s.zIndex = p.y
    const c = p.cap; if (c) { const a = p.rot + sway; c.zIndex = p.y + 0.02; if (p.key === 'harpoon') { c.position.set(p.x, p.y * K - 34 * (1 - Math.min(1, p.age / 0.4) * 0.8)); if (p.age > 0.1) c.rotation += (0.9 * p.way + (p.way < 0 ? Math.PI : 0) - c.rotation) * Math.min(1, dt * 3) } else { c.position.set(p.x + Math.sin(a) * p.len, p.y * K - p.h - Math.cos(a) * p.len * squash); c.rotation = a } }
    return done
  }
  /** Half a soldier comes to lie on its back, the head (or the wound) towards `a`. */
  private down(p: Piece, a: number) { p.pic = p.half; p.view = Math.round(((Math.atan2(-Math.sin(a), Math.cos(a)) + Math.PI) / TAU) * 8); p.up = 0; p.h = 0; p.rot = rnd(0.12, -0.12); p.spin = 0; p.roll = 0; this.show(p) }
  /** A soldier on fire runs wherever its legs take it, then drops, black. */
  private blaze(p: Piece, dt: number): boolean {
    const v = p.v!, k = p.age / p.time, fast = k < 0.85 ? 105 : 105 * Math.max(0, (1 - k) / 0.15); p.dir += Math.sin(p.age * 5 + p.time * 40) * 3.2 * dt; p.x += Math.cos(p.dir) * fast * dt; p.y += Math.sin(p.dir) * fast * dt
    const hd = ((Math.round((-p.dir / TAU) * HEADS) % HEADS) + HEADS) % HEADS, f = this.sheets.frame(`${v.set}/${String(v.person * v.walk + (Math.floor(p.age * v.walk * 2.2) % v.walk)).padStart(2, '0')}-${String(hd).padStart(2, '0')}`)
    if (f) { p.s.texture = f.texture; p.s.anchor.set(f.ax, f.ay + (v.mid * LIFT) / f.scale / f.texture.frame.height); p.scale = f.scale }
    const l = Math.max(0.13, 1 - k * 1.1), g = Math.floor(255 * l); p.s.tint = (Math.min(255, g + 26) << 16) | (g << 8) | Math.floor(g * 0.9)
    const fall = Math.max(0, (k - 0.85) / 0.15); p.way = Math.cos(p.dir) < 0 ? -1 : 1; p.rot = p.way * (1.45 * fall * fall + 0.1 * Math.sin(p.age * 19) * (1 - fall))
    this.fx.burn(p.key, p.x, p.y, 0.55 * (1 - fall * 0.7), 32, p.y + 1, 1); if (k < 1) return false
    this.fx.leave(p.x + p.way * 22, p.y, 24, 3 + rnd(3)); return true
  }
  /** What has come to rest joins the ground. */
  private lay(p: Piece) {
    const s = p.s; if (s.destroyed) return; if (p.done && !p.v?.film?.chute?.stays) { p.done(null); s.destroy(); return } s.removeFromParent(); s.tint = p.mode === 'run' ? 0x2a201e : 0xc8b4ac; s.zIndex = 0; this.fx.keep(s); p.done?.(s)
    if (p.cap && !p.cap.destroyed) { p.cap.removeFromParent(); this.fx.keep(p.cap) }
  }
}

/** Six stains in a row: four splashes, two long ones thrown along x. */
function drawStains(): Texture {
  const S = 96, [c, g] = canvas(S * 7, S); let seed = 7; const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  for (let i = 0; i < 6; i++) {
    g.save(); g.beginPath(); g.rect(i * S, 0, S, S); g.clip(); g.translate(i * S + S / 2, S / 2); const long = i > 3
    for (const [tone, k] of [['rgba(58,4,8,.92)', 1], ['rgba(104,8,14,.75)', 0.72]] as const) {
      g.fillStyle = tone; seed = 1234 + i * 77
      if (long) { g.beginPath(); g.moveTo(-42 * k, 0); g.quadraticCurveTo(0, -13 * k, 26 * k, -11 * k); g.arc(27 * k, 0, 12 * k, -1.5, 1.5); g.quadraticCurveTo(0, 13 * k, -42 * k, 0); g.fill(); for (let j = 0; j < 7; j++) { g.beginPath(); g.ellipse(-20 + r() * 60, (r() - 0.5) * 60, (2 + r() * 6) * k, (1 + r() * 2) * k, 0, 0, 7); g.fill() } }
      else {
        g.beginPath(); for (let j = 0; j <= 40; j++) { const a = (j / 40) * TAU, q = (21 + 5 * Math.sin(a * 3 + i) + 4 * Math.sin(a * 5 + i * 2) + r() * 2.5) * k; g.lineTo(Math.cos(a) * q, Math.sin(a) * q) } g.fill()
        for (let j = 0; j < 9; j++) { const a = r() * TAU, q = 26 + r() * 17, w = 1.5 + r() * 4; g.save(); g.rotate(a); g.beginPath(); g.ellipse(q * 0.8, 0, q * 0.32 * k, w * 0.45 * k, 0, 0, 7); g.ellipse(q, 0, w * k, w * 0.8 * k, 0, 0, 7); g.fill(); g.restore() }
      }
    }
    g.fillStyle = 'rgba(255,150,140,.16)'; g.beginPath(); g.ellipse(long ? 22 : -7, -6, 7, 2.5, -0.4, 0, 7); g.fill(); g.restore()
  }
  // The seventh: a pool, smooth, thick, with a wet edge
  g.save(); g.translate(6 * S + S / 2, S / 2); for (const [tone, k] of [['rgba(48,3,7,.9)', 1], ['rgba(88,6,12,.8)', 0.88], ['rgba(110,10,16,.5)', 0.6]] as const) { g.fillStyle = tone; g.beginPath(); for (let j = 0; j <= 60; j++) { const a = (j / 60) * TAU, q = (36 + 4 * Math.sin(a * 2 + 1) + 3.5 * Math.sin(a * 3) + 2 * Math.sin(a * 5 + 2)) * k; g.lineTo(Math.cos(a) * q, Math.sin(a) * q) } g.fill() }
  g.strokeStyle = 'rgba(255,190,180,.3)'; g.lineWidth = 1.6; g.beginPath(); g.arc(0, 0, 25, 3.5, 4.6); g.stroke(); g.restore()
  const t = Texture.from(c); t.source.autoGenerateMipmaps = true; t.source.autoGarbageCollect = false; return t
}
/** Loose pieces, 64 px each, until the baked ones are there. */
function drawBits(): Texture[] {
  const S = 64, [c, g] = canvas(S * 11, S), at = (i: number, f: () => void) => { g.save(); g.translate(i * S + 32, 32); f(); g.restore() }
  const flesh = (r: number, w: number, h: number) => { const l = g.createRadialGradient(-w * 0.3, -h * 0.4, 1, 0, 0, Math.max(w, h)); l.addColorStop(0, '#a02a28'); l.addColorStop(0.45, '#6a1014'); l.addColorStop(1, '#2a0406'); g.fillStyle = l; g.beginPath(); for (let j = 0; j <= 24; j++) { const a = (j / 24) * TAU, q = 1 + 0.16 * Math.sin(a * 3 + r) + 0.11 * Math.sin(a * 7 + r * 3); g.lineTo(Math.cos(a) * w * q, Math.sin(a) * h * q) } g.fill() }
  const line = (pts: number[], w: number, color: string) => { g.strokeStyle = color; g.lineWidth = w; g.lineCap = 'round'; g.lineJoin = 'round'; g.beginPath(); for (let i = 0; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1]); g.stroke() }
  for (const i of [0, 1, 2]) at(i, () => { flesh(i * 2.1, 24 - i * 2, 17 + i * 2); line([-9, 3, 2, -3, 12, 1], 3, 'rgba(240,190,170,.55)'); g.fillStyle = '#efe2c8'; if (i !== 1) { g.beginPath(); g.ellipse(10, 5, 5, 3.4, 0.4, 0, 7); g.fill() } })
  at(3, () => { flesh(1, 25, 17); flesh(2.4, 19, 13); g.strokeStyle = '#3a0608'; for (const k of [0, 1]) for (let q = 0; q < 5; q++) { g.strokeStyle = k ? '#cdb596' : '#3a0608'; g.lineWidth = k ? 2.2 : 4.4; g.lineCap = 'round'; g.beginPath(); g.arc(-16 + q * 7.5, 4, 13 - Math.abs(q - 2), 3.7 + q * 0.06, 5.2 - (q % 2) * 0.35); g.stroke() } line([-20, 6, 18, 8], 4, '#a08468') })
  at(4, () => { line([-20, 4, 18, -4], 8, '#5a3a30'); line([-20, 3, 18, -5], 5.5, '#efe3cb'); g.fillStyle = '#efe3cb'; for (const [x, y] of [[-22, -1], [-20, 7], [20, -9], [21, 0]]) { g.beginPath(); g.arc(x, y, 5, 0, 7); g.fill() } g.translate(-20, 3); flesh(2, 7, 7) })
  at(5, () => { line([-20, 6, 0, -5, 12, 1], 15, '#2a0d0e'); line([-20, 5, 0, -6, 11, 0], 12, '#8c1c1a'); line([-14, 0, 0, -9], 3, 'rgba(255,150,120,.35)'); line([12, 0, 22, 5], 8, '#c99a7c'); line([20, 3, 27, 2], 3, '#c99a7c'); line([20, 6, 26, 9], 3, '#c99a7c'); g.translate(-23, 7); flesh(4, 8, 8) })
  at(6, () => { line([-2, -20, 0, 14], 15, '#17100f'); line([-2, -20, 0, 14], 12, '#4a3226'); line([0, 17, 16, 19], 12, '#17100f'); line([0, 16, 15, 18], 9, '#5c4030'); line([-5, -12, -4, 8], 2.5, 'rgba(255,220,180,.25)'); g.translate(-2, -22); flesh(3, 9, 7) })
  at(7, () => { flesh(5, 17, 15); g.fillStyle = '#a9826a'; g.beginPath(); g.ellipse(-4, 1, 12, 13, 0.2, 0, 7); g.fill(); g.fillStyle = '#231411'; g.beginPath(); g.ellipse(-5, -5, 14, 10, 0.25, 0, 7); g.fill(); for (let q = 0; q < 6; q++) line([-14 + q * 4, -4, -19 + q * 4, 8 + (q % 3) * 3], 3, '#231411'); g.translate(9, 3); flesh(1, 9, 10) })
  at(8, () => { g.fillStyle = '#120d0d'; g.beginPath(); g.moveTo(-28, 7); g.quadraticCurveTo(-14, -17, 0, -15); g.quadraticCurveTo(14, -17, 28, 7); g.quadraticCurveTo(0, 17, -28, 7); g.fill(); g.fillStyle = '#3a2c28'; g.beginPath(); g.ellipse(0, -3, 13, 9, 0, 0, 7); g.fill(); line([-25, 6, 0, 12, 25, 6], 2.5, '#a8853f'); line([8, -8, 17, -21], 4, '#a32420') })
  at(9, () => { line([-30, 0, 20, 0], 5, '#1c1210'); line([-30, -0.6, 20, -0.6], 2.8, '#8a6238'); g.fillStyle = '#c9ccd2'; g.beginPath(); g.moveTo(31, 0); g.lineTo(17, -6); g.lineTo(20, 0); g.lineTo(17, 6); g.fill() })
  // A torn edge, wide enough to hide a straight cut: rags of coat, flesh, a stump of spine, things that hang
  at(10, () => {
    let q = 9; const r = () => (q = (q * 16807) % 2147483647) / 2147483647, rag = (tone: string, w: number, h: number) => { g.fillStyle = tone; g.beginPath(); for (let i = 0; i <= 40; i++) { const a = (i / 40) * TAU, k = 0.72 + r() * 0.42; g.lineTo(Math.cos(a) * w * k, Math.sin(a) * h * k) } g.fill() }
    for (let i = 0; i < 9; i++) line([-24 + i * 6, 0, -26 + i * 6.5 + r() * 4, (r() - 0.35) * 26], 2 + r() * 3, r() < 0.5 ? '#1a0607' : '#3d080b')
    rag('#1c0507', 30, 13); rag('#45090d', 26, 9.5); rag('#6d1013', 19, 6); g.fillStyle = 'rgba(214,190,160,.8)'; g.beginPath(); g.ellipse(-2, -2, 3.6, 2.6, 0.3, 0, 7); g.fill(); g.fillStyle = 'rgba(255,140,130,.28)'; g.beginPath(); g.ellipse(9, -3, 6, 1.6, -0.2, 0, 7); g.fill()
  })
  const all = Texture.from(c); all.source.autoGenerateMipmaps = true; all.source.autoGarbageCollect = false
  return Array.from({ length: 11 }, (_, i) => new Texture({ source: all.source, frame: new Rectangle(i * S + 1, 1, S - 2, S - 2) }))
}
