import { spoken } from './names'
import { MAPS } from '../sim/maps.ts'
import type { AILevel, Line, MapData, Mission } from '../sim/types.ts'
import { INTRO, SKIRMISH, TIPS } from '../story/intro.ts'
import { MISSIONS } from '../story/missions.ts'
import { forget, type Card } from '../story/run.ts'
import { dropGame, keptGame } from './kept.ts'
import { clock, el, face, portrait, speaker, $ } from './hud.ts'
import type { Mood } from '../audio/audio.ts'
import { voiceTime } from '../audio/voix.ts'
import type { Session, Setup } from './session.ts'
import { SCHOOL } from './tuto.ts'

export interface Options { master: number; music: number; sfx: number; voice: number; edge: boolean; guide: boolean; tuto: boolean; speed: number; scroll: number; fps: boolean }
/** learned: lessons of the tutorial already learnt. */
export interface Save { done: string[]; learned: string[]; options: Options }
const KEY = 'masque-de-sel', FIRST: Options = { master: 0.8, music: 0.7, sfx: 0.8, voice: 0.8, edge: true, guide: true, tuto: true, speed: 1, scroll: 1, fps: false }
export function load(): Save { let s: Partial<Save> = {}; try { s = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Save> } catch { /* private window or damaged save */ } return { done: s.done ?? [], learned: s.learned ?? [], options: { ...FIRST, ...s.options } } }
export function store(s: Save) { try { localStorage.setItem(KEY, JSON.stringify(s)) } catch { /* private window: play without saving */ } }

export interface Host { save: Save; start: (s: Setup) => void; takeUp: () => void; title: () => void; resume: () => void; restart: () => void; click: () => void; apply: () => void; music: (m: Mood) => void; say: (who: string, text: string) => void; warm: (who: string, text: string) => void }
/** What each level really does, in one line. */
const LEVELS: { id: AILevel; name: string; text: string }[] = [
  { id: 'mousse', name: 'Mousse', text: 'Tu débutes. Dix minutes de paix, puis trois ou quatre soldats qui frappent avant d’entrer.' },
  { id: 'matelot', name: 'Matelot', text: 'Tu connais les boutons. Elle attaque pour de bon, avec préavis.' },
  { id: 'corsaire', name: 'Corsaire', text: 'Tu as déjà joué à ce genre de jeu. Elle s’étend, te pille, et te laisse un reçu.' },
  { id: 'amiral', name: 'Amirale', text: 'Tu aimes souffrir. Elle ne dort jamais : elle a vendu son sommeil.' },
]
const KEYS: [string, string][] = [['Clic gauche', 'Choisir. Glisser : entourer des troupes'], ['Double clic', 'Toutes les troupes du même type'], ['Clic droit', 'Avancer en combattant, attaquer, récolter, piller, prendre un phare'], ['Double clic droit', 'Repli : partir sans se battre (ou Alt + clic droit)'], ['Maj + clic', 'Ajouter à la sélection'], ['A puis clic', 'Avancer en combattant, comme le clic droit'], ['S, H, D', 'Stop, tenir la position, ancrer la Bombarde ou déplier l’Arche'], ['Ctrl + 1 à 9', 'Former un groupe. 1 à 9 pour le rappeler, deux fois pour aller le voir'], ['Ctrl + A', 'Toute l’armée'], ['R, V', 'Réparer, vendre un bâtiment'], ['Espace', 'Aller à la dernière alerte'], ['N', 'Revenir à la base. Encore : la base suivante'], ['Molette', 'Voir de plus près ou de plus loin (pavé tactile : pincer)'], ['Flèches, bords', 'Déplacer la carte'], ['Bouton droit et glisser', 'Déplacer la carte (pavé tactile : deux doigts)'], ['Clic droit (barre)', 'Annuler une construction'], ['Maj + clic (barre)', 'Former une troupe en boucle'], ['Clic droit sur une épave fumante', 'Abordage : un homme à pied prend le char'], ['Échap', 'Menu et pause']]

