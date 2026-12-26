import test from 'node:test'
import assert from 'node:assert/strict'
import { World } from '../src/sim/world.ts'
import { DEFS, D } from '../src/sim/defs.ts'
import { MAPS, validateMap } from '../src/sim/maps.ts'
import { RULES } from '../src/sim/rules.ts'
import { CELL, FP, type Command, type MapData, type SimEvent } from '../src/sim/types.ts'

// 64 x 40: a wall at x = 32 with a one-cell pass at y = 8 and a three-cell pass at y = 30..32; a brine lake.
const terrain = Array.from({ length: 40 }, (_, y) => Array.from({ length: 64 }, (_, x) =>
  x === 0 || y === 0 || x === 63 || y === 39 ? '#' : (x === 32 || x === 33) && y !== 8 && !(y >= 30 && y <= 32) ? '#' : x >= 44 && x < 48 && y >= 20 && y < 30 ? '~' : '.').join(''))
const MAP: MapData = { id: 'essai', name: 'Essai', w: 64, h: 40, terrain, starts: [{ x: 8, y: 8 }, { x: 55, y: 33 }],
  salt: [{ x: 20, y: 5, amount: 800 }, { x: 21, y: 6, amount: 800 }, { x: 50, y: 24, amount: 800 }], relics: [{ x: 26, y: 20 }], wrecks: [{ x: 20, y: 34, salt: 300 }], decor: [] }
const c = (cells: number) => cells * CELL
const field = (setup: ConstructorParameters<typeof World>[2] = {}) => new World(MAP, 1, { bases: [false, false], ...setup })
type Bare<T> = T extends unknown ? Omit<T, 'player' | 'army'> : never
const say = (w: World, army: number, cmd: Bare<Command>, by = army) => w.order({ player: by, army, ...cmd } as Command)
const run = (w: World, ticks: number, each?: () => void) => { const all: SimEvent[] = []; for (let i = 0; i < ticks; i++) { w.step(); all.push(...w.events); each?.() } return all }
const at = (w: World, id: number) => { const e = w.entities.get(id)!; return { x: e.x / FP / CELL, y: e.y / FP / CELL } }
const far = (w: World, id: number, x: number, y: number) => { const p = at(w, id); return Math.sqrt((p.x - x) ** 2 + (p.y - y) ** 2) }
/** Every ground unit stands on ground it may stand on. */
function sound(w: World): void {
  for (const e of w.entities.values()) {
    const d = DEFS[e.def]; if (d.kind !== 'unit' || d.air) continue
    const x = Math.floor(e.x / FP / CELL), y = Math.floor(e.y / FP / CELL)
    assert.equal(w.nav.solid[d.hover ? 1 : 0][y * w.map.w + x], 0, `${d.id} ${e.id} is inside a wall at ${x},${y}, tick ${w.tick}`)
  }
}
/** A standing base for one army, without waiting for it. */
function base(w: World, army: 0 | 1, ids: string[], x = 4, y = 4): Record<string, number> {
  const out: Record<string, number> = {}; let cx = x
  for (const id of ids) { const d = DEFS[D[id]]; out[id] = w.spawn(D[id], army, c(cx + d.w! / 2), c(y + d.h! / 2)); cx += d.w! + 1 }
  return out
}

