// Opens a second base in the built game, in real Chrome: button, key, ghost, refusals, right click on a field, progress, building around the Comptoir, jumping between bases, a phone.
// Usage: expansion.mjs [mouse] [hints] [touch] [far]   (all by default). OUT=dir to test another build, CARTE=map.
import puppeteer from 'puppeteer-core'
import { preview } from 'vite'
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
mkdirSync('captures', { recursive: true })
const want = new Set(process.argv.slice(2)), run = k => !want.size || want.has(k), wait = ms => new Promise(r => setTimeout(r, ms)), map = process.env.CARTE ?? 'estran'
const server = await preview({ preview: { port: 0 }, build: { outDir: process.env.OUT ?? 'dist' } }), url = server.resolvedUrls.local[0], errors = [], failed = []; let passed = 0
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--disable-audio-output', '--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=gl-egl'] })
const open = async (w, h, touch = false) => {
  const p = await browser.newPage(); await p.setViewport({ width: w, height: h, deviceScaleFactor: touch ? 2 : 1, hasTouch: touch, isMobile: touch }); p.on('pageerror', e => errors.push(e.message)); p.on('console', m => m.type() === 'error' && errors.push(m.text()))
  await p.evaluateOnNewDocument(() => { try { const s = JSON.parse(localStorage.getItem('masque-de-sel') ?? '{}'); s.options = { ...s.options, tuto: false }; localStorage.setItem('masque-de-sel', JSON.stringify(s)) } catch { /* no storage */ } })
  await p.goto(`${url}?partie=mousse&carte=${map}`); await p.waitForFunction('window.game && !document.querySelector("#load") && document.body.dataset.screen === "play" && !window.game.screens.open', { timeout: 90000 }); await wait(400); return p
}
const check = async (name, f) => { try { await f(); passed++; console.log('  ok  ', name) } catch (e) { failed.push(name); console.log('  FAIL', name, '\n       ', String(e.message).split('\n').slice(0, 3).join(' ')) } }
const at = (p, x, y) => p.evaluate((x, y) => { const g = window.game, r = document.querySelector('#field canvas').getBoundingClientRect(), K = Math.sin(50 * Math.PI / 180); return [r.left + r.width / 2 + (x - g.cam.x) * g.cam.zoom, r.top + r.height / 2 + (y * K - g.cam.y) * g.cam.zoom] }, x, y)
const advance = (p, s) => p.evaluate(s => window.game.advance(s), s), all = (p, id) => p.evaluate(id => { const g = window.game; return [...g.sim.entities.values()].filter(e => e.army === 0 && e.def === g.D[id]).map(e => ({ id: e.id, x: e.x / g.FP, y: e.y / g.FP, unfold: e.unfold, site: e.site, order: e.order })) }, id)
const pic = (p, n) => p.screenshot({ path: `captures/expansion-${n}.png` }), mode = p => p.evaluate(() => window.game.input.mode), feed = p => p.$eval('#feed', e => e.textContent)
/** An Arche beside the free field nearest to home, with scouts that have seen it. Returns the field, in px. */
const scene = p => p.evaluate(() => {
  const g = window.game, s = g.sim, C = 62, nef = [...s.entities.values()].find(e => e.army === 0 && e.def === g.D.nef), nx = nef.x / g.FP, ny = nef.y / g.FP, left = [...s.map.salt], knots = []
  while (left.length) { const k = [left.shift()]; for (const q of k) for (let i = left.length - 1; i >= 0; i--) if (Math.max(Math.abs(left[i].x - q.x), Math.abs(left[i].y - q.y)) <= 3) k.push(...left.splice(i, 1)); knots.push({ x: k.reduce((n, q) => n + q.x + 0.5, 0) / k.length * C, y: k.reduce((n, q) => n + q.y + 0.5, 0) / k.length * C, n: k.length }) }
  const f = knots.filter(k => k.n > 5).sort((a, b) => Math.hypot(a.x - nx, a.y - ny) - Math.hypot(b.x - nx, b.y - ny))[1]
  for (const [dx, dy] of [[-7, 0], [7, 0], [0, -6], [0, 6]]) s.spawn(g.D.skiff, 0, f.x + dx * C, f.y + dy * C)
  f.arche = s.spawn(g.D.arche, 0, f.x + (nx < f.x ? -9 : 9) * C, f.y + 5 * C); return f
})
const pickArche = p => p.evaluate(() => { const g = window.game; g.input.select([...g.sim.entities.values()].filter(e => e.army === 0 && e.def === g.D.arche).map(e => e.id)) })

