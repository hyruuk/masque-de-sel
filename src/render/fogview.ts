import { BufferImageSource } from 'pixi.js'

const EVERY = 1 / 24 // seconds between two paintings: the shader and its slow curves hide the steps, and a scrolling frame has better to do
/** Fog of one map as a small texture, one texel per cell: red = explored, green = in sight. Values glide between ticks. */
export class FogView {
  readonly source: BufferImageSource; private now: [Float32Array, Float32Array]; private data: Uint8Array; private tmp: Float32Array; private wait = 0; private still = false; private ch = 0; private moving = false; private step = 0; private was: Uint8Array
  reveal = false
  constructor(readonly w: number, readonly h: number) {
    this.now = [new Float32Array(w * h), new Float32Array(w * h)]; this.tmp = new Float32Array(w * h); this.data = new Uint8Array(w * h * 4).fill(255); this.was = new Uint8Array(w * h)
    this.source = new BufferImageSource({ resource: this.data, width: w, height: h, format: 'rgba8unorm', scaleMode: 'linear', addressMode: 'clamp-to-edge', alphaMode: 'no-premultiply-alpha', autoGarbageCollect: false })
  }
  update(fog: Uint8Array, dt: number, snap = false) {
    this.wait += dt; if (snap) { this.ch = 0; for (let ch = 0; ch < 2; ch++) this.paint(fog, ch, 1, true); this.source.update(); return }
    // One of the two pictures at a time, on two frames that follow each other: half the work in each
    if (this.ch === 1) { this.ch = 0; this.paint(fog, 1, 1 - Math.exp(-this.step * 5), false); this.still = !this.moving; this.source.update(); return }
    if (this.wait < EVERY) return
    const { was } = this, n = this.w * this.h; this.step = Math.min(0.2, this.wait); this.wait = 0
    if (this.still) { let same = true; for (let i = 0; i < n; i++) if (was[i] !== fog[i]) { same = false; break } if (same) return }
    was.set(fog); this.moving = false; this.paint(fog, 0, 1 - Math.exp(-this.step * 3.2), false); this.ch = 1
  }
  private paint(fog: Uint8Array, ch: number, k: number, snap: boolean) {
    const { w, h, tmp, data, reveal } = this, n = w * h, v = this.now[ch]; let moving = false; if (snap) this.was.set(fog)
    for (let i = 0; i < n; i++) { const d = (reveal || fog[i] > ch ? 1 : 0) - v[i]; if (d) { if (d < 0.004 && d > -0.004) v[i] += d; else { v[i] += d * k; moving = true } } }
    // One 1-2-1 blur each way rounds the steps of the sight circles before the shader smooths them further
    for (let y = 0; y < h; y++) { const o = y * w; tmp[o] = v[o] * 0.75 + v[o + 1] * 0.25; for (let i = o + 1; i < o + w - 1; i++) tmp[i] = (v[i - 1] + 2 * v[i] + v[i + 1]) * 0.25; tmp[o + w - 1] = v[o + w - 1] * 0.75 + v[o + w - 2] * 0.25 }
    for (let y = 0; y < h; y++) { const up = y ? w : 0, dn = y < h - 1 ? w : 0; for (let i = y * w, e = i + w; i < e; i++) data[i * 4 + ch] = (tmp[i - up] + 2 * tmp[i] + tmp[i + dn]) * 63.75 }
    if (moving) this.moving = true; if (snap) this.still = !moving
  }
}
