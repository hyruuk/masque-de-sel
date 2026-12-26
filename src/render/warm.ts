import { DefaultShader, getMaxTexturesPerBatch, GlProgram, type WebGLRenderer } from 'pixi.js'

const made = new Set<GlProgram>()
/** GlProgram.from, remembered: see warm. */
export function program(o: Parameters<typeof GlProgram.from>[0]): GlProgram { const p = GlProgram.from(o); made.add(p); return p }
/** Lets the graphics driver compile the shaders on its own threads while sprites are on their way. Then Pixi makes its own of each, one at a time. Otherwise the first picture takes most of a second. */
export async function warm(renderer: WebGLRenderer) {
  const { gl } = renderer, own = renderer.shader as unknown as { _getProgramData(p: GlProgram): unknown }
  const later = gl.getExtension('KHR_parallel_shader_compile') as { COMPLETION_STATUS_KHR: number } | null; if (!later) return
  made.add(new DefaultShader(getMaxTexturesPerBatch()).glProgram) // Pixi's own, for plain sprites
  const l = [...made].map(p => { const g = gl.createProgram()!; for (const [kind, text] of [[gl.VERTEX_SHADER, p.vertex], [gl.FRAGMENT_SHADER, p.fragment]] as const) { const s = gl.createShader(kind)!; gl.shaderSource(s, text!); gl.compileShader(s); gl.attachShader(g, s) } gl.linkProgram(g); return g })
  for (let n = 0; n < 150 && l.some(g => !gl.getProgramParameter(g, later.COMPLETION_STATUS_KHR)); n++) await new Promise(r => setTimeout(r, 20))
  for (const p of made) { own._getProgramData(p); await new Promise(r => setTimeout(r)) }
}
