import 'pixi.js/unsafe-eval' // works under content security policies that forbid eval
import { Application, type WebGLRenderer } from 'pixi.js'
import { createAudio, type GameAudio } from './audio/audio.ts'
import { Hud, $ } from './game/hud.ts'
import { Input } from './game/input.ts'
import { Screens, load, store, type Host } from './game/screens.ts'
import { Session, type Setup } from './game/session.ts'
import { dressPage } from './game/skin.ts'
import { SCHOOL } from './game/tuto.ts'
import { dropGame, keepGame, keptGame, replay } from './game/kept.ts'
import { ahead } from './render/ground.ts'
import { Marks } from './render/marks.ts'
import { K, Sheets } from './render/sheets.ts'
import { WorldView } from './render/view.ts'
import { warm } from './render/warm.ts'
import { D, DEFS } from './sim/defs.ts'
import { MAPS } from './sim/maps.ts'
import { CELL, FP, TICK_RATE, type AILevel, type Army } from './sim/types.ts'
import { TIPS } from './story/intro.ts'
import { MISSIONS } from './story/missions.ts'

dressPage(); document.querySelector('#load p')!.textContent = TIPS[Math.floor(Math.random() * TIPS.length)]
// The menus come first. They need no sprite, so nobody waits for fifteen megabytes in front of a black page.
let ready = false, wish: (() => void) | null = null, inch: ((f: number) => void) | null = null, got = 0
/** Does it now, or as soon as the sprites are there, with the painting of the mission and a joke in between. */
function when(f: () => void, name = '') { if (ready) f(); else { wish = f; inch = screens.loading('', name); inch(got) } }
/** The opening zoom, in screen pixels per ground pixel. */
const opening = (w: number) => Math.max(0.36, Math.min(0.7, w / 3050))
function soon(map: string) { const f = $('field'), w = f.clientWidth || innerWidth, z = opening(w), m = MAPS[map]; if (m) ahead(m, w / z, (f.clientHeight || innerHeight) / z) }
let audio: GameAudio | null = null
for (const t of ['pointerdown', 'keydown'] as const) addEventListener(t, () => audio?.unlock(), true)
const save = load(), query = new URLSearchParams(location.search)
const host: Host = {
  save, click: () => audio?.ui('click'), music: m => audio?.music(m), say: (w, t) => audio?.say(w, t), warm: (w, t) => audio?.warm(w, t), start: s => { if (!ready) soon(s.mission?.map ?? s.map); when(() => start(s), s.mission?.id) }, takeUp: () => when(() => void takeUp()), title: () => { if (ready) { put(true); title() } else screens.title() }, restart: () => { if (session) start({ ...session.setup, seed: undefined }) }, resume: () => screens.close(),
  apply: () => { const o = save.options; for (const k of ['master', 'music', 'sfx', 'voice'] as const) audio?.volume(k, o[k]); audio?.volume('ui', o.sfx); $('fps').hidden = !o.fps; if (!ready) return; input.edge = o.edge; input.scroll = o.scroll; hud.guide = o.guide; hud.tutor.learned = new Set(save.learned); hud.tutor.wanted = o.tuto },
}
const screens = new Screens(host)
if (!query.has('partie') && !query.has('mission')) { host.apply(); document.body.dataset.screen = 'title'; screens.title(); await screens.painted() }
try { audio = createAudio(); host.apply(); if (document.body.dataset.screen === 'title') audio.music('titre') } catch (e) { console.warn('no sound', e) }
const app = new Application(), field = $('field'), bar = document.querySelector<HTMLElement>('#bar i')
await app.init({ width: field.clientWidth, height: field.clientHeight, background: '#17121a', antialias: false, resolution: Math.min(devicePixelRatio || 1, 2), autoDensity: true, preference: 'webgl', autoStart: false })
field.prepend(app.canvas)
const sheets = new Sheets(app.renderer as WebGLRenderer), first = sheets.load(f => { got = f; inch?.(f); if (bar) bar.style.width = `${Math.round(f * 100)}%` })
await new Promise(r => setTimeout(r)) // the network starts before the painting of the effects
if (query.has('partie')) soon(query.get('carte') ?? 'estran'); else if (query.has('mission')) soon(MISSIONS.find(m => m.id === query.get('mission'))?.map ?? '')
const view = new WorldView(app, sheets), marks = new Marks(view), cam = { x: 0, y: 0, zoom: 0.8 }
const shaders = warm(app.renderer as WebGLRenderer)

