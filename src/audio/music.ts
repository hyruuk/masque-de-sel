// Plays the written score on a Web Audio graph: one bus per instrument layer, notes held across bars, bar-aligned changes of state.
import { BARS, FAMILY, LAYERS, Plan, TEMPO, compose, type Family, type Layer, type MusicState, type Note } from './score.ts'

const LEVEL: Record<Layer, number> = { drone: 0.085, chien: 0.1, cordes: 0.1, orgue: 0.11, choeur: 0.35, vielle: 0.22, cuivre: 0.2, ostinato: 1, cloche: 0.5, os: 1.1, tambour: 0.95, metal: 0.5 }
const PAN: Record<Layer, number> = { drone: -0.1, chien: 0.2, cordes: -0.25, orgue: 0.15, choeur: 0, vielle: 0.22, cuivre: -0.3, ostinato: 0.12, cloche: 0.35, os: -0.4, tambour: 0, metal: 0.45 }
const SEND: Record<Layer, number> = { drone: 0.12, chien: 0.15, cordes: 0.3, orgue: 0.45, choeur: 0.6, vielle: 0.35, cuivre: 0.4, ostinato: 0.12, cloche: 0.5, os: 0.3, tambour: 0.18, metal: 0.5 }
/** Evens out the loudness of the states, as measured by tools/audio.mjs. */
const TRIM: Record<MusicState, number> = { titre: 1.03, briefing: 1.5, calme: 1.8, tension: 1.3, bataille: 1.03, victoire: 0.8, defaite: 1.08 }
const WIND: Record<MusicState, number> = { titre: 0.05, briefing: 0.02, calme: 0.045, tension: 0.03, bataille: 0.008, victoire: 0.015, defaite: 0.055 }

interface Held { p: number; end: number; gain: GainNode; oscs: OscillatorNode[]; rel: number }
interface Voice { wave: PeriodicWave; att: number; rel: number; spread: number; sub?: number }
/** In a match the music rises at the next bar, but calms down only at the end of a phrase, after 8 bars at least: a lull is not peace. */
const HEAT: Partial<Record<MusicState, number>> = { calme: 1, tension: 2, bataille: 3 }
const hz = (p: number) => 440 * 2 ** ((p - 69) / 12)

export class Music {
  private c: BaseAudioContext; private bank: Map<string, AudioBuffer[]>; private seed: number; private solo?: Layer
  private bus = {} as Record<Layer, GainNode>; private vib: Partial<Record<Layer, GainNode>>; private wind: GainNode
  private voices: Partial<Record<Layer, Voice>>; private held: Partial<Record<Layer, Held[]>> = {}
  private plans: Partial<Record<Family, Plan>> = {}; private at: Partial<Record<Family, number>> = {}
  private state: MusicState | null = null; private next: MusicState | null = null; private barTime = 0; private since = 0
  private queue: { time: number; end: number; n: Note; k: number }[] = []
  readonly log: { time: number; state: MusicState; index: number }[] = []

