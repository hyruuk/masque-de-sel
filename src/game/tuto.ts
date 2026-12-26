// The guided tutorial: one thing to do at a time, shown on the very button, troops or place it is about.
// A lesson looks at the game and answers with the one cue that fits now, so the player can stray, cancel or be ahead: the next cue is always right.
import { D, DEFS } from '../sim/defs.ts'
import { MAPS } from '../sim/maps.ts'
import { CELL, FP, type Entity, type MapData, type Mission } from '../sim/types.ts'
import { MISSIONS } from '../story/missions.ts'
import { K } from '../render/sheets.ts'
import { tied, PLAIN } from './names.ts'
import type { Hud } from './hud.ts'

const touch = matchMedia('(pointer:coarse)').matches
type Mouse = 'left' | 'right' | 'drag' | 'wheel' | 'keys' | 'wait'
/** t: the instruction. more: said instead after ten seconds without success. finger: the instruction on a touch screen. */
interface Words { t: string; more?: string; finger?: string }
/** Every sentence of the tutorial. {n} and {c} are filled in. */
export const TEXTS = {
  camera: { t: 'Regarde la plage : flèches du clavier, ou bouton DROIT appuyé, et glisse.', more: 'Garde une flèche du clavier appuyée. Ou colle la souris au bord de l’écran. Pavé tactile : deux doigts.', finger: 'Fais glisser la carte avec un doigt.' },
  zoom: { t: 'Tourne la molette pour voir de plus près, ou de plus loin.', more: 'La molette, c’est la petite roue de la souris. Sur un pavé tactile : pince avec deux doigts.', finger: 'Écarte ou rapproche deux doigts pour zoomer.' },
  select: { t: 'Voici tes pirates. Garde le bouton GAUCHE appuyé et entoure-les.', more: 'Appuie à gauche dans un coin, ne lâche pas, glisse jusqu’au coin opposé, puis lâche.', finger: 'Touche le bouton Cadre, puis entoure tes pirates d’un doigt.' },
  again: { t: 'Reprends tes pirates : bouton GAUCHE appuyé, et entoure-les.', more: 'Ou clique sur le bouton « Armée », en bas à droite : il les prend tous.', finger: 'Touche le bouton « Armée » : il les prend tous.' },
  move: { t: 'Clic DROIT ici : ils y vont tout seuls.', more: 'Avec le bouton DROIT de la souris, clique une fois sous la flèche dorée.', finger: 'Touche cet endroit : ils y vont tout seuls.' },
  walk: { t: 'Ils sont en route. Rien à faire, sinon les admirer. Ils le sentent.' },
  far: { t: 'C’est par là ! Suis la flèche dorée, avec les flèches du clavier.', more: 'Garde la flèche du clavier appuyée jusqu’à voir l’endroit qui brille.', finger: 'C’est par là ! Fais glisser la carte vers la flèche dorée.' },
  attack: { t: 'Des méchants ! Clic DROIT sur eux.', more: 'Bouton DROIT, juste sur l’ennemi. Tes pirates s’excuseront avant de tirer.', finger: 'Des méchants ! Touche-les.' },
  camp: { t: 'Clic DROIT sur ce bâtiment ennemi : tes pirates vont le raser.', more: 'Bouton DROIT sur le bâtiment vert, là où montre la flèche.', finger: 'Touche ce bâtiment ennemi : tes pirates vont le raser.' },
  fight: { t: 'Ils se battent tout seuls. Tu peux grimacer, ça les porte.' },
  tab: { t: 'Ouvre l’onglet « {n} ».', more: 'Un clic GAUCHE sur « {n} », là où montre la flèche.' },
  order: { t: 'Clique sur « {n} » : {c}.', more: 'Un clic GAUCHE sur l’image « {n} », là où montre la flèche.' },
  making: { t: '« {n} » se fabrique. Quelques secondes de patience.' },
  take: { t: 'C’est prêt ! Clique encore sur « {n} » pour le prendre en main.', more: 'Un clic GAUCHE sur l’image marquée « Prêt ».' },
  place: { t: 'Pose-le ici : clic GAUCHE dans la zone verte. Il se range tout seul.', more: 'Amène la souris sous la flèche, puis clic GAUCHE. Le bâtiment trouve sa place.', finger: 'Touche la zone verte. Le bâtiment se range tout seul.' },
  rise: { t: 'Il sort de terre. Ne le fixe pas trop, il est pudique.' },
  poor: { t: 'Pas assez de sel. La Racleuse en rapporte, laisse-la faire.' },
  train: { t: 'Forme des soldats : clique {c} fois sur « {n} ».', more: 'Chaque clic en commande de nouveaux. Encore {c}.' },
  cars: { t: 'Fabrique des chars : clique {c} fois sur « {n} ».', more: 'Un clic GAUCHE sur l’image « {n} », dans l’onglet Véhicules. Encore {c}.' },
  training: { t: 'Ils arrivent. Ils cherchent leurs bottes. Les bottes se cachent.' },
  group: { t: 'Clique sur « Groupe + » : ces pirates auront un numéro.', more: 'Le bouton « Groupe + » est en bas à gauche. Ctrl + 1 fait la même chose.' },
  capture: { t: 'Un vieux phare ! Clic DROIT à son pied pour le prendre.', more: 'Bouton DROIT au pied du phare. Celui qui le tient gagne de l’argent et voit loin.', finger: 'Un vieux phare ! Touche son pied pour le prendre.' },
  hold: { t: 'Ils tiennent le phare. Cinq secondes, et il s’allume pour toi.' },
} satisfies Record<string, Words>
/** « Clique sur le Condenseur : … » */
const FOR: Record<string, string> = { condenseur: 'il donne l’énergie', saline: 'elle rapporte l’argent', dortoir: 'il forme tes soldats', chantier: 'il fabrique les chars', phare: 'il garde la base' }
/** Said once when a lesson is learnt. Short: it leaves after two or three seconds. */
export const PRAISE: Record<string, string> = {
  camera: 'Tu vois loin. L’horizon t’a rendu ton salut.', zoom: 'De près, leurs verrues ont beaucoup de charme.', select: 'Ils sont à toi. L’un d’eux a rougi jusqu’aux bottes.', move: 'Ils ont obéi sans réunion. Leur chef en est malade.', attack: 'Bien fait. Ils taxaient les câlins, même les petits.',
  condenseur: 'De l’énergie ! La soupe se met à fredonner.', saline: 'L’argent rentre. Il s’essuie les pieds, lui.', dortoir: 'Les lits sont faits. Ils bâillent déjà.', chantier: 'Un Chantier ! Il sent l’huile chaude et le premier bal.',
  cars: 'Des chars ! En reculant, ils font pouet, en si bémol.', train: 'Une armée ! Elle est propre. Profites-en, c’est bref.', group: 'Groupe {n}. Appuie sur {n} et ils reviennent, comme des chats.', capture: 'La lumière est à nous. Elle avait froid, chez eux.', camp: 'Plus de camp. Le silence enlève ses chaussures.',
}
const LAST = 'Tu sais tout. Le courage, lui, se sert à la louche.'
type Key = keyof typeof TEXTS
/** What to point at: an element, a point on the ground, or a frame round troops (px). */
type Target = { el: Element } | { x: number; y: number; r: number } | { box: [number, number, number, number] } | null
interface Cue { say: Key; n?: string; c?: string; mouse: Mouse; at: Target; freeze?: boolean; pace?: number; bar?: number }
/** due: wanted by the mission, so it stays in the plan when it is already known, but `light`: said only to a player who does nothing for a while.
 *  now(): the cue that fits; null when the lesson is learnt; undefined when there is nothing to say for the moment. */
