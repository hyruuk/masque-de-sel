// Pathfinding: a lattice of nodes every half cell, the clearance of each node, and shared flow fields.
// Obstacles are whole cells, so a gap of n cells always has a line of nodes in its exact middle with a clearance of n half cells.
import { CELL, type MapData } from './types.ts'

export const STEP = CELL / 2
export const FAR = 0x7fffffff
/** Half cells a unit needs on each side: infantry fits 1 cell, light vehicles 2, heavy vehicles 3, the Ossuaire 4. */
export const sizeOf = (radius: number): number => Math.min(4, Math.max(1, Math.ceil((2 * radius * 0.77) / CELL)))
const REACH = 5 // clearance is measured up to this many nodes

const NEW = 8000, OLD = 2000 // nodes settled per tick for new goals, and to refresh old ones: work is spread over ticks, always in the same way
/** Regions smaller than this many nodes count as a cage. */
export const CAGE = 800
interface Field { key: string; version: number; used: number; dist: Int32Array | null; queued: boolean; layer: number; size: number; nodes: () => number[] }
interface Region { of: Int32Array; count: number[]; biggest: number; version: number }

export class Nav {
  /** Lattice size: node (i, j) sits at (i, j) * STEP px. */
  readonly nw: number; readonly nh: number
  /** Cells blocked for ground (0) and for hover (1). */
  readonly solid: [Uint8Array, Uint8Array]
  readonly clear: [Uint8Array, Uint8Array]
  readonly w: number; readonly h: number
  version = 1
  private regions: (Region | null)[] = Array(10).fill(null)
  /** True on the tick when all regions are up to date again after a change. */
  settled = false
  private fields = new Map<string, Field>()
  private clock = 0; private fresh: Field[] = []; private stale: Field[] = []; private spare: Int32Array[] = []
  private job: Field | null = null; private jobDist!: Int32Array; private jobVersion = 0; private jobAt = 0; private jobLeft = 0; private fill = new Int32Array(8)
  private buckets: Int32Array[] = Array.from({ length: 8 }, () => new Int32Array(1 << 13))
  private dirs: Int32Array

  constructor(map: MapData) {
    this.w = map.w; this.h = map.h; this.nw = map.w * 2 + 1; this.nh = map.h * 2 + 1
    this.solid = [new Uint8Array(map.w * map.h), new Uint8Array(map.w * map.h)]
    map.terrain.forEach((row, y) => { for (let x = 0; x < map.w; x++) { const c = row[x], k = y * map.w + x; if (c === '#') this.solid[0][k] = this.solid[1][k] = 1; else if (c === '~') this.solid[0][k] = 1 } })
    this.clear = [new Uint8Array(this.nw * this.nh), new Uint8Array(this.nw * this.nh)]
    this.dirs = Int32Array.of(1, -1, this.nw, -this.nw, this.nw + 1, this.nw - 1, -this.nw + 1, -this.nw - 1)
    this.measure(0, 0, this.nw - 1, this.nh - 1)
    for (const [layer, size] of [[0, 1], [0, 2], [0, 3], [0, 4], [1, 2]]) { const p = this.divide(layer, size, new Int32Array(this.nw * this.nh)); this.wild[layer * 5 + size] = p; this.regions[layer * 5 + size] = { ...p, of: p.of.slice() } }
  }
  /** Regions of the bare map, before anything is built. */
  private wild: Region[] = []
  /** Has building shut this place off? True where the bare map leaves room and the map of today does not. */
  caged(n: number, layer: number, size: number): boolean { const p = this.wild[layer * 5 + size]; return this.room(n, layer, size) < CAGE && p.count[p.of[n]] >= CAGE }

  /** Blocks or frees a footprint. */
  set(cx: number, cy: number, w: number, h: number, on: boolean, terrain: string[]): void {
    for (let y = Math.max(0, cy); y < Math.min(this.h, cy + h); y++) for (let x = Math.max(0, cx); x < Math.min(this.w, cx + w); x++) {
      const c = terrain[y][x], k = y * this.w + x
      this.solid[0][k] = on || c === '#' || c === '~' ? 1 : 0; this.solid[1][k] = on || c === '#' ? 1 : 0
    }
    this.measure(cx * 2 - REACH, cy * 2 - REACH, (cx + w) * 2 + REACH, (cy + h) * 2 + REACH)
    this.version++
  }