  constructor(c: BaseAudioContext, bank: Map<string, AudioBuffer[]>, out: AudioNode, reverb: AudioNode, hiss: AudioBuffer, seed: number, solo?: Layer) {
    this.solo = solo; this.c = c; this.bank = bank; this.seed = seed
    const wave = (amps: number[]) => c.createPeriodicWave(new Float32Array(amps.length + 1), new Float32Array([0, ...amps]))
    const saw = (n: number, slope: number, bump = (_: number) => 1) => wave(Array.from({ length: n }, (_, i) => bump(i + 1) / (i + 1) ** slope))
    this.voices = {
      drone: { wave: saw(22, 0.95, i => (i % 2 ? 1 : 0.75) * (i > 5 && i < 11 ? 1.3 : 1)), att: 0.25, rel: 0.4, spread: 5 },
      chien: { wave: saw(20, 0.5), att: 0.008, rel: 0.07, spread: 9 },
      cordes: { wave: saw(20, 1.1), att: 0.16, rel: 0.45, spread: 8 },
      orgue: { wave: wave([1, 0.62, 0.3, 0.36, 0.04, 0.15, 0.02, 0.16, 0, 0.03, 0, 0.05]), att: 0.03, rel: 0.22, spread: 3, sub: 0.32 },
      choeur: { wave: saw(30, 0.85), att: 0.22, rel: 0.5, spread: 13 },
      vielle: { wave: saw(16, 0.8, i => (i === 1 ? 0.7 : i > 2 && i < 7 ? 1.25 : 1)), att: 0.035, rel: 0.12, spread: 4 },
      cuivre: { wave: saw(18, 1.05, i => (i < 6 ? 1.2 : 0.8)), att: 0.07, rel: 0.25, spread: 6 },
    }
    const filter = (type: BiquadFilterType, f: number, q = 0.7, g = 0) => { const b = c.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; b.gain.value = g; return b }
    const lfo = (rate: number, depth: number, to?: AudioParam) => { const o = c.createOscillator(), g = c.createGain(); o.frequency.value = rate; g.gain.value = depth; o.connect(g); if (to) g.connect(to); o.start(); return g }
    // Tone of each layer: mud cut out of the sustained ones, little left above 3 kHz.
    const chain: Partial<Record<Layer, BiquadFilterNode[]>> = {
      drone: [filter('highpass', 60), filter('lowpass', 2300), filter('peaking', 260, 0.9, -5)],
      chien: [filter('highpass', 700), filter('lowpass', 4200)],
      cordes: [filter('highpass', 65), filter('lowpass', 2800), filter('peaking', 280, 0.8, -4), filter('peaking', 1000, 1, 3)],
      orgue: [filter('highpass', 45), filter('lowpass', 4200), filter('peaking', 250, 0.8, -3)],
      vielle: [filter('highpass', 220), filter('peaking', 1150, 1.4, 4), filter('lowpass', 5200)],
      cuivre: [filter('highpass', 90), filter('lowpass', 1900), filter('peaking', 480, 1, 3)],
      ostinato: [filter('highpass', 70), filter('peaking', 300, 0.8, -3)], cloche: [filter('lowpass', 6000)], os: [filter('highpass', 300), filter('lowpass', 7500)],
    }
    for (const l of LAYERS) {
      const input = c.createGain(), level = c.createGain(), pan = c.createStereoPanner(), wet = c.createGain(); level.gain.value = LEVEL[l]; pan.pan.value = PAN[l]; wet.gain.value = SEND[l]
      // The choir is a buzz through three slowly wandering vowels.
      if (l === 'choeur') for (const [f, q, g] of [[480, 5, 1], [860, 6, 0.75], [2700, 7, 0.32]]) { const b = filter('bandpass', f, q), a = c.createGain(); a.gain.value = g; b.frequency.automationRate = 'k-rate'; lfo(0.05 + f / 40000, f * 0.13, b.frequency); input.connect(b).connect(a).connect(level) }
      else { let n: AudioNode = input; for (const f of chain[l] ?? []) n = n.connect(f); n.connect(level) }
      if (l === 'cordes' || l === 'choeur') lfo(l === 'cordes' ? 0.13 : 0.09, LEVEL[l] * 0.22, level.gain) // bows and lungs are never even
      level.connect(pan).connect(out); pan.connect(wet).connect(reverb); this.bus[l] = input
    }
    this.vib = { cordes: lfo(4.7, 7), choeur: lfo(5.1, 11), vielle: lfo(5.6, 9), cuivre: lfo(4.2, 5) }
    const w = c.createBufferSource(), a = filter('bandpass', 420, 0.9), b = filter('lowpass', 1600); this.wind = c.createGain(); this.wind.gain.value = 0; w.buffer = hiss; w.loop = true
    a.frequency.automationRate = 'k-rate'; lfo(0.07, 190, a.frequency); lfo(0.113, 90, a.frequency); w.connect(a).connect(b).connect(this.wind).connect(out); w.start()
  }

