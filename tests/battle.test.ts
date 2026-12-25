import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Battle, FP, enemy, opening } from '../src/sim/battle.ts'
import { BLOCKS, DOCK } from '../src/sim/map.ts'
import { T, UNITS } from '../src/sim/units.ts'

const run = (seed: number, ticks: number) => { const b = new Battle(seed); opening(b); for (let t = 0; t < ticks; t++) { enemy(b); b.step() } return b }

test('same seed and orders give the same battle', () => assert.equal(run(7, 900).checksum(), run(7, 900).checksum()))
test('another seed gives another battle', () => assert.notEqual(run(7, 200).checksum(), run(8, 200).checksum()))
test('both armies take losses', () => { const b = run(7, 1200); assert.ok(b.kills[0] > 5 && b.kills[1] > 5, String(b.kills)) })
test('two players may share one army, strangers may not', () => {
  const b = new Battle(1), i = b.spawn(T.pelerin, 0, 1900, 1100), go = () => { b.order({ kind: 'move', player: 5, army: 0, units: [i], x: 2300, y: 1300 }); b.step() }
  go(); assert.equal(b.moving[i], 0); b.controllers[0].push(5); go(); assert.equal(b.moving[i], 1)
})
test('building costs salt and delivers a unit', () => {
  const b = new Battle(1); b.order({ kind: 'build', player: 0, army: 0, type: T.carene }); b.step()
  assert.equal(b.salt[0], 900 - UNITS[T.carene].cost)
  for (let t = 0; t < 200; t++) b.step()
  assert.equal(b.count(0), 1)
})
test('no unit is bought without salt', () => { const b = new Battle(1); b.order({ kind: 'build', player: 0, army: 0, type: T.ossuaire }); b.step(); assert.equal(b.salt[0], 900); assert.equal(b.queues[0].length, 0) })
test('a harvester brings salt home', () => { const b = new Battle(1); b.spawn(T.racleuse, 0, DOCK.x, DOCK.y); for (let t = 0; t < 1200; t++) b.step(); assert.ok(b.salt[0] > 900, String(b.salt[0])) })
test('units walk round buildings and arrive', () => {
  const b = new Battle(1), i = b.spawn(T.pelerin, 0, 500, 1200); b.order({ kind: 'move', player: 0, army: 0, units: [i], x: 1700, y: 1250 })
  for (let t = 0; t < 900; t++) { b.step(); for (const [x, y, r] of BLOCKS) assert.ok(Math.hypot(b.x[i] / FP - x, b.y[i] / FP - y) > r, 'inside a building') }
  assert.ok(Math.hypot(b.x[i] / FP - 1700, b.y[i] / FP - 1250) < 90, `stopped at ${b.x[i] / FP},${b.y[i] / FP}`)
})
