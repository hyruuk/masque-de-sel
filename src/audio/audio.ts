// Sound of the game. createAudio() is safe to call at load: buffers are rendered at once, the speakers open in unlock().
import type { SimEvent } from '../sim/types.ts'
import { DEFS } from '../sim/defs.ts'
import { rng, type Layer } from './score.ts'
import { Music } from './music.ts'
import { Kit, SOUNDS, STRUCK, type Spec } from './sfx.ts'
export type { MusicState } from './score.ts'
export type { Mood } from './disques.ts'
import TAPES from './bruits.json'
import { Records, type Mood } from './disques.ts'
import { Speech } from './voix.ts'
export type UiSound = 'click' | 'select' | 'order' | 'place' | 'ready' | 'error'
export type VolumeKind = 'master' | 'music' | 'sfx' | 'ui' | 'voice'
export interface AudioOptions { seed?: number; context?: OfflineAudioContext; solo?: Layer; tapes?: boolean } // context, solo, tapes: measurements only

const RATE = 44100, MAX_VOICES = 32, AHEAD = 0.7
const SHOTS = new Set(['tromblon', 'petit', 'fusil', 'canon', 'tour', 'mortier', 'colosse', 'obus', 'bombe', 'metal', 'pierre', 'sabre'])
const SHOT: Record<string, string> = { pelerin: 'tromblon', harponneur: 'harpon', veuve: 'fusil', skiff: 'petit', goeland: 'petit', brulesel: 'flammes', carene: 'canon', corne: 'corne', bombarde: 'mortier', penitent: 'sabre', ossuaire: 'colosse', phare: 'tour' }

function makeHiss(c: BaseAudioContext, r: () => number) { const b = c.createBuffer(1, RATE * 3, RATE), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = r() * 2 - 1; return b }
/** The hull of a stranded ship: short wooden reflections, then a dark tail of 2 s. */
function makeRoom(c: BaseAudioContext, r: () => number) {
  const n = Math.floor(RATE * 2), b = c.createBuffer(2, n, RATE)
  for (let ch = 0; ch < 2; ch++) {
    const d = b.getChannelData(ch); let y = 0, z = 0, e = 0
    for (let i = 0; i < n; i++) { const t = i / RATE, k = 0.75 * Math.exp(-t * 1.5) + 0.08; y += k * ((r() * 2 - 1) - y); z += 0.02 * (y - z); d[i] = t < 0.018 ? 0 : (y - z) * Math.exp(-t * 3.2) * Math.min(1, (n - i) / 4000) }
    for (let j = 0; j < 7; j++) d[Math.floor(RATE * (0.019 + 0.011 * j + 0.006 * r()))] += (r() < 0.5 ? -1 : 1) * 0.7 / (j + 1.5)
    for (let i = 0; i < n; i++) e += d[i] * d[i]
    for (let i = 0; i < n; i++) d[i] /= Math.sqrt(e)
  }
  return b
}
/** Brings the loudest 100 ms to the level asked for, and never lets a peak pass -1 dB. */
function level(b: AudioBuffer, db: number) {
  const d = b.getChannelData(0), w = RATE / 10, e = new Float32Array(d.length); let peak = 0, best = 0, sum = 0, low = 0
  for (let i = 0; i < d.length; i++) { low += 0.012 * (d[i] - low); const x = d[i] - low; e[i] = x * x; sum += e[i]; if (i >= w) sum -= e[i - w]; if (sum > best) best = sum; peak = Math.max(peak, Math.abs(d[i])) }
  const k = Math.min(10 ** (db / 20) / Math.sqrt(best / w || 1e-9), 0.89 / (peak || 1)); for (let i = 0; i < d.length; i++) d[i] *= k
}
function bake(name: string, s: Spec, hiss: AudioBuffer): Promise<AudioBuffer[]> {
  return Promise.all(Array.from({ length: s.n }, async (_, v) => {
    const c = new OfflineAudioContext(1, Math.ceil(s.sec * RATE), RATE); let h = v * 977; for (const ch of name) h = Math.imul(h, 31) + ch.charCodeAt(0)
    s.make(new Kit(c, rng(h), hiss), v); const b = await c.startRendering(), d = b.getChannelData(0); for (let i = 1; i <= 400; i++) d[d.length - i] *= i / 400
    level(b, s.db); return b
  }))
}

