import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DEFS, D } from '../src/sim/defs.ts'
import { MAPS } from '../src/sim/maps.ts'
import { World } from '../src/sim/world.ts'
import { CELL, FP, type Line, type MapData } from '../src/sim/types.ts'
import { CAST } from '../src/story/cast.ts'
import { MISSIONS } from '../src/story/missions.ts'
import { epilogue } from '../src/story/epilogue.ts'
import { BARKS, NOTICES } from '../src/story/barks.ts'
import { BANTER, HINTS, INTRO, SKIRMISH, TIPS } from '../src/story/intro.ts'
import { MissionRun, deadSoFar, forget, heard, keep, missionSetup, recall, remembers } from '../src/story/run.ts'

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
  for (const marks of [[], ['contrat-signe', 'cadeaux-gardes', 'bonde-a-la-nef', 'mariee-partie', 'vanne-ouverte', 'verite-dite'], ['bonde-au-lac', 'mariee-arretee', 'secret-garde', 'alerte'], ['masque-ote', 'hermance-sauvee']]) {
    keep('test', marks, marks.length * 100); speech('briefing', m.briefing); speech('victory', m.victory); speech('defeat', m.defeat)
    assert.ok(m.briefing.length >= 4 && m.briefing.length <= 6, `briefing: ${m.briefing.length} lines`); assert.ok(m.victory.length <= 6, `victory: ${m.victory.length} lines`)
  }
  forget()
  for (const id of m.allow ?? []) assert.ok(id in D, `allow: ${id}`)
  assert.ok(m.goals.some(g => !g.optional))
  for (const { goal: g, text } of m.goals) {
    assert.ok(text.length <= MAX, text)
    if ((g.kind === 'destroy' || g.kind === 'build') && g.def) assert.ok(g.def in D, g.def)
    if (g.kind === 'build') assert.ok(!m.allow || m.allow.includes(g.def), `cannot build ${g.def}`)
    if (g.kind === 'destroy' && g.def) assert.ok(m.ai || m.start.some(s => s.army === 1 && s.def === g.def) || m.convoys?.some(c => c.cargo === g.def) || m.triggers.some(t => t.spawn?.some(s => s.def === g.def && (s.army === 1 || t.gift))), `nothing to destroy: ${g.def}`)
    if (g.kind === 'relics') assert.ok(g.count <= map.relics.length)
    if (g.kind === 'reach') assert.ok(open(map, g.x, g.y), `reach ${g.x},${g.y}`)
  }
  for (const [i, t] of m.triggers.entries()) {
    assert.ok(t.say || t.spawn || t.mark || t.fate || t.defect, `trigger ${i} does nothing`)
    assert.ok(t.at !== undefined || t.goal !== undefined || t.event || t.seen || t.stalled, `trigger ${i} never fires`)
    if (t.goal !== undefined) assert.ok(m.goals[t.goal], `trigger ${i}: goal ${t.goal}`)
    if (t.say) speech(`trigger ${i}`, t.say)
  }
  const ground = new Set<string>()
  for (const g of m.start) if (DEFS[D[g.def]].kind === 'building') {
    const d = DEFS[D[g.def]], left = g.x - Math.floor(d.w! / 2), top = g.y - Math.floor(d.h! / 2)
    for (let y = top; y < top + d.h!; y++) for (let x = left; x < left + d.w!; x++) { assert.ok(open(map, x, y), `${g.def} at ${g.x},${g.y} covers ${x},${y}`); assert.ok(!ground.has(`${x},${y}`), `${g.def} overlaps at ${x},${y}`); ground.add(`${x},${y}`) }
  }
  for (const c of [...m.convoys ?? [], ...m.patrols ?? []]) for (const p of c.path) assert.ok(open(map, p.x, p.y), `path ${p.x},${p.y}`)
  for (const g of [...m.start, ...[...m.convoys ?? [], ...m.patrols ?? []].flatMap(c => c.troops), ...m.loop?.squad ?? [], ...m.triggers.flatMap(t => t.spawn ?? [])]) { assert.ok(g.def in D, g.def); assert.ok(open(map, g.x, g.y), `${g.def} at ${g.x},${g.y}`) }
})