test('maps: shipped maps are valid, a broken one is refused', () => {
  assert.ok(MAPS.estran); assert.deepEqual(validateMap(MAP), [])
  assert.notDeepEqual(validateMap({ ...MAP, terrain: MAP.terrain.slice(1) }), [])
})
test('opening: each army has a Nef, a Racleuse and troops, and room to build on every shipped map', () => {
  for (const m of Object.values(MAPS)) {
    const w = new World(m, 1)
    for (const a of [0, 1] as const) {
      const mine = [...w.entities.values()].filter(e => e.army === a), s = m.starts[a]
      assert.equal(mine.filter(e => e.def === D.nef).length, 1); assert.equal(mine.filter(e => e.def === D.racleuse).length, 1); assert.ok(mine.length > 6)
      assert.ok([[-2, -6], [-2, 4], [5, 0], [-9, 0]].some(([x, y]) => w.canPlace(a, D.condenseur, s.x + x, s.y + y)), `${m.id}: army ${a} has nowhere to build`)
    }
    sound(w)
  }
})
test('construction: queue, cost, placing, rising, requirements, free Racleuse, power', () => {
  const w = new World(MAP, 1, { salt: [2000, 0] })
  assert.match(w.locked(0, D.saline), /Condenseur/); assert.equal(w.locked(0, D.condenseur), '')
  say(w, 0, { kind: 'train', def: D.saline }); w.step(); assert.equal(w.players[0].salt, 2000, 'locked: refused')
  say(w, 0, { kind: 'train', def: D.condenseur }); w.step(); assert.equal(w.players[0].salt, 2000 - DEFS[D.condenseur].cost)
  say(w, 0, { kind: 'place', def: D.condenseur, cx: 13, cy: 6 }); w.step(); assert.equal([...w.entities.values()].filter(e => e.def === D.condenseur).length, 0, 'not ready yet')
  run(w, DEFS[D.condenseur].time * 20); assert.ok(w.players[0].queues['Bâtiments'][0].ready)
  assert.ok(!w.canPlace(0, D.condenseur, 28, 20), 'too far'); assert.ok(!w.canPlace(0, D.condenseur, 6, 8), 'on the Nef'); assert.ok(!w.canPlace(0, D.condenseur, 19, 4), 'on salt')
  assert.ok(w.canPlace(0, D.condenseur, 13, 6))
  say(w, 0, { kind: 'place', def: D.condenseur, cx: 13, cy: 6 }); w.step()
  const b = [...w.entities.values()].find(e => e.def === D.condenseur)!
  assert.ok(b.built < 100 && b.hp < 200); assert.match(w.locked(0, D.saline), /Condenseur/, 'a building must be finished to count')
  const seen = run(w, 90); assert.equal(b.built, 1000); assert.equal(b.hp, DEFS[b.def].hp); assert.ok(seen.some(e => e.kind === 'built')); assert.equal(w.players[0].made, DEFS[D.nef].power! + DEFS[b.def].power!)
  say(w, 0, { kind: 'train', def: D.saline }); run(w, DEFS[D.saline].time * 20 + 5); say(w, 0, { kind: 'place', def: D.saline, cx: 13, cy: 10 }); run(w, 100)
  assert.equal([...w.entities.values()].filter(e => e.def === D.racleuse && e.army === 0).length, 2); assert.equal(w.players[0].used, -DEFS[D.saline].power!)
  sound(w)
})
test('cancel gives the money back, also for a building ready to place; no money, no order', () => {
  const w = new World(MAP, 1, { salt: [300, 0] })
  say(w, 0, { kind: 'train', def: D.condenseur }); run(w, 200); say(w, 0, { kind: 'cancel', def: D.condenseur }); w.step()
  assert.equal(w.players[0].salt, 300); assert.equal(w.players[0].queues['Bâtiments'].length, 0)
  const p = field({ salt: [50, 0] }); base(p, 0, ['condenseur', 'dortoir']); say(p, 0, { kind: 'train', def: D.pelerin }); assert.ok(run(p, 1).some(e => e.kind === 'nomoney')); assert.equal(p.players[0].salt, 50)
})
test('training: rally point, and half speed without power', () => {
  const time = (ids: string[]) => {
    const w = field(), b = base(w, 0, ids); w.step(); say(w, 0, { kind: 'rally', building: b.dortoir, x: c(20), y: c(20) }); say(w, 0, { kind: 'train', def: D.pelerin }); let n = 0, id = -1
    while (n < 400 && id < 0) { w.step(); n++; id = w.events.find(e => e.kind === 'trained')?.id ?? -1 }
    run(w, 900); assert.ok(far(w, id, 20, 20) < 1, 'reached the rally point'); return n
  }
  const fast = time(['condenseur', 'dortoir']), slow = time(['dortoir']), due = DEFS[D.pelerin].time * 20
  assert.ok(Math.abs(fast - due) < 3 && Math.abs(slow - 2 * due) < 4, `${fast} ${slow}`)
})
test('harvest: trips on its own, salt is finite, stays away from salt nobody has seen', () => {
  const w = field({ salt: [0, 0] }); base(w, 0, ['condenseur', 'saline'], 4, 10); w.spawn(D.skiff, 0, c(22), c(12)); w.spawn(D.racleuse, 0, c(12), c(17))
  const seen = run(w, 5000); assert.ok(seen.filter(e => e.kind === 'deposit').length >= 3)
  assert.equal(w.players[0].salt, 1600); assert.equal(w.players[0].mined, 1600); assert.equal(w.saltLeft[0] + w.saltLeft[1], 0); assert.equal(w.saltLeft[2], 800); sound(w)
})
test('harvest: a Saline hemmed in by other buildings still receives salt', () => {
  const w = field({ salt: [0, 0] }); w.spawn(D.saline, 0, c(13), c(20.5)); w.spawn(D.skiff, 0, c(21), c(12)); w.spawn(D.racleuse, 0, c(22), c(12))
  for (const [x, y] of [[6, 14], [10, 14], [14, 14], [18, 14], [18, 18], [18, 21], [18, 24], [6, 17], [6, 20], [6, 23], [8, 26], [12, 26], [16, 27]]) w.spawn(D.condenseur, 0, c(x + 2), c(y + 1.5))
  assert.ok(run(w, 1500).some(e => e.kind === 'deposit' && e.amount > 0))
})
test('orders: next tick, only for the owner, stop, queue of points, nonsense ignored', () => {
  const w = field(); const u = w.spawn(D.pelerin, 0, c(10), c(15)), foe = w.spawn(D.carene, 1, c(50), c(10))
  say(w, 0, { kind: 'move', units: [u], x: c(20), y: c(15) }, 1); say(w, 1, { kind: 'move', units: [u], x: c(20), y: c(15) }); say(w, 0, { kind: 'move', units: [foe], x: c(20), y: c(15) }); w.step()
  assert.equal(w.entities.get(u)!.order, 'idle'); assert.equal(w.entities.get(foe)!.order, 'idle')
  const x = w.entities.get(u)!.x; say(w, 0, { kind: 'move', units: [u], x: c(20), y: c(15) }); w.step(); assert.ok(w.entities.get(u)!.x > x, 'moves on the next tick')
  say(w, 0, { kind: 'stop', units: [u] }); w.step(); const s = w.entities.get(u)!.x; run(w, 20); assert.equal(w.entities.get(u)!.x, s)
  say(w, 0, { kind: 'move', units: [u], x: c(14), y: c(15) }); say(w, 0, { kind: 'move', units: [u], x: c(14), y: c(20), queue: true }); run(w, 300); assert.ok(far(w, u, 14, 20) < 0.3)
  for (const bad of [NaN, Infinity]) say(w, 0, { kind: 'move', units: [u, 999], x: bad, y: 0 })
  w.step(); assert.equal(w.entities.get(u)!.order, 'idle')
})
test('move never stops for enemies but shoots in passing at half rate, amove fights and goes on, hold does not chase, idle units answer', () => {
  const go = (kind: 'move' | 'amove') => { const w = field(); const u = w.spawn(D.carene, 0, c(5), c(20)), t = w.spawn(D.racleuse, 1, c(14), c(17)); say(w, 1, { kind: 'stop', units: [t] }); say(w, 0, { kind, units: [u], x: c(25), y: c(20) }); const seen = run(w, 900); return { w, u, t, shots: seen.filter(e => e.kind === 'shot' && e.id === u).length } }
  const m = go('move'); const calm = field(), lone = calm.spawn(D.carene, 0, c(5), c(20)); say(calm, 0, { kind: 'move', units: [lone], x: c(25), y: c(20) }); const time = (z: World, id: number) => { let n = 0; while (z.entities.get(id)!.order === 'move' || !n) { z.step(); n++ } return n }
  const z = field(), zu = z.spawn(D.carene, 0, c(5), c(20)); z.spawn(D.nef, 1, c(14), c(14)); say(z, 0, { kind: 'move', units: [zu], x: c(25), y: c(20) }); assert.equal(time(z, zu), time(calm, lone), 'no time lost')
  assert.ok(m.shots > 0 && m.shots < 5, `${m.shots}`); assert.ok(far(m.w, m.u, 25, 20) < 0.3)
  const a = go('amove'); assert.ok(a.shots > 5); run(a.w, 1500); assert.ok(!a.w.entities.has(a.t)); assert.ok(far(a.w, a.u, 25, 20) < 0.3, 'goes on after the fight')
  const w = field(), h = w.spawn(D.pelerin, 0, c(10), c(20)); w.spawn(D.fossoyeuse, 1, c(15.5), c(20)); say(w, 0, { kind: 'hold', units: [h] }); run(w, 120); assert.equal(at(w, h).x, 10)
  const i = field(), g = [0, 1, 2].map(k => i.spawn(D.carene, 0, c(10), c(14 + 4 * k))), e = i.spawn(D.harponneur, 1, c(15), c(14)); const seen = run(i, 400)
  assert.ok(!i.entities.has(e)); assert.ok(seen.some(s => s.kind === 'shot' && g.includes(s.id))); run(i, 200); assert.ok(far(i, g[0], 10, 14) < 1.5, 'back to its post')
})
test('attack: chases a target, kills it, then rests; cannot aim at what it does not see', () => {
  const w = field(), u = w.spawn(D.skiff, 0, c(5), c(20)), t = w.spawn(D.fossoyeuse, 1, c(12), c(20)); w.step(); w.step()
  say(w, 0, { kind: 'attack', units: [u], target: t }); say(w, 1, { kind: 'move', units: [t], x: c(28), y: c(35) }); run(w, 600)
  assert.ok(!w.entities.has(t)); assert.equal(w.entities.get(u)!.order, 'idle'); assert.equal(w.players[0].kills, 1); assert.equal(w.players[1].losses, 1)
  const hid = w.spawn(D.pelerin, 1, c(60), c(5)); say(w, 0, { kind: 'attack', units: [u], target: hid }); w.step(); assert.equal(w.entities.get(u)!.order, 'idle')
})
test('siege: fires only when deployed, walks again after folding', () => {
  const w = field(), b = w.spawn(D.bombarde, 0, c(5), c(20)); w.spawn(D.saline, 1, c(18), c(20)); for (const y of [30, 12]) say(w, 0, { kind: 'hold', units: [w.spawn(D.fossoyeuse, 0, c(13), c(y === 30 ? 24 : 16))] })
  assert.equal(run(w, 60).filter(e => e.kind === 'shot' && e.id === b).length, 0, 'idle and folded: silent')
  say(w, 0, { kind: 'deploy', units: [b] }); run(w, RULES.deploy + 2); assert.ok(w.entities.get(b)!.deployed); assert.ok(run(w, 200).some(e => e.kind === 'shot' && e.id === b))
  say(w, 0, { kind: 'move', units: [b], x: c(5), y: c(26) }); run(w, 300); assert.ok(!w.entities.get(b)!.deployed); assert.ok(far(w, b, 5, 26) < 0.4)
})
test('trait heal', () => { const w = field(), p = w.spawn(D.pelerin, 0, c(10), c(20)); w.spawn(D.fossoyeuse, 0, c(13), c(20)); w.entities.get(p)!.hp = 10; assert.ok(run(w, 300).some(e => e.kind === 'heal')); assert.equal(w.entities.get(p)!.hp, DEFS[D.pelerin].hp) })
test('trait stealth', () => {
  const w = field(), v = w.spawn(D.veuve, 0, c(10), c(20)); w.spawn(D.racleuse, 1, c(19), c(22)); say(w, 1, { kind: 'stop', units: [2] }); w.spawn(D.fossoyeuse, 1, c(14), c(23)); let hid = false
  run(w, 2, () => { hid ||= w.entities.get(v)!.hidden && !w.sees(1, v) && w.sees(0, v) }); assert.ok(hid); let shot = false, given = false; run(w, 40, () => { shot ||= w.events.some(e => e.kind === 'shot' && e.id === v); given ||= shot && w.sees(1, v) }); assert.ok(shot); assert.ok(given, 'a shot gives it away')
})
test('stealth ends near an enemy and in the light of a powered Phare', () => {
  const hid = (what: string, dist: number, power = false) => { const w = field(), v = w.spawn(D.veuve, 0, c(10), c(20)); say(w, 0, { kind: 'move', units: [v], x: c(10), y: c(20) }); w.spawn(D[what], 1, c(10 + dist), c(20)); if (power) w.spawn(D.condenseur, 1, c(50), c(5)); w.step(); w.step(); return w.entities.get(v)!.hidden }
  assert.ok(hid('fossoyeuse', 4)); assert.ok(!hid('fossoyeuse', 2.5)); assert.ok(!hid('phare', 8, true)); assert.ok(hid('phare', 8, false), 'a dark Phare sees nothing')
})
test('several producers speed up their tab, up to a limit', () => {
  const time = (n: number) => { const w = field({ salt: [9000, 0] }); for (let i = 0; i < 3; i++) w.spawn(D.condenseur, 0, c(4 + i * 5), c(4)); for (let i = 0; i < n; i++) w.spawn(D.dortoir, 0, c(5 + (i % 3) * 8), c(12 + Math.floor(i / 3) * 7)); w.step(); say(w, 0, { kind: 'train', def: D.harponneur }); let t = 0; while (t < 400) { w.step(); t++; if (w.events.some(e => e.kind === 'trained')) break } return t }
  const one = time(1); assert.ok(Math.abs(one / time(2) - 1.5) < 0.05); assert.ok(Math.abs(one / time(3) - 2) < 0.07); assert.ok(Math.abs(one / time(6) - 2.5) < 0.1)
})
test('trait burn: the ground goes on burning', () => {
  const w = field(), b = w.spawn(D.brulesel, 0, c(10), c(20)), t = w.spawn(D.racleuse, 1, c(14), c(20)); say(w, 1, { kind: 'stop', units: [t] }); run(w, 60); say(w, 0, { kind: 'move', units: [b], x: c(4), y: c(20) }); run(w, 10)
  const hp = w.entities.get(t)!.hp; assert.ok(w.fires.length > 0 && w.fires[0].left > 0 && w.fires[0].r === RULES.fireRadius); run(w, 40); assert.ok(w.entities.get(t)!.hp < hp); run(w, 60); const end = w.entities.get(t)!.hp; run(w, 60); assert.equal(w.entities.get(t)!.hp, end)
})
test('trait feast', () => { const w = field(), big = w.spawn(D.ossuaire, 0, c(10), c(20)), low = w.spawn(D.pelerin, 1, c(14), c(20)); w.entities.get(big)!.hp = 1000; w.entities.get(low)!.hp = 1; run(w, 60); assert.ok(!w.entities.has(low)); const hp = w.entities.get(big)!.hp; assert.ok(hp > 1000 && hp <= 1000 + RULES.feast) })
test('trait rage', () => { const w = field(), p = w.spawn(D.penitent, 0, c(10), c(20)); w.spawn(D.nef, 1, c(16), c(20)); w.entities.get(p)!.hp = 62; const e = run(w, 60).find(s => s.kind === 'shot' && s.id === p)!; assert.ok(e.amount > DEFS[D.penitent].weapon!.damage * 1.8) })
test('trait stun: brief, not for ever', () => {
  const w = field(), t = w.spawn(D.racleuse, 1, c(14), c(20)); w.spawn(D.corne, 0, c(10), c(20)); say(w, 1, { kind: 'move', units: [t], x: c(28), y: c(20) }); let froze = 0, last = 0
  run(w, 80, () => { const u = w.entities.get(t)!; if (u.x === last) froze++; last = u.x }); assert.ok(froze >= 5 && froze < 40, `${froze}`)
})
test('air and hover: a glider crosses cliffs, a skiff crosses brine, a tank goes round', () => {
  const w = field(), g = w.spawn(D.goeland, 0, c(28), c(20)), s = w.spawn(D.skiff, 0, c(41), c(25)), t = w.spawn(D.carene, 0, c(40), c(22))
  say(w, 0, { kind: 'move', units: [g], x: c(37), y: c(20) }); say(w, 0, { kind: 'move', units: [s], x: c(51), y: c(25) }); say(w, 0, { kind: 'move', units: [t], x: c(53), y: c(22) }); let wet = false
  run(w, 120, () => { const p = at(w, s); wet ||= p.x > 45 && p.x < 47 && p.y > 20.5 && p.y < 29.5; sound(w) }); assert.ok(far(w, g, 37, 20) < 0.3); assert.ok(far(w, s, 51, 25) < 0.3); assert.ok(wet)
  run(w, 400, () => sound(w)); assert.ok(far(w, t, 53, 22) < 0.5)
})
test('fog: sight, memory, ghosts of buildings', () => {
  const w = field(), s = w.spawn(D.skiff, 0, c(8), c(20)), b = w.spawn(D.dortoir, 1, c(24), c(20)); run(w, 2)
  assert.ok(!w.sees(0, b)); assert.equal(w.ghosts(0).length, 0); assert.equal(w.fog[0][20 * 64 + 10], 2); assert.equal(w.fog[0][35 * 64 + 60], 0)
  say(w, 0, { kind: 'move', units: [s], x: c(18), y: c(20) }); run(w, 120); assert.ok(w.sees(0, b)); assert.equal(w.ghosts(0).length, 0)
  say(w, 0, { kind: 'move', units: [s], x: c(6), y: c(20) }); run(w, 150); assert.ok(!w.sees(0, b)); assert.equal(w.ghosts(0)[0].id, b); assert.equal(w.fog[0][20 * 64 + 20], 1)
  say(w, 1, { kind: 'sell', building: b }); run(w, 4); assert.equal(w.ghosts(0).length, 1, 'still remembered'); say(w, 0, { kind: 'move', units: [s], x: c(18), y: c(20) }); run(w, 150); assert.equal(w.ghosts(0).length, 0)
})
test('relics and wrecks: held after five quiet seconds, contested by an enemy; looted once by infantry', () => {
  const w = field({ salt: [0, 0] }), a = w.spawn(D.pelerin, 0, c(25), c(21)); run(w, 90); assert.equal(w.relicOwner[0], -1); assert.ok(run(w, 30).some(e => e.kind === 'relic')); assert.equal(w.relicOwner[0], 0)
  const before = w.players[0].salt; run(w, 200); assert.equal(w.players[0].salt - before, RULES.relicSalt * 10)
  say(w, 0, { kind: 'move', units: [a], x: c(20), y: c(34) }); const seen = run(w, 600); assert.equal(seen.filter(e => e.kind === 'loot').length, 1); assert.equal(w.wreckTaken[0], 1); assert.equal(w.relicOwner[0], 0); assert.equal(w.fog[0][20 * 64 + 26], 2, 'an owned lighthouse sees')
  const k = field(); k.spawn(D.fossoyeuse, 0, c(25), c(20)); k.spawn(D.fossoyeuse, 1, c(28), c(20)); run(k, 200); assert.equal(k.relicOwner[0], -1)
})
test('Le Rejeu: charges, raises the recent dead for a while', () => {
  const w = field(); base(w, 0, ['condenseur', 'reliquaire', 'dortoir']); w.step(); assert.equal(w.players[0].rejeu, RULES.rejeuEvery - 1); assert.equal(w.players[1].rejeu, -1); w.players[0].rejeu = 1
  for (let i = 0; i < 24; i++) w.entities.get(w.spawn(D.pelerin, 0, c(8 + i % 8), c(20 + Math.floor(i / 8))))!.hp = 1
  w.spawn(D.ossuaire, 1, c(12), c(26)); run(w, 600); const kills = w.players[1].kills; assert.ok(kills >= 20, `${kills}`)
  const n = w.entities.size; say(w, 0, { kind: 'rejeu', x: c(6), y: c(14) }); assert.ok(run(w, 1).some(e => e.kind === 'rejeu')); assert.equal(w.entities.size, n + RULES.rejeuCount); sound(w); assert.ok(w.players[0].rejeu > RULES.rejeuEvery - 10)
  const losses = w.players[0].losses, left = 24 - kills; run(w, RULES.rejeuLife + 5); assert.ok([...w.entities.values()].filter(e => e.def === D.pelerin && e.army === 0).length <= left); assert.ok(w.players[0].losses - losses <= left, 'the raised do not count as losses')
})
test('repair and sell', () => {
  const w = field({ salt: [1000, 0] }), b = base(w, 0, ['condenseur', 'dortoir']), full = DEFS[D.dortoir].hp; w.entities.get(b.dortoir)!.hp = full / 2
  say(w, 0, { kind: 'repair', building: b.dortoir }); run(w, 400); assert.equal(w.entities.get(b.dortoir)!.hp, full); assert.ok(w.players[0].salt < 1000 && w.players[0].salt > 900)
  const s = w.players[0].salt; say(w, 1, { kind: 'sell', building: b.dortoir }); w.step(); assert.ok(w.entities.has(b.dortoir), 'not yours to sell')
  say(w, 0, { kind: 'sell', building: b.dortoir }); w.step(); assert.equal(w.events.find(e => e.kind === 'sold')?.amount, DEFS[D.dortoir].cost / 2); assert.equal(w.players[0].salt, s + DEFS[D.dortoir].cost / 2); assert.ok(!w.entities.has(b.dortoir)); assert.equal(w.nav.solid[0][5 * 64 + 10], 0, 'the ground is free again')
})
test('Phare: shoots, also at the sky, and goes out without power', () => {
  const lit = field(), dark = field(); lit.spawn(D.condenseur, 0, c(5), c(5))
  for (const w of [lit, dark]) { w.spawn(D.phare, 0, c(10), c(20)); w.spawn(D.goeland, 1, c(14), c(20)); w.spawn(D.fossoyeuse, 0, c(14), c(23)) }
  assert.ok(run(lit, 100).some(e => e.kind === 'shot' && e.def === D.phare)); assert.ok(!run(dark, 100).some(e => e.kind === 'shot' && e.def === D.phare))
})
test('victory: losing every building; missions without bases; the war goes on afterwards', () => {
  const w = new World(MAP, 1); const nef = [...w.entities.values()].find(e => e.def === D.nef && e.army === 1)!; w.step(); assert.equal(w.winner, -1); say(w, 1, { kind: 'sell', building: nef.id })
  const seen = run(w, 30); assert.equal(w.winner, 0); assert.equal(seen.filter(e => e.kind === 'win').length, 1)
  const m = field(), hero = m.spawn(D.pelerin, 0, c(5), c(30)); run(m, 20); assert.equal(m.winner, -1)
  const camp = m.spawn(D.phare, 1, c(20.3), c(30.2)); assert.equal(m.entities.get(camp)!.built, 1000); assert.equal(m.entities.get(camp)!.x % (CELL * FP), 0); assert.equal(m.nav.solid[0][30 * 64 + 20], 1, 'blocks at once'); run(m, 20); assert.equal(m.winner, -1)
  say(m, 1, { kind: 'sell', building: camp }); assert.equal(run(m, 3).filter(e => e.kind === 'win').length, 1); assert.equal(m.winner, 0)
  say(m, 0, { kind: 'move', units: [hero], x: c(8), y: c(30) }); const after = run(m, 200); assert.ok(far(m, hero, 8, 30) < 0.3); assert.ok(!after.some(e => e.kind === 'win'))
})
test('buildings push units out of their footprint', () => {
  const w = new World(MAP, 1, { salt: [5000, 0] }), us = [0, 1, 2, 3, 4].map(k => w.spawn(D.pelerin, 0, c(14 + k * 0.6), c(12))), t = w.spawn(D.carene, 0, c(15), c(12)); say(w, 0, { kind: 'train', def: D.condenseur }); run(w, DEFS[D.condenseur].time * 20 + 5)
  say(w, 0, { kind: 'place', def: D.condenseur, cx: 13, cy: 10 }); run(w, 60); assert.ok([...w.entities.values()].some(e => e.def === D.condenseur)); sound(w); assert.ok([...us, t].every(u => w.entities.has(u)))
})
test('a harvester squeezed between a Nef and two new buildings gets out and works', () => {
  const m = MAPS.estran, w = new World(m, 1, { salt: [0, 0] }); w.spawn(D.condenseur, 0, c(m.starts[0].x + 8), c(m.starts[0].y)); w.spawn(D.saline, 0, c(m.starts[0].x + 7), c(m.starts[0].y + 4.5))
  run(w, 1800); assert.ok(w.players[0].mined > 0)
})
test('a new building cannot lock anyone in', () => {
  const w = new World(MAP, 1, { salt: [9000, 0] }); const r = w.spawn(D.racleuse, 0, c(22), c(20)), p = w.spawn(D.pelerin, 0, c(22), c(20)); say(w, 0, { kind: 'stop', units: [r] })
  for (const [x, y] of [[18, 15], [18, 23], [22, 15], [22, 23], [15, 15], [15, 18], [15, 21]]) w.spawn(D.condenseur, 0, c(x + 2), c(y + 1.5)); run(w, 20); assert.ok(far(w, r, 22, 20) < 3, 'still has a way out')
  w.spawn(D.saline, 0, c(28), c(18.5)); w.spawn(D.saline, 0, c(28), c(23.5)); run(w, 40); sound(w)
  for (const id of [r, p]) { say(w, 0, { kind: 'move', units: [id], x: c(id === r ? 8 : 14), y: c(34) }); run(w, 900); assert.ok(far(w, id, id === r ? 8 : 14, 34) < 1, `${DEFS[w.entities.get(id)!.def].id} is locked in`) }
})