/** Replaces the quick recipes by the layered effects of tools/bruits.py once they are here; without them the recipes simply stay. */
async function taped(bank: Map<string, AudioBuffer[]>) {
  try {
    const f = await fetch(`audio/bruits.m4a?v=${Object.values(TAPES as unknown as Record<string, [number, number][]>).flat().reduce((h, t) => (h * 31 + Math.round(t[0] * 1e5)) % 1e9, 7)}`) /* the table and the file must be of the same day */; if (!f.ok) return
    const all = await new OfflineAudioContext(1, 1, RATE).decodeAudioData(await f.arrayBuffer()), d = all.getChannelData(0); let k = 0; for (let i = 1; i < RATE * 0.35; i++) if (Math.abs(d[i]) > Math.abs(d[k])) k = i // the lone click before the first sound
    for (const [name, takes] of Object.entries(TAPES as unknown as Record<string, [number, number][]>)) {
      const s = SOUNDS[name]; if (!s) continue
      bank.set('fx-' + name, takes.map(([at, sec]) => { const a = k + Math.round(at * RATE), n = Math.min(Math.round(sec * RATE), d.length - a), b = new AudioBuffer({ length: n, numberOfChannels: 1, sampleRate: RATE }); b.copyToChannel(d.slice(a, a + n), 0); level(b, s.db); return b }))
      await new Promise(r => setTimeout(r)) // one sound at a time, so that no frame is late
    }
  } catch (e) { console.warn('recorded effects unavailable', e) }
}

