// The harpoon of the Harponneurs: it flies on a slight arc with a tail of rope behind it, and stays a moment in what it strikes.
// The simulation decides when and whom it hits; this only shows it. One small sheet drawn at start, sprites used again and again.
import { type Container, Rectangle, Sprite, Texture } from 'pixi.js'
import { canvas } from './fxart.ts'
import type { Motion, Mover } from './motion.ts'
import { K } from './sheets.ts'

const W = 300, H = 40, WAVES = 4, SCALE = 0.56, TIP = 290, WOOD = 0xd8b07c, SPRAY = 0xe6fff9 // two pixels of the sheet are about one of the ground
/** Rows of the sheet: four moments of the rope in flight, then the harpoon planted, its head out of sight and its rope hanging. */
function sheet(): Texture[] {
  const [c, g] = canvas(W, H * (WAVES + 1)); g.lineCap = g.lineJoin = 'round'
  const twice = (path: () => void, w: number, color: string) => { for (const [l, s] of [[w + 4, 'rgba(24,12,20,.85)'], [w, color]] as [number, string][]) { g.lineWidth = l; g.strokeStyle = s; g.beginPath(); path(); g.stroke() } }
  for (let r = 0; r <= WAVES; r++) {
    const y = r * H + H / 2, stuck = r === WAVES, end = stuck ? TIP - 22 : TIP - 34
    // Rope: frays out behind in flight, drops from the ring once planted
    if (stuck) twice(() => { g.moveTo(152, y); g.bezierCurveTo(138, y + 4, 136, y + 16, 118, y + 12); g.bezierCurveTo(108, y + 9, 104, y + 14, 98, y + 15) }, 3, '#d8c09a')
    else for (let x = 146; x > 8; x -= 6) { const q = (152 - x) / 146, at = (u: number) => y + Math.sin(u * 9 + (r / WAVES) * Math.PI * 2) * 11 * u; g.globalAlpha = Math.min(1, 1.25 * (1 - q)); twice(() => { g.moveTo(x, at(q)); g.lineTo(x + 6, at(q - 6 / 146)) }, 3.4 - q * 1.4, '#e0caa4') }
    g.globalAlpha = 1; twice(() => { g.moveTo(152, y); g.lineTo(end, y) }, 8, '#a8713e'); g.lineWidth = 2; g.strokeStyle = '#ecc088'; g.beginPath(); g.moveTo(154, y - 2); g.lineTo(end, y - 2); g.stroke()
    twice(() => g.arc(152, y, 4, 0, 7), 2.4, '#c9a25a'); twice(() => { g.moveTo(end - 14, y); g.lineTo(end - 4, y) }, 8, '#c9a25a')
    if (stuck) continue
    g.beginPath(); g.moveTo(TIP, y); g.lineTo(TIP - 26, y - 11); g.lineTo(TIP - 20, y - 3); g.lineTo(end - 2, y - 3); g.lineTo(end - 2, y + 3); g.lineTo(TIP - 20, y + 3); g.lineTo(TIP - 26, y + 11); g.closePath(); g.lineWidth = 4; g.strokeStyle = 'rgba(24,12,20,.9)'; g.stroke(); g.fillStyle = '#c6ccd6'; g.fill(); g.beginPath(); g.moveTo(TIP, y); g.lineTo(TIP - 26, y - 11); g.lineTo(TIP - 20, y - 1); g.closePath(); g.fillStyle = '#fbfdff'; g.fill()
  }
  const { source } = Texture.from(c); source.autoGenerateMipmaps = true; source.autoGarbageCollect = false
  return Array.from({ length: WAVES + 1 }, (_, r) => new Texture({ source, frame: new Rectangle(0, r * H, W, H) }))
}

/** What it strikes: a person, a hull (either may move on with it), or neither: a wall, the ground. */
export interface Mark { id: number; m: Motion | null; /** px above the ground */ z: number; r: number }
interface Harpoon extends Mark { s: Sprite; state: 0 | 1 | 2; age: number; life: number; x0: number; y0: number; z0: number; x: number; y: number; arc: number; sx: number; sy: number; /** Sideways, so that ten of them do not enter by one hole. */ off: number; /** Name of its shot: the point first aimed at. */ px: number; py: number; ox: number; oy: number; turn: number; rot: number; puff: number; phase: number }

