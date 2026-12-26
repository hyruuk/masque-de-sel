// Carved surfaces of the interface, painted once at start: a height field lit from the upper left, like the baked sprites.
import { canvas, fbm } from '../render/fxart.ts'

type RGB = [number, number, number]
let grain: Float32Array | null = null
const at = (x: number, y: number) => (grain ??= fbm(256, 4, 6))[(((Math.floor(y) % 256) + 256) % 256) * 256 + (((Math.floor(x) % 256) + 256) % 256)]
const clamp = (v: number) => Math.min(1, Math.max(0, v)), dome = (d: number, r: number) => (d >= r ? 0 : Math.sqrt(1 - (d / r) ** 2))
function relief(w: number, h: number, height: (x: number, y: number) => number, color: (x: number, y: number, z: number) => [...RGB, number], shine = 0.5): HTMLCanvasElement {
  const [c, g] = canvas(w, h), img = g.createImageData(w, h)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const z = height(x, y), dx = height(x + 1, y) - height(x - 1, y), dy = height(x, y + 1) - height(x, y - 1), l = Math.hypot(dx, dy, 2), nx = -dx / l, ny = -dy / l, nz = 2 / l
    const diff = clamp(nx * -0.55 + ny * -0.6 + nz * 0.58), spec = clamp(nx * -0.35 + ny * -0.42 + nz * 0.84) ** 26 * shine, [r, q, b, a] = color(x, y, z), k = 0.28 + diff * 1.05
    img.data.set([r * k + 255 * spec, q * k + 226 * spec, b * k + 190 * spec, a * 255], (y * w + x) * 4)
  }
  g.putImageData(img, 0, 0); return c
}
/** Nine-slice frame: an iron band with a brass lip and riveted corners. `b` = border width in px. */
function frame(b: number, metal: RGB, lip: RGB, fill: [...RGB, number], stud: number): HTMLCanvasElement {
  const S = b * 6, edge = (x: number, y: number) => Math.min(x, y, S - 1 - x, S - 1 - y), corner = (x: number, y: number) => Math.hypot(Math.min(x, S - 1 - x) - b * 0.5, Math.min(y, S - 1 - y) - b * 0.5)
  const height = (x: number, y: number) => { const d = edge(x, y); if (d < 0) return 0; const band = d < b * 0.78 ? Math.sin((d / (b * 0.78)) * Math.PI) ** 0.6 * b * 0.28 : 0, rim = d >= b * 0.78 && d < b ? Math.sin(((d - b * 0.78) / (b * 0.22)) * Math.PI) * b * 0.16 : 0; return band + rim + dome(corner(x, y), stud) * stud * 0.9 + (d < b ? (at(x * 3, y * 3) - 0.5) * b * 0.16 : 0) }
  return relief(S, S, height, (x, y) => { const d = edge(x, y), c = corner(x, y) < stud, rust = clamp((at(x * 2 + 40, y * 2) - 0.5) * 5); if (d >= b) return fill; const m = c || d >= b * 0.78 ? lip : metal; return [m[0] + rust * 40, m[1] + rust * 12, m[2] - rust * 6, 1] }, 0.55)
}
/** Ship planks, dark and salt-stained. Tiles in both directions. */
const planks = () => relief(256, 256, (x, y) => { const p = ((x % 64) + 64) % 64, k = Math.floor((((x % 256) + 256) % 256) / 64); return (p < 2 || p > 61 ? -3 : 0) + at(x * 6 + k * 50, y * 0.5 + k * 90) * 3.2 + at(x * 2, y * 2) * 0.8 }, (x, y) => { const k = Math.floor(x / 64), s = clamp((at(x + 30, y) - 0.6) * 4), t = [0, 7, -5, 4][k]; return [46 + t + s * 46, 34 + t + s * 42, 43 + t + s * 40, 1] }, 0.05)