interface Playing { name: string; at: number; prio: number; end: number; gain: GainNode; src: AudioBufferSourceNode; loud: number }
export function createAudio(opt: AudioOptions = {}) {
  const seed = opt.seed ?? Math.floor(Math.random() * 1e9), r = rng(seed ^ 0x5A17), bank = new Map<string, AudioBuffer[]>(), vol: Record<VolumeKind, number> = { master: 0.8, music: 0.8, sfx: 0.8, ui: 0.8, voice: 0.8 }
  const last = new Map<string, number>(), turn = new Map<string, number>() /* the take heard last: never the same twice in a row */, stats = { played: 0, dropped: 0, stolen: 0, most: 0 }, bus = {} as Record<VolumeKind, GainNode>
  let ctx: BaseAudioContext | null = null, clock = 0, music: Music | null = null, records: Records | null = null, wanted: Mood | null = null, playing: Playing[] = [], breath = 7, drawn = 0, timer: ReturnType<typeof setInterval> | null = null
  let speech: Speech | null = null, under: GainNode, wind: HTMLAudioElement | null = null, room: GainNode, hall: GainNode, duck: GainNode, field: GainNode
  // The score's instruments are rendered first; effects become audible as soon as each one is ready.
  const maker = opt.context ?? new OfflineAudioContext(1, 1, RATE), hiss = makeHiss(maker, rng(4)), hull = makeRoom(maker, rng(12))
  const bakeAll = async (set: Record<string, Spec>, prefix: string) => { const jobs = Object.entries(set), work = async () => { for (let j = jobs.shift(); j; j = jobs.shift()) bank.set(prefix + j[0], await bake(j[0], j[1], hiss)) }; await Promise.all([work(), work(), work(), work()]) }
  const instruments = bakeAll(STRUCK, ''), ready = instruments.then(() => bakeAll(SOUNDS, 'fx-')).then(() => (opt.context && !opt.tapes ? undefined : taped(bank)))
  const curve = (x: number) => x * x * 1.5625 // 0.8 is unity

  function build(c: BaseAudioContext) {
    ctx = c; const g = (to: AudioNode, v = 1) => { const n = c.createGain(); n.gain.value = v; n.connect(to); return n }
    // Limiter: a fast compressor, its automatic make-up gain taken back, then a soft clip that holds the last decibel.
    const clip = c.createWaveShaper(), x = new Float32Array(4097); for (let i = 0; i < x.length; i++) { const v = i / 2048 - 1, a = Math.abs(v); x[i] = Math.sign(v) * (a < 0.75 ? a : 0.75 + 0.2 * Math.tanh((a - 0.75) / 0.2)) }
    clip.curve = x; clip.connect(c.destination)
    const comp = c.createDynamicsCompressor(); comp.threshold.value = -9; comp.knee.value = 8; comp.ratio.value = 5; comp.attack.value = 0.018; comp.release.value = 0.14 /* slow to close: the first 15 ms of a blow must go through */
    const low = c.createBiquadFilter(); low.type = 'highpass'; low.frequency.value = 32; low.connect(comp).connect(g(clip, 0.78))
    bus.master = g(low, curve(vol.master)); under = g(bus.master); duck = g(under); bus.voice = g(bus.master, curve(vol.voice)); if (!opt.context) speech = new Speech(c as AudioContext, g(bus.voice, 1.5), on => { under.gain.setTargetAtTime(on ? 0.5 : 1, c.currentTime, on ? 0.12 : 0.6); field.gain.setTargetAtTime(on ? 0.5 : 1, c.currentTime, on ? 0.12 : 0.6) }); bus.music = g(duck, curve(vol.music)); bus.sfx = g(bus.master, curve(vol.sfx)); field = g(bus.sfx); bus.ui = g(bus.master, curve(vol.ui))
    // One room for everything; music and effects enter it after their own volume.
    const verb = c.createConvolver(); verb.normalize = false; verb.buffer = hull; verb.connect(g(bus.master, 0.5))
    room = c.createGain(); room.gain.value = curve(vol.sfx); room.connect(verb); hall = c.createGain(); hall.gain.value = curve(vol.music); hall.connect(verb)
    const synth = () => { records = null; music = new Music(c, bank, bus.music, hall, hiss, seed, opt.solo); if (wanted) music.set(wanted === 'mechants' ? 'briefing' : wanted) }
    if (opt.context) synth(); else { wind = new Audio('audio/vent.m4a'); wind.loop = true; const breeze = g(bus.sfx, 0.34); (c as AudioContext).createMediaElementSource(wind).connect(breeze); records = new Records(c as AudioContext, bus.music, synth); if (wanted) records.set(wanted) }
  }
  const now = () => (opt.context ? clock : ctx!.currentTime)
  const tick = () => { const t = now(); records?.pump(); music?.pump(t, t + AHEAD) }

  /** Any sound by its name in sfx.ts, e.g. play('racle', pan, 0.5) while a Racleuse digs. False when it was not worth a voice. */
  function play(name: string, pan = 0, gain = 1, ui = false): boolean {
    const s = SOUNDS[name], bufs = bank.get('fx-' + name); if (!s || !bufs || !ctx || (!opt.context && ctx.state !== 'running') || !(gain >= 0.02)) return false
    const t = now(); playing = playing.filter(p => p.end > t); const crowded = playing.length / MAX_VOICES
    // The fuller the field, the longer small sounds wait: a volley stays a volley instead of becoming noise.
    if (t - (last.get(name) ?? -99) < s.cool * (s.prio < 6 ? 1 + 4 * crowded : 1) || playing.filter(p => p.name === name).length >= s.max) { stats.dropped++; return false }
    // Ten strokes a second is what an ear can still tell apart; the great ones are never refused.
    breath = Math.min(7, breath + (t - drawn) * 10); drawn = t; if (!ui && s.prio < 7) { if (breath < (s.prio < 3 ? 4 : s.prio < 4 ? 2 : 1)) { stats.dropped++; return false } breath-- }
    if (playing.length >= MAX_VOICES) {
      const weak = playing.reduce((a, b) => (b.prio + b.loud < a.prio + a.loud ? b : a)); if (weak.prio + weak.loud >= s.prio + gain) { stats.dropped++; return false }
      weak.gain.gain.setTargetAtTime(0, t, 0.006); weak.src.stop(t + 0.05); playing.splice(playing.indexOf(weak), 1); stats.stolen++
    }
    const src = ctx.createBufferSource(), g = ctx.createGain(), p = ctx.createStereoPanner(), send = ctx.createGain(), rate = ui ? 1 : 0.95 + r() * 0.1, loud = Math.min(1, gain)
    const was = turn.get(name) ?? -1; let k = Math.floor(r() * (bufs.length - (was < 0 || bufs.length < 2 ? 0 : 1))); if (was >= 0 && k >= was && bufs.length > 1) k++; turn.set(name, k); src.buffer = bufs[k % bufs.length]; src.playbackRate.value = rate; g.gain.value = loud * (ui || s.prio >= 8 ? 1 : 1 - (s.prio < 3 ? 0.5 : 0.15) * crowded) * (ui ? 1 : 0.88 + r() * 0.2); p.pan.value = Math.max(-0.85, Math.min(0.85, pan || 0))
    send.gain.value = s.send * (0.9 - 0.5 * loud) * (1 - 0.6 * crowded)
    // Far away the crack is lost and only the thud arrives, so that near ones stand out. A new shot also pushes back the tails of the older ones.
    if (loud < 0.7 && !ui) { const far = ctx.createBiquadFilter(); far.type = 'lowpass'; far.frequency.value = 1100 + 9000 * loud * loud; src.connect(far).connect(g) } else src.connect(g)
    if (!ui && s.prio >= 2) for (const o of playing) if (o.prio <= s.prio + 1 && t - o.at > 0.07 && SHOTS.has(o.name)) { o.gain.gain.cancelScheduledValues(t); o.gain.gain.setTargetAtTime(o.loud * 0.28 * loud + o.loud * 0.72 * (1 - loud), t, 0.025) }
    g.connect(p).connect(ui ? bus.ui : field); if (s.send) p.connect(send).connect(room)
    src.onended = () => { g.disconnect(); p.disconnect(); send.disconnect() }; src.start(t)
    last.set(name, t); playing.push({ name, at: t, prio: s.prio, loud, end: t + src.buffer.duration / rate, gain: g, src }); stats.played++; stats.most = Math.max(stats.most, playing.length)
    // Great blows and alerts push the music back for a moment.
    if (s.prio >= 8 && !ui) { duck.gain.cancelScheduledValues(t); duck.gain.setTargetAtTime(1 - (s.prio >= 10 ? 0.5 : 0.35) * loud, t, 0.04); duck.gain.setTargetAtTime(1, t + (name === 'rejeu' ? 3 : 0.9), 0.5) }
    return true
  }

  return {
    /** Resolves when every buffer is rendered. The game need not wait for it. */
    ready, stats, play,
    /** Call from the first click or key. Safe to call again, for instance when the browser has suspended sound. */
    unlock() {
      if (opt.context) { if (!ctx) build(opt.context); return }
      if (typeof AudioContext === 'undefined') return
      if (!ctx) {
        const c = new AudioContext({ sampleRate: RATE, latencyHint: 'interactive' }); build(c); instruments.then(() => { timer ??= setInterval(tick, 120); tick() })
        document.addEventListener('visibilitychange', () => { void (document.hidden ? c.suspend() : c.resume()) })
      }
      const c = ctx as AudioContext; if (c.state !== 'running' && !document.hidden) void c.resume()
    },
    /** Changes at the next bar. Repeating the current state costs nothing, so it may be called every frame. */
    music(state: Mood) { if (state === wanted) return; wanted = state; records?.set(state); if (wind) { if (state === 'calme' || state === 'tension' || state === 'bataille') void wind.play().catch(() => {}); else wind.pause() }; music?.set(state === 'mechants' ? 'briefing' : state) },
    /** The recorded piece now playing, '' when the synthesiser stands in. */
    get piece() { return records?.playing ?? '' },
    /** A simulation event the player may perceive. pan -1..1 across the screen, gain 0..1 with distance. struck: def of the entity a 'hit' lands on (e.id), for the sound of flesh, metal or stone. */
    event(e: SimEvent, pan: number, gain: number, struck = -1) {
      const d = DEFS[e.def], id = d?.id ?? '', skin = DEFS[struck]?.armor ?? 'chair'
      switch (e.kind) {
        case 'shot': play(SHOT[id] ?? 'petit', pan, gain); break
        case 'hit': { const w = d?.weapon; if (w && w.splash >= 50 && id !== 'brulesel') play(w.splash >= 95 ? 'bombe' : 'obus', pan, gain * Math.min(1, 0.55 + w.damage / 220)); else play(skin === 'chair' || skin === 'pierre' ? skin : 'metal', pan, gain); break }
        case 'death': play(d?.kind === 'building' ? 'chute' : id === 'ossuaire' ? 'geant' : d?.armor === 'chair' ? 'mort' : 'epave', pan, gain); break
        case 'boarded': play('sabre', pan, Math.max(0.6, gain)); break
        case 'placed': play('pose', pan, gain); break
        case 'built': play('bati', pan, gain); break
        case 'trained': play('recrue', pan, gain * 0.8); break
        case 'loot': play('butin', pan, gain); break
        case 'relic': play('phare', pan, Math.max(0.5, gain)); break
        case 'deposit': play('depot', pan, gain * 0.8); break
        case 'heal': play('soin', pan, gain); break
        case 'rejeu': play('rejeu', pan * 0.5, Math.max(0.7, gain)); break
        case 'lowpower': play('panne'); break
        case 'nomoney': play('pauvre'); break
        case 'underattack': play('alarme', pan); break
        case 'win': play('gong'); break
      }
    },
    /** A character of the story speaks; '' stops the voice. */
    say(who: string, text: string) { if (!text) speech?.stop(); else if (ctx?.state === 'running') speech?.say(who, text) },
    /** A unit answers, or the side bar announces. */
    bark(who: string, text: string) { if (ctx?.state === 'running') speech?.bark(who, text) },
    warm(who: string, text: string) { speech?.warm(who, text) },
    ui(name: UiSound) { play('ui-' + name, 0, 1, true) },
    volume(kind: VolumeKind, v: number) {
      vol[kind] = Math.max(0, Math.min(1, v)); if (!ctx) return
      for (const n of kind === 'music' ? [bus.music, hall] : kind === 'sfx' ? [bus.sfx, room] : [bus[kind]]) n.gain.setTargetAtTime(curve(vol[kind]), now(), 0.03)
    },
    /** Measurements only: puts the offline clock at t and writes the music up to `until`. */
    advance(t: number, until: number) { clock = t; music?.pump(t, until) },
    get score() { return music?.log ?? [] },
  }
}
export type GameAudio = ReturnType<typeof createAudio>
