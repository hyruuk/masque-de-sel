// Plays whole games in real Chrome like a person would: real mouse and keys, slow hands, misclicks, and only what the screen shows.
// Usage: evening.mjs skirmish:MAP:LEVEL[:novice|player] ... mission:N ...   OUT=dist dir, SHOTS=dir for pictures, RUSH=5 speed of time, MAX=25 minutes of play, SEED=7
import puppeteer from 'puppeteer-core'
import { preview } from 'vite'
import { mkdirSync } from 'node:fs'
const { OUT = 'dist', SHOTS = 'captures/soiree' } = process.env, RUSH = +(process.env.RUSH ?? 5), MAX = +(process.env.MAX ?? 25), SEED = +(process.env.SEED ?? 7), nap = ms => new Promise(r => setTimeout(r, ms))
mkdirSync(SHOTS, { recursive: true })
const server = await preview({ preview: { port: 0 }, build: { outDir: OUT } }), url = server.resolvedUrls.local[0]
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', protocolTimeout: 60000, args: ['--disable-audio-output', '--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=gl-egl', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'] })
const clock = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`

/** What a person sees: own things, enemies in sight, the bar and the words. */
const LOOK = () => {
  const g = window.game, s = g.session, m = s?.sim; if (!m) return { over: 'none' }
  const own = [], foes = [], DEF = Object.entries(g.D), name = d => DEF[d][0]
  for (const e of m.entities.values()) { const q = { id: e.id, def: name(e.def), x: e.x / g.FP, y: e.y / g.FP, hp: e.hp, order: e.order, cargo: e.cargo, built: e.built, target: e.target }; if (e.army === 0) own.push(q); else if (e.army === 1 && m.sees(0, e.id)) foes.push(q) }
  const all = [0, 0, 0, 0]; for (const e of m.entities.values()) if (e.army >= 0) all[e.army * 2 + (e.def > 7 ? 1 : 0)]++
  const t = document.getElementById('talk'), p = m.players[0]
  return { t: m.tick / 20, bearer: s.setup.mission?.bearer, over: s.over, open: g.screens.open, salt: p.salt, mined: m.players.map(q => q.mined), made: p.made, used: p.used, kills: m.players.map(q => q.kills), q: Object.fromEntries(Object.entries(p.queues).map(([k, v]) => [k, v.map(i => ({ def: name(i.def), ready: i.ready }))])), own, foes, ghosts: m.ghosts(0).map(q => ({ def: name(q.def), x: q.x / g.FP, y: q.y / g.FP })),
    all, goal: g.hud.goalAt(), goals: s.run?.progress.map(q => `${q.value}/${q.max}`), relics: m.map.relics.map((r, i) => ({ x: (r.x + .5) * 62, y: (r.y + .5) * 62, own: m.relicOwner[i], seen: m.fog[0][r.y * m.map.w + r.x] })), wrecks: m.map.wrecks.map((r, i) => ({ x: (r.x + .5) * 62, y: (r.y + .5) * 62, own: m.wreckTaken[i], seen: m.fog[0][r.y * m.map.w + r.x] })),
    talk: t.hidden ? '' : t.textContent, feed: [...document.querySelectorAll('#feed div')].map(d => d.textContent), selected: g.view.selected.size, w: m.map.w * 62, h: m.map.h * 62, salts: m.map.salt.filter((q, i) => m.saltLeft[i] > 0).length, lock: Object.fromEntries(DEF.map(([k, d]) => [k, m.locked(0, d)])), allow: Object.fromEntries(DEF.map(([k]) => [k, s.allows(k)])) }
}
const SITE = id => {
  const g = window.game, m = g.sim, d = g.D[id], SIZE = { condenseur: [4, 3], saline: [6, 5], dortoir: [6, 4], chantier: [6, 5], phare: [2, 2], forge: [5, 4], reliquaire: [4, 4] }, [w, h] = SIZE[id], n = [...m.entities.values()].find(e => e.def === g.D.nef && e.army === 0); if (!n) return null
  const nx = n.x / g.FP / 62, ny = n.y / g.FP / 62, salt = m.map.salt.filter((q, i) => m.saltLeft[i] > 0 && m.fog[0][q.y * m.map.w + q.x]).sort((a, b) => Math.hypot(a.x - nx, a.y - ny) - Math.hypot(b.x - nx, b.y - ny))[0]; let best = null, record = 1e9
  for (let y = 0; y < m.map.h - h; y++) for (let x = 0; x < m.map.w - w; x++) { if (!m.canPlace(0, d, x, y)) continue; const cx = x + w / 2, cy = y + h / 2, v = id === 'saline' && salt ? Math.hypot(cx - salt.x, cy - salt.y) : Math.hypot(cx - nx, cy - ny) + (id === 'phare' ? -2 * Math.hypot(cx - nx, cy - ny) : 0); if (v < record) { record = v; best = [cx * 62, cy * 62] } }
  return best
}

async function evening(spec) {
  const [kind, what, level = 'mousse', skill = level === 'mousse' ? 'novice' : 'player'] = spec.split(':'), tag = spec.replaceAll(':', '-'), slow = skill === 'novice' ? 1.7 : 0.8, notes = [], say = (...a) => notes.push(a.join(' ')); let shots = 0, chance = SEED * 7919 + 13
  const dice = () => (chance = (chance * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff
  const p = await browser.newPage({ type: 'window' }); await p.setViewport({ width: 1536, height: 864 }); p.on('pageerror', e => say('PAGE ERROR', e.message)); p.on('console', m => m.type() === 'error' && say('CONSOLE', m.text(), m.location()?.url ?? ''))
  await p.goto(url); await p.waitForFunction('window.game && !document.querySelector("#load")', { timeout: 60000 }); await nap(300)
  const press = async t => { const h = await p.evaluateHandle(t => [...document.querySelectorAll(window.game.screens.open ? '#screen button' : 'button')].find(b => b.offsetParent && b.textContent.trim().startsWith(t)), t); if (!h.asElement()) { say(`no button « ${t} »`); return false } await h.click().catch(e => say('click', t, e.message.slice(0, 80))); return true }
  const shot = async n => { await p.screenshot({ path: `${SHOTS}/${tag}-${String(++shots).padStart(2, '0')}-${n}.jpg`, type: 'jpeg', quality: 78 }) }, wait = s => nap((s * 1000) / RUSH), at = (x, y) => p.evaluate((x, y) => { const g = window.game, r = document.querySelector('#field canvas').getBoundingClientRect(), K = Math.sin(50 * Math.PI / 180); return [r.left + r.width / 2 + (x - g.cam.x) * g.cam.zoom, r.top + r.height / 2 + (y * K - g.cam.y) * g.cam.zoom] }, x, y)
  if (kind === 'skirmish') { await p.evaluate(s => { const g = window.game, o = g.start; Math.random = (r => () => (r = (r * 16807) % 2147483647) / 2147483647)(s * 48271 + 11) }, SEED); await press('Escarmouche'); await p.click(`[data-level=${level}]`); await p.click(`[data-map=${what}]`); await press('Au combat') }
  else { await p.evaluate(i => window.game.mission(i), +what - 1) }
  await p.waitForFunction('document.body.dataset.screen === "play" && !window.game.screens.open', { timeout: 20000 }); await nap(200)
  if (await p.evaluate(() => { const o = window.game.view.post; if (!o || o.size) return false; const a = o.app; a.ticker.remove(Object.getPrototypeOf(a).render, a); a.ticker.add(a.render, a, -25); return true })) say('BLACK WORLD: the picture passes never ran; patched in this page only');
  await p.evaluate(r => { window.game.rush = r }, RUSH)
  // the watcher: samples the page five times a second of play
  await p.evaluate(() => {
    const w = window.watch = { talk: [], shots: 0, quiet: 0, longest: 0, longestAt: 0, last: 0, hidden: 0, loud: 0, alerts: [], builds: [], lost: [], idle: {}, firsts: {}, boards: {} }, g = window.game, NAMES = Object.keys(g.D); let line = '', tick0 = 0
    const orig = g.hud.events.bind(g.hud); g.hud.events = l => { const T = g.sim.tick / 20; for (const e of l) { const id = NAMES[e.def]
      if (e.kind === 'shot') { w.last = T; w.shots++; const r = document.querySelector('#talk'); if (g.view.lit(e.x, e.y)) { const c = document.querySelector('#field canvas').getBoundingClientRect(), sx = c.left + c.width / 2 + (e.x - g.cam.x) * g.cam.zoom, sy = c.top + c.height / 2 + (e.y * .766 - g.cam.y) * g.cam.zoom; if (sx > c.left && sx < c.right && sy > c.top && sy < c.bottom) { w.loud++; if (!r.hidden) { const q = r.getBoundingClientRect(); if (sx > q.left && sx < q.right && sy > q.top && sy < q.bottom) w.hidden++ } } } }
      if (T - w.last > w.longest) { w.longest = T - w.last; w.longestAt = T }
      if (e.army === 0 && e.kind === 'underattack') w.alerts.push(T); if (e.kind === 'built' && e.army === 0) w.builds.push(`${id} ${Math.floor(T)}`); if (e.kind === 'death' && (g.sim.entities.get(e.id) || true) && (e.def < 8 || id === 'racleuse')) w.lost.push(`${e.army ? 'ennemi' : 'nous'}:${id} ${Math.floor(T)}`); if (e.kind === 'boarded' || e.kind === 'promoted') { const k = `${e.kind} ${e.army ? 'ennemi' : 'nous'}`; w.boards[k] = (w.boards[k] ?? 0) + 1 } if (e.army === 0 && !w.firsts[e.kind]) w.firsts[e.kind] = Math.floor(T) }
      const t = document.querySelector('#talk'), now = t.hidden ? '' : t.textContent; if (now !== line) { if (line) w.talk.push([Math.round(tick0), +(T - tick0).toFixed(1), line.slice(0, 60)]); line = now; tick0 = T }
      if (g.sim.tick % 400 === 0) for (const e of g.sim.entities.values()) if (e.army === 0 && NAMES[e.def] === 'racleuse') { const o = w.idle[e.id]; if (o && Math.abs(o.x - e.x) + Math.abs(o.y - e.y) < 5120 && o.c === e.cargo) o.n++; w.idle[e.id] = { x: e.x, y: e.y, c: e.cargo, n: o?.n ?? 0 } }
      return orig(l) }
  })
  const box = await (await p.$('#field canvas')).boundingBox(), mini = await (await p.$('#map')).boundingBox(), rand = n => (dice() - 0.5) * 2 * n
  const click = async (x, y, o) => { await p.mouse.move(x, y, { steps: 3 }); await wait(0.15 * slow); await p.mouse.click(x, y, o) }
  const card = async id => { const tab = ['pelerin', 'harponneur', 'fossoyeuse', 'veuve'].includes(id) ? 'Infanterie' : ['condenseur', 'saline', 'dortoir', 'chantier', 'phare', 'forge', 'reliquaire'].includes(id) ? 'Bâtiments' : 'Véhicules'; const on = await p.$eval(`[data-tab="${tab}"]`, b => b.getAttribute('aria-pressed') === 'true'); if (!on) { await p.click(`[data-tab="${tab}"]`).catch(() => {}); await wait(0.4 * slow) } await p.click(`[data-def=${id}] .card`).catch(e => say('card', id, e.message.slice(0, 60))) }
  const mapClick = async (x, y, s, button = 'left') => click(mini.x + (x / s.w) * mini.width, mini.y + (y / s.h) * mini.height, { button })
  const troops = async () => { await p.keyboard.down('Control'); await p.keyboard.press('a'); await p.keyboard.up('Control'); await wait(0.3 * slow) }
  const send = async (x, y, s) => { await troops(); await mapClick(x, y, s); await wait(0.4 * slow); const q = await at(x, y); await click(Math.max(box.x + 40, Math.min(box.x + box.width - 40, q[0] + rand(20))), Math.max(box.y + 40, Math.min(box.y + box.height - 60, q[1] + rand(20))), { button: 'right' }) }
  const novice = skill === 'novice', PLAN = novice ? ['condenseur', 'saline', 'dortoir', 'chantier', 'condenseur', 'phare', 'forge'] : ['condenseur', 'saline', 'dortoir', 'condenseur', 'chantier', 'phare', 'condenseur', 'saline', 'forge', 'dortoir', 'chantier', 'condenseur', 'reliquaire'], ARMY = novice ? ['pelerin', 'pelerin', 'harponneur'] : ['pelerin', 'harponneur', 'pelerin', 'harponneur', 'fossoyeuse'], CARS = novice ? ['carene'] : ['carene', 'carene', 'brulesel', 'penitent', 'carene', 'bombarde'], MANY = novice ? 14 : 20
  let s = await p.evaluate(LOOK), minute = 0, sent = -99, turn = 0, alarm = 0, scout = 0, placed = 0, eyes = 0, nextShot = 150; const enemy = { x: 0, y: 0 }; say(`== ${spec} rush ${RUSH}`); await wait(4); await shot('debut')
  const start = s.own.find(e => e.def === 'nef') ?? s.own[0]; enemy.x = s.w - start.x; enemy.y = s.h - start.y
  for (;;) {
    s = await p.evaluate(LOOK); if (s.over) break; if (s.open) { say('a page is open at', clock(s.t)); await press('Reprendre') }
    if (s.t > MAX * 60) { say('STILL GOING after', MAX, 'minutes'); break }
    const armed = s.own.filter(e => !['nef', 'condenseur', 'saline', 'dortoir', 'chantier', 'phare', 'forge', 'reliquaire', 'racleuse'].includes(e.def)), count = id => s.own.filter(e => e.def === id).length + (s.q['Bâtiments'].some(q => q.def === id) ? 1 : 0)
    if (s.t / 60 > minute) { minute++; const c = {}; for (const e of s.own) c[e.def] = (c[e.def] ?? 0) + 1; say(`${clock(s.t)} sel ${s.salt} miné ${s.mined.join('/')} énergie ${s.used}/${s.made} nous ${s.all[0]}b ${s.all[1]}u ennemi ${s.all[2]}b ${s.all[3]}u tués ${s.kills.join('/')} ${s.goals ? 'buts ' + s.goals.join(' ') : ''} ${Object.entries(c).map(q => q.join(' ')).join(', ')}`) }
    if (s.t > nextShot) { nextShot += 150; await shot(`t${Math.round(s.t)}`) }
    // 1. the bar
    const ready = s.q['Bâtiments'].find(q => q.ready), idle = !s.q['Bâtiments'].length, bases = s.own.some(e => e.def === 'nef')
    if (ready) { const spot = await p.evaluate(SITE, ready.def); if (spot) { await card(ready.def); await wait(0.6 * slow); await p.evaluate(q => window.game.input.center(...q), spot); const [x, y] = await at(...spot); if (dice() < 0.15) { await click(x + 400, y + 200); await wait(0.6) } await click(x, y); if (placed++ === 0) { await wait(1); await shot('premier-batiment') } } else say('no site for', ready.def, clock(s.t)) }
    else if (idle && bases) { const done = {}, next = PLAN.find(id => { done[id] = (done[id] ?? 0) + 1; return s.allow[id] && count(id) < done[id] }); const low = s.used > s.made && s.allow.condenseur ? 'condenseur' : next; if (low && !s.lock[low] && s.salt >= ({ condenseur: 300, saline: 1100, dortoir: 400, chantier: 800, phare: 550, forge: 900, reliquaire: 1300 })[low]) { await wait(0.8 * slow); await card(low) } }
    await wait(0.5 * slow)
    if (s.own.some(e => e.def === 'dortoir') && s.q.Infanterie.length < 3 && s.salt > 200) { const id = ARMY[turn++ % ARMY.length]; if (s.allow[id] && !s.lock[id]) for (let k = 0; k < (novice ? 3 : 4); k++) { await card(id); await wait(0.25 * slow) } }
    if (s.own.some(e => e.def === 'chantier') && s.q['Véhicules'].length < 2 && s.salt > 700) { const poor = s.own.filter(e => e.def === 'racleuse').length < (novice ? 2 : 4), id = poor && s.salts ? 'racleuse' : CARS[turn % CARS.length]; if (s.allow[id] && !s.lock[id]) await card(id) }
    // 2. the war
    const home = s.own.find(e => e.def === 'nef'), raid = home && s.foes.find(e => Math.hypot(e.x - home.x, e.y - home.y) < 1500 && e.def !== 'skiff'), beaten = home && armed.length < 7
    if (raid && s.t - alarm > 12) { alarm = s.t; await p.keyboard.press(' '); await wait(0.8 * slow); if (!eyes++) await shot('attaque'); await send(raid.x, raid.y, s) }
    else if (kind === 'mission' && s.goal && s.t - sent > 9 && armed.length && !beaten) { sent = s.t; await send(s.goal.x, s.goal.y, s)
      const cart = s.bearer && s.goals?.[0]?.split('/')[0] === s.goals?.[0]?.split('/')[1] && s.own.find(e => e.def === s.bearer) // the cart to escort is not part of the army: pick it by hand
      if (cart && Math.hypot(cart.x - s.goal.x, cart.y - s.goal.y) > 400) { await mapClick(cart.x, cart.y, s); await wait(0.5 * slow); await click(...await at(cart.x, cart.y)); await wait(0.4 * slow); if ((await p.evaluate(LOOK)).selected !== 1) say('cart not picked', clock(s.t)); await mapClick(s.goal.x, s.goal.y, s, 'right') } }
    else if (kind === 'mission' && !s.goal && s.t - sent > 20 && armed.length > 4 && s.foes.length) { sent = s.t; const f = s.foes.find(e => e.def === 'nef') ?? s.foes[0]; await send(f.x, f.y, s) }
    else if (s.t - sent > 25 && armed.length >= MANY) { sent = s.t; const g = s.ghosts.find(q => q.def === 'nef') ?? s.ghosts[0] ?? s.foes.find(e => ['nef', 'saline', 'dortoir', 'condenseur', 'chantier'].includes(e.def)) ?? enemy; await send(g.x, g.y, s) }
    else if (!novice && armed.length > 5 && s.t > 60 && s.t - scout > 60) { scout = s.t; const r = s.relics.filter(r => r.own !== 0).sort((a, b) => Math.hypot(a.x - start.x, a.y - start.y) - Math.hypot(b.x - start.x, b.y - start.y))[0]; if (r && armed.length < MANY) await send(r.x, r.y, s) }
    await wait(1.2 * slow)
  }
  await p.evaluate(() => { window.game.rush = 1 }); say(`END ${s.over || 'none'} at ${clock(s.t)}`); await shot('fin-champ'); if (s.over) { await p.waitForFunction('window.game.screens.open', { timeout: 9000 }).catch(() => say('NO END SCREEN')); await nap(1500); await shot('fin-1'); await press('Passer').catch(() => {}); await nap(400); await shot('fin-2'); say('end page:', await p.$eval('#screen', e => e.innerText.replace(/\s+/g, ' ').slice(0, 700))); say('save:', await p.evaluate(() => localStorage.getItem('masque-de-sel') ?? 'nothing')) }
  const w = await p.evaluate(() => window.watch); say('longest silence', w.longest.toFixed(0), 's, ending', clock(w.longestAt)); say('shots on screen', w.loud, 'under the dialogue', w.hidden); say('alerts', w.alerts.map(clock).join(' ')); say('firsts', JSON.stringify(w.firsts)); say('boarding and ranks', JSON.stringify(w.boards)); say('built', w.builds.join(', ')); say('lost', w.lost.join(', ')); say('idle harvesters', Object.entries(w.idle).filter(q => q[1].n).map(([k, q]) => `${k}: ${q.n * 20} s`).join(', ') || 'none')
  say('words ' + w.talk.map(([t, d, l]) => `[${clock(t)} ${d}s ${l}]`).join(' '))
  await press('Menu') || (await p.keyboard.press('Escape'), await nap(200), await press('Quitter la partie')); await nap(2500); say('title page back:', await p.evaluate(() => document.body.dataset.screen + ' ' + (document.querySelector('.menu')?.innerText.replace(/\s+/g, ' ') ?? 'NO MENU'))); await p.close(); console.log(notes.join('\n') + '\n')
}
const jobs = process.argv.slice(2), at = +(process.env.JOBS ?? 3); try { await Promise.all(Array.from({ length: Math.min(at, jobs.length) }, async () => { for (let j; (j = jobs.shift());) await evening(j).catch(e => console.log(j, 'CRASH', e.stack.split('\n').slice(0, 4).join(' '))) })) } finally { await browser.close(); await server.close() }