interface Lesson { id: string; ready?: () => boolean; due?: boolean; light?: boolean; enter?: () => void; now: () => Cue | null | undefined; praise?: string }

/** The open cell nearest to x, y that can be walked to from the first start, with `r` free cells around. */
function open(m: MapData, x: number, y: number, r: number): { x: number; y: number } {
  const s = m.starts[0], ok = (i: number, j: number) => '.,'.includes(m.terrain[j]?.[i] ?? '#'), seen = new Uint8Array(m.w * m.h), todo = [[s.x, s.y]]; seen[s.y * m.w + s.x] = 1; let best = { x: s.x, y: s.y }, far = Infinity
  while (todo.length) {
    const [i, j] = todo.pop()!, d = Math.hypot(i - x, j - y)
    if (d < far) { let free = true; for (let b = -r; b <= r && free; b++) for (let a = -r; a <= r; a++) if (!ok(i + a, j + b)) { free = false; break } if (free && !m.salt.some(q => Math.abs(q.x - i) <= r && Math.abs(q.y - j) <= r)) { far = d; best = { x: i, y: j } } }
    for (const [a, b] of [[i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]]) if (a >= 0 && b >= 0 && a < m.w && b < m.h && !seen[b * m.w + a] && ok(a, b)) { seen[b * m.w + a] = 1; todo.push([a, b]) }
  }
  return best
}
let FLAG = { x: 0, y: 0 }
/** The school: a quiet corner of a real map, with a lighthouse and a very small enemy office brought near. */
function school(): Mission {
  const m = MAPS.recif ?? Object.values(MAPS)[0], s = m.starts[0], f = s.x < m.w / 2 ? 1 : -1, v = s.y < m.h / 2 ? 1 : -1, at = (x: number, y: number, r: number) => open(m, s.x + f * x, s.y + v * y, r)
  const crew = at(8, -1, 2), flag = at(12, 5, 2), foes = at(20, 8, 2), light = at(19, -8, 3), camp = at(39, 0, 3)
  MAPS.ecole = { ...m, relics: [light] }; FLAG = flag
  return {
    id: 'ecole', title: 'Apprendre à jouer', place: 'Une plage tranquille', map: 'ecole', ai: null, salt: [3200, 0], allow: ['condenseur', 'saline', 'dortoir', 'pelerin', 'racleuse'], briefing: [], victory: [], defeat: [],
    goals: [{ text: 'Bâtir un Condenseur', goal: { kind: 'build', def: 'condenseur', count: 1 } }, { text: 'Bâtir une Saline', goal: { kind: 'build', def: 'saline', count: 1 } }, { text: 'Bâtir un Dortoir', goal: { kind: 'build', def: 'dortoir', count: 1 } }, { text: 'Raser le bureau des ricanements', goal: { kind: 'destroy', def: 'condenseur' } }, { text: 'Prendre le vieux phare', goal: { kind: 'relics', count: 1 } }],
    start: [{ def: 'nef', army: 0, x: s.x, y: s.y, n: 1 }, { def: 'pelerin', army: 0, ...crew, n: 7 }, { def: 'pelerin', army: 1, ...foes, n: 2 }, { def: 'condenseur', army: 1, ...camp, n: 1 }, { def: 'pelerin', army: 1, x: camp.x - f * 4, y: camp.y, n: 2 }], triggers: [],
  }
}
export const SCHOOL = school()

