import { BufferImageSource, Container, GlProgram, Mesh, MeshGeometry, RenderTexture, Shader, Sprite, UniformGroup, UPDATE_PRIORITY, type Application, type Texture, type TextureSource } from 'pixi.js'
import type { FxArt } from './fxart.ts'

const vertex = `
in vec2 aPosition; in vec2 aUV; out vec2 vUV;
uniform mat3 uProjectionMatrix; uniform mat3 uWorldTransformMatrix; uniform mat3 uTransformMatrix;
void main() { vUV = aUV; gl_Position = vec4((uProjectionMatrix * uWorldTransformMatrix * uTransformMatrix * vec3(aPosition, 1.0)).xy, 0.0, 1.0); }`
const uniforms = `uniform highp vec4 uCam; uniform highp vec4 uGrid; uniform highp vec4 uView; uniform highp float uTime;`

/** Slow, soft things, computed at a quarter of the size: red = explored, green = in sight, blue = relief of the fog bank, alpha = sun between the clouds. */
const AIR = `precision highp float; in vec2 vUV; out vec4 finalColor; uniform sampler2D uFog; uniform sampler2D uNoise; ${uniforms}
// Bicubic B-spline in four taps: cells melt into each other instead of showing a grid.
vec2 fogAt(vec2 p) {
  p -= 0.5; vec2 i = floor(p), f = p - i, g = 1.0 - f;
  vec2 w0 = g * g * g / 6.0, w1 = (4.0 - 6.0 * f * f + 3.0 * f * f * f) / 6.0, w3 = f * f * f / 6.0, w2 = 1.0 - w0 - w1 - w3;
  vec2 s0 = w0 + w1, s1 = w2 + w3, a = (i - 0.5 + w1 / s0) / uGrid.xy, b = (i + 1.5 + w3 / s1) / uGrid.xy;
  return mix(mix(texture(uFog, b).rg, texture(uFog, vec2(a.x, b.y)).rg, s0.x), mix(texture(uFog, vec2(b.x, a.y)).rg, texture(uFog, a).rg, s0.x), s0.y);
}
float n(vec2 p) { return texture(uNoise, p).r; }
float bank(vec2 c) { vec2 d = vec2(uTime * 0.0035, uTime * 0.0012); return n(c * 0.014 + d) * 0.60 + n(c * 0.041 - d * 1.7) * 0.29 + n(c * 0.12 + d * 2.6) * 0.11; }
void main() {
  vec2 cell = (vUV * uView.xy - uCam.xy) / uCam.z / uGrid.zw;
  float h = bank(cell), up = bank(cell + vec2(-0.9, -1.2)), m2 = n(cell * 0.11 - vec2(uTime * 0.009, -uTime * 0.004));
  float wide = n(cell * 0.037 + 0.31); // long bays and capes, so no stretch of the edge looks like the next
  vec2 f = fogAt(cell + (vec2(h, m2) - 0.5) * 3.0 + (vec2(wide, n(cell.yx * 0.045)) - 0.5) * 3.2 + (n(cell * 0.31) - 0.5) * vec2(1.0, -1.0));
  float seen = smoothstep(0.08, 0.62 + 0.6 * wide, f.r + (h - 0.5) * 0.3 * f.r), lit = smoothstep(0.08, 0.94, f.g), sure = smoothstep(0.3, 0.75, fogAt(cell).g); seen = max(seen, sure); lit = max(lit, sure); // the bank never covers what is in sight
  float relief = clamp(0.46 + (h - 0.5) * 0.5 + (h - up) * 1.7, 0.0, 1.0);
  float sun = smoothstep(0.34, 0.62, n(cell * 0.0125 + vec2(uTime * 0.0022, uTime * 0.0007)) * 0.75 + h * 0.25);
  finalColor = vec4(seen, lit, relief, sun);
}`
const BRIGHT = `precision highp float; in vec2 vUV; out vec4 finalColor; uniform sampler2D uTexture; ${uniforms}
vec3 hot(vec2 d) { vec3 c = texture(uTexture, vUV + d * uView.zw).rgb; float m = max(c.r, max(c.g, c.b)), s = m - min(c.r, min(c.g, c.b)); return c * smoothstep(0.7, 1.0, m) * smoothstep(0.12, 0.45, s); }
void main() { finalColor = vec4((hot(vec2(-1.0, -1.0)) + hot(vec2(1.0, -1.0)) + hot(vec2(-1.0, 1.0)) + hot(vec2(1.0, 1.0))) * 0.25, 1.0); }`
const BLUR = `precision highp float; in vec2 vUV; out vec4 finalColor; uniform sampler2D uTexture; uniform highp vec4 uStep;
void main() { vec3 c = texture(uTexture, vUV).rgb * 0.2; for (int i = 1; i < 6; i++) { float k = float(i) * 1.6 - 0.5; c += (texture(uTexture, vUV + uStep.xy * k).rgb + texture(uTexture, vUV - uStep.xy * k).rgb) * 0.4 * (1.0 - float(i) / 6.0) / 2.5; } finalColor = vec4(c, 1.0); }`

