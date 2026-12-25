// Small effect textures drawn once at start: light, smoke puffs, flashes, tracers, scorch, haze.
import { Texture } from 'pixi.js'

let seed = 99
const rand = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
export function canvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')!] }

/** Fractal value noise on a wrapping grid, 0..1. */
export function fbm(size: number, base: number, octaves = 5): Float32Array {
  const out = new Float32Array(size * size); let amp = 1, total = 0
  for (let o = 0; o < octaves; o++) {
    const n = base << o, g = Float32Array.from({ length: n * n }, rand)
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const u = (x / size) * n, v = (y / size) * n, i = Math.floor(u), j = Math.floor(v), s = (t: number) => t * t * (3 - 2 * t), a = s(u - i), b = s(v - j), q = (p: number, r: number) => g[(r % n) * n + (p % n)]
      out[y * size + x] += amp * ((q(i, j) * (1 - a) + q(i + 1, j) * a) * (1 - b) + (q(i, j + 1) * (1 - a) + q(i + 1, j + 1) * a) * b)
    }
    total += amp; amp *= 0.55
  }
  return out.map(v => v / total)
}
function paint(size: number, f: (x: number, y: number, i: number) => [number, number, number, number]): Texture {
  const [c, g] = canvas(size, size), img = g.createImageData(size, size)
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) { const i = y * size + x; img.data.set(f((x / size) * 2 - 1, (y / size) * 2 - 1, i).map((v, k) => (k === 3 ? v * 255 : v)), i * 4) }
  g.putImageData(img, 0, 0); return Texture.from(c)
}
const clamp = (v: number) => Math.min(1, Math.max(0, v))