  set(s: MusicState) { this.next = s }
  /** Schedules everything that starts before `until`. Called often with a short horizon in the game, in long steps offline. */
  pump(now: number, until: number) {
    if (!this.next) return
    if (this.barTime < now) { this.barTime = now + 0.08; this.queue = this.queue.filter(q => q.time >= now) }
    while (this.barTime < until) this.bar()
    this.queue.sort((a, b) => a.time - b.time)
    while (this.queue.length && this.queue[0].time < until) { const q = this.queue.shift()!; this.play(q.n, q.time, q.end, q.k) }
  }
  private bar() {
    const from = this.state, i0 = this.at.partie ?? 0, cooling = !!from && (HEAT[from] ?? 0) > (HEAT[this.next!] ?? 9), to = cooling && (this.since < 8 || i0 % 4 !== 0) ? from! : this.next!, fam = FAMILY[to], t = this.barTime, eighth = 20 / TEMPO[fam], same = !!from && FAMILY[from] === fam
    const plan = (this.plans[fam] ??= new Plan(fam, this.seed)); let i = this.at[fam] ?? 0
    // Another family starts at the head of its form (a match resumes at a new section); within a match the harmony goes on under the change.
    if (!same) i = fam === 'partie' ? Math.ceil(i / BARS) * BARS : 0
    const n = plan.at(i).n, put = (s: MusicState, g: (x: number) => number) => { for (const e of compose(s, plan, i)) { const k = g(e.t / n) * TRIM[s]; if (k > 0.02) this.queue.push({ time: t + e.t * eighth, end: t + (e.t + e.d) * eighth, n: e, k }) } }
    if (from && from !== to && same) { put(from, x => Math.cos(x * Math.PI / 2)); put(to, x => Math.sin((0.25 + 0.75 * x) * Math.PI / 2)) } else put(to, () => 1)
    if (from !== to) this.wind.gain.setTargetAtTime(WIND[to], t, 1.2)
    this.log.push({ time: t, state: to, index: i }); if (this.log.length > 500) this.log.shift()
    this.since = from === to ? this.since + 1 : 1; this.state = to; this.at[fam] = i + 1; this.barTime = t + n * eighth
  }
  private play(n: Note, t: number, end: number, k: number) {
    if (this.solo && n.layer !== this.solo) return
    const v = n.v * n.v * k, bus = this.bus[n.layer], inst = this.voices[n.layer], c = this.c
    if (!inst) {
      const buf = this.bank.get(n.k ?? 'stac')?.[0]; if (!buf) return
      const s = c.createBufferSource(), g = c.createGain(); s.buffer = buf; s.playbackRate.value = 2 ** ((n.p - (n.layer === 'ostinato' ? 48 : 60)) / 12); g.gain.value = v; s.connect(g).connect(bus); s.start(t); s.onended = () => g.disconnect(); return
    }
    const list = (this.held[n.layer] ??= []); for (let i = list.length - 1; i >= 0; i--) if (list[i].end < t - 0.05) list.splice(i, 1)
    // A common tone between two chords is one long note, not two attacks.
    const old = n.tie ? list.find(h => h.p === n.p && Math.abs(h.end - t) < 0.02) : undefined
    if (old) { old.gain.gain.cancelScheduledValues(old.end - 0.001); old.gain.gain.setTargetAtTime(v, t, 0.15); this.release(old, end); return }
    const g = c.createGain(), oscs: OscillatorNode[] = [], vib = this.vib[n.layer], bend = n.layer === 'vielle' || n.layer === 'cuivre'
    g.gain.value = 0; g.gain.setValueAtTime(0, t); g.gain.setTargetAtTime(v, t, inst.att / 2.5); g.connect(bus)
    const add = (f: number, cents: number, to: AudioNode) => {
      const o = c.createOscillator(); o.setPeriodicWave(inst.wave); o.frequency.value = f; o.detune.value = cents; o.detune.automationRate = 'k-rate'; vib?.connect(o.detune)
      if (bend) { o.frequency.setValueAtTime(f * 0.985, t); o.frequency.exponentialRampToValueAtTime(f, t + 0.06) }
      o.connect(to); o.start(t); oscs.push(o)
    }
    const f = hz(n.p); add(f, -inst.spread, g); add(f, inst.spread, g); if (inst.sub && n.p < 52) { const s = c.createGain(); s.gain.value = inst.sub; s.connect(g); add(f / 2 < 34 ? f : f / 2, 0, s) }
    oscs[0].onended = () => { g.disconnect(); for (const o of oscs) vib?.disconnect(o.detune) }
    const h: Held = { p: n.p, end, gain: g, oscs, rel: inst.rel }; list.push(h); this.release(h, end)
  }
  private release(h: Held, end: number) { h.end = end; h.gain.gain.setTargetAtTime(0, end, h.rel / 4); for (const o of h.oscs) o.stop(end + h.rel * 2) }
}