for (const m of MISSIONS) test(`mission ${m.id} starts, with everyone on open ground`, () => {
  const sim = new World(MAPS[m.map], 1, missionSetup(m)), run = new MissionRun(sim, m)
  assert.equal(sim.entities.size, [...m.start.filter(g => !g.if), ...(m.patrols ?? []).flatMap(c => c.troops), ...m.loop?.squad ?? []].reduce((n, g) => n + g.n, 0))
  for (const e of sim.entities.values()) assert.ok(open(sim.map, Math.floor(e.x / FP / CELL), Math.floor(e.y / FP / CELL)), `${DEFS[e.def].id} in the rocks`)
  for (let t = 0; t < 60; t++) { sim.step(); run.update() }
  assert.equal(run.status, 'playing')
})

test('the campaign remembers choices and the dead, and a replay replaces them', () => {
  forget(); keep('a', ['x'], 12); keep('b', [], 5)
  assert.ok(remembers('x')); assert.ok(!remembers('x', 'a')); assert.equal(deadSoFar(), 17); assert.equal(deadSoFar('b'), 12)
  const lines = [{ who: 'cilice', text: 'oui', if: 'x' }, { who: 'cilice', text: 'non', unless: 'x' }]
  assert.deepEqual(heard(lines).map(l => l.text), ['oui']); keep('a', [], 3); assert.deepEqual(heard(lines).map(l => l.text), ['non'])
  assert.equal(recall().a.dead, 3); forget(); assert.equal(deadSoFar(), 0)
})
test('every unit has barks of every kind, none repeated', () => {
  const all: string[] = []
  for (const d of DEFS) if (d.kind === 'unit') {
    const b = BARKS[d.id]
    assert.ok(b, `no barks for ${d.id}`)
    for (const k of ['select', 'order', 'attack', 'death', 'bored', 'annoyed'] as const) { assert.ok(b[k].length, `${d.id}.${k}`); all.push(...b[k]) }
    assert.deepEqual([b.select, b.order, b.attack, b.annoyed].map(l => l.length), [4, 4, 3, 4], d.id)
    for (const text of b.annoyed) assert.ok(text.length <= 70, text)
  }
  for (const n of Object.values(NOTICES)) all.push(...n)
  for (const text of all) assert.ok(text.length > 1 && text.length <= 90, `${text.length}: ${text}`)
  assert.equal(new Set(all).size, all.length, 'repeated line')
})
test('no line is said twice in the campaign', () => {
  const all = MISSIONS.flatMap(m => [...m.briefing, ...m.victory, ...m.defeat, ...m.triggers.flatMap(t => t.say ?? [])]).filter(l => l.who !== 'foule').map(l => l.text)
  assert.equal(new Set(all).size, all.length)
})

