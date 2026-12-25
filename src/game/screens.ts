import { MAPS } from '../sim/maps.ts'
import type { AILevel, Line, MapData, Mission } from '../sim/types.ts'
import { INTRO, SKIRMISH, TIPS } from '../story/intro.ts'
import { MISSIONS } from '../story/missions.ts'
import { forget } from '../story/run.ts'
import { clock, el, face, portrait, speaker, $ } from './hud.ts'
import type { Session, Setup } from './session.ts'

export interface Options { master: number; music: number; sfx: number; edge: boolean; guide: boolean; speed: number; fps: boolean }
export interface Save { done: string[]; taught?: boolean; options: Options }
const KEY = 'masque-de-sel', FIRST: Options = { master: 0.8, music: 0.7, sfx: 0.8, edge: true, guide: true, speed: 1, fps: false }
export function load(): Save { let s: Partial<Save> = {}; try { s = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Save> } catch { /* private window or damaged save */ } return { done: s.done ?? [], taught: s.taught, options: { ...FIRST, ...s.options } } }
export function store(s: Save) { try { localStorage.setItem(KEY, JSON.stringify(s)) } catch { /* private window: play without saving */ } }

export interface Host { save: Save; start: (s: Setup) => void; title: () => void; resume: () => void; restart: () => void; click: () => void; apply: () => void; music: (m: 'titre' | 'briefing' | 'calme' | 'victoire' | 'defaite') => void }
const LEVELS: { id: AILevel; name: string; text: string }[] = [{ id: 'mousse', name: 'Mousse', text: 'Un ennemi lent et distrait. Parfait pour découvrir.' }, { id: 'corsaire', name: 'Corsaire', text: 'Une vraie partie : il explore, s’étend et attaque.' }, { id: 'amiral', name: 'Amirale', text: 'Elle ne pardonne rien et ne dort jamais.' }]
const KEYS: [string, string][] = [['Clic gauche', 'Choisir. Glisser pour entourer des troupes'], ['Double clic', 'Toutes les troupes du même type'], ['Clic droit', 'Avancer en combattant, attaquer, récolter, piller, prendre un phare'], ['Double clic droit', 'Repli : partir sans se battre (ou Alt + clic droit)'], ['Maj + clic', 'Ajouter à la sélection'], ['A puis clic', 'Avancer en combattant, comme le clic droit'], ['S, H, D', 'Stop, tenir la position, ancrer la Bombarde'], ['Ctrl + 1 à 9', 'Former un groupe. 1 à 9 pour le rappeler, deux fois pour aller le voir'], ['Ctrl + A', 'Toute l’armée'], ['R, V', 'Réparer, vendre un bâtiment'], ['Espace', 'Aller à la dernière alerte'], ['N', 'Revenir à la base'], ['Molette', 'Zoom. Clic du milieu pour déplacer la carte'], ['Flèches, bords', 'Déplacer la carte'], ['Clic droit (barre)', 'Annuler une construction'], ['Maj + clic (barre)', 'Former une troupe en boucle'], ['Clic droit sur une épave fumante', 'Abordage : un homme à pied prend le char'], ['Échap', 'Menu et pause']]

/** Pages over the field: title, skirmish, campaign, briefing, pause and the end. */
export class Screens {
  private root = $('screen'); private stop: (() => void) | null = null; private back: (() => void) | null = null; readonly host: Host
  constructor(host: Host) { this.host = host; addEventListener('keydown', e => { if (e.key === 'Escape' && this.back) { e.stopImmediatePropagation(); e.preventDefault(); this.back() } }, true) }
  get open() { return this.root.childElementCount > 0 }
  close() { this.stop?.(); this.stop = this.back = null; this.root.replaceChildren(); this.root.className = '' }
  private show(node: HTMLElement, veil = false, back: (() => void) | null = null) { this.close(); this.back = back; if (veil) this.root.className = 'veil'; this.root.append(node); node.querySelector<HTMLElement>('.main')?.focus({ preventScroll: true }) }
  private btn(text: string, f: () => void, cls = '', small = '') { const b = el('button', `btn ${cls}`, text); if (small) b.append(el('small', '', small)); b.addEventListener('click', () => { this.host.click(); f() }); return b }
  private page(title: string, ...kids: HTMLElement[]) { const p = el('section', 'page'); p.append(el('h2', '', title), ...kids); return p }

