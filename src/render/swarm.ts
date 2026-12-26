// Thousands of small quads (footprints, track marks, dust, drops of blood) in one draw call. Each is written once, when it is born; the graphics card moves and fades it.
// The cost for the processor is the same whether ten or five thousand of them are on screen.
import { Buffer, BufferUsage, Geometry, GlProgram, Mesh, Shader, Texture, UniformGroup } from 'pixi.js'
import { canvas, type FxArt } from './fxart.ts'
import { K } from './sheets.ts'

const N = 12 // numbers per quad: x, y, axis x, axis y | speed x, speed y, growth or width, birth | life, alpha, cell, tint
const VERTEX = `precision highp float;
in vec2 aPosition; in vec4 aA; in vec4 aB; in vec4 aC; out vec2 vUV; out vec4 vColor;
uniform mat3 uProjectionMatrix; uniform mat3 uWorldTransformMatrix; uniform mat3 uTransformMatrix; uniform vec4 uWhat;
void main() {
  float t = uWhat.x - aB.w, k = t / aC.x; if (k >= 1.0 || t < 0.0 || aC.y <= 0.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vUV = vec2(0.0); vColor = vec4(0.0); return; }
  vec2 p = aA.xy, u = aA.zw; float a;
  if (uWhat.y < 0.5) { p += u * vec2(1.0, uWhat.z) * aPosition.x + vec2(-u.y, u.x * uWhat.z) * aB.z * aPosition.y; a = aC.y * min(1.0, t * 12.0) * (1.0 - smoothstep(0.35, 1.0, k)); }
  else if (aC.z > 3.5) { p += aB.xy * t + vec2(0.0, 430.0 * t * t); p += (u * aPosition.x + vec2(-u.y, u.x) * aPosition.y); a = aC.y * min(1.0, (1.0 - k) * 3.0); }
  else { float s = 0.4 + aB.z * sqrt(k); p += aB.xy * t * (1.0 - 0.5 * k) + vec2(26.0 * k * t, 0.0); p += (u * aPosition.x + vec2(-u.y, u.x) * aPosition.y) * s; a = aC.y * min(1.0, k * 9.0) * pow(1.0 - k, 1.3); }
  vUV = vec2((aC.z + 0.5 + aPosition.x * 0.48) / uWhat.w, 0.5 + aPosition.y * 0.48);
  float c = aC.w; vColor = vec4(floor(c / 65536.0), floor(mod(c, 65536.0) / 256.0), mod(c, 256.0), 255.0) / 255.0 * a;
  gl_Position = vec4((uProjectionMatrix * uWorldTransformMatrix * uTransformMatrix * vec3(p, 1.0)).xy, 0.0, 1.0);
}`
const FRAGMENT = `precision highp float; in vec2 vUV; in vec4 vColor; out vec4 finalColor; uniform sampler2D uAtlas; void main() { finalColor = texture(uAtlas, vUV) * vColor; }`

export class Swarm {
  readonly mesh: Mesh<Geometry, Shader>; private readonly data: Float32Array; private readonly buffer: Buffer; private readonly what: UniformGroup; private next = 0; private dirty = false; private now = 0; private readonly size: number
  /** `flat`: marks that lie on the ground and stay; otherwise puffs that rise, grow and drift. */
  constructor(atlas: Texture, cells: number, size: number, flat: boolean) {
    this.size = size
    this.data = new Float32Array(size * N); this.buffer = new Buffer({ data: this.data, usage: BufferUsage.VERTEX | BufferUsage.COPY_DST })
    const at = (offset: number) => ({ buffer: this.buffer, format: 'float32x4' as const, stride: N * 4, offset, instance: true })
    const geometry = new Geometry({ attributes: { aPosition: { buffer: new Float32Array([-1, -1, 1, -1, 1, 1, -1, 1]), format: 'float32x2' }, aA: at(0), aB: at(16), aC: at(32) }, indexBuffer: new Uint32Array([0, 1, 2, 0, 2, 3]), instanceCount: size })
    this.what = new UniformGroup({ uWhat: { value: new Float32Array([0, flat ? 0 : 1, K, cells]), type: 'vec4<f32>' } })
    this.mesh = new Mesh({ geometry, shader: new Shader({ glProgram: GlProgram.from({ vertex: VERTEX, fragment: FRAGMENT, name: 'swarm' }), resources: { what: this.what, uAtlas: atlas.source, uSampler: atlas.source.style } }) })
  }
  clear() { this.data.fill(0); this.next = 0; this.now = 0; this.dirty = true }
  /** x, y on screen axes (y already squashed). */
  add(x: number, y: number, ux: number, uy: number, vx: number, vy: number, grow: number, life: number, alpha: number, cell: number, tint = 0xffffff) {
    const d = this.data; let i = this.next * N; this.next = (this.next + 1) % this.size; this.dirty = true
    d[i++] = x; d[i++] = y; d[i++] = ux; d[i++] = uy; d[i++] = vx; d[i++] = vy; d[i++] = grow; d[i++] = this.now; d[i++] = life; d[i++] = alpha; d[i++] = cell; d[i] = tint
  }
  step(dt: number) { this.now += dt; (this.what.uniforms.uWhat as Float32Array)[0] = this.now; this.what.update(); if (this.dirty) { this.dirty = false; this.buffer.update() } }
}