export function makeFx() {
  const glow = paint(128, (x, y) => [255, 255, 255, clamp(1 - Math.hypot(x, y)) ** 2.4])
  const puffs = [0, 1, 2, 3].map(() => { const n = fbm(128, 4); return paint(128, (x, y, i) => { const d = Math.hypot(x, y), a = clamp((1 - d) * 1.5 + (n[i] - 0.5) * 2.4 - 0.25), l = 150 + 90 * clamp(0.5 - x * 0.35 - y * 0.35 + (n[i] - 0.5) * 1.4); return [l, l * 0.9, l * 0.82, a * clamp((1 - d) * 3) * 0.8] }) })
  const flashes = [0, 1, 2].map(() => { const n = fbm(96, 5); const k = 4 + Math.floor(rand() * 3), p = rand() * 6; return paint(96, (x, y, i) => { const X = x + 0.6, d = Math.hypot(X * 0.62, y * 1.25), a = Math.atan2(y * 1.4, X), v = clamp(1.05 - d * (1.25 + 0.55 * Math.sin(a * k + p)) + (n[i] - 0.5) * 0.9); return [255, 120 + 135 * v, 40 + 200 * v * v, clamp(v * 1.7) * clamp((1 - Math.hypot(x, y)) * 4)] }) })
  const scorches = [0, 1, 2].map(() => { const n = fbm(128, 5); return paint(128, (x, y, i) => { const d = Math.hypot(x, y); return [16, 11, 11, clamp((1 - d) * 1.5 + (n[i] - 0.5) * 2.2 - 0.3) * clamp((1 - d) * 4) * 0.8] }) })
  const bloods = [0, 1].map(() => { const n = fbm(96, 7); return paint(96, (x, y, i) => { const d = Math.hypot(x, y); return [74, 8, 12, clamp(((n[i] - 0.52) * 5 + (0.62 - d) * 2.2)) * clamp((1 - d) * 4) * 0.85] }) })
  const [tc, tg] = canvas(96, 12), grad = tg.createLinearGradient(0, 0, 96, 0)
  grad.addColorStop(0, 'rgba(255,90,20,0)'); grad.addColorStop(0.75, 'rgba(255,170,70,.75)'); grad.addColorStop(1, 'rgba(255,248,220,1)'); tg.fillStyle = grad
  tg.beginPath(); tg.moveTo(0, 6); tg.quadraticCurveTo(80, 1, 94, 4); tg.quadraticCurveTo(97, 6, 94, 8); tg.quadraticCurveTo(80, 11, 0, 6); tg.fill()
  const h = fbm(512, 3, 6), haze = paint(512, (_x, _y, i) => [226, 178, 146, clamp((h[i] - 0.44) * 3) * 0.55])
  const q = fbm(512, 2, 5), cloud = paint(512, (_x, _y, i) => [22, 12, 30, clamp((q[i] - 0.47) * 4.5) * 0.4])
  const [vc, vg] = canvas(256, 160), v = vg.createRadialGradient(128, 80, 60, 128, 80, 160); v.addColorStop(0, 'rgba(18,8,20,0)'); v.addColorStop(1, 'rgba(18,8,20,.62)'); vg.fillStyle = v; vg.fillRect(0, 0, 256, 160)
  const ring = paint(256, (x, y) => { const d = Math.hypot(x, y); return [255, 255, 255, clamp(1 - Math.abs(d - 0.92) * 24) + 0.16 * clamp(1 - Math.abs(d - 0.8) * 6) * Number(d < 0.92)] })
  const flames = [0, 1, 2].map(() => { const n = fbm(96, 4); return paint(96, (x, y, i) => { const w = 0.55 * (1 - Math.max(0, -y) * 0.75), v = clamp(1.15 - Math.abs(x) / w * 0.9 - Math.max(0, y) * 1.3 - Math.max(0, -y) * 0.7 + (n[i] - 0.5) * 1.5); return [255, 70 + 170 * v, 20 + 150 * v * v * v, clamp(v * 1.8) * clamp((1 - Math.hypot(x, y)) * 5)] }) })
  const crystals = [0, 1, 2, 3, 4, 5].map(crystal)
  const wisp = fbm(256, 4, 6), noise = paint(256, (_x, _y, i) => { const v = clamp((wisp[i] - 0.5) * 1.9 + 0.5) * 255; return [v, v, v, 1] })
  return { ring, flames, crystals, noise, glow, puffs, flashes, scorches, bloods, tracer: Texture.from(tc), haze, cloud, vignette: Texture.from(vc) }
}
/** A cluster of salt prisms, lit from the upper left like the baked sprites. */
function crystal(k: number): Texture {
  const [c, g] = canvas(120, 120), n = 5 + (k % 3)
  const s = g.createRadialGradient(66, 96, 4, 66, 96, 44); s.addColorStop(0, 'rgba(24,10,26,.6)'); s.addColorStop(1, 'rgba(24,10,26,0)'); g.fillStyle = s; g.save(); g.translate(0, 58); g.scale(1, 0.4); g.fillRect(0, 0, 120, 160); g.restore()
  const prisms = Array.from({ length: n }, (_, i) => ({ x: 60 + (i - (n - 1) / 2) * 13 + rand() * 6 - 3, y: 90 + rand() * 14, h: 30 + rand() * 46 * (1 - Math.abs(i - (n - 1) / 2) / n), w: 7 + rand() * 6, t: (i - (n - 1) / 2) * 0.16 + rand() * 0.2 - 0.1 })).sort((a, b) => a.y - b.y)
  for (const p of prisms) {
    g.save(); g.translate(p.x, p.y); g.rotate(p.t)
    const face = (x: number[], top: string, low: string) => { const f = g.createLinearGradient(0, -p.h, 0, 0); f.addColorStop(0, top); f.addColorStop(1, low); g.fillStyle = f; g.beginPath(); g.moveTo(x[0], 0); g.lineTo(x[0], -p.h * 0.78); g.lineTo(p.w * 0.1, -p.h); g.lineTo(x[1], -p.h * 0.72); g.lineTo(x[1], 3); g.closePath(); g.fill() }
    face([-p.w, -p.w * 0.2], '#f3fffb', '#8fc4c4'); face([-p.w * 0.2, p.w], '#9ed2d2', '#3e6f7c')
    g.strokeStyle = 'rgba(255,255,255,.75)'; g.lineWidth = 1; g.beginPath(); g.moveTo(-p.w * 0.2, -1); g.lineTo(-p.w * 0.2, -p.h * 0.76); g.lineTo(p.w * 0.1, -p.h); g.stroke(); g.restore()
  }
  return Texture.from(c)
}
export type FxArt = ReturnType<typeof makeFx>
