import 'pixi.js/unsafe-eval' // works under content security policies that forbid eval
import { Application } from 'pixi.js'
import { BattleView, K, VIEW_H } from './render/view.ts'
import { Battle, FP, TICK_RATE, enemy, opening } from './sim/battle.ts'
import { MAP_W } from './sim/map.ts'
import { T, UNITS } from './sim/units.ts'

const $ = (id: string) => document.getElementById(id)!
const app = new Application()
await app.init({ resizeTo: $('field'), background: '#17121a', antialias: false, resolution: Math.min(devicePixelRatio || 1, 2), autoDensity: true, preference: 'webgl', autoStart: false })
$('field').prepend(app.canvas)
const view = await BattleView.load(app, f => { $('bar').style.width = `${Math.round(f * 100)}%` })
$('load').remove()

let battle = new Battle(7), paused = false
opening(battle)
const cam = { x: 1840, y: 900, zoom: 0.8 }, minZoom = () => Math.max(app.screen.width / MAP_W, app.screen.height / VIEW_H)
function place() {
  cam.zoom = Math.min(1.6, Math.max(minZoom(), cam.zoom)); const hw = app.screen.width / 2 / cam.zoom, hh = app.screen.height / 2 / cam.zoom
  cam.x = Math.min(MAP_W - hw, Math.max(hw, cam.x)); cam.y = Math.min(VIEW_H - hh, Math.max(hh, cam.y))
  const s = view.shake; view.root.scale.set(cam.zoom); view.root.position.set(app.screen.width / 2 - cam.x * cam.zoom + (Math.random() - 0.5) * s, app.screen.height / 2 - cam.y * cam.zoom + (Math.random() - 0.5) * s)
}
const toGround = (x: number, y: number) => ({ x: (x - view.root.x) / cam.zoom, y: (y - view.root.y) / cam.zoom / K })

// Orders
const frame = $('frame'); let from: { x: number; y: number } | null = null
const local = (e: MouseEvent) => { const r = app.canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top } }
const send = (g: { x: number; y: number }) => { if (view.selected.size) battle.order({ kind: 'move', player: 0, army: 0, units: [...view.selected], x: Math.round(g.x), y: Math.round(g.y) }) }
const mine = (i: number) => battle.alive[i] && battle.army[i] === 0 && battle.type[i] !== T.phare && battle.type[i] !== T.racleuse
app.canvas.addEventListener('pointerdown', e => { if (e.button === 0) { from = local(e); app.canvas.setPointerCapture(e.pointerId) } })
app.canvas.addEventListener('pointermove', e => { if (from) { const p = local(e); Object.assign(frame.style, { display: 'block', left: `${Math.min(from.x, p.x)}px`, top: `${Math.min(from.y, p.y)}px`, width: `${Math.abs(p.x - from.x)}px`, height: `${Math.abs(p.y - from.y)}px` }) } })
app.canvas.addEventListener('pointerup', e => {
  if (!from) return
  const p = local(e), drag = Math.hypot(p.x - from.x, p.y - from.y) > 8, a = toGround(Math.min(from.x, p.x), Math.min(from.y, p.y)), b = toGround(Math.max(from.x, p.x), Math.max(from.y, p.y)); from = null; frame.style.display = 'none'
  if (!drag && e.pointerType !== 'mouse' && view.selected.size) { send(a); return }
  view.selected.clear(); let best = 70, pick = -1
  for (let i = 0; i < battle.top; i++) if (mine(i)) {
    const x = battle.x[i] / FP, y = battle.y[i] / FP
    if (drag) { if (x > a.x && x < b.x && y > a.y && y < b.y) view.selected.add(i) } else { const d = Math.hypot(x - a.x, y - a.y - 20) - UNITS[battle.type[i]].radius; if (d < best) { best = d; pick = i } }
  }
  if (pick >= 0) view.selected.add(pick)
})
app.canvas.addEventListener('pointercancel', () => { from = null; frame.style.display = 'none' })
app.canvas.addEventListener('contextmenu', e => { e.preventDefault(); const p = local(e); send(toGround(p.x, p.y)) })
app.canvas.addEventListener('wheel', e => { e.preventDefault(); const p = local(e), g = toGround(p.x, p.y); cam.zoom *= Math.exp(-e.deltaY * 0.0012); place(); const h = toGround(p.x, p.y); cam.x += g.x - h.x; cam.y += (g.y - h.y) * K; place() }, { passive: false })
const held = new Set<string>()
addEventListener('keydown', e => { if (e.key.startsWith('Arrow')) { held.add(e.key); e.preventDefault() } if (e.key === 'a' || e.key === 'A') { view.selected.clear(); for (let i = 0; i < battle.top; i++) if (mine(i)) view.selected.add(i) } })
addEventListener('keyup', e => held.delete(e.key)); addEventListener('blur', () => held.clear())

