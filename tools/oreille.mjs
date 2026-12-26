// Records a real battle of the game as the player hears it, to judge the sound without playing.
// Usage: oreille.mjs OUT.wav [ROOT]   ROOT: another copy of the project, to compare with. Also writes OUT-solo.wav: one shot of each weapon.
import puppeteer from 'puppeteer-core'
import { createServer } from 'vite'
import { writeFileSync } from 'node:fs'
const [out, root = process.cwd()] = process.argv.slice(2), sec = 24
const server = await createServer({ root, server: { port: 0 }, logLevel: 'error', optimizeDeps: { noDiscovery: true } }); await server.listen()
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--disable-audio-output'] }), p = await b.newPage(); p.on('pageerror', e => console.log('ERROR', e.message)); p.setDefaultTimeout(120000)
await p.goto(server.resolvedUrls.local[0] + 'ecoute.html')
const render = (kind, sec) => p.evaluate(async (kind, sec) => {
  const { createAudio } = await import('/src/audio/audio.ts'), c = new OfflineAudioContext(2, 44100 * sec, 44100), a = createAudio({ context: c, seed: 5, tapes: true }); await a.ready; a.unlock()
  if (kind === 'solo') for (const [i, n] of ['tromblon', 'petit', 'fusil', 'harpon', 'canon', 'tour', 'mortier', 'colosse', 'sabre', 'sabre', 'obus', 'bombe', 'chair', 'metal', 'mort', 'epave'].entries()) { a.advance(0.2 + i * 1.6, 0); a.play(n, 0, 1) }
  else {
    const { World } = await import('/src/sim/world.ts'), { MAPS } = await import('/src/sim/maps.ts'), { D, DEFS } = await import('/src/sim/defs.ts'), { FP, CELL } = await import('/src/sim/types.ts')
    const w = new World(MAPS.estran, 7, { salt: [0, 0], bases: [false, false] }), X = 47 * CELL, Y = 24 * CELL, army = { pelerin: 14, harponneur: 5, veuve: 2, penitent: 3, carene: 3, skiff: 2, bombarde: 1, ossuaire: 1 }
    for (const s of [0, 1]) { const ids = []; let i = 0; for (const [n, k] of Object.entries(army)) for (let j = 0; j < k; j++, i++) ids.push(w.spawn(D[n], s, X + (s ? 1 : -1) * (300 + (i >> 3) * 70), Y + ((i & 7) - 3.5) * 62)); w.order({ player: s, army: s, kind: 'amove', units: ids.filter(q => q >= 0), x: X, y: Y }) }
    const seen = {}
    for (let t = 0; t < sec * 20; t++) { w.step(); a.advance(t / 20, 0); for (const e of w.events) { const dx = (e.x - X) / 700, d = Math.max(Math.abs(dx), Math.abs(e.y - Y) / 520); seen[e.kind] = (seen[e.kind] ?? 0) + 1; a.event(e, Math.max(-1, Math.min(1, dx * 0.8)), d < 1 ? 1 - d * 0.25 : Math.max(0, 0.75 - (d - 1) * 0.6), e.kind === 'hit' ? w.entities.get(e.id)?.def : undefined) } }
    window.info = JSON.stringify({ seen, ...a.stats })
  }
  const r = await c.startRendering(), l = r.getChannelData(0), q = r.getChannelData(1), o = new Int16Array(l.length * 2); for (let i = 0; i < l.length; i++) { o[2 * i] = Math.max(-1, Math.min(1, l[i])) * 32767; o[2 * i + 1] = Math.max(-1, Math.min(1, q[i])) * 32767 }
  const u = new Uint8Array(o.buffer); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s)
}, kind, sec)
const wav = (f, b64) => { const d = Buffer.from(b64, 'base64'), h = Buffer.alloc(44); h.write('RIFF', 0); h.writeUInt32LE(36 + d.length, 4); h.write('WAVEfmt ', 8); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(2, 22); h.writeUInt32LE(44100, 24); h.writeUInt32LE(176400, 28); h.writeUInt16LE(4, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(d.length, 40); writeFileSync(f, Buffer.concat([h, d])) }
wav(out, await render('battle', sec)); console.log(await p.evaluate(() => window.info)); wav(out.replace('.wav', '-solo.wav'), await render('solo', 26)); await b.close(); await server.close(); process.exit()
