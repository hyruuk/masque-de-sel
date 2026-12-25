import { Container, Sprite, Texture } from 'pixi.js'
import { CELL, type MapData } from '../sim/types.ts'
import { K } from './sheets.ts'
import { canvas, fbm } from './fxart.ts'

const TILE = 1024
/** Baked ground tiles of a map, over a painted stand-in that also shows while they load. `small` is kept for the minimap. */
export class Ground {
  readonly root = new Container(); readonly small: HTMLCanvasElement; baked = false; ready: Promise<void>
  constructor(readonly map: MapData) {
    const W = map.w * CELL, H = Math.round(map.h * CELL * K), [c, g] = canvas(map.w * 8, Math.round(map.h * 8 * K)); this.small = c
    const n = fbm(256, 8, 5), img = g.createImageData(c.width, c.height), tone: Record<string, number[]> = { '.': [150, 116, 98], ',': [132, 100, 88], '#': [74, 54, 58], '~': [74, 18, 40] }
    for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) {
      const v = n[(y % 256) * 256 + (x % 256)], j = (v - 0.5) * 9, cx = Math.min(map.w - 1, Math.max(0, Math.floor((x + j) / 8))), cy = Math.min(map.h - 1, Math.max(0, Math.floor((y / K + j) / 8))), t = tone[map.terrain[cy]?.[cx] ?? '.'] ?? tone['.'], l = 0.55 + v * 0.9
      img.data.set([t[0] * l, t[1] * l, t[2] * l, 255], (y * c.width + x) * 4)
    }
    g.putImageData(img, 0, 0)
    const back = new Sprite(Texture.from(c)); back.width = W; back.height = H; this.root.addChild(back)
    const cols = Math.ceil(W / TILE), rows = Math.ceil(H / TILE), k = c.width / W, jobs: Promise<void>[] = []; let got = 0
    for (let r = 0; r < rows; r++) for (let q = 0; q < cols; q++) jobs.push((async () => {
      const i = new Image(); i.src = `sprites/${map.id}/${q}-${r}.webp`
      try { await i.decode() } catch { return }
      const s = new Sprite(Texture.from(i)); s.texture.source.autoGenerateMipmaps = true; s.position.set(q * TILE, r * TILE); this.root.addChild(s); g.imageSmoothingQuality = 'high'; g.drawImage(i, q * TILE * k, r * TILE * k, i.width * k, i.height * k); got++
    })())
    this.ready = Promise.all(jobs).then(() => { this.baked = got === jobs.length; back.visible = !this.baked })
  }
  destroy() { this.root.destroy({ children: true, texture: true, textureSource: true }) }
}