declare const __SCENES__: string[]
/** The wide paintings that exist (public/scenes), listed when the game is built. */
const SCENES = new Set(typeof __SCENES__ === 'undefined' ? [] : __SCENES__), OPENING = ['mer', 'bonde', 'mechants', 'gentils', 'meurtre', 'masque']
/** The lit windows and the torch of the title painting: x, y, width in % and the length of a flicker. */
const LAMPS = [[46.7, 39, 6, 5.3], [54.6, 37, 7, 6.1], [60.6, 37, 8, 4.7], [66.5, 41.5, 6, 5.9], [67.5, 54, 6, 4.3], [63, 54.5, 5, 6.7], [88.4, 55.5, 15, 1.9]]
/** A wide painting that slowly moves, or nothing when there is none by this name. */
function scene(name = ''): HTMLElement | null { if (!SCENES.has(name)) return null; const d = el('div', 'scene'), i = el('img'); i.src = `scenes/${name}.webp`; i.alt = ''; i.draggable = false; d.append(i); return d }
/** Pages over the field: title, skirmish, campaign, briefing, pause and the end. */
export class Screens {
  private root = $('screen'); private stop: (() => void) | null = null; private back: (() => void) | null = null; readonly host: Host
  constructor(host: Host) { this.host = host; addEventListener('keydown', e => { if (e.key === 'Escape' && this.back) { e.stopImmediatePropagation(); e.preventDefault(); this.back() } }, true) }
  get open() { return this.root.childElementCount > 0 }
  close() { this.stop?.(); this.stop = this.back = null; this.root.replaceChildren(); this.root.className = '' }
  private show(node: HTMLElement, veil = false, back: (() => void) | null = null) { this.close(); this.back = back; this.root.className = veil ? 'veil' : ''; if (veil && document.body.dataset.screen === 'title') this.root.append(scene('titre') ?? this.backdrop()); this.root.append(node); node.querySelector<HTMLElement>('.main')?.focus({ preventScroll: true }) }
  private btn(text: string, f: () => void, cls = '', small = '') { const b = el('button', `btn ${cls}`, text); if (small) b.append(el('small', '', small)); b.addEventListener('click', () => { this.host.click(); f() }); return b }
  private page(title: string, ...kids: HTMLElement[]) { const p = el('section', 'page'); p.append(el('h2', '', title), ...kids); return p }

  private backdrop() { const d = el('div', 'scene'), i = el('img'); i.src = 'portraits/titre.webp'; i.alt = ''; d.append(i); return d }
  /** Sparks that rise in front of the pictures. */
  private embers(n = 22) { const box = el('div', 'embers'); for (let i = 0; i < n; i++) { const e = el('i'); e.style.cssText = `left:${Math.random() * 100}%;--d:${(7 + Math.random() * 9).toFixed(1)}s;--w:${(-Math.random() * 14).toFixed(1)}s;--x:${Math.round(Math.random() * 160 - 80)}px;--s:${(1.5 + Math.random() * 3).toFixed(1)}px`; box.append(e) } return box }
  /** A painted portrait, over the same picture blurred so that it fills the page. */
  private sitter(who: string, mood = '') { const box = el('div', 'sitter'), back = el('img', 'far'); back.src = `portraits/${portrait(who, mood)}.webp`; back.alt = ''; back.addEventListener('error', () => back.remove()); box.append(back, face(who, 'face big', mood)); return box }

