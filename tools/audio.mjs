// Measures the sound of the game, since nobody can listen here. Usage: audio.mjs [score] [sounds] [states] [fades] [battle] [live] [layers] [out=dir] [only=a,b]
// Renders src/audio through OfflineAudioContext in Chrome; writes spectrograms (and .wav with `wav`) to the out folder.
import puppeteer from 'puppeteer-core'
import { createServer } from 'vite'
import { mkdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { Plan, STATES, FAMILY, TEMPO, BARS, compose, scale, eighths } from '../src/audio/score.ts'
const args = process.argv.slice(2), out = args.find(a => a.startsWith('out='))?.slice(4) ?? 'captures/audio', want = new Set(args.filter(a => !a.includes('='))), all = !['score', 'sounds', 'states', 'fades', 'battle', 'live', 'layers'].some(k => want.has(k)), on = k => all || want.has(k), only = args.find(a => a.startsWith('only='))?.slice(5).split(',')
const problems = [], bad = (ok, msg) => { if (!ok) { problems.push(msg); console.log('  !! ' + msg) } }, mod = a => ((a % 12) + 12) % 12, f1 = x => x.toFixed(1)
mkdirSync(out, { recursive: true })

// Harmony, straight from the score data
if (on('score')) {
  const RANGE = { drone: [36, 60], chien: [60, 71], cordes: [36, 76], orgue: [36, 76], choeur: [50, 76], vielle: [48, 81], cuivre: [38, 72], ostinato: [36, 62], cloche: [38, 76] }
  for (const seed of [1, 2, 3]) for (const fam of ['titre', 'partie', 'victoire', 'defaite']) {
    const plan = new Plan(fam, seed); let par = 0, leap = 0, pairs = 0, most = 0; const N = 96
    for (let i = 0; i < N; i++) for (const c of plan.at(i).chords) if (!c.v.length || c.c.third >= 0 && !c.v.some(p => mod(p) === c.c.third) || mod(c.v[0]) !== c.c.bass) bad(false, `${fam} bar ${i}: bad voicing ${c.c.name} ${c.v}`)
    const seq = Array.from({ length: N }, (_, i) => plan.at(i).chords).flat()
    for (let i = 1; i < seq.length; i++) { const a = seq[i - 1].v, b = seq[i].v; pairs++; for (let x = 0; x < 4; x++) { if (x) { leap += Math.abs(b[x] - a[x]); most = Math.max(most, Math.abs(b[x] - a[x])) } for (let y = x + 1; y < 4; y++) { const d = mod(b[y] - b[x]); if ((d === 7 || d === 0) && mod(a[y] - a[x]) === d && a[x] !== b[x] && a[y] !== b[y]) par++ } } }
    if (seed === 1) console.log(`score ${fam}: ${par} parallel 5ths/8ves in ${pairs} changes, upper voices move ${f1(leap / pairs / 3)} semitones on average, ${most} at most`)
    bad(par / pairs < 0.12, `${fam}/${seed}: ${par} parallels`); bad(most <= 9, `${fam}/${seed}: leap of ${most}`)
  }
  for (const s of STATES) {
    const plan = new Plan(FAMILY[s], 1), sec = i => eighths(i % 4) * 20 / TEMPO[FAMILY[s]]; let time = 0, strong = 0, fit = 0, rub = 0, notes = 0, first = null; const seen = new Map(), used = {}
    for (let i = 0; i < 128; i++) {
      const pb = plan.at(i), ns = compose(s, plan, i)
      for (const [j, n] of ns.entries()) {
        notes++; const r = RANGE[n.layer]; used[n.layer] = (used[n.layer] ?? 0) + 1; if (r && (n.p < r[0] || n.p > r[1])) bad(false, `${s} bar ${i}: ${n.layer} at ${n.p} out of range`)
        if (n.t + n.d > pb.n + 1e-6 || n.v <= 0 || n.v > 1) bad(false, `${s} bar ${i}: note leaves its bar or level ${n.v}`)
        const c = pb.chords.filter(x => x.at <= n.t + 0.05).at(-1).c
        if (['vielle', 'cuivre'].includes(n.layer) && Math.abs(n.t - 3 * Math.round(n.t / 3)) < 0.05) { strong++; const nx = ns.slice(j + 1).find(m => m.layer === n.layer && m.t > n.t); if (c.pcs.includes(mod(n.p)) || c.name === 'A' && mod(n.p - c.root) === 10 || nx && Math.abs(nx.p - n.p) <= 2) fit++ }
        if (n.layer === 'drone') for (const p of c.pcs) if ([1, 11].includes(mod(p - n.p))) rub++
        if (['vielle', 'cuivre'].includes(n.layer) && !scale(c, mod(pb.center + 2), true).concat(scale(c, mod(pb.center + 2), false)).includes(mod(n.p)) && pb.section % 4 !== 2 && s !== 'titre') bad(false, `${s} bar ${i}: ${n.p} outside the scale of ${c.name}`)
      }
      // An obvious repeat: two bars in a row, note for note, already heard.
      if (i % 2) { const key = JSON.stringify([...compose(s, plan, i - 1), ...ns].map(n => [n.layer, Math.round(n.t * 2), n.p, n.k])); if (seen.has(key) && first === null) first = [time, seen.get(key)]; seen.set(key, time) } time += sec(i)
    }
    console.log(`score ${s}: ${f1(time / 60)} min checked, ${f1(notes / 128)} notes/bar, strong beats ${strong ? Math.round(100 * fit / strong) : 100} % consonant or resolved, drone rubs ${rub}, first identical 2 bars ${first ? `at ${Math.round(first[0])} s (heard at ${Math.round(first[1])} s)` : 'never'}; ${Object.entries(used).map(([k, v]) => k + ' ' + v).join(', ')}`)
    bad(!strong || fit / strong > 0.85, `${s}: melody clashes on strong beats`); bad(!first || first[0] > 180, `${s}: repeats after ${first?.[0]} s`); bad(rub === 0, `${s}: drone rubs against the chord`)
  }
}
if (!['sounds', 'states', 'fades', 'battle', 'live', 'layers'].some(on)) finish()

const server = await createServer({ configFile: false, base: './', root: process.cwd(), cacheDir: tmpdir() + '/masque-audio-vite', logLevel: 'error', optimizeDeps: { noDiscovery: true }, server: { port: 0, hmr: false, watch: null } }); await server.listen()
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--autoplay-policy=no-user-gesture-required', '--mute-audio'], protocolTimeout: 300000 })
const errors = []
try {
  const page = await browser.newPage(); page.on('pageerror', e => errors.push(e.message)); page.on('console', m => m.type() === 'error' && !/favicon|404/.test(m.text()) && errors.push(m.text()))
  await page.goto(server.resolvedUrls.local[0] + 'tools/ecoute.html'); await page.evaluate(inPage)
  const save = async r => { if (r.png) writeFileSync(`${out}/${r.name}.png`, Buffer.from(r.png.split(',')[1], 'base64')); if (r.wav) writeFileSync(`${out}/${r.name}.wav`, Buffer.from(r.wav, 'base64')) }
  const show = r => `${r.name.padEnd(16)} ${f1(r.lufs).padStart(6)} LUFS  peak ${f1(r.peak).padStart(5)} dB  dc ${r.dc.toExponential(0)}  low<120 ${f1(r.bands[0]).padStart(5)}  mud 200-400 ${f1(r.bands[1]).padStart(5)}  mid ${f1(r.bands[2]).padStart(5)}  2-5k ${f1(r.bands[3]).padStart(5)}  >5k ${f1(r.bands[4]).padStart(5)}  silence ${f1(r.silence)} s  clicks ${r.clicks.length}${r.clicks.length ? ' at ' + r.clicks.slice(0, 6).map(f1) : ''}  range ${f1(r.range)} LU  cpu ${f1(r.cpu)} %`
  const lufs = {}
  if (on('states')) for (const s of only ?? STATES) {
    const r = await page.evaluate((s, wav) => AU.state(s, s === 'titre' || s === 'calme' || s === 'bataille' ? 200 : 100, wav), s, want.has('wav')); await save(r); console.log(show(r)); lufs[s] = r.lufs
    bad(r.peak < -0.4, `${s}: peak ${r.peak}`); bad(Math.abs(r.dc) < 1e-3, `${s}: DC`); bad(r.bands[3] < -9, `${s}: harsh 2-5 kHz`); bad(r.bands[1] < -2.5, `${s}: mud`); bad(r.silence < 3, `${s}: silence of ${r.silence} s`); bad(!r.clicks.length, `${s}: clicks`)
  }
  if (!only && on('states')) { const v = Object.values(lufs), d = Math.max(...v) - Math.min(...v); console.log(`spread of loudness across states: ${f1(d)} LU`); bad(d < 4, 'states too far apart') }
  if (want.has('layers')) for (const s of only ?? ['titre', 'calme', 'bataille']) console.log('layers', s, JSON.stringify(await page.evaluate(s => AU.layers(s, 60), s)))
  if (on('sounds')) { const rs = await page.evaluate(only => AU.sounds(only), only); for (const r of rs) { if (r.png) { await save(r); continue } console.log(`${r.name.padEnd(12)} loudest 100 ms ${f1(r.loud).padStart(6)} dB  peak ${f1(r.peak).padStart(5)}  centroid ${Math.round(r.centroid)} Hz  2-5k ${f1(r.harsh)} dB  -40 dB after ${r.len.toFixed(2)} s  start ${r.start.toExponential(0)} end ${r.end.toExponential(0)}`); bad(r.loud > -45, `${r.name}: silent`); bad(r.harsh < -3, `${r.name}: harsh`); bad(r.start < 0.05 && r.end < 0.003, `${r.name}: click at its edge`); bad(Math.abs(r.dc) < 0.01, `${r.name}: DC`) } }
  if (on('fades')) { const r = await page.evaluate(wav => AU.fades(wav), want.has('wav')); await save(r); console.log(show(r)); console.log('  ' + r.log.join('\n  ')); bad(!r.clicks.length, 'clicks in cross-fades'); bad(r.silence < 1, 'hole in a cross-fade'); bad(r.worst < 8, `cross-fade jumps by ${f1(r.worst)} LU`) }
  if (on('battle')) for (const music of [false, true]) { const r = await page.evaluate((m, wav) => AU.battle(m, wav), music, want.has('wav')); await save(r); console.log(show(r)); console.log('  ', JSON.stringify(r.stats)); bad(r.stats.most <= 32, 'too many voices'); bad(r.peak < -0.4, `battle peak ${r.peak}`); bad(!r.clicks.length || !music, 'battle clicks') }
  if (on('live')) { const r = await page.evaluate(() => AU.live()); console.log('live', JSON.stringify(r)); bad(r.running && r.bars >= 2 && r.rms > 1e-4, 'nothing comes out of the live context') 
    // The listening page, by its buttons
    await page.click('#states button:nth-child(3)'); for (const b of await page.$$('#sounds button')) await b.click(); await page.click('#melee'); await new Promise(f => setTimeout(f, 4000)); await page.click('#melee'); const info = await page.$eval('#info', e => e.textContent); console.log('listening page:', info); bad(/calme, section/.test(info), 'listening page is mute') }
  bad(!errors.length, 'page errors: ' + [...new Set(errors)].join(' | '))
} finally { await browser.close(); await server.close() }
finish()
function finish() { console.log(problems.length ? `${problems.length} PROBLEMS\n- ` + problems.join('\n- ') : 'all audio checks passed'); process.exit(problems.length ? 1 : 0) }

// Runs in the page: renders, then measures.
async function inPage() {
  const { createAudio } = await import('/src/audio/audio.ts'), { SOUNDS } = await import('/src/audio/sfx.ts'), { DEFS } = await import('/src/sim/defs.ts'), RATE = 44100, dB = x => 20 * Math.log10(Math.max(x, 1e-9))
  const biquad = (d, b0, b1, b2, a1, a2) => { const o = new Float32Array(d.length); let x1 = 0, x2 = 0, y1 = 0, y2 = 0; for (let i = 0; i < d.length; i++) { const x = d[i], y = b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = x; y2 = y1; y1 = y; o[i] = y } return o }
  // ITU-R BS.1770 weighting at 44.1 kHz
  const weigh = d => biquad(biquad(d, 1.5308412300503478, -2.6509799951547297, 1.1690790799215869, -1.6636551132560204, 0.7125954280732254), 1, -2, 1, -1.9891696736297957, 0.9891990357870394)
  function blocks(chs, win = 0.4, hop = 0.1) { const w = chs.map(weigh), n = Math.round(win * RATE), h = Math.round(hop * RATE), o = []; for (let i = 0; i + n <= w[0].length; i += h) { let e = 0; for (const c of w) for (let j = i; j < i + n; j++) e += c[j] * c[j]; o.push(-0.691 + 10 * Math.log10(e / n + 1e-12)) } return o }
  const mean = a => a.length ? 10 * Math.log10(a.reduce((s, x) => s + 10 ** (x / 10), 0) / a.length) : -99
  const gated = b => { const a = b.filter(x => x > -70), g = mean(a) - 10; return mean(a.filter(x => x > g)) }
  function fft(re, im) { const n = re.length; for (let i = 1, j = 0; i < n; i++) { let b = n >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]] } } for (let l = 2; l <= n; l <<= 1) { const a = -2 * Math.PI / l; for (let k = 0; k < l / 2; k++) { const c = Math.cos(a * k), s = Math.sin(a * k); for (let i = k; i < n; i += l) { const j = i + l / 2, x = re[j] * c - im[j] * s, y = re[j] * s + im[j] * c; re[j] = re[i] - x; im[j] = im[i] - y; re[i] += x; im[i] += y } } } }
  const N = 4096, hann = Float32Array.from({ length: N }, (_, i) => 0.5 - 0.5 * Math.cos(2 * Math.PI * i / N))
  function spectra(d, cols) { const o = [], hop = Math.max(256, Math.floor((d.length - N) / cols)); for (let i = 0; i < Math.max(1, d.length - N); i += hop) { const re = new Float64Array(N), im = new Float64Array(N); for (let j = 0; j < N; j++) re[j] = (d[i + j] ?? 0) * hann[j]; fft(re, im); const p = new Float32Array(N / 2); for (let j = 0; j < N / 2; j++) p[j] = re[j] ** 2 + im[j] ** 2; o.push(p) } return o }
  const band = (sp, a, b) => { let e = 0; for (const p of sp) for (let j = Math.max(1, Math.floor(a * N / RATE)); j < Math.min(N / 2, b * N / RATE); j++) e += p[j]; return e }
  /** A click is a broken waveform: its third difference peaks far above the surroundings, on a handful of samples. A drum stroke rings on for hundreds. */
  function clicks(d) { const w = 44, e = []; for (let i = 1; i + w < d.length; i += w) { let m = 0; for (let j = i; j < i + w; j++) m = Math.max(m, Math.abs(d[j + 1] - 3 * d[j] + 3 * d[j - 1] - (d[j - 2] ?? 0))); e.push(m) } const o = []; for (let i = 12; i < e.length - 12; i++) { let before = 0, after = 0; for (let k = 3; k <= 10; k++) { before += e[i - k] / 8; after += e[i + k] / 8 } const t = i * w / RATE; if (e[i] > 0.012 && e[i] > 9 * Math.max(before, after) && !(o.at(-1) > t - 0.05)) { let n = 0; for (let j = i * w; j < (i + 3) * w; j++) if (Math.abs(d[j + 1] - 3 * d[j] + 3 * d[j - 1] - d[j - 2]) > e[i] * 0.2) n++; if (n <= 8) o.push(t) } } return o }
  function picture(chs, name, marks = []) {
    const d = chs[0].map((x, i) => (x + (chs[1]?.[i] ?? x)) / 2), W = 1300, H = 420, cv = document.createElement('canvas'); cv.width = W + 50; cv.height = H + 130; const g = cv.getContext('2d'); g.fillStyle = '#111'; g.fillRect(0, 0, W + 50, H + 130)
    const sp = spectra(d, W), img = g.createImageData(W, H), dur = d.length / RATE
    for (let x = 0; x < W; x++) { const p = sp[Math.min(sp.length - 1, Math.floor(x * sp.length / W))]; for (let y = 0; y < H; y++) { const f = 30 * (12000 / 30) ** (1 - y / H), v = Math.max(0, Math.min(1, (10 * Math.log10(p[Math.round(f * N / RATE)] + 1e-9) + 20) / 75)), k = (y * W + x) * 4; img.data[k] = 255 * Math.min(1, v * 1.8); img.data[k + 1] = 255 * Math.max(0, v * 1.7 - 0.6); img.data[k + 2] = 255 * (v < 0.4 ? v : Math.max(0, 0.8 - v) + Math.max(0, v - 0.85) * 5); img.data[k + 3] = 255 } }
    g.putImageData(img, 45, 0); g.fillStyle = '#ccc'; g.font = '11px sans-serif'; for (const f of [50, 100, 200, 400, 1000, 2000, 5000, 10000]) { const y = H * (1 - Math.log(f / 30) / Math.log(400)); g.fillText(f, 5, y + 4); g.fillRect(42, y, 4, 1) }
    const h = Math.ceil(d.length / W); g.fillStyle = '#7bd'; for (let x = 0; x < W; x++) { let m = 0; for (let j = x * h; j < Math.min(d.length, (x + 1) * h); j++) m = Math.max(m, Math.abs(d[j])); g.fillRect(45 + x, H + 60 - m * 45, 1, m * 90 + 1) }
    g.fillStyle = '#fff'; g.fillText(`${name}  0 to ${dur.toFixed(1)} s`, 50, H + 122); for (const [t, l] of marks) { const x = 45 + t / dur * W; g.fillStyle = '#fff8'; g.fillRect(x, 0, 1, H + 105); g.fillStyle = '#ff8'; g.fillText(l, x + 3, 12) } return cv.toDataURL('image/png')
  }
  function wav(chs) { const n = chs[0].length, v = new DataView(new ArrayBuffer(44 + n * 4)), s = (o, t) => [...t].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0))); s(0, 'RIFF'); v.setUint32(4, 36 + n * 4, true); s(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 2, true); v.setUint32(24, RATE, true); v.setUint32(28, RATE * 4, true); v.setUint16(32, 4, true); v.setUint16(34, 16, true); s(36, 'data'); v.setUint32(40, n * 4, true); for (let i = 0; i < n; i++) for (let c = 0; c < 2; c++) v.setInt16(44 + i * 4 + c * 2, Math.max(-1, Math.min(1, (chs[c] ?? chs[0])[i])) * 32767, true); const u = new Uint8Array(v.buffer); let o = ''; for (let i = 0; i < u.length; i += 32768) o += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(o) }
  async function render(sec, script, solo) { const c = new OfflineAudioContext(2, sec * RATE, RATE), a = createAudio({ context: c, seed: 7, solo }); a.unlock(); await a.ready
    // Pauses the offline clock every `step` so that notes are written just ahead, as in the game: same node count, honest cpu figure.
    const step = script.step ?? 0.25; let spent = 0; const at = t => { const t0 = performance.now(); a.advance(t, t); script(a, t); a.advance(t, t + step + 0.3); spent += performance.now() - t0 }; at(0); for (let t = step; t < sec; t += step) c.suspend(t).then(() => { at(c.currentTime); c.resume() })
    const t = performance.now(), b = await c.startRendering(); return { a, chs: [b.getChannelData(0), b.getChannelData(1)], cpu: (performance.now() - t) / sec / 10 } }
  function measure(name, { chs, cpu, a }, keep, marks) {
    const d = chs[0], bl = blocks(chs), sp = spectra(d, 1500), tot = band(sp, 20, 20000), bands = [[20, 120], [200, 400], [400, 2000], [2000, 5000], [5000, 20000]].map(([x, y]) => 10 * Math.log10(band(sp, x, y) / tot)); let peak = 0, dc = 0; for (const c of chs) for (const x of c) { peak = Math.max(peak, Math.abs(x)); dc += x }
    let run = 0, silence = 0; for (const x of bl) { run = x < -50 ? run + 0.1 : 0; silence = Math.max(silence, run) } const st = []; for (let i = 0; i + 30 <= bl.length; i += 10) st.push(mean(bl.slice(i, i + 30))); st.sort((x, y) => x - y)
    return { name, lufs: gated(bl), peak: dB(peak), dc: dc / d.length / 2, bands, silence, clicks: clicks(d), range: st[Math.floor(st.length * 0.95)] - st[Math.floor(st.length * 0.1)], cpu, png: picture(chs, name, marks), wav: keep ? wav(chs) : null, stats: a.stats, bl }
  }
  // The detector must itself be able to find a click: a voice cut dead in the middle of its wave.
  { const d = Float32Array.from({ length: RATE }, (_, i) => 0.1 * Math.sin(i * 0.031) * (i > 30000 ? 0 : 1)); if (clicks(d).length !== 1) throw new Error('click detector is blind') }
  window.AU = {
    /** Loudness of each layer alone, while it plays. */
    async layers(s, sec) { const { LAYERS } = await import('/src/audio/score.ts'), o = {}; for (const l of LAYERS) { const r = await render(sec, a => a.music(s), l), b = blocks(r.chs).filter(x => x > -50); if (b.length > 20) o[l] = gated(b).toFixed(1) + (b.length < sec * 8 ? ` (${Math.round(b.length / sec * 10)} %)` : '') } return o },
    async state(s, sec, keep) { const r = await render(sec, a => a.music(s)), marks = r.a.score.filter(x => x.index % 8 === 0).map(x => [x.time, String(x.index / 8)]); const m = measure(s, r, keep, marks); delete m.bl; return m },
    async fades(keep) {
      const seq = [['titre', 0], ['briefing', 12], ['calme', 24], ['tension', 37], ['bataille', 49], ['calme', 62], ['bataille', 74], ['victoire', 88], ['titre', 100], ['calme', 110], ['defaite', 122]], r = await render(136, (a, t) => { const s = seq.filter(x => x[1] <= t + 0.01).at(-1)[0]; a.music(s) }), sw = r.a.score.filter((x, i, l) => !i || l[i - 1].state !== x.state), m = measure('fondus', r, keep, sw.map(x => [x.time, x.state])); let worst = 0
      m.log = sw.slice(1).map(x => { const i = Math.round(x.time * 10), b = mean(m.bl.slice(i - 30, i)), o = mean(m.bl.slice(i, i + 28)), dip = Math.min(...m.bl.slice(i - 4, i + 10)); worst = Math.max(worst, Math.abs(b - o)); return `${x.state} at ${x.time.toFixed(2)} s, bar ${x.index}: ${b.toFixed(1)} -> ${o.toFixed(1)} LUFS, lowest ${dip.toFixed(1)}` }); m.worst = worst; delete m.bl; return m
    },
    async battle(withMusic, keep) {
      let play; const go = (a, t) => (play ??= make(a))(t); go.step = 0.05; const make = a => { let seed = 5; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, U = DEFS.map((d, i) => ({ d, i })).filter(x => x.d.weapon), crowd = Array.from({ length: 200 }, (_, i) => { const u = U[i % 3 ? 1 + Math.floor(rnd() * 2) : Math.floor(rnd() * U.length)]; return { ...u, next: rnd() * 3, pan: rnd() * 1.6 - 0.8, gain: 0.3 + rnd() * 0.7 } }); if (withMusic) a.music('bataille')
        const ev = (kind, u) => a.event({ kind, def: u.i, army: 0, id: 0, x: 0, y: 0, tx: 0, ty: 0, ticks: 0, amount: 0 }, u.pan, u.gain)
        return t => { if (t < 1.5) return; for (const u of crowd) if (u.next < t) { u.next = t + u.d.weapon.cooldown * (0.95 + rnd() * 0.1); ev('shot', u); if (rnd() < 0.7) ev('hit', u); if (rnd() < 0.03) ev('death', u) } if (Math.abs(t - 8) < 0.02) ev('underattack', crowd[0]); if (Math.abs(t - 13) < 0.02) ev('rejeu', crowd[0]) } }, r = await render(20, go)
      const m = measure(withMusic ? 'melee-musique' : 'melee', r, keep); delete m.bl; return m
    },
    async sounds(only) {
      const names = only ?? Object.keys(SOUNDS), res = [], strip = []
      const slot = [], Q = 0.05; let at = 0.1; for (const n of names) { slot.push(at); at += Math.ceil((SOUNDS[n].sec + 0.8) / Q) * Q } const r = await render(at, Object.assign((a, t) => slot.forEach((x, i) => Math.abs(t - x) < 0.01 && a.play(names[i], 0, 1)), { step: Q }))
      for (const [i, n] of names.entries()) { const d = r.chs[0].slice(Math.round((slot[i] - 0.05) * RATE), Math.round(((slot[i + 1] ?? at) - 0.06) * RATE)), sp = spectra(d, 200), tot = band(sp, 20, 20000); let peak = 0, best = 0, dc = 0, len = 0; const w = 4410; for (const x of d) { peak = Math.max(peak, Math.abs(x)); dc += x } const wd = weigh(d); for (let k = 0; k + w < d.length; k += 441) { let e = 0; for (let j = k; j < k + w; j++) e += wd[j] ** 2; best = Math.max(best, Math.sqrt(e / w)) } for (let i = 0; i < d.length; i++) if (Math.abs(d[i]) > peak / 100) len = i / RATE - 0.05
        let c = 0; for (const p of sp) for (let j = 1; j < N / 2; j++) c += p[j] * j * RATE / N; const i0 = Math.round(0.05 * RATE); res.push({ name: n, loud: dB(best), peak: dB(peak), centroid: c / tot, harsh: 10 * Math.log10(band(sp, 2000, 5000) / tot), len, start: Math.abs(d[i0 + 2]), end: Math.abs(d[d.length - 1]), dc: dc / d.length }); strip.push(d) }
      const marks = []; let t = 0; const joined = new Float32Array(strip.reduce((s, d) => s + d.length, 0)); for (const [i, d] of strip.entries()) { joined.set(d, Math.round(t * RATE)); marks.push([t, names[i]]); t += d.length / RATE } const half = marks[Math.floor(marks.length / 2)][0], cut = Math.round(half * RATE)
      res.push({ name: 'sons-1', png: picture([joined.slice(0, cut)], 'sons 1', marks.filter(m => m[0] < half)) }, { name: 'sons-2', png: picture([joined.slice(cut)], 'sons 2', marks.filter(m => m[0] >= half).map(([x, l]) => [x - half, l])) }); return res
    },
    /** The real context: does the scheduler run, does sound come out, how long do the ticks take? */
    async live() {
      const t0 = performance.now(), a = createAudio({ seed: 3 }), native = window.AudioContext; let ctx, an; window.AudioContext = class extends native { constructor(o) { super(o); ctx = this } }
      const con = AudioNode.prototype.connect; AudioNode.prototype.connect = function (to, ...x) { if (ctx && to === ctx.destination && !an) { an = ctx.createAnalyser(); con.call(this, an) } return con.call(this, to, ...x) }
      a.unlock(); const unlock = performance.now() - t0; AudioNode.prototype.connect = con; window.AudioContext = native; a.music('calme'); await a.ready; const baked = performance.now() - t0; await new Promise(f => setTimeout(f, 4000)); a.music('bataille'); a.ui('order'); a.volume('music', 0.5); await new Promise(f => setTimeout(f, 5000)); const d = new Float32Array(2048); an.getFloatTimeDomainData(d)
      const r = { running: ctx.state === 'running', unlockMs: Math.round(unlock), bakedMs: Math.round(baked), bars: a.score.length, states: [...new Set(a.score.map(s => s.state))], rms: Math.sqrt(d.reduce((s, x) => s + x * x, 0) / d.length), stats: a.stats }; await ctx.close(); return r
    },
  }
}
