import { CompressedSource, Rectangle, Texture, TextureSource, type WebGLRenderer } from 'pixi.js'
import { decode, type Pixels } from './decoder.ts'
import books from './fx/flipbooks.json'
import { BORROWED, LOOKS, type Look } from './looks.ts'

/** The camera looks down at 50 degrees: ground depth shrinks by K, height rises by LIFT per world unit. */
export const PPU = 62, K = Math.sin((50 * Math.PI) / 180), LIFT = Math.cos((50 * Math.PI) / 180) * PPU
export interface Frame { texture: Texture; ax: number; ay: number; scale: number }
/** Looping fires and smoke columns, one-shot blasts. Baked by fx/bake.py. `foot` = where it stands, from the top of a frame. */
export interface Book { frames: Texture[]; fps: number; foot: number; w: number; h: number }
const BOOKS = import.meta.glob('./fx/*.webp', { eager: true, query: '?url', import: 'default' }) as Record<string, string>
/** Units have a drawn edge: dark on the shadow side, lit on the sun side, so they stand out of a crowd at no cost per frame. tools/atlas.py draws it (`edged`); here only for a sheet packed without. */
const PAD = 5, EDGE: Record<string, string> = { red: 'rgba(255,190,140,.62)', teal: 'rgba(196,226,200,.55)' }
/** `file`: this set shares the picture of another one. */
interface Index { [name: string]: { file?: string; size: number; scale: number; edged?: number; frames: Record<string, number[]> } }
/** One picture to fetch and what to do with it. `row`: rows already on the graphics card. */
interface Job { url: string; sets: string[]; old: boolean; pack: boolean; half: boolean; level: number; crop?: number[]; wanted: boolean; state: 'far' | 'asked' | 'here' | 'on'; bits: Pixels | null; source: TextureSource | null; row: number; tries: number; done: Promise<void>; end: () => void; use: (s: TextureSource) => void }

/** Until a model exists, or while it is on its way, its closest kin stands in. */
const KIN: Record<string, string> = { fossoyeuse: 'pelerin', veuve: 'harponneur', harponneur: 'pelerin', brulesel: 'carene', corne: 'carene', bombarde: 'carene', penitent: 'carene', ossuaire: 'carene', carene: 'skiff', racleuse: 'skiff', arche: 'racleuse', comptoir: 'nef', goeland: 'skiff', chantier: 'saline', forge: 'dortoir', reliquaire: 'condenseur' }
/** Needed by the first minutes of any game, with the buildings and the ground's furniture. The rest comes behind, in this order. */
const FIRST = ['pelerin-red', 'harponneur-red', 'skiff-red', 'racleuse-red'], THEN = [/^(pelerin|harponneur)-teal/, /^(skiff|racleuse)-teal/, /-(tir|repos|racle)-/, /-(chute|ventre|poitrine|gorge|mort[a-z]*)-/, /^carene/]
const PLAIN: Look = { mid: 0.6, walk: 1, pace: 9, heads: 16, scale: 1, top: 2.4, guns: [[0.8, 0, 1]], remains: 'epave-leger' }

/** Lets the page answer the mouse between two sheets: the menus are in use meanwhile. One at a time. */
let line = Promise.resolve()
const breath = () => (line = line.then(() => new Promise<void>(r => setTimeout(r))))
async function image(url: string): Promise<HTMLImageElement> { const i = new Image(); i.fetchPriority = 'low'; i.src = url; await i.decode(); return i } // the menus are already in use: their pictures go first

export class Sheets {
  private frames = new Map<string, Frame>(); private sets = new Set<string>(); private names = new Map<string, string[]>(); private resolved = new Map<string, string>(); private icons = new Map<string, string>()
  private index: Index = {}; private jobs: Job[] = []; private of = new Map<string, Job>(); private flying = 0; private last = -1e9; private waiting: { img: HTMLImageElement; id: string; army: number }[] = []; private behind = false; private open = false; private readonly thrifty = matchMedia('(pointer: coarse)').matches // a phone only fetches what a game asks for
  readonly books: Record<'fire' | 'blast' | 'plume', Book[]> = { fire: [], blast: [], plume: [] }
  /** Told when new pictures can be used. */ changed: (() => void) | null = null
  /** Every picture is there. For screenshots and measurements. */ all: Promise<unknown> = Promise.resolve()
  /** Graphics memory of all sheets, in MB. */ MB = 0
  /** The card reads packed pictures: a quarter of the memory. */ private readonly packed: boolean
  constructor(private readonly renderer: WebGLRenderer) { this.packed = !!renderer.context.extensions.s3tc && renderer.context.webGLVersion === 2 && typeof OffscreenCanvas !== 'undefined' }