/** The Mask: a drowned figurehead crusted with salt. Used as the emblem of the game. */
export function mask(S: number): HTMLCanvasElement {
  const n = S / 100, eye = (x: number, y: number) => { const ex = Math.abs(x - 50) - 17, ey = y - 46 - Math.abs(ex) * 0.1 + ex * 0.16; return Math.hypot(ex / 11.5, ey / (ey < 0 ? 4.4 : 5.6)) }
  const shape = (x: number, y: number) => { const w = y < 42 ? 34 * Math.sqrt(Math.max(0, 1 - ((42 - y) / 38) ** 2.2)) : 34 * Math.max(0, 1 - ((y - 42) / 54) ** 2.1) ** 0.62; return w > 0 ? Math.abs(x - 50) / w : 9 }
  const H = (px: number, py: number) => {
    const x = px / n, y = py / n, s = shape(x, y); if (s > 1) return 0
    let z = Math.sqrt(1 - s * s * 0.96) * 20; const c = Math.abs(x - 50)
    z += 5.5 * Math.exp(-((c / 4.2) ** 2)) * clamp((y - 36) / 24) * clamp((70 - y) / 4) + 2.4 * Math.exp(-(((y - 37 - c * 0.1) / 3) ** 2)) * clamp(1.3 - c / 28) // nose, brow
    z -= 5 * Math.exp(-(((y - 80) / 2.1) ** 2) - (c / 9) ** 4) - 2.2 * Math.exp(-(((y - 76.4) / 2) ** 2) - (c / 9) ** 2) - 2.6 * Math.exp(-(((y - 84) / 2.4) ** 2) - (c / 7) ** 2)
    z -= 7 * clamp(1.5 - eye(x, y) * 1.1); const crack = Math.abs(x - 63 - (at(y * 5, 11) - 0.5) * 22 - (y - 20) * 0.12); if (y < 74) z -= 2.6 * clamp(1 - crack / 0.8)
    return (z + (at(x * 4, y * 4) - 0.5) * 1.6 + clamp((at(x * 2.2 + 70, y * 2.2) - 0.55) * 6) * 1.5) * n
  }
  return relief(S, S, H, (px, py) => {
    const x = px / n, y = py / n, s = shape(x, y), a = clamp((1 - s) * 34 * n * 0.5), salt = clamp((at(x * 2.2 + 70, y * 2.2) - 0.5) * 7 + (y > 70 ? 0.2 : 0)), e = clamp((1 - eye(x, y)) * 7), tear = clamp(1 - Math.abs(x - 32 - Math.sin(y * 0.2) * 0.8) / 1.5) * clamp((y - 50) / 3) * clamp((86 - y) / 10), mix = (p: number, q: number, k: number) => p + (q - p) * k
    let c: RGB = [mix(176, 240, salt), mix(150, 226, salt), mix(128, 208, salt)]; c = [mix(c[0], 134, tear), mix(c[1], 14, tear), mix(c[2], 20, tear)]; return [mix(c[0], 8, e), mix(c[1], 4, e), mix(c[2], 8, e), a]
  }, 0.4)
}
/** The carved surfaces, painted. Only captures/bakeskin.mjs calls this: painting took a second on every visit, so the page now uses the files of public/skin. */
export const paintSkin = (): Record<string, HTMLCanvasElement> => ({
  'wood': planks(),
  'iron': frame(22, [92, 80, 86], [214, 160, 84], [24, 17, 26, 0.93], 8),
  'slot': frame(9, [74, 62, 70], [150, 112, 66], [0, 0, 0, 0], 0),
  'slot-on': frame(9, [196, 146, 76], [255, 214, 140], [0, 0, 0, 0], 0),
  'btn': frame(8, [104, 84, 82], [170, 126, 72], [58, 44, 54, 1], 0),
  'btn-red': frame(8, [176, 112, 72], [232, 178, 100], [122, 26, 32, 1], 0),
  'mask': mask(360),
})
export function dressPage() { for (const k of ['wood', 'iron', 'slot', 'slot-on', 'btn', 'btn-red', 'mask']) document.documentElement.style.setProperty(`--${k}`, `url(${new URL(`skin/${k}.webp`, document.baseURI).href})`) }

