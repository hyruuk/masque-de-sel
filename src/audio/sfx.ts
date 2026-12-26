// Recipes for every short sound. Each is rendered once into a buffer by an OfflineAudioContext (off the main thread),
// so a crowded battle only plays buffers back. Nothing is recorded or downloaded.
type Out = AudioNode
interface N { t?: number; a?: number; d: number; f: number; f2?: number; q?: number; type?: BiquadFilterType; g?: number; out?: Out }
interface T { t?: number; a?: number; d: number; f: number; f2?: number; fd?: number; type?: OscillatorType; g?: number; lp?: number; vib?: number; hold?: number; out?: Out }
export class Kit {
  readonly c: OfflineAudioContext; readonly r: () => number; private hiss: AudioBuffer
  constructor(c: OfflineAudioContext, r: () => number, hiss: AudioBuffer) { this.c = c; this.r = r; this.hiss = hiss }
  rnd(a: number, b: number) { return a + (b - a) * this.r() }
  private env(t: number, a: number, d: number, g: number, out?: Out, hold = 0) { const e = this.c.createGain(); e.gain.setValueAtTime(0, 0); e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(g, t + a); e.gain.setValueAtTime(g, t + a + hold); e.gain.exponentialRampToValueAtTime(g * 0.001, t + a + hold + d); e.gain.linearRampToValueAtTime(0, t + a + hold + d + 0.005); e.connect(out ?? this.c.destination); return e }
  /** Filtered noise burst, filter gliding from f to f2. The narrower the band, the more it is raised, so g compares with a tone's. */
  noise({ t = 0, a = 0.002, d, f, f2 = f, q = 0.7, type = 'bandpass', g = 1, out }: N) {
    const s = this.c.createBufferSource(), b = this.c.createBiquadFilter(); s.buffer = this.hiss; s.loop = true; b.type = type; b.Q.value = q
    b.frequency.setValueAtTime(f, t); b.frequency.exponentialRampToValueAtTime(f2, t + a + d); s.connect(b).connect(this.env(t, a, d, g * Math.min(4, 0.9 * Math.sqrt(11000 / (type === 'bandpass' ? f / q : f))), out)); s.start(t, this.r() * 1.5); s.stop(t + a + d + 0.01)
  }
  tone({ t = 0, a = 0.002, d, f, f2 = f, fd = d, type = 'sine', g = 1, lp, vib, hold = 0, out }: T) {
    const o = this.c.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f2, t + a + fd)
    let e: AudioNode = this.env(t, a, d, g, out, hold); if (lp) { const b = this.c.createBiquadFilter(); b.type = 'lowpass'; b.frequency.value = lp; b.Q.value = 0.5; b.connect(e); e = b }
    if (vib) { const l = this.c.createOscillator(), m = this.c.createGain(); l.frequency.value = 5.2; m.gain.value = vib; l.connect(m).connect(o.detune); l.start(t); l.stop(t + a + hold + d) }
    o.connect(e); o.start(t); o.stop(t + a + hold + d + 0.01)
  }
  /** A struck object: sine modes, the high ones dying first. */
  modes(f: number, ratios: number[], d: number, g: number, t = 0, out?: Out) { ratios.forEach((k, i) => this.tone({ t, a: 0.001, d: d / (1 + i * 0.45), f: f * k * this.rnd(0.995, 1.005), g: g / (1 + i * 0.6), out })) }
  /** Soft saturation: weight without peaks. */
  drive(k: number, lp = 9000, out?: Out) { const w = this.c.createWaveShaper(), b = this.c.createBiquadFilter(), x = new Float32Array(1025); for (let i = 0; i < 1025; i++) x[i] = Math.tanh(k * (i / 512 - 1)) / Math.tanh(k); w.curve = x; b.type = 'lowpass'; b.frequency.value = lp; b.Q.value = 0.5; w.connect(b).connect(out ?? this.c.destination); return w }
  many(n: number, t0: number, t1: number, fn: (t: number, i: number) => void) { for (let i = 0; i < n; i++) fn(this.rnd(t0, t1), i) }
}
const METAL = [1, 1.51, 2.32, 2.97, 4.13, 5.4], WOOD = [1, 2.41, 3.9], BELL = [0.5, 1, 1.19, 1.5, 2, 2.67, 3.01, 4.2]
/** sec: length. n: variants. db: loudness target (loudest 100 ms). prio: who survives when voices run out. cool: s between two starts. max: at once. send: reverb. */
export interface Spec { sec: number; n: number; db: number; prio: number; cool: number; max: number; send: number; make: (k: Kit, v: number) => void }
const S = (sec: number, n: number, db: number, prio: number, cool: number, max: number, send: number, make: Spec['make']): Spec => ({ sec, n, db, prio, cool, max, send, make })

