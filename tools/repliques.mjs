// Lists every line that is said aloud, as JSON: [{ who, text, mood, kind }]. Read by tools/voix.py.
import { MISSIONS } from '../src/story/missions.ts'
import { BARKS, NOTICES } from '../src/story/barks.ts'
import * as intro from '../src/story/intro.ts'
import * as end from '../src/story/epilogue.ts'
import { VISITS, YIELD } from '../src/game/session.ts'
const out = new Map(), add = (who, text, mood = '', kind = 'story') => { const k = `${who}|${text}`; if (text && !out.has(k)) out.set(k, { who, text, mood, kind }) }
const walk = o => { if (Array.isArray(o)) o.forEach(walk); else if (o && typeof o === 'object') { if (typeof o.text === 'string') { if (o.who) add(o.who, o.text, o.mood); else if (o.image && o.seconds) add('saumure', o.text, '', 'card') } Object.values(o).forEach(walk) } }
walk(intro.INTRO); walk(MISSIONS); walk(Object.values(end)); walk(intro.BANTER)
for (const [level, s] of Object.entries(intro.SKIRMISH)) for (const t of [s.intro, ...s.taunts, ...(level === 'mousse' ? [...VISITS, YIELD] : [])]) add(s.who, t)
for (const [who, b] of Object.entries(BARKS)) for (const [kind, l] of Object.entries(b)) for (const t of l) add(who, t, '', kind)
for (const l of Object.values(NOTICES)) for (const t of l) add('saumure', t, '', 'notice')
// The tutorial: every wording, with the names and numbers it can meet
const { TEXTS, PRAISE, LAST, FOR, wording, praise } = await import('../src/story/lessons.ts'), { DEFS } = await import('../src/sim/defs.ts'), name = id => DEFS.find(d => d.id === id).name
const N = { tab: ['Bâtiments', 'Infanterie', 'Véhicules'].map(n => [n]), train: ['pelerin', 'harponneur'].flatMap(u => [1, 2, 3, 4, 5, 6, 8, 10].map(c => [name(u), String(c)])), cars: ['carene', 'racleuse', 'brulesel'].flatMap(u => [1, 2, 3].map(c => [name(u), String(c)])) }
for (const [k, w] of Object.entries(TEXTS)) for (const [n, c] of N[k] ?? (/\{n\}/.test(w.t) ? Object.keys(FOR).map(id => [name(id), FOR[id]]) : [[]])) for (const how of ['t', 'more', 'finger']) add('saumure', wording(w, how, n, c), '', 'lesson')
for (const id of Object.keys(PRAISE)) for (const g of id === 'group' ? ['1', '2', '3'] : ['1']) for (const touch of [false, true]) add('saumure', praise(id, touch, g), '', 'lesson')
add('saumure', LAST, '', 'lesson'); add('saumure', 'Bien joué.', '', 'lesson'); for (const h of intro.HINTS) add('saumure', h.text, '', 'hint')
console.log(JSON.stringify([...out.values()]))