// Command bar
let tab = 'Infanterie'
const shop = UNITS.map((u, i) => ({ u, i })).filter(q => q.u.tab)
function bar() {
  document.querySelectorAll<HTMLElement>('[data-tab]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.tab === tab)))
  $('grid').replaceChildren(...shop.filter(q => q.u.tab === tab).map(({ u, i }) => {
    const b = document.createElement('button'); b.dataset.type = String(i); b.title = u.text; b.append(view.icon(u.id)); const n = document.createElement('span'); n.textContent = u.name; const c = document.createElement('small'); c.textContent = `${u.cost} sel`; const q = document.createElement('i'); b.append(n, c, q)
    b.addEventListener('click', () => battle.order({ kind: 'build', player: 0, army: 0, type: i })); return b
  }))
}
document.querySelectorAll<HTMLElement>('[data-tab]').forEach(b => b.addEventListener('click', () => { tab = b.dataset.tab!; bar() }))
$('pause').addEventListener('click', () => { paused = !paused; $('pause').textContent = paused ? 'Reprendre' : 'Pause' })
const map = $('map') as HTMLCanvasElement, mg = map.getContext('2d')!; map.width = 416; map.height = Math.round((416 * VIEW_H) / MAP_W)
const jump = (e: PointerEvent) => { const r = map.getBoundingClientRect(); cam.x = ((e.clientX - r.left) / r.width) * MAP_W; cam.y = ((e.clientY - r.top) / r.height) * VIEW_H; place() }
map.addEventListener('pointerdown', e => { map.setPointerCapture(e.pointerId); jump(e) }); map.addEventListener('pointermove', e => { if (e.buttons) jump(e) })
function hud() {
  const s = map.width / MAP_W; mg.drawImage(view.plate, 0, 0, map.width, map.height); mg.fillStyle = 'rgba(20,10,20,.35)'; mg.fillRect(0, 0, map.width, map.height)
  for (let i = 0; i < battle.top; i++) if (battle.alive[i]) { const r = UNITS[battle.type[i]].radius > 30 ? 6 : 3; mg.fillStyle = battle.army[i] ? '#45e6dc' : '#ff5648'; mg.fillRect((battle.x[i] / FP) * s - r / 2, (battle.y[i] / FP) * K * s - r / 2, r, r) }
  mg.strokeStyle = '#f0dcb4'; mg.lineWidth = 2; const w = app.screen.width / cam.zoom, h = app.screen.height / cam.zoom; mg.strokeRect((cam.x - w / 2) * s, (cam.y - h / 2) * s, w * s, h * s)
  $('salt').textContent = `Sel vif ${battle.salt[0].toLocaleString('fr')}`; $('kills').textContent = `${battle.kills[0]} ennemis tombés`
  const q = battle.queues[0]; document.querySelectorAll<HTMLButtonElement>('[data-type]').forEach(b => { const t = Number(b.dataset.type), n = q.filter(e => e.type === t).length, u = UNITS[t]; b.disabled = battle.salt[0] < u.cost; b.querySelector('i')!.textContent = n ? `×${n}` : ''; b.style.setProperty('--done', q[0]?.type === t ? `${100 - (q[0].left / (u.build * TICK_RATE)) * 100}%` : '0%') })
  $('sel').textContent = view.selected.size ? `${view.selected.size} unité${view.selected.size > 1 ? 's' : ''} sous tes ordres` : 'Trace un cadre pour choisir tes troupes'
}
bar()

const tick = () => { enemy(battle); battle.step(); view.events(battle) }
/** Uncapped measurement: reads one pixel back so the GPU must finish each frame. */
function measure(frames: number) {
  const gl = (app.renderer as unknown as { gl: WebGL2RenderingContext }).gl, px = new Uint8Array(4), ms: number[] = []
  for (let f = 0; f < frames; f++) { const t = performance.now(); if (f % 3 === 0) tick(); view.draw(battle, (f % 3) / 3, 1 / 60, cam.zoom, app.screen.width, app.screen.height); app.render(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); ms.push(performance.now() - t) }
  ms.sort((a, b) => a - b); return { units: battle.count(0) + battle.count(1), median: +ms[Math.floor(frames / 2)].toFixed(2), p95: +ms[Math.floor(frames * 0.95)].toFixed(2), pixels: `${app.canvas.width}x${app.canvas.height}` }
}
const advance = (s: number) => { for (let f = 0; f < s * 60; f++) { if (f % 3 === 0) tick(); view.draw(battle, (f % 3) / 3, 1 / 60, cam.zoom, app.screen.width, app.screen.height) } place(); hud(); app.render() }
Object.assign(window, { game: { measure, advance, cam, stop: () => { paused = true; app.stop() }, look: (x: number, y: number, z: number) => { Object.assign(cam, { x, y, zoom: z }); place(); app.render() }, get battle() { return battle } } })

app.renderer.on('resize', place); cam.zoom = Math.max(minZoom(), Math.min(0.95, app.screen.width / 1750)); place()
let bank = 0, shown = 1; const recent: number[] = []
app.ticker.add(t => {
  const dt = Math.min(0.1, t.elapsedMS / 1000)
  if (!paused) { bank += dt; while (bank >= 1 / TICK_RATE) { tick(); bank -= 1 / TICK_RATE } }
  const pan = (900 * dt) / cam.zoom; if (held.size) { cam.x += pan * (Number(held.has('ArrowRight')) - Number(held.has('ArrowLeft'))); cam.y += pan * (Number(held.has('ArrowDown')) - Number(held.has('ArrowUp'))) }
  if (held.size || view.shake) place()
  view.draw(battle, paused ? 1 : bank * TICK_RATE, paused ? 0 : dt, cam.zoom, app.screen.width, app.screen.height)
  recent.push(t.elapsedMS); if (recent.length > 90) recent.shift()
  if ((shown += dt) > 0.25) { shown = 0; hud(); $('fps').textContent = `${Math.round(1000 / (recent.reduce((s, v) => s + v, 0) / recent.length))} images/s` }
})
app.start()
