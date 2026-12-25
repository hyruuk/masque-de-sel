// Fog of war of one army: 0 never seen, 1 seen before, 2 in sight now.
import { CELL, FP } from './types.ts'

const SPANS: Int32Array[] = []
/** Half-width in cells of each row of a disc of radius r. */
const spans = (r: number): Int32Array => SPANS[r] ??= Int32Array.from({ length: 2 * r + 1 }, (_, i) => Math.floor(Math.sqrt((r + 0.5) * (r + 0.5) - (i - r) * (i - r))))

export class Fog {
  readonly cells: Uint8Array
  readonly w: number; readonly h: number
  constructor(w: number, h: number) { this.w = w; this.h = h; this.cells = new Uint8Array(w * h) }
  dim(): void { const c = this.cells; for (let i = 0; i < c.length; i++) if (c[i] === 2) c[i] = 1 }
  /** Lights a disc round a point given in 1/FP px. */
  light(x: number, y: number, r: number): void {
    const cx = Math.floor(x / (CELL * FP)), cy = Math.floor(y / (CELL * FP)), s = spans(r)
    for (let i = 0; i <= 2 * r; i++) {
      const row = cy + i - r
      if (row < 0 || row >= this.h) continue
      this.cells.fill(2, row * this.w + Math.min(this.w, Math.max(0, cx - s[i])), row * this.w + Math.max(0, Math.min(this.w, cx + s[i] + 1)))
    }
  }
  /** True if any cell of the rectangle is in sight now. */
  rect(x0: number, y0: number, w: number, h: number): boolean {
    for (let y = Math.max(0, y0); y < Math.min(this.h, y0 + h); y++) for (let x = Math.max(0, x0); x < Math.min(this.w, x0 + w); x++) if (this.cells[y * this.w + x] === 2) return true
    return false
  }
}
