import { CompressedSource, Container, Rectangle, Sprite, Texture, TextureSource, type WebGLRenderer } from 'pixi.js'
import { CELL, type MapData } from '../sim/types.ts'
import { K } from './sheets.ts'
import { decode, PACKERS, type Pixels } from './decoder.ts'
import { canvas, fbm } from './fxart.ts'

const TILE = 1024, ROWS = 256, PATIENCE = 0, // ms the loading page may wait for the part of the map nobody sees yet: a late tile is only blurred
  TILE_MB = (TILE * TILE * 4 * 4) / 3 / 1e6 // plain; an eighth of that when packed
interface Tile { q: number; r: number; x: number; y: number; w: number; h: number; state: 'far' | 'asked' | 'here' | 'on' | 'none'; bits: Pixels | null; row: number; s: Sprite | null; tries: number }
const minis = new Map<string, Promise<HTMLImageElement | null>>()
/** The whole ground of a map in one small picture, made by art3d/terrain.py with the tiles. Asked for at the start of the page, kept for good. */
export function mini(id: string): Promise<HTMLImageElement | null> {
  let p = minis.get(id); if (!p) minis.set(id, p = (async () => { const i = new Image(); i.src = `sprites/${id}/mini.webp`; try { await i.decode(); return i } catch { minis.delete(id); return null } })()); return p
}
/** Fetches the tiles around the first camera position into the browser's store, while the page still waits for the sprites. */
export function ahead(map: MapData, w: number, h: number) {
  const p = map.starts[0], x = (p.x + 0.5) * CELL, y = (p.y + 0.5) * CELL * K, at = (v: number, max: number) => Math.max(0, Math.min(Math.ceil(max / TILE) - 1, Math.floor(v / TILE))), W = map.w * CELL, H = Math.round(map.h * CELL * K) // the camera never leaves the map
  const l = Math.max(0, Math.min(W - w, x - w / 2)), t = Math.max(0, Math.min(H - h, y - h / 2)); for (let r = at(t, H); r <= at(t + h, H); r++) for (let q = at(l, W); q <= at(l + w, W); q++) void fetch(`sprites/${map.id}/${q}-${r}.webp`).then(r => r.blob()).catch(() => {})
}
export interface Box { l: number; r: number; t: number; b: number }

/** The ground of a map: baked tiles over a small picture of the whole map, so that nothing is ever black.
 *  Tiles are decoded off the main thread and sent to the graphics card nearest first: whole ones behind the loading page, then in thin slices,
 *  one a frame, well before they are seen. When memory allows, the whole map ends up there and scrolling uploads nothing at all. `small` is kept for the minimap. */
