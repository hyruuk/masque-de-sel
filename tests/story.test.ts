import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DEFS, D } from '../src/sim/defs.ts'
import { MAPS } from '../src/sim/maps.ts'
import { World } from '../src/sim/world.ts'
import { CELL, FP, type Line, type MapData } from '../src/sim/types.ts'
import { CAST } from '../src/story/cast.ts'
import { MISSIONS } from '../src/story/missions.ts'
import { BARKS, NOTICES } from '../src/story/barks.ts'
import { HINTS, INTRO, SKIRMISH, TIPS } from '../src/story/intro.ts'
import { MissionRun, missionSetup } from '../src/story/run.ts'

const MAX = 140
const open = (m: MapData, x: number, y: number) => x >= 0 && y >= 0 && x < m.w && y < m.h && '.,'.includes(m.terrain[y][x])
const speech = (where: string, lines: Line[]) => {
  assert.ok(lines.length, `${where}: silent`)
  for (const l of lines) {
    assert.ok(l.who in CAST, `${where}: who is ${l.who}?`)
    assert.ok(l.text.length > 1 && l.text.length <= MAX, `${where}: ${l.text.length} characters: ${l.text}`)
    assert.ok(!/['"]|\s$|^\s|\.\.\./.test(l.text), `${where}: typography: ${l.text}`)
  }
}

for (const m of MISSIONS) test(`mission ${m.id}`, () => {
  const map = MAPS[m.map]
  assert.ok(map, `no map ${m.map}`)
  speech('briefing', m.briefing); speech('victory', m.victory); speech('defeat', m.defeat)
  assert.ok(m.briefing.length >= 8 && m.briefing.length <= 14, `briefing: ${m.briefing.length} lines`)
  for (const id of m.allow ?? []) assert.ok(id in D, `allow: ${id}`)
  assert.ok(m.goals.some(g => !g.optional))
  for (const { goal: g, text } of m.goals) {
    assert.ok(text.length <= MAX, text)
    if ((g.kind === 'destroy' || g.kind === 'build') && g.def) assert.ok(g.def in D, g.def)
    if (g.kind === 'build') assert.ok(!m.allow || m.allow.includes(g.def), `cannot build ${g.def}`)
    if (g.kind === 'destroy' && g.def) assert.ok(m.ai || m.start.some(s => s.army === 1 && s.def === g.def), `nothing to destroy: ${g.def}`)
    if (g.kind === 'relics') assert.ok(g.count <= map.relics.length)
    if (g.kind === 'reach') assert.ok(open(map, g.x, g.y), `reach ${g.x},${g.y}`)
  }
  for (const [i, t] of m.triggers.entries()) {
    assert.ok(t.say || t.spawn, `trigger ${i} does nothing`)
    assert.ok(t.at !== undefined || t.goal !== undefined || t.event, `trigger ${i} never fires`)
    if (t.goal !== undefined) assert.ok(m.goals[t.goal], `trigger ${i}: goal ${t.goal}`)
    if (t.say) speech(`trigger ${i}`, t.say)
  }
  const ground = new Set<string>()
  for (const g of m.start) if (DEFS[D[g.def]].kind === 'building') {
    const d = DEFS[D[g.def]], left = g.x - Math.floor(d.w! / 2), top = g.y - Math.floor(d.h! / 2)
    for (let y = top; y < top + d.h!; y++) for (let x = left; x < left + d.w!; x++) { assert.ok(open(map, x, y), `${g.def} at ${g.x},${g.y} covers ${x},${y}`); assert.ok(!ground.has(`${x},${y}`), `${g.def} overlaps at ${x},${y}`); ground.add(`${x},${y}`) }
  }
  for (const g of [...m.start, ...m.triggers.flatMap(t => t.spawn ?? [])]) { assert.ok(g.def in D, g.def); assert.ok(open(map, g.x, g.y), `${g.def} at ${g.x},${g.y}`) }
})

for (const m of MISSIONS) test(`mission ${m.id} starts, with everyone on open ground`, () => {
  const sim = new World(MAPS[m.map], 1, missionSetup(m)), run = new MissionRun(sim, m)
  assert.equal(sim.entities.size, m.start.reduce((n, g) => n + g.n, 0))
  for (const e of sim.entities.values()) assert.ok(open(sim.map, Math.floor(e.x / FP / CELL), Math.floor(e.y / FP / CELL)), `${DEFS[e.def].id} in the rocks`)
  for (let t = 0; t < 60; t++) { sim.step(); run.update() }
  assert.equal(run.status, 'playing')
})

test('every unit has barks of every kind, none repeated', () => {
  const all: string[] = []
  for (const d of DEFS) if (d.kind === 'unit') {
    const b = BARKS[d.id]
    assert.ok(b, `no barks for ${d.id}`)
    for (const k of ['select', 'order', 'attack', 'death', 'bored'] as const) { assert.ok(b[k].length, `${d.id}.${k}`); all.push(...b[k]) }
    const n = Object.values(b).flat().length
    assert.ok(n >= 6 && n <= 10, `${d.id}: ${n} barks`)
  }
  for (const n of Object.values(NOTICES)) all.push(...n)
  for (const text of all) assert.ok(text.length > 1 && text.length <= 90, `${text.length}: ${text}`)
  assert.equal(new Set(all).size, all.length, 'repeated line')
})
test('no line is said twice in the campaign', () => {
  const all = MISSIONS.flatMap(m => [...m.briefing, ...m.victory, ...m.defeat, ...m.triggers.flatMap(t => t.say ?? [])]).filter(l => l.who !== 'foule').map(l => l.text)
  assert.equal(new Set(all).size, all.length)
})

// A player who only sends everyone at the next goal, and trains pilgrims when allowed, must win the missions without an AI.
for (const m of MISSIONS.filter(m => !m.ai)) test(`mission ${m.id} can be won by a blunt player`, () => {
  const sim = new World(MAPS[m.map], 7, missionSetup(m)), run = new MissionRun(sim, m), said: Line[] = []
  while (run.status === 'playing' && sim.tick < 600 * 20) {
    if (sim.tick % 60 === 0) {
      const next = m.goals.findIndex((g, i) => !g.optional && !run.progress[i].done), g = m.goals[next]?.goal
      const foe = g?.kind === 'destroy' ? [...sim.entities.values()].find(e => e.army === 1 && DEFS[e.def].id === g.def) : undefined
      const to = g?.kind === 'reach' ? g : g?.kind === 'relics' ? { x: sim.map.relics[0].x, y: sim.map.relics[0].y + 1 } : foe && { x: foe.x / FP / CELL, y: foe.y / FP / CELL }
      const units = [...sim.entities.values()].filter(e => e.army === 0 && DEFS[e.def].kind === 'unit' && e.order === 'idle').map(e => e.id)
      if (to && units.length) sim.order({ kind: 'amove', player: 0, army: 0, units, x: Math.round((to.x + 0.5) * CELL), y: Math.round((to.y + 0.5) * CELL) })
      if (!m.allow || m.allow.includes('pelerin')) sim.order({ kind: 'train', player: 0, army: 0, def: D.pelerin })
    }
    sim.step(); said.push(...run.update().say)
  }
  assert.equal(run.status, 'won', JSON.stringify(run.progress))
  assert.ok(said.length >= 8, `only ${said.length} lines heard`)
})

test('opening, hints, opponents and loading screens', () => {
  const say = (max: number, ...texts: string[]) => { for (const x of texts) assert.ok(x.length > 1 && x.length <= max && !/['"]|\.\.\./.test(x), `${x.length}: ${x}`) }
  assert.ok(INTRO.length >= 6 && INTRO.length <= 8)
  for (const c of INTRO) { say(MAX, c.text); assert.ok(['titre', 'fond-nef', 'fond-pont'].includes(c.image) || c.image in CAST, c.image); assert.ok(c.seconds >= c.text.length / 16 && c.seconds <= 10, `${c.seconds} s: ${c.text}`) }
  const when = ['debut', 'selection', 'premierOrdre', 'selEnAttente', 'batimentPret', 'energieBasse', 'premierPhare', 'armeePrete', 'attaque', 'inactif', 'racleusePerdue', 'peuDeSel']
  assert.deepEqual(HINTS.map(h => h.when).sort(), when.sort())
  assert.equal(new Set(HINTS.map(h => h.id)).size, HINTS.length)
  say(MAX, ...HINTS.map(h => h.text))
  for (const o of Object.values(SKIRMISH)) { assert.ok(o.who in CAST); assert.equal(CAST[o.who].faction, 'Varangue'); assert.equal(o.taunts.length, 5); say(MAX, o.intro, o.victory, o.defeat, ...o.taunts) }
  assert.equal(TIPS.length, 12); say(MAX, ...TIPS); assert.equal(new Set(TIPS).size, 12)
})
