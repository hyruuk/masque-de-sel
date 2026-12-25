import { Rectangle, Texture } from 'pixi.js'
import books from './fx/flipbooks.json'
import { LOOKS, type Look } from './looks.ts'

/** The camera looks down at 50 degrees: ground depth shrinks by K, height rises by LIFT per world unit. */
export const PPU = 62, K = Math.sin((50 * Math.PI) / 180), LIFT = Math.cos((50 * Math.PI) / 180) * PPU
export interface Frame { texture: Texture; ax: number; ay: number; scale: number }
/** Looping fires and smoke columns, one-shot blasts. Baked by fx/bake.py. `foot` = where it stands, from the top of a frame. */
export interface Book { frames: Texture[]; fps: number; foot: number; w: number; h: number }
const BOOKS = import.meta.glob('./fx/*.webp', { eager: true, query: '?url', import: 'default' }) as Record<string, string>
/** Flat white copies of the unit sheets, at this fraction of their size, for edges and halos. */
const FLAT = 0.5
interface Index { [name: string]: { size: number; scale: number; frames: Record<string, number[]> } }

/** Until a model exists, its closest kin stands in, with a written name on the field (see WorldView). */
const KIN: Record<string, string> = { fossoyeuse: 'pelerin', veuve: 'harponneur', brulesel: 'carene', corne: 'carene', bombarde: 'carene', penitent: 'carene', goeland: 'skiff', chantier: 'saline', forge: 'dortoir', reliquaire: 'condenseur' }
const PLAIN: Look = { mid: 0.6, walk: 1, pace: 9, heads: 16, scale: 1, top: 2.4, guns: [[0.8, 0, 1]], remains: 'epave-leger' }

async function image(url: string): Promise<HTMLImageElement> { const i = new Image(); i.src = url; await i.decode(); return i }

export class Sheets {
  private frames = new Map<string, Frame>(); private sets = new Set<string>(); private resolved = new Map<string, string>(); private icons = new Map<string, string>(); private flats = new Map<string, Frame>()
  readonly books: Record<'fire' | 'blast' | 'plume', Book[]> = { fire: [], blast: [], plume: [] }
  static async load(progress: (f: number) => void): Promise<Sheets> {
    const s = new Sheets(), index = (await (await fetch('sprites/sprites.json')).json()) as Index, names = Object.keys(index).filter(n => n !== 'plate'); let done = 0
    await Promise.all(names.map(async n => {
      try {
        const source = Texture.from(await image(`sprites/${n}.webp`)).source; source.autoGenerateMipmaps = true; source.scaleMode = 'linear'
        for (const [f, [x, y, w, h, ox, oy]] of Object.entries(index[n].frames)) s.frames.set(`${n}/${f}`, { texture: new Texture({ source, frame: new Rectangle(x, y, w, h) }), ax: (index[n].size / 2 - ox) / w, ay: (index[n].size / 2 - oy) / h, scale: index[n].scale ?? 1 })
        s.sets.add(n); if (Object.keys(index[n].frames).length >= 16 && !n.endsWith('-ombre')) s.flat(n, index[n], source.resource as CanvasImageSource, source.width, source.height)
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
  private flat(n: string, q: Index[string], img: CanvasImageSource, w: number, h: number) {
    const c = document.createElement('canvas'); c.width = Math.ceil(w * FLAT); c.height = Math.ceil(h * FLAT); const g = c.getContext('2d')!; g.imageSmoothingQuality = 'high'; g.drawImage(img, 0, 0, w * FLAT, h * FLAT); g.globalCompositeOperation = 'source-in'; g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height)
    const source = Texture.from(c).source; for (const f of Object.keys(q.frames)) { const o = this.frames.get(`${n}/${f}`)!, r = o.texture.frame; this.flats.set(`${n}/${f}`, { ...o, texture: new Texture({ source, frame: new Rectangle(r.x * FLAT, r.y * FLAT, r.width * FLAT, r.height * FLAT) }), scale: o.scale / FLAT }) }
  }
  /** White silhouette of a unit frame. */
  shape(key: string): Frame | undefined { return this.flats.get(key) }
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