  title() {
    const { done } = this.host.save, next = MISSIONS.find(m => !done.includes(m.id)), t = el('section', 'title'), h = el('header'), words = el('div'), menu = el('nav', 'menu')
    words.append(el('h1', '', 'Le Masque de sel'), el('p', '', 'La mer est partie. Ses pirates sont restés, et ils attendent un signe de toi.')); h.append(el('div', 'emblem'), words)
    if (next) menu.append(this.btn(done.length ? 'Continuer l’histoire' : 'Commencer l’histoire', () => (done.length ? this.briefing(next) : this.intro(next)), 'main', done.length ? next.title : 'La Passeuse est morte. Mets son Masque.'))
    if (done.length || !next) menu.append(this.btn('Choisir une mission', () => this.campaign(), next ? '' : 'main'))
    menu.append(this.btn('Escarmouche', () => this.skirmish(), '', 'Une base contre une autre'), this.btn('Commandes', () => this.keys(() => this.title())), this.btn('Réglages', () => this.options(() => this.title()))); t.append(h, menu); this.show(t); this.host.music('titre')
  }
  loading() { const b = el('div'); b.id = 'load'; b.append(el('div', 'emblem'), el('p', '', TIPS[Math.floor(Math.random() * TIPS.length)])); this.show(b); this.root.className = 'dark' }
  campaign() {
    const list = el('div', 'choices'), { done } = this.host.save
    MISSIONS.forEach((m, i) => { const b = el('button', 'choice'); b.append(el('i', '', `Mission ${i + 1}${done.includes(m.id) ? ', accomplie' : ''}`), el('b', '', m.title), el('span', '', m.place)); b.disabled = i > 0 && !done.includes(MISSIONS[i - 1].id) && !done.includes(m.id); b.addEventListener('click', () => { this.host.click(); this.briefing(m) }); list.append(b) })
    const foot = el('div', 'foot'); foot.append(this.btn('Retour', () => this.title(), 'left')); this.show(this.page('La campagne', list, foot), true, () => this.title())
  }
  skirmish() {
    let level: AILevel = 'mousse', map = MAPS.estran ? 'estran' : Object.keys(MAPS)[0]; const lv = el('div', 'choices'), mp = el('div', 'choices'), mark = (box: HTMLElement, on: HTMLElement) => box.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b === on)))
    for (const l of LEVELS) { const b = el('button', 'choice'); b.append(el('b', '', l.name), el('i', '', SKIRMISH[l.id].name), el('span', '', l.text)); b.dataset.level = l.id; b.addEventListener('click', () => { level = l.id; mark(lv, b); this.host.click() }); lv.append(b); if (l.id === level) mark(lv, b) }
    for (const m of Object.values(MAPS)) { const b = el('button', 'choice'); b.append(chart(m), el('b', '', m.name), el('span', '', `${m.relics.length} vieux phares, ${m.wrecks.length} épaves à piller`)); b.dataset.map = m.id; b.addEventListener('click', () => { map = m.id; mark(mp, b); this.host.click() }); mp.append(b); if (m.id === map) mark(mp, b) }
    const foot = el('div', 'foot'); foot.append(this.btn('Retour', () => this.title(), 'left'), this.btn('Au combat', () => this.host.start({ map, level }), 'main')); this.show(this.page('Escarmouche', el('h3', '', 'L’adversaire'), lv, el('h3', '', 'Le champ de bataille'), mp, foot), true, () => this.title())
  }
  /** Opening cards before the first mission: one sentence at a time over a slow picture. */
  intro(m: Mission) {
    let i = -1, timer: ReturnType<typeof setTimeout> | undefined; const box = el('section', 'intro'), text = el('p'), foot = el('div', 'foot'); let pic: HTMLElement = el('span', 'face')
    const turn = () => { clearTimeout(timer); if (++i >= INTRO.length) { this.briefing(m); return } const c = INTRO[i], f = face(c.image); pic.replaceWith(f); pic = f; const t = el('p', '', c.text); box.querySelector('p')!.replaceWith(t); timer = setTimeout(turn, c.seconds * 1000) }
    foot.append(this.btn('Passer', () => this.briefing(m), 'left'), this.btn('Suite', turn, 'main')); box.append(pic, text, foot); box.addEventListener('click', e => { if (!(e.target as HTMLElement).closest('button')) turn() }); this.host.music('briefing'); this.show(box); this.stop = () => clearTimeout(timer); turn()
  }
  briefing(m: Mission) { this.host.music('briefing'); this.dialogue(m, m.briefing, () => this.orders(m)) }
  private orders(m: Mission) {
    const ul = el('ul', 'orders'); for (const g of m.goals) ul.append(el('li', '', g.text + (g.optional ? ' (facultatif)' : ''))); const foot = el('div', 'foot'); foot.append(this.btn('Réécouter', () => this.briefing(m), 'left'), this.btn('Au combat', () => this.host.start({ map: m.map, level: 'mousse', mission: m }), 'main'))
    this.show(this.page(m.title, el('p', '', m.place), el('h3', '', 'Tes ordres'), ul, foot), true)
  }
  /** One speaker at a time, large; a click finishes the sentence, then turns the page. */
  private dialogue(m: Mission, lines: Line[], then: () => void) {
    let i = -1, timer: ReturnType<typeof setInterval> | undefined, full = true, pic: HTMLElement = el('span', 'face big'); const box = el('section', 'brief'), say = el('div', 'say'), place = el('div', 'place'), name = el('div', 'name'), role = el('div', 'role'), line = el('p', 'line'), foot = el('div', 'foot'); place.append(m.place, el('b', '', m.title))
    const end = () => { clearInterval(timer); full = true; line.textContent = lines[i].text }
    const turn = () => {
      if (!full) { end(); return } if (++i >= lines.length) { then(); return }
      const l = lines[i], c = speaker(l.who); if (i === 0 || portrait(lines[i - 1].who, lines[i - 1].mood) !== portrait(l.who, l.mood)) { const f = face(l.who, 'face big', l.mood); pic.replaceWith(f); pic = f }
      box.classList.toggle('enemy', c.faction === 'Varangue'); name.textContent = c.name; role.textContent = c.title; full = false; let n = 0; const rest = el('s')
      const type = () => { n += 2; if (n >= l.text.length) { end(); return } rest.textContent = l.text.slice(n); line.replaceChildren(l.text.slice(0, n), rest) }; type(); clearInterval(timer); timer = setInterval(type, 28)
    }
    foot.append(this.btn('Passer', then, 'left'), this.btn('Suite', turn, 'main')); say.append(place, name, role, line); box.append(pic, say, foot); box.addEventListener('click', e => { if (!(e.target as HTMLElement).closest('button')) turn() }); this.show(box); this.stop = () => clearInterval(timer); turn()
  }
  pause(s: Session) {
    const nav = el('nav', 'menu'), back = () => this.host.resume(); nav.append(this.btn('Reprendre', back, 'main'), this.btn('Commandes', () => this.keys(() => this.pause(s))), this.btn('Réglages', () => this.options(() => this.pause(s))), this.btn('Recommencer', () => this.host.restart()), this.btn('Quitter la partie', () => this.host.title())); this.show(this.page('Pause', el('p', '', `${s.setup.mission?.title ?? s.sim.map.name}, ${clock(s.seconds)}`), nav), true, back)
  }
  keys(back: () => void) { const dl = el('dl', 'keys'); for (const [k, t] of KEYS) { const d = el('div'); d.append(el('dt', '', k), el('dd', '', t)); dl.append(d) } const foot = el('div', 'foot'); foot.append(this.btn('Retour', back, 'main')); this.show(this.page('Commandes', dl, foot), true, back) }
  options(back: () => void) {
    const o = this.host.save.options, set = el('div', 'set'), row = (name: string, i: HTMLInputElement, f: () => void) => { const l = el('label', '', name); l.append(i); i.addEventListener('input', () => { f(); store(this.host.save); this.host.apply() }); set.append(l) }
    const slide = (name: string, k: 'master' | 'music' | 'sfx' | 'speed', min: number, max: number) => { const i = el('input'), out = el('output', '', k === 'speed' ? `× ${o[k].toFixed(2).replace('.', ',')}` : `${Math.round(o[k] * 100)} %`); i.type = 'range'; i.min = String(min); i.max = String(max); i.step = '0.05'; i.value = String(o[k]); row(name, i, () => { o[k] = Number(i.value); out.textContent = k === 'speed' ? `× ${o[k].toFixed(2).replace('.', ',')}` : `${Math.round(o[k] * 100)} %` }); i.after(out) }
    slide('Volume général', 'master', 0, 1); slide('Musique', 'music', 0, 1); slide('Bruits de guerre', 'sfx', 0, 1); slide('Vitesse du jeu', 'speed', 0.6, 1.6)
    for (const [k, name] of [['guide', 'Conseils de Mère Saumure'], ['edge', 'Déplacer la carte aux bords de l’écran'], ['fps', 'Afficher les images par seconde']] as const) { const i = el('input'); i.type = 'checkbox'; i.checked = o[k]; row(name, i, () => { o[k] = i.checked; if (k === 'guide' && i.checked) this.host.save.taught = false }) }
    const { save } = this.host; if (save.done.length && document.body.dataset.screen === 'title') { // two clicks, because it cannot be undone
      let sure = false; const b = this.btn('Effacer la campagne', () => { if (!sure) { sure = true; b.textContent = 'Tout effacer, vraiment ?'; return } save.done = []; save.taught = false; forget(); store(save); this.options(back) }); set.append(b)
    }
    const foot = el('div', 'foot'); if (document.fullscreenEnabled) foot.append(this.btn('Plein écran', () => { void (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()) }, 'left')); foot.append(this.btn('Retour', back, 'main')); this.show(this.page('Réglages', set, foot), true, back)
  }
  end(s: Session) {
    const won = s.over === 'won', m = s.setup.mission, { save } = this.host; this.host.music(won ? 'victoire' : 'defaite'); if (m && won && !save.done.includes(m.id)) { save.done.push(m.id); store(save) }
    const table = () => {
      const t = el('table', 'score'), [a, b] = s.sim.players, [x, y] = s.stats, row = (n: string, p: string | number, q: string | number, c: 'td' | 'th' = 'td') => { const r = el('tr'); for (const v of [n, p, q]) r.append(el(c, '', String(v))); t.append(r) }
      row('', 'Sans-Rive', 'Varangue', 'th'); row('Sel récolté', a.mined.toLocaleString('fr'), b.mined.toLocaleString('fr')); row('Bâtiments élevés', x.built, y.built); row('Troupes formées', x.trained, y.trained); row('Plus grande armée', x.peak, y.peak); row('Butin', a.bounty.toLocaleString('fr'), b.bounty.toLocaleString('fr')); row('Troupes perdues', x.lost, y.lost); row('Bâtiments perdus', x.razed, y.razed)
      const foot = el('div', 'foot'), next = m && won ? MISSIONS[MISSIONS.indexOf(m) + 1] : null; foot.append(this.btn('Menu', () => this.host.title(), 'left'), this.btn('Rejouer', () => this.host.restart(), next ? '' : 'main')); if (next) foot.append(this.btn('Mission suivante', () => this.briefing(next), 'main'))
      const o = m ? null : SKIRMISH[s.setup.level], last = el('div', 'last'); if (o) { const w = el('div'); w.append(el('b', '', o.name), el('p', '', won ? o.victory : o.defeat)); last.append(face(o.who), w) }
      const tale = el('ol', 'tale'), sheet = el('div', 'sheet'); for (const q of s.story.tell(s.sim)) tale.append(el('li', '', q)); sheet.append(tale, t)
      this.show(this.page(won ? 'Victoire' : 'Défaite', last, el('p', '', won ? `La plage est à toi, en ${clock(s.seconds)}.` : `${s.reason ? s.reason + ' ' : ''}Le sel garde tout. Il gardera ça aussi. ${clock(s.seconds)}.`), sheet, foot), true)
    }
    const lines = m ? (won ? m.victory : m.defeat) : []; if (m && lines.length) this.dialogue(m, lines, table); else table()
  }
}
/** A small drawn chart of a map: land, reefs, brine, salt, lighthouses and starts. */
function chart(m: MapData): HTMLCanvasElement {
  const c = document.createElement('canvas'), k = 4; c.width = m.w * k; c.height = m.h * k * 0.766; const g = c.getContext('2d')!, col: Record<string, string> = { '.': '#a98568', ',': '#997660', '#': '#4a363c', '~': '#5c1830' }
  m.terrain.forEach((r, y) => { for (let x = 0; x < m.w; x++) { g.fillStyle = col[r[x]] ?? col['.']; g.fillRect(x * k, y * k * 0.766, k + 1, k) } }); const dot = (x: number, y: number, r: number, f: string) => { g.fillStyle = f; g.beginPath(); g.arc((x + 0.5) * k, (y + 0.5) * k * 0.766, r, 0, 7); g.fill() }
  for (const s of m.salt) dot(s.x, s.y, 3, '#a8f0ea'); for (const r of m.relics) { dot(r.x, r.y, 9, '#17121a'); dot(r.x, r.y, 6, '#ffe9bd') } m.starts.forEach((s, i) => { dot(s.x, s.y, 14, '#17121a'); dot(s.x, s.y, 10, i ? '#45e6dc' : '#ff5648') }); return c
}
