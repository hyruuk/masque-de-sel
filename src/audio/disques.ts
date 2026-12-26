// Recorded music: the pieces cut by tools/disques.py, streamed and crossfaded. The synthesised score of music.ts stays as the understudy.
import type { MusicState } from './score.ts'
export type Mood = MusicState | 'mechants'
const SETS: Record<Mood, string[]> = { titre: ['titre'], briefing: ['briefing'], mechants: ['mechants'], calme: ['calme-1', 'calme-2', 'calme-3'], tension: ['tension'], bataille: ['bataille-2', 'bataille-1', 'bataille-3'], victoire: ['victoire'], defaite: ['defaite'] }
/** Seconds to fade a piece in; the old one leaves over the same time. */
const FADE: Record<Mood, number> = { titre: 1.5, briefing: 1.5, mechants: 0.6, calme: 5, tension: 3, bataille: 1.2, victoire: 0.4, defaite: 1.5 }
/** Least time a mood is kept before a calmer one may follow, so that the record is not changed at every skirmish. */
const HOLD: Partial<Record<Mood, number>> = { bataille: 28, tension: 16 }, HEAT: Record<Mood, number> = { titre: 0, briefing: 0, mechants: 0, calme: 1, tension: 2, bataille: 3, victoire: 9, defaite: 9 }
const TAIL = 3 // every piece fades over its last seconds: the next one starts over it
interface Disc { el: HTMLAudioElement; gain: GainNode; mood: Mood; name: string }
export class Records {
  private now: Disc | null = null; private since = 0; private turn: Partial<Record<Mood, number>> = {}; private last = new Map<string, number>(); private wanted: Mood | null = null; private broken = 0
  private readonly c: AudioContext; private readonly out: AudioNode; private readonly failed: () => void
  constructor(c: AudioContext, out: AudioNode, failed: () => void) { this.c = c; this.out = out; this.failed = failed; this.turn.calme = Math.floor(Math.random() * 3) }
  get playing() { return this.now?.name ?? '' }
  set(m: Mood) { this.wanted = m }
  /** Called a few times a second. */
  pump() {
    const m = this.wanted, n = this.now, t = this.c.currentTime; if (!m || this.c.state !== 'running') return
    if (n && n.mood === m) { const e = n.el; if (e.duration && e.duration - e.currentTime < TAIL) { this.last.delete(n.name); this.start(m, 3) } return }
    if (n && HEAT[n.mood] < 9 && HEAT[m] > 0 && HEAT[m] < HEAT[n.mood] && t - this.since < (HOLD[n.mood] ?? 0)) return
    this.start(m, FADE[m])
  }
  private start(mood: Mood, fade: number) {
    const set = SETS[mood], k = (this.turn[mood] ?? 0) % set.length, name = set[k], t = this.c.currentTime, old = this.now; this.turn[mood] = k + (HEAT[mood] === 1 && old?.mood !== mood && this.last.has(name) ? 0 : 1)
    const el = new Audio(`audio/${name}.m4a`); el.preload = 'auto'; const gain = this.c.createGain(); gain.gain.value = 0; this.c.createMediaElementSource(el).connect(gain).connect(this.out)
    const at = this.last.get(name) ?? 0; if (at > 5) el.currentTime = at // a calm piece goes on where the fight interrupted it
    const disc: Disc = { el, gain, mood, name }; el.onerror = () => { if (++this.broken > 2) this.failed() }
    el.play().then(() => { this.broken = 0; gain.gain.setTargetAtTime(1, this.c.currentTime, fade / 3) }, () => { if (this.now === disc) { this.now = null; if (++this.broken > 2) this.failed() } })
    if (old) { this.last.set(old.name, old.el.duration - old.el.currentTime < TAIL + 1 ? 0 : old.el.currentTime); old.gain.gain.cancelScheduledValues(t); old.gain.gain.setTargetAtTime(0, t, fade / 3); setTimeout(() => { old.el.pause(); old.el.removeAttribute('src'); old.gain.disconnect() }, fade * 2000 + 500) }
    this.now = disc; this.since = t
  }
}
