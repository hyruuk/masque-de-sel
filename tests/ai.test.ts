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