  /** Returns as soon as a game can start. The other pictures come while one plays, a thin slice per frame. */
  async load(progress: (f: number) => void): Promise<void> {
    const s = this, index = s.index = (await (await fetch('sprites/sprites.json')).json()) as Index, files = new Map<string, string[]>()
    for (const n of Object.keys(index)) { const f = index[n].file ?? n; files.set(f, [...(files.get(f) ?? []), n]) }
    for (const [file, sets] of files) {
      if (!s.packed && /-(repos|chute|ventre|poitrine|gorge)-/.test(file)) continue // a phone holds them plain, four times the size: it does without the gestures of rest and the staged deaths
      const l = Object.entries(index[sets[0]].frames), at = index[sets[0]].frames['00-14'] ?? index[sets[0]].frames['00-00'], first = l.length < 16 || sets.some(n => FIRST.includes(n.replace('-ombre', '')) || n.startsWith('sel')); let w = 0, h = 0; for (const [, f] of l) { w = Math.max(w, f[0] + f[2]); h = Math.max(h, f[1] + f[3]) } s.MB += (w * h * 16) / 3e6
      const j = s.job(`sprites/${file}.webp`, sets, source => s.cut(sets, source, j.half ? 2 : 1)); j.wanted = first; j.pack = s.packed && l.length >= 16; j.half = !s.packed && l.length >= 16 && /^(ossuaire|arche|penitent|bombarde)-/.test(file); if (j.half) s.MB -= (w * h * 12) / 3e6; if (j.pack) s.MB -= (w * h * 12) / 3e6; j.old = l.length >= 16 && !index[sets[0]].edged && !file.endsWith('-ombre'); if (at && !file.endsWith('-ombre')) j.crop = at.slice(0, 4); for (const n of sets) s.of.set(n, j)
    }
    for (const [n, b] of Object.entries(books)) {
      const url = BOOKS[`./fx/${n}.webp`], kind = n.split('-')[0] as 'fire'; if (!url || !s.books[kind]) continue
      s.job(url, [], source => s.books[kind].push({ frames: Array.from({ length: b.n }, (_, i) => new Texture({ source, frame: new Rectangle((i % b.cols) * b.w, Math.floor(i / b.cols) * b.h, b.w, b.h) })), fps: b.fps, foot: b.foot, w: b.w, h: b.h })); s.MB += (b.cols * b.w * Math.ceil(b.n / b.cols) * b.h * 16) / 3e6
    }
    const first = s.jobs.filter(j => j.wanted), rank = (j: Job) => { if (j.wanted) return -2; if (!j.sets.length) return -1; const i = THEN.findIndex(r => r.test(j.sets[0])); return i < 0 ? THEN.length : i }; s.jobs.sort((a, b) => rank(a) - rank(b)); let n = 0
    for (const j of first) void j.done.then(() => progress(++n / first.length)); s.all = Promise.all(s.jobs.map(j => j.done)); s.next(); await Promise.all(first.map(j => j.done)); s.behind = true
  }
  /** Fetches the rest, or leaves the line to the ground while a loading page is up. */
  go(on: boolean) { this.open = on; this.next() }
  private job(url: string, sets: string[], use: Job['use']): Job { let end!: () => void; const done = new Promise<void>(r => { end = r }), j: Job = { url, sets, old: false, pack: false, half: false, level: 0, wanted: false, state: 'far', bits: null, source: null, row: 0, tries: 0, done, end, use }; this.jobs.push(j); return j }
  /** Asks for the next pictures: many at once in front of the loading page, two behind a game. */
  private next() {
    while (this.flying < (this.behind ? 2 : 6)) {
const far = this.jobs.filter(q => q.state === 'far'), j = far.find(q => q.wanted) ?? (this.behind && this.open ? far.find(q => !this.thrifty || !q.sets.length) : undefined); if (!j) return
      j.state = 'asked'; this.flying++; void (j.old ? this.repaint(j) : this.fetch(j))
    }
  }
  private async fetch(j: Job) {
    const bits = await decode(j.url, { alpha: true, late: this.behind, crop: j.crop, ...(j.pack ? { pack: 1 } : {}), half: j.half })
    if (!bits) { this.flying--; if (j.tries++ < 1) j.state = 'far'; else { console.warn(`picture missing: ${j.url}`); j.state = 'on'; j.end() } this.next(); return }
    j.half = !!bits.half; j.bits = bits; j.state = 'here'; j.source = bits.levels ? this.blank(bits) : new TextureSource({ width: bits.width, height: bits.height, autoGenerateMipmaps: true, scaleMode: 'linear', alphaMode: 'premultiplied-alpha', autoGarbageCollect: false })
    const whole = () => { if (j.state !== 'here') return; if (performance.now() - this.last > 2500) this.copy(j, 1e6); else setTimeout(whole, 500) } // a game that draws takes it slice by slice: see pour()
    await breath(); whole()
  }
  /** A sheet packed without its edge: slower, on the page itself. */
  private async repaint(j: Job) { try { const i = await image(j.url), source = Texture.from(i).source; source.autoGenerateMipmaps = true; source.scaleMode = 'linear'; await breath(); j.use(source); for (const n of j.sets) this.edge(n, Object.keys(this.index[n].frames), i) } catch { console.warn(`picture missing: ${j.url}`) } this.settle(j) }
  /** Room for a packed sheet. Its pictures follow in slices, see send(). */
  private blank(p: Pixels): TextureSource {
    p.width = (p.width + 31) & ~31; p.height = (p.height + 31) & ~31; const s = new CompressedSource({ format: 'bc3-rgba-unorm', resource: [], width: p.width, height: p.height, alphaMode: 'premultiplied-alpha', scaleMode: 'linear', autoGarbageCollect: false } as ConstructorParameters<typeof CompressedSource>[0])
    s.mipLevelCount = p.levels!.length; return s
  }
  private send(j: Job, bytes: number) {
    const gl = this.renderer.gl as WebGL2RenderingContext, tex = this.renderer.texture as unknown as { initSource(s: TextureSource): void; bindSource(s: TextureSource, at: number): void; _activeTextureLocation: number }, p = j.bits!, s = j.source!, DXT5 = 0x83f3, start = !j.row && !j.level
    if (start) tex.initSource(s); tex.bindSource(s, 0); tex._activeTextureLocation = 0; gl.activeTexture(gl.TEXTURE0); if (start) gl.texStorage2D(gl.TEXTURE_2D, p.levels!.length, DXT5, p.width, p.height)
    while (bytes > 0 && j.level < p.levels!.length) { // rows of blocks: 4 px high, 4 bytes per px of width
      const w = p.width >> j.level, h = p.height >> j.level, n = Math.min(h - j.row, Math.max(1, Math.floor(bytes / (w * 4))) * 4); gl.compressedTexSubImage2D(gl.TEXTURE_2D, j.level, 0, j.row, w, n, DXT5, p.levels![j.level].subarray(j.row * w, (j.row + n) * w))
      bytes -= n * w; if ((j.row += n) >= h) { j.row = 0; j.level++ }
    }
    if (j.level >= p.levels!.length) { if (p.icon) this.icons.set(j.sets[0], p.icon); j.bits = null; j.use(s); this.settle(j) }
  }
  private copy(j: Job, rows: number) {
    if (j.bits!.levels) { this.send(j, rows > 1e5 ? 1e9 : 1e6); return }
    const gl = this.renderer.gl, tex = this.renderer.texture as unknown as { initSource(s: TextureSource): void; bindSource(s: TextureSource, at: number): void; _premultiplyAlpha: boolean; _activeTextureLocation: number }, p = j.bits!, s = j.source!; if (!j.row) tex.initSource(s); tex.bindSource(s, 0)
    tex._premultiplyAlpha = false; gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); tex._activeTextureLocation = 0; gl.activeTexture(gl.TEXTURE0); const n = p.data ? Math.min(rows, p.height - j.row) : p.height
    if (p.data) gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, j.row, p.width, n, gl.RGBA, gl.UNSIGNED_BYTE, p.data, j.row * p.width * 4); else gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, p.bits!)
    if ((j.row += n) >= p.height) { s.updateMipmaps(); p.bits?.close(); if (p.icon) this.icons.set(j.sets[0], p.icon); j.bits = null; j.use(s); this.settle(j) }
  }
  private settle(j: Job) {
    j.state = 'on'; this.flying--; this.resolved.clear(); j.end(); this.changed?.(); this.next()
    this.waiting = this.waiting.filter(q => { if (this.borrowed(q.id)) return true; q.img.src = this.icon(q.id, q.army); return false })
  }
  private cut(sets: string[], source: TextureSource, less = 1) { for (const n of sets) { const d = this.index[n]; for (const [f, [x, y, w, h, ox, oy]] of Object.entries(d.frames)) this.frames.set(`${n}/${f}`, { texture: new Texture({ source, frame: new Rectangle(x / less, y / less, w / less, h / less) }), ax: (d.size / 2 - ox) / w, ay: (d.size / 2 - oy) / h, scale: (d.scale ?? 1) * less }); this.sets.add(n); this.names.delete(n) } }
  /** One slice for the graphics card, about a megabyte. Called by a game at each frame that has nothing else to send. */
  pour() { this.last = performance.now(); const j = this.jobs.find(q => q.state === 'here' && q.row + q.level > 0) ?? this.jobs.find(q => q.state === 'here'); if (j) this.copy(j, Math.max(1, Math.floor(1e6 / 4 / j.bits!.width))) }
  /** These units and buildings come first. Resolves when they are there. */
  need(ids: string[], army: number): Promise<unknown> { const c = army === 1 ? 'teal' : 'red', l = ids.flatMap(id => [`${id}-${c}`, `${id}-${c}-ombre`]).map(n => this.of.get(n)).filter(j => !!j); for (const j of l) j.wanted = true; this.next(); return Promise.all(l.map(j => j.done)) }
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
  /** Name of a random frame of a set: the dead never lie twice the same way. */
  any(set: string) { let l = this.names.get(set); if (!l) { l = [...this.frames.keys()].filter(k => k.startsWith(`${set}/`)).map(k => k.slice(set.length + 1)); this.names.set(set, l) } return l[Math.floor(Math.random() * l.length)] ?? '00-00' }
  has(set: string) { if (this.sets.has(set)) return true; const j = this.of.get(set); if (j && !j.wanted) { j.wanted = true; this.next() } return false }
  /** True for a set in 8 headings instead of 16. */
  eight(set: string): boolean { let r = this.eights.get(set); if (r === undefined) { if (!this.sets.has(set)) return false; r = true; for (const k of this.frames.keys()) if (k.endsWith('-15') && k.startsWith(`${set}/`)) { r = false; break } this.eights.set(set, r) } return r }
  private readonly eights = new Map<string, boolean>()
  frame(key: string): Frame | undefined { return this.frames.get(key) }
  /** Sheet name for a definition in an army's colours, or of its closest kin, or ''. */
  sheet(id: string, army: number): string {
    const key = `${id}:${army}`; let r = this.resolved.get(key)
    if (r === undefined) { const c = army === 1 ? 'teal' : 'red', own = (q: string) => [`${q}-${c}`, q, `${q}-red`].find(n => this.has(n)); for (let q: string | undefined = id; q && !r; q = KIN[q]) r = own(q); this.resolved.set(key, r ??= '') }
    return r
  }
  /** True when the sheet shows another model than the one asked for. */
  borrowed(id: string) { return !['-red', '-teal', ''].some(c => this.sets.has(id + c)) }
  look(id: string): Look { if (BORROWED[id] && this.borrowed(id)) return BORROWED[id]; let q = id; while (this.borrowed(q) && KIN[q]) q = KIN[q]; return LOOKS[q] ?? PLAIN }
  /** Portrait for the command bar, as an image URL. While the sheet is on its way, a kin's; `img` gets the right one when it comes. */
  icon(id: string, army = 0, img?: HTMLImageElement): string {
    if (img && this.borrowed(id)) this.waiting.push({ img, id, army }); const set = this.sheet(id, army), url = this.icons.get(set); if (url !== undefined) return url
    const f = this.frames.get(`${set}/00-14`) ?? this.frames.get(`${set}/00-00`), from = f?.texture.source.resource as CanvasImageSource | undefined; if (!f || !from) return ''
    const r = f.texture.frame, c = document.createElement('canvas'), k = Math.min(1, 300 / Math.max(r.width, r.height)); c.width = Math.ceil(r.width * k); c.height = Math.ceil(r.height * k)
    const g = c.getContext('2d')!; g.imageSmoothingQuality = 'high'; g.drawImage(from, r.x, r.y, r.width, r.height, 0, 0, c.width, c.height)
    const made = c.toDataURL('image/webp', 0.9); this.icons.set(set, made); return made
  }
}
