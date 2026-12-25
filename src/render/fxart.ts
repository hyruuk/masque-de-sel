// Small effect textures drawn once at start: light, smoke puffs, flashes, tracers, scorch, haze.
import { Texture } from 'pixi.js'
import { Rng } from '../sim/battle.ts'

const rng = new Rng(99), rand = () => rng.next() / 4294967296
function canvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')!] }

/** Fractal value noise on a wrapping grid, 0..1. */
function fbm(size: number, base: number, octaves = 5): Float32Array {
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
  const [vc, vg] = canvas(256, 160), v = vg.createRadialGradient(128, 80, 60, 128, 80, 160); v.addColorStop(0, 'rgba(18,8,20,0)'); v.addColorStop(1, 'rgba(18,8,20,.62)'); vg.fillStyle = v; vg.fillRect(0, 0, 256, 160)
  return { glow, puffs, flashes, scorches, bloods, tracer: Texture.from(tc), haze, vignette: Texture.from(vc) }
}
export type FxArt = ReturnType<typeof makeFx>