function crossing(w: World, ids: number[], x: number, y: number, limit: number, near: number, each?: () => void): number {
  say(w, 0, { kind: 'move', units: ids, x: c(x), y: c(y) }); let n = 0
  while (n < limit) { w.step(); n++; sound(w); each?.(); if (ids.every(i => w.entities.get(i)!.order === 'idle')) break }
  run(w, 300)
  for (const i of ids) assert.ok(far(w, i, x, y) < near, `${DEFS[w.entities.get(i)!.def].id} ${i} stopped ${far(w, i, x, y).toFixed(1)} cells away`)
  return n
}
test('pass: 40 units cross; infantry by the one-cell gap, vehicles by the wide one; then all rest', () => {
  const w = field(), ids: number[] = [], thin = new Set<number>()
  for (let k = 0; k < 30; k++) ids.push(w.spawn(k % 3 ? D.pelerin : D.harponneur, 0, c(16 + k % 6), c(10 + Math.floor(k / 6))))
  for (let k = 0; k < 10; k++) ids.push(w.spawn([D.carene, D.brulesel, D.skiff, D.racleuse, D.penitent][k % 5], 0, c(8 + (k % 3) * 3.5), c(16 + Math.floor(k / 3) * 3.5)))
  const n = crossing(w, ids, 40, 12, 2400, 11, () => { for (const i of ids) { const p = at(w, i); if (p.x > 32 && p.x < 34 && p.y < 10) { thin.add(i); assert.equal(DEFS[w.entities.get(i)!.def].armor, 'chair') } } })
  console.log(`  40 units through the passes in ${(n / 20).toFixed(0)} s, ${thin.size} by the narrow one`); assert.ok(thin.size >= 25)
  run(w, 60); const before = ids.map(i => w.entities.get(i)!.x); run(w, 40); assert.deepEqual(ids.map(i => w.entities.get(i)!.x), before, 'nobody trembles')
  for (const i of ids) for (const j of ids) if (i < j) { const a = w.entities.get(i)!, b = w.entities.get(j)!, d = Math.sqrt((a.x - b.x) ** 2 + (a.y - b.y) ** 2) / FP; assert.ok(d > (DEFS[a.def].radius + DEFS[b.def].radius) * 0.85, `overlap ${i} ${j}`) }
})
test('two columns meet in the wide pass and both get through', () => {
  const w = field(), a = Array.from({ length: 8 }, (_, k) => w.spawn(D.carene, 0, c(20 + (k % 4) * 3), c(29 + Math.floor(k / 4) * 3.2))), b = Array.from({ length: 8 }, (_, k) => w.spawn(D.carene, 0, c(38 + (k % 4) * 3.1), c(32 + Math.floor(k / 4) * 3)))
  say(w, 0, { kind: 'move', units: b, x: c(16), y: c(24) }); const n = crossing(w, a, 46, 34, 3000, 10); console.log(`  the first column took ${(n / 20).toFixed(0)} s`); run(w, Math.max(0, 1800 - n), () => sound(w)); for (const i of b) assert.ok(far(w, i, 16, 24) < 10, `${far(w, i, 16, 24)}`)
})
test('two colossi meet in a pass just wide enough for one', () => {
  const tight: MapData = { ...MAP, terrain: MAP.terrain.map((r, y) => y === 33 ? r.slice(0, 32) + '..' + r.slice(34) : r) }, w = new World(tight, 1, { bases: [false, false] }), a = w.spawn(D.ossuaire, 0, c(24), c(32)), b = w.spawn(D.ossuaire, 0, c(42), c(32))
  say(w, 0, { kind: 'move', units: [a], x: c(42), y: c(32) }); say(w, 0, { kind: 'move', units: [b], x: c(24), y: c(32) }); run(w, 1500, () => sound(w)); assert.ok(far(w, a, 42, 32) < 1 && far(w, b, 24, 32) < 1)
})
test('unreachable goal: goes as near as it can and stops', () => {
  const w = field(), u = w.spawn(D.ossuaire, 0, c(10), c(20)); say(w, 0, { kind: 'move', units: [u], x: c(50), y: c(10) }); run(w, 1600); assert.equal(w.entities.get(u)!.order, 'idle'); assert.ok(at(w, u).x > 26 && at(w, u).x < 32); sound(w)
})