const boom = (k: Kit, size: number, out: Out, t = 0) => { k.tone({ t, d: 0.3 * size + 0.12, f: 260 / size, f2: 46, fd: 0.13 * size, g: 0.75, out }); k.noise({ t, d: 0.34 * size, f: 2600 / size, f2: 170, type: 'lowpass', g: 0.75, out }); k.noise({ t, d: 0.2 * size, f: 900 / size, f2: 380 / size, q: 0.8, g: 0.5, out }) }
const debris = (k: Kit, n: number, t0: number, t1: number, g: number, f = 700) => k.many(n, t0, t1, t => { const e = 1 - (t - t0) / (t1 - t0 + 0.2); k.noise({ t, d: k.rnd(0.03, 0.09), f: f * k.rnd(0.5, 1.8), q: 5, g: g * e * k.rnd(0.4, 1) }) })

export const SOUNDS: Record<string, Spec> = {
  // Shots
  tromblon: S(0.7, 4, -13, 3, 0.045, 5, 0.18, k => { const o = k.drive(2.5, 5200); k.noise({ d: 0.05, f: 2100, q: 0.5, g: 0.9, out: o }); k.noise({ t: 0.004, d: 0.22, f: 1100, f2: 260, q: 0.6, g: 0.8, out: o }); k.tone({ d: 0.13, f: 190, f2: 62, g: 0.9, out: o }); k.many(7, 0.01, 0.09, t => k.noise({ t, d: 0.018, f: k.rnd(1200, 2300), q: 4, g: 0.35 })) }),
  petit: S(0.4, 3, -15.5, 2, 0.05, 4, 0.12, k => { const o = k.drive(2, 4800); k.noise({ d: 0.1, f: 1500, f2: 420, q: 0.7, g: 0.8, out: o }); k.tone({ d: 0.07, f: 240, f2: 90, g: 0.7, out: o }) }),
  harpon: S(0.7, 3, -19, 4, 0.06, 4, 0.16, k => { k.modes(168, WOOD, 0.14, 0.9); k.tone({ d: 0.3, f: 330, f2: 210, type: 'triangle', g: 0.35, vib: 60 }); k.noise({ t: 0.02, a: 0.03, d: 0.38, f: 700, f2: 2000, q: 2.5, g: 0.4 }); k.modes(610, METAL, 0.3, 0.16, 0.01) }),
  fusil: S(1.1, 2, -11.5, 5, 0.08, 3, 0.35, k => { const o = k.drive(3, 6500); k.noise({ a: 0.0008, d: 0.045, f: 2400, q: 0.4, g: 1, out: o }); k.tone({ d: 0.09, f: 260, f2: 70, g: 0.8, out: o }); k.noise({ t: 0.03, d: 0.75, f: 900, f2: 200, q: 0.5, g: 0.2 }) }),
  canon: S(1.7, 3, -10.5, 6, 0.07, 4, 0.3, k => { const o = k.drive(3, 6000); k.noise({ a: 0.001, d: 0.04, f: 1800, q: 0.5, g: 0.8, out: o }); boom(k, 1.25, o); k.modes(92, METAL, 0.7, 0.3, 0.02); k.noise({ t: 0.08, a: 0.05, d: 1.3, f: 420, f2: 90, type: 'lowpass', g: 0.35 }) }),
  tour: S(1.4, 2, -12, 6, 0.08, 4, 0.35, k => { const o = k.drive(2.5, 6500); boom(k, 0.85, o); k.noise({ d: 0.06, f: 1700, g: 0.7, out: o }); k.modes(392, [1, 1.5, 2.02, 3.01], 1.1, 0.24, 0.005) }),
  mortier: S(2.6, 2, -9.5, 7, 0.12, 3, 0.4, k => { const o = k.drive(2.2, 3800); k.tone({ d: 0.8, f: 118, f2: 31, fd: 0.35, g: 1, out: o }); k.noise({ a: 0.004, d: 0.4, f: 800, f2: 90, type: 'lowpass', g: 0.9, out: o }); k.modes(70, METAL, 0.9, 0.3); k.tone({ t: 0.25, a: 0.5, d: 1.5, f: 900, f2: 430, g: 0.05 }); k.noise({ t: 0.1, a: 0.1, d: 2, f: 260, f2: 70, type: 'lowpass', g: 0.35 }) }),
  colosse: S(3, 2, -8.5, 8, 0.15, 2, 0.45, k => { const o = k.drive(3.5, 4500); for (const t of [0, 0.075]) boom(k, 1.7, o, t); k.noise({ a: 0.001, d: 0.07, f: 1400, g: 0.7, out: o }); k.modes(55, METAL, 1.6, 0.4, 0.03); k.noise({ t: 0.12, a: 0.1, d: 2.5, f: 380, f2: 60, type: 'lowpass', g: 0.5 }); k.tone({ t: 0.05, a: 0.1, d: 1.6, f: 49, f2: 43, type: 'sawtooth', lp: 240, g: 0.35 }) }),
  flammes: S(1, 3, -19, 3, 0.16, 4, 0.12, k => { k.noise({ a: 0.08, d: 0.8, f: 520, f2: 300, q: 0.5, g: 0.9 }); k.noise({ a: 0.05, d: 0.6, f: 1500, f2: 800, q: 0.8, g: 0.28 }); k.many(16, 0.05, 0.75, t => k.noise({ t, d: 0.02, f: k.rnd(900, 2400), q: 3, g: 0.3 })) }),
  corne: S(1.6, 2, -15, 6, 0.3, 2, 0.45, k => { for (const [f, g] of [[87, 0.6], [87.8, 0.6], [130.6, 0.35]]) k.tone({ a: 0.05, hold: 0.45, d: 0.7, f: f * 0.94, f2: f, fd: 0.08, type: 'sawtooth', lp: 620, g }); k.noise({ a: 0.05, d: 0.9, f: 420, q: 1.5, g: 0.2 }) }),
  masse: S(0.8, 3, -14, 4, 0.07, 3, 0.2, k => { k.noise({ a: 0.05, d: 0.08, f: 500, f2: 1300, q: 1.5, g: 0.3 }); const t = 0.09, o = k.drive(2, 4000); k.tone({ t, d: 0.2, f: 130, f2: 48, g: 1, out: o }); k.modes(236, METAL, 0.45, 0.4, t); k.many(5, t, t + 0.3, x => k.modes(k.rnd(900, 1500), [1, 1.6], 0.06, 0.12, x)) }),
  sabre: S(1, 3, -14, 6, 0.12, 3, 0.2, k => { k.modes(k.rnd(900, 1300), METAL, 0.3, 0.6); k.noise({ d: 0.05, f: 2600, f2: 1200, q: 0.8, g: 0.6 }) }),
  // Hits, by what is struck
  chair: S(0.35, 4, -21, 1, 0.05, 4, 0.06, k => { k.noise({ d: 0.07, f: 620, f2: 260, q: 1, g: 0.9 }); k.tone({ d: 0.08, f: 150, f2: 70, g: 0.7 }); if (k.r() < 0.6) k.modes(k.rnd(700, 1000), WOOD, 0.03, 0.25, 0.01) }),
  metal: S(0.6, 4, -21, 2, 0.05, 4, 0.14, k => { k.noise({ d: 0.02, f: 1900, g: 0.5 }); k.modes(k.rnd(310, 520), METAL, 0.32, 0.6); k.tone({ d: 0.07, f: 170, f2: 80, g: 0.4 }) }),
  pierre: S(0.6, 4, -20, 2, 0.05, 4, 0.12, k => { k.noise({ d: 0.09, f: 900, f2: 300, q: 0.8, g: 0.9 }); k.tone({ d: 0.09, f: 130, f2: 60, g: 0.6 }); debris(k, 7, 0.03, 0.4, 0.5, 900) }),
  obus: S(1.5, 3, -12.5, 4, 0.07, 4, 0.3, k => { const o = k.drive(2.8, 5500); boom(k, 1, o); k.noise({ t: 0.03, d: 0.9, f: 700, f2: 110, type: 'lowpass', g: 0.35 }); debris(k, 14, 0.1, 1.1, 0.25) }),
  bombe: S(2.8, 2, -8.5, 7, 0.12, 3, 0.4, k => { const o = k.drive(3, 4500); boom(k, 1.7, o); boom(k, 1.2, o, 0.06); debris(k, 26, 0.15, 1.8, 0.3) }),
  // Deaths
  mort: S(0.8, 5, -19, 3, 0.07, 4, 0.16, (k, v) => { const f = [150, 185, 128, 210, 165][v % 5]; for (const [m, g] of [[520, 0.7], [980, 0.35]]) { const b = k.c.createBiquadFilter(); b.type = 'bandpass'; b.frequency.value = m; b.Q.value = 5; b.connect(k.c.destination); k.tone({ a: 0.02, d: 0.28, f, f2: f * 0.6, type: 'sawtooth', g: g * 1.6, out: b }) } k.noise({ t: 0.24, d: 0.1, f: 300, type: 'lowpass', g: 0.8 }); k.many(4, 0.26, 0.55, t => k.modes(k.rnd(600, 1100), WOOD, 0.03, 0.16, t)) }),
  epave: S(1.9, 3, -11, 6, 0.1, 4, 0.32, k => { const o = k.drive(2.5, 5500); boom(k, 1.1, o); k.many(6, 0.02, 0.7, t => k.modes(k.rnd(140, 420), METAL, 0.3, 0.22, t)); k.many(9, 0.05, 1, t => k.noise({ t, d: 0.05, f: k.rnd(400, 1500), q: 6, g: 0.5 })); k.noise({ t: 0.1, d: 1.4, f: 500, f2: 90, type: 'lowpass', g: 0.3 }) }),
  chute: S(3.8, 2, -9.5, 8, 0.4, 2, 0.4, k => { const o = k.drive(2.5, 4500); boom(k, 1.6, o); boom(k, 1.3, o, 0.55); boom(k, 1.8, o, 1.15); k.tone({ a: 0.1, d: 1.2, f: 130, f2: 52, type: 'sawtooth', lp: 420, g: 0.3 }); debris(k, 70, 0.1, 3.2, 0.7, 620); k.many(5, 0.3, 1.8, t => k.modes(k.rnd(80, 200), METAL, 0.7, 0.2, t)); k.noise({ t: 0.3, a: 0.4, d: 2.8, f: 520, f2: 80, type: 'lowpass', g: 0.6 }) }),
  geant: S(4, 1, -9, 9, 1, 1, 0.55, k => { const o = k.drive(3, 4000); [0, 0.4, 0.95, 1.5].forEach((t, i) => boom(k, 1.3 + i * 0.25, o, t)); k.tone({ a: 0.25, hold: 0.4, d: 2.4, f: 98, f2: 41, fd: 2.4, type: 'sawtooth', lp: 480, g: 0.6 }); k.modes(62, METAL, 3, 0.5, 1.5); debris(k, 45, 0.3, 3.2, 0.5, 520) }),
  // Economy and construction
  racle: S(1.1, 3, -25, 1, 0.5, 2, 0.08, k => { k.noise({ a: 0.18, d: 0.7, f: 1100, f2: 700, q: 1.2, g: 0.6 }); k.many(26, 0.05, 0.9, t => k.noise({ t, d: 0.015, f: k.rnd(1200, 2600), q: 6, g: 0.5 })); k.tone({ a: 0.1, d: 0.8, f: 62, f2: 55, type: 'sawtooth', lp: 200, g: 0.4 }) }),
  depot: S(1.1, 3, -21, 3, 0.3, 2, 0.2, k => { k.many(30, 0, 0.6, t => k.noise({ t, d: 0.03, f: k.rnd(1000, 2400), q: 4, g: 0.4 })); k.noise({ a: 0.1, d: 0.6, f: 900, f2: 500, g: 0.4 }); [0.12, 0.2, 0.31].forEach((t, i) => k.modes([587, 698, 880][i], [1, 2.76], 0.35, 0.22, t)) }),
  butin: S(1.4, 1, -18, 6, 0.4, 1, 0.3, k => { k.modes(120, WOOD, 0.2, 0.8); [587, 880, 1175, 1397].forEach((f, i) => k.modes(f, [1, 2.76], 0.5, 0.26, 0.12 + i * 0.09)); k.many(16, 0.1, 0.7, t => k.modes(k.rnd(1200, 2300), [1, 1.5], 0.06, 0.1, t)) }),
  pose: S(1, 2, -16, 6, 0.1, 2, 0.25, k => { k.tone({ d: 0.3, f: 100, f2: 42, g: 1 }); k.modes(105, WOOD, 0.25, 0.6); debris(k, 14, 0.04, 0.6, 0.5); k.modes(330, METAL, 0.3, 0.14, 0.03) }),
  bati: S(1.8, 1, -17, 6, 0.3, 1, 0.35, k => { [0, 0.16, 0.36].forEach(t => { k.modes(262, METAL, 0.2, 0.4, t); k.modes(140, WOOD, 0.1, 0.5, t) }); k.modes(587, BELL, 1.2, 0.35, 0.56); k.modes(440, BELL, 1.1, 0.25, 0.56) }),
  recrue: S(0.8, 2, -20, 5, 0.25, 2, 0.2, k => { [0, 0.09, 0.18].forEach((t, i) => { k.tone({ t, d: 0.09, f: 170 + i * 25, f2: 95, g: 0.8 }); k.noise({ t, d: 0.06, f: 1300, g: 0.35 }) }); k.modes(294, WOOD, 0.14, 0.5, 0.27) }),
  soin: S(0.9, 2, -25, 2, 0.6, 2, 0.35, k => { [440, 523, 659].forEach((f, i) => k.tone({ t: i * 0.09, a: 0.04, d: 0.5, f, g: 0.3 })); k.noise({ a: 0.1, d: 0.4, f: 1300, f2: 1900, q: 3, g: 0.15 }) }),
  phare: S(3, 1, -16, 8, 0.5, 1, 0.5, k => { k.modes(294, BELL, 2.2, 0.6); k.modes(440, BELL, 1.8, 0.35, 0.28); k.tone({ a: 0.3, hold: 0.4, d: 1.4, f: 146.8, type: 'triangle', g: 0.35 }); k.noise({ a: 0.4, d: 1.5, f: 500, f2: 1600, q: 2, g: 0.2 }) }),
  // Alerts
  alarme: S(1.6, 1, -14, 10, 3, 1, 0.3, k => { [0, 0.17, 0.34, 0.62, 0.79, 0.96].forEach(t => { k.modes(698, BELL, 0.5, 0.5, t); k.noise({ t, d: 0.015, f: 2000, g: 0.25 }) }) }),
  panne: S(1.9, 1, -17, 9, 4, 1, 0.3, k => { for (const [f, g] of [[220, 0.4], [261.6, 0.3], [330, 0.25]]) k.tone({ a: 0.02, hold: 0.25, d: 1.2, f, f2: f * 0.42, fd: 1.4, type: 'triangle', g }); k.modes(110, METAL, 0.6, 0.35, 0.9) }),
  pauvre: S(0.7, 1, -19, 8, 2, 1, 0.12, k => { [0, 0.15].forEach((t, i) => { k.modes(i ? 165 : 196, WOOD, 0.16, 0.7, t); k.modes(i ? 740 : 880, [1, 2.76], 0.08, 0.2, t) }) }),
  rejeu: S(6, 1, -11.5, 11, 5, 1, 0.7, k => {
    k.noise({ a: 1.6, d: 0.25, f: 180, f2: 1500, q: 0.9, g: 0.6 }); k.many(60, 0.2, 1.7, t => k.modes(k.rnd(500, 1300), WOOD, 0.03, 0.14 * (0.3 + t), t))
    const o = k.drive(2.5, 2600); boom(k, 1.9, o, 1.75); k.modes(147, BELL, 3.6, 0.6, 1.75)
    for (const [m, q, g] of [[440, 6, 1], [820, 8, 0.6], [2350, 9, 0.12]]) { const b = k.c.createBiquadFilter(); b.type = 'bandpass'; b.frequency.value = m; b.Q.value = q; b.connect(k.c.destination); for (const f of [73.4, 110, 146.8, 155.6, 220]) for (const x of [0.996, 1.005]) k.tone({ t: 1.2, a: 0.9, hold: 0.9, d: 2.6, f: f * x, type: 'sawtooth', g: g * 0.3, vib: 14, out: b }) }
  }),
  gong: S(4, 1, -15, 10, 1, 1, 0.6, k => { k.modes(147, BELL, 3.4, 0.7); k.modes(98, METAL, 2.4, 0.4); k.tone({ d: 0.4, f: 90, f2: 40, g: 0.7 }) }),
  brume: S(5, 1, -17, 7, 4, 1, 0.8, k => { for (const [f, g] of [[73.4, 0.6], [73.9, 0.6], [110, 0.3]]) k.tone({ a: 0.5, hold: 1.6, d: 2.2, f: f * 0.96, f2: f, fd: 0.7, type: 'sawtooth', lp: 330, g }); k.noise({ a: 0.6, d: 3, f: 300, q: 1, g: 0.14 }) }),
  // Interface: dry and small
  'ui-click': S(0.12, 2, -26, 9, 0.03, 2, 0, k => { k.modes(620, WOOD, 0.04, 0.8); k.noise({ d: 0.012, f: 1800, g: 0.3 }) }),
  'ui-select': S(0.2, 3, -25, 9, 0.05, 2, 0.05, k => { k.modes(392, WOOD, 0.07, 0.7); k.modes(587, [1, 2], 0.1, 0.3, 0.02) }),
  'ui-order': S(0.3, 3, -23, 9, 0.05, 2, 0.06, k => { k.tone({ d: 0.09, f: 180, f2: 90, g: 0.8 }); k.modes(294, WOOD, 0.08, 0.6); k.modes(440, WOOD, 0.08, 0.5, 0.07) }),
  'ui-place': S(0.6, 1, -18, 9, 0.1, 1, 0.15, k => { k.tone({ d: 0.2, f: 120, f2: 48, g: 1 }); k.modes(150, WOOD, 0.18, 0.6); k.modes(420, METAL, 0.2, 0.15, 0.02) }),
  'ui-ready': S(1.4, 1, -18, 10, 0.4, 1, 0.25, k => { k.modes(587, BELL, 0.9, 0.5); k.modes(880, BELL, 0.9, 0.4, 0.16) }),
  'ui-error': S(0.35, 1, -21, 9, 0.15, 1, 0.03, k => { k.tone({ d: 0.12, f: 156, type: 'square', lp: 700, g: 0.5 }); k.tone({ t: 0.12, d: 0.16, f: 110, type: 'square', lp: 600, g: 0.5 }) }),
}
/** Struck instruments of the score; pitched ones are written at midi 60 and transposed by playback rate. */
export const STRUCK: Record<string, Spec> = {
  cloche: S(5, 1, -14, 0, 0, 0, 0, k => { k.modes(261.6, BELL, 4.4, 0.6); k.noise({ d: 0.01, f: 1500, g: 0.12 }) }),
  os1: S(0.25, 1, -20, 0, 0, 0, 0, k => { k.modes(760, WOOD, 0.06, 0.8); k.noise({ d: 0.012, f: 1600, g: 0.4 }) }),
  os2: S(0.25, 1, -20, 0, 0, 0, 0, k => { k.modes(980, WOOD, 0.045, 0.8); k.modes(700, WOOD, 0.05, 0.3, 0.014) }),
  os3: S(0.3, 1, -20, 0, 0, 0, 0, k => { k.modes(560, WOOD, 0.08, 0.8); k.many(3, 0.01, 0.07, t => k.modes(k.rnd(800, 1300), WOOD, 0.02, 0.25, t)) }),
  tambour: S(0.9, 1, -14, 0, 0, 0, 0, k => { k.tone({ d: 0.5, f: 135, f2: 62, fd: 0.09, g: 1 }); k.tone({ d: 0.22, f: 196, f2: 120, g: 0.35 }); k.noise({ d: 0.09, f: 1500, f2: 450, g: 0.35 }) }),
  coque: S(2.4, 1, -13, 0, 0, 0, 0, k => { k.tone({ d: 1, f: 82, f2: 40, fd: 0.2, g: 1 }); k.modes(73.4, METAL, 1.6, 0.4); k.noise({ d: 0.35, f: 900, f2: 160, type: 'lowpass', g: 0.4 }) }),
  chaine: S(1.4, 1, -22, 0, 0, 0, 0, k => k.many(26, 0, 1, t => k.modes(k.rnd(900, 2100), [1, 1.47, 2.09], 0.07, 0.3 * (1 - t * 0.6), t))),
  enclume: S(1.2, 1, -18, 0, 0, 0, 0, k => { k.modes(294, METAL, 0.8, 0.7); k.noise({ d: 0.02, f: 1700, g: 0.3 }) }),
  houle: S(3.4, 1, -20, 0, 0, 0, 0, k => { k.noise({ a: 1.4, d: 0.7, f: 260, f2: 1400, q: 0.8, g: 0.8 }); k.many(20, 0.5, 1.5, t => k.modes(k.rnd(300, 900), METAL, 0.4, 0.04 * t, t)) }),
  brume: S(5, 1, -18, 0, 0, 0, 0, k => SOUNDS.brume.make(k, 0)),
  stac: S(0.5, 1, -16, 0, 0, 0, 0, k => { for (const [x, g] of [[0.997, 0.5], [1.004, 0.5]]) k.tone({ a: 0.006, d: 0.3, f: 130.8 * x, type: 'sawtooth', lp: 1700, g }); k.noise({ d: 0.03, f: 1600, q: 1.5, g: 0.2 }); k.tone({ d: 0.25, f: 130.8, g: 0.4 }) }),
}
