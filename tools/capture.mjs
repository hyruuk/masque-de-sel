// Drives the built game in real Chrome on the GPU. Usage: capture.mjs [shots] [bench] [controls]
import puppeteer from 'puppeteer-core'
import { preview } from 'vite'
import assert from 'node:assert/strict'
const want = new Set(process.argv.slice(2)), server = await preview({ preview: { port: 0 } }), url = server.resolvedUrls.local[0]
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=gl-egl'] })
const errors = [], open = async (w, h, d = 1) => {
  const p = await browser.newPage(); await p.setViewport({ width: w, height: h, deviceScaleFactor: d })
  p.on('pageerror', e => errors.push(e.message)); p.on('console', m => m.type() === 'error' && errors.push(m.text())); await p.goto(url); await p.waitForFunction('window.game', { timeout: 30000 }); return p
}
try {
  if (want.has('shots')) {
    const p = await open(1600, 1000); await p.evaluate(() => { game.stop(); game.advance(24) }); await p.screenshot({ path: 'captures/jeu.png' })
    await p.addStyleTag({ content: 'body{grid-template-columns:1fr 0!important}aside,h1{display:none!important}' }); await new Promise(r => setTimeout(r, 300))
    await p.evaluate(() => { game.look(1900, 830, 0.9); game.advance(1) }); await p.screenshot({ path: 'captures/champ.jpg', type: 'jpeg', quality: 92 }); await p.close()
    const m = await open(390, 844, 2); assert.ok(await m.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'overflow at 390 px'); await m.screenshot({ path: 'captures/mobile.png' }); await m.close()
  }
  if (want.has('bench')) {
    const p = await open(1440, 900, 2), gpu = await p.evaluate(() => { const g = document.createElement('canvas').getContext('webgl2'), e = g.getExtension('WEBGL_debug_renderer_info'); return e && g.getParameter(e.UNMASKED_RENDERER_WEBGL) })
    console.log('gpu', gpu); await p.evaluate(() => { game.stop(); game.advance(20) }); console.log('battle', await p.evaluate(() => game.measure(300)))
    await p.evaluate(() => { for (let k = 0; k < 500; k++) game.battle.spawn(k % 8 ? 0 : 3, k % 2, 1500 + (k * 37) % 1500, 600 + (k * 53) % 1300); game.advance(1) }); console.log('crowd', await p.evaluate(() => game.measure(300))); await p.close()
  }
  if (want.has('controls')) {
    const p = await open(1500, 900), sel = () => p.$eval('#sel', e => e.textContent), wait = ms => new Promise(r => setTimeout(r, ms)), box = await (await p.$('#field canvas')).boundingBox()
    await p.mouse.move(box.x + 60, box.y + 60); await p.mouse.down(); await p.mouse.move(box.x + box.width - 40, box.y + box.height - 40, { steps: 6 }); await p.mouse.up(); await wait(400); const picked = parseInt(await sel()); assert.ok(picked > 10, `frame picked ${picked}`)
    await p.mouse.click(box.x + box.width * 0.7, box.y + box.height * 0.6, { button: 'right' }); await wait(300); assert.ok(await p.evaluate(() => game.battle.moving.reduce((a, b) => a + b, 0)) > 10, 'order ignored')
    const before = await p.evaluate(() => game.battle.salt[0]); await p.click('#grid button'); await wait(300); const after = await p.evaluate(() => [game.battle.salt[0], game.battle.queues[0].length]); assert.ok(after[0] < before && after[1] === 1, `build ${before} -> ${after}`)
    await p.click('[data-tab="Véhicules"]'); assert.equal(await p.$$eval('#grid button', b => b.length), 4); await p.click('#pause'); const t = await p.evaluate(() => game.battle.tick); await wait(300); assert.equal(await p.evaluate(() => game.battle.tick), t)
    console.log('controls ok, picked', picked, await p.$eval('#fps', e => e.textContent)); await p.close()
  }
  console.log(errors.length ? 'ERRORS ' + [...new Set(errors)].join(' | ') : 'no page errors')
} finally { await browser.close(); await server.close() }
if (errors.length) process.exit(1)