  /** Clearance in half cells: distance from the node to the nearest blocked cell or map edge, rounded down. */
  private measure(i0: number, j0: number, i1: number, j1: number): void {
    for (let layer = 0; layer < 2; layer++) {
      const solid = this.solid[layer], out = this.clear[layer]
      for (let j = Math.max(0, j0); j <= Math.min(this.nh - 1, j1); j++) for (let i = Math.max(0, i0); i <= Math.min(this.nw - 1, i1); i++) {
        let best = REACH * REACH
        const c0 = Math.floor((i - REACH) / 2), c1 = Math.floor((i + REACH) / 2), r0 = Math.floor((j - REACH) / 2), r1 = Math.floor((j + REACH) / 2)
        for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) {
          if (c >= 0 && r >= 0 && c < this.w && r < this.h && !solid[r * this.w + c]) continue
          const dx = i < 2 * c ? 2 * c - i : i > 2 * c + 2 ? i - 2 * c - 2 : 0, dy = j < 2 * r ? 2 * r - j : j > 2 * r + 2 ? j - 2 * r - 2 : 0
          if (dx * dx + dy * dy < best) best = dx * dx + dy * dy
        }
        out[j * this.nw + i] = Math.floor(Math.sqrt(best))
      }
    }
  }

  node(x: number, y: number): number {
    const i = Math.min(this.nw - 1, Math.max(0, Math.round(x / STEP))), j = Math.min(this.nh - 1, Math.max(0, Math.round(y / STEP)))
    return j * this.nw + i
  }
  nx(n: number): number { return (n % this.nw) * STEP }
  ny(n: number): number { return Math.floor(n / this.nw) * STEP }

  /** Connected parts of the map for one layer and size; 0 = the unit does not fit. May lag a few ticks behind a new building. */
  region(layer: number, size: number): Int32Array { return this.parts(layer, size).of }
  mainRegion(layer: number, size: number): number { return this.parts(layer, size).biggest }
  /** Number of nodes in the region of a node, 0 if the unit does not fit there. */
  room(n: number, layer: number, size: number): number { const p = this.parts(layer, size); return n < 0 || this.clear[layer][n] < size ? 0 : p.count[p.of[n]] }
  private parts(layer: number, size: number): Region { return this.regions[layer * 5 + size] ??= this.divide(layer, size, new Int32Array(this.nw * this.nh)) }
  private divide(layer: number, size: number, out: Int32Array): Region {
    out.fill(0)
    const clear = this.clear[layer], stack = this.stack ??= new Int32Array(out.length), count = [0]; let label = 0, biggest = 0
    for (let s = 0; s < out.length; s++) {
      if (out[s] || clear[s] < size) continue
      label++; let top = 0, n = 0; stack[top++] = s; out[s] = label
      while (top) { const q = stack[--top]; n++; for (let d = 0; d < 8; d++) { const m = q + this.dirs[d]; if (!out[m] && clear[m] >= size) { out[m] = label; stack[top++] = m } } }
      count.push(n); if (n > count[biggest]) biggest = label
    }
    return { of: out, count, biggest, version: this.version }
  }
  private stack: Int32Array | null = null
  private dry: Int32Array | null = null; private flood: { k: number; version: number; of: Int32Array; s: number; label: number; biggest: number; count: number[]; top: number; n: number } | null = null
  private pool: Int32Array | null = null
  /** Goes on with a flood for so many nodes; true when it is done. */
  private pour(f: NonNullable<Nav['flood']>, budget: number): boolean {
    const clear = this.clear[Math.floor(f.k / 5)], size = f.k % 5, out = f.of, stack = this.pool ??= new Int32Array(out.length), dirs = this.dirs; let { s, top, n, label } = f, left = budget
    for (;;) {
      while (top) {
        if (left-- <= 0) { f.s = s; f.top = top; f.n = n; f.label = label; return false }
        const q = stack[--top]; n++; for (let d = 0; d < 8; d++) { const m = q + dirs[d]; if (!out[m] && clear[m] >= size) { out[m] = label; stack[top++] = m } }
      }
      if (n) { f.count.push(n); if (n > f.count[f.biggest]) f.biggest = label; n = 0 }
      while (s < out.length && (out[s] || clear[s] < size)) s++
      if (s >= out.length) return true
      label++; out[s] = label; stack[top++] = s
    }
  }

  /** Node nearest to a point (px) where the unit fits, in region `want` if given (0 = any, -1 = any that is not a cage). -1 if there is none. */
  snap(x: number, y: number, layer: number, size: number, want = 0): number {
    const parts = this.parts(layer, size), reg = parts.of, clear = this.clear[layer], i0 = Math.round(x / STEP), j0 = Math.round(y / STEP); let best = -1, record = Infinity
    for (let r = 0; r < this.nw + this.nh; r++) {
      if (best >= 0 && (r - 1) * STEP * (r - 1) * STEP > record) break
      for (let j = Math.max(0, j0 - r); j <= Math.min(this.nh - 1, j0 + r); j++) {
        const step = r === 0 || j === j0 - r || j === j0 + r ? 1 : 2 * r
        for (let i = i0 - r; i <= i0 + r; i += step) {
          if (i < 0 || i >= this.nw) continue
          const n = j * this.nw + i
          if (!reg[n] || clear[n] < size || (want > 0 && reg[n] !== want) || (want < 0 && parts.count[reg[n]] < CAGE)) continue
          const dx = i * STEP - x, dy = j * STEP - y, d = dx * dx + dy * dy
          if (d < record) { record = d; best = n }
        }
      }
    }
    return best
  }

  /** Can a unit walk straight from a to b? `short`: stop that many px before b. */
  line(ax: number, ay: number, bx: number, by: number, layer: number, size: number, short = 0): boolean {
    const dx = bx - ax, dy = by - ay, len = Math.sqrt(dx * dx + dy * dy), go = len - short
    if (go <= 0) return true
    const clear = this.clear[layer], n = Math.ceil(go / (STEP * 0.6)), ux = (dx / len) * (go / n), uy = (dy / len) * (go / n)
    for (let k = 1; k <= n; k++) {
      const i = Math.round((ax + ux * k) / STEP), j = Math.round((ay + uy * k) / STEP)
      if (i < 0 || j < 0 || i >= this.nw || j >= this.nh || clear[j * this.nw + i] < size) return false
    }
    return true
  }

  /** Start of a tick: brings one region map up to date after a change. */
  begin(tick: number): void {
    this.clock = tick; this.settled = false; let old = -1, more = false
    this.regions.forEach((r, k) => { if (r && r.version !== this.version) { if (old < 0) old = k; else more = true } })
    if (old < 0) return
    // One flood after the other, a slice each tick: on a large map a whole one would make the game stutter.
    const f = this.flood ??= { k: old, version: this.version, of: this.dry ?? new Int32Array(this.nw * this.nh), s: 0, label: 0, biggest: 0, count: [0], top: 0, n: 0 }; if (!f.s && !f.top) f.of.fill(0)
    if (!this.pour(f, 26000)) return
    const was = this.regions[f.k]!; this.regions[f.k] = { of: f.of, count: f.count, biggest: f.biggest, version: f.version }; this.dry = was.of; this.flood = null
    this.settled = !more && f.version === this.version
  }

  /** Distances to a goal, shared by all units with the same key, layer and size. Null until the first computation is done; after a change of the map the old one serves until the new one is ready. */
  field(key: string, layer: number, size: number, nodes: () => number[]): Int32Array | null {
    const k = key + '/' + layer + size; let f = this.fields.get(k)
    if (!f) {
      if (this.fields.size >= 96) { let old: Field | null = null; for (const g of this.fields.values()) if (!g.queued && (!old || g.used < old.used)) old = g; if (old) { this.fields.delete(old.key); if (old.dist) this.spare.push(old.dist) } }
      this.fields.set(k, f = { key: k, version: 0, used: 0, dist: null, queued: false, layer, size, nodes })
    }
    f.used = this.clock
    if (f.version !== this.version && !f.queued) { f.queued = true; f.nodes = nodes; (f.dist ? this.stale : this.fresh).push(f) }
    return f.dist
  }

  /** Dijkstra with buckets, resumed from tick to tick: steps cost 5 (straight) or 7 (diagonal). Map edges have no clearance, so neighbours never wrap round. */
  work(): void {
    let pops = this.fresh.length || (this.job && !this.job.dist) ? NEW : OLD; const b = this.buckets, fill = this.fill, dirs = this.dirs
    while (pops > 0) {
      if (!this.job) {
        const f = this.fresh.shift() ?? this.stale.shift()
        if (!f) return
        if (this.clock - f.used > 40) { f.queued = false; continue } // nobody waits for it any more
        this.job = f; this.jobVersion = this.version; this.jobAt = 0; this.jobLeft = 0; fill.fill(0)
        const dist = this.jobDist = this.spare.pop() ?? new Int32Array(this.nw * this.nh); dist.fill(FAR); pops -= 1500
        for (const s of f.nodes()) if (s >= 0 && this.clear[f.layer][s] >= f.size && dist[s]) { dist[s] = 0; b[0][fill[0]++] = s; this.jobLeft++ }
      }
      const f = this.job, dist = this.jobDist, clear = this.clear[f.layer], size = f.size; let left = this.jobLeft, d = this.jobAt
      for (; left > 0 && pops > 0; d++) {
        const q = d & 7
        for (let k = 0; k < fill[q]; k++) {
          const n = b[q][k]; left--; pops--
          if (dist[n] !== d) continue
          for (let e = 0; e < 8; e++) {
            const m = n + dirs[e], v = d + (e < 4 ? 5 : 7)
            if (clear[m] < size || dist[m] <= v) continue
            dist[m] = v; const t = v & 7
            if (fill[t] === b[t].length) { const big = new Int32Array(b[t].length * 2); big.set(b[t]); b[t] = big }
            b[t][fill[t]++] = m; left++
          }
        }
        fill[q] = 0
      }
      this.jobLeft = left; this.jobAt = d
      if (left > 0) return
      if (f.dist) this.spare.push(f.dist)
      f.dist = dist; f.version = this.jobVersion; f.queued = false; this.job = null
    }
  }

  /** Nodes that can be walked to from a node, nearest first, found as they are asked for. */
  spread(node: number, layer: number, size: number): { at: (k: number) => number } {
    const clear = this.clear[layer], seen = new Uint8Array(this.nw * this.nh), out = [node], dirs = this.dirs; let head = 0; seen[node] = 1
    return { at: k => {
      while (k >= out.length && head < out.length) { const n = out[head++]; if (clear[n] < size) continue; for (let e = 0; e < 8; e++) { const m = n + dirs[e]; if (!seen[m] && clear[m] >= size) { seen[m] = 1; out.push(m) } } }
      return k < out.length ? out[k] : -1
    } }
  }

  private trail = new Int32Array(32)
  /** Farthest point of the shortest way that can be walked to in a straight line. Returns a node, or -1 if the goal cannot be reached from here. */
  ahead(dist: Int32Array, x: number, y: number, layer: number, size: number): number {
    let n = this.node(x, y)
    if (dist[n] === FAR) { // pushed close to a wall: step back onto the lattice
      const i0 = n % this.nw, j0 = Math.floor(n / this.nw); let best = -1, record = FAR
      for (let r = 1; r <= 6 && best < 0; r++) for (let j = Math.max(0, j0 - r); j <= Math.min(this.nh - 1, j0 + r); j++) for (let i = Math.max(0, i0 - r); i <= Math.min(this.nw - 1, i0 + r); i++) {
        const m = j * this.nw + i
        if (dist[m] === FAR) continue
        const v = dist[m] + 5 * (Math.abs(i - i0) + Math.abs(j - j0))
        if (v < record) { record = v; best = m }
      }
      return best
    }
    const t = this.trail; let len = 0
    while (len < 28 && dist[n] > 0) {
      let best = n
      for (let e = 0; e < 8; e++) { const m = n + this.dirs[e]; if (dist[m] < dist[best]) best = m }
      if (best === n) break
      n = best; t[len++] = n
    }
    if (!len) return n
    for (let k = len - 1; k > 1; k = Math.floor(k * 0.7)) if (this.line(x, y, this.nx(t[k]), this.ny(t[k]), layer, size)) return t[k]
    return t[len > 1 && this.line(x, y, this.nx(t[1]), this.ny(t[1]), layer, size) ? 1 : 0]
  }

  readonly out = { x: 0, y: 0 }
  /** Moves a circle out of walls: returns true and writes `out` if it touched one. x, y, r in px. */
  push(x: number, y: number, r: number, layer: number): boolean {
    if (this.clear[layer][this.node(x, y)] * STEP > r + STEP) return false
    const solid = this.solid[layer]; let hit = false
    for (let pass = 0; pass < 3; pass++) {
      const c0 = Math.floor((x - r) / CELL), c1 = Math.floor((x + r) / CELL), r0 = Math.floor((y - r) / CELL), r1 = Math.floor((y + r) / CELL); let deep = 0, px = 0, py = 0
      for (let q = r0; q <= r1; q++) for (let c = c0; c <= c1; c++) {
        if (c >= 0 && q >= 0 && c < this.w && q < this.h && !solid[q * this.w + c]) continue
        const dx = x - Math.min((c + 1) * CELL, Math.max(c * CELL, x)), dy = y - Math.min((q + 1) * CELL, Math.max(q * CELL, y)), d = Math.sqrt(dx * dx + dy * dy), f = r - d
        if (f <= 0.01 || d === 0) continue
        if (f > deep) { deep = f; px = (dx / d) * f; py = (dy / d) * f }
      }
      if (!deep) break
      x += px; y += py; hit = true
    }
    this.out.x = x; this.out.y = y
    return hit
  }
}