export class Tutor {
  /** What the player already knows: these lessons are not given again in the missions. Set by the page that holds the save. */
  learned = new Set<string>(); wanted = true; onLearn: () => void = () => {}; onSkip: () => void = () => {}
  private plan: Lesson[] = []; private i = -1; private cue: Cue | null = null; private key = ''; private shown: string | undefined; private age = 0; private thaw = 0; private orders = 0; private glad = 0; private side = ''; private pos = { x: 0, y: 0 }; private fresh = true
  private root = document.getElementById('tuto')!; private ring = this.part('ring'); private ghost = this.part('ghost'); private arrow = this.part('arrow'); private card = this.part('slate')
  readonly hud: Hud
  constructor(hud: Hud) {
    this.hud = hud; this.arrow.innerHTML = '<svg viewBox="0 0 60 80"><path d="M20 4h20v36h16L30 76 4 40h16z"/></svg>'; this.ghost.innerHTML = '<i></i><svg viewBox="0 0 40 40"><path d="M3 2 3 25 9.5 19.5 14 29 18.500 27 14.2 17.8 23 17Z"/></svg>'
    this.card.addEventListener('click', e => { const b = (e.target as HTMLElement).closest('button'); if (b && !b.dataset.sure) { b.dataset.sure = '1'; b.textContent = 'Vraiment passer ?' } else if (b) this.skip(); else if (this.glad > 0.4) this.glad = 0.01 })
  }
  private part(name: string) { const d = document.createElement('div'); d.className = name; this.root.append(d); return d }
  private get s() { return this.hud.s! }
  private get input() { return this.hud.input }

  /** True while the tutorial is speaking or pointing: everything else keeps quiet. */
  get busy() { return !!this.cue || this.glad > 0 }
  /** True until the last lesson of this game is learnt. */
  get teaching() { const l = this.plan[this.i]; return (!!l && !l.light) || this.busy }
  get schooling() { return this.hud.s?.setup.mission?.id === SCHOOL.id }
  /** Speed of the world: 0 while a new idea waits for its first try, faster while there is only something to wait for. */
  get pace() { return !this.cue ? 1 : this.cue.freeze ? (this.thaw > 0 ? 1 : 0) : this.schooling ? this.cue.pace ?? 1 : 1 }

  stop() { this.plan = []; this.i = -1; this.glad = this.age = this.thaw = this.orders = 0; this.show(null) }
  begin(again = false) {
    this.stop(); const s = this.hud.s; if (!s || (!this.wanted && !this.schooling)) return
    const m = s.setup.mission, all = this.schooling, n = m ? MISSIONS.findIndex(q => q.id === m.id) : -1, L: Lesson[] = []
    if (all) L.push(this.look(), this.zoom(), this.frame(), this.walk(FLAG), this.fight(), this.build('condenseur'), this.build('saline'), this.build('dortoir'), this.train('pelerin', 5), this.group(), this.raze('condenseur', 3), this.capture(4))
    else if (m && n >= 0 && n < 3) {
      if (!again) L.push(this.look(), this.zoom(), this.frame())
      const before = (i: number) => () => m.goals.every((o, k) => k >= i || o.optional || this.s.run!.progress[k].done || !!this.s.run!.progress[k].closed)
      m.goals.forEach((g, i) => {
        const q = g.goal, ready = before(i), due = (l: Lesson) => L.push({ ...l, ready, due: true }); if (g.optional) return
        if (q.kind === 'reach') due(this.walk(q, i)); else if (q.kind === 'destroy' && q.def) due(this.raze(q.def, i)); else if (q.kind === 'relics') { L.push(this.group()); due(this.capture(i)) }
        else if (q.kind === 'build' && DEFS[D[q.def]].kind === 'unit') due(this.train(q.def, q.count, i))
        else if (q.kind === 'build') { due(this.build(q.def)); if (q.def === 'dortoir') L.push(this.train('pelerin', 5), this.group()) }
      })
    } else if (!m) L.push(this.build('condenseur'), this.build('saline'), this.build('dortoir'), this.train('pelerin', 5), this.group())
    const had = new Set<string>(); this.plan = L.filter(l => { if (all) return true; if (this.learned.has(l.id) || had.has(l.id)) { l.light = true; return !!l.due } had.add(l.id); return true }); this.next()
  }
  private next() { this.i++; this.age = 0; this.key = ''; this.entered = false; if (!this.plan[this.i]) this.show(null) }
  private entered = false; private still = 0
  skip() { this.stop(); this.onSkip() }