const loads = new Map<number, number>() // cargo of each harvester when last heard
let session: Session | null = null, demo: Session | null = null, bank = 0, frozen = false, endT = 0, fight = 0
const spot = { x: 47, y: 24 } // cell where the staged battle takes place
const hud = new Hud(view, { ui: n => audio?.ui(n), say: (w, t) => audio?.say(w, t), bark: (w, t) => audio?.bark(w, t), warm: (w, t) => audio?.warm(w, t) }, () => pause())
const input = new Input(app.canvas, $('frame'), view, marks, cam, {
  sound: n => audio?.ui(n), bark: (k, d) => hud.bark(k, d), notice: k => hud.notice(k, true), tell: t => hud.feed(t, true), escape: () => pause(), menu: () => !session || screens.open, changed: () => hud.changed(), did: w => hud.did.add(w), alert: () => hud.alertAt,
})
hud.input = input
hud.tutor.onLearn = () => { save.learned = [...hud.tutor.learned]; store(save) }
hud.tutor.onSkip = () => { const school = hud.s?.setup.mission === SCHOOL; if (!school) { save.options.tuto = false; store(save); host.apply() } else title() }
function pause() { if (!session || session.over || document.getElementById('load')) return; if (screens.open) screens.close(); else screens.pause(session) }
function resize() { const w = field.clientWidth, h = field.clientHeight, d = Math.min(devicePixelRatio || 1, 2); if (w && h && (w !== app.screen.width || h !== app.screen.height || d !== app.renderer.resolution)) { app.renderer.resize(w, h, d); input.clamp() } }
new ResizeObserver(resize).observe(field)

/** Puts the game aside, so that it can be taken up again. Not in its first half minute, or a game opened by mistake would replace the real one. */
function put(leaving = false) { if (!session || kept < 0) return; if (session.over) { if (!leaving) dropGame(); return } if (session.seconds < 30 && !session.again) return; keepGame(session, [...input.groups].map(([n, g]) => [n, [...g]]), cam) }
let kept = 0 // -1: never keep this one (pictures and measurements)
async function takeUp() {
  const k = keptGame(); if (!k) { title(); return }
  demo = null; const f = screens.loading('On remonte le temps…'); await new Promise(r => setTimeout(r, 60)); const s = await replay(k, f); if (!s) { dropGame(); title(); screens.close(); screens.stale(); return }
  s.again = true; start(s.setup, s); for (const [n, g] of k.groups) input.groups.set(n, new Set(g)); Object.assign(cam, k.cam); input.clamp(); hud.changed(); await view.ground!.ready; await new Promise(r => setTimeout(r, 80)); if (session === s) screens.pause(s)
}
for (const t of ['pagehide', 'visibilitychange'] as const) (t === 'pagehide' ? window : document).addEventListener(t, () => { if (t === 'pagehide' || document.hidden) put() })
function start(setup: Setup, old?: Session) {
  demo = null; session = old ?? new Session(setup); kept = setup.mission === SCHOOL ? -1 : 0; bank = endT = fight = 0; every = 1; strain = 0; loads.clear(); screens.close(); document.body.dataset.screen = 'play'; resize(); view.open(session.sim, 0); if (session.run?.mission.props) view.furnish(session.run.mission.props, session.run.marks); marks.clear(); input.attach(session); host.apply(); hud.attach(session, !!old)
  cam.zoom = opening(app.screen.width); input.home(); audio?.music('calme')
  if (setup.mission && !old) { const u = heart(session); if (u) { const g = hud.goalAt(); let { x, y } = u; if (g && Math.abs(g.x - x) * cam.zoom < app.screen.width * 0.8 && Math.abs(g.y - y) * K * cam.zoom < app.screen.height * 0.6) { x = (x + g.x) / 2; y = (y + g.y) / 2 } input.center(x, y) } }
  if (!old) tick(); hud.tutor.begin(!!old); app.start(); draw(1, 0)
  const here = (army: number) => [...new Set([...session!.sim.entities.values()].filter(e => e.army === army).map(e => DEFS[e.def].id))], ours = sheets.need(here(0), 0); void sheets.need(here(1), 1); hold(Promise.all([view.ground!.ready, ours]))
}
/** The middle of the largest knot of our troops, in px. */
function heart(s: Session) {
  const us = [...s.sim.entities.values()].filter(e => e.army === 0 && DEFS[e.def].kind === 'unit').map(e => ({ x: e.x / FP, y: e.y / FP })); let best: typeof us = []
  for (const u of us) { const l = us.filter(q => Math.hypot(q.x - u.x, q.y - u.y) < 500); if (l.length > best.length) best = l } return best.length ? { x: best.reduce((n, q) => n + q.x, 0) / best.length, y: best.reduce((n, q) => n + q.y, 0) / best.length } : null
}
/** Keeps the loading page up until the ground of the map is there. */
function hold(ready: Promise<unknown>, then = () => screens.close()) { sheets.go(false); void Promise.race([ready, new Promise(r => setTimeout(r, 9000))]).then(then).then(() => sheets.go(true)); if (session) screens.loading('', session.setup.mission?.id) }
/** The page before the game: a painting, and nothing running behind it. */
function title() {
  session = null; demo = null; input.attach(null); hud.attach(null); document.body.dataset.screen = 'title'; bank = 0; app.stop(); screens.title()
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
  hud.events(s.sim.events); hud.say(s.said.splice(0)); hear(s); if (s.over && kept >= 0) { kept = -1; dropGame() } else if (s.sim.tick % 200 === 0) put()
}
function draw(a: number, dt: number) { const s = session ?? demo; if (!s) return; view.draw(a, dt, cam, app.screen.width, app.screen.height); marks.draw(s.sim, dt, cam.zoom, input.placing, input.circle, session ? hud.goalAt() : null, cam, app.screen.width, app.screen.height); if (session) hud.draw(dt) }

