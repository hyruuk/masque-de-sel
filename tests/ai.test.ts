import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { World } from '../src/sim/world.ts'
import { createAI } from '../src/sim/ai.ts'
import { D, DEFS } from '../src/sim/defs.ts'
import { CELL } from '../src/sim/types.ts'
import type { Command, Entity, MapData, Sim } from '../src/sim/types.ts'

const map = JSON.parse(readFileSync(new URL('../maps/estran.json', import.meta.url), 'utf8')) as MapData

/** The world as one army may know it. Any read of hidden information throws. */
function veil(w: World, me: 0 | 1): Sim {
  const stop = (what: string): never => { throw new Error('hidden information read: ' + what) }
  const own = <T extends object>(pair: T, what: string) => new Proxy(pair, { get: (o, k) => k === String(me) ? Reflect.get(o, k) : stop(what + ' of the enemy') })
  /** State of a place: readable only while its cell is in sight. */
  const inSight = <T extends object>(list: T, places: { x: number; y: number }[], what: string) => new Proxy(list, { get: (o, k) => {
    const p = places[Number(k)]
    return p && w.fog[me][p.y * w.map.w + p.x] === 2 ? Reflect.get(o, k) : stop(what + ' ' + String(k))
  } })
  const entity = (id: number): Entity | undefined => {
    const e = w.entities.get(id)
    return e && (w.sees(me, id) ? Object.freeze({ ...e }) : new Proxy(e, { get: (_, k) => stop(`entity ${id}.${String(k)}`) }))
  }
  const entities = { get: entity, has: () => stop('entities.has'), get size() { return stop('entities.size') }, keys: () => w.entities.keys(), values: () => [...w.entities.keys()].map(entity) }
  const mine = (a: number) => { if (a !== me) stop('a question asked for the enemy') }
  return {
    map: w.map, get tick() { return w.tick }, get winner() { return w.winner }, entities,
    players: own(w.players, 'players'), controllers: own(w.controllers, 'controllers'), fog: own(w.fog, 'fog'), get events() { return stop('events') },
    saltLeft: inSight(w.saltLeft, map.salt, 'salt'), relicOwner: inSight(w.relicOwner, map.relics, 'relic'), wreckTaken: inSight(w.wreckTaken, map.wrecks, 'wreck'),
    ghosts: (a: 0 | 1) => { mine(a); return w.ghosts(a) }, sees: (a: 0 | 1, id: number) => { mine(a); return w.sees(a, id) },
    canPlace: (a: 0 | 1, d: number, x: number, y: number) => { mine(a); return w.canPlace(a, d, x, y) }, locked: (a: 0 | 1, d: number) => { mine(a); return w.locked(a, d) },
    order: (c: Command) => { mine(c.army); w.order(c) }, step: () => stop('step'), spawn: () => stop('spawn'), checksum: () => stop('checksum'),
  } as unknown as Sim
}

test('the veil itself catches a cheat', () => {
  const w = new World(map, 1)
  w.step()
  const sim = veil(w, 0), enemy = [...w.entities.values()].find(e => e.army === 1)!
  assert.throws(() => sim.entities.get(enemy.id)!.x, /hidden/)
  assert.throws(() => sim.players[1].salt, /hidden/)
  assert.throws(() => sim.saltLeft.at(-1), /hidden/)
})

test('two AIs play eight minutes without reading anything hidden: they build, mine, scout and fight', () => {
  const w = new World(map, 1), sims = [veil(w, 0), veil(w, 1)], ais = [createAI(0, 'corsaire', 3), createAI(1, 'amiral', 5)]
  const made = new Set<string>()
  while (w.tick < 9600 && w.winner === -1) {
    ais[0].think(sims[0]); ais[1].think(sims[1])
    w.step()
    for (const e of w.events) if (e.kind === 'built' || e.kind === 'trained') made.add(DEFS[e.def].id)
  }
  for (const id of ['condenseur', 'saline', 'dortoir', 'chantier']) assert.ok(made.has(id), id + ' never built')
  assert.ok(w.players[0].mined > 2000 && w.players[1].mined > 2000, `poor economy: ${w.players.map(p => p.mined)}`)
  assert.ok(w.players[0].kills + w.players[1].kills > 5, 'no fight')
  assert.ok(w.fog[0].filter(v => v > 0).length > w.fog[0].length * 0.3, 'no scouting')
})