  // Lessons
  private own(f: (e: Entity) => boolean = () => true) { return [...this.s.sim.entities.values()].filter(e => e.army === 0 && f(e)) }
  private troops() { return this.own(e => !!DEFS[e.def].weapon && DEFS[e.def].kind === 'unit') }
  private picked() { return this.input.units().filter(e => DEFS[e.def].weapon) }
  private count(def: string) { return this.own(e => e.def === D[def] && (DEFS[e.def].kind === 'unit' || e.built >= 1000)).length }
  /** The largest knot of our troops, as a frame in px. */
  private knot(): [number, number, number, number] | null {
    const us = this.troops().map(e => ({ x: e.x / FP, y: e.y / FP })); let best: typeof us = []; for (const u of us) { const l = us.filter(q => Math.hypot(q.x - u.x, q.y - u.y) < 420); if (l.length > best.length) best = l }
    return best.length ? [Math.min(...best.map(q => q.x)) - 60, Math.min(...best.map(q => q.y)) - 110, Math.max(...best.map(q => q.x)) + 60, Math.max(...best.map(q => q.y)) + 60] : null
  }
  /** Brings a point into view when it is not there yet. */
  private see(x: number, y: number) { const p = this.screen(x, y), f = this.input.canvas.getBoundingClientRect(), m = Math.min(160, f.width * 0.2); if (p.x < f.left + m || p.x > f.right - m || p.y < f.top + m || p.y > f.bottom - m) this.input.center(x, y) }
  private away(p: { x: number; y: number }) { const c = this.input.cam, { w, h } = this.input.size; return Math.abs(p.x - c.x) * c.zoom > w / 2 - 60 || Math.abs(p.y * K - c.y) * c.zoom > h / 2 - 60 }
  private seeKnot() { const b = this.knot(); if (b) this.see((b[0] + b[2]) / 2, (b[1] + b[3]) / 2) }
  private pick(say: 'select' | 'again'): Cue | undefined { const box = this.knot(); return !box ? undefined : touch ? { say, mouse: 'left', at: { el: document.getElementById(say === 'again' ? 'armytouch' : 'boxmode')! }, freeze: true } : { say, mouse: 'drag', at: { box }, freeze: true } }
  private look(): Lesson { let x = 0, y = 0; return { id: 'camera', enter: () => { x = this.input.cam.x; y = this.input.cam.y }, now: () => (Math.hypot(this.input.cam.x - x, this.input.cam.y - y) > 330 ? null : { say: 'camera', mouse: 'keys', at: null, freeze: true }) } }
  private zoom(): Lesson { let z = 1; return { id: 'zoom', enter: () => { z = this.input.cam.zoom }, now: () => (Math.abs(Math.log(this.input.cam.zoom / z)) > 0.12 ? null : { say: 'zoom', mouse: 'wheel', at: null, freeze: true }) } }
  private frame(): Lesson { return { id: 'select', enter: () => this.seeKnot(), now: () => (this.picked().length && this.picked().length >= Math.min(3, this.troops().length) ? null : this.pick('select')) } }
  /** Sends troops to a place and follows them. `there` ends it. */
  private asked = 0
  private send(id: string, say: 'move' | 'attack' | 'camp' | 'capture', spot: () => { x: number; y: number; r: number } | null, there: () => boolean): Lesson {
    return { id, enter: () => { this.asked = this.s.log.length; const p = spot(), b = this.knot(); if (!p || !b) return; const x = (b[0] + b[2]) / 2, y = (b[1] + b[3]) / 2, { w, h } = this.input.size, z = this.input.cam.zoom; if (Math.abs(p.x - x) < (w / z) * 0.7 && Math.abs(p.y - y) * K < (h / z) * 0.65) this.input.center((p.x + x) / 2, (p.y + y) / 2); else this.see(x, y) }, now: () => {
      if (there()) return null; const p = spot(), us = this.troops(); if (!p || !us.length) return undefined
      const near = us.some(e => Math.hypot(e.x / FP - p.x, e.y / FP - p.y) < 420), moving = this.s.log.length > this.asked && us.some(e => e.order === 'amove' || e.order === 'move' || e.order === 'attack')
      if (moving || (near && say === 'capture') || (near && say === 'camp' && us.some(e => e.order === 'attack'))) return { say: !near || say === 'move' ? 'walk' : say === 'capture' ? 'hold' : 'fight', mouse: 'wait', at: p, pace: near ? 1 : 1.8 }
      if (this.picked().length && this.away(p)) return { say: 'far', mouse: 'keys', at: p, freeze: true }
      if (this.picked().length && this.sel && innerWidth <= 760) { const q = this.screen(p.x, p.y), b = this.sel; if (q.y > b.top - 24 && q.x < b.right + 12) this.input.center(p.x, p.y) } // on a phone the panel of the selection would take the tap
      return this.picked().length ? { say, mouse: 'right', at: p, freeze: true } : this.pick('again')
    } }
  }
  private walk(c: { x: number; y: number; r?: number }, goal = -1): Lesson { const p = { x: (c.x + 0.5) * CELL, y: (c.y + 0.5) * CELL, r: 90 }; return this.send('move', 'move', () => p, () => (goal >= 0 ? this.s.run!.progress[goal].done : this.troops().some(e => Math.hypot(e.x / FP - p.x, e.y / FP - p.y) < 170))) }
  private fight(): Lesson {
    let ids: number[] = []; const foes = () => ids.map(i => this.s.sim.entities.get(i)).filter(e => !!e) as Entity[]
    const l = this.send('attack', 'attack', () => { const e = foes()[0]; return e ? { x: e.x / FP, y: e.y / FP, r: 70 } : null }, () => !foes().length)
    return { ...l, enter: () => { const h = this.knot(), at = h ? { x: h[0], y: h[1] } : { x: 0, y: 0 }, d = (e: Entity) => Math.hypot(e.x / FP - at.x, e.y / FP - at.y); ids = [...this.s.sim.entities.values()].filter(e => e.army === 1 && DEFS[e.def].kind === 'unit').sort((a, b) => d(a) - d(b)).slice(0, 2).map(e => e.id); l.enter!() } }
  }
  private raze(def: string, goal: number): Lesson { return { ...this.send('attack', 'camp', () => { for (const e of this.s.sim.entities.values()) if (e.army === 1 && e.def === D[def]) return { x: e.x / FP, y: e.y / FP, r: 150 }; return null }, () => this.s.run!.progress[goal].done), praise: 'camp' } }
  private capture(goal: number): Lesson { const { sim } = this.s; return this.send('capture', 'capture', () => { const r = sim.map.relics[sim.relicOwner.findIndex(o => o !== 0)]; return r ? { x: (r.x + 0.5) * CELL, y: (r.y + 1.5) * CELL, r: 110 } : null }, () => this.s.run!.progress[goal].done || sim.relicOwner.some(o => o === 0)) }
  private build(id: string): Lesson {
    const i = D[id], d = DEFS[i], n = d.name; let at: { x: number; y: number } | null = null
    return { id, now: () => {
      const up = this.own(e => e.def === i)[0]; if (up) return up.built >= 1000 ? null : { say: 'rise', n, mouse: 'wait', at: { x: up.x / FP, y: up.y / FP, r: 150 }, pace: 2, bar: up.built / 1000 }
      const p = this.s.sim.players[0], q = p.queues['Bâtiments'].find(e => e.def === i), el = document.querySelector(`[data-def=${id}] .card`)
      if (q?.ready && this.input.mode === 'place') { if (!at && (at = this.site(i))) this.see(at.x, at.y); return at ? { say: 'place', n, mouse: 'left', at: { ...at, r: 130 }, freeze: true } : undefined }
      at = null; if (!q && p.queues['Bâtiments'].length) return undefined // something else is on the slip
      if (!el) return this.hud.tab === 'Bâtiments' ? undefined : { say: 'tab', n: 'Bâtiments', mouse: 'left', at: { el: document.querySelector('[data-tab="Bâtiments"]')! }, freeze: true }
      if (q) return q.ready ? { say: 'take', n, mouse: 'left', at: { el }, freeze: true } : { say: 'making', n, mouse: 'wait', at: { el }, pace: 2.5, bar: 1 - q.left / Math.max(1, q.total) }
      return p.salt < d.cost ? { say: 'poor', mouse: 'wait', at: null, pace: 2 } : { say: 'order', n, c: FOR[id] ?? PLAIN[id].role, mouse: 'left', at: { el }, freeze: true }
    } }
  }
  private train(id: string, more: number, goal = -1): Lesson {
    const i = D[id], d = DEFS[i], tab = d.tab as 'Infanterie' | 'Véhicules'; let from = 0
    return { id: tab === 'Infanterie' ? 'train' : 'cars', enter: () => { from = goal < 0 ? this.count(id) : 0 }, now: () => {
      const have = this.count(id) - from, p = this.s.sim.players[0], left = more - have - p.queues[tab].filter(e => e.def === i).length; if (goal < 0 ? have >= more : this.s.run!.progress[goal].done) return null; if (this.s.sim.locked(0, i)) return undefined
      const el = document.querySelector(`[data-def=${id}] .card`); if (left <= 0) return { say: 'training', mouse: 'wait', at: el ? { el } : null, pace: 2, bar: have / more }
      if (!el) return { say: 'tab', n: tab, mouse: 'left', at: { el: document.querySelector(`[data-tab="${tab}"]`)! }, freeze: true }
      return p.salt < d.cost ? { say: 'poor', mouse: 'wait', at: null, pace: 2 } : { say: tab === 'Infanterie' ? 'train' : 'cars', n: d.name, c: String(left), mouse: 'left', at: { el }, freeze: true }
    } }
  }
  private group(): Lesson {
    return { id: 'group', enter: () => this.seeKnot(), now: () => {
      if ([...this.input.groups.values()].some(g => g.size)) return null; if (!this.troops().length) return undefined
      const el = [...document.querySelectorAll('#sel .acts .btn')].find(b => b.textContent!.startsWith('Groupe')); return this.picked().length < Math.min(3, this.troops().length) || !el ? this.pick('again') : { say: 'group', mouse: 'left', at: { el }, freeze: true }
    } }
  }
  /** A comfortable place for a building: near the base, towards the salt for the Saline, a little apart for the others. */
  private site(def: number): { x: number; y: number } | null {
    const { sim } = this.s, d = DEFS[def], nef = this.own(e => e.def === D.nef)[0] ?? this.own(e => DEFS[e.def].kind === 'building')[0]; if (!nef) return null
    const nx = nef.x / FP / CELL, ny = nef.y / FP / CELL, far = (q: { x: number; y: number }) => Math.hypot(q.x - nx, q.y - ny), salt = d.id === 'saline' ? sim.map.salt.filter((_, i) => sim.saltLeft[i] > 0).sort((a, b) => far(a) - far(b))[0] : undefined; let best: { x: number; y: number } | null = null, score = Infinity
    for (let y = -16; y <= 16; y++) for (let x = -16; x <= 16; x++) {
      const cx = Math.round(nx + x), cy = Math.round(ny + y); if (!sim.canPlace(0, def, cx, cy)) continue; const mx = cx + d.w! / 2, my = cy + d.h! / 2, v = salt ? Math.hypot(mx - salt.x, my - salt.y) : Math.abs(Math.hypot(mx - nx, (my - ny) * 1.3) - 8) + (my > ny + 4 ? 1.5 : 0)
      if (v < score) { score = v; best = { x: mx * CELL, y: my * CELL } }
    }
    return best
  }

