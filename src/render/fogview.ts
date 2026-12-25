import { BufferImageSource } from 'pixi.js'

/** Fog of one map as a small texture, one texel per cell: red = explored, green = in sight. Values glide between ticks. */
export class FogView {
  readonly source: BufferImageSource; private seen: Float32Array; private lit: Float32Array; private data: Uint8Array; private tmp: Float32Array
  reveal = false
  constructor(readonly w: number, readonly h: number) {
    this.seen = new Float32Array(w * h); this.lit = new Float32Array(w * h); this.tmp = new Float32Array(w * h); this.data = new Uint8Array(w * h * 4).fill(255)
    this.source = new BufferImageSource({ resource: this.data, width: w, height: h, format: 'rgba8unorm', scaleMode: 'linear', addressMode: 'clamp-to-edge', alphaMode: 'no-premultiply-alpha' })
  }
  update(fog: Uint8Array, dt: number, snap = false) {
    const a = snap ? 1 : 1 - Math.exp(-dt * 3.2), b = snap ? 1 : 1 - Math.exp(-dt * 5), { seen, lit, data, reveal } = this
    for (let i = 0; i < fog.length; i++) {
      seen[i] += ((reveal || fog[i] > 0 ? 1 : 0) - seen[i]) * a; lit[i] += ((reveal || fog[i] > 1 ? 1 : 0) - lit[i]) * b
    }
    // One 1-2-1 blur each way rounds the steps of the sight circles before the shader smooths them further
    const { w, h, tmp } = this; [seen, lit].forEach((src, ch) => {
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; tmp[i] = (src[x ? i - 1 : i] + 2 * src[i] + src[x < w - 1 ? i + 1 : i]) / 4 }
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; data[i * 4 + ch] = ((tmp[y ? i - w : i] + 2 * tmp[i] + tmp[y < h - 1 ? i + w : i]) / 4) * 255 }
    })
    this.source.update()
  }
}