export const Mark = { Foot: 0, Tread: 1, Rut: 2, Wake: 3, Claw: 4 }
/** Hollows in salt and sand: dark inside, with a pale rim thrown up around them. Drawn along x. */
export function prints(): Texture {
  const S = 64, [c, g] = canvas(S * 5, S), hollow = (path: () => void, a = 1) => { g.lineJoin = 'round'; g.beginPath(); path(); g.lineWidth = 7; g.strokeStyle = `rgba(255,232,206,${0.34 * a})`; g.stroke(); g.globalCompositeOperation = 'destination-out'; g.fillStyle = '#000'; g.fill(); g.globalCompositeOperation = 'source-over'; g.fillStyle = `rgba(46,26,32,${0.78 * a})`; g.fill() }
  // A boot: long sole, narrow waist, heel; the pressed salt is only a little darker, deepest at the toe and the heel, and the edges are soft
  g.save(); g.filter = 'blur(1.6px)'; g.fillStyle = 'rgba(255,236,214,.34)'; g.beginPath(); g.ellipse(40, 29, 19, 15, 0, 0, 7); g.ellipse(13, 30, 10, 12, 0, 0, 7); g.fill()
  g.fillStyle = 'rgba(58,34,40,.66)'; g.beginPath(); g.moveTo(24, 25); g.bezierCurveTo(32, 17, 56, 17, 58, 32); g.bezierCurveTo(57, 46, 33, 45, 24, 38); g.closePath(); g.fill(); g.beginPath(); g.ellipse(13, 32, 8, 9, 0, 0, 7); g.fill()
  g.fillStyle = 'rgba(38,20,28,.5)'; g.beginPath(); g.ellipse(47, 33, 8, 9, 0, 0, 7); g.fill(); g.beginPath(); g.ellipse(11, 33, 4.5, 6, 0, 0, 7); g.fill(); g.restore()
  for (const y of [13, 51]) for (let i = 0; i < 5; i++) hollow(() => g.roundRect(S + 1.5 + i * 12.8, y - 8, 6.5, 16, 2), 0.42)
  for (const y of [9, 55]) hollow(() => g.rect(S * 2 - 4, y - 3, S + 8, 6), 0.5)
  g.clearRect(S * 3, 0, S * 2, S)
  for (const y of [18, 46]) { const l = g.createLinearGradient(0, y - 12, 0, y + 12); l.addColorStop(0, 'rgba(255,240,224,0)'); l.addColorStop(0.3, 'rgba(255,240,224,.6)'); l.addColorStop(0.5, 'rgba(52,30,36,.6)'); l.addColorStop(0.7, 'rgba(255,240,224,.6)'); l.addColorStop(1, 'rgba(255,240,224,0)'); g.fillStyle = l; g.fillRect(S * 3, y - 12, S, 24) }
  for (const a of [-0.55, 0, 0.55]) hollow(() => { g.save(); g.translate(S * 4 + 20, 32); g.rotate(a); g.ellipse(18, 0, 18, 6, 0, 0, 7); g.restore() })
  const t = Texture.from(c); t.source.autoGenerateMipmaps = true; t.source.autoGarbageCollect = false; return t
}
/** Four puffs, a drop and a splinter. */
export function flecks(art: FxArt): Texture {
  const [c, g] = canvas(768, 128); g.filter = 'brightness(1.45)'; art.puffs.forEach((p, i) => g.drawImage(p.source.resource as CanvasImageSource, i * 128, 0)); g.filter = 'none'; const l = g.createRadialGradient(576, 64, 4, 576, 64, 60); l.addColorStop(0, '#fff'); l.addColorStop(0.7, '#fff'); l.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = l; g.fillRect(512, 0, 128, 128)
  g.fillStyle = 'rgba(40,22,20,.9)'; g.beginPath(); g.moveTo(642, 66); g.lineTo(690, 44); g.lineTo(766, 60); g.lineTo(700, 84); g.closePath(); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.moveTo(652, 65); g.lineTo(692, 51); g.lineTo(752, 60); g.lineTo(700, 76); g.closePath(); g.fill()
  const t = Texture.from(c); t.source.autoGenerateMipmaps = true; t.source.autoGarbageCollect = false; return t
}
