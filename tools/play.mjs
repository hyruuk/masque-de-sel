// Plays the built game in real Chrome with real mouse, keys and fingers, and checks what each control did.
// Usage: play.mjs [controls] [placing] [resume] [camera] [mission] [voices] [touch] [bench]   (all by default). OUT=dir to test another build.
import puppeteer from 'puppeteer-core'
import { preview } from 'vite'
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
mkdirSync('captures', { recursive: true })
const want = new Set(process.argv.slice(2)), run = k => !want.size || want.has(k), wait = ms => new Promise(r => setTimeout(r, ms))
const server = await preview({ preview: { port: 0 }, build: { outDir: process.env.OUT ?? 'dist' } }), url = server.resolvedUrls.local[0], errors = [], failed = []; let passed = 0
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--disable-audio-output', '--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=gl-egl'] })
const open = async (w, h, d = 1, q = '', touch = false) => {
  const p = await browser.newPage(); await p.setViewport({ width: w, height: h, deviceScaleFactor: d, hasTouch: touch, isMobile: touch }); p.on('pageerror', e => errors.push(e.message)); p.on('console', m => m.type() === 'error' && errors.push(`${m.text()} ${m.location()?.url ?? ''}`))
  await p.evaluateOnNewDocument(() => { try { const s = JSON.parse(localStorage.getItem('masque-de-sel') ?? '{}'); s.options = { ...s.options, tuto: false }; localStorage.setItem('masque-de-sel', JSON.stringify(s)) } catch { /* no storage */ } }) // the tutorial stops the clock while it waits
  await p.goto(url + q); await p.waitForFunction('window.game && !document.querySelector("#load")', { timeout: 60000 }); await wait(300); return p
}
const check = async (name, f) => { try { await f(); passed++; console.log('  ok  ', name) } catch (e) { failed.push(name); console.log('  FAIL', name, '\n       ', String(e.message).split('\n').slice(0, 3).join(' ')) } }
/** Clicks a button by its visible text. */
const press = async (p, text) => { const h = await p.evaluateHandle(t => [...document.querySelectorAll('button')].find(b => b.offsetParent && b.textContent.trim().startsWith(t)), text); assert.ok(h.asElement(), `no button « ${text} »`); await h.click() }
const playing = async p => { await p.waitForFunction('document.body.dataset.screen === "play" && !window.game.screens.open', { timeout: 15000 }); await wait(250) }
const units = (p, f) => p.evaluate(f => { const g = window.game, test = new Function('e', `return ${f}`); return [...g.sim.entities.values()].filter(e => test(e)).map(e => ({ id: e.id, def: e.def, x: e.x / g.FP, y: e.y / g.FP, order: e.order, hp: e.hp, built: e.built })) }, f)
const at = (p, x, y) => p.evaluate((x, y) => { const g = window.game, r = document.querySelector('#field canvas').getBoundingClientRect(), K = Math.sin(50 * Math.PI / 180); return [r.left + r.width / 2 + (x - g.cam.x) * g.cam.zoom, r.top + r.height / 2 + (y * K - g.cam.y) * g.cam.zoom] }, x, y)
const picked = p => p.evaluate(() => [...window.game.view.selected]), advance = (p, s) => p.evaluate(s => window.game.advance(s), s), center = (p, x, y) => p.evaluate((x, y) => window.game.input.center(x, y), x, y)
/** Middle of the nearest free footprint round the Nef, in px. */
const site = (p, id) => p.evaluate(id => { const g = window.game, d = g.D[id], [w, h] = { condenseur: [4, 3], saline: [6, 4], dortoir: [6, 3] }[id], n = [...g.sim.entities.values()].find(e => e.def === g.D.nef && e.army === 0), x = Math.round(n.x / g.FP / 62), y = Math.round(n.y / g.FP / 62); for (let r = 4; r < 15; r++) for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) if (g.sim.canPlace(0, d, x + i, y + j)) return [(x + i + w / 2) * 62, (y + j + h / 2) * 62]; return null }, id)

