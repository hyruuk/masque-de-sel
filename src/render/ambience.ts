// What moves when nobody fights: pennants on the spires, windows that flicker, gulls and their shadows, salt that drifts along the ground.
import { type Container, Sprite, Texture } from 'pixi.js'
import { canvas, type FxArt } from './fxart.ts'
import type { Box } from './ground.ts'
import { K } from './sheets.ts'

const TAU = Math.PI * 2, FLAPS = 8, WAVES = 14, rnd = (a: number, b: number) => a + Math.random() * (b - a)
/** Points on the building sprites, in px from the centre of the frame, x right, y down. `flags` = [x, y, size], `panes` = [x, y, radius, colour]. */
interface Points { flags: [number, number, number][]; panes: [number, number, number, number][] }
const FIRE = 0xff8a34, SEA = 0x3cf0e4
const POINTS: Record<string, Points> = {
  nef: { flags: [[-170, -228, 1.15], [-108, -40, 0.7]], panes: [[-172, -70, 20, FIRE], [-158, 30, 24, FIRE], [-160, 78, 22, FIRE], [-158, 124, 30, FIRE], [-205, 95, 18, FIRE], [-108, 95, 18, FIRE], [-205, 147, 18, FIRE], [-108, 139, 18, FIRE], [22, 0, 26, FIRE]] },
  condenseur: { flags: [[0, -94, 0.6]], panes: [[0, 30, 62, SEA]] },
  saline: { flags: [[13, -158, 0.85]], panes: [[-137, 47, 22, FIRE], [-73, 56, 32, FIRE], [-7, 47, 22, FIRE]] },
  dortoir: { flags: [[-152, -122, 0.85]], panes: [[-49, 86, 32, FIRE]] },
  chantier: { flags: [[121, -88, 0.8]], panes: [[-147, 5, 22, FIRE], [-94, 8, 30, FIRE], [-60, -52, 14, FIRE], [155, 118, 14, 0xffc070]] },
  phare: { flags: [[0, -155, 0.75]], panes: [[0, -76, 40, 0xffa04a], [0, 95, 24, FIRE]] },
  forge: { flags: [], panes: [[-97, 40, 20, FIRE], [94, 40, 20, FIRE], [0, 88, 58, 0xff6a20], [90, 84, 30, 0xff7a28]] },
  reliquaire: { flags: [[0, -184, 0.9]], panes: [[-62, 154, 22, 0xffb860], [58, 154, 22, 0xffb860], [0, 60, 60, 0xbfe8ff]] },
}
interface Home { flags: Sprite[]; panes: Sprite[]; seed: number; asked: boolean; gone: number }
interface Bird { s: Sprite; shade: Sprite; dx: number; dy: number; phase: number; rate: number }
interface Flock { x: number; y: number; turn: number; veer: number; speed: number; high: number; birds: Bird[] }
interface Wisp { s: Sprite; age: number; life: number; vx: number; vy: number; a: number; stretch: number }

