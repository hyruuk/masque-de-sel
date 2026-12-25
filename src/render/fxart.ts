// Small effect textures drawn once at start: light, smoke puffs, flashes, tracers, scorch, craters, debris.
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
  // Light pools: a wide soft foot under a brighter heart
  const falloff = paint(128, (x, y) => { const d = Math.hypot(x, y), e = clamp(1 - d); return [255, 255, 255, e * e * (0.35 + 0.65 * e) + 0.0001] })
  // A spark seen along its flight, bright at the head
  const streak = paint(64, (x, y) => { const w = 0.16 + 0.1 * (x + 1), v = clamp(1 - Math.abs(y) / w) * clamp((x + 1) / 1.4) ** 1.5 * clamp((1 - x) * 6); return [255, 190 + 65 * v, 110 + 140 * v * v, v] })
  const contact = paint(64, (x, y) => [22, 12, 24, clamp(1 - Math.hypot(x, y)) ** 1.25 * 0.9])
  // Shell holes: a height field lit from the upper left, like everything else
  const craters = [0, 1, 2].map(() => {
    const n = fbm(160, 5, 5), H = (x: number, y: number, i: number) => { const d = Math.hypot(x, y) + (n[i] - 0.5) * 0.36; return -0.62 * Math.exp(-((d / 0.27) ** 2)) + 0.3 * Math.exp(-(((d - 0.42) / 0.11) ** 2)) + (n[i] - 0.5) * 0.5 * clamp(1 - d) }
    return paint(160, (x, y, i) => { const e = 1 / 80, g = (H(x + e, y, Math.min(i + 1, 25599)) - H(x, y, i)) * 9 + (H(x, y + e, Math.min(i + 160, 25599)) - H(x, y, i)) * 9, d = Math.hypot(x, y), soot = clamp(1.15 - d * 1.5 + (n[i] - 0.5) * 1.3), l = clamp(0.52 + g * 0.62); return [30 + 172 * l * (1 - soot * 0.55), 22 + 128 * l * (1 - soot * 0.6), 24 + 100 * l * (1 - soot * 0.58), clamp((1 - d) * 2.4 + (n[i] - 0.5) * 2.6 - 0.35) * clamp((1 - d) * 5) * clamp(0.35 + soot + Math.abs(l - 0.5) * 1.4)] })
  })
  const chunks = [0, 1, 2, 3].map(() => { // splinters of wood, stone and iron
    const [c, g] = canvas(24, 24), k = 5 + Math.floor(rand() * 3), pts = Array.from({ length: k }, (_, i) => { const a = (i / k) * Math.PI * 2, r = 5 + rand() * 6; return [12 + Math.cos(a) * r, 12 + Math.sin(a) * r * 0.75] })
    g.beginPath(); pts.forEach(([x, y]) => g.lineTo(x, y)); g.closePath(); g.fillStyle = '#4a3530'; g.fill(); g.beginPath(); pts.slice(Math.floor(k / 2)).forEach(([x, y]) => g.lineTo(x, y)); g.lineTo(12, 12); g.closePath(); g.fillStyle = '#b08a70'; g.fill(); return Texture.from(c)
  })
  const track = paint(48, (x, y) => { const v = clamp(1 - Math.abs(Math.abs(y) - 0.62) * 5) * (0.55 + 0.45 * Math.sign(Math.sin(x * 25))) * clamp((1 - Math.abs(x)) * 5); return [44, 28, 30, v * 0.5] })
  const ring = paint(256, (x, y) => { const d = Math.hypot(x, y); return [255, 255, 255, clamp(1 - Math.abs(d - 0.92) * 24) + 0.16 * clamp(1 - Math.abs(d - 0.8) * 6) * Number(d < 0.92)] })
  const wisp = fbm(512, 4, 7), noise = paint(512, (_x, _y, i) => { const v = clamp((wisp[i] - 0.5) * 1.9 + 0.5) * 255; return [v, v, v, 1] })
  return { ring, noise, glow, puffs, flashes, scorches, bloods, tracer: Texture.from(tc), falloff, streak, contact, craters, chunks, track }
}
export type FxArt = ReturnType<typeof makeFx>
