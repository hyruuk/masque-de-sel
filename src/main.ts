import 'pixi.js/unsafe-eval' // works under content security policies that forbid eval
import { Application } from 'pixi.js'
import { createAudio, type GameAudio } from './audio/audio.ts'
import { Hud, $ } from './game/hud.ts'
import { Input } from './game/input.ts'
import { Screens, load, store, type Host } from './game/screens.ts'
import { Session, type Setup } from './game/session.ts'
import { dressPage } from './game/skin.ts'
import { Marks } from './render/marks.ts'
import { K, Sheets } from './render/sheets.ts'
import { WorldView } from './render/view.ts'
import { D, DEFS } from './sim/defs.ts'
import { CELL, FP, TICK_RATE, type AILevel, type Army } from './sim/types.ts'
import { TIPS } from './story/intro.ts'
import { MISSIONS } from './story/missions.ts'

dressPage(); document.querySelector('#load p')!.textContent = TIPS[Math.floor(Math.random() * TIPS.length)]
const app = new Application(), field = $('field'), bar = document.querySelector<HTMLElement>('#bar i')!
await app.init({ width: field.clientWidth, height: field.clientHeight, background: '#17121a', antialias: false, resolution: Math.min(devicePixelRatio || 1, 2), autoDensity: true, preference: 'webgl', autoStart: false })
field.prepend(app.canvas)
const sheets = await Sheets.load(f => { bar.style.width = `${Math.round(f * 100)}%` }), view = new WorldView(app, sheets), marks = new Marks(view), cam = { x: 0, y: 0, zoom: 0.8 }
let audio: GameAudio | null = null; try { audio = createAudio() } catch (e) { console.warn('no sound', e) }
for (const t of ['pointerdown', 'keydown'] as const) addEventListener(t, () => audio?.unlock(), true)

const loads = new Map<number, number>() // cargo of each harvester when last heard
let session: Session | null = null, demo: Session | null = null, bank = 0, frozen = false, endT = 0, fight = 0
const save = load(), spot = { x: 47, y: 24 } // cell where the staged battle takes place
const hud = new Hud(view, { ui: n => audio?.ui(n) }, () => pause())
const input = new Input(app.canvas, $('frame'), view, marks, cam, {
  sound: n => audio?.ui(n), bark: (k, d) => hud.bark(k, d), notice: k => hud.notice(k, true), escape: () => pause(), menu: () => !session || screens.open, changed: () => hud.changed(), did: w => hud.did.add(w), alert: () => hud.alertAt,
})
hud.input = input
hud.onTaught = () => { save.taught = true; store(save) }
const host: Host = {
  save, click: () => audio?.ui('click'), music: m => audio?.music(m), start, title, restart: () => { if (session) start({ ...session.setup, seed: undefined }) }, resume: () => screens.close(),
  apply: () => { const o = save.options; for (const k of ['master', 'music', 'sfx'] as const) audio?.volume(k, o[k]); audio?.volume('ui', o.sfx); input.edge = o.edge; hud.guide = o.guide; hud.lessons = !save.taught; $('fps').hidden = !o.fps },
}
const screens = new Screens(host)
function pause() { if (!session || session.over) return; if (screens.open) screens.close(); else screens.pause(session) }
function resize() { const w = field.clientWidth, h = field.clientHeight; if (w && h && (w !== app.screen.width || h !== app.screen.height)) { app.renderer.resize(w, h); input.clamp() } }
new ResizeObserver(resize).observe(field)