/** The picture: light from fires and lamps on what was drawn, glow, sharpening, dust, fog of war, grade. */
const LOOK = `precision highp float; in vec2 vUV; out vec4 finalColor;
uniform sampler2D uTexture; uniform sampler2D uLight; uniform sampler2D uAir; uniform sampler2D uGlow; uniform sampler2D uNoise; ${uniforms}
const vec3 Y = vec3(0.3, 0.59, 0.11);
void main() {
  vec2 px = uView.zw * uCam.w; /* when sprites are drawn larger than they were made, sharpen at the size of their own pixels */ vec3 c = texture(uTexture, vUV).rgb;
  vec3 e = texture(uTexture, vUV + vec2(px.x, 0.0)).rgb, w = texture(uTexture, vUV - vec2(px.x, 0.0)).rgb, s = texture(uTexture, vUV + vec2(0.0, px.y)).rgb, n = texture(uTexture, vUV - vec2(0.0, px.y)).rgb;
  vec2 rise = vec2(dot(e - w, Y), dot(s - n, Y)); // brightness read as height: rough, but enough to give a lamp a side
  c = max(c + (c - (n + s + e + w) * 0.25) * 0.45, 0.0);
  vec4 air = texture(uAir, vUV);
  vec3 L = texture(uLight, vUV).rgb; vec2 lp = 12.0 / uView.xy; float here = dot(L, Y), lx = dot(texture(uLight, vUV + vec2(lp.x, 0.0)).rgb, Y) - here, ly = dot(texture(uLight, vUV + vec2(0.0, lp.y)).rgb, Y) - here;
  vec2 to = vec2(lx, ly); to /= length(to) + 0.02; float side = clamp(1.0 - dot(rise, to) * 3.2, 0.3, 2.2);
  c *= mix(vec3(0.84, 0.84, 0.96), vec3(1.24, 1.17, 1.06), air.a);
  L = 0.86 * (1.0 - exp(-L * 1.3)); float own = max(c.r, max(c.g, c.b)); // what already shines takes no more light
  c *= 1.0 + (L * L * 1.9 + L * 0.7) * side * (1.0 - 0.94 * smoothstep(0.36, 0.8, own)); c += L * 0.035;
  c += texture(uGlow, vUV).rgb * 0.5;
  // Dust in the air: thicker far away and where the sun comes through
  float far = 1.0 - vUV.y, dust = (0.045 + 0.10 * far * far) * (0.45 + air.b * 0.9) * (0.55 + 0.65 * air.a);
  c = mix(c, vec3(0.80, 0.63, 0.52), dust);
  float l = dot(c, Y); c = mix(vec3(l), c, 1.10);
  c = c * mix(vec3(0.90, 0.97, 1.15), vec3(1.06, 1.0, 0.92), smoothstep(0.08, 0.6, l)) * 1.10 + vec3(0.012, 0.010, 0.024);
  float top = max(c.r, max(c.g, c.b)), held = top > 0.66 ? 0.66 + 0.33 * (1.0 - exp(-(top - 0.66) / 0.4)) : top; c = mix(c, vec3(top), 0.35 * smoothstep(1.3, 2.6, top)) * held / max(top, 0.001); // soft shoulder that keeps the hue: fire stays orange
  c = mix(c, c * c * (3.0 - 2.0 * c), 0.3);
  // Fog of war
  float seen = air.r, lit = air.g, gray = dot(c, Y), rim = seen * (1.0 - seen) * 4.0;
  vec3 memory = mix(vec3(gray), c, 0.34) * vec3(0.54, 0.56, 0.72) + vec3(0.016, 0.014, 0.032) + air.b * air.b * vec3(0.05, 0.05, 0.08);
  vec3 bank = mix(vec3(0.098, 0.080, 0.132), vec3(0.400, 0.325, 0.385), air.b * air.b * (1.6 - 0.6 * air.b)) + L * 0.10;
  c = mix(memory, c, lit); c = mix(bank, c, seen) + rim * air.b * vec3(0.20, 0.140, 0.115);
  vec2 q = vUV - 0.5; c *= 1.0 - dot(q, q) * 0.34;
  c += (texture(uNoise, gl_FragCoord.xy / 256.0 * 1.7).r - 0.5) * 0.010;
  finalColor = vec4(clamp(c, 0.0, 1.0), 1.0);
}`