try {
  if (run('mouse')) {
    console.log('mouse'); const p = await open(1600, 1000), f = await scene(p); await advance(p, 1); await p.evaluate(f => window.game.input.center(f.x, f.y), f); await wait(1200)
    await check('a free field that is known gets a mark', async () => { const l = await p.evaluate(() => window.game.input.marks.free.map(q => [q.x * 62, q.y * 62])); assert.ok(l.some(q => Math.hypot(q[0] - f.x, q[1] - f.y) < 100), JSON.stringify(l)); await pic(p, 'champ') })
    await pickArche(p); await wait(300)
    await check('« Déplier » opens the choice of a place, Escape closes it, D too', async () => { await p.click('#sel .settle'); assert.equal(await mode(p), 'settle'); await p.keyboard.press('Escape'); assert.equal(await mode(p), 'normal'); await p.keyboard.press('d'); assert.equal(await mode(p), 'settle'); assert.match(await p.$eval('#mode', e => e.textContent), /Arche/) })
    await check('on salt: red ghost and a reason in French, no order', async () => { const [x, y] = await at(p, f.x, f.y); await p.mouse.move(x - 5, y); await p.mouse.move(x, y); await wait(200); const g = await p.evaluate(() => ({ ...window.game.input.placing })); await pic(p, 'refus'); if (!g.ok) { await p.mouse.click(x, y); await wait(200); assert.match(await feed(p), / : |\. ?$|sel|rocher/); assert.equal(await mode(p), 'settle') } else console.log('       (the ghost found room within three cells)') })
    await check('on flat ground: green ghost, a click sends the Arche, its place is drawn', async () => {
      const q = await p.evaluate(f => { const g = window.game, c = [Math.round(f.x / 62), Math.round(f.y / 62)]; let b = null, r = 1e9; for (let y = -14; y < 14; y++) for (let x = -14; x < 14; x++) if (g.sim.canSettle(0, c[0] + x, c[1] + y)) { const v = Math.abs(Math.hypot(x + 2.5, y + 2) - 9); if (v < r) { r = v; b = [(c[0] + x + 2.5) * 62, (c[1] + y + 2) * 62] } } return b }, f); assert.ok(q, 'no room at all')
      const [x, y] = await at(p, ...q); await p.mouse.move(x - 9, y); await p.mouse.move(x, y); await wait(250); await pic(p, 'fantome'); assert.ok(await p.evaluate(() => window.game.input.placing.ok)); await p.mouse.click(x, y); await wait(300); assert.equal(await mode(p), 'normal'); const [a] = await all(p, 'arche'); assert.ok(a.site || a.unfold, JSON.stringify(a)); await pic(p, 'route')
    })
    await check('another order calls it off; a right click on the field sends it beside the field', async () => {
      await p.keyboard.press('s'); await wait(300); assert.ok(!(await all(p, 'arche'))[0].site); const [x, y] = await at(p, f.x, f.y); await p.mouse.click(x, y, { button: 'right' }); await wait(300); const [a] = await all(p, 'arche'); assert.ok(a.site || a.unfold, JSON.stringify(a)); if (a.site) assert.ok(Math.hypot((a.site.cx + 2.5) * 62 - f.x, (a.site.cy + 2) * 62 - f.y) < 62 * 16, JSON.stringify(a.site))
    })
    await check('it unfolds: progress in the panel and over the Arche, then a Comptoir, selected', async () => {
      let n = 0; while (!(await all(p, 'arche'))[0]?.unfold && n++ < 60) await advance(p, 1); await advance(p, 2); await p.evaluate(() => { const g = window.game, e = [...g.sim.entities.values()].find(e => e.unfold); g.input.center(e.x / g.FP, e.y / g.FP) }); await wait(500)
      assert.ok(await p.$('#sel .unfold'), 'no bar in the panel'); await pic(p, 'deplie'); await advance(p, 5); await wait(300); assert.equal((await all(p, 'arche')).length, 0); assert.equal((await all(p, 'comptoir')).length, 1); assert.match(await p.$eval('#sel', e => e.textContent), /Comptoir/); await wait(900); await pic(p, 'comptoir')
    })
    await check('the field is taken: no mark any more', async () => { await wait(1100); const l = await p.evaluate(() => window.game.input.marks.free.map(q => [q.x * 62, q.y * 62])); assert.ok(!l.some(q => Math.hypot(q[0] - f.x, q[1] - f.y) < 100)) })
    await check('one may build around the Comptoir', async () => {
      const [c] = await all(p, 'comptoir'); await p.evaluate(() => { const g = window.game; g.input.setMode('place', { def: g.D.condenseur, cx: 0, cy: 0 }) }); const [x, y] = await at(p, c.x, c.y); await p.mouse.move(x + 260, y); await p.mouse.move(x + 270, y); await wait(300); const q = await p.evaluate(() => ({ ...window.game.input.placing })); await pic(p, 'autour'); assert.ok(q.ok, JSON.stringify(q)); assert.ok(Math.hypot(q.cx * 62 - c.x, q.cy * 62 - c.y) < 62 * 18); await p.keyboard.press('Escape')
    })
    await check('N goes from base to base, H too when nobody is chosen, and so do the buttons', async () => {
      await p.evaluate(() => window.game.input.select([])); const seen = [], where = () => p.evaluate(() => `${Math.round(window.game.cam.x)}:${Math.round(window.game.cam.y)}`); for (const k of ['n', 'n', 'n', 'h']) { await p.keyboard.press(k); await wait(120); seen.push(await where()) } assert.ok(seen[0] !== seen[1] && seen[0] === seen[2] && seen[1] === seen[3], String(seen)); assert.equal((await p.$$('#groups .base')).length, 2); await p.click('#groups .base'); await wait(100); assert.equal(await where(), seen[0])
      await wait(300); const m = await p.$('#mapbox'); await m.screenshot({ path: 'captures/expansion-minicarte.png' })
    })
    await p.close()
  }
  if (run('hints')) {
    console.log('hints'); const p = await open(1600, 1000)
    await check('half the home field gone: a hint; an Arche built: how to use it', async () => {
      await p.evaluate(() => { const g = window.game, s = g.sim; g.hud.lines = []; g.hud.line = null; for (let i = 0; i < s.saltLeft.length; i++) s.saltLeft[i] = Math.floor(s.saltLeft[i] * 0.4) }); await p.waitForFunction('/s’épuise/.test(document.querySelector("#talk").textContent)', { timeout: 20000 }); await pic(p, 'conseil')
      await scene(p); await p.waitForFunction('/Voici ton Arche/.test(document.querySelector("#talk").textContent)', { timeout: 30000 })
    })
    await check('the Arche is in the Vehicles tab, with its picture', async () => { await p.click('[data-tab="Véhicules"]'); await wait(500); assert.ok(await p.$eval('[data-def=arche] img', i => i.src.length > 100 && i.naturalWidth > 20)); await pic(p, 'barre') })
    await p.close()
  }
  if (run('touch')) {
    console.log('touch'); const p = await open(390, 844, true), f = await scene(p); await advance(p, 1); await p.evaluate(f => { window.game.input.center(f.x, f.y); window.game.hud.guide = false }, f); await pickArche(p); await wait(500)
    await check('the button is there and large enough', async () => { const b = await (await p.$('#sel .settle')).boundingBox(); assert.ok(b.height >= 44 && b.x >= 0 && b.x + b.width <= 390, JSON.stringify(b)); await pic(p, 'doigt') })
    await check('button, then a tap on the ground', async () => {
      await p.tap('#sel .settle'); await wait(200); assert.equal(await mode(p), 'settle'); const q = await p.evaluate(() => { const g = window.game, r = document.querySelector('#field canvas').getBoundingClientRect(), s = document.querySelector('#sel').getBoundingClientRect(); for (let y = r.top + 180; y < s.top - 20; y += 12) for (let x = 30; x < 360; x += 12) { const u = g.input.ground({ x: x - r.left, y: y - r.top }); if (g.sim.canSettle(0, Math.round(u.x / 62 - 2.5), Math.round(u.y / 62 - 2))) return [x, y] } return null })
      assert.ok(q, 'no room in sight'); await pic(p, 'doigt-choix'); await p.touchscreen.tap(...q); await wait(300); const [a] = await all(p, 'arche'); assert.ok(a.site || a.unfold, JSON.stringify(a)); assert.equal(await mode(p), 'normal')
    })
    await p.close()
  }
  if (run('far')) {
    console.log('far'); const p = await open(1920, 1080)
    await p.evaluate(() => { const g = window.game, s = g.sim, w = s.map.w * 62, h = s.map.h * 62; g.view.fog.reveal = true; const kinds = ['pelerin', 'pelerin', 'harponneur', 'carene', 'skiff']; for (let i = 0; i < 300; i++) s.spawn(g.D[kinds[i % 5]], i % 2, w / 2 + (i % 20 - 10) * 110 + (i % 2 ? 900 : -900), h / 2 + (Math.floor(i / 20) - 7) * 150) }); await wait(4000)
    for (const z of [0.36, 0.25, 0.2]) { const m = await p.evaluate(z => { const g = window.game, { view } = g; g.stop(); g.look(view.width / 2, view.height / 2, z); g.measure(30); const r = g.measure(90); g.go(); return { ...r, zoom: +g.cam.zoom.toFixed(3), w: view.width } }, z); console.log('      ', JSON.stringify(m)) } await wait(1500); await pic(p, 'loin')
    await p.setViewport({ width: 1366, height: 768 }); await p.click('[data-tab="Véhicules"]'); await wait(900); await pic(p, 'petit'); await p.close()
  }
} finally { await browser.close(); await server.close() }
console.log(`${passed} ok, ${failed.length} failed`, errors.length ? `\nerrors: ${[...new Set(errors)].slice(0, 6).join('\n')}` : ''); process.exit(failed.length || errors.length ? 1 : 0)