function start(setup: Setup) {
  demo = null; session = new Session(setup); bank = endT = fight = 0; loads.clear(); screens.close(); document.body.dataset.screen = 'play'; resize(); view.open(session.sim, 0); marks.clear(); input.attach(session); host.apply(); hud.attach(session)
  cam.zoom = Math.max(0.42, Math.min(0.85, app.screen.width / 2350)); input.home(); audio?.music('calme')
  if (setup.mission) { const u = [...session.sim.entities.values()].find(e => e.army === 0 && DEFS[e.def].kind === 'unit'); if (u) { const g = hud.goalAt(); let x = u.x / FP, y = u.y / FP; if (g && Math.abs(g.x - x) * cam.zoom < app.screen.width * 0.8 && Math.abs(g.y - y) * K * cam.zoom < app.screen.height * 0.6) { x = (x + g.x) / 2; y = (y + g.y) / 2 } input.center(x, y) } }
  hold(view.ground!.ready)
}
/** Keeps the loading page up until the ground of the map is there. */
function hold(ready: Promise<void>, then = () => screens.close()) { let done = false; void Promise.race([ready, new Promise(r => setTimeout(r, 9000))]).then(() => { done = true; then() }); setTimeout(() => { if (!done && session) screens.loading() }, 60) }
/** The page before the game: two armies fight behind the menu, again and again. */
function title() {
  session = null; input.attach(null); hud.attach(null); document.body.dataset.screen = 'title'; resize(); bank = 0; demo = new Session({ map: 'estran', level: 'mousse', seed: 7 }); stage(demo); hold(view.ground!.ready, () => { if (!session) screens.title() })
}
/** Two lines facing each other around the middle of the map. Also used for pictures. */
function stage(s: Session) {
  const { sim } = s, cx = spot.x * CELL, cy = spot.y * CELL; view.open(sim, 0, true); marks.clear()
  const put = (id: string, army: Army, dx: number, dy: number) => sim.spawn(D[id], army, Math.round(cx + dx), Math.round(cy + dy))
  for (const a of [0, 1] as const) {
    const q = a ? 1 : -1; for (let i = 0; i < 18; i++) put('pelerin', a, q * (330 + (i % 3) * 62), (Math.floor(i / 3) - 2.5) * 74); for (let i = 0; i < 6; i++) put('harponneur', a, q * 540, (i - 2.5) * 80)
    for (let i = 0; i < 3; i++) put('carene', a, q * 690, (i - 1) * 230); put('ossuaire', a, q * 930, a ? -80 : 60); put('skiff', a, q * 420, -330)
  }
  cam.zoom = Math.max(0.55, app.screen.width / 2100); cam.x = cx - (session ? 0 : (app.screen.width * 0.13) / cam.zoom); cam.y = cy * K; view.draw(1, 0, cam, app.screen.width, app.screen.height)
}
function charge(s: Session) {
  const units: [number[], number[]] = [[], []]; for (const e of s.sim.entities.values()) if (e.army >= 0 && DEFS[e.def].kind === 'unit') units[e.army as 0 | 1].push(e.id)
  for (const a of [0, 1] as const) if (units[a].length) s.sim.order({ player: a, army: a, kind: 'amove', units: units[a], x: Math.round(spot.x * CELL + (a ? -500 : 500)), y: spot.y * CELL })
}

function hear(s: Session) {
  if (!audio) return; const w = app.screen.width / cam.zoom / 2, h = app.screen.height / cam.zoom / 2
  for (const e of s.sim.events) {
    const alert = e.kind === 'underattack' || e.kind === 'lowpower' || e.kind === 'nomoney'; if (alert ? e.army !== 0 : e.kind !== 'win' && e.kind !== 'relic' && !view.lit(e.x, e.y)) continue
    const dx = (e.x - cam.x) / w, d = Math.max(Math.abs(dx), Math.abs((e.y * K - cam.y) / h)); audio.event(e, Math.max(-1, Math.min(1, dx * 0.8)), alert || e.kind === 'win' ? 1 : d < 1 ? 1 - d * 0.25 : Math.max(0, 0.75 - (d - 1) * 0.6), e.kind === 'hit' ? s.sim.entities.get(e.id)?.def ?? s.sim.events.find(o => o.kind === 'death' && o.id === e.id)?.def : undefined); if (e.kind === 'shot') fight = Math.min(30, fight + 0.35)
  }
  if (s.sim.tick % 18 === 0) { // the nearest Racleuse on screen that is scraping salt
    let best = 1, pan = 0; for (const e of s.sim.entities.values()) if (e.order === 'harvest') {
      const was = loads.get(e.id) ?? e.cargo; loads.set(e.id, e.cargo); if (e.cargo <= was || (e.army !== 0 && !s.sim.sees(0, e.id))) continue
      const dx = (e.x / FP - cam.x) / w, d = Math.max(Math.abs(dx), Math.abs((e.y / FP * K - cam.y) / h)); if (d < best) { best = d; pan = dx }
    }
    if (best < 1) audio.play('racle', pan * 0.8, 0.9 - best * 0.4)
  }
  fight *= 0.988; if (!s.over) audio.music(fight > 9 ? 'bataille' : fight > 1.5 ? 'tension' : 'calme')
}
function tick() {
  const s = session ?? demo; if (!s) return; s.step(); view.events()
  if (s === demo) { if (s.sim.tick % 40 === 1) charge(s); if (s.sim.tick > TICK_RATE * 50) { demo = new Session({ map: 'estran', level: 'mousse', seed: s.sim.tick }); stage(demo) } return }
  hud.events(s.sim.events); hud.say(s.said.splice(0)); hear(s)
}
function draw(a: number, dt: number) { const s = session ?? demo; if (!s) return; view.draw(a, dt, cam, app.screen.width, app.screen.height); marks.draw(s.sim, dt, cam.zoom, input.placing, input.circle, session ? hud.goalAt() : null, cam, app.screen.width, app.screen.height) }

