import { Rectangle, Texture } from 'pixi.js'
import books from './fx/flipbooks.json'
import { LOOKS, type Look } from './looks.ts'

/** The camera looks down at 50 degrees: ground depth shrinks by K, height rises by LIFT per world unit. */
export const PPU = 62, K = Math.sin((50 * Math.PI) / 180), LIFT = Math.cos((50 * Math.PI) / 180) * PPU
export interface Frame { texture: Texture; ax: number; ay: number; scale: number }
/** Looping fires and smoke columns, one-shot blasts. Baked by fx/bake.py. `foot` = where it stands, from the top of a frame. */
export interface Book { frames: Texture[]; fps: number; foot: number; w: number; h: number }
const BOOKS = import.meta.glob('./fx/*.webp', { eager: true, query: '?url', import: 'default' }) as Record<string, string>
/** Units are repacked at load with a drawn edge: dark on the shadow side, lit on the sun side, so they stand out of a crowd at no cost per frame. */
const PAD = 5, EDGE: Record<string, string> = { red: 'rgba(255,190,140,.62)', teal: 'rgba(196,226,200,.55)' }
/** `file`: this set shares the picture of another one. */
interface Index { [name: string]: { file?: string; size: number; scale: number; frames: Record<string, number[]> } }

/** Until a model exists, its closest kin stands in, with a written name on the field (see WorldView). */
const KIN: Record<string, string> = { fossoyeuse: 'pelerin', veuve: 'harponneur', brulesel: 'carene', corne: 'carene', bombarde: 'carene', penitent: 'carene', goeland: 'skiff', chantier: 'saline', forge: 'dortoir', reliquaire: 'condenseur' }
const PLAIN: Look = { mid: 0.6, walk: 1, pace: 9, heads: 16, scale: 1, top: 2.4, guns: [[0.8, 0, 1]], remains: 'epave-leger' }

/** Lets the page answer the mouse between two sheets: the menus are in use meanwhile. One at a time. */
let line = Promise.resolve()
const breath = () => (line = line.then(() => new Promise<void>(r => setTimeout(r))))
async function image(url: string): Promise<HTMLImageElement> { const i = new Image(); i.fetchPriority = 'low'; i.src = url; await i.decode(); return i } // the menus are already in use: their pictures go first