/** A cloth in the wind, white so that it can take the colour of an army: folds run from the pole to the split tail. */
function cloth(): Texture[] {
  return Array.from({ length: WAVES }, (_, f) => {
    const W = 104, H = 56, [c, g] = canvas(W, H), t = (f / WAVES) * TAU, wave = (u: number) => Math.sin(u * 7.5 - t) * 7 * u + Math.sin(u * 13 - t * 2) * 1.8 * u
    g.strokeStyle = '#2a1c1c'; g.lineWidth = 3.4; g.beginPath(); g.moveTo(3, 6); g.lineTo(3, H); g.stroke(); g.strokeStyle = '#b08a5c'; g.lineWidth = 1.4; g.beginPath(); g.moveTo(2.4, 6); g.lineTo(2.4, H); g.stroke()
    for (let x = 0; x < 94; x++) {
      const u = x / 94, y = 21 + wave(u) + u * 5, half = 13 * (1 - u * 0.52), slope = Math.cos(u * 7.5 - t), l = Math.round(168 + slope * 74), split = Math.max(0, (u - 0.72) / 0.28) * half * 0.85
      g.fillStyle = `rgb(${l},${Math.round(l * 0.94)},${Math.round(l * 0.9)})`; if (split) { g.fillRect(4 + x, y - half, 1.3, half - split); g.fillRect(4 + x, y + split, 1.3, half - split) } else g.fillRect(4 + x, y - half, 1.3, half * 2)
      g.fillStyle = 'rgba(24,10,16,.62)'; g.fillRect(4 + x, y - half - 1, 1.3, 1.6); g.fillRect(4 + x, y + half - 0.6, 1.3, 1.8)
    }
    return Texture.from(c)
  })
}
/** A gull seen from the camera, wings at one moment of the beat, flying right. */
function gull(): Texture[] {
  return Array.from({ length: FLAPS }, (_, f) => {
    const [c, g] = canvas(64, 64), lift = Math.sin((f / FLAPS) * TAU), span = 22 - Math.abs(lift) * 5
    const wing = (side: number) => { const y = 32 + side * span, bend = -lift * 5; g.beginPath(); g.moveTo(38, 32); g.quadraticCurveTo(40 + bend, 32 + side * span * 0.5, 30 + bend, y); g.quadraticCurveTo(31 + bend * 0.5, 32 + side * span * 0.45, 27, 32); g.closePath() }
    g.lineJoin = 'round'; for (const side of [-1, 1]) { wing(side); g.strokeStyle = 'rgba(30,20,30,.75)'; g.lineWidth = 2.4; g.stroke(); g.fillStyle = side < 0 ? '#fff6ea' : '#cfc4c8'; g.fill() }
    g.fillStyle = '#fffaf0'; g.strokeStyle = 'rgba(30,20,30,.75)'; g.lineWidth = 1.6; g.beginPath(); g.ellipse(33, 32, 10, 3.6, 0, 0, TAU); g.stroke(); g.fill(); g.fillStyle = '#e8a040'; g.fillRect(43, 31, 4, 2); return Texture.from(c)
  })
}

export class Ambience {
  private readonly cloth = cloth(); private readonly gull = gull(); private homes = new Map<number, Home>(); private flocks: Flock[] = []; private wisps: Wisp[] = []; private time = 0
  private readonly art: FxArt; private readonly layers: { shades: Container; actors: Container; air: Container; glow: Container; low: Container }
  constructor(art: FxArt, layers: Ambience['layers']) { this.art = art; this.layers = layers; for (const t of [...this.cloth, ...this.gull]) { t.source.autoGarbageCollect = false; t.source.autoGenerateMipmaps = true } }
  /** The layers were emptied: forget what stood in them. */
  clear() { this.homes.clear(); this.flocks = []; this.wisps = [] }

  /** Asked each frame for each finished building in sight. x, y = centre of its picture. */
  home(key: number, id: string, x: number, y: number, order: number, color: number, alpha: number, dark: boolean) {
    const p = POINTS[id]; if (!p) return; let h = this.homes.get(key)
    if (!h) {
      const put = (t: Texture, l: Container) => { const s = new Sprite(t); l.addChild(s); return s }
      h = { flags: p.flags.map(() => { const s = put(this.cloth[0], this.layers.actors); s.anchor.set(0.03, 1); return s }), panes: p.panes.map(() => { const s = put(this.art.glow, this.layers.glow); s.anchor.set(0.5); return s }), seed: key * 1.7, asked: true, gone: 0 }; this.homes.set(key, h)
    }
    h.asked = true; const t = this.time
    h.flags.forEach((s, i) => { const [dx, dy, size] = p.flags[i]; s.visible = true; s.texture = this.cloth[Math.floor((t * 15 + h.seed * 3 + i * 5) % WAVES)]; s.position.set(x + dx, y + dy + 8 * size); s.scale.set(size * 0.62); s.zIndex = order + 1; s.tint = color; s.alpha = alpha })
    h.panes.forEach((s, i) => { const [dx, dy, r, c] = p.panes[i], q = t * 6 + h.seed + i * 2.3; s.visible = !dark; s.position.set(x + dx, y + dy); s.scale.set((r / 64) * 1.5); s.tint = c; s.alpha = alpha * (0.3 + 0.07 * Math.sin(q) + 0.05 * Math.sin(q * 2.7 + 1)) })
  }