  // Drawing
  private screen(x: number, y: number) { const f = this.input.canvas.getBoundingClientRect(), c = this.input.cam; return { x: f.left + f.width / 2 + (x - c.x) * c.zoom, y: f.top + f.height / 2 + (y * K - c.y) * c.zoom } }
  private show(c: Cue | null) {
    this.cue = c; document.body.classList.toggle('teaching', this.busy); this.root.hidden = !this.busy; if (!c) { this.root.classList.remove('strong'); return }
    const same = `${c.say}|${c.n ?? ''}|`, pop = !this.key.startsWith(same); if (pop) { this.age = 0; this.fresh = true }
    const w: Words = TEXTS[c.say], strong = this.age > 10 && c.mouse !== 'wait', key = same + strong
    if (key !== this.key || c.c !== this.shown) {
      this.key = key; this.shown = c.c; const text = (touch ? (w.finger ?? w.t).replace(/([Cc])lique( encore| \{c\} fois)? sur/g, (_, c, q = '') => `${c === 'C' ? 'T' : 't'}ouche${q}`) : strong && w.more ? w.more : w.t).replaceAll('{n}', c.n ?? '').replaceAll('{c}', c.c ?? ''), el = <T extends keyof HTMLElementTagNameMap>(tag: T, cls = '', t = '') => { const e = document.createElement(tag); e.className = cls; e.textContent = t; return e }
      const pic = el('div', 'pic'), p = el('p'), foot = el('div', 'foot'), bar = el('em'), skip = el('button', '', 'Passer le tutoriel'); pic.innerHTML = picture(touch && c.mouse !== 'wait' ? 'finger' : c.mouse)
      for (const part of text.split(/(GAUCHE|DROIT|« [^»]+ »)/)) p.append(/^(GAUCHE|DROIT|« )/.test(part) ? el('b', '', tied(part)) : tied(part))
      bar.append(el('i')); foot.append(el('span', '', `Leçon ${this.i + 1} sur ${this.plan.length}`), skip); this.card.replaceChildren(pic, p, bar, foot); this.card.className = `slate ${c.mouse}`; this.read = 0; if (pop) this.pop(this.card)
    }
    this.root.classList.toggle('strong', strong); const bar = this.card.querySelector<HTMLElement>(':scope > em'); if (bar) { bar.hidden = c.bar === undefined; (bar.firstChild as HTMLElement).style.width = `${Math.round((c.bar ?? 0) * 100)}%` }
  }
  private pop(e: HTMLElement) { e.style.animation = 'none'; void e.offsetWidth; e.style.animation = '' }
  private cheer(l: Lesson) {
    const last = this.i === this.plan.length - 1 && this.schooling, p = document.createElement('p'), pic = document.createElement('div'); pic.className = 'pic'; pic.innerHTML = '<svg viewBox="0 0 64 64" class="tick"><circle cx="32" cy="32" r="27"/><path d="M18 33l10 11 19-24"/></svg>'
    p.textContent = last ? LAST : (PRAISE[l.praise ?? l.id] ?? 'Bien joué.').replace('Appuie sur {n}', touch ? 'Touche ce numéro' : '$&').replaceAll('{n}', String([...this.input.groups].find(q => q[1].size)?.[0] ?? 1)); this.card.className = 'slate glad'; this.read = 0; this.card.replaceChildren(pic, p); this.pop(this.card); this.glad = 1.3 + p.textContent!.length * 0.032; this.key = ''; this.hud.sound.ui('ready'); this.show(null)
    if (!this.learned.has(l.id)) { this.learned.add(l.id); this.onLearn() }
  }
  /** Measured now and then, never between two writes: reading a layout costs far more than moving a pointer. */
  private field = { left: 0, top: 0, right: 0, bottom: 0, width: 1, height: 1 }; private size = { w: 0, h: 0 }; private read = 0; private el: { e: Element; r: { l: number; t: number; r: number; b: number } | null } | null = null; private sel: { left: number; top: number; right: number; bottom: number } | null = null
  private measure(dt: number) {
    const e = this.cue?.at && 'el' in this.cue.at ? this.cue.at.el : null; if ((this.read -= dt) > 0 && (!e || this.el?.e === e)) return
    this.read = 0.2; const f = this.input.canvas.getBoundingClientRect(), s = document.getElementById('sel')!; this.field = { left: f.left, top: f.top, right: f.right, bottom: f.bottom, width: f.width, height: f.height }; this.size = { w: this.card.offsetWidth, h: this.card.offsetHeight }; this.sel = s.hidden ? null : s.getBoundingClientRect()
    if (e) { const r = e.getBoundingClientRect(); this.el = { e, r: r.width ? { l: r.left, t: r.top, r: r.right, b: r.bottom } : null } } else this.el = null
  }
  /** Places a part of the pointer; touches its size only when that changes. */
  private put(e: HTMLElement, x: number, y: number, w = 0, h = 0) { e.style.translate = `${x.toFixed(1)}px ${y.toFixed(1)}px`; const k = `${Math.round(w)}|${Math.round(h)}`; if (w && e.dataset.size !== k) { e.dataset.size = k; e.style.width = `${Math.round(w)}px`; e.style.height = `${Math.round(h)}px` } }
  /** The target on screen, in client px. */
  private rect(t: Target): { l: number; t: number; r: number; b: number } | null {
    if (!t) return null; if ('el' in t) return this.el?.r ?? null
    const at = (x: number, y: number) => { const f = this.field, c = this.input.cam; return { x: f.left + f.width / 2 + (x - c.x) * c.zoom, y: f.top + f.height / 2 + (y * K - c.y) * c.zoom } }
    if ('box' in t) { const a = at(t.box[0], t.box[1]), b = at(t.box[2], t.box[3]); return { l: a.x, t: a.y, r: b.x, b: b.y } }
    const p = at(t.x, t.y), r = Math.max(26, t.r * this.input.cam.zoom); return { l: p.x - r, t: p.y - r * K, r: p.x + r, b: p.y + r * K }
  }
  private lay(dt: number) {
    this.measure(dt); const { card, ring, arrow, ghost, size: { w: W, h: H } } = this, c = this.cue, f = this.field, slim = innerWidth <= 760, t = c ? this.rect(c.at) : null, onEl = !!c?.at && 'el' in c.at, box = !!c?.at && 'box' in c.at, calm = c?.mouse === 'wait'
    const cx = t ? (t.l + t.r) / 2 : 0, cy = t ? (t.t + t.b) / 2 : 0, out = !!t && !onEl && (cx < f.left + 20 || cx > f.right - 20 || cy < f.top + 20 || cy > f.bottom - 20), aside = onEl && cx > f.right
    // The ring, and the frame that a ghost hand draws again and again
    ring.hidden = !t || out || (calm && !onEl); ghost.hidden = !box || out || !t
    if (t && !ring.hidden) { const p = onEl ? 5 : 0; this.put(ring, t.l - p, t.t - p, t.r - t.l + p * 2, t.b - t.t + p * 2); const k = `ring ${onEl ? 'el' : box ? 'box' : 'ground'}${calm ? ' calm' : ''}`; if (ring.className !== k) ring.className = k }
    if (t && box && !out) this.put(ghost, t.l, t.t, t.r - t.l, t.b - t.t)
    // The arrow: above a place, beside a button, or at the edge of the field when the place is out of sight
    arrow.hidden = !t || (box && !out) || (calm && !out)
    if (t && !arrow.hidden) {
      let x = cx, y = t.t - 6, a = 0; if (out) { const top = slim ? f.top + H + 14 : f.top, low = slim && this.sel ? this.sel.top : f.bottom, tall = Math.max(120, low - top), hx = f.left + f.width / 2, hy = top + tall / 2, dx = cx - hx, dy = cy - hy, k = Math.min((f.width / 2 - 50) / Math.max(1, Math.abs(dx)), (tall / 2 - 40) / Math.max(1, Math.abs(dy))); x = hx + dx * k; y = hy + dy * k; a = Math.atan2(dy, dx) - Math.PI / 2 } else if (aside && !slim) { x = t.l - 4; y = cy; a = -Math.PI / 2 }
      this.put(arrow, x, y); arrow.style.rotate = `${a.toFixed(2)}rad`
    }
    // The card: beside the target, on the first side with enough room; it keeps its side as long as it fits
    let x = f.left + (f.width - W) / 2, y = slim ? (t && !onEl && !out && cy < f.top + H + 60 && cy < f.top + f.height * 0.62 ? f.bottom - H - 66 : f.top + 8) : f.top + Math.max(16, f.height * 0.1)
    if (t && !out && !slim) {
      const g = onEl ? 78 : 34, up = onEl || box ? (onEl ? 6 : 0) : 84, s = onEl ? null : this.sel, inY = (v: number) => Math.min(innerHeight - H - 12, Math.max(12, v)), inX = (v: number) => Math.min(f.right - W - 12, Math.max(f.left + 12, v))
      const at: Record<string, [number, number]> = aside ? { left: [Math.min(t.l - g, f.right - 12) - W, inY(cy - H / 2)] } : onEl ? { top: [inX(cx - W / 2), t.t - g - H - up], right: [t.r + g, inY(cy - H / 2)] } : { right: [t.r + g, inY(cy - H / 2)], left: [t.l - g - W, inY(cy - H / 2)], top: [inX(cx - W / 2), t.t - g - H - up], bottom: [inX(cx - W / 2), t.b + g] }
      const fits = ([a, b]: [number, number]) => a >= f.left + 8 && a + W <= f.right - 4 && b >= 8 && b + H <= innerHeight - 8 && !(s && a < s.right && a + W > s.left && b < s.bottom && b + H > s.top); if (this.fresh || !at[this.side] || !fits(at[this.side])) this.side = Object.keys(at).find(k => fits(at[k])) ?? ''; if (this.side) [x, y] = at[this.side]
    }
    if (!c) { x = this.pos.x; y = this.pos.y } const k = c && this.fresh ? 1 : Math.min(1, dt * 9); if (c) this.fresh = false
    this.pos.x += (x - this.pos.x) * k; this.pos.y += (y - this.pos.y) * k; this.pos.x = Math.min(f.right - W - 6, Math.max(f.left + 6, this.pos.x)); this.put(card, this.pos.x, this.pos.y)
  }
  /** With each picture: keeps the pointer on its target while the map moves. */
  draw(dt: number) { if (this.busy) this.lay(dt || 1 / 60) }
  /** What to say now. Runs in real time, also while the world waits. */
  update(dt: number) {
    const s = this.hud.s; if (!s || !this.plan.length) { if (!this.root.hidden) this.show(null); return }
    if (s.log.length !== this.orders) { this.orders = s.log.length; this.thaw = 0.7; this.still = 0 } this.still += dt; this.thaw -= dt
    if (this.glad > 0) { this.glad -= dt; if (this.glad <= 0) { this.next(); this.show(null) } return }
    const l = this.plan[this.i]; if (s.over || !l) { this.show(null); return }
    if (this.hud.speaking && !this.cue) return // a story line is heard first
    if (!this.entered) { if (l.ready && !l.ready()) { this.show(null); return } this.entered = true; l.enter?.() }
    this.age += dt; const c = l.now(); if (l.light) { if (!c) { if (c === null) this.next(); this.show(null); return } this.show(c.mouse !== 'wait' && this.still > 12 && !this.hud.speaking ? { ...c, freeze: false } : null); return }
    if (c === null) { if (this.key || this.schooling) this.cheer(l); else this.next(); return }
    this.show(c ?? null)
  }
}
/** Which button to press, drawn. */
function picture(m: Mouse | 'finger'): string {
  if (m === 'keys') return '<svg viewBox="0 0 90 64" class="keys"><g><rect x="32" y="3" width="26" height="26" rx="4"/><path d="M45 10l7 9H38z"/></g><g><rect x="3" y="34" width="26" height="26" rx="4"/><path d="M10 47l9-7v14z"/></g><g><rect x="32" y="34" width="26" height="26" rx="4"/><path d="M45 54l7-9H38z"/></g><g><rect x="61" y="34" width="26" height="26" rx="4"/><path d="M80 47l-9-7v14z"/></g></svg>'
  if (m === 'wait') return '<svg viewBox="0 0 64 64" class="glass"><path d="M14 6h36M14 58h36M19 6c0 16 13 18 13 26S19 42 19 58M45 6c0 16-13 18-13 26s13 10 13 26"/></svg>'
  if (m === 'finger') return '<svg viewBox="0 0 64 64" class="finger"><circle cx="26" cy="16" r="11"/><path d="M20 40V16a6 6 0 0 1 12 0v16l14 4c5 2 6 5 5 10l-3 14H26L13 44c-2-4 3-7 7-4z"/></svg>'
  return `<svg viewBox="0 0 60 84" class="mouse"><path class="body" d="M4 34C4 12 14 3 30 3s26 9 26 31v18c0 18-10 29-26 29S4 70 4 52z"/><path class="l" d="M28 5C14 6 6 14 6 34h22z"/><path class="r" d="M32 5c14 1 22 9 22 29H32z"/><rect class="w" x="25" y="14" width="10" height="18" rx="5"/><path class="line" d="M4 36h52M30 3v11M30 32v4"/></svg>`
}
