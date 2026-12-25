// The written music, without any sound: harmony, theme, orchestration. Pure and seeded, so tools/audio.mjs can check it in Node.
// Metre: 12/8 whose fourth bar loses one eighth (11/8). That missing step is the wooden leg of the whole score.
export type MusicState = 'titre' | 'calme' | 'tension' | 'bataille' | 'victoire' | 'defaite' | 'briefing'
export const STATES: MusicState[] = ['titre', 'briefing', 'calme', 'tension', 'bataille', 'victoire', 'defaite']
export const LAYERS = ['drone', 'chien', 'cordes', 'orgue', 'choeur', 'vielle', 'cuivre', 'ostinato', 'cloche', 'os', 'tambour', 'metal'] as const
export type Layer = typeof LAYERS[number]
/** t and d in eighths from the start of the bar, p = midi pitch, v = 0..1, k = percussion sample. tie: prolongs a held note of the same pitch. */
export interface Note { t: number; d: number; layer: Layer; p: number; v: number; tie?: boolean; k?: string }
export interface Chord { name: string; root: number; bass: number; third: number; pcs: number[] }
export interface PlanBar { section: number; bar: number; n: number; center: number; theme: boolean; chords: { at: number; c: Chord; v: number[] }[] }
export type Family = 'titre' | 'partie' | 'victoire' | 'defaite'
export const FAMILY: Record<MusicState, Family> = { titre: 'titre', briefing: 'partie', calme: 'partie', tension: 'partie', bataille: 'partie', victoire: 'victoire', defaite: 'defaite' }
/** Dotted quarters per minute. Every state of a match shares one tempo, so layers can cross-fade. */
export const TEMPO: Record<Family, number> = { titre: 72, partie: 84, victoire: 84, defaite: 60 }
export const BARS = 8

export type Rng = () => number
export const rng = (seed: number): Rng => () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
const hash = (...n: number[]) => n.reduce((h, x) => Math.imul(h ^ (x + 0x9E37), 0x01000193) ^ (h >>> 13), 0x811C9DC5) >>> 0
const mod = (a: number, b = 12) => ((a % b) + b) % b
const pick = <T>(r: Rng, a: readonly T[]): T => a[Math.floor(r() * a.length)]