  step(dt: number, box: Box, width: number, height: number) {
    this.time += dt
    for (const [k, h] of this.homes) { if (h.asked) h.gone = 0; else if (!h.gone) { for (const l of [h.flags, h.panes]) for (const s of l) s.visible = false; h.gone = dt || 0.001 } else if ((h.gone += dt) > 30) { for (const s of [...h.flags, ...h.panes]) s.destroy(); this.homes.delete(k) } h.asked = false }
    if (dt > 0) { this.fly(dt, box, width, height); this.drift(dt, box) }
  }
  private fly(dt: number, b: Box, width: number, height: number) {
    while (this.flocks.length < 2) {
      const birds: Bird[] = [], n = 4 + Math.floor(Math.random() * 5), first = !this.flocks.length && this.time < 1
      for (let i = 0; i < n; i++) { const s = new Sprite(this.gull[0]), shade = new Sprite(this.gull[0]); s.anchor.set(0.5); shade.anchor.set(0.5); shade.tint = 0x1a0c1c; this.layers.air.addChild(s); this.layers.shades.addChild(shade); birds.push({ s, shade, dx: -Math.ceil(i / 2) * rnd(40, 62), dy: (i % 2 ? 1 : -1) * Math.ceil(i / 2) * rnd(34, 52), phase: rnd(0, FLAPS), rate: rnd(9, 13) }) }
      const turn = rnd(0, TAU), x = first ? (b.l + b.r) / 2 : rnd(0, width), y = first ? (b.t + b.b) / 2 : rnd(0, height); this.flocks.push({ x, y, turn, veer: rnd(-0.1, 0.1), speed: rnd(120, 165), high: rnd(110, 170), birds })
    }
    for (const f of this.flocks) {
      // They wander, and turn back from the edges of the map
      if (Math.random() < dt * 0.25) f.veer = rnd(-0.28, 0.28); const out = f.x < -200 || f.y < -200 || f.x > width + 200 || f.y > height + 200, home = Math.atan2(height / 2 - f.y, width / 2 - f.x), off = ((home - f.turn + Math.PI * 3) % TAU) - Math.PI
      f.turn += (out ? Math.sign(off) * 0.6 : f.veer) * dt; const c = Math.cos(f.turn), s = Math.sin(f.turn); f.x += c * f.speed * dt; f.y += s * f.speed * K * dt
      for (const q of f.birds) {
        q.phase += q.rate * dt; const sway = Math.sin(this.time * 0.8 + q.dx) * 10, x = f.x + c * q.dx - s * (q.dy + sway), y = f.y + (s * q.dx + c * (q.dy + sway)) * K, on = x > b.l - 60 && x < b.r + 200 && y > b.t - 260 && y < b.b + 60
        q.s.visible = q.shade.visible = on; if (!on) continue; const glide = Math.sin(this.time * 0.5 + q.dy) > 0.25, t = this.gull[glide ? 0 : Math.floor(q.phase) % FLAPS]
        q.s.texture = q.shade.texture = t; q.s.rotation = q.shade.rotation = f.turn; q.s.scale.set(0.78); q.shade.scale.set(0.7, 0.6); q.s.position.set(x, y); q.shade.position.set(x + f.high * 0.62, y + f.high); q.shade.alpha = 0.3
      }
    }
  }
  /** Low streaks of salt carried by the wind, over the ground and under everybody. */
  private drift(dt: number, b: Box) {
    if (this.wisps.length < 16 && Math.random() < dt * 5) {
      const s = new Sprite(this.art.puffs[Math.floor(Math.random() * this.art.puffs.length)]); s.anchor.set(0.5); s.tint = 0xffeede; s.alpha = 0; s.rotation = rnd(-0.1, 0.06); s.position.set(rnd(b.l - 200, b.r), rnd(b.t, b.b)); this.layers.low.addChild(s)
      this.wisps.push({ s, age: 0, life: rnd(3.5, 6.5), vx: rnd(75, 150), vy: rnd(-10, 6), a: rnd(0.12, 0.24), stretch: rnd(1.8, 3.6) })
    }
    this.wisps = this.wisps.filter(w => { w.age += dt; const k = w.age / w.life; if (k >= 1) { w.s.destroy(); return false } w.s.x += w.vx * dt; w.s.y += (w.vy + Math.sin(w.age * 2 + w.stretch) * 8) * dt; w.s.scale.set(w.stretch * (0.7 + k * 0.7), 0.3 + k * 0.16); w.s.alpha = w.a * Math.sin(Math.PI * k); return true })
  }
}