export class Sheets {
  private frames = new Map<string, Frame>(); private sets = new Set<string>(); private names = new Map<string, string[]>(); private resolved = new Map<string, string>(); private icons = new Map<string, string>()
  readonly books: Record<'fire' | 'blast' | 'plume', Book[]> = { fire: [], blast: [], plume: [] }
  static async load(progress: (f: number) => void): Promise<Sheets> {
    const s = new Sheets(), index = (await (await fetch('sprites/sprites.json')).json()) as Index, names = Object.keys(index), files = new Map<string, Promise<Texture['source']>>(); let done = 0
    await Promise.all(names.map(async n => {
      try {
        const file = index[n].file ?? n; if (!files.has(file)) files.set(file, image(`sprites/${file}.webp`).then(i => { const s = Texture.from(i).source; s.autoGenerateMipmaps = true; s.scaleMode = 'linear'; return s })); const source = await files.get(file)!
        for (const [f, [x, y, w, h, ox, oy]] of Object.entries(index[n].frames)) s.frames.set(`${n}/${f}`, { texture: new Texture({ source, frame: new Rectangle(x, y, w, h) }), ax: (index[n].size / 2 - ox) / w, ay: (index[n].size / 2 - oy) / h, scale: index[n].scale ?? 1 })
        s.sets.add(n); await breath(); if (Object.keys(index[n].frames).length >= 16 && !n.endsWith('-ombre')) s.edge(n, Object.keys(index[n].frames), source.resource as HTMLImageElement)
      } catch { console.warn(`sprite sheet missing: ${n}`) }
      progress(++done / names.length)
    }))
    await Promise.all(Object.entries(books).map(async ([n, b]) => {
      const url = BOOKS[`./fx/${n}.webp`], kind = n.split('-')[0] as 'fire'; if (!url || !s.books[kind]) return
      const source = Texture.from(await image(url)).source; source.autoGenerateMipmaps = true
      s.books[kind].push({ frames: Array.from({ length: b.n }, (_, i) => new Texture({ source, frame: new Rectangle((i % b.cols) * b.w, Math.floor(i / b.cols) * b.h, b.w, b.h) })), fps: b.fps, foot: b.foot, w: b.w, h: b.h })
    }))
    return s
  }
  private edge(n: string, keys: string[], img: HTMLImageElement) {
    const list = keys.map(k => ({ k: `${n}/${k}`, f: this.frames.get(`${n}/${k}`)! })).sort((a, b) => b.f.texture.frame.height - a.f.texture.frame.height), W = Math.min(4096, Math.max(img.width + PAD * 24, 256)), at: [number, number][] = []; let x = 0, y = 0, row = 0
    for (const { f } of list) { const w = f.texture.frame.width + PAD * 2, h = f.texture.frame.height + PAD * 2; if (x + w > W) { x = 0; y += row; row = 0 } at.push([x, y]); x += w; row = Math.max(row, h) }
    const layer = (color: string) => { const c = document.createElement('canvas'); c.width = W; c.height = y + row; const g = c.getContext('2d')!; list.forEach(({ f }, i) => { const q = f.texture.frame; g.drawImage(img, q.x, q.y, q.width, q.height, at[i][0] + PAD, at[i][1] + PAD, q.width, q.height) }); if (color) { g.globalCompositeOperation = 'source-in'; g.fillStyle = color; g.fillRect(0, 0, W, c.height) } return c }
    const dark = layer('rgba(20,9,22,.5)'), lit = layer(EDGE[n.endsWith('-teal') ? 'teal' : 'red']), body = layer(''), out = document.createElement('canvas'); out.width = W; out.height = body.height; const g = out.getContext('2d')!
    // Small figures get more shadow and hardly any light: a bright outline on each soldier turns a company into knitting
    const small = keys.length > 64 && list[0].f.texture.frame.height * list[0].f.scale < 160, z = 1 / list[0].f.scale // the edge keeps its width in the world when sprites are baked finer
    for (const [dx, dy] of [[1, 2.4], [2.4, 1.2], [-1, 1.6], ...(small ? [[-2, -0.6], [1.6, -1.4]] : [])]) g.drawImage(dark, dx * z, dy * z); g.globalAlpha = small ? 0.25 : 1; g.drawImage(lit, -1.3 * z, -1.3 * z); g.globalAlpha = 1; g.drawImage(body, 0, 0)
    const source = Texture.from(out).source; source.autoGenerateMipmaps = true
    list.forEach(({ k, f }, i) => { const q = f.texture.frame, w = q.width + PAD * 2, h = q.height + PAD * 2; this.frames.set(k, { texture: new Texture({ source, frame: new Rectangle(at[i][0], at[i][1], w, h) }), ax: (f.ax * q.width + PAD) / w, ay: (f.ay * q.height + PAD) / h, scale: f.scale }) })
  }
  /** Every picture the field may need, once each. */
  sources() { return new Set([...[...this.frames.values()].map(f => f.texture.source), ...Object.values(this.books).flat().map(b => b.frames[0].source)]) }
  /** Name of a random frame of a set: the dead never lie twice the same way. */
  any(set: string) { let l = this.names.get(set); if (!l) { l = [...this.frames.keys()].filter(k => k.startsWith(`${set}/`)).map(k => k.slice(set.length + 1)); this.names.set(set, l) } return l[Math.floor(Math.random() * l.length)] ?? '00-00' }
  has(set: string) { return this.sets.has(set) }
  frame(key: string): Frame | undefined { return this.frames.get(key) }
  /** Sheet name for a definition in an army's colours, or of its closest kin, or ''. */
  sheet(id: string, army: number): string {
    const key = `${id}:${army}`; let r = this.resolved.get(key)
    if (r === undefined) { const c = army === 1 ? 'teal' : 'red', own = (q: string) => [`${q}-${c}`, q, `${q}-red`].find(n => this.sets.has(n)); r = own(id) ?? (KIN[id] && own(KIN[id])) ?? ''; this.resolved.set(key, r) }
    return r
  }
  /** True when the sheet shows another model than the one asked for. */
  borrowed(id: string) { return !['-red', '-teal', ''].some(c => this.sets.has(id + c)) }
  look(id: string): Look { return LOOKS[this.borrowed(id) ? KIN[id] ?? id : id] ?? PLAIN }
  /** Portrait for the command bar, as an image URL. */
  icon(id: string, army = 0): string {
    const key = `${id}:${army}`; let url = this.icons.get(key); if (url !== undefined) return url
    const set = this.sheet(id, army), f = this.frames.get(`${set}/00-14`) ?? this.frames.get(`${set}/00-00`); if (!f) return ''
    const r = f.texture.frame, c = document.createElement('canvas'), k = Math.min(1, 300 / Math.max(r.width, r.height)); c.width = Math.ceil(r.width * k); c.height = Math.ceil(r.height * k)
    const g = c.getContext('2d')!; g.imageSmoothingQuality = 'high'; g.drawImage(f.texture.source.resource as CanvasImageSource, r.x, r.y, r.width, r.height, 0, 0, c.width, c.height)
    url = c.toDataURL('image/webp', 0.9); this.icons.set(key, url); return url
  }
}
