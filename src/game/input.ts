import { D, DEFS } from '../sim/defs.ts'
import { CELL, FP, type Command, type Entity } from '../sim/types.ts'
import { Rig } from '../render/camera.ts'
import type { Circle, Marks, Placing } from '../render/marks.ts'
import { K } from '../render/sheets.ts'
import type { Camera, WorldView } from '../render/view.ts'
import type { Session } from './session.ts'
import { fieldAt, settleBeside, settlePoint } from './fields.ts'
import { CURSORS } from './skin.ts'

export type Mode = 'normal' | 'amove' | 'place' | 'settle' | 'repair' | 'sell' | 'rejeu'
type Order = Command extends infer C ? (C extends Command ? Omit<C, 'player' | 'army'> : never) : never
interface Point { x: number; y: number }
export interface Hooks {
  sound: (n: 'select' | 'order' | 'error' | 'place' | 'click') => void; bark: (kind: 'select' | 'order' | 'attack', def: string) => void; notice: (kind: string) => void; tell: (text: string) => void
  escape: () => void; menu: () => boolean; changed: () => void; alert: () => Point | null; did: (what: string) => void
}
const digs = (e: Entity) => DEFS[e.def].traits.includes('harvest'), settles = (e: Entity) => DEFS[e.def].traits.includes('settle') && !e.unfold, isUnit = (e: Entity) => DEFS[e.def].kind === 'unit'

/** Two presses or clicks within this time make a pair, in ms. By the clock of the events: a busy page hears them late, but they carry the time they were made. */
const PAIR = 500
/** How far one can step back, in screen pixels per ground pixel. */
const FAR = 0.2
/** Mouse, keyboard and touch on the field. Every order goes through sim.order. */
export class Input {
  mode: Mode = 'normal'; placing: Placing | null = null; pointer: Point | null = null; boxMode = false; edge = true; s: Session | null = null
  readonly groups = new Map<number, Set<number>>()
  private from: Point | null = null; private pan: Point | null = null; private touches = new Map<number, Point>(); private pinch: { d: number; zoom: number; g: Point } | null = null; private moved = false
  private grab: { p: Point; far: boolean } | null = null // right button held: a click gives an order when it is released, a drag moves the map
  private keys = new Set<string>(); private lastGroup = { n: 0, t: 0 }; private lastClick = { id: -1, t: 0 }; private lastOrder = { x: 0, y: 0, t: 0 };
  readonly canvas: HTMLCanvasElement; readonly box: HTMLElement; readonly view: WorldView; readonly marks: Marks; readonly cam: Camera; readonly hooks: Hooks
  constructor(canvas: HTMLCanvasElement, box: HTMLElement, view: WorldView, marks: Marks, cam: Camera, hooks: Hooks) {
    this.canvas = canvas; this.box = box; this.view = view; this.marks = marks; this.cam = cam; this.hooks = hooks
    canvas.addEventListener('pointerdown', e => this.down(e)); canvas.addEventListener('pointermove', e => this.move(e)); canvas.addEventListener('pointerup', e => this.up(e)); canvas.addEventListener('pointercancel', e => { this.touches.delete(e.pointerId); this.reset() })
    canvas.addEventListener('pointerleave', () => { this.pointer = null; this.view.hover = -1 }); canvas.addEventListener('contextmenu', e => e.preventDefault()); canvas.addEventListener('mousedown', e => { if (e.button === 1) e.preventDefault() })
    canvas.addEventListener('wheel', e => { e.preventDefault(); if (!this.hooks.menu()) { this.rig.wheel(e, this.local(e)); this.hooks.did('camera') } }, { passive: false })
    // The page itself never moves: no zoom by pinch on the side bar, no going back by a swipe
    addEventListener('wheel', e => { if (e.ctrlKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) e.preventDefault() }, { passive: false }); for (const el of [document.documentElement, document.body]) el.style.overscrollBehavior = 'none'
    this.rig = new Rig(cam, this, K); new ResizeObserver(() => { this.rect = canvas.getBoundingClientRect() }).observe(canvas)
    addEventListener('keydown', e => this.key(e)); addEventListener('keyup', e => this.keys.delete(e.key)); addEventListener('blur', () => { this.keys.clear() })
  }
  attach(s: Session | null) { this.s = s; this.rect = null /* the title page gave the canvas another size */; this.groups.clear(); this.touches.clear(); this.homeAt = null; this.rig.wide = Math.min(1.4, Math.max(1, (this.view.width / 9000) ** 0.7)); this.reset(); this.setMode('normal') }
  private reset() { this.from = this.pan = this.grab = null; this.pinch = null; this.box.style.display = 'none' }
  /** Where the canvas is on the page: read when it changes size, never while the map moves, so that the page is not laid out again for it. */ private rect: DOMRect | null = null; readonly rig: Rig
  private local(e: { clientX: number; clientY: number }): Point { const r = (this.rect ??= this.canvas.getBoundingClientRect()); return { x: e.clientX - r.left, y: e.clientY - r.top } }
  get size() { const r = (this.rect ??= this.canvas.getBoundingClientRect()); return { w: r.width || 1, h: r.height || 1 } }
  ground(p: Point): Point { const { w, h } = this.size; return { x: this.cam.x + (p.x - w / 2) / this.cam.zoom, y: (this.cam.y + (p.y - h / 2) / this.cam.zoom) / K } }
  clamp() {
    const { w, h } = this.size, c = this.cam, W = this.view.width, H = this.view.height, low = Math.max(w / W, h / H, FAR); c.zoom = Math.min(1.6, Math.max(low, c.zoom))
    const hw = w / 2 / c.zoom, hh = h / 2 / c.zoom; c.x = Math.min(W - hw, Math.max(hw, c.x)); c.y = Math.min(H - hh, Math.max(hh, c.y))
  }
  center(x: number, y: number) { this.rig.halt(); this.cam.x = x; this.cam.y = y * K; this.clamp() }