/** Orders the building asked for, and puts it on the first free place round the Nef. */
const build = (sim: World, def: number) => {
  const q = sim.players[0].queues['Bâtiments'][0]
  if (!q) return sim.order({ kind: 'train', player: 0, army: 0, def })
  const nef = [...sim.entities.values()].find(e => e.army === 0 && DEFS[e.def].id === 'nef')!, x = Math.floor(nef.x / FP / CELL), y = Math.floor(nef.y / FP / CELL)
  if (q.ready) for (let r = 5; r < 14; r++) for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) if (Math.max(Math.abs(i), Math.abs(j)) === r && sim.canPlace(0, q.def, x + i, y + j)) return sim.order({ kind: 'place', player: 0, army: 0, def: q.def, cx: x + i, cy: y + j })
}
// A player who only builds what the next goal asks for and sends everyone at it (but does not storm a tower with the unarmed cart to protect), and trains Pèlerins and Harponneurs in turn when allowed, must win the missions without an AI.
for (const m of MISSIONS.filter(m => !m.ai && !m.loop)) for (const past of m.start.some(g => g.if) ? [[], m.start.flatMap(g => g.if ?? [])] : [[]]) test(`mission ${m.id} can be won by a blunt player${past.length ? `, after ${past}` : ''}`, () => {
  forget(); if (past.length) keep('test', past, 0)
  const sim = new World(MAPS[m.map], 7, missionSetup(m)), run = new MissionRun(sim, m), said: Line[] = []
  while (run.status === 'playing' && sim.tick < 900 * 20) {
    if (sim.tick % 60 === 0) {
      const next = m.goals.findIndex((g, i) => !g.optional && !run.progress[i].done && !run.progress[i].closed), g = m.goals[next]?.goal
      const foe = g?.kind === 'destroy' ? [...sim.entities.values()].find(e => e.army === 1 && DEFS[e.def].id === g.def) : undefined
      const to = g?.kind === 'reach' ? g : g?.kind === 'relics' ? { x: sim.map.relics[0].x, y: sim.map.relics[0].y + 1 } : foe && { x: foe.x / FP / CELL, y: foe.y / FP / CELL }
      const units = [...sim.entities.values()].filter(e => e.army === 0 && DEFS[e.def].kind === 'unit' && e.order === 'idle' && !(foe && DEFS[e.def].id === m.bearer)).map(e => e.id)
      if (g?.kind === 'build') { if (DEFS[D[g.def]].kind === 'building') build(sim, D[g.def]); else sim.order({ kind: 'train', player: 0, army: 0, def: D[g.def] }) }
      if (to && units.length) sim.order({ kind: 'amove', player: 0, army: 0, units, x: Math.round((to.x + 0.5) * CELL), y: Math.round((to.y + 0.5) * CELL) })
      if (g?.kind !== 'build' && (!m.allow || m.allow.includes('pelerin'))) sim.order({ kind: 'train', player: 0, army: 0, def: sim.tick % 120 ? D.harponneur : D.pelerin })
    }
    sim.step(); said.push(...run.update().say)
  }
  assert.equal(run.status, 'won', JSON.stringify(run.progress))
  assert.ok(said.length >= 8, `only ${said.length} lines heard`)
  if (process.env.VERBOSE) console.log(m.id, Math.round(sim.tick / 20), 's, lost', sim.players[0].losses, 'killed', sim.players[0].kills)
})

