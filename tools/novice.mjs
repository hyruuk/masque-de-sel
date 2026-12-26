// Can a first-time player win? A slow, unfocused player (same habits as the one of evening.mjs, without a browser) against the AI.
// --bad: the worst player we can imagine: one gesture for a building every 40 s, two minutes away from the screen now and then, troops forgotten and thrown forward a few at a time.
// node tools/novice.mjs [--bad] [--n 10] [--level mousse] [--minutes 40] [--map estran] [--slow 3] [--timid] [--v]. All maps by default. Goal: 19 of 20 for --bad at Mousse, about 60 % for the others at Matelot.
import { fork } from 'node:child_process'
import { setPriority } from 'node:os'
import { fileURLToPath } from 'node:url'
const args = process.argv.slice(2), opt = (k, d) => { const i = args.indexOf('--' + k); return i < 0 ? d : args[i + 1] }
if (process.send) {
  const { World } = await import('../src/sim/world.ts'), { createAI } = await import('../src/sim/ai.ts'), { DEFS, D } = await import('../src/sim/defs.ts'), { MAPS } = await import('../src/sim/maps.ts'), { FP, CELL } = await import('../src/sim/types.ts')
  process.on('message', job => {
    const w = new World(MAPS[job.map], job.seed), ai = createAI(1, job.level, job.seed + 1), id = e => DEFS[e.def].id, say = c => w.order({ player: 0, army: 0, ...c }), scares = [], trace = [], by = {}, at = {}, raids = []; let raidT = -9999
    const PLAN = ['condenseur', 'saline', 'dortoir', 'chantier', 'condenseur', 'phare', 'forge'], ARMY = ['pelerin', 'pelerin', 'harponneur']; let next = 80, sent = -99, turn = 0, r = job.seed * 7919 + 13, lost = [0, 0]
    const dice = () => (r = (r * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff
    const site = d => { const n = [...w.entities.values()].find(e => e.army === 0 && e.def === D.nef); if (!n) return null; const nx = n.x / FP / CELL, ny = n.y / FP / CELL, salt = w.map.salt.filter((q, i) => w.saltLeft[i] > 0 && w.fog[0][q.y * w.map.w + q.x]).sort((a, b) => Math.hypot(a.x - nx, a.y - ny) - Math.hypot(b.x - nx, b.y - ny))[0], g = d.id === 'saline' && salt ? [salt.x, salt.y] : [nx, ny]; let best = null, top = 1e9
      for (let y = 0; y < w.map.h; y++) for (let x = 0; x < w.map.w; x++) { const v = Math.hypot(x + d.w / 2 - g[0], y + d.h / 2 - g[1]) * (d.id === 'phare' ? -1 : 1); if (v < top && w.canPlace(0, D[d.id], x, y)) { top = v; best = [x, y] } } return best }
    let away = 0, house = 600, recruit = 500, fling = 5000, boxed = 0, power = [0, 0], most = [0, 0]; const steps = []
    /** The gestures of the bad player at tick t. */
    const bungle = t => {
      if (t < away) return
      if (dice() < 1 / 4800) { away = t + 2400; return } // the phone rings, about every four minutes
      const own = [...w.entities.values()].filter(e => e.army === 0), p = w.players[0], q = p.queues, nef = own.find(e => e.def === D.nef), has = i => own.filter(e => id(e) === i).length
      if (t >= house) { // one thing about buildings every 40 s: order one, or put down the one that is ready, anywhere
        house = t + 800; const done = q['Bâtiments'][0], base = nef ?? own.find(e => DEFS[e.def].kind === 'building')
        if (done?.ready && base) { const s = w.nearest(0, done.def, base.x / FP / CELL + (dice() - 0.5) * 24, base.y / FP / CELL + (dice() - 0.5) * 20); if (s) say({ kind: 'place', def: done.def, cx: s.cx, cy: s.cy }) }
        else if (!done) { const open = ['condenseur', 'saline', 'dortoir', 'chantier', 'phare', 'forge'].filter(i => !w.locked(0, D[i]) && p.salt >= DEFS[D[i]].cost), fresh = open.filter(i => !has(i)), pick = fresh.length && dice() < 0.7 ? fresh[0] : open[Math.floor(dice() * open.length)]; if (pick) say({ kind: 'train', def: D[pick] }) }
      }
      if (t >= recruit) { recruit = t + 300 + Math.floor(dice() * 500); const list = DEFS.filter(d => d.kind === 'unit' && !w.locked(0, D[d.id]) && p.salt >= d.cost && q[d.tab].length < 2), d = list[Math.floor(dice() * list.length)]; if (d) for (let k = dice() < 0.4 ? 3 : 1; k > 0; k--) say({ kind: 'train', def: D[d.id] }) }
      if (t >= fling) { // a third of the troops, those he happens to see, towards the enemy or just somewhere
        fling = t + 1200 + Math.floor(dice() * 2400); const some = own.filter(e => DEFS[e.def].weapon && DEFS[e.def].kind === 'unit' && dice() < 0.4), g = w.ghosts(0)[0], o = w.map.starts[1], to = dice() < 0.25 ? [dice() * w.map.w, dice() * w.map.h] : g ? [g.x / FP / CELL, g.y / FP / CELL] : [o.x, o.y]
        if (some.length > 2) say({ kind: dice() < 0.15 ? 'move' : 'amove', units: some.map(e => e.id), x: to[0] * CELL, y: to[1] * CELL })
      }
    }
    for (let t = 0; t < job.minutes * 1200 && w.winner < 0; t++) {
      ai.think(w); const t0 = performance.now(); w.step(); steps.push(performance.now() - t0); for (const e of w.events) if (e.kind === 'hit' && e.army === 1) { const k = DEFS[e.def].id; by[k] = (by[k] ?? 0) + e.amount } else if (e.kind === 'death' && e.army === 0) { const k = `${Math.floor(e.x / CELL / 4) * 4},${Math.floor(e.y / CELL / 4) * 4}`; at[k] = (at[k] ?? 0) + 1 }
      for (const e of w.events) if (e.kind === 'death' && e.army >= 0) { lost[e.army]++; if (e.army === 0 && DEFS[e.def].kind === 'building') scares.push(`${id(e)} ${(t / 1200).toFixed(1)}`) }
      if (t % 1200 === 0) { const n = [0, 0]; for (const e of w.entities.values()) if (DEFS[e.def].kind === 'unit' && e.army >= 0) n[e.army]++; const h = [...w.entities.values()].find(e => e.army === 0 && e.def === D.nef), near = h ? Math.min(...[...w.entities.values()].filter(e => e.army === 1 && DEFS[e.def].weapon && DEFS[e.def].kind === 'unit').map(e => Math.hypot(e.x - h.x, e.y - h.y) / FP / CELL)) : 0; trace.push(`${n.join('/')} ${w.players[0].salt} (${Math.round(near)})`) }
      if (t % 200 === 0) { const v = [0, 0]; for (const e of w.entities.values()) if (e.army >= 0 && DEFS[e.def].weapon && DEFS[e.def].kind === 'unit') v[e.army] += DEFS[e.def].cost; if (v[1] > 900 && v[1] > v[0] * 0.75) power[0]++; power[1]++; most = most.map((m, i) => Math.max(m, v[i])); for (const e of w.entities.values()) if (e.army === 1 && DEFS[e.def].kind === 'unit' && !DEFS[e.def].air && w.nav.caged(w.nav.snap(e.x / FP, e.y / FP, 0, 1), 0, 1)) boxed++ }
      if (job.bad) { bungle(t); const h = t % 20 === 0 && [...w.entities.values()].find(e => e.army === 0 && e.def === D.nef); if (h && raidT < t - 900) { const n = [...w.entities.values()].filter(e => e.army === 1 && DEFS[e.def].weapon && DEFS[e.def].kind === 'unit' && id(e) !== 'skiff' && Math.hypot(e.x - h.x, e.y - h.y) < 1300 * FP).length; if (n > 1) { raids.push(`${(t / 1200).toFixed(1)}x${n}`); raidT = t } } continue }
      if (t < next) continue; next = t + job.slow * 20 + Math.floor(dice() * 50) // so many seconds between two gestures, and up to 2.5 more
      const own = [...w.entities.values()].filter(e => e.army === 0), foes = [...w.entities.values()].filter(e => e.army === 1 && w.sees(0, e.id)), p = w.players[0], q = p.queues, nef = own.find(e => e.def === D.nef), armed = own.filter(e => DEFS[e.def].kind === 'unit' && id(e) !== 'racleuse'), has = i => own.filter(e => id(e) === i).length
      const done = q['Bâtiments'][0]; if (done?.ready) { const s = site(DEFS[done.def]); if (s) say({ kind: 'place', def: done.def, cx: s[0], cy: s[1] }) }
      else if (!done && nef) { const seen = {}, want = p.used > p.made ? 'condenseur' : PLAN.find(i => has(i) < (seen[i] = (seen[i] ?? 0) + 1)); if (want && !w.locked(0, D[want]) && p.salt >= DEFS[D[want]].cost) say({ kind: 'train', def: D[want] }) }
      if (q.Infanterie.length < 3 && p.salt > 200) { const i = ARMY[turn++ % 3]; if (!w.locked(0, D[i])) for (let k = 0; k < 3; k++) say({ kind: 'train', def: D[i] }) }
      if (q['Véhicules'].length < 2 && p.salt > 700) say({ kind: 'train', def: D[has('racleuse') < 2 ? 'racleuse' : 'carene'] })
      if (raidT < t - 900 && nef && foes.filter(e => DEFS[e.def].kind === 'unit' && DEFS[e.def].weapon && id(e) !== 'skiff' && Math.hypot(e.x - nef.x, e.y - nef.y) < 1300 * FP).length > 1) { raids.push((t / 1200).toFixed(1)); raidT = t }
      const send = (x, y) => { sent = t; say({ kind: 'amove', units: armed.map(e => e.id), x: x / FP, y: y / FP }) }, raid = nef && foes.find(e => DEFS[e.def].kind === 'unit' && id(e) !== 'skiff' && Math.hypot(e.x - nef.x, e.y - nef.y) < 1500 * FP)
      if (raid && t - sent > 240) send(raid.x, raid.y)
      else if (t - sent > (job.timid ? 1800 : 500) && armed.length >= (job.timid ? 40 : 14) && !raid) { const g = w.ghosts(0).find(g => g.def === D.nef) ?? w.ghosts(0)[0] ?? foes.find(e => DEFS[e.def].kind === 'building'); if (g) send(g.x, g.y); else send(w.map.w * CELL * FP - nef?.x, w.map.h * CELL * FP - nef?.y) }
    }
    steps.sort((a, b) => a - b); process.send({ ...job, boxed, power, most, p99: steps[Math.floor(steps.length * 0.99)], visits: ai.visits, won: w.winner === 0, over: w.winner >= 0, min: w.tick / 1200, lost, scares, trace, by, at, raids, mined: w.players.map(p => p.mined) })
  })
} else {
  setPriority(19) // the machine is shared: a batch takes what nobody else wants
  const n = +opt('n', 10), level = opt('level', 'mousse'), jobs = (opt('map', '') || 'estran recif naufrage').split(' ').flatMap(map => Array.from({ length: n }, (_, i) => ({ map, level, seed: 3 + i * 17, slow: +opt('slow', 3), timid: args.includes('--timid'), bad: args.includes('--bad'), minutes: +opt('minutes', 40) }))), out = []
  await Promise.all(Array.from({ length: Math.min(+opt('jobs', 6), jobs.length) }, () => new Promise(done => { const c = fork(fileURLToPath(import.meta.url), [], { execArgv: ['--no-warnings'] }), next = () => { const j = jobs.shift(); if (j) c.send(j); else { c.kill(); done() } }; c.on('message', r => { out.push(r); next() }); c.on('exit', k => { if (k) { console.log('crashed'); done() } }); next() })))
  for (const map of new Set(out.map(o => o.map))) { const l = out.filter(o => o.map === map).sort((a, b) => a.seed - b.seed), m = l.map(o => o.min).sort((a, b) => a - b); console.log(`${map} ${level}: wins ${l.filter(o => o.won).length} of ${l.length}, unfinished ${l.filter(o => !o.over).length}, ${m[0].toFixed(1)} to ${m.at(-1).toFixed(1)} min, median ${m[m.length >> 1].toFixed(1)}, games with a building lost ${l.filter(o => o.scares.length).length}, parties sent ${l.map(o => o.visits).join(' ')}, attacks on the base ${l.map(o => o.raids.length).join(' ')} (first ${l.map(o => o.raids[0] ?? '-').join(' ')}), enemy army over 75 % of ours ${Math.round(100 * l.reduce((n, o) => n + o.power[0], 0) / l.reduce((n, o) => n + o.power[1], 0))} % of the time, boxed in ${l.reduce((n, o) => n + o.boxed, 0)}, step p99 ${Math.max(...l.map(o => o.p99)).toFixed(1)} ms`); if (args.includes('--v')) for (const o of l) console.log(`  seed ${o.seed} ${o.won ? 'won' : o.over ? 'LOST' : 'open'} ${o.min.toFixed(1)} min, lost ${o.lost.join('/')}, mined ${o.mined.join('/')}, armies ${o.most.join('/')}, visits ${o.raids.join(' ')}, buildings lost: ${o.scares.join(', ')}\n     ${o.trace.join(' | ')}\n     damage by ${JSON.stringify(o.by)}, we died at ${Object.entries(o.at).sort((a, b) => b[1] - a[1]).slice(0, 5).map(q => q.join(': ')).join('  ')}`) }
}