  /** The player's setting for the speed of the camera. */ get scroll() { return this.rig.speed } set scroll(v: number) { this.rig.speed = v > 0 ? v : 1 }

  // Selection
  private mine = (e: Entity) => e.army === this.view.me
  private all() { return [...this.s!.sim.entities.values()] }
  /** The selection. Troops that changed sides leave it. */
  list(): Entity[] { const out: Entity[] = []; if (this.s) for (const id of this.view.selected) { const e = this.s.sim.entities.get(id); if (e && (this.mine(e) || this.view.selected.size === 1)) out.push(e); else if (e) this.view.selected.delete(id) } return out }
  /** Forgets the dead and the deserters of every group. */
  muster() { if (this.s) for (const g of this.groups.values()) for (const id of g) { const e = this.s.sim.entities.get(id); if (!e || !this.mine(e)) g.delete(id) } }
  units(): Entity[] { return this.list().filter(e => this.mine(e) && isUnit(e)) }
  select(ids: Iterable<number>, add = false) {
    if (!add) this.view.selected.clear(); for (const i of ids) this.view.selected.add(i); this.tidy()
    if (this.mode === 'amove') this.setMode('normal')
    const l = this.list(); if (l.length) { this.hooks.sound('select'); if (this.mine(l[0])) this.hooks.bark('select', DEFS[l[0].def].id); this.hooks.did('select') } this.hooks.changed()
  }
  /** Units only when there are any; else one building or one foreign thing. */
  private tidy() {
    const l = this.list(), u = l.filter(e => this.mine(e) && isUnit(e))
    if (u.length) { for (const e of l) if (!u.includes(e)) this.view.selected.delete(e.id) } else if (l.length > 1) { this.view.selected.clear(); this.view.selected.add(l[l.length - 1].id) }
  }
  army() { if (this.s) this.select(this.all().filter(e => this.mine(e) && isUnit(e) && !digs(e) && !settles(e) && !e.unfold).map(e => e.id)) }
  private sameType(e: Entity) { const a = this.ground({ x: 0, y: 0 }), b = this.ground({ x: this.size.w, y: this.size.h }); this.select(this.all().filter(q => q.army === e.army && q.def === e.def && q.x / FP > a.x && q.x / FP < b.x && q.y / FP > a.y && q.y / FP < b.y).map(q => q.id)) }
  setGroup(n: number) { const u = this.units(); if (u.length) { this.groups.set(n, new Set(u.map(e => e.id))); this.hooks.sound('click'); this.hooks.changed() } }
  callGroup(n: number, add = false, t = performance.now()) {
    const g = this.groups.get(n); if (!g || !this.s) return; this.muster(); if (!g.size) return
    if (this.lastGroup.n === n && t - this.lastGroup.t < PAIR) { let x = 0, y = 0; for (const id of g) { const e = this.s.sim.entities.get(id)!; x += e.x / FP; y += e.y / FP } this.center(x / g.size, y / g.size) }
    this.lastGroup = { n, t }; this.select(g, add)
  }

