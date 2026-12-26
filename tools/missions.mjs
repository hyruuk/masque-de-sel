// Plays the whole campaign without a browser, as a beginner who reads the goals one at a time and does what they say. Balance tool.
// node tools/missions.mjs [--root DIR] [--n 5] [--slow 3] [--only 2,7] [--jobs 2] [--v]. --root: another checkout, to compare two builds.
// --slow: seconds between two gestures. 3 is a calm player, 8 one who looks for the button each time.
import { fork } from 'node:child_process'
import { setPriority } from 'node:os'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { resolve } from 'node:path'
const args = process.argv.slice(2), opt = (k, d) => { const i = args.indexOf('--' + k); return i < 0 ? d : args[i + 1] }
if (process.send) {
  const from = f => import(pathToFileURL(resolve(process.env.ROOT, 'src', f)).href)
  const [{ World }, { createAI }, { DEFS, D }, { MAPS }, { FP, CELL }, { MISSIONS }, { MissionRun, allowed, forget, missionSetup }] = await Promise.all(['sim/world.ts', 'sim/ai.ts', 'sim/defs.ts', 'sim/maps.ts', 'sim/types.ts', 'story/missions.ts', 'story/run.ts'].map(from))
  const LIMIT = 40 * 1200, U = FP * CELL
  process.on('message', job => {
    forget(); const m = MISSIONS[job.k], w = new World(MAPS[m.map], job.seed, missionSetup(m)), run = new MissionRun(w, m), ai = m.ai ? createAI(1, m.ai, job.seed + 1, true) : null
    let r = job.seed * 7919 + 13; const dice = () => (r = (r * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff
    const id = e => DEFS[e.def].id, say = c => w.order({ player: 0, army: 0, ...c }), far = (e, p) => Math.hypot(e.x / U - p.x, e.y / U - p.y), met = {}, hits = []; let next = 60, hit = -9999, trained = 0, pushed = -9999
    const base = m.start.find(g => g.army === 0 && g.def === 'nef'), camp = m.start.filter(g => g.army === 0 && DEFS[D[g.def]].weapon).map(g => ({ x: g.x, y: g.y }))[0] ?? { x: 0, y: 0 }
    const all = () => [...w.entities.values()], troop = e => e.army === 0 && DEFS[e.def].kind === 'unit' && !DEFS[e.def].traits.includes('harvest') && !e.revenant
    const send = (us, p, kind = 'amove') => { if (us.length) say({ kind, units: us.map(e => e.id), x: Math.round(p.x * CELL), y: Math.round(p.y * CELL) }) }
    const place = def => { const d = DEFS[def], q = d.id === 'saline' ? w.map.salt.filter((s, i) => w.saltLeft[i] > 0).sort((a, b) => Math.hypot(a.x - base.x, a.y - base.y) - Math.hypot(b.x - base.x, b.y - base.y))[0] : base; let best = null, top = 1e9
      for (let y = 0; y < w.map.h; y++) for (let x = 0; x < w.map.w; x++) { const v = Math.hypot(x + d.w / 2 - q.x, y + d.h / 2 - q.y); if (v > 5 && v < top && w.canPlace(0, def, x, y)) { top = v; best = [x, y] } } return best }
    /** Money becomes what the goals ask for, then soldiers. */
    const shop = own => {
      const p = w.players[0], q = p.queues, has = i => own.filter(e => id(e) === i).length, can = i => allowed(m, i) && !w.locked(0, D[i]) && p.salt >= DEFS[D[i]].cost
      const ready = q['Bâtiments'][0]; if (ready?.ready) { const s = place(ready.def); if (s) say({ kind: 'place', def: ready.def, cx: s[0], cy: s[1] }); return true }
      for (const [i, { goal: g, optional }] of m.goals.entries()) if (g.kind === 'build' && !optional && !run.progress[i].done && can(g.def)) { const d = DEFS[D[g.def]], l = q[d.tab]; if (l.filter(o => o.def === D[g.def]).length < (d.kind === 'building' ? 1 : g.count - has(g.def))) { say({ kind: 'train', def: D[g.def] }); return true } }
      if (!ready && p.used > p.made && can('condenseur')) { say({ kind: 'train', def: D.condenseur }); return true }
      const need = m.goals.some(({ goal: g, optional }, i) => g.kind === 'build' && !optional && !run.progress[i].done)
      if (!need && q.Infanterie.length < 3) { const i = trained++ % 3 === 2 ? 'harponneur' : 'pelerin'; if (can(i)) { say({ kind: 'train', def: D[i] }); return true } }
      if (!need && q['Véhicules'].length < 2 && can('carene')) { say({ kind: 'train', def: D.carene }); return true }
      return false
    }
    const play = () => {
      const own = all().filter(e => e.army === 0), army = own.filter(troop); if (base && shop(own) && dice() < 0.6) return
      if (m.loop) { // hold one lighthouse per loop, then the first of the three ways
        const told = run.progress[2].done, lap = Math.floor(w.tick / (m.loop.seconds * 20)), q = w.map.relics[lap % 3]; send(army, told ? { x: m.goals[3].goal.x + 0.5, y: m.goals[3].goal.y + 0.5 } : { x: q.x + 0.5, y: q.y + 1.5 }); return
      }
      const i = m.goals.findIndex((g, i) => !g.optional && !run.progress[i].done && !run.progress[i].closed && g.goal.kind !== 'build' && g.goal.kind !== 'mine'); if (i < 0) return
      const g = m.goals[i].goal, foes = all().filter(e => e.army === 1), home = base ?? camp, c = army.length ? { x: army.reduce((n, e) => n + e.x / U, 0) / army.length, y: army.reduce((n, e) => n + e.y / U, 0) / army.length } : home
      const guest = foes.find(e => base && DEFS[e.def].weapon && DEFS[e.def].kind === 'unit' && w.sees(0, e.id) && own.some(b => DEFS[b.def].kind === 'building' && far(e, { x: b.x / U, y: b.y / U }) < 14))
      if (guest && w.tick > pushed + 160) { pushed = w.tick; send(army.filter(e => far(e, home) < 45), { x: guest.x / U, y: guest.y / U }); return }
      if (g.kind === 'survive') { // stand where the last goal was reached, or before the base; presents go where they are wanted
        const last = m.goals.slice(0, i).map(q => q.goal).filter(q => q.kind === 'reach').at(-1), cart = m.bearer && own.find(e => id(e) === m.bearer), at = cart ? { x: cart.x / U, y: cart.y / U } : last && !base ? last : base ? { x: base.x + 11, y: base.y } : c
        const gift = m.triggers.some(t => t.gift) && army.filter(e => !['pelerin', 'harponneur', 'fossoyeuse', 'carene'].includes(id(e))); if (gift && gift.length) send(gift, { x: w.map.w - 20, y: 34 })
        send(army.filter(e => !(gift || []).includes(e) && far(e, at) > 7), at); return
      }
      if (g.kind === 'relics') { const q = w.map.relics.filter((_, k) => w.relicOwner[k] !== 0).sort((a, b) => Math.hypot(a.x - c.x, a.y - c.y) - Math.hypot(b.x - c.x, b.y - c.y))[0]; if (q) send(army, { x: q.x + 0.5, y: q.y + 1.5 }); return }
      if (g.kind === 'reach') {
        const at = { x: g.x + 0.5, y: g.y + 0.5 }; if (m.hush) { const quiet = army.filter(e => id(e) === 'veuve'); send(quiet.length ? quiet : army, at); return }
        if (!m.bearer) { send(army, at); return }
        const carts = own.filter(e => id(e) === m.bearer); send(army, at); if (army.filter(e => far(e, at) < 12).length > army.length * 0.3 || w.tick > (met.cart ??= w.tick + 900)) send(carts, at, 'move'); return
      }
      const prey = foes.filter(e => !g.def || id(e) === g.def).sort((a, b) => far(a, c) - far(b, c))[0]; if (!prey) return // still to come
      const p = { x: prey.x / U, y: prey.y / U }, ready = !base || army.length >= (m.ai ? 26 : 8) || w.tick > 9600
      if (m.convoys) { const near = far(prey, c) < 22; if (near) say({ kind: 'attack', units: army.map(e => e.id), target: prey.id }); return }
      if (ready && w.tick > pushed + 200) { pushed = w.tick; send(army, p) }
    }
    while (run.status === 'playing' && w.tick < LIMIT) {
      if (w.tick >= next) { next = w.tick + job.slow * 20 + Math.floor(dice() * 50); play() }
      ai?.think(w); w.step(); run.update()
      run.progress.forEach((p, i) => { if (p.done && met[i] === undefined) met[i] = Math.round(w.tick / 20) })
      if (w.tick > hit + 600 && w.events.some(e => e.kind === 'death' && e.army === 0)) { hit = w.tick; hits.push(Math.round(w.tick / 20)) }
    }
    delete met.cart; process.send({ ...job, status: run.status === 'playing' ? 'late' : run.status, s: Math.round(w.tick / 20), left: all().filter(troop).length, lost: w.players[0].losses, kills: w.players[0].kills, met, hits, foes: all().filter(e => e.army === 1).length })
  })
} else {
  setPriority(19); process.env.ROOT = resolve(opt('root', fileURLToPath(new URL('..', import.meta.url))))
  const n = +opt('n', 5), only = opt('only', '1,2,3,4,5,6,7,8,9,10,11,12').split(',').map(Number), jobs = only.flatMap(k => Array.from({ length: n }, (_, i) => ({ k: k - 1, seed: 5 + i * 13, slow: +opt('slow', 3) }))), out = [], size = +opt('jobs', 2)
  await Promise.all(Array.from({ length: Math.min(size, jobs.length) }, () => new Promise(done => { const c = fork(fileURLToPath(import.meta.url), [], { execArgv: ['--no-warnings'] }), next = () => { const j = jobs.shift(); if (j) c.send(j); else { c.kill(); done() } }; c.on('message', r => { out.push(r); next() }); c.on('exit', k => { if (k) { console.log('crashed'); done() } }); next() })))
  const mid = l => l.sort((a, b) => a - b)[l.length >> 1]
  for (const k of only) {
    const l = out.filter(o => o.k === k - 1).sort((a, b) => a.seed - b.seed), won = l.filter(o => o.status === 'won'), goals = [...new Set(l.flatMap(o => Object.keys(o.met)))].sort((a, b) => a - b)
    console.log(`mission ${String(k).padStart(2)}: won ${won.length} of ${l.length}${l.some(o => o.status === 'late') ? ` (${l.filter(o => o.status === 'late').length} not over in 40 min)` : ''}, ${won.length ? `median ${mid(won.map(o => o.s))} s` : 'never'}, lost units ${mid(l.map(o => o.lost))}, left ${mid(l.map(o => o.left))}, kills ${mid(l.map(o => o.kills))}, first death ${mid(l.map(o => o.hits[0] ?? 0))} s, goals met at ${goals.map(g => `${+g + 1}: ${mid(l.map(o => o.met[g]).filter(v => v !== undefined))}`).join(', ')}`)
    if (args.includes('--v')) for (const o of l) console.log(`   seed ${o.seed} ${o.status} ${o.s} s, lost ${o.lost}, left ${o.left}, foes left ${o.foes}, met ${JSON.stringify(o.met)}`)
  }
}
