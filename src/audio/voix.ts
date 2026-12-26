// Recorded voices: one small file per line, fetched when it is needed. A line without a recording is simply silent, the text is always on screen.
import INDEX from './voix.json' with { type: 'json' }
/** Name of the recording of a line: it changes with the text, so that a rewritten line never speaks its old words. tools/voix.py computes the same. */
export function voiceKey(who: string, text: string): string { let h = 0x811c9dc5; for (const b of new TextEncoder().encode(`${who}|${text}`)) { h ^= b; h = Math.imul(h, 0x01000193) } return (h >>> 0).toString(36) }
/** Seconds of the recording, 0 when there is none. */
export const voiceTime = (who: string, text: string): number => (INDEX as Record<string, number>)[voiceKey(who, text)] ?? 0

const KEEP = 90 // recordings kept in memory
interface Voice { src: AudioBufferSourceNode; gain: GainNode; end: number }
export class Speech {
  private readonly c: AudioContext; private readonly out: AudioNode; private readonly hush: (on: boolean) => void
  private store = new Map<string, Promise<AudioBuffer | null>>(); private story: Voice | null = null; private unit: Voice | null = null; private turn = 0; private call = 0
  /** `hush` is told when a character of the story starts and stops speaking, to lower the music. */
  constructor(c: AudioContext, out: AudioNode, hush: (on: boolean) => void) { this.c = c; this.out = out; this.hush = hush }
  /** Fetches a line ahead of time. */
  warm(who: string, text: string) { if (voiceTime(who, text)) void this.load(voiceKey(who, text)) }
  /** A character of the story: cuts off whoever spoke. */
  say(who: string, text: string) {
    this.stop(); if (!voiceTime(who, text)) return; const n = ++this.turn
    void this.load(voiceKey(who, text)).then(b => { if (!b || n !== this.turn) return; this.cut(this.unit); this.unit = null; const v = this.start(b, 1); this.story = v; this.hush(true); v.src.onended = () => { v.gain.disconnect(); if (this.story === v) { this.story = null; this.hush(false) } } })
  }
  /** A unit, or the side bar: never over the story, and a new one takes the place of the last. */
  bark(who: string, text: string) {
    if (this.story || !voiceTime(who, text)) return; const n = ++this.call, asked = this.c.currentTime
    void this.load(voiceKey(who, text)).then(b => { if (!b || n !== this.call || this.story || this.c.currentTime - asked > 0.6) return; this.cut(this.unit); const v = this.start(b, 0.9); this.unit = v; v.src.onended = () => { v.gain.disconnect(); if (this.unit === v) this.unit = null } })
  }
  get busy() { return !!this.story || (!!this.unit && this.unit.end > this.c.currentTime) }
  stop() { this.turn++; if (this.story) { this.cut(this.story); this.story = null; this.hush(false) } }
  private cut(v: Voice | null) { if (!v) return; const t = this.c.currentTime; v.gain.gain.setTargetAtTime(0, t, 0.025); v.src.stop(t + 0.15) }
  private start(b: AudioBuffer, k: number): Voice { const src = this.c.createBufferSource(), gain = this.c.createGain(); src.buffer = b; gain.gain.value = k; src.connect(gain).connect(this.out); src.start(); return { src, gain, end: this.c.currentTime + b.duration } }
  private load(key: string) {
    const had = this.store.get(key); if (had) { this.store.delete(key); this.store.set(key, had); return had }
    const p = fetch(`audio/voix/${key}.m4a`).then(f => { if (!f.ok) throw new Error(String(f.status)); return f.arrayBuffer() }).then(a => this.c.decodeAudioData(a)).catch(() => { this.store.delete(key); return null })
    this.store.set(key, p); if (this.store.size > KEEP) this.store.delete(this.store.keys().next().value!); return p
  }
}