  // Orders
  order(c: Order) { this.s?.sim.order({ player: 0, army: this.view.me, ...c } as Command) }
  setMode(m: Mode, placing: Placing | null = null) { this.mode = m; this.placing = m === 'place' ? placing : m === 'settle' ? { def: D.comptoir, cx: 0, cy: 0, free: true } : null; if (this.placing) this.snap(this.pointer ?? { x: this.size.w / 2, y: this.size.h / 2 }); this.hooks.changed(); this.cursor() }
  /** The ghost goes by itself to the nearest place where the building fits. */
  private snap(p: Point) { if (!this.placing) return; const d = DEFS[this.placing.def], g = this.ground(p), x = g.x / CELL - d.w! / 2, y = g.y / CELL - d.h! / 2, q = this.s?.sim.nearest(this.view.me, this.placing.def, x, y, this.placing.free ? 3 : undefined); this.placing.ok = !!q; this.placing.cx = q ? q.cx : Math.round(x); this.placing.cy = q ? q.cy : Math.round(y) }
  /** What a right click here would do with the current selection. */
  context(g: Point): { kind: string; target: number } {
    const sim = this.s!.sim, me = this.view.me, units = this.units(), as = (kind: string, target = -1) => ({ kind, target })
    if (!units.length) { const b = this.list()[0]; return as(b && this.mine(b) && DEFS.some(d => d.from === DEFS[b.def].id) ? 'rally' : 'normal') }
    const foe = this.view.pick(g.x, g.y, e => e.army !== me); if (foe >= 0 && units.some(e => DEFS[e.def].weapon)) return as('attack', foe)
    if (units.some(e => DEFS[e.def].traits.includes('board')) && this.hull(g)) return as('board')
    if (sim.ghosts(me).some(q => { const d = DEFS[q.def]; return Math.abs(q.x / FP - g.x) < (d.w! * CELL) / 2 && Math.abs(q.y / FP - g.y) < (d.h! * CELL) / 2 })) return as('amove')
    if (units.every(settles) && fieldAt(sim, me, g.x / CELL, g.y / CELL, 2.2)) return as('settle')
    const cx = g.x / CELL, cy = g.y / CELL, near = (q: Point, r: number) => Math.hypot(q.x + 0.5 - cx, q.y + 0.5 - cy) < r, seen = sim.fog[me][Math.floor(cy) * sim.map.w + Math.floor(cx)] > 0, t = sim.map.terrain[Math.floor(cy)]?.[Math.floor(cx)] ?? '#'
    if (!seen) return as('move')
    if (units.some(digs) && sim.map.salt.some((q, i) => sim.saltLeft[i] > 0 && near(q, 1.3))) return as('harvest')
    if (units.some(e => DEFS[e.def].tab === 'Infanterie') && sim.map.wrecks.some((q, i) => !sim.wreckTaken[i] && near(q, 1.6))) return as('loot')
    if (sim.map.relics.some((q, i) => sim.relicOwner[i] !== me && (near(q, 1.4) || near({ x: q.x, y: q.y - 3 }, 1.2)))) return as('capture')
    const fly = units.some(e => DEFS[e.def].air); return as((t === '#' && !fly) || (t === '~' && !fly && !units.some(e => DEFS[e.def].hover)) ? 'no' : 'move')
  }
  /** A wrecked enemy vehicle under this point that we may take. */
  private hull(g: Point) { const { sim } = this.s!, me = this.view.me; return sim.hulls?.find(h => h.army !== me && Math.hypot(h.x - g.x, h.y - g.y) < 85 && sim.fog[me][Math.floor(h.y / CELL) * sim.map.w + Math.floor(h.x / CELL)] === 2) }
  /** Right click: armed troops advance and fight, the others just go. `repli` = retreat without looking back. */
  command(g: Point, force?: 'amove' | 'repli') {
    const units = this.units(), x = Math.round(g.x), y = Math.round(g.y), ids = units.map(e => e.id); let c = force ? { kind: force as string, target: -1 } : this.context(g)
    if (c.kind === 'normal') return
    if (c.kind === 'rally') { this.order({ kind: 'rally', building: this.list()[0].id, x, y }); this.marks.ping(x, y, 'rally'); this.hooks.sound('order'); return }
    if (!ids.length) return
    if (c.kind === 'settle') { const s = this.s!.sim, f = fieldAt(s, this.view.me, g.x / CELL, g.y / CELL, 2.2)!, q = settleBeside(s, this.view.me, f); if (q) this.settle(q); else { this.hooks.sound('error'); this.hooks.tell('Pas de place près de ce champ : il faut du sol plat, déjà vu, loin de l’ennemi.') } return }
    const armed = units.filter(e => DEFS[e.def].weapon).map(e => e.id), rest = ids.filter(i => !armed.includes(i)), go = (kind: 'move' | 'amove', units: number[]) => { if (units.length) this.order({ kind, units, x, y }) }
    if (c.kind === 'move') c = { kind: armed.length ? 'amove' : 'move', target: -1 }
    if (c.kind === 'repli') go('move', ids)
    else if (c.kind === 'board') { // the nearest man takes the wheel, the others cover him
      const h = this.hull(g)!, crew = units.filter(e => DEFS[e.def].traits.includes('board')).sort((a, b) => Math.hypot(a.x / FP - h.x, a.y / FP - h.y) - Math.hypot(b.x / FP - h.x, b.y / FP - h.y))[0]
      this.order({ kind: 'move', units: [crew.id], x: Math.round(h.x), y: Math.round(h.y) }); go('amove', armed.filter(i => i !== crew.id)); go('move', rest)
    } else if (c.kind === 'attack') { this.order({ kind: 'attack', units: armed, target: c.target }); go('move', rest) }
    else if (c.kind === 'harvest') { const h = units.filter(digs).map(e => e.id); this.order({ kind: 'harvest', units: h, x, y }); go('amove', armed); go('move', rest.filter(i => !h.includes(i))) }
    else { go('amove', armed); go('move', rest) }
    this.marks.ping(x, y, c.kind === 'board' ? 'capture' : c.kind); this.hooks.sound('order'); this.hooks.bark(c.kind === 'attack' || force === 'amove' ? 'attack' : 'order', DEFS[units[0].def].id); this.hooks.did(c.kind); this.hooks.did('order')
  }
  /** Sends the nearest Arche of the selection to unfold there. */
  private settle(q: { cx: number; cy: number }) {
    const p = settlePoint(q), far = (e: Entity) => Math.hypot(e.x / FP - p.x, e.y / FP - p.y), e = this.units().filter(settles).sort((a, b) => +!!a.site - +!!b.site || far(a) - far(b))[0]; if (!e) return // one without a place first
    this.order({ kind: 'settle', units: [e.id], ...p }); this.marks.ping(p.x, p.y, 'settle'); this.hooks.sound('order'); this.hooks.bark('order', DEFS[e.def].id); this.hooks.did('settle'); this.hooks.did('order')
  }
  /** Second click of a pair, on the same spot. */
  private twice(p: Point, t: number) { const l = this.lastOrder, yes = t - l.t < PAIR && Math.hypot(p.x - l.x, p.y - l.y) < 28; this.lastOrder = { x: p.x, y: p.y, t: yes ? 0 : t }; return yes }
  private act(p: Point): boolean {
    const sim = this.s!.sim, g = this.ground(p), m = this.mode
    if (m === 'normal') return false
    if (m === 'amove') { this.command(g, 'amove'); this.setMode('normal') }
    else if (m === 'place' && this.placing) {
      this.snap(p); const { def, cx, cy } = this.placing
      if (this.placing.ok && sim.canPlace(this.view.me, def, cx, cy)) { this.order({ kind: 'place', def, cx, cy }); this.hooks.sound('place'); this.hooks.did('place'); this.setMode('normal') } else { this.hooks.sound('error'); this.hooks.tell(sim.refusal(this.view.me, def, cx, cy) || 'Pas la place ici.') }
    } else if (m === 'settle' && this.placing) {
      this.snap(p); const { cx, cy, ok } = this.placing; if (ok) { this.settle({ cx, cy }); this.setMode('normal') } else { this.hooks.sound('error'); this.hooks.tell(sim.settleRefusal?.(this.view.me, cx, cy) || 'Pas la place ici.') }
    } else if (m === 'rejeu') { this.order({ kind: 'rejeu', x: Math.round(g.x), y: Math.round(g.y) }); this.setMode('normal') }
    else { const id = this.view.pick(g.x, g.y, e => this.mine(e) && !isUnit(e)); if (id >= 0) { this.order({ kind: m as 'repair' | 'sell', building: id }); this.hooks.sound('order'); if (m === 'sell') this.setMode('normal') } else this.hooks.sound('error') }
    return true
  }
  private click(p: Point, add: boolean, t: number) {
    const g = this.ground(p), own = this.view.pick(g.x, g.y, this.mine), id = own >= 0 ? own : this.view.pick(g.x, g.y, () => true), e = this.s!.sim.entities.get(id)
    if (e && this.lastClick.id === id && t - this.lastClick.t < PAIR && this.mine(e) && isUnit(e)) { this.sameType(e); this.lastClick.id = -1; return }
    this.lastClick = { id, t }; if (add && this.view.selected.has(id)) { this.view.selected.delete(id); this.hooks.changed(); return }
    this.select(id >= 0 ? [id] : [], add)
  }
  private frame(a: Point, b: Point, add: boolean) {
    const p = this.ground({ x: Math.min(a.x, b.x), y: Math.min(a.y, b.y) }), q = this.ground({ x: Math.max(a.x, b.x), y: Math.max(a.y, b.y) })
    const all = this.all().filter(e => { if (!this.mine(e) || !isUnit(e)) return false; const d = DEFS[e.def], x = e.x / FP, y = e.y / FP - (d.air ? 150 : 14), r = d.radius * 0.5; return x > p.x - r && x < q.x + r && y > p.y - r && y < q.y + r }), armed = all.filter(e => !digs(e) && !settles(e) && !e.unfold)
    this.select((armed.length ? armed : all).map(e => e.id), add) // a frame never drags the Racleuses or an Arche to war
  }

