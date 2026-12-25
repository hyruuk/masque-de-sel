import { BufferImageSource, Filter, GlProgram, Texture, UniformGroup, defaultFilterVert } from 'pixi.js'

/** Final look: fog of war, glow around bright pixels, light sharpening, filmic contrast, cool shadows against warm light. */
export function grade(fog: BufferImageSource, noise: Texture) {
  const fragment = `
in vec2 vTextureCoord; out vec4 finalColor;
uniform sampler2D uTexture; uniform sampler2D uFog; uniform sampler2D uNoise;
uniform highp vec4 uInputSize; uniform vec4 uInputClamp; uniform highp vec4 uCam; uniform highp vec4 uGrid; uniform highp float uTime;
vec3 at(vec2 o) { return texture(uTexture, clamp(vTextureCoord + o * uInputSize.zw, uInputClamp.xy, uInputClamp.zw)).rgb; }
vec3 hot(vec2 o) { vec3 c = at(o); return c * smoothstep(0.72, 1.0, max(c.r, max(c.g, c.b))) * smoothstep(0.08, 0.4, c.r - c.b); }
// Bicubic B-spline in four taps: cells melt into each other instead of showing a grid.
vec2 fogAt(vec2 p) {
  p -= 0.5; vec2 i = floor(p), f = p - i, g = 1.0 - f;
  vec2 w0 = g * g * g / 6.0, w1 = (4.0 - 6.0 * f * f + 3.0 * f * f * f) / 6.0, w3 = f * f * f / 6.0, w2 = 1.0 - w0 - w1 - w3;
  vec2 s0 = w0 + w1, s1 = w2 + w3, a = (i - 0.5 + w1 / s0) / uGrid.xy, b = (i + 1.5 + w3 / s1) / uGrid.xy;
  return mix(mix(texture(uFog, b).rg, texture(uFog, vec2(a.x, b.y)).rg, s0.x), mix(texture(uFog, vec2(b.x, a.y)).rg, texture(uFog, a).rg, s0.x), s0.y);
}
void main() {
  vec3 c = at(vec2(0.0)), n = (at(vec2(1.0, 0.0)) + at(vec2(-1.0, 0.0)) + at(vec2(0.0, 1.0)) + at(vec2(0.0, -1.0))) * 0.25;
  c += (c - n) * 0.35;
  vec3 g = vec3(0.0);
  for (int i = 0; i < 12; i++) { float a = float(i) * 2.4, r = 3.0 + float(i) * 1.9; g += hot(vec2(cos(a), sin(a)) * r); }
  c += g / 12.0 * 0.62 * (1.0 - smoothstep(0.55, 0.95, dot(c, vec3(0.33))));
  float l = dot(c, vec3(0.3, 0.59, 0.11));
  c = mix(vec3(l), c, 1.12);
  c = mix(c, c * c * (3.0 - 2.0 * c), 0.5);
  c = c * mix(vec3(0.86, 0.96, 1.16), vec3(1.07, 1.0, 0.9), smoothstep(0.08, 0.62, l)) + vec3(0.006, 0.01, 0.022);
  highp vec2 cell = (vTextureCoord * uInputSize.xy - uCam.xy) / uCam.z / uGrid.zw;
  float m1 = texture(uNoise, cell * 0.045 + vec2(uTime * 0.006, uTime * 0.002)).r, m2 = texture(uNoise, cell * 0.11 - vec2(uTime * 0.009, -uTime * 0.004)).r, mist = m1 * 0.62 + m2 * 0.38;
  vec2 f = fogAt(cell + (vec2(m1, m2) - 0.5) * 3.4 + (texture(uNoise, cell * 0.31).rr - 0.5) * vec2(1.0, -1.0));
  float seen = smoothstep(0.1, 0.92, f.r + (mist - 0.5) * 0.22 * f.r), lit = smoothstep(0.08, 0.94, f.g);
  float gray = dot(c, vec3(0.3, 0.59, 0.11));
  vec3 memory = mix(vec3(gray), c, 0.3) * vec3(0.48, 0.49, 0.62) + vec3(0.010, 0.008, 0.022) + mist * mist * vec3(0.045, 0.045, 0.07);
  vec3 dark = vec3(0.036, 0.024, 0.044) + mist * mist * vec3(0.085, 0.066, 0.108);
  float rim = seen * (1.0 - seen) * 4.0;
  c = mix(memory, c, lit);
  c = mix(dark, c, seen) + rim * mist * vec3(0.075, 0.062, 0.085) * (1.0 - lit * 0.6);
  finalColor = vec4(clamp(c, 0.0, 1.0), 1.0);
}`
  noise.source.addressMode = 'repeat'
  const view = new UniformGroup({ uCam: { value: new Float32Array(4), type: 'vec4<f32>' }, uGrid: { value: new Float32Array(4), type: 'vec4<f32>' }, uTime: { value: 0, type: 'f32' } })
  const filter = new Filter({ glProgram: GlProgram.from({ vertex: defaultFilterVert, fragment }), resources: { view, uFog: fog, uNoise: noise.source }, resolution: 'inherit' })
  return { filter, view, setFog: (s: BufferImageSource) => { filter.resources.uFog = s } }
}