test('same seeds, same game, and less than a millisecond of thought per tick', () => {
  let ms = 0
  const play = () => {
    const w = new World(map, 1), a = createAI(0, 'corsaire', 7), b = createAI(1, 'corsaire', 8)
    for (let i = 0; i < 4000; i++) { const t = performance.now(); a.think(w); b.think(w); ms += performance.now() - t; w.step() }
    return w.checksum()
  }
  assert.equal(play(), play())
  assert.ok(ms / 16000 < 1, `slow: ${(ms / 16000).toFixed(2)} ms`)
})

test('giving up: a lost Nef ends it, unless a Comptoir stands in for it', () => {
  for (const level of ['mousse', 'corsaire'] as const) for (const spare of [false, true]) {
    const w = new World(map, 1), ai = createAI(1, level, 3), s = map.starts[1]; w.players[1].salt = 0
    if (spare) w.spawn(D.comptoir, 1, (s.x + (s.x > map.w / 2 ? -14 : 14)) * CELL, s.y * CELL)
    for (let i = 0; i < 100; i++) { ai.think(w); w.step() }
    w.tick = 9700; for (const e of w.entities.values()) if (e.army === 1 && DEFS[e.def].kind === 'unit') e.hp = 1
    w.order({ player: 1, army: 1, kind: 'sell', building: [...w.entities.values()].find(e => e.army === 1 && e.def === D.nef)!.id }); w.step(); w.players[1].salt = 0
    if (!spare) w.spawn(D.condenseur, 1, (s.x + (s.x > map.w / 2 ? -14 : 14)) * CELL, s.y * CELL)
    for (let i = 0; i < 200; i++) { ai.think(w); w.step() }
    assert.equal((ai as unknown as { yields: boolean }).yields, !spare, `${level}, ${spare ? 'with' : 'without'} a Comptoir`)
  }
})
/** Every order an AI gives while `run` turns. */
const spy = (w: World, ai: ReturnType<typeof createAI>, ticks: number, stop: () => boolean = () => false): Command[] => {
  const all: Command[] = [], order = w.order.bind(w); w.order = c => { all.push(c); order(c) }
  for (let i = 0; i < ticks && !stop(); i++) { ai.think(w); w.step() }
  w.order = order; return all
}
const owned = (w: World, id: string, army = 1) => [...w.entities.values()].filter(e => e.army === army && e.def === D[id])
test('expansion: corsaire founds a Comptoir by a new field, puts a Saline there and sends harvesters; mousse waits; a mission adversary stays home', () => {
  const w = new World(map, 4), ai = createAI(1, 'corsaire', 4); spy(w, ai, 15 * 1200, () => owned(w, 'comptoir').length > 0)
  const k = owned(w, 'comptoir')[0]; assert.ok(k, 'no Comptoir in fifteen minutes'); assert.ok(w.tick > 270 * 20, `too early: ${w.tick}`)
  const near = (e: Entity, cells: number) => Math.hypot(e.x - k.x, e.y - k.y) / 256 / CELL < cells; assert.ok(map.salt.some((s, i) => w.saltLeft[i] > 0 && Math.hypot(s.x * CELL - k.x / 256, s.y * CELL - k.y / 256) / CELL < 14), 'no salt beside it')
  spy(w, ai, 4 * 1200, () => owned(w, 'saline').some(e => near(e, 16)) && owned(w, 'racleuse').some(e => near(e, 16))); assert.ok(owned(w, 'saline').some(e => near(e, 16)), 'no Saline beside it'); assert.ok(owned(w, 'racleuse').some(e => near(e, 16)), 'nobody works there')
  for (const [level, firm, minutes] of [['mousse', false, 12], ['corsaire', true, 10]] as const) { const v = new World(map, 4); spy(v, createAI(1, level, 4, firm), minutes * 1200); assert.equal(owned(v, 'arche').length + owned(v, 'comptoir').length, 0, level) }
})
test('expansion: an Arche in sight is hunted by corsaire, not by mousse; without a building left the AI unfolds its own at once; a beaten army ends the war', () => {
  for (const [level, hunts] of [['corsaire', true], ['mousse', false]] as const) {
    const w = new World(map, 2), ai = createAI(1, level, 2), s = map.starts[1], f = map.starts[0], at = (t: number) => ({ x: Math.round((s.x + (f.x - s.x) * t) * CELL), y: Math.round((s.y + (f.y - s.y) * t) * CELL) })
    for (let k = 0; k < 8; k++) w.spawn(D.skiff, 1, at(0.1).x + k * 80, at(0.1).y); const p = at(0.3), ark = w.spawn(D.arche, 0, p.x, p.y); w.spawn(D.goeland, 1, p.x, p.y + 200); w.tick = 5000
    const orders = spy(w, ai, 600, () => !w.entities.has(ark)); assert.equal(orders.some(c => c.kind === 'attack' && c.target === ark) || !w.entities.has(ark), hunts, level)
  }
  const w = new World(map, 1), ai = createAI(1, 'corsaire', 3), s = map.starts[1]; w.spawn(D.arche, 1, (s.x + (s.x > map.w / 2 ? -9 : 9)) * CELL, s.y * CELL); spy(w, ai, 40); w.order({ player: 1, army: 1, kind: 'sell', building: owned(w, 'nef')[0].id }); spy(w, ai, 600, () => owned(w, 'comptoir').length > 0); assert.equal(owned(w, 'comptoir').length, 1); assert.equal(w.winner, -1)
  const v = new World(map, 1), tired = createAI(1, 'corsaire', 3); v.spawn(D.arche, 1, (s.x + (s.x > map.w / 2 ? -9 : 9)) * CELL, s.y * CELL); spy(v, tired, 40); (tired as unknown as { yields: boolean }).yields = true; spy(v, tired, 100); assert.equal(v.winner, 0)
})
test('mousse: its village grows and its soldiers stroll between the houses, never far from home; an alarm calls them back', () => {
  const w = new World(map, 6), ai = createAI(1, 'mousse', 6), walks = () => (ai as unknown as { strolls: { units: number[] }[] }).strolls, h = map.starts[1]; let walked = 0, farthest = 0
  for (let i = 0; i < 6 * 1200; i++) { ai.think(w); w.step(); if (i > 2400 && i % 20 === 0) for (const s of walks()) for (const id of s.units) { const e = w.entities.get(id); if (e) { walked++; farthest = Math.max(farthest, Math.hypot(e.x / 256 / CELL - h.x, e.y / 256 / CELL - h.y)) } } }
  assert.ok(walked > 200, `${walked}`); assert.ok(farthest < 36, `${farthest}`); assert.ok(owned(w, 'dortoir').length >= 3, 'the village did not grow')
  const nef = owned(w, 'nef')[0]; for (let k = 0; k < 3; k++) w.spawn(D.carene, 0, nef.x / 256 + (k - 5) * 130, nef.y / 256 + 400); for (let i = 0; i < 60; i++) { ai.think(w); w.step() }
  assert.equal(walks().length, 0)
})
test('mousse in a mission: no strolls and no new houses, the story counts on the base it was given', () => {
  const w = new World(map, 6), ai = createAI(1, 'mousse', 6, true); let walks = 0
  for (let i = 0; i < 7 * 1200; i++) { ai.think(w); w.step(); walks += (ai as unknown as { strolls: unknown[] }).strolls.length }
  assert.equal(walks, 0); assert.ok(owned(w, 'dortoir').length <= 2)
})
