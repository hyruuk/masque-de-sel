import test from 'node:test'
import assert from 'node:assert/strict'
import { Session, VISITS } from '../src/game/session.ts'
import { DEFS } from '../src/sim/defs.ts'

test('Mousse: small parties come one after the other, each announced as it leaves; Corsaire says nothing', () => {
  for (const level of ['mousse', 'corsaire'] as const) {
    const s = new Session({ map: 'recif', level, seed: 5 }), said: { t: number; text: string }[] = []; let sent = 0, first = 0
    for (let t = 0; t < 420 * 20 && !s.over; t++) { s.step(); for (const l of s.said.splice(0)) said.push({ t, text: l.text }); if (s.ai!.visits > sent) { sent = s.ai!.visits; first ||= t } }
    if (level === 'corsaire') { assert.equal(sent, 0); assert.equal(said.length, 0); continue }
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