// Mouse cursors, drawn as SVG so they stay sharp.
const svg = (body: string, x: number, y: number, fallback: string) => `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' width='40' height='40' viewBox='0 0 40 40' fill='none' stroke-linejoin='round' stroke-linecap='round'>${body}</svg>`)}") ${x} ${y}, ${fallback}`
const twice = (d: string, color: string, w = 3) => `<path d='${d}' stroke='#17121a' stroke-width='${w + 3}'/><path d='${d}' stroke='${color}' stroke-width='${w}'/>`
const solid = (d: string, color: string) => `<path d='${d}' fill='${color}' stroke='#17121a' stroke-width='2'/>`
const arrow = 'M3 2 L3 25 L9.5 19.5 L14 29 L18.5 27 L14.2 17.8 L23 17 Z'
export const CURSORS: Record<string, string> = {
  normal: svg(solid(arrow, '#efe2cf'), 3, 2, 'default'),
  select: svg(twice('M6 13V6h7M27 6h7v7M34 27v7h-7M13 34H6v-7', '#b7e07a'), 20, 20, 'pointer'),
  move: svg(twice('M20 5v9M20 26v9M5 20h9M26 20h9M20 20h.01', '#efe2cf'), 20, 20, 'crosshair'),
  attack: svg(`<circle cx='20' cy='20' r='11' stroke='#17121a' stroke-width='6'/><circle cx='20' cy='20' r='11' stroke='#ff5a48' stroke-width='3'/>` + twice('M20 3v10M20 27v10M3 20h10M27 20h10', '#ff5a48'), 20, 20, 'crosshair'),
  amove: svg(twice('M20 4v8M20 28v8M4 20h8M28 20h8', '#ff5a48') + solid('M20 14l5 7h-3.500v6h-3v-6H15z', '#ffb09a'), 20, 20, 'crosshair'),
  harvest: svg(solid('M20 3l8 11-8 22-8-22z', '#9fe8e4') + `<path d='M12 14h16M20 3v33' stroke='#2d5f68' stroke-width='1.500'/>`, 20, 20, 'copy'),
  loot: svg(solid('M5 18c0-8 30-8 30 0v15H5z', '#c08a4c') + `<path d='M5 21h30M18 19h4v6h-4z' stroke='#17121a' stroke-width='2' fill='#ffe08a'/>`, 20, 22, 'copy'),
  capture: svg(solid('M10 37V4h3v2h19l-6 7 6 7H13v17z', '#e2544a'), 11, 36, 'copy'),
  no: svg(`<circle cx='20' cy='20' r='12' stroke='#17121a' stroke-width='7'/><circle cx='20' cy='20' r='12' stroke='#c9b8a8' stroke-width='3.500'/>` + twice('M12 28L28 12', '#c9b8a8'), 20, 20, 'not-allowed'),
  repair: svg(solid('M6 30L20 16c-2-7 4-13 11-11l-6 6 4 4 6-6c2 7-4 13-11 11L10 34z', '#e8c27a'), 12, 28, 'pointer'),
  sell: svg(`<circle cx='20' cy='20' r='14' fill='#d6a75a' stroke='#17121a' stroke-width='3'/><path d='M20 11l5 7-5 12-5-12z' fill='#efffff' stroke='#17121a' stroke-width='1.500'/>`, 20, 20, 'pointer'),
  rally: svg(solid('M9 37V4l22 8-19 8v17z', '#efe2cf'), 10, 36, 'crosshair'),
  pan: svg(twice('M20 4v32M4 20h32M15 9l5-5 5 5M15 31l5 5 5-5M9 15l-5 5 5 5M31 15l5 5-5 5', '#efe2cf', 2.5), 20, 20, 'grabbing'),
}