/** Draws the world into textures, then the finished picture as one mesh on the stage. */
export class Post {
  /** Holds everything that is lit. */ readonly scene = new Container()
  /** Light of this frame: soft discs, added together. */ readonly lights = new Container(); readonly lamps = new Container()
  readonly view: Mesh<MeshGeometry, Shader>
  private scenes = RenderTexture.create({ width: 8, height: 8 }); private light = RenderTexture.create({ width: 8, height: 8 }); private air = RenderTexture.create({ width: 8, height: 8 }); private glow = [0, 1].map(() => RenderTexture.create({ width: 8, height: 8 }))
  private group = new UniformGroup({ uCam: { value: new Float32Array(4), type: 'vec4<f32>' }, uGrid: { value: new Float32Array(4), type: 'vec4<f32>' }, uView: { value: new Float32Array(4), type: 'vec4<f32>' }, uTime: { value: 0, type: 'f32' } })
  private steps = [0, 1].map(() => new UniformGroup({ uStep: { value: new Float32Array(4), type: 'vec4<f32>' } }))
  private passes: { mesh: Mesh<MeshGeometry, Shader>; root: Container; target: RenderTexture }[]; private pool: Sprite[] = []; private n = 0; private size = ''; private fine = 1; on = false
  /** World pixels per sprite pixel: below 1 once sprites are baked finer, and the sharpening fades by itself. */ texel = 1
  constructor(private readonly app: Application, private readonly art: FxArt, blank: TextureSource) {
    art.noise.source.addressMode = 'repeat'; this.lights.addChild(this.lamps)
    const quad = (fragment: string, resources: Record<string, unknown>) => { const g = new MeshGeometry({ positions: new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]), uvs: new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]), indices: new Uint32Array([0, 1, 2, 0, 2, 3]) }); return new Mesh({ geometry: g, shader: new Shader({ glProgram: GlProgram.from({ vertex, fragment }), resources }) }) }
    const u = this.group, noise = art.noise.source, [a, b] = this.glow
    const pass = (mesh: Mesh<MeshGeometry, Shader>, target: RenderTexture) => { const root = new Container(); root.addChild(mesh); return { mesh, root, target } }
    this.passes = [
      pass(quad(AIR, { uFog: blank, uNoise: noise, view: u }), this.air), pass(quad(BRIGHT, { uTexture: this.scenes.source, view: u }), a),
      pass(quad(BLUR, { uTexture: a.source, step: this.steps[0] }), b), pass(quad(BLUR, { uTexture: b.source, step: this.steps[1] }), a),
    ]
    this.view = quad(LOOK, { uTexture: this.scenes.source, uLight: this.light.source, uAir: this.air.source, uGlow: a.source, uNoise: noise, view: u })
    // The passes run just before the stage is drawn, whoever asks for it. The ticker holds the render it was given at start, so it needs the new one.
    const old = app.render; app.ticker.remove(old, app); app.render = () => { if (this.on) this.run(); old.call(app) }; app.ticker.add(app.render, app, UPDATE_PRIORITY.LOW)
  }
  open(fog: BufferImageSource, grid: [number, number, number, number]) { this.passes[0].mesh.shader!.resources.uFog = fog; (this.group.uniforms.uGrid as Float32Array).set(grid); this.on = true }
  close(blank: Texture) { this.passes[0].mesh.shader!.resources.uFog = blank.source; this.on = false }
  /** Starts a frame. */
  begin(w: number, h: number, sx: number, sy: number, zoom: number, time: number) {
    // Seen from afar on a plain screen, the world is drawn larger and reduced: finer mipmaps, smooth edges. A dense screen needs none of it.
    const k = this.app.renderer.resolution, room = Math.sqrt(4.2e6 / (w * h)) / k, need = 1.25 / (zoom * k); this.fine = k * Math.max(1, Math.floor(Math.min(1.5, room, need) * 4) / 4)
    const u = this.group.uniforms; (u.uCam as Float32Array).set([sx, sy, zoom, Math.min(1.5, Math.max(1, zoom * this.fine * this.texel * 0.75))]); (u.uView as Float32Array).set([w, h, 1 / w / this.fine, 1 / h / this.fine]); u.uTime = time; this.group.update(); this.view.scale.set(w, h)
    this.lamps.scale.set(zoom); this.lamps.position.set(sx, sy); for (let i = this.n; i < this.pool.length; i++) this.pool[i].visible = false; this.n = 0
  }
  /** Lights the ground and whatever stands near this point of the picture (world pixels, already projected). */
  lamp(x: number, y: number, r: number, color: number, a: number) {
    if (a < 0.01) return; let s = this.pool[this.n]; if (!s) { s = new Sprite(this.art.falloff); s.anchor.set(0.5); s.blendMode = 'add'; this.pool.push(s); this.lamps.addChild(s) }
    this.n++; s.visible = true; s.position.set(x, y); s.scale.set(r / 64, (r / 64) * 0.82); s.tint = color; s.alpha = Math.min(1, a)
  }
  private run() {
    const r = this.app.renderer, { width: w, height: h } = this.app.screen, k = this.fine, key = `${w}x${h}x${k}`
    if (key !== this.size) {
      this.size = key; const q = (t: RenderTexture, d: number) => t.resize(Math.max(2, Math.ceil(w / d)), Math.max(2, Math.ceil(h / d)), 1); this.scenes.resize(w, h, k); q(this.light, 3); q(this.air, 3); for (const g of this.glow) q(g, 3)
      ;(this.steps[0].uniforms.uStep as Float32Array)[0] = 3 / w; (this.steps[1].uniforms.uStep as Float32Array)[1] = 3 / h; for (const s of this.steps) s.update()
      for (const p of this.passes) p.mesh.scale.set(p.target.width, p.target.height); this.lights.scale.set(1 / 3)
    }
    for (let i = this.n; i < this.pool.length; i++) this.pool[i].visible = false
    r.render({ container: this.scene, target: this.scenes, clear: true, clearColor: [0.09, 0.07, 0.1, 1] }); r.render({ container: this.lights, target: this.light, clear: true, clearColor: [0, 0, 0, 1] })
    for (const p of this.passes) r.render({ container: p.root, target: p.target, clear: true })
  }
}