export class Ground {
  readonly root = new Container(); readonly small: HTMLCanvasElement
  /** The ground around the camera is there. */ readonly ready: Promise<void>
  /** Every tile the memory allows is there. For pictures. */ readonly whole: Promise<void>
  private tiles: Tile[] = []; private free: TextureSource[] = []; private flying = 0; private live = true; private open = false; private box: Box = { l: 0, r: 0, t: 0, b: 0 }; private aimed = false; private based = false; private last = 0; private since = 0;  private lead = { x: 0, y: 0 }
  private readyNow!: () => void; private wholeNow!: () => void; private cap = 0; private readonly renderer: WebGLRenderer; private packed = false; private mb = 0
  /** `room` = graphics memory the ground may take, in MB. */
  constructor(readonly map: MapData, renderer: WebGLRenderer, private readonly room = 280) {
    this.renderer = renderer; this.ready = new Promise(r => { this.readyNow = r }); this.whole = new Promise(r => { this.wholeNow = r }); this.budget(room, !!renderer.context.extensions.s3tc) // packed, the largest map (112 tiles) fits whole, and a scroll sends nothing
    const W = map.w * CELL, H = Math.round(map.h * CELL * K), [c, g] = canvas(map.w * 8, Math.round(map.h * 8 * K)); this.small = c; g.fillStyle = '#7d6154'; g.fillRect(0, 0, c.width, c.height)
    const back = new Sprite(Texture.from(c)); back.texture.source.autoGenerateMipmaps = true; back.texture.source.autoGarbageCollect = false; back.width = W; back.height = H; this.root.addChild(back)
    for (let r = 0; r * TILE < H; r++) for (let q = 0; q * TILE < W; q++) this.tiles.push({ q, r, x: q * TILE, y: r * TILE, w: Math.min(TILE, W - q * TILE), h: Math.min(TILE, H - r * TILE), state: 'far', bits: null, row: 0, s: null, tries: 0 })
    // The real ground, seen from high above: under a late tile the map is blurred, never blank. The loading page waits for it.
    void mini(map.id).then(i => { if (!this.live) return; if (i) { g.imageSmoothingQuality = 'high'; g.drawImage(i, 0, 0, c.width, c.height) } else this.paint(c, g); back.texture.source.update(); this.based = true; this.check() })
    setTimeout(() => this.check(), PATIENCE + 100) // until the first camera position is known, nothing is asked for: `aim` starts it
  }
  private budget(room: number, packed: boolean) { this.packed = packed; this.mb = TILE_MB / (packed ? 8 : 1); this.cap = Math.max(12, Math.floor(room / this.mb)) }
  /** Painted stand-in, for a map whose small picture is missing. */
  private paint(c: HTMLCanvasElement, g: CanvasRenderingContext2D) {
    const { map } = this, n = fbm(256, 8, 5), img = g.createImageData(c.width, c.height), tone: Record<string, number[]> = { '.': [150, 116, 98], ',': [132, 100, 88], '#': [74, 54, 58], '~': [74, 18, 40] }
    for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) {
      const v = n[(y % 256) * 256 + (x % 256)], j = (v - 0.5) * 9, cx = Math.min(map.w - 1, Math.max(0, Math.floor((x + j) / 8))), cy = Math.min(map.h - 1, Math.max(0, Math.floor((y / K + j) / 8))), t = tone[map.terrain[cy]?.[cx] ?? '.'] ?? tone['.'], l = 0.55 + v * 0.9, i = (y * c.width + x) * 4
      img.data[i] = t[0] * l; img.data[i + 1] = t[1] * l; img.data[i + 2] = t[2] * l; img.data[i + 3] = 255
    }
    g.putImageData(img, 0, 0); g.filter = 'blur(12px)'; g.drawImage(c, 0, 0); g.filter = 'none' // no steps along the cells
  }

  /** Tells what the camera shows; called every frame. Orders tiles, and sends at most one slice to the graphics card: true when it did. */
  aim(box: Box, dt = 0) {
    if (dt > 0 && this.aimed) { const k = Math.min(1, dt * 6), jump = Math.abs(box.l - this.box.l) > 900 || Math.abs(box.t - this.box.t) > 900; this.lead.x += ((jump ? 0 : (box.l - this.box.l) / dt) * 0.7 - this.lead.x) * k; this.lead.y += ((jump ? 0 : (box.t - this.box.t) / dt) * 0.7 - this.lead.y) * k }
    Object.assign(this.box, box); if (!this.aimed) this.since = performance.now(); this.aimed = true; this.last = performance.now(); this.order(); const busy = this.open && !!this.next(); if (busy) this.pour()
    for (const t of this.tiles) if (t.s) t.s.visible = t.state === 'on' && t.x < box.r && t.x + t.w > box.l && t.y < box.b && t.y + t.h > box.t
    return busy
  }
  /** How far a tile is from the picture, in px; 0 = in it. `lead` looks ahead along the motion. */
  private far(t: Tile, ahead = true) { const b = this.box, x = ahead ? this.lead.x : 0, y = ahead ? this.lead.y : 0; return Math.max(0, t.x - b.r - Math.max(0, x), b.l + Math.min(0, x) - t.x - t.w) + Math.max(0, t.y - b.b - Math.max(0, y), b.t + Math.min(0, y) - t.y - t.h) }
  private order() {
    while (this.flying < (this.packed ? PACKERS * 2 : 3)) { // packed: one in hand and one waiting for each worker
      let best: Tile | null = null, d = 1e9; for (const t of this.tiles) if (t.state === 'far') { const f = this.far(t); if (f < d) { d = f; best = t } }
      if (!best) break
      if (this.tiles.reduce((n, t) => n + +(t.state !== 'far' && t.state !== 'none'), 0) >= this.cap) { // full: the farthest tile leaves, if it is clearly farther
        let out: Tile | null = null, o = d + TILE / 2; for (const t of this.tiles) if (t.state === 'on') { const f = this.far(t); if (f > o) { o = f; out = t } }
        if (!out) break; this.drop(out)
      }
      const t = best; t.state = 'asked'; this.flying++
      void decode(`sprites/${this.map.id}/${t.q}-${t.r}.webp`, this.packed ? { pack: TILE } : {}).then(bits => {
        this.flying--; if (this.packed && bits && !bits.levels) this.budget(this.room, false) // no worker here: plain tiles, eight times the size
        if (!this.live) { bits?.bits?.close(); return }
        if (!bits || bits.width !== t.w || Math.abs(bits.height - t.h) > 1) { bits?.bits?.close(); t.state = t.tries++ < 1 ? 'far' : 'none' } else { t.bits = bits; t.row = 0; t.state = 'here' }
        if (!this.open || performance.now() - this.last > 2500) { this.send(); this.order() } this.check() // behind the loading page, or when nobody draws, there is no frame to spare
      })
    }
    this.check()
  }
  private check() {
    if (!this.aimed || !this.based) return; if (!this.open && this.tiles.every(t => t.state === 'on' || t.state === 'none' || (this.far(t, false) > 300 && performance.now() - this.since > PATIENCE))) { this.open = true; this.readyNow() }
    if (this.open && !this.flying && !this.tiles.some(t => t.state === 'here')) this.wholeNow()
  }
  /** The nearest decoded tile, or the one already begun. */
  private next() { let t: Tile | null = null, d = 1e9; for (const q of this.tiles) if (q.state === 'here') { const f = this.far(q) - (q.row ? 1e6 : 0); if (f < d) { d = f; t = q } } return t }
  /** Gives a tile its texture. True when one had to be made. */
  private house(t: Tile): boolean {
    if (t.s) return false; if (t.bits!.levels) return this.lay(t); const { width, height } = t.bits!, i = this.free.findIndex(s => s.pixelWidth === width && s.pixelHeight === height), source = i < 0 ? new TextureSource({ width, height, autoGenerateMipmaps: true, alphaMode: 'no-premultiply-alpha', scaleMode: 'linear', autoGarbageCollect: false }) : this.free.splice(i, 1)[0]
    t.s = new Sprite(new Texture({ source })); t.s.position.set(t.x, t.y); t.s.visible = false; this.root.addChild(t.s); this.renderer.texture.initSource(source); return i < 0
  }
  /** A packed tile goes to the card in one piece, smaller versions included: 0.7 MB, less than a slice of a plain one. */
  private lay(t: Tile): boolean {
    const p = t.bits!, source = new CompressedSource({ format: 'bc1-rgba-unorm', resource: p.levels!, width: TILE, height: TILE, alphaMode: 'no-premultiply-alpha', scaleMode: 'linear', autoGarbageCollect: false } as ConstructorParameters<typeof CompressedSource>[0])
    t.s = new Sprite(new Texture({ source, frame: new Rectangle(0, 0, p.width, p.height) })); t.s.position.set(t.x, t.y); t.s.visible = false; this.root.addChild(t.s); this.renderer.texture.initSource(source); t.bits = null; t.state = 'on'; return true
  }
  /** Copies the next `rows` rows of a tile. The last ones make its smaller versions and show it. */
  private copy(t: Tile, rows: number) {
    const gl = this.renderer.gl, tex = this.renderer.texture as unknown as { bindSource(s: TextureSource, at: number): void; _premultiplyAlpha: boolean; _activeTextureLocation: number }, p = t.bits!, n = p.data ? Math.min(rows, p.height - t.row) : p.height; tex.bindSource(t.s!.texture.source, 0)
    tex._premultiplyAlpha = false; gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); tex._activeTextureLocation = 0; gl.activeTexture(gl.TEXTURE0)
    if (p.data) gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, t.row, p.width, n, gl.RGBA, gl.UNSIGNED_BYTE, p.data, t.row * p.width * 4); else gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, p.bits!)
    if ((t.row += n) >= p.height) { t.s!.texture.source.updateMipmaps(); p.bits?.close(); t.bits = null; t.state = 'on' }
  }
  /** Every decoded tile at once. */
  private send() { for (let t = this.next(); t; t = this.next()) { this.house(t); if (t.bits) this.copy(t, 1e6) } }
  /** One slice of one tile, for a frame in play. */
  private pour() { const t = this.next(); if (!t) return; if (!this.house(t)) this.copy(t, ROWS); this.check() }
  private drop(t: Tile) { const s = t.s!; if (s.texture.source instanceof CompressedSource) s.texture.source.destroy(); else { this.free.push(s.texture.source); if (this.free.length > 2) this.free.shift()!.destroy() } s.texture.destroy(false); s.destroy(); t.s = null; t.state = 'far'; t.tries = 0 }
  /** For measurements: tiles on the card and their size in MB. */
  get held() { const n = this.tiles.reduce((q, t) => q + +!!t.s, 0) + this.free.length; return { tiles: n, of: this.tiles.length, MB: Math.round(n * this.mb) } }
  destroy() { this.live = false; for (const t of this.tiles) t.bits?.bits?.close(); for (const s of this.free) s.destroy(); this.root.destroy({ children: true, texture: true, textureSource: true }); this.readyNow(); this.wholeNow() }
}
