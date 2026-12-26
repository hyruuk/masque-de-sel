import { DEFS, D } from '../sim/defs.ts'
import { CELL, FP, TICK_RATE, type Def, type Entity, type Line } from '../sim/types.ts'
import { RULES } from '../sim/rules.ts'
import { BARKS, NOTICES } from '../story/barks.ts'
import { TEXTS, wording } from '../story/lessons.ts'
import { voiceTime } from '../audio/voix.ts'
import { CAST } from '../story/cast.ts'
import { BANTER, HINTS, SKIRMISH, type HintWhen } from '../story/intro.ts'
import { K } from '../render/sheets.ts'
import type { WorldView } from '../render/view.ts'
import type { Input } from './input.ts'
import type { Session } from './session.ts'
import { homeField, rest, unclaimed, type Field } from './fields.ts'
import { spoken, tied, PLAIN, full, missing, role } from './names.ts'
import { Tutor } from './tuto.ts'

export const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T
export function el<T extends keyof HTMLElementTagNameMap>(tag: T, cls = '', text = ''): HTMLElementTagNameMap[T] { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = tied(text); return e }
/** Hints of the opening pages, and two about a second base whose words are kept with the lessons. */
type When = HintWhen | 'champ' | 'deplier'
type Tab = 'Bâtiments' | 'Infanterie' | 'Véhicules'
const TABS: Tab[] = ['Bâtiments', 'Infanterie', 'Véhicules'], SHORT = { 'Bâtiments': 'Base', Infanterie: 'Troupes', 'Véhicules': 'Chars' }, pick = <T>(a: readonly T[]) => a[Math.floor(Math.random() * a.length)]
const ORDERS: Record<string, string> = { idle: 'Au repos', move: 'Se replie', attack: 'Au combat', amove: 'Avance et combat', harvest: 'Récolte le sel', hold: 'Tient la position' }
const RANKS = ['', 'Aguerris', 'Vétérans', 'Légendes']
const touch = matchMedia('(pointer:coarse)').matches, MODES: Record<string, string> = { amove: touch ? 'Avancer jusqu’où ? Touche la carte' : 'Avancer jusqu’où ? Clic gauche sur la carte', repair: 'Quel bâtiment réparer ?', sell: 'Quel bâtiment vendre ?', rejeu: 'Où relever les morts ?', settle: touch ? 'Où déplier l’Arche ? Touche du sol plat, près du sel' : 'Où déplier l’Arche ? Clic gauche sur du sol plat, près d’un champ de sel', place: touch ? 'Touche la zone verte : le bâtiment se range tout seul' : 'Clic gauche dans la zone verte : le bâtiment se range tout seul' }
/** Moods that have a picture of their own in public/portraits. */
const MOODS = new Set(['passeuse-echo'])
export const portrait = (who: string, mood = '') => (MOODS.has(`${who}-${mood}`) ? `${who}-${mood}` : who)
export function face(who: string, cls = 'face', mood = ''): HTMLElement { const f = el('span', cls), i = el('img'); i.alt = ''; i.draggable = false; i.addEventListener('error', () => f.classList.add(who === 'passeuse' ? 'mask' : 'none')); i.src = `portraits/${portrait(who, mood)}.webp`; f.append(i); return f }
export const speaker = (who: string) => (CAST as Record<string, { name: string; title: string; faction: string }>)[who] ?? { name: who, title: '', faction: '' }
export const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`

/** An objective that no longer counts, because the other way was taken. */
const shut = (p: { done: boolean; closed?: boolean }) => !!p.closed
const shuffle = <T>(a: readonly T[]) => { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]] } return b }
const BAD = ['underattack', 'lowpower', 'nomoney', 'harvesterhit', 'buildinglost', 'reliclost', 'troopshit', 'boardedlost', 'lastarche', 'nosite']

/** Everything around the field: side bar, minimap, selection, dialogue and notices. */
/** Announcements always said aloud; the others are heard now and then, so that the voice never tires. */
const SPOKEN = new Set(['ready', 'lowpower', 'nomoney', 'underattack', 'harvesterhit', 'buildinglost', 'relic', 'reliclost', 'troopshit', 'boarded', 'boardedlost', 'rejeuready', 'rejeu', 'comptoir', 'lastarche', 'foearche'])
export class Hud {
  s: Session | null = null; tab: Tab = 'Bâtiments'; guide = true; readonly tutor: Tutor; readonly did = new Set<string>()
  alertAt: { x: number; y: number } | null = null
  private cells = new Map<number, { root: HTMLElement; count: HTMLElement; lock: HTMLElement; card: HTMLElement; key: string }>(); private tabs = new Map<Tab, HTMLElement>(); private wasReady = new Set<number>()
  private lines: Line[] = []; private line: { l: Line; left: number } | null = null; private hint = ''; private hintOff = 0; private tips = new Map<When, number>(); private tipOn: { when: When; left: number } | null = null; private idle = 0; private rich = 0; private taunt = 0; private chat = 0; private calm = 0; private taunts: string[] = []; private banter: Line[][] = []; private told = new Map<string, number>(); private pings: { x: number; y: number; t: number }[] = []
  private selKey = ''; private groupKey = ''; private quote = ''; private quoteT = 0; private barkT = 0; private mapT = 0; private slowT = 0; private salt = 0; private hoverT = 0; private hovered = -1; private lastMouse = { x: 0, y: 0 }
  private fogCanvas = document.createElement('canvas'); private map = $<HTMLCanvasElement>('map'); private mg = this.map.getContext('2d')!
  readonly view: WorldView; readonly sound: { ui: (n: 'click' | 'error' | 'ready') => void; say: (who: string, text: string) => void; bark: (who: string, text: string) => void; warm: (who: string, text: string) => void }; input!: Input
  constructor(view: WorldView, sound: Hud['sound'], menu: () => void) {
    this.view = view; this.sound = sound; this.tutor = new Tutor(this)
    for (const t of TABS) { const b = el('button', 'btn', t); b.dataset.tab = t; b.dataset.short = SHORT[t]; b.setAttribute('role', 'tab'); b.addEventListener('click', () => { this.sound.ui('click'); this.show(t) }); this.tabs.set(t, b); document.querySelector('.tabs')!.append(b) }
    for (const m of ['repair', 'sell'] as const) $(m).addEventListener('click', () => this.input.setMode(this.input.mode === m ? 'normal' : m))
    // Fingers are answered at once: Chrome drops the click of a tap that comes just after a drag.
    const tap = (id: string, f: () => void) => { let t = -1e9; $(id).addEventListener('pointerdown', e => { if (e.pointerType !== 'mouse') { t = performance.now(); f() } }); $(id).addEventListener('click', () => { if (performance.now() - t > 700) f() }) }
    for (const b of ['army', 'armytouch']) tap(b, () => this.input.army())
    $('pause').addEventListener('click', menu); tap('boxmode', () => { this.input.boxMode = !this.input.boxMode; this.changed() })
    $('rejeu').addEventListener('click', () => { if (this.s?.sim.players[this.view.me].rejeu === 0) this.input.setMode('rejeu'); else this.sound.ui('error') })
    $('talk').addEventListener('click', e => { if ((e.target as HTMLElement).dataset.off) { this.guide = false; this.hint = '' } if (this.line) this.line.left = 0; else { if (this.tipOn) this.tipOn.left = 0; this.hintOff = 12; this.talk(null) } })
    const jump = (e: PointerEvent) => { const r = this.map.getBoundingClientRect(); return { x: ((e.clientX - r.left) / r.width) * view.width, y: (((e.clientY - r.top) / r.height) * view.height) / K } }
    this.map.addEventListener('pointerdown', e => { if (!this.s) return; try { this.map.setPointerCapture(e.pointerId) } catch { /* gone */ } const g = jump(e); if (e.button === 2) this.input.command(g); else if (e.button === 0) { if (this.input.mode === 'amove') { this.input.command(g, 'amove'); this.input.setMode('normal') } else this.input.center(g.x, g.y) } })
    this.map.addEventListener('pointermove', e => { if (this.s && e.buttons & 1) { const g = jump(e); this.input.center(g.x, g.y) } }); this.map.addEventListener('contextmenu', e => e.preventDefault())
    addEventListener('mousemove', e => { this.lastMouse = { x: e.clientX, y: e.clientY } })
    $('mapbox').append(this.eye); new ResizeObserver(() => { this.mapW = this.map.clientWidth }).observe(this.map)
    new ResizeObserver(() => document.body.style.setProperty('--selh', `${$('sel').offsetHeight}px`)).observe($('sel'))
  }

  /** `again`: a game taken up where it was left. Nobody introduces himself twice. */
  attach(s: Session | null, again = false) {
    this.s = s; this.lines = []; this.line = null; this.tutor.stop(); this.hint = ''; this.told.clear(); this.did.clear(); this.tips.clear(); this.tipOn = null; this.idle = this.rich = 0; this.taunt = 150; this.chat = 170; this.calm = 0; this.taunts = []; this.banter = shuffle(BANTER); this.pings = []; this.alertAt = null; this.selKey = this.groupKey = this.quote = ''; this.wasReady.clear(); $('feed').replaceChildren(); $('groups').replaceChildren(); this.talk(null); $('tip').hidden = true; $('goals').hidden = true
    if (!s) return
    const m = s.sim.map; this.fogCanvas.width = m.w; this.fogCanvas.height = m.h; this.map.width = Math.max(720, Math.min(1120, m.w * 5)); this.map.height = Math.round((this.map.width * m.h * K) / m.w); this.base = null; this.shade = null; this.free = []; this.freeT = 0; this.follow = false; this.salt = s.sim.players[this.view.me].salt
    document.querySelector<HTMLElement>('.tabs')!.hidden = !DEFS.some(d => d.tab && s.allows(d.id)); this.show(DEFS.some(d => d.kind === 'building' && s.allows(d.id)) ? 'Bâtiments' : 'Infanterie'); this.changed(); this.update(1)
    if (again) for (const w of ['select', 'order', 'amove', 'attack']) this.did.add(w)
    if (!s.setup.mission && !again) { const o = SKIRMISH[s.setup.level]; this.say([{ who: o.who, text: o.intro }]) }
  }
  has(id: string) { return this.count(id) > 0 }
  count(id: string) { let n = 0; for (const e of this.s!.sim.entities.values()) if (e.army === this.view.me && e.def === D[id]) n++; return n }

  // Command bar
  show(t: Tab) {
    this.tab = t; for (const [k, b] of this.tabs) b.setAttribute('aria-pressed', String(k === t)); this.cells.clear()
    $('grid').replaceChildren(...DEFS.map((d, i) => ({ d, i })).filter(q => q.d.tab === t && (q.d.id !== 'nef' || !this.nef) && this.s?.allows(q.d.id)).map(({ d, i }) => {
      const root = el('div', `cell ${d.kind === 'unit' ? 'unit' : ''}`), card = el('button', 'card'), img = el('img'), name = el('span'), count = el('b', 'count'), lock = el('em', 'lock'), less = el('button', 'less'), loop = el('button', 'loop', '∞')
      root.dataset.def = d.id; img.src = this.view.sheets.icon(d.id, this.view.me, img); img.alt = ''; img.draggable = false
      name.append(el('b', '', d.name), el('small', '', String(d.cost)), el('i', '', role(d.id))); card.append(img, el('i', 'sweep'), name, count, el('i', 'flag', 'Prêt')); less.setAttribute('aria-label', `Annuler : ${d.name}`); root.append(card, lock, less); if (d.kind === 'unit') { loop.title = 'Former en boucle'; loop.setAttribute('aria-label', `Former en boucle : ${d.name}`); loop.addEventListener('click', () => this.loop(i)); root.append(loop) }
      card.addEventListener('click', e => (e.shiftKey && d.kind === 'unit' ? this.loop(i) : this.press(d, i))); less.addEventListener('click', () => this.cancel(i)); root.addEventListener('contextmenu', e => { e.preventDefault(); this.cancel(i) })
      card.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') this.tipDef(d, root) }); card.addEventListener('pointerleave', () => { $('tip').hidden = true }); this.cells.set(i, { root, count, lock, card, key: '' }); return root
    })); $('tip').hidden = true; if (!this.cells.size && this.s) $('grid').replaceChildren(this.lesson()); if (this.s) this.bar()
  }
  /** Fills the bar when a mission has nothing to build: the four gestures that win it. */
  private lesson() {
    const d = el('div'); d.id = 'lesson'; d.append(el('div', 'emblem'), el('h3', '', 'Mener ses troupes')); const rows = touch ? [['Bouton Cadre', 'Entourer des troupes du doigt'], ['Toucher le sol', 'Avancer en combattant'], ['Toucher un ennemi', 'L’attaquer'], ['Toucher deux fois', 'Se replier']] : [['Clic gauche, glisser', 'Entourer des troupes'], ['Clic droit', 'Avancer en combattant, ou attaquer'], ['Double clic droit', 'Se replier'], ['Ctrl + A', 'Toute l’armée'], ['Molette', 'Voir de plus loin']]
    for (const [k, t] of rows) d.append(el('b', '', k), el('span', '', t)); return d
  }
  private loop(i: number) { const s = this.s!, on = !s.sim.players[this.view.me].repeat.includes(i), why = s.sim.locked(this.view.me, i); if (on && why) { this.sound.ui('error'); this.feed(`${DEFS[i].name} : ${this.why(DEFS[i], why)}`, true); return } this.sound.ui('click'); this.did.add('order'); this.input.order({ kind: 'repeat', def: i }); if (on) this.notice('repeaton', true) }
  private press(d: Def, i: number) {
    this.did.add('order'); const s = this.s!, me = this.view.me, p = s.sim.players[me], q = p.queues[d.tab as Tab]; if (q.some(e => e.def === i && e.ready)) { this.sound.ui('click'); this.input.setMode('place', { def: i, cx: 0, cy: 0 }); return }
    const why = s.sim.locked(me, i); if (why) { this.sound.ui('error'); this.feed(`${d.name} : ${this.why(d, why)}`, true); return }
    if (p.salt < d.cost) { this.sound.ui('error'); this.feed(`${d.name} : il manque ${d.cost - p.salt} de sel. La Racleuse en rapporte.`, true); return }
    if (d.kind === 'building' && q.length) { this.sound.ui('error'); this.feed(q[0].ready ? `Pose d’abord : ${DEFS[q[0].def].name}` : 'Un seul bâtiment à la fois.', true); return }
    this.sound.ui('click'); this.input.order({ kind: 'train', def: i })
  }
  private stands(id: string) { for (const e of this.s!.sim.entities.values()) if (e.army === this.view.me && e.def === D[id] && e.built >= 1000) return true; return false }
  /** The reason why something cannot be ordered, in plain words. */
  private why(d: Def, reason: string) { const m = reason ? missing(d, id => this.stands(id)) : null; return m ? `construis d’abord « ${full(m)} »` : reason }
  private cancel(i: number) { const p = this.s!.sim.players[this.view.me]; if (!p.queues[DEFS[i].tab as Tab]?.some(e => e.def === i)) return; this.input.order({ kind: 'cancel', def: i }); this.sound.ui('click'); this.notice('cancelled'); if (this.input.placing?.def === i) this.input.setMode('normal') }
  private nef = true
  private bar() {
    const nef = this.has('nef') || !!this.s!.setup.mission; if (nef !== this.nef) { this.nef = nef; if (this.tab === 'Bâtiments') { this.show('Bâtiments'); return } }
    const s = this.s!, me = this.view.me, p = s.sim.players[me]
    for (const [i, c] of this.cells) {
      const d = DEFS[i], q = p.queues[d.tab as Tab], mine = q.filter(e => e.def === i), ready = mine.some(e => e.ready), head = q[0]?.def === i ? q[0] : null, why = mine.length ? '' : s.sim.locked(me, i), done = ready ? 100 : head ? Math.round(100 - (head.left / Math.max(1, head.total)) * 100) : 0
      const on = p.repeat.includes(i), key = `${on}|${mine.length}|${ready}|${why}|${p.salt < d.cost}`; c.card.style.setProperty('--done', `${done}%`); if (key === c.key) continue
      c.key = key; c.root.classList.toggle('busy', mine.length > 0 && !ready); c.root.classList.toggle('ready', ready); c.root.classList.toggle('looping', on); c.root.querySelector('.loop')?.setAttribute('aria-pressed', String(on)); c.root.classList.toggle('locked', !!why); c.root.classList.toggle('dear', p.salt < d.cost); c.lock.textContent = why ? `D’abord : ${missing(d, id => this.stands(id))?.name ?? why.replace('Il faut : ', '')}` : ''; c.count.textContent = !ready && mine.length > 1 ? String(mine.length) : ''; c.card.setAttribute('aria-label', `${full(d)}, ${d.cost} de sel${why ? `, ${this.why(d, why)}` : ready ? ', prêt à poser' : ''}`)
    }
    for (const t of TABS) this.tabs.get(t)!.classList.toggle('alert', t !== this.tab && p.queues[t].some(e => e.ready))
    const base = p.queues['Bâtiments']; for (const e of base) if (e.ready && !this.wasReady.has(e.def)) { this.wasReady.add(e.def); this.sound.ui('ready'); this.notice('ready', true) }
    for (const i of this.wasReady) if (!base.some(e => e.def === i && e.ready)) this.wasReady.delete(i)
    this.salt += (p.salt - this.salt) * 0.5; if (Math.abs(p.salt - this.salt) < 3) this.salt = p.salt; $('salt').querySelector('b')!.textContent = Math.round(this.salt).toLocaleString('fr'); $('salt').classList.toggle('poor', p.salt < 100)
    const pw = $('power'), low = p.used > p.made; pw.classList.toggle('low', low); pw.querySelector('span')!.textContent = low ? `Trop peu : ${p.used} / ${p.made}` : `Énergie ${p.used} / ${p.made}`; pw.querySelector('u')!.style.width = `${Math.min(100, (p.used / Math.max(1, p.made)) * 100)}%`
    const r = $('rejeu'); r.hidden = p.rejeu < 0; if (p.rejeu >= 0) { r.style.setProperty('--done', `${100 - (p.rejeu / RULES.rejeuEvery) * 100}%`); if (p.rejeu === 0 && !r.classList.contains('ready')) this.notice('rejeuready', true); r.classList.toggle('ready', p.rejeu === 0); r.querySelector('span')!.textContent = p.rejeu ? clock(p.rejeu / TICK_RATE) : 'Rejeu' }
  }

  // Tooltips
  private tip(x: number, y: number, side: 'left' | 'mouse', ...nodes: HTMLElement[]) { const t = $('tip'); t.replaceChildren(...nodes); t.hidden = false; const w = t.offsetWidth, h = t.offsetHeight; t.style.left = `${Math.max(6, side === 'left' ? x - w - 10 : Math.min(innerWidth - w - 6, x + 26))}px`; t.style.top = `${Math.max(6, Math.min(innerHeight - h - 6, side === 'left' ? y : y + 20))}px` }
  private title(d: Def) { const h = el('h3', '', d.name); if (role(d.id)) h.append(el('small', '', role(d.id))); return h }
  private tipDef(d: Def, at: HTMLElement) {
    const r = at.getBoundingClientRect(), s = this.s!, w = PLAIN[d.id], lack = d.cost - s.sim.players[this.view.me].salt, why = this.why(d, s.sim.locked(this.view.me, D[d.id])), nums = el('div', 'nums'), num = (cls: string, text: string) => nums.append(el('span', cls, text))
    num(`salt${lack > 0 ? ' bad' : ''}`, `${d.cost} de sel`); num('time', `${d.time} s`); if (d.power) num(d.power > 0 ? 'power' : 'power uses', d.power > 0 ? `+${d.power} d’énergie` : `${d.power} d’énergie`)
    const rows: HTMLElement[] = []; if (w?.good) rows.push(el('p', 'good', `Bat ${w.good}`)); if (w?.bad) rows.push(el('p', 'weak', `Craint ${w.bad}`))
    if (why) rows.push(el('p', 'why', `Pas encore : ${why}.`)); else if (lack > 0) rows.push(el('p', 'why', `Pas encore : il manque ${lack} de sel.`)); else rows.push(el('p', 'go', d.kind === 'building' ? 'Clic gauche pour le construire' : 'Clic gauche pour en former. Maj + clic : en boucle'))
    this.tip(at.closest('aside')?.getBoundingClientRect().left ?? r.left, r.top, 'left', this.title(d), el('p', '', w?.tip ?? d.text), nums, ...rows)
  }
  private hoverTip(dt: number) {
    const id = this.view.hover, e = this.s!.sim.entities.get(id); if (id !== this.hovered) { this.hovered = id; this.hoverT = 0; if (!document.querySelector('.card:hover')) $('tip').hidden = true }
    if (!e || this.input.placing || this.tutor.busy) return
    const was = this.hoverT; this.hoverT += dt; if (was < 0.5 && this.hoverT >= 0.5) { const d = DEFS[e.def]; const w = PLAIN[d.id], foe = e.army === 1 - this.view.me; this.tip(this.lastMouse.x, this.lastMouse.y, 'mouse', this.title(d), el('p', foe ? 'why' : 'go', e.army === this.view.me ? 'À toi' : foe ? 'Ennemi' : 'À personne'), el('p', '', w?.tip ?? d.text), ...(foe && w?.bad ? [el('p', 'good', `Craint ${w.bad}`)] : [])) }
  }

  // Selection
  changed() {
    const m = this.input?.mode ?? 'normal', box = $('mode'); box.hidden = m === 'normal'; document.body.classList.toggle('settling', m === 'settle'); box.textContent = MODES[m] ?? ''; $('repair').setAttribute('aria-pressed', String(m === 'repair')); $('sell').setAttribute('aria-pressed', String(m === 'sell')); $('boxmode').setAttribute('aria-pressed', String(!!this.input?.boxMode))
    this.selKey = ''; for (const [i, c] of this.cells) c.root.classList.toggle('on', this.input?.placing?.def === i); if (this.s) this.selection()
  }
  private bars(hp: number) { const b = el('div', 'hp'), i = el('i'); i.style.width = `${hp * 100}%`; i.style.background = hp > 0.6 ? '#b7c26a' : hp > 0.3 ? '#e0a03c' : '#e2503a'; b.append(i); return b }
  private selection() {
    const box = $('sel'), l = this.input.list(), me = this.view.me; box.hidden = !l.length; this.drawGroups(); if (!l.length) { this.selKey = ''; return }
    const types = new Map<number, Entity[]>(); for (const e of l) { const a = types.get(e.def); if (a) a.push(e); else types.set(e.def, [e]) }
    const health = (a: Entity[]) => a.reduce((s, e) => s + e.hp, 0) / a.length / DEFS[a[0].def].hp
    const key = (l.length === 1 ? `${l[0].id}|${Math.ceil(l[0].hp)}|${l[0].order}|${l[0].kills}|${l[0].deployed}|${l[0].cargo}|${l[0].built >= 1000}|${Math.ceil((l[0].unfold ?? 0) / 4)}|${!!l[0].site}` : [...types].map(([d, a]) => `${d}:${a.length}:${Math.round(health(a) * 12)}`).join()) + this.quote + (this.input.mode === 'settle')
    if (key === this.selKey || box.matches(':active')) return
    this.selKey = key; const kids: HTMLElement[] = [], own = l[0].army === me, d = DEFS[l[0].def]
    if (l.length === 1) {
      const e = l[0], who = el('div', 'who'), pic = el('img', 'pic'); pic.src = this.view.sheets.icon(d.id, e.army, pic); pic.alt = ''
      const state = !own ? (e.army < 0 ? 'Neutre' : 'Varangue') : d.kind === 'building' ? (e.built < 1000 ? 'En construction' : PLAIN[d.id]?.tip ?? d.text) : e.unfold ? 'Se déplie en Comptoir' : e.site ? 'En route vers sa nouvelle place' : e.deployed ? 'Ancrée, prête à tirer' : `${e.rank ? `${RANKS[e.rank]}, ${e.kills} victime${e.kills > 1 ? 's' : ''}. ` : ''}${ORDERS[e.order]}${e.cargo ? `, ${e.cargo} de sel à bord` : ''}`
      who.append(pic, this.title(d), this.bars(e.hp / d.hp), el('small', 'txt', `${Math.ceil(e.hp)} / ${d.hp} · ${state}`)); kids.push(who)
      if (own && e.unfold) { const b = this.bars(1 - e.unfold / RULES.unfold); b.classList.add('unfold'); (b.firstChild as HTMLElement).style.background = '#d6a75a'; kids.push(b) }
    } else {
      const many = el('div', 'many'); kids.push(many)
      for (const [def, a] of types) { const b = el('button'), i = el('img'); i.src = this.view.sheets.icon(DEFS[def].id, me, i); i.alt = full(DEFS[def]); b.title = `${full(DEFS[def])}. Clic : ne garder que ceux-ci`; b.append(i, el('b', '', String(a.length)), this.bars(health(a))); b.addEventListener('click', () => this.input.select(a.map(e => e.id))); many.append(b) }
    }
    if (this.quote) kids.push(el('q', '', this.quote))
    if (own && !(l.length === 1 && l[0].unfold)) {
      if (l.some(e => DEFS[e.def].traits.includes('settle') && !e.unfold)) { const on = this.input.mode === 'settle', b = el('button', 'btn main settle', !on ? 'Déplier' : touch ? 'Annuler' : 'Choisis la place…'); if (!touch) b.append(el('u', '', on ? 'Échap' : 'D')); b.title = 'Ouvrir ici une nouvelle base'; b.setAttribute('aria-pressed', String(on)); b.addEventListener('click', () => this.input.settling()); kids.push(b) }
      const acts = el('div', 'acts'), add = (text: string, k: string, f: () => void) => { const b = el('button', 'btn', text); if (k) b.append(el('u', '', k)); b.addEventListener('click', f); acts.append(b) }
      if (d.kind === 'unit') { if (l.some(e => DEFS[e.def].weapon)) add('Avancer', 'A', () => this.input.press('a')); add('Stop', 'S', () => this.input.press('s')); add('Tenir', 'H', () => this.input.press('h')); if (l.some(e => DEFS[e.def].traits.includes('siege'))) add('Ancrer', 'D', () => this.input.press('d')); add('Groupe +', '', () => { for (let n = 1; n < 10; n++) if (!this.input.groups.get(n)?.size) { this.input.setGroup(n); break } }) }
      else { const id = l[0].id; add('Réparer', '', () => this.input.order({ kind: 'repair', building: id })); add('Vendre', '', () => this.input.order({ kind: 'sell', building: id })); if (DEFS.some(q => q.from === d.id)) kids.push(el('small', 'txt', touch ? 'Touche le sol pour fixer le ralliement.' : 'Clic droit sur le sol : point de ralliement.')) }
      kids.push(acts)
    }
    box.replaceChildren(...kids)
  }
  private drawGroups() { this.input.muster(); const bases = this.input.bases(), many = bases.length > 1 ? bases : [], g = [...this.input.groups].filter(q => q[1].size).sort((a, b) => a[0] - b[0]), key = `${many.map(e => e.id)}|${g.map(q => `${q[0]}:${q[1].size}`).join()}`; if (key === this.groupKey) return; this.groupKey = key; $('groups').replaceChildren(...many.map((e, i) => { const b = el('button', 'base'); b.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3 2 12h3v8h5v-5h4v5h5v-8h3z"/></svg>'; b.append(el('small', '', String(i + 1))); b.title = `Aller voir : ${DEFS[e.def].name} (touche N)`; b.setAttribute('aria-label', `Aller voir la base ${i + 1}`); b.addEventListener('click', () => this.input.home(i)); return b }), ...g.map(([n, m]) => { const b = el('button', '', String(n)); b.append(el('small', '', `×${m.size}`)); b.title = `Groupe ${n}`; b.addEventListener('click', () => this.input.callGroup(n)); return b })) }

  // Words
  /** A unit answers. Chosen again and again, it loses patience, one line after the other. */
  bark(kind: 'select' | 'order' | 'attack', def: string) {
    const t = performance.now(), b = BARKS[def]; if (!b) return; const same = kind === 'select' && this.poked.def === def && t - this.poked.t < 4000
    if (kind === 'select') this.poked = { def, t, n: same ? this.poked.n + 1 : 1 }; else this.poked.n = 0
    const cross = this.poked.n > 4 && kind === 'select', l = cross ? b.annoyed : b[kind]; if (!l?.length || t - this.barkT < (cross ? 1500 : 1900)) return
    if (this.barkT < 0 || !this.warmed.has(def)) { this.warmed.add(def); for (const w of [...b.select, ...b.order, ...b.attack]) this.sound.warm(def, w) }
    this.barkT = t; this.quote = cross ? l[this.cross++ % l.length] : this.other(l); this.quoteT = 5; this.selKey = ''; this.sound.bark(def, this.quote)
  }
  private advised = new Set<string>(); private poked = { def: '', t: 0, n: 0 }; private cross = 0; private warmed = new Set<string>()
  /** One of the lines, but not the one just heard. */
  private other(l: string[]) { const rest = l.filter(q => q !== this.quote && q !== this.heard); return (this.heard = pick(rest.length ? rest : l)) } private heard = ''
  /** A line of the story is on screen. */
  get speaking() { return !!this.line }
  feed(text: string, bad = false) { if (this.tutor.busy && !bad) return; const f = $('feed'), d = el('div', bad ? 'bad' : '', text); f.append(d); while (f.children.length > 3) f.firstChild!.remove(); setTimeout(() => d.remove(), 5200) }
  notice(kind: string, force = false) { const t = performance.now(), l = NOTICES[kind]; if (!l || t - (this.told.get(kind) ?? -1e9) < (force ? 2500 : 14000)) return; this.told.set(kind, t); const text = kind === 'blocked' ? l[this.input.placing && this.near() ? 0 : 1] ?? l[0] : pick(l); this.feed(text, BAD.includes(kind)); if (SPOKEN.has(kind) || t - this.newsT > 25000) { this.newsT = t; this.sound.bark('saumure', text) } }
  private newsT = -1e9
  private near() { const p = this.input.placing!, d = DEFS[p.def]; for (const e of this.s!.sim.entities.values()) { const b = DEFS[e.def]; if (b.kind === 'building' && e.army === this.view.me && Math.abs(e.x / FP / CELL - p.cx - d.w! / 2) < (b.w! + d.w!) / 2 + RULES.buildReach && Math.abs(e.y / FP / CELL - p.cy - d.h! / 2) < (b.h! + d.h!) / 2 + RULES.buildReach) return true } return false }
  alert(x: number, y: number, ping = true) { this.alertAt = { x, y }; if (ping) this.pings.push({ x, y, t: 0 }) }
  /** Queues lines. One marked `first` cuts off the speaker and drops what was waiting. */
  say(l: (Line & { first?: boolean })[]) { const cut = l.findIndex(q => q.first); if (cut >= 0) { this.lines = []; this.line = null; l = l.slice(cut) } this.lines.push(...l) }
  private talk(l: Line | null, hint = false) {
    const t = $('talk'); t.hidden = !l; if (!l) return; const c = speaker(l.who); t.classList.toggle('enemy', c.faction === 'Varangue'); t.style.animation = 'none'; void t.offsetWidth; t.style.animation = ''; const kids: HTMLElement[] = [face(l.who, 'face', l.mood), el('h3', '', c.name), el('p', '', l.text)]
    if (hint) { const x = el('button', '', '✕'); x.dataset.off = '1'; x.title = 'Ne plus me conseiller'; x.setAttribute('aria-label', 'Ne plus me conseiller'); kids.push(x) } t.replaceChildren(...kids)
  }
  private words(dt: number) {
    if (this.line) { this.line.left -= dt; if (this.line.left <= 0) { this.line = null; this.hint = ''; if (!this.lines.length) this.talk(null) } }
    if (!this.line && this.lines.length && !this.tutor.busy) { const l = this.lines.shift()!; this.line = { l, left: Math.max(2 + l.text.length * 0.045, voiceTime(l.who, l.text) + 0.7) }; this.sound.say(l.who, l.text); this.hint = ''; this.talk(l) }
    if ((this.quoteT -= dt) < 0 && this.quote) { this.quote = ''; this.selKey = '' }
  }
  /** The contextual hint that fits right now, each at most once a game. */
  private due(dt: number): When | null {
    const s = this.s!, me = this.view.me, p = s.sim.players[me], m = s.setup.mission, told = (w: When) => this.tips.has(w), builds = this.cells.size > 0, base = this.has('nef') || this.has('comptoir'), hungry = builds && base && p.salt > 1500 && !Object.values(p.queues).some(q => q.length)
    this.rich = hungry ? this.rich + dt : 0; this.idle = this.did.has('order') ? 0 : this.idle + dt; this.did.delete('order'); let armed = 0, far: { x: number; y: number } | null = null
    const own: Entity[] = []; for (const e of s.sim.entities.values()) if (e.army === me && DEFS[e.def].kind === 'unit') { own.push(e); if (DEFS[e.def].weapon) armed++ }
    if (!told('attaque') && this.alertAt && s.sim.tick - this.hurt < 60 && !this.onScreen(this.alertAt)) return 'attaque'
    if (!told('racleusePerdue') && this.did.has('racleusePerdue') && !this.has('racleuse')) return 'racleusePerdue'
    if (!told('energieBasse') && builds && p.used > p.made) return 'energieBasse'
    if (!told('deplier') && this.has('arche') && !this.has('comptoir') && !this.did.has('settle')) return 'deplier'
    if (!told('champ') && builds && this.spreads() && !this.has('comptoir') && !this.has('arche')) { const f = homeField(s.sim, me); if (f && rest(s.sim, f) < 0.5) return 'champ' }
    if (!told('premierPhare')) { const { map } = s.sim; map.relics.forEach((r, i) => { if (s.sim.relicOwner[i] < 0 && s.sim.fog[me][r.y * map.w + r.x] === 2) far = r }); if (far) return 'premierPhare' }
    if (!told('peuDeSel') && builds && p.salt < 120 && this.has('dortoir')) return 'peuDeSel'; if (!told('selEnAttente') && this.rich > 25) return 'selEnAttente'
    if (!told('armeePrete') && !m && armed >= 14) return 'armeePrete'; if (!told('inactif') && this.idle > 75 && base) return 'inactif'
    return null
  }
  private hurt = -999; private farOff = -1e9
  /** A quiet moment: nothing said, nobody shooting for a while, no attack on us. */
  private chatter(dt: number) {
    const s = this.s!; this.chat -= dt; this.calm = this.shots ? 0 : this.calm + dt; this.shots = false
    if (s.setup.mission || s.over || this.chat > 0 || this.calm < 18 || this.line || this.lines.length || this.hint || !this.banter.length) return
    this.chat = 160 + Math.random() * 80; this.taunt = Math.max(this.taunt, 45); this.say(this.banter.shift()!)
  }
  private shots = false
  private onScreen(q: { x: number; y: number }) { const c = this.input.cam, { w, h } = this.input.size; return Math.abs(q.x - c.x) < w / 2 / c.zoom && Math.abs(q.y * K - c.y) < h / 2 / c.zoom }
  private advise(dt: number) {
    if (this.tutor.teaching) { if (this.hint && !this.line) this.talk(null); this.hint = ''; this.tipOn = null; return } // one voice at a time
    this.chatter(dt)
    const s = this.s!, m = s.setup.mission, p = s.sim.players[this.view.me], quiet = () => { if (this.hint && !this.line) this.talk(null); this.hint = '' }
    if (!m && !s.over && (this.taunt -= dt) < 0 && !this.line) { this.taunt = 130 + Math.random() * 90; const o = SKIRMISH[s.setup.level]; if (!this.taunts.length) this.taunts = shuffle(o.taunts); this.say([{ who: o.who, text: this.taunts.shift()! }]); return }
    if (!this.guide || s.over) { quiet(); return }
    if (this.tipOn) { if (!this.line) this.tipOn.left -= dt; if (this.tipOn.left <= 0 || (this.tipOn.when === 'energieBasse' && p.used <= p.made) || (this.tipOn.when === 'deplier' && this.did.has('settle'))) this.tipOn = null }
    const w = this.tipOn ? null : this.due(dt); if (w) { this.tips.set(w, 1); this.tipOn = { when: w, left: 11 }; this.hintOff = 0 }
    if (!this.tipOn) { quiet(); return }
    const on = this.tipOn.when, text = on === 'champ' || on === 'deplier' ? wording(TEXTS[on], touch ? 'finger' : 't') : HINTS.find(h => h.when === on)?.text ?? ''; this.hintOff -= dt; if (!text || this.line || (text === this.hint && (!$('talk').hidden || this.hintOff > 0))) return; this.hint = text; this.talk({ who: 'saumure', text }, true); if (!this.advised.has(text)) { this.advised.add(text); this.sound.bark('saumure', text) }
  }
  /** This game knows the Arche: a field without a base is worth showing. */
  private spreads() { return this.s!.allows('arche') || this.has('arche') }
  private free: Field[] = []; private freeT = 0; private follow = false
  /** Where the first unfinished goal of a mission is, in px, or null when it has no place. */
  goalAt(): { x: number; y: number } | null {
    if (this.tutor.busy) return null
    const run = this.s?.run, m = this.s?.setup.mission; if (!run || !m || this.s!.over) return null; const i = m.goals.findIndex((g, k) => !g.optional && !run.progress[k].done && !shut(run.progress[k])), g = m.goals[i]?.goal; if (!g) return null
    if (g.kind === 'reach') return { x: (g.x + 0.5) * CELL, y: (g.y + 0.5) * CELL }
    if (g.kind === 'destroy' && g.def) for (const e of this.s!.sim.entities.values()) if (e.army === 1 && DEFS[e.def].id === g.def) return { x: e.x / FP, y: e.y / FP }
    if (g.kind === 'relics') { const r = this.s!.sim.map.relics.find((_, k) => this.s!.sim.relicOwner[k] !== 0); if (r) return { x: (r.x + 0.5) * CELL, y: (r.y + 0.5) * CELL } }
    return null
  }
  /** Lets the player see his own troops when they stand under the list of goals. */
  private veil() {
    const box = $('goals'); if (box.hidden || !this.s) return; const f = this.input.canvas.getBoundingClientRect(), b = box.getBoundingClientRect(), a = this.input.ground({ x: b.left - f.left, y: b.top - f.top }), z = this.input.ground({ x: b.right - f.left, y: b.bottom - f.top }); let under = false
    for (const e of this.s.sim.entities.values()) if (e.army === this.view.me && DEFS[e.def].kind === 'unit') { const x = e.x / FP, y = e.y / FP; if (x > a.x && x < z.x && y > a.y && y < z.y) { under = true; break } }
    box.classList.toggle('thin', under)
  }
  private unfolded = false; private shut = false
  private goals() {
    const box = $('goals'), run = this.s!.run, m = this.s!.setup.mission; box.hidden = !m; if (!m || !run) return
    const rows = m.goals.map((g, i) => { const p = run.progress[i]; return { done: p.done, closed: shut(p), text: spoken(g.text) + (g.optional ? ' (facultatif)' : ''), n: g.goal.kind === 'survive' ? (p.value ? clock(Math.max(0, p.max - p.value)) : '') : p.max > 1 ? `${p.value} / ${p.max}` : '' } }), key = JSON.stringify(rows); if (box.dataset.key === key) return
    box.dataset.key = key; const ul = el('ul'), open = rows.filter(r => !r.done && !r.closed), few = rows.length <= 2, near = few || this.unfolded ? rows : open.slice(0, m.goals.some(g => g.goal.kind === 'reach') && run.mission.either ? 2 : 1)
    for (const r of near.length ? near : rows.slice(-1)) { const li = el('li', r.closed ? 'closed' : r.done ? 'done' : '', `${r.text} `); if (r.closed) li.setAttribute('aria-label', `${r.text} : route abandonnée`); if (r.n && !r.done && !r.closed) li.append(el('b', '', r.n)); ul.append(li) } const head = el('button', 'head', m.title), again = () => { box.dataset.key = ''; this.sound.ui('click'); this.goals() }; head.setAttribute('aria-expanded', String(!this.shut)); head.title = this.shut ? 'Montrer les objectifs' : 'Cacher les objectifs'; head.addEventListener('click', () => { this.shut = !this.shut; again() }); box.classList.toggle('shut', this.shut); box.replaceChildren(head, ...(this.shut ? [] : [ul]))
    if (!few && !this.shut) { const b = el('button', 'fold', this.unfolded ? 'Ne montrer que le prochain' : `Tout voir (${rows.filter(r => r.done).length} sur ${rows.length})`); b.setAttribute('aria-expanded', String(this.unfolded)); b.addEventListener('click', () => { this.unfolded = !this.unfolded; again() }); box.append(b) }
  }

  /** Events of one tick, for notices and the minimap. */
  events(list: Session['sim']['events']) {
    const me = this.view.me
    for (const e of list) {
      if (e.kind === 'shot') { this.shots = true; continue }
      if (e.kind === 'boarded') { this.notice(e.army === me ? 'boarded' : 'boardedlost', true); continue }
      if (e.kind === 'relic') { if (e.army === me) this.notice('relic', true); else if (e.army >= 0) this.notice('reliclost'); continue }
      const d = DEFS[e.def]; if (e.kind === 'death' && d?.kind === 'building' && e.army >= 0 && !this.s!.over) { const l = [...this.s!.sim.entities.values()].filter(q => q.army === e.army && q.id !== e.id); if (!l.some(q => DEFS[q.def].kind === 'building') && l.some(q => q.def === D.arche)) this.notice(e.army === me ? 'lastarche' : 'foearche', true) }
      if (e.army !== me) continue
      if (e.kind === 'underattack') { const home = this.close(e.x, e.y); if (home) this.hurt = this.s!.sim.tick; const far = !home && !d?.traits.includes('harvest')
        if (!far) this.notice(home ? 'underattack' : 'harvesterhit'); else if (!this.onScreen(e) && performance.now() - this.farOff > 45000) { this.farOff = performance.now(); this.notice('troopshit') } // no need to tell what is under the eyes
        this.alert(e.x, e.y) }
      else if (e.kind === 'bounty') { if (e.amount >= 60) this.notice('bounty') }
      else if (e.kind === 'promoted') { if (e.amount > 1) this.notice('promoted') }
      else if (e.kind === 'death') { if (d.kind === 'building') { this.notice('buildinglost', true); this.alert(e.x, e.y) } else { this.notice('unitlost'); if (d.id === 'racleuse') this.did.add('racleusePerdue') } }
      else if (e.kind === 'nosite') this.notice('nosite', true)
      else if (e.kind === 'unfold') { this.notice('unfold', true); this.follow = this.view.selected.has(e.id) }
      else if (e.kind === 'built') { this.alert(e.x, e.y, false); if (d.id === 'comptoir') { this.notice('comptoir', true); this.freeT = 0; if (this.follow && !this.input.list().length) this.input.select([e.id]); this.follow = false } }
      else if (e.kind === 'trained' || e.kind === 'loot' || e.kind === 'lowpower' || e.kind === 'nomoney' || e.kind === 'rejeu') this.notice(e.kind)
    }
  }
  /** Within a dozen cells of one of our buildings. */
  private close(x: number, y: number) { for (const e of this.s!.sim.entities.values()) if (e.army === this.view.me && DEFS[e.def].kind === 'building' && Math.hypot(e.x / FP - x, e.y / FP - y) < 12 * CELL) return true; return false }
  /** The ground of the minimap, scaled once. The real picture may come a little after the map. */
  private base: HTMLCanvasElement | null = null; private baseT = 0; private shade: ImageData | null = null
  private paint(small: HTMLCanvasElement, W: number, H: number) { const c = (this.base ??= document.createElement('canvas')); c.width = W; c.height = H; const g = c.getContext('2d')!; g.imageSmoothingQuality = 'high'; g.drawImage(small, 0, 0, W, H); g.fillStyle = 'rgba(18,9,20,.25)'; g.fillRect(0, 0, W, H); this.baseT = 3 }
  private minimap(dt: number) {
    const { sim } = this.s!, g = this.mg, W = this.map.width, H = this.map.height, k = W / this.view.width, m = sim.map, me = this.view.me, small = this.view.ground?.small, reveal = this.view.fog!.reveal, u = W / Math.max(170, this.mapW || 300) // canvas px in one px of the page: on a large map a man is smaller than that, so marks have a least size
    if (small && ((this.baseT -= dt) <= 0 || !this.base)) this.paint(small, W, H); if (this.base) g.drawImage(this.base, 0, 0)
    g.fillStyle = '#a8f0ea'; const cw = Math.max(1.7 * u, CELL * k), ch = Math.max(1.4 * u, CELL * K * k); m.salt.forEach((q, i) => { if (sim.saltLeft[i] > 0) g.fillRect((q.x + 0.5) * CELL * k - cw / 2, (q.y + 0.5) * CELL * K * k - ch / 2, cw, ch) })
    if (!reveal) { const f = this.fogCanvas.getContext('2d')!, img = (this.shade ??= f.createImageData(m.w, m.h)), px = new Uint32Array(img.data.buffer), fog = sim.fog[me]; for (let i = 0; i < px.length; i++) px[i] = fog[i] === 2 ? 0x0012080e : fog[i] ? 0x7612080e : 0xfa12080e; f.putImageData(img, 0, 0); g.imageSmoothingEnabled = true; g.drawImage(this.fogCanvas, 0, 0, W, H) }
    const gem = (x: number, y: number, r: number, fill: string) => { g.beginPath(); g.moveTo(x, y - r * 1.3); g.lineTo(x + r, y); g.lineTo(x, y + r * 1.3); g.lineTo(x - r, y); g.closePath(); g.lineWidth = 1.4 * u; g.strokeStyle = '#17121a'; g.stroke(); g.fillStyle = fill; g.fill() }
    if ((this.freeT -= dt) <= 0) { this.freeT = 1; this.free = this.spreads() ? unclaimed(sim, me) : []; this.input.marks.free = this.free }
    g.setLineDash([2.5 * u, 2 * u]); g.lineWidth = 1.3 * u; g.strokeStyle = 'rgba(200,255,250,.85)'; for (const f of this.free) { const r = Math.max(5.5 * u, (f.r + 1.5) * CELL * k); g.beginPath(); g.ellipse(f.x * CELL * k, f.y * CELL * K * k, r, r * K, 0, 0, 7); g.stroke() } g.setLineDash([]) // a field to take
    m.relics.forEach((r, i) => { if (!reveal && !sim.fog[me][r.y * m.w + r.x]) return; const o = sim.relicOwner[i]; gem((r.x + 0.5) * CELL * k, (r.y + 0.5) * CELL * K * k, 4 * u, o === 0 ? '#ff5648' : o === 1 ? '#45e6dc' : '#ffe9bd') })
    const block = (d: Def, army: number, x: number, y: number, a: number) => { g.globalAlpha = a; const house = d.kind === 'building', r = (d.radius > 30 ? 3.8 : 2.6) * u, w = house ? Math.max(5 * u, d.w! * CELL * k) : r, h = house ? Math.max(4 * u, d.h! * CELL * K * k) : r, o = 0.6 * u; g.fillStyle = '#17121a'; g.fillRect(x * k - w / 2 - o, y * K * k - h / 2 - o, w + 2 * o, h + 2 * o); g.fillStyle = army === 0 ? '#ff6a5a' : army === 1 ? '#58f0e6' : '#d8c8a8'; g.fillRect(x * k - w / 2, y * K * k - h / 2, w, h); g.globalAlpha = 1 }
    if (!reveal) for (const q of sim.ghosts(me)) block(DEFS[q.def], q.army, q.x / FP, q.y / FP, 0.55)
    for (const pass of ['building', 'unit']) for (const e of sim.entities.values()) if (DEFS[e.def].kind === pass && (e.army === me || reveal || sim.sees(me, e.id))) block(DEFS[e.def], e.army, e.x / FP, e.y / FP, 1)
    for (const e of this.input.bases()) { const w = Math.max(6 * u, DEFS[e.def].w! * CELL * k) + 3 * u, h = Math.max(5 * u, DEFS[e.def].h! * CELL * K * k) + 3 * u; g.strokeStyle = '#ffe9bd'; g.lineWidth = 1.2 * u; g.strokeRect((e.x / FP) * k - w / 2, (e.y / FP) * K * k - h / 2, w, h) } // home, found at a glance
    this.pings = this.pings.filter(p => (p.t += dt) < 3); for (const p of this.pings) { g.strokeStyle = `rgba(255,90,70,${1 - (p.t % 1)})`; g.lineWidth = 2.4 * u; g.beginPath(); g.arc(p.x * k, p.y * K * k, (3 + (p.t % 1) * 18) * u, 0, 7); g.stroke() }
    const o = this.goalAt(); if (o) { const q = (performance.now() / 900) % 1; g.strokeStyle = `rgba(255,216,130,${1 - q})`; g.lineWidth = 2 * u; g.beginPath(); g.arc(o.x * k, o.y * K * k, (4 + q * 14) * u, 0, 7); g.stroke(); g.fillStyle = '#ffd882'; g.beginPath(); g.arc(o.x * k, o.y * K * k, 3.7 * u, 0, 7); g.fill() }
  }
  /** With each picture: what must stick to the camera. The frame of the minimap is moved, never repainted. */
  draw(dt: number) {
    if (!this.s) return; this.tutor.draw(dt); const c = this.input.cam, { w, h } = this.input.size, k = this.mapW / this.view.width, W = Math.round((w / c.zoom) * k), H = Math.round((h / c.zoom) * k), f = this.eye; if (!k) return
    f.style.translate = `${((c.x - w / 2 / c.zoom) * k).toFixed(1)}px ${((c.y - h / 2 / c.zoom) * k).toFixed(1)}px`; const key = `${W}|${H}`; if (f.dataset.size !== key) { f.dataset.size = key; f.style.width = `${W}px`; f.style.height = `${H}px` }
  }
  private eye = el('div', 'eye'); private mapW = 0
  update(dt: number) {
    if (!this.s) return; this.words(dt); this.tutor.update(dt); this.hoverTip(dt); if ((this.mapT += dt) > 0.09) { this.minimap(this.mapT); this.mapT = 0 }
    if ((this.slowT += dt) > 0.15) { this.bar(); this.selection(); this.goals(); this.veil(); this.advise(this.slowT); this.slowT = 0 }
  }
}