const recent: number[] = []; let fpsT = 0, slow = 0
/** One step of real time, without drawing. */
function live(dt: number) {
  const paused = !!session && screens.open
  if (!paused) { bank += dt * (session ? save.options.speed : 1); for (let n = 0; bank >= 1 / TICK_RATE; n++) { if (n > 4) { bank = 0; break } bank -= 1 / TICK_RATE; tick() } }
  if (session && !paused) { input.update(dt); hud.update(dt); if (session.over && (endT += dt) > 3) screens.end(session) }
}
let rush = 1 // tools/evening.mjs plays whole games faster than a person would
app.ticker.add(t => {
  if (frozen) return; const raw = t.elapsedMS / 1000, dt = Math.min(0.1, raw); for (let n = 0; n < rush; n++) live(dt)
  const paused = !!session && screens.open
  view.bars.visible = !demo
  if (demo) { const mid = spot.x * CELL - (app.screen.width * 0.13) / cam.zoom; cam.x = mid + Math.sin(view.time * 0.09) * 260; cam.y = spot.y * CELL * K + Math.sin(view.time * 0.063) * 120 }
  draw(paused ? 1 : Math.min(1, bank * TICK_RATE), paused ? 0 : dt * rush)
  recent.push(raw); if (recent.length > 90) recent.shift(); if ((fpsT += dt) > 0.5) { fpsT = 0; $('fps').textContent = `${Math.round(recent.length / recent.reduce((s, v) => s + v, 0))} images/s` }
  // A slow machine gets a coarser picture rather than a jerky game.
  slow = raw < 0.2 && session && !paused ? slow * 0.99 + raw * 0.01 : 0.014; if (slow > 0.0195 && app.renderer.resolution > 1) { app.renderer.resize(app.screen.width, app.screen.height, Math.max(1, app.renderer.resolution - 0.25)); slow = 0.012 }
})

/** Uncapped measurement: reads one pixel back so the GPU must finish each frame. */
function measure(frames: number) {
  const gl = (app.renderer as unknown as { gl: WebGL2RenderingContext }).gl, px = new Uint8Array(4), ms: number[] = [], cpu: number[] = [], sim: number[] = []
  for (let f = 0; f < frames; f++) { const t = performance.now(); if (f % 3 === 0) tick(); const t1 = performance.now(); if (session) hud.update(1 / 60); draw((f % 3) / 3, 1 / 60); app.render(); const t2 = performance.now(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); ms.push(performance.now() - t); cpu.push(t2 - t1); if (f % 3 === 0) sim.push(t1 - t) }
  const at = (a: number[], q: number) => { a.sort((x, y) => x - y); return +a[Math.floor((a.length - 1) * q)].toFixed(2) }
  return { units: view.count(0) + view.count(1), median: at(ms, 0.5), p95: at(ms, 0.95), draw: at(cpu, 0.5), tick: at(sim, 0.5), tick95: at(sim, 0.95), pixels: `${app.canvas.width}x${app.canvas.height}` }
}
const game = {
  measure, cam, view, input, hud, screens, D, FP, save,
  start: (o: Partial<Setup> & { missionId?: string } = {}) => start({ map: 'estran', level: 'mousse', seed: 7, ...o, mission: MISSIONS.find(m => m.id === o.missionId) ?? o.mission }),
  /** Runs `s` seconds of game at once. From the title page it runs the staged battle. */
  advance: (s: number) => { for (let f = 0; f < s * 60; f++) { if (f % 3 === 0) tick(); view.draw((f % 3) / 3, 1 / 60, cam, app.screen.width, app.screen.height) } draw(1, 0); hud.update(1); app.render(); if (session?.over && !screens.open) screens.end(session) },
  look: (x: number, y: number, z: number) => { Object.assign(cam, { x, y, zoom: z }); input.clamp(); draw(1, 0); app.render() },
  /** A staged battle without menu, for pictures and measurements. */
  battle: () => { screens.close(); session = new Session({ map: 'estran', level: 'mousse', seed: 7 }); demo = null; document.body.dataset.screen = 'play'; resize(); input.attach(session); hud.guide = false; stage(session); hud.attach(session); charge(session) },
  mission: (i: number) => start({ map: 'estran', level: 'mousse', seed: 7, mission: MISSIONS[i] }),
  charge: () => { if (session) charge(session) }, stop: () => { frozen = true; app.stop() }, go: () => { frozen = false; app.start() },
  get rush() { return rush }, set rush(n: number) { rush = n },
  get sim() { return (session ?? demo)!.sim }, get session() { return session },
}
Object.assign(window, { game }); host.apply()
const query = new URLSearchParams(location.search)
if (query.has('partie')) game.start({ map: query.get('carte') ?? 'estran', level: (query.get('partie') || 'mousse') as AILevel, seed: Number(query.get('graine') ?? 7) }); else if (query.has('mission')) game.start({ missionId: query.get('mission')! }); else title()
app.start()