  title() {
    const { done, learned } = this.host.save, next = MISSIONS.find(m => !done.includes(m.id)), t = el('section', 'title'), h = el('header'), menu = el('nav', 'menu'), sky = el('div', 'sky'), paint = el('div', 'paint'), pic = el('img'); pic.src = SCENES.has('titre') ? 'scenes/titre.webp' : 'portraits/titre.webp'; pic.alt = ''; paint.append(pic, el('i', 'moon'))
    if (SCENES.has('titre')) for (const [x, y, r, d] of LAMPS) { const g = el('i', 'lamp'); g.style.cssText = `left:${x}%;top:${y}%;width:${r}%;--d:${d}s`; paint.append(g) } sky.append(paint, el('i', 'mist'), el('i', 'mist two'))
    h.append(el('h1', '', 'Le Masque de sel'), el('p', '', 'Ils ont volé la mer. On va la reprendre.'))
    const kept = keptGame(), fresh = !kept && !done.length && learned.length < 6, school = this.btn('Apprendre à jouer', () => this.host.start({ map: SCHOOL.map, level: 'mousse', mission: SCHOOL }), fresh ? 'main' : '', fresh ? 'Première fois ? Commence ici, on te tient la main' : 'La leçon, du premier clic au premier assaut')
    if (kept) menu.append(this.btn('Reprendre la partie', () => this.host.takeUp(), 'main', `${MISSIONS.find(m => m.id === kept.mission)?.title ?? `${MAPS[kept.map]?.name ?? 'Escarmouche'}, ${LEVELS.find(l => l.id === kept.level)?.name}`}, ${clock(kept.tick / 20)}`))
    if (fresh) menu.append(school)
    if (next) menu.append(this.btn(done.length ? 'Continuer l’histoire' : 'Commencer l’histoire', () => (done.length ? this.briefing(next) : this.intro(next)), kept || fresh ? '' : 'main', done.length ? next.title : 'Des gentils, des méchants, et la mer au milieu'))
    if (done.length || !next) menu.append(this.btn('Choisir une mission', () => this.campaign(), next || kept ? '' : 'main'))
    menu.append(this.btn('Escarmouche', () => this.skirmish(), '', 'Ta base contre la leur, sans histoire')); if (!fresh) menu.append(school)
    const small = el('div', 'pair'); small.append(this.btn('Commandes', () => this.keys(() => this.title())), this.btn('Réglages', () => this.options(() => this.title()))); menu.append(small); t.append(sky, this.embers(), h, menu); this.show(t); this.host.music('titre')
  }
  /** Settles when the title can be seen. The pictures of the next pages are then asked for, before the sprites, which weigh ten times more. */
  async painted() {
    const slow = new Promise(r => setTimeout(r, 2500)), pic = this.root.querySelector<HTMLImageElement>('.paint img'); await Promise.race([Promise.all([pic?.decode().catch(() => {}), document.fonts.ready]), slow])
    const { done } = this.host.save, next = MISSIONS.find(m => !done.includes(m.id)), want = [...(done.length ? [] : OPENING), next?.id ?? ''].filter(n => SCENES.has(n)).map(n => `scenes/${n}.webp`); for (const l of next?.briefing ?? []) want.push(`portraits/${portrait(l.who, l.mood ?? '')}.webp`)
    for (const u of new Set(want)) { const i = new Image(); i.fetchPriority = 'high'; i.src = u }
  }
  /** The waiting page. With `text` it also has a bar, which the answer moves from 0 to 1. */
  loading(text = '', name = ''): (f: number) => void {
    const b = el('div'), bar = el('div'), fill = el('i'); b.id = 'load'; bar.id = 'bar'; bar.append(fill); b.append(el('div', 'emblem'), el('p', '', text || TIPS[Math.floor(Math.random() * TIPS.length)]), bar); if (!text) bar.className = 'busy'; const wide = scene(name) ?? scene('titre'); if (wide) b.append(wide); this.show(b); this.root.className = 'dark'
    return f => { bar.className = ''; fill.style.width = `${Math.round(f * 100)}%` }
  }
  /** The kept game cannot be rebuilt: the game was updated since. */
  stale() { const foot = el('div', 'foot'); foot.append(this.btn('D’accord', () => this.title(), 'main')); this.show(this.page('Partie perdue', el('p', '', 'Le jeu a été mis à jour depuis, et cette partie ne peut plus reprendre. Ta campagne, elle, est intacte.'), foot), true, () => this.title()) }
  campaign() {
    const list = el('div', 'choices'), { done } = this.host.save
    MISSIONS.forEach((m, i) => {
      const b = el('button', 'choice mission'), ok = done.includes(m.id), words = el('span', 'words'); words.append(el('i', '', `Mission ${i + 1}`), el('b', '', m.title), el('span', '', m.place)); const wide = scene(m.id); if (wide) wide.className = 'face'; b.append(wide ?? face(m.briefing[0]?.who ?? 'passeuse'), words); if (ok) b.append(el('em', 'seal', 'Gagnée'))
      b.disabled = i > 0 && !done.includes(MISSIONS[i - 1].id) && !ok; if (b.disabled) b.title = `Gagne d’abord : ${MISSIONS[i - 1].title}`; b.addEventListener('click', () => { this.host.click(); this.briefing(m) }); list.append(b)
    })
    const foot = el('div', 'foot'); foot.append(this.btn('Retour', () => this.title(), 'left')); this.show(this.page('L’histoire', list, foot), true, () => this.title())
  }
  skirmish() {
    let level: AILevel = 'mousse', map = MAPS.estran ? 'estran' : Object.keys(MAPS)[0]; const lv = el('div', 'choices levels'), mp = el('div', 'choices maps'), mark = (box: HTMLElement, on: HTMLElement) => box.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b === on)))
    for (const l of LEVELS) { const b = el('button', 'choice'); const w = el('span', 'words'); w.append(el('b', '', l.name), el('i', '', speaker(SKIRMISH[l.id].who).name), el('span', '', l.text)); b.append(face(SKIRMISH[l.id].who), w); b.dataset.level = l.id; b.addEventListener('click', () => { level = l.id; mark(lv, b); this.host.click() }); lv.append(b); if (l.id === level) mark(lv, b) }
    for (const m of Object.values(MAPS)) if (m !== MAPS[SCHOOL.map]) { const b = el('button', 'choice'); b.append(chart(m), el('b', '', m.name), el('span', '', `${m.relics.length} vieux phares, ${m.wrecks.length} épaves`)); b.dataset.map = m.id; b.addEventListener('click', () => { map = m.id; mark(mp, b); this.host.click() }); mp.append(b); if (m.id === map) mark(mp, b) }
    const foot = el('div', 'foot'); foot.append(this.btn('Retour', () => this.title(), 'left'), this.btn('Au combat', () => this.host.start({ map, level }), 'main')); this.show(this.page('Escarmouche', el('h3', '', 'Contre qui ?'), lv, el('h3', '', 'Où ça ?'), mp, foot), true, () => this.title())
  }
  /** Opening cards before the first mission: one sentence at a time over a slow picture. */
  intro(m: Mission) { this.host.music('briefing'); this.cards(INTRO.map((c, i) => ({ ...c, image: SCENES.has(c.image) ? c.image : SCENES.has(OPENING[i]) ? OPENING[i] : c.image })), () => this.briefing(m)) }
  /** Paintings with one sentence each, for the opening and the end of the story. A card without a painting of its own is shown over `rest`. */
  private cards(list: Card[], then: () => void, rest = '') {
    let i = -1, timer: ReturnType<typeof setTimeout> | undefined; const box = el('section', 'intro'), text = el('p'), foot = el('div', 'foot'); let pic: HTMLElement = el('span', 'face')
    const turn = () => { clearTimeout(timer); if (++i >= list.length) { then(); return } const c = list[i], away = c.image === 'titre' || c.image.startsWith('fond-'), f = (rest && away ? scene(rest) ?? scene(i ? 'gentils' : 'mer') : null) ?? scene(c.image) ?? face(c.image); pic.replaceWith(f); pic = f; const t = el('p', '', c.text); box.querySelector('p')!.replaceWith(t); this.host.say('saumure', c.text); if (list[i + 1]) this.host.warm('saumure', list[i + 1].text); timer = setTimeout(turn, Math.max(c.seconds, voiceTime('saumure', c.text) + 0.9) * 1000) }
    foot.append(this.btn('Passer', then, 'left'), this.btn('Suite', turn, 'main')); box.append(pic, text, foot); box.addEventListener('click', e => { if (!(e.target as HTMLElement).closest('button')) turn() }); this.show(box); this.stop = () => { clearTimeout(timer); this.host.say('', '') }; turn()
  }
  briefing(m: Mission) { this.dialogue(m, m.briefing, () => this.orders(m), true) }
  private orders(m: Mission) {
    const box = el('section', 'brief'), say = el('div', 'say'), place = el('div', 'place'), ul = el('ul', 'orders'), foot = el('div', 'foot'); place.append(m.place, el('b', '', m.title)); for (const g of m.goals) ul.append(el('li', g.optional ? 'extra' : '', spoken(g.text) + (g.optional ? ' (si tu veux)' : '')))
    foot.append(this.btn('Réécouter', () => this.briefing(m), 'left'), this.btn('Au combat', () => this.host.start({ map: m.map, level: 'mousse', mission: m }), 'main')); say.append(place, el('div', 'name', 'Ce que tu dois faire'), ul); const wide = scene(m.id); if (wide) box.append(wide); box.append(this.sitter('passeuse'), this.embers(14), say, foot); this.show(box, false, () => this.title())
  }
  /** One speaker at a time, large; a click finishes the sentence, then turns the page. */
  private dialogue(m: Mission, lines: Line[], then: () => void, brief = false) {
    let i = -1, timer: ReturnType<typeof setInterval> | undefined, full = true, pic: HTMLElement = el('div', 'sitter'); const count = el('div', 'steps'), box = el('section', 'brief'), say = el('div', 'say'), place = el('div', 'place'), name = el('div', 'name'), role = el('div', 'role'), line = el('p', 'line'), foot = el('div', 'foot'); place.append(m.place, el('b', '', m.title))
    const end = () => { clearInterval(timer); full = true; line.textContent = lines[i].text }
    const turn = () => {
      if (!full) { end(); return } if (++i >= lines.length) { then(); return }
      const l = lines[i], c = speaker(l.who); if (i === 0 || portrait(lines[i - 1].who, lines[i - 1].mood) !== portrait(l.who, l.mood)) { const f = this.sitter(l.who, l.mood), old = pic; old.classList.add('gone'); old.after(f); pic = f; setTimeout(() => old.remove(), 600) }
      count.replaceChildren(...lines.map((_, k) => el('i', k < i ? 'past' : k === i ? 'now' : '')))
      const foe = c.faction === 'Varangue'; box.classList.toggle('enemy', foe); if (brief) this.host.music(foe ? 'mechants' : 'briefing'); name.textContent = c.name; role.textContent = c.title; full = false; this.host.say(l.who, l.text); if (lines[i + 1]) this.host.warm(lines[i + 1].who, lines[i + 1].text); let n = 0; const rest = el('s')
      const type = () => { n += 2; if (n >= l.text.length) { end(); return } rest.textContent = l.text.slice(n); line.replaceChildren(l.text.slice(0, n), rest) }; type(); clearInterval(timer); timer = setInterval(type, 28)
    }
    foot.append(this.btn('Passer', then, 'left'), this.btn('Suite', turn, 'main')); say.append(place, name, role, line, count); const wide = scene(m.id); if (wide) box.append(wide); box.append(pic, this.embers(14), say, foot); box.addEventListener('click', e => { if (!(e.target as HTMLElement).closest('button')) turn() }); this.show(box); this.stop = () => { clearInterval(timer); this.host.say('', '') }; turn()
  }
  /** The end of the school. */
  private diploma(won: boolean) {
    const box = el('section', 'brief finale won'), say = el('div', 'say'), foot = el('div', 'foot'), first = MISSIONS.find(m => !this.host.save.done.includes(m.id)) ?? MISSIONS[0]
    say.append(el('h2', '', won ? 'Diplôme de pirate' : 'Presque'), el('p', 'sum', won ? 'Décerné à toi, pour avoir cliqué à gauche, à droite, et presque jamais à côté. La souris a une mention.' : 'Tout le monde a coulé, avec grâce, et les bulles en mesure. On recommence ?'))
    if (won) { const ul = el('ul', 'orders'); for (const t of ['L’énergie, puis l’argent, puis les soldats.', 'Bouton gauche : choisir. Bouton droit : envoyer.', 'Beaucoup de soldats ensemble valent mieux que peu de soldats braves.']) ul.append(el('li', '', t)); say.append(ul) }
    foot.append(this.btn('Menu', () => this.host.title(), 'left'), this.btn('Rejouer la leçon', () => this.host.restart(), won ? '' : 'main')); if (won) foot.append(this.btn('Commencer l’histoire', () => (this.host.save.done.length ? this.briefing(first) : this.intro(first)), 'main')); box.append(this.sitter('saumure'), this.embers(34), say, foot); this.show(box)
  }
  pause(s: Session) {
    const nav = el('nav', 'menu'), back = () => this.host.resume(); const sound = el('div', 'set'); this.slide(sound, 'Musique', 'music', 0, 1); this.slide(sound, 'Bruitages', 'sfx', 0, 1); this.slide(sound, 'Voix', 'voice', 0, 1); nav.append(this.btn('Reprendre', back, 'main'), this.btn('Commandes', () => this.keys(() => this.pause(s))), this.btn('Réglages', () => this.options(() => this.pause(s))), this.btn('Recommencer', () => this.host.restart()), this.btn('Quitter la partie', () => this.host.title(), '', 'Elle est gardée, tu pourras la reprendre')); this.show(this.page('Pause', el('p', '', `${s.setup.mission?.title ?? s.sim.map.name}, ${clock(s.seconds)}`), nav, sound), true, back)
  }
  keys(back: () => void) { const dl = el('dl', 'keys'); for (const [k, t] of KEYS) { const d = el('div'); d.append(el('dt', '', k), el('dd', '', t)); dl.append(d) } const foot = el('div', 'foot'); foot.append(this.btn('Retour', back, 'main')); this.show(this.page('Commandes', dl, foot), true, back) }
  private slide(set: HTMLElement, name: string, k: 'master' | 'music' | 'sfx' | 'voice' | 'speed' | 'scroll', min: number, max: number) {
    const o = this.host.save.options, ratio = k === 'speed' || k === 'scroll', show = () => (ratio ? `× ${o[k].toFixed(2).replace('.', ',')}` : `${Math.round(o[k] * 100)} %`), i = el('input'), out = el('output', '', show()), l = el('label', '', name), fill = () => i.style.setProperty('--at', `${((o[k] - min) / (max - min)) * 100}%`)
    i.type = 'range'; i.min = String(min); i.max = String(max); i.step = '0.05'; i.value = String(o[k]); fill(); i.addEventListener('input', () => { o[k] = Number(i.value); out.textContent = show(); fill(); store(this.host.save); this.host.apply() }); if (k === 'sfx') i.addEventListener('change', () => this.host.click()); l.append(i, out); set.append(l)
  }
  options(back: () => void) {
    const o = this.host.save.options, set = el('div', 'set')
    this.slide(set, 'Volume général', 'master', 0, 1); this.slide(set, 'Musique', 'music', 0, 1); this.slide(set, 'Bruitages', 'sfx', 0, 1); this.slide(set, 'Voix', 'voice', 0, 1); this.slide(set, 'Vitesse du jeu', 'speed', 0.6, 1.6); this.slide(set, 'Vitesse de la carte', 'scroll', 0.5, 2)
    for (const [k, name] of [['tuto', 'Tutoriel, pas à pas'], ['guide', 'Conseils de Mère Saumure'], ['edge', 'La carte avance quand la souris touche le bord'], ['fps', 'Afficher les images par seconde']] as const) { const i = el('input'), l = el('label', '', name); i.type = 'checkbox'; i.checked = o[k]; l.append(i); set.append(l); i.addEventListener('input', () => { o[k] = i.checked; if (k === 'tuto' && i.checked) this.host.save.learned = []; store(this.host.save); this.host.apply() }) }
    const listen = el('a', 'listen', 'Écouter la musique du jeu'); listen.href = 'ecoute.html'; listen.target = '_blank'; set.append(listen)
    const { save } = this.host; if (save.done.length && document.body.dataset.screen === 'title') { // two clicks, because it cannot be undone
      let sure = false; const b = this.btn('Tout recommencer à zéro', () => { if (!sure) { sure = true; b.textContent = 'Effacer l’histoire et le tutoriel, vraiment ?'; return } save.done = []; save.learned = []; forget(); if (keptGame()?.mission) dropGame(); store(save); this.options(back) }); set.append(b)
    }
    const foot = el('div', 'foot'); if (document.fullscreenEnabled) foot.append(this.btn('Plein écran', () => { void (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()) }, 'left')); foot.append(this.btn('Retour', back, 'main')); this.show(this.page('Réglages', set, foot), true, back)
  }
  end(s: Session) {
    const won = s.over === 'won', m = s.setup.mission, { save } = this.host; this.host.music(won ? 'victoire' : 'defaite'); if (m === SCHOOL) { this.diploma(won); return } if (m && won && !save.done.includes(m.id)) { save.done.push(m.id); store(save) }
    const table = () => {
      const t = el('div', 'score'), [a, b] = s.sim.players, [x, y] = s.stats, head = el('div', 'row head'); head.append(el('b', '', 'Nous'), el('span'), el('b', '', 'Eux')); t.append(head)
      const row = (n: string, p: number, q: number) => { const r = el('div', 'row'), mid = el('span', '', n), bar = el('em'), i = el('i'); i.style.width = `${p + q ? (p / (p + q)) * 100 : 50}%`; bar.append(i); mid.append(bar); r.append(el('b', '', p.toLocaleString('fr')), mid, el('b', '', q.toLocaleString('fr'))); t.append(r) }
      row('Sel récolté', a.mined, b.mined); row('Bâtiments construits', x.built, y.built); row('Troupes formées', x.trained, y.trained); row('Plus grande armée', x.peak, y.peak); row('Butin', a.bounty, b.bounty); row('Troupes perdues', x.lost, y.lost); row('Bâtiments perdus', x.razed, y.razed)
      const foot = el('div', 'foot'), next = m && won ? MISSIONS[MISSIONS.indexOf(m) + 1] : null; foot.append(this.btn('Menu', () => this.host.title(), 'left'), this.btn('Rejouer', () => this.host.restart(), next ? '' : 'main')); if (next) foot.append(this.btn('Mission suivante', () => this.briefing(next), 'main'))
      const o = m ? null : SKIRMISH[s.setup.level], box = el('section', `brief finale ${won ? 'won' : 'lost'}`), say = el('div', 'say'), tale = el('ol', 'tale'); for (const q of s.story.tell(s.sim)) tale.append(el('li', '', q))
      say.append(el('h2', '', won ? 'Victoire' : 'Défaite'), el('p', 'sum', won ? `La plage est à nous, en ${clock(s.seconds)}. On va la rendre, propre et repassée.` : `${s.reason ? s.reason + ' ' : m ? '' : 'Plus un bâtiment, plus une Arche. '}Les gentils se relèvent toujours. ${clock(s.seconds)} de bravoure, montre en main.`)); if (o) { const q = el('blockquote', '', won ? o.victory : o.defeat); q.append(el('cite', '', o.name)); say.append(q) }
      const sheet = el('div', 'sheet'); sheet.append(tale, t); say.append(sheet); box.append(this.sitter(o ? o.who : (won ? m!.victory : m!.defeat).at(-1)?.who ?? 'passeuse'), this.embers(won ? 34 : 12), say, foot); const wide = scene(m?.id); if (wide) box.prepend(wide); this.show(box)
    }
    const lines = m ? (won ? m.victory : m.defeat) : []; if (m && lines.length) this.dialogue(m, lines, () => { const cards = won ? (m as { epilogue?: Card[] }).epilogue : undefined; if (cards?.length) this.cards(cards, () => this.host.title(), 'retour'); else table() }); else table()
  }
}
/** A small drawn chart of a map: land, reefs, brine, salt, lighthouses and starts. */
function chart(m: MapData): HTMLCanvasElement {
  const c = document.createElement('canvas'), k = 4; c.width = m.w * k; c.height = m.h * k * 0.766; const g = c.getContext('2d')!, col: Record<string, string> = { '.': '#a98568', ',': '#997660', '#': '#4a363c', '~': '#5c1830' }
  m.terrain.forEach((r, y) => { for (let x = 0; x < m.w; x++) { g.fillStyle = col[r[x]] ?? col['.']; g.fillRect(x * k, y * k * 0.766, k + 1, k) } }); const dot = (x: number, y: number, r: number, f: string) => { g.fillStyle = f; g.beginPath(); g.arc((x + 0.5) * k, (y + 0.5) * k * 0.766, r, 0, 7); g.fill() }
  for (const s of m.salt) dot(s.x, s.y, 3, '#a8f0ea'); for (const r of m.relics) { dot(r.x, r.y, 9, '#17121a'); dot(r.x, r.y, 6, '#ffe9bd') } m.starts.forEach((s, i) => { dot(s.x, s.y, 14, '#17121a'); dot(s.x, s.y, 10, i ? '#45e6dc' : '#ff5648') }); return c
}
