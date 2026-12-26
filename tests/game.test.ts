import test from 'node:test'
import assert from 'node:assert/strict'
import { Session, VISITS } from '../src/game/session.ts'
import { replay } from '../src/game/kept.ts'
import { D, DEFS } from '../src/sim/defs.ts'
import { MISSIONS } from '../src/story/missions.ts'
import { push } from '../src/render/push.ts'

test('Matelot: small parties come one after the other, each announced as it leaves; Mousse leaves ten quiet minutes; Corsaire says nothing', () => {
  for (const level of ['matelot', 'mousse', 'corsaire'] as const) {
    const s = new Session({ map: 'recif', level, seed: 5 }), said: { t: number; text: string }[] = []; let sent = 0, first = 0
    for (let t = 0; t < 420 * 20 && !s.over; t++) { s.step(); for (const l of s.said.splice(0)) said.push({ t, text: l.text }); if (s.ai!.visits > sent) { sent = s.ai!.visits; first ||= t } }
    if (level !== 'matelot') { assert.equal(sent, 0); assert.equal(said.length, 0); continue }
    assert.ok(sent >= 2, `${sent} sent`); assert.ok(first >= 120 * 20, 'time to build first'); assert.deepEqual(said.map(l => l.text), VISITS.slice(0, sent))
  }
})
test('the story of the battle names the first death, the best unit and the fall of the Nef', () => {
  const s = new Session({ map: 'recif', level: 'mousse', seed: 5 }), nef = [...s.sim.entities.values()].find(e => e.army === 1 && DEFS[e.def].id === 'nef')!
  for (const e of s.sim.entities.values()) if (e.army === 1) e.hp = 1
  s.sim.order({ kind: 'amove', player: 0, army: 0, units: [...s.sim.entities.values()].filter(e => e.army === 0 && DEFS[e.def].kind === 'unit').map(e => e.id), x: Math.round(nef.x / 256), y: Math.round(nef.y / 256) })
  for (let t = 0; t < 400 * 20 && !s.over; t++) s.step()
  const told = s.story.tell(s.sim).join(' '); assert.match(told, /^Premier mort à \d+:\d\d, chez /); if (s.over === 'won') assert.match(told, /Leur Nef est tombée à \d+:\d\d\./)
  assert.ok(!/undefined|NaN/.test(told), told)
})

test('a kept game is rebuilt exactly from its seed and the orders, and refused when the rules have changed', async () => {
  const mission = MISSIONS.find(m => m.id === 'etrennes')!
  for (const setup of [{ map: 'recif', level: 'corsaire' as const, seed: 11 }, { map: mission.map, level: 'mousse' as const, seed: 5, mission }]) {
    const s = new Session(setup), mine = () => [...s.sim.entities.values()].filter(e => e.army === 0 && DEFS[e.def].kind === 'unit' && !DEFS[e.def].traits.includes('harvest')).map(e => e.id)
    for (let t = 0; t < 3000 && !s.over; t++) {
      if (t % 400 === 100) s.sim.order({ kind: 'amove', player: 0, army: 0, units: mine(), x: 1500 + t, y: 2000 })
      if (t === 40) s.sim.order({ kind: 'train', player: 0, army: 0, def: D.condenseur })
      s.step()
    }
    s.sim.order({ kind: 'stop', player: 0, army: 0, units: mine() }) // given in the pause, just before leaving
    assert.ok(s.log.length >= 9 && s.log.every(([, c]) => c.player === 0 && c.army === 0), 'only the orders of the player are written down')
    const k = JSON.parse(JSON.stringify({ map: setup.map, level: setup.level, mission: 'mission' in setup ? mission.id : undefined, seed: s.seed, tick: s.sim.tick, sum: s.sim.checksum(), log: s.log, groups: [], cam: { x: 0, y: 0, zoom: 1 } }))
    const back = await replay(k); assert.ok(back, 'rebuilt'); assert.deepEqual(back.log, s.log); assert.deepEqual(back.stats, s.stats); assert.deepEqual(back.run?.progress, s.run?.progress)
    for (let t = 0; t < 600; t++) { s.step(); back.step() } assert.equal(back.sim.checksum(), s.sim.checksum(), 'and goes on in the same way')
    assert.equal(await replay({ ...k, sum: k.sum + 1 }), null)
  }
})

test('screen edge: a passing pointer moves nothing, then the map starts slowly, and never goes as fast as the arrows', () => {
  assert.equal(push(0.2), 0); assert.ok(push(0.3) <= 0.3); assert.ok(push(5) > push(0.6) && push(5) <= 0.75); assert.ok(push(5, true) <= 0.25)
})

test('no effect sounds where the game looks for its reference click', async () => {
  const tapes = (await import('../src/audio/bruits.json', { with: { type: 'json' } })).default as unknown as Record<string, [number, number][]>, all = Object.values(tapes).flat().sort((a, b) => a[0] - b[0])
  assert.ok(all[0][0] >= 0.2, `the first take starts ${all[0][0]} s after the click: taped() would mistake it for the click and cut the attack of every sound`)
  for (let i = 1; i < all.length; i++) assert.ok(all[i][0] >= all[i - 1][0] + all[i - 1][1], 'two takes overlap')
})