const STEP = 1 / TICK_RATE, recent: number[] = []; let fpsT = 0, hudT = 0, turn = 0, every = 1, late = 0, beat = 1 / 60, owed = false
const halted = () => !!session && screens.open, pace = () => (session ? save.options.speed * hud.tutor.pace : 1) * rush
/** Runs the ticks that are due within `ahead` seconds of game time. A page that falls behind slows the game down rather than jumping. */
function run(ahead: number, most: number) { for (let n = 0; bank + ahead >= STEP; n++) { if (n >= most) { bank = Math.min(bank, STEP); return n } bank -= STEP; tick(); if (halted()) return n } return 0 }
/** After the picture is handed over, and before the next one is due: a tick if the next picture needs one, otherwise the page around the field. */
const { port1, port2 } = new MessageChannel(); port1.onmessage = () => {
  if (!owed) return; owed = false; if (frozen || halted() || document.hidden) return
  const ahead = beat * every * pace(); if (bank + ahead >= STEP) { run(ahead, 1); if (hudT < 0.12) return } if (session) { hud.update(hudT); hudT = 0 }
}
let rush = 1 // tools/evening.mjs plays whole games faster than a person would
app.ticker.add(t => {
  view.post.skip = false; if (frozen) return; const raw = t.elapsedMS / 1000, dt = Math.min(0.1, raw), paused = halted()
  if (recent.push(raw) > 90) recent.shift(); if ((fpsT += raw) > 0.5) { fpsT = 0; review() }
  if (every > 1 && ++turn % every) { view.post.skip = true; bankIn(dt, paused); return } // a screen faster than the machine: every second turn, evenly
  bankIn(dt, paused); const step = shown + dt; shown = 0
  if (!paused) run(0, rush > 1 ? 40 : 2)
  if (session && !paused) { input.update(Math.min(0.1, step)); if (session.over && (endT += step) > 3) screens.end(session) }
  view.bars.visible = !demo
  if (demo) { const mid = spot.x * CELL - (app.screen.width * 0.13) / cam.zoom; cam.x = mid + Math.sin(view.time * 0.09) * 260; cam.y = spot.y * CELL * K + Math.sin(view.time * 0.063) * 120 }
  draw(Math.max(0, Math.min(1, bank * TICK_RATE)), paused ? 0 : step * rush); view.post.gauge.steer(step, late)
  owed = true; port2.postMessage(0)
})
let shown = 0
function bankIn(dt: number, paused: boolean) { if (paused) return; bank += dt * pace(); hudT += dt; if (view.post.skip) shown += dt }
/** Twice a second: the beat of the screen, the share of late pictures, and whether every turn of a fast screen can be met. */
function review() {
  const l = [...recent].sort((a, b) => a - b), base = l[Math.floor(l.length * 0.2)]; $('fps').textContent = `${Math.round(recent.length / recent.reduce((s, v) => s + v, 0) / every)} images/s`
  if (recent.length < 60 || document.hidden) return; beat = Math.min(0.034, Math.max(0.004, base)); late = recent.filter(v => v > base * 1.6).length / recent.length; view.post.gauge.goal = beat * every * 1000
  if (every === 1 && base < 0.0105 && session && !halted() && ((strain = late > 0.06 ? strain + 1 : 0) > 5 || view.post.gauge.quality < 0.85)) { every = 2; view.post.gauge.goal = beat * 2000 } // 120 Hz: an even 60 is smoother than a 120 that stumbles, and sharper than one that has to blur
}
let strain = 0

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
  battle: () => { screens.close(); kept = -1; session = new Session({ map: 'estran', level: 'mousse', seed: 7 }); demo = null; app.start(); document.body.dataset.screen = 'play'; resize(); input.attach(session); hud.guide = false; stage(session); hud.attach(session); charge(session) },
  mission: (i: number) => start({ map: 'estran', level: 'mousse', seed: 7, mission: MISSIONS[i] }),
  charge: () => { if (session) charge(session) }, stop: () => { frozen = true; app.stop() }, go: () => { frozen = false; app.start() },
  get rush() { return rush }, set rush(n: number) { rush = n },
  get sim() { return (session ?? demo)!.sim }, get session() { return session },
}
await Promise.all([first, shaders]); ready = true; Object.assign(window, { game }); host.apply()
if (query.has('partie')) game.start({ map: query.get('carte') ?? 'estran', level: (query.get('partie') || 'mousse') as AILevel, seed: Number(query.get('graine') ?? 7) }); else if (query.has('mission')) game.start({ missionId: query.get('mission')! }); else { const f = wish as (() => void) | null; wish = null; app.stop(); f?.() }
if (!session) sheets.go(true)
