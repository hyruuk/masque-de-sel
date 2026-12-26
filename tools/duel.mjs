// Headless matches between two AIs, in parallel processes. Balance tool.
// node tools/duel.mjs [--n 12] [--a corsaire] [--b corsaire] [--map estran] [--minutes 25] [--jobs 8] [--seed 1] [--swap] [--v]
// --swap: the armies exchange their corners. An advantage that follows the army is a fault of the rules, one that stays in the corner a fault of the map.
// Each pairing is played from both sides, so --n 12 with a != b gives a 6 games as army 0 and 6 as army 1.
import { fork } from 'node:child_process'
import { setPriority } from 'node:os'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const args = process.argv.slice(2), opt = (k, d) => { const i = args.indexOf('--' + k); return i < 0 ? d : args[i + 1] }

if (process.send) {
  const { World } = await import('../src/sim/world.ts'), { createAI } = await import('../src/sim/ai.ts'), { DEFS } = await import('../src/sim/defs.ts')
  process.on('message', job => {
    const map = JSON.parse(readFileSync(job.map.includes('/') ? job.map : new URL(`../maps/${job.map}.json`, import.meta.url)))
    if (job.swap) map.starts.reverse()
    const w = new World(map, job.sa), ais = [createAI(0, job.a, job.sa), createAI(1, job.b, job.sb)]
    const made = [{}, {}], stuck = [{}, {}], at = new Map(), trace = [], aiMs = [0, 0]
    const most = [0, 0], reach = [{}, {}], steps = []
    let simMs = 0, peak = 0, firstBlood = 0
    for (let t = 0; t < job.minutes * 1200 && w.winner === -1; t++) {
      for (const k of [0, 1]) { const t0 = performance.now(); ais[k].think(w); const d = performance.now() - t0; aiMs[k] += d; peak = Math.max(peak, d) }
      const t0 = performance.now(); w.step(); const dt = performance.now() - t0; simMs += dt; steps.push(dt)
      for (const e of w.events) {
        if (e.army < 0) continue
        if (e.kind === 'trained' || e.kind === 'built') made[e.army][DEFS[e.def].id] = (made[e.army][DEFS[e.def].id] ?? 0) + 1
        if ((e.kind === 'trained' || e.kind === 'built' || e.kind === 'rejeu') && !reach[e.army][e.kind === 'rejeu' ? 'REJEU' : DEFS[e.def].id]) reach[e.army][e.kind === 'rejeu' ? 'REJEU' : DEFS[e.def].id] = +(t / 1200).toFixed(1)
        if (e.kind === 'death' && !firstBlood) firstBlood = t
      }
      if (t % 400 === 0) for (const [id, e] of w.entities) { // stuck: ordered to move, same place for 20 s
        const p = at.get(id)
        if (p && DEFS[e.def].kind === 'unit' && (e.order === 'move' || e.order === 'harvest') && Math.abs(p.x - e.x) + Math.abs(p.y - e.y) < 256 * 20 && p.order === e.order && p.cargo === e.cargo) stuck[e.army][DEFS[e.def].id] = (stuck[e.army][DEFS[e.def].id] ?? 0) + 1
        at.set(id, { x: e.x, y: e.y, order: e.order, cargo: e.cargo })
      }
      if (t % 200 === 0) for (const k of [0, 1]) { let n = 0; for (const e of w.entities.values()) if (e.army === k && DEFS[e.def].kind === 'unit') n++; most[k] = Math.max(most[k], n) }
      if (t % 1200 === 1199) trace.push(w.players.map((p, k) => { const n = {}; for (const e of w.entities.values()) if (e.army === k) n[DEFS[e.def].id] = (n[DEFS[e.def].id] ?? 0) + 1; return { salt: p.salt, mined: p.mined, power: p.made + '/' + p.used, n } }))
    }
    steps.sort((x, y) => x - y)
    process.send({ ...job, most, reach, p99: steps[Math.floor(steps.length * 0.99)], winner: w.winner, minutes: w.tick / 1200, firstBlood: firstBlood / 1200, made, stuck, mined: w.players.map(p => p.mined), kills: w.players.map(p => p.kills), aiMs: aiMs.map(m => m / w.tick), peak, simMs: simMs / w.tick, trace, styles: ais.map(a => a.style) })
  })
} else {
  const n = +opt('n', 12), a = opt('a', 'corsaire'), b = opt('b', a), map = opt('map', 'estran'), minutes = +opt('minutes', 25), seed = +opt('seed', 1)
  setPriority(19) // the machine is shared: a batch takes what nobody else wants
  const jobs = Array.from({ length: n }, (_, i) => { const flip = a !== b && i % 2 === 1; return { i, map, minutes, swap: args.includes('--swap'), a: flip ? b : a, b: flip ? a : b, sa: seed + i * 7, sb: seed + 50 + i * 11 + Math.floor(i / 3) } })
  const results = [], size = Math.min(n, +opt('jobs', 6))
  await Promise.all(Array.from({ length: size }, () => new Promise(done => {
    const child = fork(fileURLToPath(import.meta.url), [], { execArgv: ['--no-warnings'] })
    const next = () => { const j = jobs.shift(); if (j) child.send(j); else { child.kill(); done() } }
    child.on('message', r => { results.push(r); next() })
    child.on('exit', c => { if (c) { console.log('a match crashed'); done() } })
    next()
  })))
  results.sort((x, y) => x.i - y.i)
  const show = o => Object.entries(o).sort((x, y) => y[1] - x[1]).map(([k, v]) => k + ' ' + v).join(', ')
  for (const r of results) {
    console.log(`#${r.i} ${r.a}(${r.styles[0]}) vs ${r.b}(${r.styles[1]}): ${r.winner < 0 ? 'no winner' : 'army ' + r.winner} in ${r.minutes.toFixed(1)} min, first death ${r.firstBlood.toFixed(1)}, mined ${r.mined.join('/')}, kills ${r.kills.join('/')}, ai ${r.aiMs.map(m => m.toFixed(3)).join('/')} ms (peak ${r.peak.toFixed(0)}), sim ${r.simMs.toFixed(2)} ms p99 ${r.p99.toFixed(1)}, peak units ${r.most.join('/')}, forge ${r.reach.map(x => x.forge ?? '-').join('/')} reliquaire ${r.reach.map(x => x.reliquaire ?? '-').join('/')} ossuaire ${r.reach.map(x => x.ossuaire ?? '-').join('/')} rejeu ${r.reach.map(x => x.REJEU ?? '-').join('/')}`)
    if (args.includes('--v')) { r.made.forEach((m, k) => console.log(`   ${k} made: ${show(m)}\n     stuck: ${show(r.stuck[k])}`)); r.trace.forEach((t, m) => console.log(`   ${m + 1}' ` + t.map(p => `[${p.salt} ${p.power} ${show(p.n)}]`).join(' | '))) }
  }
  const ended = results.filter(r => r.winner >= 0), len = ended.map(r => r.minutes).sort((x, y) => x - y), total = {}, stuck = {}, win = {}, lose = {}
  for (const r of results) for (const k of [0, 1]) {
    for (const [d, v] of Object.entries(r.made[k])) { total[d] = (total[d] ?? 0) + v; if (r.winner >= 0) { const o = r.winner === k ? win : lose; o[d] = (o[d] ?? 0) + v } }
    for (const [d, v] of Object.entries(r.stuck[k])) stuck[d] = (stuck[d] ?? 0) + v
  }
  const { DEFS } = await import('../src/sim/defs.ts')
  console.log(`\n${results.length} games on ${map}: army 0 wins ${ended.filter(r => r.winner === 0).length}, army 1 wins ${ended.filter(r => r.winner === 1).length}, unfinished ${results.length - ended.length}`)
  if (a !== b) console.log(`${a} wins ${ended.filter(r => (r.winner === 0 ? r.a : r.b) === a).length}, ${b} wins ${ended.filter(r => (r.winner === 0 ? r.a : r.b) === b).length}`)
  const st = {}; for (const r of ended) for (const k of [0, 1]) { const s = st[r.styles[k]] ??= [0, 0]; s[1]++; if (r.winner === k) s[0]++ }
  console.log('styles: ' + Object.entries(st).map(([k, [w, g]]) => `${k} ${w}/${g}`).join(', '))
  if (len.length) console.log(`length: median ${len[len.length >> 1].toFixed(1)} min, ${len[0].toFixed(1)} to ${len.at(-1).toFixed(1)}`)
  console.log('made: ' + show(total) + '\nnever made: ' + (DEFS.filter(d => !total[d.id]).map(d => d.id).join(', ') || 'none') + '\nstuck samples (20 s without moving): ' + (show(stuck) || 'none'))
  console.log('winner/loser production: ' + Object.keys(total).map(k => `${k} ${win[k] ?? 0}/${lose[k] ?? 0}`).join(', '))
}