test('opening, hints, opponents and loading screens', () => {
  const say = (max: number, ...texts: string[]) => { for (const x of texts) assert.ok(x.length > 1 && x.length <= max && !/['"]|\.\.\./.test(x), `${x.length}: ${x}`) }
  assert.ok(INTRO.length >= 3 && INTRO.length <= 6); assert.ok(INTRO.reduce((n, c) => n + c.seconds, 0) <= 40, 'forty seconds')
  for (const c of INTRO) { say(MAX, c.text); assert.ok(['titre', 'fond-nef', 'fond-pont', 'passeuse-echo'].includes(c.image) || c.image in CAST, c.image); assert.ok(c.seconds >= c.text.length / 16 && c.seconds <= 10, `${c.seconds} s: ${c.text}`) }
  const when = ['debut', 'selection', 'premierOrdre', 'selEnAttente', 'batimentPret', 'energieBasse', 'premierPhare', 'armeePrete', 'attaque', 'inactif', 'racleusePerdue', 'peuDeSel']
  assert.deepEqual(HINTS.map(h => h.when).sort(), when.sort())
  assert.equal(new Set(HINTS.map(h => h.id)).size, HINTS.length)
  say(MAX, ...HINTS.map(h => h.text))
  for (const o of Object.values(SKIRMISH)) { assert.ok(o.who in CAST); assert.equal(CAST[o.who].faction, 'Varangue'); assert.equal(o.taunts.length, 5); say(MAX, o.intro, o.victory, o.defeat, ...o.taunts) }
  assert.equal(BANTER.length, 6); for (const b of BANTER) speech('banter', b)
  assert.equal(TIPS.length, 12); say(MAX, ...TIPS); assert.equal(new Set(TIPS).size, 12)
})

test('lettre-de-course: the troops already bar the road and stop a first cart by themselves; one cart that gets through loses the mission', () => {
  const m = MISSIONS.find(m => m.id === 'lettre-de-course')!, sim = new World(MAPS[m.map], 7, missionSetup(m)), run = new MissionRun(sim, m)
  while (run.status === 'playing' && !run.progress[0].value && sim.tick < 200 * 20) { sim.step(); run.update() }
  assert.equal(run.status, 'playing'); assert.ok(run.progress[0].value > 0)
  const far = new World(MAPS[m.map], 7, missionSetup(m)), none = new MissionRun(far, { ...m, start: [{ def: 'pelerin', army: 0, x: 72, y: 88, n: 1 }] })
  while (none.status === 'playing' && far.tick < 420 * 20) { far.step(); none.update() }
  assert.equal(none.status, 'lost'); assert.equal(none.progress[0].value, 0)
})

test('a road not taken is closed, not done, and the mission is still won', () => {
  const m = MISSIONS.find(m => m.id === 'piece-a-conviction')!, ways = m.goals.flatMap((g, i) => g.goal.kind === 'reach' ? [{ i, ...g.goal }] : [])
  assert.equal(ways.length, 2)
  for (const [k, way] of ways.entries()) {
    const sim = new World(MAPS[m.map], 7, missionSetup(m)), run = new MissionRun(sim, { ...m, start: [{ def: m.bearer!, army: 0, x: way.x, y: way.y, n: 1 }], triggers: [] }), other = ways[1 - k].i
    while (run.status === 'playing' && sim.tick < 100 * 20) { sim.step(); run.update() }
    assert.equal(run.status, 'won'); assert.ok(run.progress[way.i].done && !run.progress[way.i].closed)
    assert.deepEqual(run.progress[other], { done: false, value: 0, max: 1, closed: true })
  }
})

const all = (sim: World, army: number, def?: string) => [...sim.entities.values()].filter(e => e.army === army && DEFS[e.def].kind === 'unit' && (!def || DEFS[e.def].id === def))
const walk = (sim: World, units: number[], to: { x: number; y: number }) => sim.order({ kind: 'amove', player: 0, army: 0, units, x: Math.round((to.x + 0.5) * CELL), y: Math.round((to.y + 0.5) * CELL) })

test('pluie: nobody fires unasked before the alarm, and the Harponneurs give us away', () => {
  forget(); const m = MISSIONS.find(m => m.id === 'pluie')!, sim = new World(MAPS[m.map], 7, missionSetup(m)), run = new MissionRun(sim, m)
  let alarm = -1, shots = 0
  while (sim.tick < 90 * 20 && alarm < 0) {
    if (sim.tick === 20) walk(sim, all(sim, 0).map(e => e.id), { x: 51, y: 17 })
    sim.step(); shots += sim.events.filter(e => e.kind === 'shot' && e.army === 0).length
    if (run.update().say.some(l => l.who === 'foule')) alarm = sim.tick
  }
  assert.ok(alarm > 0, 'never seen'); assert.equal(shots, 0)
})

test('diner: one Pénitent, three lighthouses, two shadows', () => {
  for (const choice of [3, 4, 5]) {
    forget(); const m = MISSIONS.find(m => m.id === 'diner')!, sim = new World(MAPS[m.map], 7, missionSetup(m)), run = new MissionRun(sim, m), long = m.loop!.seconds * 20, way = m.goals[choice].goal
    while (run.status === 'playing' && sim.tick < 700 * 20) {
      const me = all(sim, 0).filter(e => !e.revenant).map(e => e.id), told = run.progress[2].done, lap = Math.floor(sim.tick / long)
      if (me.length && (told ? sim.tick % 40 === 0 : sim.tick % long === 20)) walk(sim, me, told && way.kind === 'reach' ? way : { x: sim.map.relics[lap % 3].x, y: sim.map.relics[lap % 3].y + 1 })
      sim.step(); run.update()
    }
    assert.equal(run.status, 'won', `${sim.tick / 20} s ${JSON.stringify(run.progress)}`)
    assert.equal(run.progress.filter(p => p.closed).length, 2); assert.equal([...run.marks].length, 1)
  }
  forget(); const m = MISSIONS.find(m => m.id === 'diner')!, sim = new World(MAPS[m.map], 7, missionSetup(m)), run = new MissionRun(sim, m)
  while (run.status === 'playing' && sim.tick < 660 * 20) { sim.step(); run.update() }
  assert.equal(run.status, 'lost')
})

test('noces: a held lighthouse sends guests, nobody shoots the bride unasked, and her fate is remembered', () => {
  const m = MISSIONS.find(m => m.id === 'noces')!
  for (const shoot of [false, true]) {
    forget(); const sim = new World(MAPS[m.map], 7, missionSetup(m)), run = new MissionRun(sim, { ...m, start: [{ def: 'nef', army: 0, x: 21, y: 75, n: 1 }, { def: 'harponneur', army: 0, x: 120, y: 36, n: 12 }, { def: 'pelerin', army: 0, x: MAPS[m.map].relics[0].x, y: MAPS[m.map].relics[0].y + 3, n: 1 }, { def: 'condenseur', army: 1, x: 66, y: 21, n: 1 }] })
    let bride = -1
    while (run.status === 'playing' && sim.tick < 120 * 20) {
      sim.step(); run.update()
      const c = all(sim, 1, 'carene')[0]; if (c && bride < 0) bride = c.id
      if (shoot && c && sim.tick % 20 === 0) sim.order({ kind: 'attack', player: 0, army: 0, units: all(sim, 0, 'harponneur').map(e => e.id), target: c.id })
    }
    assert.equal(run.status, 'won'); assert.ok(bride > 0); assert.ok(run.marks.has(shoot ? 'mariee-arretee' : 'mariee-partie'), [...run.marks].join())
  }
  forget(); const sim = new World(MAPS[m.map], 7, missionSetup(m)), run = new MissionRun(sim, { ...m, triggers: [], start: [{ def: 'nef', army: 0, x: 21, y: 75, n: 1 }, { def: 'pelerin', army: 0, x: MAPS[m.map].relics[0].x, y: MAPS[m.map].relics[0].y + 3, n: 1 }, { def: 'nef', army: 1, x: 122, y: 20, n: 1 }] })
  while (sim.tick < 61 * 20) { sim.step(); run.update() }
  assert.equal(all(sim, 0, 'harponneur').length, 3)
})

test('personne-a-la-mer: the plug counts only after the Nef has fallen, the sea comes back, and Hermance can be fetched or left', () => {
  const m = MISSIONS.find(m => m.id === 'personne-a-la-mer')!, hole = m.goals[1].goal as { x: number; y: number }
  for (const fetch of [false, true]) {
    forget(); const sim = new World(MAPS[m.map], 7, missionSetup(m)), run = new MissionRun(sim, { ...m, start: [{ def: 'nef', army: 0, x: 21, y: 75, n: 1 }, { def: 'pelerin', army: 0, ...hole, n: 4 }, { def: 'nef', army: 1, x: 122, y: 20, n: 1 }] })
    while (run.status === 'playing' && sim.tick < 200 * 20) {
      if (sim.tick === 100) { assert.ok(!run.progress[1].done, 'too early'); [...sim.entities.values()].find(e => e.army === 1)!.hp = 1; sim.order({ kind: 'attack', player: 0, army: 0, units: [sim.spawn(D.harponneur, 0, 115 * CELL, 25 * CELL)], target: [...sim.entities.values()].find(e => e.army === 1)!.id }) }
      const her = all(sim, 1)[0]; if (fetch && her && sim.tick % 20 === 0) walk(sim, all(sim, 0, 'pelerin').map(e => e.id), { x: her.x / FP / CELL, y: her.y / FP / CELL })
      sim.step(); run.update()
    }
    assert.equal(run.status, 'won', JSON.stringify(run.progress)); assert.ok(run.marks.has('bonde-remise')); assert.equal(run.marks.has('hermance-sauvee'), fetch)
    const cards = epilogue(); assert.ok(cards.length <= 12); for (const c of cards) { assert.ok(c.text.length <= MAX && !/['"]|\.\.\./.test(c.text), c.text); assert.ok(c.seconds >= c.text.length / 16, c.text) }
    assert.equal(cards.some(c => c.text.includes('dit bonjour')), fetch)
  }
})
