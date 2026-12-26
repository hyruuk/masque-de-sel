import { Buffer, BufferUsage, type Container, Geometry, type Matrix, RenderContainer, Shader, type Sprite, State, type TextureSource, UniformGroup, type WebGLRenderer } from 'pixi.js'
import { program } from './warm.ts'

/** Pictures drawn in one go. Pixi rebuilds its whole list of drawing orders each time a sprite moves in depth, appears or goes, which here is every frame.
 *  So the sprites of a busy layer live in a Container that is never on the stage, plain data for whoever moves them, and this draws them: sorted by zIndex when asked, up to 16 sheets at a time.
 *  Understood: position, scale, rotation, skew, anchor, texture, tint, alpha, visible, zIndex. Not understood: children of sprites, masks, filters, blendMode of one sprite. */
const SLOTS = 16, WORDS = 6
const vertex = `#version 300 es
in vec2 aPos; in vec2 aUV; in vec4 aCol; in float aTex; out vec2 vUV; out vec4 vCol; flat out int vTex;
uniform mat3 uProjectionMatrix; uniform mat3 uWorldTransformMatrix; uniform mat3 uPlace;
void main() { gl_Position = vec4((uProjectionMatrix * uWorldTransformMatrix * uPlace * vec3(aPos, 1.0)).xy, 0.0, 1.0); vUV = aUV; vCol = aCol; vTex = int(aTex + 0.5); }`
const fragment = `#version 300 es
in vec2 vUV; in vec4 vCol; flat in int vTex; out vec4 finalColor; uniform sampler2D uSheets[${SLOTS}];
void main() { vec2 gx = dFdx(vUV), gy = dFdy(vUV); vec4 c;
${Array.from({ length: SLOTS }, (_, i) => `${i ? 'else ' : ''}${i < SLOTS - 1 ? `if (vTex == ${i}) ` : ''}c = textureGrad(uSheets[${i}], vUV, gx, gy);`).join('\n')}
finalColor = c * vCol; }`
let shader: Shader | null = null
const paint = () => shader ??= new Shader({ glProgram: program({ vertex, fragment, name: 'crowd', preferredFragmentPrecision: 'highp' }), resources: { place: new UniformGroup({ uPlace: { value: new Float32Array(9), type: 'mat3x3<f32>' } }), sheets: new UniformGroup({ uSheets: { value: new Int32Array(SLOTS).map((_, i) => i), type: 'i32', size: SLOTS } }) } })

/** The parts of a Sprite read here, without the notifying points Pixi puts in front of them: this runs for every sprite of every frame. */
interface Raw { visible: boolean; alpha: number; tint: number; zIndex: number; texture: Sprite['texture']; _position: P; _scale: P; _skew: P | null; _anchor: P; _rotation: number }
interface P { _x: number; _y: number }
interface Run { crowd: Crowd; start: number; count: number; slots: (TextureSource | null)[] }

