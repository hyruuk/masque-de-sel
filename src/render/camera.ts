import type { Camera } from './view.ts'
import { push } from './push.ts'

interface Point { x: number; y: number }
/** The field as the camera needs it: its size on the page, how to stay inside the map, the ground point under a page point. */
export interface Stage { readonly size: { w: number; h: number }; clamp(): void; ground(p: Point): Point }
const SPEED = 1250, EASE = 18, EDGE = 10, BEYOND = 1.2 // px/s on screen; 1/s; px; seconds of scrolling after the pointer left the window through an edge
const GESTURE = 220 // ms without an event that end a trackpad gesture

/** Moves the camera from held keys, screen edges, the wheel and the trackpad. Speed is per second of display time and starts and stops softly, so steps are even at any frame rate. */
export class Rig {
  /** Held directions, -1 to 1. */ private vx = 0; private vy = 0
  /** The player's setting: 1 = as made. */ speed = 1; /** Faster on a larger map, 1 to 1.4. */ wide = 1
  private aim = 0; private pivot: { p: Point; x: number; y: number } | null = null // zoom under way: where to, and the ground point that must stay under the pointer
  private mouse: Point | null = null; private beyond: { x: number; y: number; t: number } | null = null; private pad = -1e9
  private aside = false; private wait = 0; private held = 0 // `held` = seconds against an edge; pointer over the side bar: only the very edge of the window scrolls, and only if the hand stays there
  constructor(private readonly cam: Camera, private readonly stage: Stage, private readonly k: number) {
    addEventListener('mousemove', e => { this.mouse = { x: e.clientX, y: e.clientY }; this.beyond = null; this.aside = !!(e.target as Element | null)?.closest?.('aside') })
    // In a window, a hand that pushes the pointer against an edge pushes it out of the page: the map goes on for a while
    document.documentElement.addEventListener('mouseleave', e => { const x = e.clientX <= 1 ? -1 : e.clientX >= innerWidth - 2 ? 1 : 0, y = e.clientY <= 1 ? -1 : e.clientY >= innerHeight - 2 ? 1 : 0; this.beyond = x || y ? { x, y, t: BEYOND } : null; this.mouse = null })
    addEventListener('blur', () => { this.beyond = null; this.mouse = null; this.vx = this.vy = 0 })
  }
  /** Two fingers on a trackpad move the map, a pinch or a mouse wheel zooms. */
  wheel(e: WheelEvent, p: Point) {
    const ticks = (e as unknown as { wheelDeltaY?: number }).wheelDeltaY ?? 0, notch = e.deltaMode !== 0 || (e.deltaX === 0 && ticks !== 0 && ticks % 120 === 0), going = e.timeStamp - this.pad < GESTURE
    if (e.ctrlKey || e.metaKey) { this.zoom(Math.exp(-Math.max(-60, Math.min(60, e.deltaY)) * 0.011), p, true); return }
    if (notch && !going) { this.zoom(Math.exp((e.deltaMode ? -Math.sign(e.deltaY) : Math.max(-3, Math.min(3, ticks / 120))) * 0.16), p); return }
    this.pad = e.timeStamp; this.pivot = null; const q = (Math.max(1, this.speed) * this.wide) / this.cam.zoom; this.cam.x += e.deltaX * q; this.cam.y += e.deltaY * q; this.stage.clamp()
  }
  /** `now` = follow the fingers; otherwise glide there. */
  zoom(k: number, p: Point, now = false) {
    const g = this.stage.ground(p), z = this.cam.zoom; if (!this.pivot || Math.hypot(this.pivot.p.x - p.x, this.pivot.p.y - p.y) > 4) { this.pivot = { p, x: g.x, y: g.y * this.k }; this.aim = Math.max(0.18, Math.min(1.6, (this.aim && this.zooming ? this.aim : z) * k)) } else this.aim = Math.max(0.18, Math.min(1.6, this.aim * k))
    this.zooming = true; if (now) this.near(1)
  }
  private zooming = false
  private near(q: number) {
    const { cam, stage } = this, v = this.pivot!, was = cam.zoom; cam.zoom = was * (this.aim / was) ** q; stage.clamp(); const { w, h } = stage.size
    cam.x = v.x - (v.p.x - w / 2) / cam.zoom; cam.y = v.y - (v.p.y - h / 2) / cam.zoom; stage.clamp()
    if (Math.abs(cam.zoom / this.aim - 1) < 0.002 || (q < 1 && cam.zoom === was)) { this.pivot = null; this.zooming = false }
  }
  /** Stops every motion: the camera was put somewhere else. */
  halt() { this.pivot = null; this.zooming = false; this.vx = this.vy = 0 }
  /** Once a frame. dx, dy = held keys; `boxing` = the player is drawing a selection box. */
  update(dt: number, dx: number, dy: number, edges: boolean, boxing = false) {
    const m = this.mouse, o = this.beyond, kx = dx, ky = dy; dx = dy = 0
    if (this.aside && edges) { const there = m ? m.x >= innerWidth - 2 : o ? o.x > 0 : false; this.wait = there ? this.wait + dt : 0; if (this.wait > 0.45 && (m || (document.hasFocus() && (o!.t -= dt) > 0))) dx++ }
    else if (edges) { if (m) { if (m.x <= EDGE) dx--; else if (m.x >= innerWidth - EDGE) dx++; if (m.y <= EDGE) dy--; else if (m.y >= innerHeight - EDGE) dy++ } else if (o && document.hasFocus() && (o.t -= dt) > 0) { dx += o.x; dy += o.y } }
    this.held = dx || dy ? this.held + dt : 0; const f = push(this.held, boxing); dx = kx || Math.max(-1, Math.min(1, dx)) * f; dy = ky || Math.max(-1, Math.min(1, dy)) * f; const l = Math.max(1, Math.hypot(dx, dy)), e = Math.exp(-dt * EASE), ux = dx / l, uy = dy / l
    // Exact path of a speed that glides towards what is asked, whatever the time between two frames
    const run = (v: number, u: number): [number, number] => [u + (v - u) * e, u * dt + ((v - u) * (1 - e)) / EASE], [vx, mx] = run(this.vx, ux), [vy, my] = run(this.vy, uy), s = (SPEED * this.speed * this.wide) / this.cam.zoom
    this.vx = Math.abs(vx) < 0.004 && !ux ? 0 : vx; this.vy = Math.abs(vy) < 0.004 && !uy ? 0 : vy
    if (this.pivot) { this.pivot.x += mx * s; this.pivot.y += my * s; this.near(1 - Math.exp(-dt * 16)) } else if (mx || my) { this.cam.x += mx * s; this.cam.y += my * s; this.stage.clamp() }
  }
}