try {
  if (run('controls')) {
    console.log('controls'); const p = await open(1600, 1000)
    await check('title page, skirmish page, start', async () => { await press(p, 'Escarmouche'); await p.click('[data-level=mousse]'); await p.click('[data-map^=estran]'); await press(p, 'Au combat'); await playing(p) })
    const field = await (await p.$('#field canvas')).boundingBox(), D = await p.evaluate(() => window.game.D), foot = `e.army === 0 && (e.def === ${D.pelerin} || e.def === ${D.harponneur})`
    const purse = () => p.evaluate(() => [window.game.sim.players[0].salt, window.game.sim.players[0].queues['Bâtiments'].length])
    await check('build button starts a Condenseur and takes the salt', async () => { const a = await purse(); await p.click('[data-def=condenseur] .card'); for (let k = 0; k < 20 && (await purse())[0] >= a[0]; k++) await wait(150); const b = await purse(); assert.ok(b[0] < a[0] && b[1] === 1, `${a} -> ${b}`) })
    await check('right click on the button cancels and pays back', async () => { await p.click('[data-def=condenseur] .card', { button: 'right' }); await wait(250); const b = await purse(); assert.ok(b[0] >= 5000 && b[1] === 0, String(b)) })
    await check('locked button gives a reason', async () => { await p.click('[data-def=forge] .card'); await wait(120); assert.match(await p.$eval('#feed', e => e.textContent), /Forge aux os\s: /) })
    const raise = async id => {
      await p.click('[data-tab="Bâtiments"]'); await p.click(`[data-def=${id}] .card`); await wait(200); await advance(p, 24); await wait(250); assert.ok(await p.$(`[data-def=${id}].ready`), `${id} not ready`); await p.click(`[data-def=${id}] .card`); await wait(60)
      const spot = await site(p, id); assert.ok(spot, `no place for ${id}`); await center(p, ...spot); const [x, y] = await at(p, ...spot); await p.mouse.move(x - 40, y, { steps: 3 }); await p.mouse.move(x, y, { steps: 3 }); await wait(80); await p.screenshot({ path: `captures/jeu-pose-${id}.png` }); await p.mouse.click(x, y); await wait(300); assert.equal((await units(p, `e.army === 0 && e.def === ${D[id]}`)).length, 1, `${id} not placed`)
    }
    await check('finished building: ready state, ghost, placed by click', () => raise('condenseur'))
    const home = async () => { await p.mouse.move(field.x + 500, field.y + 500); await p.keyboard.press('n'); await wait(120) }
    const box = async list => { const xs = [], ys = []; for (const u of list) { const [x, y] = await at(p, u.x, u.y); xs.push(x); ys.push(y) } await p.mouse.move(Math.min(...xs) - 26, Math.min(...ys) - 40); await p.mouse.down(); await p.mouse.move(Math.max(...xs) + 26, Math.max(...ys) + 24, { steps: 8 }); await p.mouse.up(); await wait(120) }
    await check('N returns to the base; a frame selects troops', async () => { await home(); const l = await units(p, foot); assert.ok(l.length > 3, `${l.length} soldiers`); await center(p, l[0].x, l[0].y); await wait(60); await box(l); const s = await picked(p); assert.ok(s.length >= l.length, `${s.length} of ${l.length}`) })
    const mates = (l, o) => assert.ok(l.filter(u => u.order === o).length >= l.length * 0.7, `${o}: ${l.map(u => u.order).join()}`)
    await check('right click: they advance and fight', async () => { const [u] = await units(p, foot), [x, y] = await at(p, u.x + 240, u.y - 160); await p.mouse.click(x, y, { button: 'right' }); await wait(200); mates(await units(p, foot), 'amove') })
    await check('double right click: retreat', async () => { await wait(500); const [u] = await units(p, foot), [x, y] = await at(p, u.x - 160, u.y + 60); await p.mouse.click(x, y, { button: 'right' }); await p.mouse.click(x, y, { button: 'right' }); await wait(200); mates(await units(p, foot), 'move') })
    await check('S stops, H holds', async () => { await p.keyboard.press('s'); await wait(150); mates(await units(p, foot), 'idle'); await p.keyboard.press('h'); await wait(150); mates(await units(p, foot), 'hold') })
    await check('A then click: advance, cursor changes', async () => { await p.keyboard.press('a'); const [u] = await units(p, foot), [x, y] = await at(p, u.x + 120, u.y - 120); await p.mouse.move(x, y); await wait(60); assert.equal(await p.$eval('#field canvas', c => c.dataset.cursor), 'amove'); await p.mouse.click(x, y); await wait(150); mates(await units(p, foot), 'amove') })
    await check('Ctrl+2 makes a group, 2 recalls it, twice centres', async () => { const n = (await picked(p)).length; await p.keyboard.down('Control'); await p.keyboard.press('2'); await p.keyboard.up('Control'); await p.mouse.click(field.x + 30, field.y + 330); await wait(80); assert.equal((await picked(p)).length, 0, 'empty click'); await p.keyboard.press('2'); await wait(80); assert.equal((await picked(p)).length, n); await wait(500); await center(p, 4000, 1000); await p.keyboard.press('2'); await p.keyboard.press('2'); await wait(80); assert.ok((await p.evaluate(() => window.game.cam.x)) < 3000, 'centre') })
    await check('click selects one, Shift+click adds, double click takes the type', async () => { await p.keyboard.press('s'); await wait(700); const l = (await units(p, `e.army === 0 && e.def === ${D.pelerin}`)).sort((a, b) => a.x - b.x), a = l[0], b = l[l.length - 1]; await p.mouse.click(...await at(p, a.x, a.y - 14)); await wait(60); assert.equal((await picked(p)).length, 1, 'one'); await p.keyboard.down('Shift'); await p.mouse.click(...await at(p, b.x, b.y - 14)); await p.keyboard.up('Shift'); await wait(60); assert.equal((await picked(p)).length, 2, 'two'); await wait(500); await p.mouse.click(...await at(p, a.x, a.y - 14), { count: 2 }); await wait(80); assert.ok((await picked(p)).length > 2, 'type') })
    await check('Ctrl+A takes the whole army', async () => { await p.keyboard.down('Control'); await p.keyboard.press('a'); await p.keyboard.up('Control'); await wait(80); assert.ok((await picked(p)).length >= (await units(p, foot)).length) })
    await check('arrows, screen edge, middle drag move the map', async () => { const cam = () => p.evaluate(() => ({ ...window.game.cam })); await center(p, 2500, 2000); let a = await cam(); await p.keyboard.down('ArrowRight'); await wait(300); await p.keyboard.up('ArrowRight'); let b = await cam(); assert.ok(b.x > a.x + 50, 'arrow'); await p.mouse.move(field.x + 400, 2); await wait(1100); a = await cam(); assert.ok(a.y < b.y - 50, 'edge'); await p.mouse.move(field.x + 600, field.y + 500); await p.mouse.down({ button: 'middle' }); await p.mouse.move(field.x + 400, field.y + 400, { steps: 5 }); await p.mouse.up({ button: 'middle' }); b = await cam(); assert.ok(b.x > a.x + 100, 'middle') })
    await check('wheel zooms on the pointer', async () => { const g = () => p.evaluate(() => ({ ...window.game.input.ground({ x: 700, y: 480 }), z: window.game.cam.zoom })); await p.mouse.move(field.x + 700, field.y + 480); const a = await g(); await p.mouse.wheel({ deltaY: -200 }); await wait(80); const b = await g(); assert.ok(b.z > a.z, 'zoom'); assert.ok(Math.hypot(a.x - b.x, a.y - b.y) < 6, 'drift'); await p.mouse.wheel({ deltaY: 200 }) })
    await check('minimap click moves the view', async () => { const m = await (await p.$('#map')).boundingBox(); await p.mouse.click(m.x + m.width * 0.8, m.y + m.height * 0.3); await wait(80); assert.ok((await p.evaluate(() => window.game.cam.x)) > 3000) })
    await check('Racleuse: right click on salt harvests', async () => {
      const [r] = await units(p, `e.army === 0 && e.def === ${D.racleuse}`); assert.ok(r, 'no Racleuse'); await center(p, r.x, r.y); await wait(60); await p.mouse.click(...await at(p, r.x, r.y - 20)); await wait(80)
      const c = await p.evaluate(({ x, y }) => { const s = window.game.sim, w = s.map.w; return s.map.salt.filter((q, i) => s.saltLeft[i] > 0 && s.fog[0][q.y * w + q.x]).sort((a, b) => Math.hypot(a.x * 62 - x, a.y * 62 - y) - Math.hypot(b.x * 62 - x, b.y * 62 - y))[0] }, r); await center(p, c.x * 62, c.y * 62); await wait(60); const [x, y] = await at(p, c.x * 62 + 31, c.y * 62 + 31); await p.mouse.move(x, y); await wait(80); assert.equal(await p.$eval('#field canvas', c => c.dataset.cursor), 'harvest'); await p.mouse.click(x, y, { button: 'right' }); await wait(200); assert.equal((await units(p, `e.id === ${r.id}`))[0].order, 'harvest')
    })
    await check('Saline and Dortoir, five Pèlerins queued, rally point', async () => {
      await advance(p, 5); await raise('saline'); await advance(p, 5); await raise('dortoir'); await advance(p, 6); await p.click('[data-tab="Infanterie"]'); const n = (await units(p, foot)).length; for (let i = 0; i < 5; i++) { await p.click('[data-def=pelerin] .card'); await wait(60) } await wait(200); assert.equal(await p.$eval('[data-def=pelerin] .count', e => e.textContent), '5')
      const [d] = await units(p, `e.army === 0 && e.def === ${D.dortoir}`); await center(p, d.x, d.y); await wait(60); await p.mouse.click(...await at(p, d.x, d.y)); await wait(100); await p.mouse.click(...await at(p, d.x + 60, d.y + 230), { button: 'right' }); await wait(200); assert.ok(await p.evaluate(id => window.game.sim.entities.get(id).rally, d.id), 'no rally'); await p.screenshot({ path: 'captures/jeu-base.png' }); await advance(p, 24); assert.ok((await units(p, foot)).length >= n + 4, 'not trained')
    })
    await check('repair and sell modes', async () => { await p.click('#repair'); assert.equal(await p.$eval('#repair', b => b.getAttribute('aria-pressed')), 'true'); await p.mouse.move(field.x + 500, field.y + 500); await p.keyboard.press('Escape'); const [c] = await units(p, `e.army === 0 && e.def === ${D.condenseur}`); await center(p, c.x, c.y); await wait(60); await p.keyboard.press('v'); await p.mouse.click(...await at(p, c.x, c.y)); await wait(300); assert.equal((await units(p, `e.id === ${c.id}`)).length, 0) })
    await check('Escape pauses, the clock stops, resume', async () => { await p.keyboard.press('Escape'); await wait(150); const t = await p.evaluate(() => window.game.sim.tick); await wait(300); assert.equal(await p.evaluate(() => window.game.sim.tick), t); await press(p, 'Commandes'); await p.screenshot({ path: 'captures/jeu-commandes.png' }); await press(p, 'Retour'); await press(p, 'Réglages'); await press(p, 'Retour'); await press(p, 'Reprendre'); await p.waitForFunction(t => window.game.sim.tick > t, { timeout: 3000 }, t) })
    await check('Space goes to the last alert', async () => { await p.evaluate(() => window.game.hud.alert(3000, 1500)); await p.keyboard.press(' '); await wait(80); assert.ok(Math.abs((await p.evaluate(() => window.game.cam.x)) - 3000) < 400) })
    await check('no building left: defeat, numbers, replay', async () => { for (const b of await units(p, `e.army === 0 && [${D.nef},${D.saline},${D.dortoir},${D.phare}].includes(e.def)`)) { await center(p, b.x, b.y); await wait(60); await p.keyboard.press('v'); await p.mouse.click(...await at(p, b.x, b.y)); await wait(250) } await wait(4200); assert.match(await p.$eval('#screen', e => e.textContent), /Défaite/); await p.screenshot({ path: 'captures/jeu-defaite.png' }); await press(p, 'Rejouer'); await playing(p) })
    await p.close()
  }
  if (run('placing')) {
    console.log('placing'); const p = await open(1600, 1000, 1, '?partie=mousse&carte=' + (process.env.MAP ?? 'estran')), D = await p.evaluate(() => { window.game.sim.players[0].salt = 60000; return window.game.D }), field = await (await p.$('#field canvas')).boundingBox(), count = async () => (await units(p, `e.army === 0 && e.built !== undefined && [${D.condenseur},${D.saline},${D.dortoir},${D.chantier},${D.phare},${D.forge},${D.reliquaire}].includes(e.def)`)).length
    let seed = 5, refused = 0; const dice = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff
    await check('ten buildings by quick rough clicks, none refused', async () => {
      await p.click('[data-tab="Bâtiments"]')
      for (const id of ['condenseur', 'saline', 'dortoir', 'condenseur', 'chantier', 'phare', 'condenseur', 'forge', 'condenseur', 'reliquaire']) {
        await advance(p, 6); await p.evaluate(() => { window.game.sim.players[0].salt = 9000 }); await wait(250); const n = await count(); await p.click(`[data-def=${id}] .card`); await wait(120); await advance(p, 26); await wait(200); await p.keyboard.press('n'); await p.click(`[data-def=${id}] .card`)
        const x = field.x + field.width * (0.5 + (dice() - 0.5) * 0.7), y = field.y + field.height * (0.5 + (dice() - 0.5) * 0.7); await p.mouse.move(x, y, { steps: 2 }); if (id === 'dortoir' || id === 'forge') await p.screenshot({ path: `captures/jeu-pose-${id}.png` }); await p.mouse.click(x, y); await wait(250)
        if (await count() !== n + 1) { refused++; console.log('       refused:', id, Math.round(x), Math.round(y), await p.$eval('#feed', e => e.textContent)); await p.click(`[data-def=${id}] .card`, { button: 'right' }) }
      }
      await advance(p, 6); await p.keyboard.press('n'); await wait(100); await p.screenshot({ path: 'captures/jeu-pose-dix.png' }); assert.equal(refused, 0, `${refused} refused`)
    })
    await check('an impossible place says why', async () => { await p.click('[data-def=condenseur] .card'); await wait(120); await advance(p, 20); await p.evaluate(() => window.game.input.center(99999, 0)); await wait(100); await p.click('[data-def=condenseur] .card'); await p.mouse.click(field.x + 700, field.y + 400); await wait(150); assert.match(await p.$eval('#feed', e => e.textContent), /Trop loin|rocher|passage|envoie|saumure/) })
    await p.close()
  }
  if (run('resume')) {
    console.log('resume')
    for (const [name, q, begin] of [['skirmish', '?partie=corsaire&carte=naufrage', null], ['mission 2', '', p => p.evaluate(() => window.game.mission(1))]]) await check(`${name}: page closed in the middle, opened again, the same game goes on`, async () => {
      let p = await open(1600, 1000, 1, q); if (begin) await begin(p); await playing(p)
      await p.keyboard.down('Control'); await p.keyboard.press('a'); await p.keyboard.press('3'); await p.keyboard.up('Control'); const f = await (await p.$('#field canvas')).boundingBox(); await p.mouse.click(f.x + 700, f.y + 300, { button: 'right' }); await advance(p, 75); await p.mouse.click(f.x + 500, f.y + 600, { button: 'right' }); await advance(p, 20); await wait(300)
      const look = () => p.evaluate(() => { const g = window.game; return { tick: g.sim.tick, units: [...g.sim.entities.values()].filter(e => e.army === 0).length, salt: g.sim.players[0].salt, group: [...(g.input.groups.get(3) ?? [])].length, mission: g.session.setup.mission?.id, cam: Math.round(g.cam.x) } }), a = await look()
      await p.close(); p = await open(1600, 1000, 1, ''); await p.screenshot({ path: 'captures/jeu-reprise.png' }); await press(p, 'Reprendre la partie'); await p.waitForFunction('document.body.dataset.screen === "play"', { timeout: 60000 }); const b = await look(); await p.screenshot({ path: 'captures/jeu-repris.png' })
      console.log('      ', JSON.stringify(a), JSON.stringify(b)); assert.ok(Math.abs(b.tick - a.tick) < 260, `tick ${a.tick} ${b.tick}`); assert.equal(b.mission, a.mission); assert.ok(a.group > 0 && Math.abs(b.group - a.group) <= 2, 'group'); assert.ok(Math.abs(b.units - a.units) <= 3, 'units'); assert.ok(Math.abs(b.cam - a.cam) < 50, 'camera')
      const t = b.tick; await p.waitForFunction('!document.querySelector("#load")', { timeout: 20000 }); await wait(1200); if (await p.evaluate(() => window.game.screens.open)) await p.keyboard.press('Escape'); await wait(1200); assert.ok((await look()).tick > t, 'the clock runs again'); await p.evaluate(() => localStorage.removeItem('masque-de-sel-partie')); await p.close()
    })
  }
  if (run('camera')) {
    console.log('camera'); const p = await open(1600, 1000, 1, '?partie=mousse&carte=estran'), field = await (await p.$('#field canvas')).boundingBox(), cam = () => p.evaluate(() => ({ ...window.game.cam })), middle = async () => { await p.mouse.move(field.x + 620, field.y + 500); const m = await p.evaluate(() => [window.game.sim.map.w, window.game.sim.map.h]); await center(p, m[0] * 31, m[1] * 40); await wait(150) }
    /** Camera at each frame while `f` runs. */
    const film = async f => { await p.evaluate(() => { window.film = []; const go = t => { if (!window.film) return; window.film.push([t, window.game.cam.x, window.game.cam.y]); requestAnimationFrame(go) }; requestAnimationFrame(go) }); await f(); return p.evaluate(() => { const l = window.film; window.film = null; return l }) }
    await check('arrow: starts softly, then an even speed, stops at once, no jump', async () => {
      await middle(); const l = await film(async () => { await p.keyboard.down('ArrowRight'); await wait(900); await p.keyboard.up('ArrowRight'); await wait(250) }), v = l.slice(1).map((q, i) => (q[1] - l[i][1]) / Math.max(1, q[0] - l[i][0])).filter((_, i) => l[i + 1][0] > l[i][0]), top = Math.max(...v), run = v.filter(x => x > top * 0.5), sorted = [...run].sort((a, b) => a - b), mid = sorted[sorted.length >> 1]
      console.log(`       ${l.length} frames, ${mid.toFixed(2)} px/ms, fastest ${top.toFixed(2)}, still moving at the end ${v.at(-1).toFixed(3)}`); assert.ok(mid > 0.8, 'too slow'); assert.ok(top < mid * 2, 'jump'); assert.ok(Math.abs(v.at(-1)) < mid * 0.02, 'does not stop'); assert.ok(v.every(x => x > -0.01), 'goes back')
    })
    for (const button of ['right', 'middle']) await check(`${button} drag: the ground stays under the hand, and gives no order`, async () => {
      await middle(); await p.keyboard.down('Control'); await p.keyboard.press('a'); await p.keyboard.up('Control'); const a = await cam(), before = await units(p, 'e.army === 0'); await p.mouse.down({ button }); await p.mouse.move(field.x + 420, field.y + 380, { steps: 12 }); await p.mouse.up({ button }); const b = await cam()
      assert.ok(Math.abs((b.x - a.x) * a.zoom - 200) < 3 && Math.abs((b.y - a.y) * a.zoom - 120) < 3, `${(b.x - a.x) * a.zoom} ${(b.y - a.y) * a.zoom}`); await wait(150); assert.deepEqual((await units(p, 'e.army === 0')).map(u => u.order), before.map(u => u.order))
    })
    await check('two fingers on the touchpad move the map, a pinch zooms on the pointer, the page stays', async () => {
      await middle(); const a = await cam(); for (let k = 0; k < 10; k++) await p.mouse.wheel({ deltaX: 21, deltaY: 13 }); await wait(100); const b = await cam(); assert.ok(b.x > a.x + 100 && b.y > a.y + 50 && b.zoom === a.zoom, JSON.stringify([a, b])); assert.deepEqual(await p.evaluate(() => [scrollX, scrollY, visualViewport.scale, history.length > 0]), [0, 0, 1, true])
      const g = () => p.evaluate(() => window.game.input.ground({ x: 700, y: 480 })); await p.mouse.move(field.x + 700, field.y + 480); const u = await g(); await p.keyboard.down('Control'); for (let k = 0; k < 8; k++) await p.mouse.wheel({ deltaY: -9 }); await p.keyboard.up('Control'); await wait(200); const v = await g(); assert.ok((await cam()).zoom > b.zoom * 1.15, 'zoom'); assert.ok(Math.hypot(u.x - v.x, u.y - v.y) < 8, 'drift'); assert.equal(await p.evaluate(() => visualViewport.scale), 1)
    })
    await check('screen edge scrolls; going to the side bar does not', async () => {
      await middle(); let a = await cam(); await p.mouse.move(field.x + 620, 3); await wait(150); let b = await cam(); assert.ok(Math.abs(b.y - a.y) < 1, 'touching the edge in passing must not move the map')
      const px = (u, v) => (u.y - v.y) * u.zoom; await wait(550); b = await cam(); const slow = px(a, b); assert.ok(slow > 20 && slow < 320, `starts slowly: ${slow.toFixed(0)} px`); await wait(1500); const c = await cam(); await wait(500); const d = await cam(), full = px(c, d); console.log('     first 0.7 s', slow.toFixed(0), 'px, then', (full * 2).toFixed(0), 'px/s'); assert.ok(full > 250, `then faster: ${full}`)
      await middle(); a = await cam(); const corner = await p.evaluate(() => window.game.input.ground({ x: 500, y: 400 })); await p.mouse.move(field.x + 500, field.y + 400); await p.mouse.down(); await p.mouse.move(field.x + 700, 3, { steps: 6 }); await wait(1400); b = await cam()
      const left = await p.evaluate(() => { const f = window.game.input.from; return window.game.input.ground(f) }), moved = px(a, b); assert.ok(moved > 60 && moved < 520, `selection box: map moves gently (${moved.toFixed(0)} px)`); assert.ok(Math.hypot(left.x - corner.x, left.y - corner.y) < 8, `box corner drifted by ${Math.hypot(left.x - corner.x, left.y - corner.y).toFixed(0)}`); await p.mouse.up(); await middle(); a = await cam(); await p.mouse.move(1500, 400, { steps: 12 }); await wait(500); await p.mouse.move(1594, 430, { steps: 3 }); await wait(500); b = await cam(); assert.ok(Math.abs(b.x - a.x) < 2, `side bar moved the map by ${b.x - a.x}`)
      await p.mouse.move(1599, 430); await wait(1700); b = await cam(); assert.ok(b.x > a.x + 100, 'a hand that stays on the last pixel scrolls')
    })
    await check('dragging on the minimap', async () => { const m = await (await p.$('#map')).boundingBox(); await p.mouse.move(m.x + m.width * 0.3, m.y + m.height * 0.5); await p.mouse.down(); const a = await cam(); await p.mouse.move(m.x + m.width * 0.6, m.y + m.height * 0.5, { steps: 10 }); const b = await cam(); await p.mouse.up(); assert.ok(b.x > a.x + 1500, `${a.x} ${b.x}`) })
    await p.close()
  }
  if (run('mission')) {
    console.log('mission'); const p = await open(1600, 1000)
    await check('story: cards, briefing, orders, battle', async () => { await p.screenshot({ path: 'captures/jeu-titre.png' }); await press(p, 'Commencer l’histoire'); await wait(1300); await p.screenshot({ path: 'captures/jeu-intro.png' }); await press(p, 'Suite'); await press(p, 'Passer'); await wait(1400); await p.screenshot({ path: 'captures/jeu-briefing.png' }); await press(p, 'Suite'); await press(p, 'Suite'); await press(p, 'Passer'); await wait(200); await p.screenshot({ path: 'captures/jeu-ordres.png' }); await press(p, 'Au combat'); await playing(p); await wait(3000); assert.ok(await p.$eval('#goals', e => e.offsetHeight > 40)); await p.screenshot({ path: 'captures/jeu-mission.png' }) })
    await check('mission 1 is won by right clicks alone', async () => {
      const aim = () => p.evaluate(() => { // the next goal not met yet: its place on the map, or the nearest enemy to destroy
        const g = window.game, r = g.session.run, l = g.session.setup.mission.goals, open = l.findIndex((q, i) => !q.optional && !r.progress[i].done), t = l[open]?.goal
        if (t && Number.isFinite(t.x)) return [t.x, t.y]
        const own = [...g.sim.entities.values()].filter(e => e.army === 0), foes = [...g.sim.entities.values()].filter(e => e.army === 1 && (!t?.def || e.def === g.D[t.def])), far = e => Math.min(...own.map(o => Math.hypot(o.x - e.x, o.y - e.y))), e = foes.sort((a, b) => far(a) - far(b))[0]
        return e ? [e.x / g.FP / 62 - 0.5, e.y / g.FP / 62 - 0.5] : null
      })
      await p.evaluate(() => window.game.hud.tutor.stop())
      for (let k = 0; k < 14; k++) {
        const to = await aim(); if (!to) break; const [x, y] = to
        await p.keyboard.down('Control'); await p.keyboard.press('a'); await p.keyboard.up('Control'); await center(p, x * 62, y * 62); await wait(80); await p.mouse.click(...await at(p, x * 62 + 31, y * 62 + 31), { button: 'right' }); await wait(120); await p.evaluate(() => { for (let i = 0; i < 24 && !window.game.session.over; i++) window.game.advance(1) }); if (await p.evaluate(() => window.game.session.over)) break
      }
      assert.equal(await p.evaluate(() => window.game.session.over), 'won', await p.evaluate(() => JSON.stringify([window.game.session.run.progress, window.game.view.count(0), window.game.view.count(1)])))
    })
    await check('victory: words, numbers, next mission', async () => { await p.waitForFunction('window.game.screens.open', { timeout: 8000 }); await wait(300); await press(p, 'Passer'); await wait(150); await p.screenshot({ path: 'captures/jeu-victoire.png' }); await press(p, 'Mission suivante'); await wait(300); await press(p, 'Passer'); await press(p, 'Au combat'); await playing(p); assert.notEqual(await p.evaluate(() => window.game.session.setup.mission.id), 'premiere-nuit') })
    for (const i of [1, 2, 3, 4]) await check(`mission ${i + 1} opens and runs 20 s`, async () => { await p.evaluate(i => window.game.mission(i), i); await playing(p); await advance(p, 20); await wait(100); await p.screenshot({ path: `captures/jeu-mission-${i + 1}.png` }) })
    await p.close()
  }
  if (run('voices')) {
    console.log('voices'); const p = await browser.newPage(), asked = [], short = []; await p.setViewport({ width: 1600, height: 1000 }); p.on('pageerror', e => errors.push(e.stack)); p.on('response', r => { if (r.url().includes('/voix/')) (r.ok() ? asked : short).push(r.url()) })
    await p.evaluateOnNewDocument(() => { window.said = []; const start = AudioBufferSourceNode.prototype.start; AudioBufferSourceNode.prototype.start = function (...a) { if (this.buffer && this.context instanceof AudioContext) window.said.push([this.buffer.duration, performance.now()]); return start.apply(this, a) }; localStorage.setItem('masque-de-sel', JSON.stringify({ options: { tuto: false, music: 0, sfx: 0 } })) })
    const said = async min => (await p.evaluate(() => window.said)).filter(([d]) => d > min).length
    await p.goto(url); await p.waitForFunction('window.game && !document.querySelector("#load")', { timeout: 60000 })
    await check('the opening and the briefing are spoken, one voice per line', async () => { await press(p, 'Commencer l’histoire'); await wait(1500); const a = await said(1.2); assert.ok(a >= 1, 'the opening is silent'); await press(p, 'Passer'); await wait(1500); assert.ok(await said(1.2) > a, 'the briefing is silent') })
    await check('units answer, and lose patience', async () => {
      await p.goto(`${url}?partie=mousse`); await p.waitForFunction('window.game && !document.querySelector("#load")', { timeout: 60000 }); await playing(p); await p.mouse.click(5, 5); await wait(4500); const n = asked.length; await p.evaluate(() => { window.said.length = 0; const g = window.game; g.audio?.unlock?.() })
      const quotes = await p.evaluate(async () => { const g = window.game, out = []; for (let i = 0; i < 9; i++) { g.hud.bark('select', 'pelerin'); out.push(g.hud.quote); await new Promise(r => setTimeout(r, 2100)) } return out })
      assert.ok(asked.length > n, 'no line was fetched'); assert.ok(new Set(quotes).size >= 6, `too few different answers: ${quotes}`); assert.ok(await said(0.3) >= 5, `heard ${await said(0.3)} answers`)
    })
    await check('Mère Saumure says the lessons', async () => {
      await p.evaluateOnNewDocument(() => localStorage.setItem('masque-de-sel', JSON.stringify({ options: { tuto: true, music: 0, sfx: 0 } }))); await p.goto(url); await p.waitForFunction('window.game && !document.querySelector("#load")', { timeout: 60000 })
      await press(p, 'Apprendre à jouer'); await p.waitForFunction('document.querySelector("#tuto .slate p, .slate p")?.textContent.length > 9', { timeout: 15000 }); await wait(1500); assert.ok(await said(1.2) >= 1, 'the first lesson is silent')
    })
    await check('every recording asked for exists', async () => assert.deepEqual(short, [])); await p.close()
  }
  if (run('touch')) {
    console.log('touch, 390 px'); const p = await open(390, 844, 2, '', true); await p.screenshot({ path: 'captures/jeu-mobile-titre.png' })
    await check('no sideways scroll, menu by finger', async () => { assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth)); await press(p, 'Escarmouche'); await wait(100); await press(p, 'Au combat'); await playing(p) })
    await check('targets are at least 44 px', async () => { const small = await p.evaluate(() => [...document.querySelectorAll('button')].filter(b => b.offsetParent && !b.closest('.many')).map(b => [b.textContent.trim().slice(0, 14) || b.className, b.offsetWidth, b.offsetHeight]).filter(b => b[1] < 44 || b[2] < 44)); assert.deepEqual(small, []) })
    const D = await p.evaluate(() => window.game.D), foot = `e.army === 0 && (e.def === ${D.pelerin} || e.def === ${D.harponneur})`
    await check('one finger pans, Cadre selects, tap orders', async () => {
      await center(p, 2000, 1500); const x0 = await p.evaluate(() => window.game.cam.x), t = p.touchscreen; await t.touchStart(300, 300); await t.touchMove(200, 300); await t.touchMove(100, 300); await t.touchEnd(); await wait(100); assert.ok((await p.evaluate(() => window.game.cam.x)) > x0 + 60, 'pan')
      const l = await units(p, foot); await center(p, l[2].x, l[2].y); await wait(60); await p.tap('#boxmode'); await p.waitForFunction('window.game.input.boxMode', { timeout: 1500 }); await t.touchStart(20, 420); await t.touchMove(200, 300); await t.touchMove(370, 130); await t.touchEnd(); await wait(100); await p.screenshot({ path: 'captures/jeu-mobile.png' }); assert.ok((await picked(p)).length > 1, `picked ${(await picked(p)).length}`); await t.tap(355, 170); await wait(200); assert.ok((await units(p, foot)).some(u => u.order !== 'idle'), 'tap order')
    })
    await check('pinch zooms', async () => { const z = await p.evaluate(() => window.game.cam.zoom), c = await p.createCDPSession(), pts = d => [{ x: 195 - d, y: 250, id: 1 }, { x: 195 + d, y: 250, id: 2 }]; await c.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pts(40) }); for (const d of [60, 80, 100]) await c.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pts(d) }); await c.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await wait(80); assert.ok((await p.evaluate(() => window.game.cam.zoom)) > z * 1.3) })
    await p.close()
  }
  if (run('bench')) {
    console.log('bench'); const p = await open(1440, 900, 2, '?partie=mousse'); console.log('  gpu', await p.evaluate(() => { const g = document.createElement('canvas').getContext('webgl2'), e = g.getExtension('WEBGL_debug_renderer_info'); return e && g.getParameter(e.UNMASKED_RENDERER_WEBGL) }))
    await p.evaluate(() => { const g = window.game; g.battle(); g.stop(); const D = g.D, ids = [D.pelerin, D.pelerin, D.pelerin, D.harponneur, D.carene]; for (let i = 0; i < 344; i++) g.sim.spawn(ids[i % 5], i % 2, 47 * 62 + (i % 2 ? 1 : -1) * (400 + (Math.floor(i / 24) % 15) * 60), 24 * 62 + ((i >> 1) % 12 - 6) * 80); g.advance(0.2); g.charge(); g.cam.zoom = 0.5; g.advance(3) })
    const r = await p.evaluate(() => window.game.measure(300)); console.log('  crowd', JSON.stringify(r)); await p.evaluate(() => window.game.go()); await p.screenshot({ path: 'captures/jeu-foule.jpg', type: 'jpeg', quality: 88 }); await check('400 units at 2880 px: a frame under 16.7 ms, 19 times out of 20', async () => assert.ok(r.p95 < 16.7, JSON.stringify(r))); await p.close()
  }
} finally { await browser.close(); await server.close() }
const bad = [...new Set(errors)]; console.log(`${passed} passed, ${failed.length} failed`); if (failed.length) console.log(failed.join('\n')); console.log(bad.length ? 'PAGE ERRORS ' + bad.join(' | ') : 'no page errors'); if (bad.length || failed.length) process.exit(1)