/** The corners of all layers in one buffer, sent once a frame. A sheet keeps its place among the 16 from one layer and one frame to the next, so few are bound again. */
export class Crowds {
  private room = 0; private f32!: Float32Array; private u32!: Uint32Array; private readonly verts: Buffer; private readonly index: Buffer; readonly geometry: Geometry
  private readonly place = new Map<TextureSource, number>(); private readonly held: (TextureSource | null)[] = Array(SLOTS).fill(null); private readonly used = new Int32Array(SLOTS); private turn = 0; private n = 0; private readonly list: Raw[] = []
  readonly layers: Crowd[]
  constructor(layers: Crowd[]) {
    this.layers = layers; for (const c of layers) c.all = this; paint()
    this.verts = new Buffer({ data: new Float32Array(4), usage: BufferUsage.VERTEX | BufferUsage.COPY_DST, shrinkToFit: false }); this.index = new Buffer({ data: new Uint32Array(6), usage: BufferUsage.INDEX | BufferUsage.COPY_DST }); this.grow(4096)
    const b = this.verts, stride = WORDS * 4; this.geometry = new Geometry({ attributes: { aPos: { buffer: b, format: 'float32x2', stride, offset: 0 }, aUV: { buffer: b, format: 'float32x2', stride, offset: 8 }, aCol: { buffer: b, format: 'unorm8x4', stride, offset: 16 }, aTex: { buffer: b, format: 'float32', stride, offset: 20 } }, indexBuffer: this.index })
  }
  private grow(n: number) {
    this.room = n; const old = this.u32; this.f32 = new Float32Array(n * 4 * WORDS); this.u32 = new Uint32Array(this.f32.buffer); if (old) this.u32.set(old)
    const ix = new Uint32Array(n * 6); for (let i = 0, k = 0; i < n; i++, k += 6) { const v = i * 4; ix[k] = v; ix[k + 1] = v + 1; ix[k + 2] = v + 2; ix[k + 3] = v; ix[k + 4] = v + 2; ix[k + 5] = v + 3 }
    this.verts.data = this.f32; this.index.data = ix
  }
  /** Once a frame, after everything has moved: writes the corners of what can be seen. l, t, r, b: the screen, in the layers' own pixels. */
  fill(l: number, t: number, r: number, b: number) { this.n = 0; for (const c of this.layers) this.pour(c, l, t, r, b); if (this.n) this.verts.update(this.n * 4 * WORDS * 4) }
  /** The place of a sheet, or -1 when all 16 are taken in this run. */
  private slot(src: TextureSource): number {
    const at = this.place.get(src); if (at !== undefined) { this.used[at] = this.turn; return at }
    let old = -1; for (let i = SLOTS - 1; i >= 0; i--) if (this.used[i] !== this.turn && (old < 0 || this.used[i] < this.used[old])) old = i // from the top: the finishing passes use the first few
    if (old < 0) return -1; const was = this.held[old]; if (was) this.place.delete(was); this.held[old] = src; this.place.set(src, old); this.used[old] = this.turn; return old
  }
  private pour(c: Crowd, l: number, t: number, r: number, b: number) {
    const { list } = this, all = c.layer.children as unknown as Raw[]; let m = 0
    for (let i = 0; i < all.length; i++) { const s = all[i]; if (s.visible && s.alpha > 0.002 && s.texture.orig.width > 1) list[m++] = s }
    list.length = m; if (c.sorted) list.sort((p, q) => p.zIndex - q.zIndex); if (this.n + m > this.room) this.grow(Math.max(this.n + m, this.room * 2))
    const { f32, u32 } = this; let n = this.n, run: Run | null = null; c.runs.length = 0; this.turn++
    for (let i = 0; i < m; i++) {
      const s = list[i], tex = s.texture, trim = tex.trim, o = tex.orig, x0 = (trim ? trim.x : 0) - s._anchor._x * o.width, y0 = (trim ? trim.y : 0) - s._anchor._y * o.height, x1 = x0 + (trim ? trim.width : o.width), y1 = y0 + (trim ? trim.height : o.height)
      const px = s._position._x, py = s._position._y, sx = s._scale._x, sy = s._scale._y, turn = s._rotation, kx = s._skew ? s._skew._x : 0, ky = s._skew ? s._skew._y : 0; let A = sx, B = 0, C = 0, D = sy
      if (turn || kx || ky) { A = Math.cos(turn + ky) * sx; B = Math.sin(turn + ky) * sx; C = -Math.sin(turn - kx) * sy; D = Math.cos(turn - kx) * sy }
      const ax = A * x0 + C * y0 + px, ay = B * x0 + D * y0 + py, bx = A * x1 + C * y0 + px, by = B * x1 + D * y0 + py, cx = A * x1 + C * y1 + px, cy = B * x1 + D * y1 + py, dx = A * x0 + C * y1 + px, dy = B * x0 + D * y1 + py
      if (Math.max(ax, bx, cx, dx) < l || Math.min(ax, bx, cx, dx) > r || Math.max(ay, by, cy, dy) < t || Math.min(ay, by, cy, dy) > b) continue
      const src = tex.source; let slot = this.slot(src); if (slot < 0) { this.turn++; run = null; slot = this.slot(src) }
      if (!run) c.runs.push(run = { crowd: c, start: n, count: 0, slots: Array(SLOTS).fill(null) }); run.slots[slot] = src
      const al = Math.min(1, s.alpha), q = s.tint, col = ((al * 255 + 0.5) << 24 | (((q & 255) * al + 0.5) << 16) | ((((q >> 8) & 255) * al + 0.5) << 8) | (((q >> 16) & 255) * al + 0.5)) >>> 0, u = tex.uvs; let k = n * 4 * WORDS
      f32[k] = ax; f32[k + 1] = ay; f32[k + 2] = u.x0; f32[k + 3] = u.y0; u32[k + 4] = col; f32[k + 5] = slot; k += WORDS
      f32[k] = bx; f32[k + 1] = by; f32[k + 2] = u.x1; f32[k + 3] = u.y1; u32[k + 4] = col; f32[k + 5] = slot; k += WORDS
      f32[k] = cx; f32[k + 1] = cy; f32[k + 2] = u.x2; f32[k + 3] = u.y2; u32[k + 4] = col; f32[k + 5] = slot; k += WORDS
      f32[k] = dx; f32[k + 1] = dy; f32[k + 2] = u.x3; f32[k + 3] = u.y3; u32[k + 4] = col; f32[k + 5] = slot; n++; run.count++
    }
    this.n = n
  }
}
/** One layer, and its place on the stage. */
export class Crowd {
  readonly view: RenderContainer; readonly runs: Run[] = []; readonly layer: Container; readonly sorted: boolean; all!: Crowds; private readonly state = State.for2d()
  constructor(layer: Container, sorted = false, add = false) { this.layer = layer; this.sorted = sorted; if (add) this.state.blendMode = 'add'; this.view = new RenderContainer({ render: r => this.render(r as WebGLRenderer) }) }
  private render(r: WebGLRenderer) {
    if (!this.runs.length) return
    const s = paint(), m: Matrix = this.view.relativeGroupTransform, g = s.resources.place as UniformGroup, p = (g.uniforms as { uPlace: Float32Array }).uPlace
    p[0] = m.a; p[1] = m.b; p[2] = 0; p[3] = m.c; p[4] = m.d; p[5] = 0; p[6] = m.tx; p[7] = m.ty; p[8] = 1; g.update()
    r.shader.bind(s); r.shader.updateUniformGroup(r.globalUniforms.uniformGroup as never); r.geometry.bind(this.all.geometry, s.glProgram); r.state.set(this.state)
    for (const q of this.runs) { for (let i = 0; i < SLOTS; i++) { const t = q.slots[i]; if (t) r.texture.bind(t, i) } r.geometry.draw('triangle-list', q.count * 6, q.start * 6) }
  }
}