/** Two armies with bases, ordered about without pause. */
function war(seed: number, ticks: number, each?: (w: World) => void): World {
  const w = new World(MAPS.estran, seed), kinds = ['pelerin', 'harponneur', 'carene', 'skiff', 'brulesel', 'penitent', 'corne', 'bombarde', 'goeland', 'fossoyeuse', 'veuve', 'ossuaire'], ids: number[][] = [[], []]
  for (const a of [0, 1] as const) { const s = w.map.starts[a]; for (let k = 0; k < 70; k++) ids[a].push(w.spawn(D[kinds[k % 12]], a, c(s.x + (a ? -4 : 8) + (k % 9) * 1.3 * (a ? -1 : 1)), c(s.y + (a ? 6 : -14) + Math.floor(k / 9) * 1.2))) }
  for (let t = 0; t < ticks; t++) {
    if (t % 400 === 0) for (const a of [0, 1] as const) say(w, a, { kind: t % 800 ? 'move' : 'amove', units: ids[a], x: c([48, 30, 60, 40][t / 400 % 4]), y: c([32, 28, 30, 34][t / 400 % 4]) })
    if (t % 100 === 0) for (const a of [0, 1] as const) { say(w, a, { kind: 'train', def: D.condenseur }); say(w, a, { kind: 'place', def: D.condenseur, cx: w.map.starts[a].x + 5, cy: w.map.starts[a].y - 3 }) }
    w.step(); each?.(w)
  }
  return w
}
test('deterministic: the same long battle twice, another with another seed; nobody in a wall', () => {
  const marks: number[] = [], a = war(7, 2400, w => { if (w.tick % 200 === 0) { marks.push(w.checksum()); sound(w) } })
  const again: number[] = []; war(7, 2400, w => { if (w.tick % 200 === 0) again.push(w.checksum()) }); assert.deepEqual(marks, again)
  assert.ok(a.players[0].kills + a.players[1].kills > 60, `${a.players[0].kills} ${a.players[1].kills}`); assert.notEqual(war(8, 400).checksum(), marks[1])
})
test('speed: 400 units at war on 96 x 64, median step under 4 ms', () => {
  const w = new World(MAPS.estran, 3), ids: number[][] = [[], []], kinds = ['pelerin', 'harponneur', 'pelerin', 'carene', 'skiff', 'brulesel', 'pelerin', 'penitent', 'corne', 'harponneur']
  for (const a of [0, 1] as const) for (let k = 0; k < 200; k++) ids[a].push(w.spawn(D[kinds[k % 10]], a, c(w.map.starts[a].x + (a ? -20 : 0) + (k % 20) * 1.2), c(w.map.starts[a].y + (a ? 4 : -20) + Math.floor(k / 20) * 1.4)))
  const times: number[] = []; let most = 0
  for (let t = 0; t < 1500; t++) {
    if (t % 300 === 0) for (const a of [0, 1] as const) say(w, a, { kind: 'amove', units: ids[a], x: c(48), y: c(32) })
    const s = performance.now(); w.step(); times.push(performance.now() - s); most = Math.max(most, w.entities.size)
  }
  const q = [...times].sort((a, b) => a - b), slow = times.map((t, i) => [t, i]).sort((a, b) => b[0] - a[0]).slice(0, 6).map(([t, i]) => `${i}:${t.toFixed(1)}`)
  console.log(`  ${most} entities, step median ${q[750].toFixed(2)} ms, 99% ${q[1485].toFixed(2)} ms, worst ${slow.join(' ')}, ${w.entities.size} left`); assert.ok(q[750] < 4, `${q[750]}`)
})
test('repeat: a unit on standing order is trained again and again while there is salt, and stops when told', () => {
  const w = field({ salt: [400, 0] }); base(w, 0, ['nef', 'condenseur', 'dortoir'])
  say(w, 0, { kind: 'repeat', def: D.pelerin }); w.step(); assert.deepEqual(w.players[0].repeat, [D.pelerin])
  const n = (all: SimEvent[]) => all.filter(e => e.kind === 'trained').length, price = DEFS[D.pelerin].cost
  assert.equal(n(run(w, 1200)), Math.floor(400 / price), 'all the salt, no more'); assert.ok(w.players[0].salt < price)
  w.players[0].salt = 1000; say(w, 0, { kind: 'repeat', def: D.pelerin }); w.step(); assert.equal(n(run(w, 400)), 0)
})
test('bounty and ranks: destroying pays a tenth, and makes veterans who hit harder', () => {
  const w = field(), a = w.spawn(D.carene, 0, c(10), c(20)); w.entities.get(a)!.hp = 100
  const all: SimEvent[] = [], prey = () => { const id = w.spawn(D.fossoyeuse, 1, c(13), c(20)); w.entities.get(id)!.hp = 5; const seen = run(w, 100); assert.ok(!w.entities.has(id)); return seen } // one at a time, or they mend each other
  for (let i = 0; i < 5; i++) all.push(...prey())
  const pay = all.filter(e => e.kind === 'bounty'); assert.equal(pay.length, 5); assert.ok(pay.every(e => e.army === 0 && e.amount === 18)); assert.equal(w.players[0].bounty, 90)
  const e = w.entities.get(a)!; assert.equal(e.kills, 5); assert.equal(e.rank, 0, '900 of prey for 480: not yet'); const more = prey()
  assert.equal(e.rank, 1); assert.ok(more.some(q => q.kind === 'promoted' && q.id === a)); assert.ok(e.hp > 100, 'cheered up')
  w.spawn(D.nef, 1, c(16), c(20)); const shot = run(w, 200).find(q => q.kind === 'shot' && q.id === a)!; assert.equal(shot.amount, Math.round(DEFS[D.carene].weapon!.damage * (1 + RULES.rankDamage)))
})
test('boarding: enemy infantry takes a wrecked vehicle, its own side and flyers never', () => {
  const wreck = () => { const w = field(), v = w.spawn(D.carene, 1, c(20), c(20)); w.entities.get(v)!.hp = 1; w.spawn(D.harponneur, 0, c(17), c(20)); return { w, v } }
  { const { w, v } = wreck(), men = [...w.entities.values()].filter(e => e.army === 0).length, all = run(w, 400), b = all.find(e => e.kind === 'boarded')!
    assert.ok(!w.entities.has(v)); assert.ok(b, 'idle infantry goes to it by itself'); const e = w.entities.get(b.id)!; assert.equal(e.army, 0); assert.equal(e.def, D.carene); assert.ok(e.prize); assert.equal(e.hp, Math.round(DEFS[D.carene].hp * RULES.hullHp))
    assert.equal([...w.entities.values()].filter(e => e.army === 0).length, men, 'one man became the crew'); assert.equal(w.hulls.length, 0)
    e.hp = 1; w.spawn(D.harponneur, 1, c(24), c(20)); run(w, 100); assert.ok(!w.entities.has(b.id)); assert.equal(w.hulls.length, 0, 'a prize is taken once') }
  { const w = field(), v = w.spawn(D.carene, 1, c(20), c(20)); w.entities.get(v)!.hp = 1; w.spawn(D.phare, 0, c(14), c(20)); w.spawn(D.condenseur, 0, c(6), c(20)); w.spawn(D.pelerin, 1, c(20), c(24)); const all = run(w, 700); assert.ok(!all.some(e => e.kind === 'boarded')); assert.equal(w.hulls.length, 0, 'gone after a while') }
  { const w = field(), v = w.spawn(D.goeland, 1, c(20), c(20)); w.entities.get(v)!.hp = 1; w.spawn(D.harponneur, 0, c(16), c(20)); run(w, 60); assert.ok(!w.entities.has(v)); assert.equal(w.hulls.length, 0) }
})
test('formation: armour in front, healers behind, and nobody runs ahead of the pack', () => {
  const w = field(), ids = [['fossoyeuse', 6], ['pelerin', 8], ['harponneur', 9], ['carene', 10], ['brulesel', 12]].map(([d, y]) => w.spawn(D[d as string], 0, c(10), c(y as number)))
  say(w, 0, { kind: 'amove', units: ids, x: c(28), y: c(9) }); run(w, 220); const xs = ids.map(id => at(w, id).x); assert.ok(Math.max(...xs) - Math.min(...xs) < 7, `spread ${xs.map(x => x.toFixed(1))}`)
  run(w, 500); const [heal, foot, , tank] = ids.map(id => at(w, id).x); assert.ok(tank > foot && foot > heal, `${tank} ${foot} ${heal}`)
})
test('last stand: once an army has lost three buildings and keeps four at most, the other side sees where they are', () => {
  const w = field(), own = w.spawn(D.nef, 0, c(28), c(5)) /* out of sight of the doomed ones */, left = [[52, 6], [58, 12], [52, 34], [58, 34]].map(([x, y]) => w.spawn(D.condenseur, 1, c(x), c(y))), doomed = [14, 22, 30].map(y => w.spawn(D.condenseur, 1, c(14), c(y)))
  run(w, 40); assert.ok(left.every(id => !w.ghosts(0).some(g => g.id === id)), 'nothing given away before')
  for (const id of doomed) { const e = w.entities.get(id)!; e.hp = 1; w.spawn(D.carene, 0, e.x / FP + 260, e.y / FP) }
  run(w, 300); assert.ok(doomed.every(id => !w.entities.has(id))); assert.deepEqual(w.ghosts(0).map(g => g.id).sort(), [...left].sort()); assert.ok(!w.ghosts(1).some(g => g.id === own), 'only for the loser')
})
test('a group sent against one building uses its guns: nobody anchors in front of the others', () => {
  for (const [def, least] of [['bombarde', 8], ['carene', 8], ['pelerin', 10]] as const) {
    const open: MapData = { ...MAP, w: 96, h: 64, terrain: Array.from({ length: 64 }, (_, y) => Array.from({ length: 96 }, (_, x) => (x === 0 || y === 0 || x === 95 || y === 63 ? '#' : '.')).join('')), starts: [{ x: 8, y: 55 }, { x: 86, y: 8 }], salt: [], relics: [], wrecks: [] }
    const w = new World(open, 2, { bases: [false, false] }), t = w.spawn(D.saline, 1, c(60), c(30)); w.spawn(D.nef, 1, c(86), c(8)); w.spawn(D.nef, 0, c(8), c(55)); w.spawn(D.goeland, 0, c(56), c(30))
    const ids = Array.from({ length: 12 }, (_, k) => w.spawn(D[def], 0, c(36 + (k % 4) * 2.6), c(24 + Math.floor(k / 4) * 2.6))), fired = new Set<number>(); run(w, 1); say(w, 0, { kind: 'attack', units: ids, target: t })
    for (let k = 0; k < 1100; k++) { w.entities.get(t)!.hp = DEFS[D.saline].hp; w.step(); if (k > 700) for (const e of w.events) if (e.kind === 'shot' && ids.includes(e.id)) fired.add(e.id) }
    assert.ok(fired.size >= least, `${def}: ${fired.size} of 12 fire`)
  }
})
// Expansion: 64 x 40 of its own, open on both sides of the wall
const mine = (w: World, def: number, army = 0) => [...w.entities.values()].filter(e => e.def === def && e.army === army)
test('settle: the Arche drives there, unfolds in five seconds, and a whole Comptoir stands in its place', () => {
  const w = field(), a = w.spawn(D.arche, 0, c(8), c(30)); w.spawn(D.skiff, 0, c(18), c(30)); w.step(); w.step(); say(w, 0, { kind: 'settle', units: [a], x: c(18.5), y: c(30) })
  const seen: SimEvent[] = []; let n = 0; while (n++ < 900 && !mine(w, D.comptoir).length) { w.step(); seen.push(...w.events) }
  const start = seen.find(e => e.kind === 'unfold')!, b = mine(w, D.comptoir)[0]; assert.ok(start && start.id === a && start.ticks === RULES.unfold); assert.deepEqual([b.x / FP / CELL, b.y / FP / CELL], [18.5, 30])
  assert.ok(!w.entities.has(a)); assert.equal(b.built, 1000); assert.equal(b.hp, DEFS[D.comptoir].hp); assert.ok(seen.some(e => e.kind === 'built' && e.id === b.id)); assert.ok(!seen.some(e => e.kind === 'death')); assert.equal(w.players[0].losses, 0)
  w.step(); assert.equal(w.players[0].made, DEFS[D.comptoir].power); run(w, 60); sound(w); assert.equal(w.winner, -1)
})
test('settle: the Arche turns east on the spot before it unfolds, and can still be called away while it turns', () => {
  const w = field(), a = w.spawn(D.arche, 0, c(18), c(30)); w.spawn(D.skiff, 0, c(8), c(24)); w.step(); w.step(); say(w, 0, { kind: 'settle', units: [a], x: c(9.5), y: c(30) }); const e = w.entities.get(a)!; let turned = 0, last = -1
  for (let n = 0; n < 900 && !e.unfold; n++) { w.step(); if (far(w, a, 9.5, 30) < 1) { if (last >= 0 && e.facing !== last) turned++; last = e.facing } }
  assert.ok(e.unfold! > 0 && turned > 15, `turned for ${turned} ticks`); assert.equal(e.facing, 0); run(w, 50, () => assert.equal(e.facing, 0)); run(w, 60); assert.equal(mine(w, D.comptoir).length, 1)
  const v = field(), b = v.spawn(D.arche, 0, c(18), c(30)); v.spawn(D.skiff, 0, c(8), c(24)); v.step(); v.step(); say(v, 0, { kind: 'settle', units: [b], x: c(9.5), y: c(30) }); const u = v.entities.get(b)! as unknown as { halt: number; unfold: number }; for (let n = 0; n < 900 && !u.halt; n++) v.step(); assert.equal(u.unfold, 0); say(v, 0, { kind: 'move', units: [b], x: c(18), y: c(24) }); run(v, 400); assert.ok(far(v, b, 18, 24) < 0.5); assert.equal(mine(v, D.comptoir).length, 0)
})
test('settle: another order stops it on the way, none once it unfolds; a wounded Arche makes a wounded Comptoir; destroyed, it makes none', () => {
  const go = () => { const w = field(), a = w.spawn(D.arche, 0, c(10), c(30)); w.step(); w.step(); say(w, 0, { kind: 'settle', units: [a], x: c(13), y: c(30) }); return { w, a } }
  const x = go(); run(x.w, 20); assert.ok(x.w.entities.get(x.a)!.site); say(x.w, 0, { kind: 'move', units: [x.a], x: c(8), y: c(24) }); run(x.w, 500); assert.ok(far(x.w, x.a, 8, 24) < 0.5); assert.equal(mine(x.w, D.comptoir).length, 0)
  const y = go(); let n = 0; while (n++ < 300 && !y.w.entities.get(y.a)!.unfold) y.w.step(); y.w.entities.get(y.a)!.hp = DEFS[D.arche].hp / 2; say(y.w, 0, { kind: 'move', units: [y.a], x: c(8), y: c(24) }); run(y.w, RULES.unfold + 5); assert.ok(Math.abs(mine(y.w, D.comptoir)[0].hp / DEFS[D.comptoir].hp - 0.5) < 0.01)
  const z = go(); n = 0; while (n++ < 300 && !z.w.entities.get(z.a)!.unfold) z.w.step(); z.w.entities.get(z.a)!.hp = 1; const p = z.w.spawn(D.carene, 1, c(16), c(27)); say(z.w, 1, { kind: 'attack', units: [p], target: z.a }); run(z.w, RULES.unfold + 60); assert.equal(mine(z.w, D.comptoir).length, 0); assert.ok(!z.w.entities.has(z.a))
})
test('settle: where, and why not, in plain words; a near miss is shifted, two Arches share the room', () => {
  const w = field(), a = w.spawn(D.arche, 0, c(8), c(30)), b = w.spawn(D.arche, 0, c(8), c(26)); w.spawn(D.skiff, 0, c(20), c(8)); w.spawn(D.skiff, 0, c(26), c(26)); w.spawn(D.skiff, 0, c(14), c(26)); run(w, 3)
  assert.ok(w.canSettle(0, 14, 28)); assert.equal(w.settleRefusal(0, 14, 28), ''); assert.match(w.settleRefusal(0, 18, 4), /sel/); assert.match(w.settleRefusal(0, 24, 18), /phare/); assert.match(w.settleRefusal(0, 50, 5), /aller voir|allé voir/); assert.match(w.settleRefusal(0, -4, 28), /carte s’arrête/)
  assert.ok(!w.canSettle(1, 14, 28), 'the other side has not seen it'); const p = w.plot(0, D.comptoir); assert.ok(p.at[28 * 64 + 14] && !p.at[4 * 64 + 18]); assert.ok(w.nearest(0, D.comptoir, 18, 4))
  say(w, 0, { kind: 'settle', units: [a, b], x: c(20.5), y: c(6) }); run(w, 1500); const l = mine(w, D.comptoir); assert.equal(l.length, 2); for (const e of l) assert.ok(Math.abs(e.x / FP / CELL - 20.5) < 13)
  const [q, r] = l.map(e => ({ x: e.x / FP / CELL, y: e.y / FP / CELL })); assert.ok(Math.abs(q.x - r.x) >= 5 || Math.abs(q.y - r.y) >= 4)
})
test('settle: fourteen cells from the enemy, as far as we know him; no building on a place where an Arche unfolds', () => {
  const w = field(); w.spawn(D.phare, 1, c(20), c(30)); assert.ok(!w.settleRefusal(0, 24, 28).includes('Trop près')); const s = w.spawn(D.skiff, 0, c(16), c(30)); w.entities.get(s)!.hp = 9000; run(w, 3)
  assert.match(w.settleRefusal(0, 12, 28), /Trop près/); assert.ok(!w.plot(0, D.comptoir).at[28 * 64 + 12])
  const v = field({ salt: [9000, 0] }); v.spawn(D.nef, 0, c(8), c(30)); const a = v.spawn(D.arche, 0, c(16), c(30)); run(v, 3); say(v, 0, { kind: 'settle', units: [a], x: c(16.5), y: c(30) }); let n = 0; while (n++ < 200 && !v.entities.get(a)!.unfold) v.step()
  assert.ok(!v.canPlace(0, D.condenseur, 15, 29)); assert.match(v.refusal(0, D.condenseur, 15, 29), /Arche/); assert.ok(v.canPlace(0, D.condenseur, 15, 34)); run(v, 120); assert.equal(mine(v, D.comptoir).length, 1)
})
test('comptoir: one builds around it, it takes salt in twice the time, and stands in for a lost Nef', () => {
  const w = field({ salt: [9000, 0] }); w.spawn(D.comptoir, 0, c(16.5), c(12)); w.step(); w.step(); assert.equal(w.locked(0, D.condenseur), ''); assert.ok(w.canPlace(0, D.condenseur, 22, 11)); assert.ok(w.canPlace(0, D.nef, 8, 14)); assert.equal(w.locked(0, D.comptoir), 'Inconnu', 'never for sale')
  say(w, 0, { kind: 'train', def: D.condenseur }); run(w, 200); say(w, 0, { kind: 'place', def: D.condenseur, cx: 8, cy: 11 }); run(w, 100); assert.equal(mine(w, D.condenseur).length, 1); assert.equal(w.locked(0, D.saline), '')
  const trip = (home: string) => { const f = field({ salt: [0, 0] }), b = f.spawn(D[home], 0, c(14), c(6)), h = f.spawn(D.racleuse, 0, c(18.5), c(8)), u = f.entities.get(h)! as unknown as { phase: number }; let t = 0; for (let k = 0; k < 2500 && !f.players[0].mined; k++) { f.step(); if (u.phase === 3) t++ } assert.ok(b && f.players[0].mined, home); return t }
  assert.ok(Math.abs(trip('comptoir') - trip('saline') * RULES.depotSlow) <= 2)
})
test('comptoir: a Racleuse sent to it works there; a worked out field sends it to the one near a depot', () => {
  const far2: MapData = { ...MAP, salt: [{ x: 14, y: 8, amount: 400 }, { x: 14, y: 30, amount: 5000 }, { x: 28, y: 8, amount: 5000 }] }, w = new World(far2, 1, { bases: [false, false], salt: [0, 0] })
  w.spawn(D.saline, 0, c(8), c(8)); const k = w.spawn(D.comptoir, 0, c(8.5), c(30)), u = w.spawn(D.racleuse, 0, c(10), c(12)); for (const [x, y] of [[14, 14], [14, 24], [24, 12]]) w.spawn(D.skiff, 0, c(x), c(y)); run(w, 2200)
  assert.equal(w.saltLeft[0], 0); assert.ok(w.saltLeft[1] < 5000 && w.saltLeft[2] === 5000, `${w.saltLeft}`); const v = new World(far2, 1, { bases: [false, false], salt: [0, 0] }); v.spawn(D.saline, 0, c(8), c(8)); v.spawn(D.comptoir, 0, c(8.5), c(30)); const h = v.spawn(D.racleuse, 0, c(10), c(12)); v.spawn(D.skiff, 0, c(14), c(24)); run(v, 5); say(v, 0, { kind: 'harvest', units: [h], x: c(8.5), y: c(30) }); run(v, 900); assert.ok(v.saltLeft[1] < 5000 && v.saltLeft[0] === 400, `${v.saltLeft}`); assert.ok(k > 0 && u > 0)
})
test('the war goes on while a Comptoir stands or an Arche lives; the last Arche cannot hide', () => {
  const w = field(), n = w.spawn(D.nef, 1, c(55), c(33)); w.spawn(D.nef, 0, c(8), c(8)); const a = w.spawn(D.arche, 1, c(55), c(8)); run(w, 2); assert.ok(!w.sees(0, a)); say(w, 1, { kind: 'sell', building: n }); run(w, 3); assert.equal(w.winner, -1); assert.ok(w.sees(0, a))
  say(w, 1, { kind: 'settle', units: [a], x: c(55), y: c(8) }); run(w, 200); const k = mine(w, D.comptoir, 1)[0]; assert.ok(k); assert.equal(w.winner, -1); say(w, 1, { kind: 'sell', building: k.id }); run(w, 3); assert.equal(w.winner, 0)
  const v = field(), m = v.spawn(D.nef, 1, c(55), c(33)); v.spawn(D.nef, 0, c(8), c(8)); const b = v.spawn(D.arche, 1, c(55), c(8)); say(v, 1, { kind: 'sell', building: m }); run(v, 3); v.entities.get(b)!.hp = 1; const s = v.spawn(D.carene, 0, c(51), c(8)); say(v, 0, { kind: 'attack', units: [s], target: b }); run(v, 120); assert.equal(v.winner, 0)
})
test('melee: vehicles never sit inside each other, infantry keep their distance, attackers spread round the target, and it stays fast', () => {
  const w = field({ salt: [0, 0] }), kinds = [D.carene, D.brulesel, D.pelerin, D.pelerin, D.harponneur, D.carene, D.pelerin, D.pelerin], ids: number[][] = [[], []]
  for (const a of [0, 1] as const) { for (let k = 0; k < 40; k++) ids[a].push(w.spawn(kinds[k % 8], a, c(a ? 31 - (k % 8) * 1.8 : 3 + (k % 8) * 1.8), c(14 + Math.floor(k / 8) * 3.4))); for (const i of ids[a]) w.entities.get(i)!.hp *= 6 }
  w.step(); for (const a of [0, 1] as const) say(w, a, { kind: 'amove', units: ids[a], x: c(a ? 6 : 28), y: c(21) })
  let pairs = 0, cars = 0, men = 0, ticks = 0
  for (let t = 0; t < 900; t++) {
    w.step(); if (t < 200) continue; ticks++
    const l = [...w.entities.values()].filter(e => DEFS[e.def].kind === 'unit')
    for (let i = 0; i < l.length; i++) for (let j = i + 1; j < l.length; j++) {
      const r = DEFS[l[i].def].radius, q = DEFS[l[j].def].radius, dx = (l[i].x - l[j].x) / FP, dy = (l[i].y - l[j].y) / FP; if (Math.abs(dx) > r + q || Math.abs(dy) > r + q) continue
      const close = Math.sqrt(dx * dx + dy * dy) / (r + q); if (close < 1) pairs++; if (close < 0.8) { if (r > 40 && q > 40) cars++; else if (r < 40 && q < 40) men++ }
    }
  }
  console.log(`  per tick: ${(pairs / ticks).toFixed(1)} touching, overlapping by a fifth: ${(cars / ticks).toFixed(3)} vehicles, ${(men / ticks).toFixed(3)} infantry`); assert.ok(cars / ticks < 0.1, `${cars / ticks} vehicles`); assert.ok(men / ticks < 0.5, `${men / ticks} infantry`)
  const s = field(), nef = s.spawn(D.nef, 1, c(24), c(20)), foot = Array.from({ length: 30 }, (_, k) => s.spawn(D.pelerin, 0, c(6 + (k % 5)), c(17 + Math.floor(k / 5)))), fired = new Set<number>()
  s.step(); say(s, 0, { kind: 'amove', units: foot, x: c(24), y: c(20) }); run(s, 900, () => { s.entities.get(nef)!.hp = 3000; for (const e of s.events) if (e.kind === 'shot' && s.tick > 700) fired.add(e.id) })
  assert.ok(foot.filter(i => fired.has(i)).length >= 27, `${fired.size} of 30 shoot`)
})
test('settle: a place taken on the way sends the Arche to the next one; friends who hold their ground make it say so', () => {
  const start = (x = 8) => { const w = field(), a = w.spawn(D.arche, 0, c(x), c(30)); w.spawn(D.skiff, 0, c(30), c(30)); run(w, 3); return { w, a } }
  const one = start(), b = one.w.spawn(D.arche, 0, c(8), c(24)); for (const id of [one.a, b]) { say(one.w, 0, { kind: 'settle', units: [id], x: c(30), y: c(30) }); one.w.step() }
  run(one.w, 1500); assert.equal(mine(one.w, D.comptoir).length, 2)
  const two = start(); say(two.w, 0, { kind: 'settle', units: [two.a], x: c(30), y: c(30) }); run(two.w, 40); two.w.spawn(D.saline, 0, c(30), c(30)); run(two.w, 1500); assert.equal(mine(two.w, D.comptoir).length, 1)
  const three = start(), l: number[] = []; for (let i = 0; i < 48; i++) l.push(three.w.spawn(D.pelerin, 0, c(27 + i % 8), c(27.5 + Math.floor(i / 8)))); say(three.w, 0, { kind: 'hold', units: l }); say(three.w, 0, { kind: 'settle', units: [three.a], x: c(30), y: c(30) })
  let told = 0; for (let i = 0; i < 1500; i++) { three.w.step(); told += three.w.events.filter(e => e.kind === 'nosite').length }
  assert.equal(told, 1)
})