  // Pointers
  private down(e: PointerEvent) {
    if (!this.s || this.hooks.menu()) return
    const p = this.local(e); this.pointer = p; try { this.canvas.setPointerCapture(e.pointerId) } catch { /* pointer already gone */ } (document.activeElement as HTMLElement | null)?.blur?.()
    if (e.pointerType === 'touch') {
      this.touches.set(e.pointerId, p)
      if (this.touches.size === 2) { const [a, b] = [...this.touches.values()]; this.from = null; this.box.style.display = 'none'; this.moved = true; this.pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), zoom: this.cam.zoom, g: this.ground({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }) } }
      else if (this.touches.size === 1) { this.from = p; this.moved = false; if (this.placing) this.snap(p) }
      return
    }
    if (e.button === 1) { this.pan = p; this.cursor(); return }
    if (e.button === 2) { if (this.mode !== 'normal') this.setMode('normal'); else this.grab = { p, far: false }; return }
    if (e.button === 0 && !this.act(p)) this.from = p
  }
  private tell(p: Point, e: PointerEvent) { const g = this.ground(p), two = this.twice(p, e.timeStamp); this.command(g, (e.altKey || two) && !['attack', 'rally', 'normal'].includes(this.context(g).kind) ? 'repli' : undefined) }
  private move(e: PointerEvent) {
    const p = this.local(e); this.pointer = p; if (!this.s) return
    if (e.pointerType === 'touch') {
      const old = this.touches.get(e.pointerId); if (!old) return; this.touches.set(e.pointerId, p)
      if (this.touches.size >= 2 && this.pinch) { const [a, b] = [...this.touches.values()], m = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; this.cam.zoom = (this.pinch.zoom * Math.hypot(a.x - b.x, a.y - b.y)) / Math.max(20, this.pinch.d); this.clamp(); const q = this.ground(m); this.cam.x += this.pinch.g.x - q.x; this.cam.y += (this.pinch.g.y - q.y) * K; this.clamp(); return }
      if (!this.from) return; if (Math.hypot(p.x - this.from.x, p.y - this.from.y) > 10) this.moved = true; if (!this.moved) return
      if (this.placing) this.snap(p); else if (this.boxMode) this.show(this.from, p); else { this.cam.x -= (p.x - old.x) / this.cam.zoom; this.cam.y -= (p.y - old.y) / this.cam.zoom; this.clamp() } return
    }
    if (this.pan && !(e.buttons & 6)) { this.pan = this.grab = null; this.cursor() } // the button was let go outside the page
    if (this.grab && !this.grab.far && Math.hypot(p.x - this.grab.p.x, p.y - this.grab.p.y) > 7) { this.grab.far = true; this.pan = this.grab.p; this.cursor() }
    if (this.pan) { this.hooks.did('camera'); this.rig.halt(); this.cam.x -= (p.x - this.pan.x) / this.cam.zoom; this.cam.y -= (p.y - this.pan.y) / this.cam.zoom; this.pan = p; this.clamp(); return }
    if (this.from && Math.hypot(p.x - this.from.x, p.y - this.from.y) > 6) this.show(this.from, p); this.snap(p)
  }
  private show(a: Point, b: Point) { Object.assign(this.box.style, { display: 'block', left: `${Math.min(a.x, b.x)}px`, top: `${Math.min(a.y, b.y)}px`, width: `${Math.abs(a.x - b.x)}px`, height: `${Math.abs(a.y - b.y)}px` }) }
  private up(e: PointerEvent) {
    const p = this.local(e), from = this.from; if (!this.s) return
    if (e.pointerType === 'touch') {
      this.touches.delete(e.pointerId); if (this.touches.size < 2) this.pinch = null; this.box.style.display = 'none'; this.from = null; this.pointer = null; if (!from) return
      if (this.placing) { if (!this.moved) this.act(p); return }
      if (this.moved) { if (this.boxMode) { this.frame(from, p, false); this.boxMode = false; this.hooks.changed() } return }
      if (this.act(p)) return
      const g = this.ground(p), own = this.view.pick(g.x, g.y, this.mine); if (own < 0 && this.context(g).kind !== 'normal') this.command(g, this.twice(p, e.timeStamp) && !['attack', 'rally'].includes(this.context(g).kind) ? 'repli' : undefined); else this.click(p, false, e.timeStamp); return
    }
    if (e.button === 1) { this.pan = null; this.cursor(); return }
    if (e.button === 2) { const g = this.grab; this.grab = null; if (g?.far) { this.pan = null; this.cursor() } else if (g) this.tell(p, e); return }
    if (e.button !== 0 || !from) return
    this.from = null; this.box.style.display = 'none'; if (Math.hypot(p.x - from.x, p.y - from.y) > 6) this.frame(from, p, e.shiftKey); else this.click(p, e.shiftKey, e.timeStamp)
  }

  // Keyboard
  private key(e: KeyboardEvent) {
    if (!this.s || (e.target as HTMLElement).tagName === 'INPUT') return
    if (e.key === 'Escape') { if (this.mode !== 'normal' && !this.hooks.menu()) this.setMode('normal'); else this.hooks.escape(); e.preventDefault(); return }
    if (this.hooks.menu()) return
    if (e.key.startsWith('Arrow')) { this.keys.add(e.key); e.preventDefault(); return }
    const n = /^(?:Digit|Numpad)([1-9])$/.exec(e.code); if (n) { e.preventDefault(); if (e.ctrlKey || e.metaKey) this.setGroup(+n[1]); else if (!e.repeat) this.callGroup(+n[1], e.shiftKey, e.timeStamp); return }
    const k = e.key.toLowerCase(); if ((e.ctrlKey || e.metaKey) && k === 'a') { e.preventDefault(); this.army(); return }
    if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return
    if (k === ' ') { e.preventDefault(); const a = this.hooks.alert(); if (a) this.center(a.x, a.y) }
    else if (k === 'a' || k === 's' || k === 'd' || (k === 'h' && this.units().length)) this.press(k); else if (k === 'r') this.setMode(this.mode === 'repair' ? 'normal' : 'repair'); else if (k === 'v') this.setMode(this.mode === 'sell' ? 'normal' : 'sell'); else if (k === 'p') this.hooks.escape()
    else if (k === 'n' || k === 'h') this.home()
  }
  /** Everything one can build around and unload at: the Nef, then the Comptoirs. */
  bases(): Entity[] { const l = this.all().filter(q => this.mine(q) && (q.def === D.nef || q.def === D.comptoir)); return l.sort((a, b) => +(b.def === D.nef) - +(a.def === D.nef) || a.id - b.id) }
  private homeAt: { i: number; x: number; y: number } | null = null
  /** Shows the first base; asked again from there, the next one. */
  home(i?: number) {
    const l = this.bases(), h = this.homeAt, there = h && Math.abs(h.x - this.cam.x) < 2 && Math.abs(h.y - this.cam.y) < 2 ? h.i : -1, n = i ?? (there + 1) % Math.max(1, l.length), b = l[n] ?? this.all().find(q => this.mine(q) && !isUnit(q)) ?? this.all().find(q => this.mine(q))
    if (b) { this.center(b.x / FP, b.y / FP); this.homeAt = { i: n, x: this.cam.x, y: this.cam.y } }
  }
  press(k: 'a' | 's' | 'h' | 'd') { const l = this.units(), units = l.map(e => e.id); if (!units.length) return; if (k === 'd' && l.some(settles) && !l.some(e => DEFS[e.def].traits.includes('siege'))) { this.settling(); return } if (k === 'a') { this.setMode(this.mode === 'amove' ? 'normal' : 'amove'); this.hooks.sound('click'); return } this.order({ kind: k === 's' ? 'stop' : k === 'h' ? 'hold' : 'deploy', units }); this.hooks.sound('order') }

  /** Picks the place where the Arche unfolds, or gives it up. */
  settling() { if (!this.units().some(settles)) return; this.setMode(this.mode === 'settle' ? 'normal' : 'settle'); this.hooks.sound('click') }

  /** Each frame: camera keys, screen edges, hover and cursor. */
  update(dt: number) {
    if (!this.s) return; const k = this.keys, x = this.cam.x, y = this.cam.y; this.rig.update(dt, +k.has('ArrowRight') - +k.has('ArrowLeft'), +k.has('ArrowDown') - +k.has('ArrowUp'), this.edge && !this.hooks.menu() && !this.touches.size && !this.pan, !!this.from && this.box.style.display === 'block')
    // The corner of a selection box stays on the ground where it was put, even if the map moves under it
    if (this.from && (this.cam.x !== x || this.cam.y !== y)) { this.from = { x: this.from.x - (this.cam.x - x) * this.cam.zoom, y: this.from.y - (this.cam.y - y) * this.cam.zoom }; if (this.pointer && this.box.style.display === 'block') this.show(this.from, this.pointer) }
    if (Math.abs(this.cam.x - x) + Math.abs(this.cam.y - y) > 1) this.hooks.did('camera'); if (this.mode === 'settle' && !this.units().some(settles)) this.setMode('normal'); if (this.pointer && this.placing) this.snap(this.pointer); this.cursor()
  }
  private cursor() {
    let c = 'normal'; this.view.hover = -1; const s = this.s
    if (s && this.pointer && !this.hooks.menu()) {
      const g = this.ground(this.pointer), hover = this.from && this.box.style.display === 'block' ? -1 : this.view.pick(g.x, g.y, () => true), e = s.sim.entities.get(hover), house = !!e && this.mine(e) && !isUnit(e); this.view.hover = hover
      if (this.pan) c = 'pan'; else if (this.mode === 'amove') c = 'amove'; else if (this.mode === 'repair' || this.mode === 'sell') c = house ? this.mode : 'no'; else if (this.mode === 'rejeu') c = 'attack'; else if (this.placing) c = 'normal'
      else if (e && this.mine(e)) c = 'select'; else { c = this.context(g).kind; if (c === 'board') c = 'capture'; if (c === 'settle') c = 'harvest'; if (c === 'normal' && e) c = 'select' }
    }
    if (this.canvas.dataset.cursor !== c) { this.canvas.dataset.cursor = c; this.canvas.style.cursor = CURSORS[c] ?? CURSORS.normal }
  }
  get circle(): Circle | null { if (this.mode !== 'rejeu' || !this.pointer) return null; return { ...this.ground(this.pointer), r: 280, color: 0xb48aff } }
}