const PC: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }
export function chord(name: string, shift = 0): Chord {
  const m = /^([A-G])(b|#)?(m|dim|sus4|5)?(?:\/([A-G])(b|#)?)?$/.exec(name); if (!m) throw new Error('chord ' + name)
  const acc = (s?: string) => (s === 'b' ? -1 : s === '#' ? 1 : 0), root = mod(PC[m[1]] + acc(m[2]) + shift), q = m[3] ?? ''
  const iv = q === 'm' ? [0, 3, 7] : q === 'dim' ? [0, 3, 6] : q === 'sus4' ? [0, 5, 7] : q === '5' ? [0, 7] : [0, 4, 7]
  return { name, root, third: iv.length > 2 ? mod(root + iv[1]) : -1, bass: m[4] ? mod(PC[m[4]] + acc(m[5]) + shift) : root, pcs: iv.map(i => mod(root + i)) }
}

// Written in D. The last bar of a section is replaced by the dominant of the next one.
const FREE = ['Dm Dm Bb Gm Dm Eb Gm A', 'Dm C Bb Am Gm Bb Eb A', 'Dm Gm/D Dm Bb F C Gm A', 'Bb F Gm Dm Eb Bb Gm/Bb A', 'Dm F Gm Bb Dm Eb Cm A', 'Gm Dm/F Eb Dm Gm Bb C A', 'Dm Dm Eb/G Eb Cm Cm/Eb Dm A', 'Dm Am/C Bb F/A Gm Dm/F Eb A']
const THEME = 'Dm Gm Eb A Dm Bb Gm,A Dm'
const GLORY = 'D G/B Bb C D/A Bb C D', GLORY_FREE = ['D G D Bb C G/B Bb C', 'G D/F# Bb F C G Bb C']
const LAMENT = 'Dm Cm Bb Ab Gm Fm Eb A', LAMENT_FREE = ['Dm Eb/G Dm Bb Gm Eb Cm A', 'Gm Dm/F Eb Bb/D Cm Gm/Bb Ab A']
/** The theme, one list of [length in eighths, midi (0 = rest)] per bar: a falling call that keeps stumbling on E flat. */
export const TUNE: [number, number][][] = [
  [[4, 69], [1, 67], [1, 65], [3, 63], [3, 62]],
  [[2, 67], [1, 62], [3, 70], [2, 69], [1, 67], [3, 62]],
  [[2, 70], [1, 69], [3, 67], [3, 63], [2, 65], [1, 67]],
  [[2, 64], [1, 61], [3, 57], [2, 61], [3, 64]],
  [[4, 74], [1, 72], [1, 69], [3, 70], [3, 69]],
  [[2, 65], [1, 70], [3, 74], [2, 72], [1, 70], [3, 65]],
  [[2, 67], [1, 69], [3, 70], [3, 69], [2, 67], [1, 64]],
  [[6, 62], [3, 57], [2, 62]],
]
export const eighths = (bar: number) => (bar % 4 === 3 ? 11 : 12)

/** Four voices, bass first. Smallest movement wins; parallel fifths, octaves, and a doubled leading tone cost. */
export function voice(c: Chord, prev: number[] | null): number[] {
  const at = (lo: number, hi: number, pcs: number[]) => { const o: number[] = []; for (let p = lo; p <= hi; p++) if (pcs.includes(mod(p))) o.push(p); return o }
  const from = prev ?? [40, 57, 62, 67], major = mod(c.third - c.root) === 4
  let best: number[] = [], cost = 1e9
  for (const b of at(36, 50, [c.bass])) for (const t of at(50, 62, c.pcs)) for (const a of at(55, 68, c.pcs)) { if (a <= t || a - t > 12) continue
    for (const s of at(60, 74, c.pcs)) { if (s <= a || s - a > 12) continue
      const v = [b, t, a, s], pcs = v.map(p => mod(p)); if (c.third >= 0 && !pcs.includes(c.third)) continue
      let k = Math.abs(b - from[0]) * 0.6 + Math.abs(b - 41) * 0.3 + Math.abs(s - 67) * 0.15; for (let i = 1; i < 4; i++) k += Math.abs(v[i] - from[i])
      if (!pcs.includes(c.root)) k += 8; if (!pcs.includes(mod(c.root + 7))) k += 2; if (major && pcs.filter(p => p === c.third).length > 1) k += 7
      if (prev) for (let i = 0; i < 4; i++) for (let j = i + 1; j < 4; j++) { const d = mod(v[j] - v[i]); if ((d === 7 || d === 0) && mod(prev[j] - prev[i]) === d && v[i] !== prev[i] && v[j] !== prev[j]) k += 14 }
      if (k < cost) { cost = k; best = v }
    } }
  return best
}

/** Scale around a chord: the chord's own notes replace the default degree they alter. */
export function scale(c: Chord, center: number, dark: boolean): number[] {
  const deg = [0, dark ? 1 : 2, 3, 5, 7, 8, 10], letter = [0, 1, 1, 2, 2, 3, 4, 4, 5, 5, 6, 6]
  if (c.pcs.includes(mod(center + 4))) deg[1] = 2
  for (const p of c.pcs) { const rel = mod(p - center); deg[letter[rel]] = rel }
  return deg.map(d => mod(d + center))
}

const CENTERS = [0, 5, 0, -2, 0, 7, 0, 3] // around D: D G D C D A D F
export class Plan {
  bars: PlanBar[] = []; private last: number[] | null = null
  readonly family: Family; readonly seed: number
  constructor(family: Family, seed: number) { this.family = family; this.seed = seed }
  isTheme(s: number) { return this.family === 'partie' ? s % 4 === 2 : this.family === 'titre' ? [0, 1, 3, 5, 7].includes(s % 8) : s % 3 === 0 }
  center(s: number) { return this.family === 'partie' ? CENTERS[(s + (this.seed % 4) * 2) % 8] : this.family === 'titre' ? (s % 8 === 5 ? 5 : s % 8 === 4 ? 3 : 0) : 0 }
  progression(s: number): string {
    const deck = this.family === 'victoire' ? GLORY_FREE : this.family === 'defaite' ? LAMENT_FREE : FREE
    if (this.isTheme(s)) return this.family === 'victoire' ? GLORY : this.family === 'defaite' ? LAMENT : THEME
    const cycle = Math.floor(s / deck.length), order = shuffle(rng(hash(this.seed, cycle, 7)), deck); return order[s % deck.length]
  }
  at(i: number): PlanBar {
    while (this.bars.length <= i) this.grow()
    return this.bars[i]
  }
  private grow() {
    const s = this.bars.length / BARS, center = this.center(s), names = this.progression(s).split(' '), theme = this.isTheme(s), next = this.center(s + 1)
    names.forEach((bar, b) => {
      const parts = bar.split(','), n = eighths(b)
      const chords = parts.map((name, j) => {
        const c = b === BARS - 1 && this.family === 'partie' && !(theme && next === center) ? chord('A', next) : chord(name, center)
        const v = voice(c, this.last); this.last = v; return { at: j * 6, c, v }
      })
      this.bars.push({ section: s, bar: b, n, center, theme, chords })
    })
  }
}
function shuffle<T>(r: Rng, a: readonly T[]): T[] { const o = [...a]; for (let i = o.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [o[i], o[j]] = [o[j], o[i]] } return o }

/** Which orchestra a state uses in a section. Decks are reshuffled every round and never repeat across the seam. */
const DECKS: Record<MusicState, string[]> = {
  titre: ['seul', 'cordes', 'choeur', 'plein', 'vide', 'orgue', 'marche', 'plein'],
  briefing: ['conseil', 'conseil2', 'conseil3'],
  calme: ['nappe', 'vielle', 'choeur', 'vide', 'violoncelle', 'cloches'],
  tension: ['coeur', 'ostinato', 'essaim', 'chaines'],
  bataille: ['assaut', 'choeur', 'charge', 'os', 'orgue', 'marteau'],
  victoire: ['plein', 'choeur', 'vielle'],
  defaite: ['orgue', 'choeur', 'vide', 'cordes'],
}
export function orchestra(state: MusicState, section: number, seed: number): string {
  const deck = DECKS[state]; if (state === 'titre' || state === 'victoire' || state === 'defaite') return deck[section % deck.length]
  const round = Math.floor(section / deck.length), order = (n: number) => shuffle(rng(hash(seed, n, STATES.indexOf(state), 31)), deck), o = order(round)
  if (round && order(round - 1).at(-1) === o[0]) o.push(o.shift()!)
  return o[section % deck.length]
}

const CELLS = [[2, 1, 3, 2, 1, 3], [3, 3, 2, 1, 3], [4, 1, 1, 3, 3], [6, 2, 1, 3], [2, 1, 2, 1, 6], [3, 2, 1, 6], [5, 1, 6], [9, 2, 1], [3, 1, 1, 1, 6]]
/** One bar of generated melody. Each section owns two motifs (a, b) laid out a a' b a''; strong beats fall on chord notes. */
export function melody(pb: PlanBar, seed: number, lo: number, hi: number): [number, number, number][] {
  const r0 = rng(hash(seed, pb.section, 99)), motif = () => ({ cell: pick(r0, CELLS), steps: Array.from({ length: 6 }, () => pick(r0, [-2, -1, -1, -1, 1, 1, 2, 0])) })
  const m = [motif(), motif(), motif()], pair = Math.floor(pb.bar / 2), use = pb.bar === 7 ? { cell: [6, 3, 3], steps: [-1, -1, 0, 0, 0, 0] } : pb.bar % 2 ? m[1] : pair === 2 ? m[2] : m[0]
  const lift = [0, 1, 3, 0][pair], out: [number, number, number][] = []; let t = 0, p = (lo + hi) / 2 + lift + r0() * 3
  use.cell.forEach((d, i) => {
    if (t >= pb.n) return
    const c = pb.chords.filter(x => x.at <= t).at(-1)!.c, sc = scale(c, mod(pb.center + 2), true), strong = t % 3 === 0
    const step = use.steps[i % 6]; let q = p + step * 2.4; if (q > hi) q = p - 3; if (q < lo) q = p + 3
    // A step that is asked for is taken: without this, snapping to the chord kept repeating the same note.
    const from = (strong ? c.pcs : sc).filter(x => !step || i === 0 || x !== mod(p)); p = near(q, from, lo, hi); out.push([t, Math.min(d, pb.n - t), p]); t += d
  })
  return out
}
function near(q: number, pcs: number[], lo: number, hi: number) { let best = lo, k = 1e9; for (let p = lo; p <= hi; p++) if (pcs.includes(mod(p)) && Math.abs(p - q) < k) { k = Math.abs(p - q); best = p } return best }

/** The theme's bar, fitted to the harmony (major for victory), lightly ornamented from the second hearing on. */
export function tune(pb: PlanBar, seed: number, ornament: number, family: Family): [number, number, number][] {
  const r = rng(hash(seed, pb.section, pb.bar, 5)), out: [number, number, number][] = []; let t = 0
  for (const [d, m] of TUNE[pb.bar]) {
    const c = pb.chords.filter(x => x.at <= t).at(-1)!.c, sc = scale(c, mod(pb.center + 2), family !== 'victoire'), len = Math.min(d, pb.n - t); if (len <= 0) break
    let p = m + pb.center; if (family !== 'partie' && family !== 'titre') p = near(p, t % 3 === 0 && d > 1 ? c.pcs : sc, p - 4, p + 4)
    if (pb.bar === 7 && !c.pcs.includes(mod(p))) p = near(p, c.pcs, p - 4, p + 4) // the cadence may lead to another key
    if (len === 3 && r() < ornament) { const up = near(p + 2, sc.filter(x => x !== mod(p)), p, p + 4); out.push([t, 1, p], [t + 1, 1, up], [t + 2, 1, p]) } else out.push([t, len, p])
    t += d
  }
  return out
}

/** Everything played in one bar of a state. */
export function compose(state: MusicState, plan: Plan, index: number): Note[] {
  const pb = plan.at(index), { n, bar, section } = pb, r = rng(hash(plan.seed, index, STATES.indexOf(state), 3)), o = orchestra(state, section, plan.seed), out: Note[] = [], fam = plan.family
  const add = (layer: Layer, t: number, d: number, p: number, v: number, k?: string, tie = false) => { if (t < n) out.push({ layer, t, d: Math.min(d, n - t), p, v, k, tie }) }
  const c0 = pb.chords[0], open = bar === 0, close = bar === 7, half = bar === 3
  const hold = (layer: Layer, voices: number[], v: number, shift = 0) => pb.chords.forEach((c, j) => { const d = (pb.chords[j + 1]?.at ?? n) - c.at; for (const i of voices) add(layer, c.at, d, c.v[i] + shift, v * (i === 0 ? 1 : 0.8), undefined, true) })
  // Pedal of the hurdy-gurdy: the section's tonic and fifth, moved to the bass note whenever a chord note would rub against them.
  const drone = (v: number, dog = 0) => {
    for (const [j, c] of pb.chords.entries()) {
      const d = (pb.chords[j + 1]?.at ?? n) - c.at, rub = (p: number) => c.c.pcs.some(x => [1, 2, 10, 11].includes(mod(x - p))), ton = mod(pb.center + 2), low = rub(ton) ? c.c.bass : ton, fifth = c.c.pcs.includes(mod(low + 7)) ? mod(low + 7) : low
      add('drone', c.at, d, 36 + mod(low), v, undefined, true); add('drone', c.at, d, 48 + fifth, v * 0.7, undefined, true); if (fifth !== low) add('drone', c.at, d, 48 + low, v * 0.55, undefined, true)
      if (dog) for (const t of [0, 2, 3, 5, 6, 8, 9, 10, 11]) if (t >= c.at && t < c.at + d && (t % 3 === 0 || r() < 0.6)) add('chien', t, 0.6, 60 + mod(low), dog * (t % 6 === 0 ? 1 : t % 3 === 0 ? 0.7 : 0.45))
    }
  }
  const sing = (layer: Layer, v: number, lo: number, ornament = 0.25, rest = false) => {
    const line = pb.theme ? tune(pb, plan.seed, ornament, fam) : melody(pb, plan.seed, 60, 76)
    if (rest && !pb.theme && bar % 4 >= 2) return
    for (const [t, d, p] of line) { let q = p + lo; while (q > 81) q -= 12; while (q < (layer === 'vielle' ? 55 : 43)) q += 12; add(layer, t, d * 0.96, q, v * (t === 0 ? 1 : t % 3 === 0 ? 0.9 : 0.75)) }
  }
  const ost = (hits: number[], v: number, dbl = false) => { for (const t of hits) { const c = pb.chords.filter(x => x.at <= t).at(-1)!, tones = [c.v[0], c.v[0] + 12, c.c.pcs.includes(mod(c.c.bass + 7)) ? c.v[0] + 7 : c.v[0] + 12, c.v[0]]; const p = tones[t % 3 === 0 ? 0 : (t + bar) % 4]; add('ostinato', t, 1, p, v * (t % 3 === 0 ? 1 : 0.68)); if (dbl) add('ostinato', t + 0.5, 0.5, p, v * 0.45) } }
  const os = (hits: number[], v: number, chance = 1) => { for (const t of hits) if (r() < chance) add('os', t, 1, 60 + Math.floor(r() * 5) - 2, v * (t % 3 === 0 ? 1 : 0.6), pick(r, ['os1', 'os2', 'os3'])) }
  const drum = (hits: number[], v: number, k = 'tambour') => { for (const t of hits) add('tambour', t, 2, 60, v * (t === 0 ? 1 : 0.55 + r() * 0.35), k) }
  const bell = (t: number, p: number, v: number) => add('cloche', t, 12, p, v, 'cloche')
  const all = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11], root = 60 + c0.c.root, top = c0.v[3]
  const fill = (v: number) => { for (let t = 6; t < n; t += r() < 0.4 ? 0.5 : 1) add('tambour', t, 1, 62, v * (0.4 + 0.6 * (t - 5) / 6), 'tambour') }
  const swell = (v: number) => add('metal', n - 6, 6, 60, v, 'houle')

  if (state === 'titre') {
    drone(o === 'vide' ? 0.5 : 0.8, o === 'plein' || o === 'marche' ? 0.8 : o === 'seul' ? 0.35 : 0)
    if (open || (o === 'vide' && bar % 2 === 0)) bell(0, 50 + pb.center, 0.9); if (bar === 4) bell(3, 57 + pb.center, 0.45)
    if (index === 0) add('metal', 0, 12, 60, 0.75, 'brume')
    if (o === 'seul') { sing('vielle', 0.8, 0, 0); if (bar >= 4) hold('cordes', [0, 1], 0.5) }
    if (o === 'cordes') { sing('vielle', 0.75, 0, 0.15); hold('cordes', [0, 1, 2, 3], 0.75); drum([0], 0.4) }
    if (o === 'choeur') { hold('choeur', [1, 2, 3], 0.9); hold('orgue', [0], 0.6); if (bar % 2) os([6, 8, 9], 0.4) }
    if (o === 'orgue') { hold('orgue', [0, 1, 2, 3], 0.7); sing('cuivre', 0.55, -12, 0); drum([0, 6], 0.5) }
    if (o === 'vide') { hold('cordes', [0], 0.6); sing('cuivre', 0.4, -12, 0, true); os([0, 5, 6], 0.35, 0.6) }
    if (o === 'marche') { os([0, 2, 3, 5, 6, 8, 9, 11], 0.6); drum([0, 6], 0.7); ost([0, 3, 5, 6, 9, 11], 0.6); hold('choeur', [1, 2], 0.6); if (close) fill(0.8) }
    if (o === 'plein') { sing('vielle', 0.8, 0, 0.35); sing('cuivre', 0.5, -12, 0); hold('cordes', [0, 1, 2], 0.7); hold('choeur', [1, 2, 3], 0.7); hold('orgue', [0], 0.6); drum([0, 5, 6, 9], 0.8); os([0, 2, 3, 6, 8, 9], 0.5); if (half || close) fill(0.8) }
  }
  if (state === 'briefing') {
    drone(0.55); os([0, 3, 6, 9], 0.32); if (open) bell(0, 50 + pb.center, 0.5)
    if (o === 'conseil') { hold('orgue', [0, 1, 2], 0.6); if (bar % 4 < 2) sing('cordes', 0.6, -12, 0, false) }
    if (o === 'conseil2') { hold('cordes', [0, 1, 2], 0.7); if (bar % 4 === 1) bell(6, root, 0.3); if (bar % 4 >= 2) sing('vielle', 0.4, -12, 0, false) }
    if (o === 'conseil3') { hold('choeur', [1, 2, 3], 0.55); hold('orgue', [0], 0.6); drum([0, 1], 0.35) }
  }
  if (state === 'calme') {
    if (o !== 'choeur') drone(o === 'vide' ? 0.7 : 0.5, o === 'vielle' ? 0.3 : 0)
    if (o === 'nappe') { hold('cordes', [0, 1, 2, 3], 0.7); os([0, 8, 9], 0.4, 0.7); if (bar % 4 === 1) bell(6, root, 0.35) }
    if (o === 'vielle') { sing('vielle', 0.6, 0, 0.2, true); hold('cordes', [0, 1], 0.5); os([0, 5, 6], 0.3, 0.6) }
    if (o === 'choeur') { hold('choeur', [1, 2, 3], 0.8); hold('cordes', [0], 0.7); if (open || bar === 4) bell(0, 50 + pb.center, 0.5) }
    if (o === 'vide') { if (bar % 4 === 1) add('metal', 3, 9, 60 + pb.center, 0.5, 'brume'); if (bar % 2 === 0) add('metal', 7, 4, 60, 0.4, 'chaine'); hold('cordes', [0], 0.45); if (pb.theme) sing('cuivre', 0.35, -12, 0) }
    if (o === 'violoncelle') { sing('cordes', 0.7, -12, 0.1, true); hold('orgue', [1, 2], 0.4); drum([0], 0.3); os([3, 9], 0.25, 0.5) }
    if (o === 'cloches') { const arp = [0, 3, 6, 9]; arp.forEach((t, i) => { if (r() < 0.6) bell(t, c0.v[1 + (i + bar) % 3], 0.3) }); hold('cordes', [0, 1, 2], 0.55) }
  }
  if (state === 'calme' && pb.theme && bar < 4 && ['nappe', 'choeur', 'cloches'].includes(o)) sing('vielle', 0.42, 0, 0)
  if (state === 'tension') {
    drone(0.65, o === 'chaines' ? 0.7 : 0.3); drum([0, 1], 0.6); if (bar % 2) drum([6, 7], 0.4)
    if (half || close) { swell(0.6); add('cuivre', 0, n - 1, c0.v[0] + 12, 0.6) }
    if (o === 'coeur') { hold('cordes', [0, 1, 2, 3], 0.6); os([2, 5, 8, 11], 0.4) }
    if (o === 'ostinato') { ost([0, 1, 3, 4, 6, 8, 10], 0.7); hold('choeur', [2, 3], 0.5) }
    if (o === 'essaim') { hold('choeur', [1, 2, 3], 0.75); ost([0, 3, 6, 9], 0.6); os(all, 0.35, 0.7) }
    if (o === 'chaines') { ost([0, 2, 3, 5, 6, 8, 9, 11], 0.6); if (bar % 2 === 0) add('metal', 6, 4, 60, 0.6, 'chaine'); hold('orgue', [0, 1], 0.5) }
    if (pb.theme && (bar === 0 || bar === 4)) sing('cuivre', 0.55, -12, 0)
  }
  if (state === 'bataille') {
    const beat = pick(rng(hash(plan.seed, section, 77)), [[0, 3, 5, 6, 9, 11], [0, 3, 6, 8, 10], [0, 2, 3, 6, 8, 9]])
    drum(beat, 0.95); if (bar % 2 === 0) drum([0], 0.8, 'coque'); if (bar % 2 && bar !== 7) drum([6], 0.5, 'coque'); if (half || close) { fill(0.9); swell(0.7) }
    if (open) bell(0, 50 + pb.center, 0.7); if (o !== 'os') drone(0.55, 0.5)
    if (o === 'assaut') { ost(all, 0.8, bar % 4 === 2); hold('cordes', [1, 2, 3], 0.7); sing('cuivre', 0.65, -12, 0, true); os([0, 3, 6, 9], 0.5) }
    if (o === 'choeur') { ost([0, 1, 3, 4, 6, 7, 9, 10], 0.75); hold('choeur', [1, 2, 3], 0.95); os([2, 5, 8, 11], 0.6); if (pb.theme) sing('cuivre', 0.6, -12, 0) }
    if (o === 'charge') { ost(all, 0.75); sing('vielle', 0.75, 0, 0.4); hold('cordes', [0, 1, 2], 0.7); for (const t of [0, 6]) add('cuivre', t, 2, c0.v[0] + 12, 0.6) }
    if (o === 'os') { os(all, 0.85); os([0.5, 4.5, 7.5], 0.5, 0.6); drum([1, 4, 7, 10], 0.35); hold('orgue', [0], 0.7); if (bar % 2) add('metal', 6, 4, 60, 0.7, 'chaine'); if (bar >= 4) for (const t of beat) add('choeur', t, 0.8, top, 0.8) }
    if (o === 'orgue') { for (const c of pb.chords) for (const t of beat) if (t >= c.at && (pb.chords.length === 1 || t < c.at + 6)) for (const i of [1, 2, 3]) add('orgue', t, 1.4, c.v[i], 0.75); hold('orgue', [0], 0.7); ost([0, 2, 3, 5, 6, 8, 9, 11], 0.7); if (pb.theme) sing('vielle', 0.7, 0, 0.2) }
    if (o === 'marteau') { ost([0, 3, 4, 6, 9, 10], 0.85, true); for (const t of [0, 3, 6, 8]) add('cuivre', t, 1.8, c0.v[0] + 12, 0.65); hold('choeur', [2, 3], 0.7); add('metal', 9, 3, 60, 0.6, 'enclume'); sing('vielle', 0.6, 0, 0.3, true) }
  }
  if (state === 'victoire') {
    drone(0.7, 0.7); if (open || bar === 4) bell(0, 62, 0.8); if (o !== 'vielle') bell(6, 50 + mod(c0.c.root - 2), 0.4)
    hold('cordes', [0, 1, 2, 3], 0.7); os([0, 2, 3, 6, 8, 9], 0.5)
    if (o === 'plein') { sing('vielle', 0.75, 0, 0.3); sing('cuivre', 0.6, -12, 0); hold('choeur', [1, 2, 3], 0.8); hold('orgue', [0], 0.7); drum([0, 5, 6, 9], 0.8); if (half || close) fill(0.8) }
    if (o === 'choeur') { hold('choeur', [1, 2, 3], 0.9); drum([0, 6], 0.5) }
    if (o === 'vielle') { sing('vielle', 0.7, 0, 0.3); drum([0, 5, 6], 0.5) }
  }
  if (state === 'defaite') {
    if (bar % 2 === 0) bell(0, 50, open ? 0.9 : 0.5)
    if (o === 'orgue') { hold('orgue', [0, 1, 2, 3], 0.8); hold('choeur', [2, 3], 0.4); if (bar >= 2) sing('vielle', 0.45, 0, 0) }
    if (o === 'choeur') { hold('choeur', [1, 2, 3], 0.8); hold('cordes', [0], 0.7); drum([0, 1], 0.35) }
    if (o === 'cordes') { hold('cordes', [0, 1, 2, 3], 0.7); hold('orgue', [0], 0.5); sing('cuivre', 0.5, -12, 0.2, true) }
    if (o === 'vide') { drone(0.7); hold('cordes', [0, 1, 2], 0.6); if (half) add('metal', 2, 9, 60 + pb.center, 0.5, 'brume') }
  }
  // Breath of the phrase, then the unevenness of hands. Held notes stay on the beat so that ties still meet.
  const arc = [0.88, 0.94, 1, 0.93, 0.95, 1.02, 1.08, 0.95][bar], late = 0.03
  for (const n of out) { n.v = Math.min(1, n.v * arc * (n.tie ? 1 : 0.92 + r() * 0.16)); if (!n.tie && n.t > 0) { n.t += (r() - 0.35) * late; n.d = Math.min(n.d, pb.n - n.t) } }
  return out.sort((a, b) => a.t - b.t)
}