export class Harpoons {
  private readonly art = sheet(); private readonly all: Harpoon[] = []; private readonly layer: Container; private readonly mover: Mover
  constructor(layer: Container, mover: Mover) { this.layer = layer; this.mover = mover }
  /** The layer was emptied and its sprites destroyed. */
  clear() { this.all.length = 0 }
  /** From (x, y), z px up, to the ground point (sx, sy) the simulation aims at; `life` seconds later it is there. */
  fire(x: number, y: number, z: number, sx: number, sy: number, life: number, to: Mark) {
    let h = this.all.find(q => !q.state); if (!h) { if (this.all.length >= 160) return; h = { s: new Sprite(this.art[0]) } as Harpoon; h.s.anchor.set(TIP / W, 0.5); this.layer.addChild(h.s); this.all.push(h) }
    h.state = 1; h.age = 0; h.life = life; h.x0 = x; h.y0 = y; h.z0 = z; h.sx = h.px = sx; h.sy = h.py = sy; h.id = to.id; h.m = to.m; h.z = to.z * (to.r ? 0.7 + Math.random() * 0.75 : 1); h.r = to.r; h.off = to.r * (Math.random() * 1.3 - 0.65); h.arc = 6 + Math.hypot(sx - x, sy - y) * 0.07; h.puff = 0; h.phase = Math.random() * WAVES; h.x = sx; h.y = sy
    h.s.visible = true; h.s.alpha = 1; h.s.scale.set(SCALE); this.place(h, 0)
    for (let i = 0; i < 2; i++) this.mover.puff(x, y, z, 26, 0.5, 0.6, (sx - x) * 0.12, (sy - y) * 0.1 - 8, SPRAY, true)
  }
  /** The hit the simulation has just announced. `alive`: the one it struck still stands; `flesh`: it bleeds. */
  land(id: number, x: number, y: number, alive: boolean, flesh: boolean) {
    let h: Harpoon | null = null; for (const q of this.all) if (q.state === 1 && (id >= 0 ? q.id === id : Math.abs(q.px - x) + Math.abs(q.py - y) < 1) && (!h || q.life - q.age < h.life - h.age)) h = q
    if (!h) return; if (id >= 0 && !alive) { this.end(h); return } // the dead keep their own harpoon (gore.ts), a wreck burns
    if (id < 0) { h.m = null; h.z = 0; h.r = h.off = 0; h.id = -1 }
    this.plant(h, flesh)
  }
  private end(h: Harpoon) { h.state = 0; h.m = null; h.s.visible = false }
  private plant(h: Harpoon, flesh: boolean) {
    this.aim(h); const { mover } = this, m = h.m, dx = h.x - h.x0, dy = h.y - h.y0, l = Math.hypot(dx, dy) || 1, ux = dx / l, uy = dy / l, person = !!m && m.def.radius < 30, ground = h.id < 0
    h.state = 2; h.age = 0; h.life = ground ? 1.6 : person ? 0.75 : 1.9; h.s.texture = this.art[WAVES]; h.turn = m ? m.turn : 0; h.ox = m ? h.x - m.x : 0; h.oy = m ? h.y - m.y : 0
    h.rot = ground ? Math.atan2(uy * K + 1.1, ux) : Math.atan2(uy * K + 0.22, ux)
    if (ground) for (let i = 0; i < 3; i++) mover.puff(h.x, h.y, 3, 34, 0.8, 0.8, Math.random() * 50 - 25, -20)
    else if (flesh) mover.drops(h.x, h.y, h.z, 9, ux, uy, 130)
    else { mover.drops(h.x, h.y, h.z, 9, -ux, -uy, 170, WOOD); mover.drops(h.x, h.y, h.z, 4, -ux, -uy, 230, 0xffd890); mover.puff(h.x, h.y, h.z, 32, 0.6, 0.7, -ux * 30, -uy * 20 - 14, 0xe8d2b8, true); for (let i = 0; i < 7; i++) this.splinter(h, ux, uy) }
  }
  private splinter(h: Harpoon, ux: number, uy: number) { const a = Math.random() * 6.28, s = 8 + Math.random() * 6; this.mover.chip(h.x, h.y * K - h.z, Math.cos(a) * s, Math.sin(a) * s, -ux * 110 + Math.random() * 160 - 80, -uy * 70 - 80 - Math.random() * 130, WOOD) }
  /** Where the point goes: the near side of a hull, the chest of a person, as they are now. */
  private aim(h: Harpoon) { const m = h.m && !h.m.fresh ? h.m : null, tx = m ? m.x : h.sx, ty = m ? m.y : h.sy, dx = tx - h.x0, dy = ty - h.y0, l = Math.hypot(dx, dy) || 1, q = h.r / l, o = h.off / l; h.x = tx - dx * q - dy * o; h.y = ty - dy * q + dx * o }
  private place(h: Harpoon, k: number) {
    this.aim(h); const s = h.s, X0 = h.x0, Y0 = h.y0 * K - h.z0, dx = h.x - X0, dy = h.y * K - h.z - Y0
    s.position.set(X0 + dx * k, Y0 + dy * k - Math.sin(k * Math.PI) * h.arc); s.rotation = Math.atan2(dy - Math.cos(k * Math.PI) * Math.PI * h.arc, dx); s.zIndex = h.y0 + (h.y - h.y0) * k + 8; s.texture = this.art[Math.floor(h.phase + h.age * 34) % WAVES]
  }
  step(dt: number) {
    for (const h of this.all) {
      if (!h.state) continue; h.age += dt; const s = h.s
      if (h.state === 1) {
        if (h.age > h.life + 0.15) { this.end(h); continue } // its hit was out of sight
        this.place(h, Math.min(1, h.age / h.life)); if ((h.puff += dt) > 0.045) { h.puff = 0; this.mover.puff(s.x, s.y / K, 0, 13, 0.4, 0.5, 0, -4, SPRAY, true) }
      } else {
        if (h.age > h.life || (h.m && h.m.fresh)) { this.end(h); continue }
        let x = h.x, y = h.y, turn = 0; if (h.m) { const m = h.m; turn = m.turn - h.turn; const c = Math.cos(turn), n = Math.sin(turn); x = m.x + m.kx + h.ox * c + h.oy * n; y = m.y + m.ky + h.oy * c - h.ox * n }
        s.position.set(x, y * K - h.z); s.rotation = h.rot - turn * 0.8 + Math.sin(h.age * 52) * 0.11 * Math.exp(-h.age * 7); s.zIndex = Math.max(y, h.m ? h.m.y : y) + 2; s.alpha = Math.min(1, (h.life - h.age) * 4)
      }
    }
  }
  /** Those who carried one are gone: it goes with them. */
  forget(m: Motion) { for (const h of this.all) if (h.m === m) { if (h.state === 2) this.end(h); else { h.sx = m.x; h.sy = m.y; h.m = null } } }
}
