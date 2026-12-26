// What each thing is called, what it is for in plain words, and what it beats. Shown everywhere a name is.
import { D, DEFS } from '../sim/defs.ts'
import type { Def } from '../sim/types.ts'

/** role: the function in one or two words. good, bad: what it beats and what beats it. tip: one sentence for somebody who has never played. */
interface Plain { role: string; tip: string; good?: string; bad?: string }
const touch = typeof matchMedia !== 'undefined' && matchMedia('(pointer:coarse)').matches
/** The words of a goal on this device: nobody right-clicks with a finger. */
/** French spacing: a sign never starts a line. */
export const tied = (t: string) => t.replace(/ ([:;?!»])/g, '\u00a0$1').replace(/« /g, '«\u00a0')
export const spoken = (t: string) => (touch ? t.replace('son image, à droite', 'son image, en bas').replace(/clique( \d+ fois)? sur/g, 'touche$1').replace(/clic droit sur/g, 'touche').replace(/clic droit/g, 'touche') : t)
export const PLAIN: Record<string, Plain> = {
  nef: { role: 'quartier général', tip: 'Le cœur de la base. Si tout tombe, c’est perdu. Alors on la garde.' },
  condenseur: { role: 'énergie', tip: 'Donne de l’énergie aux autres bâtiments. À poser en premier.' },
  comptoir: { role: 'seconde base', tip: 'Une base de plus : on bâtit autour, et les Racleuses y livrent leur sel.' },
  saline: { role: 'argent', tip: 'Transforme le sel en argent. Sa Racleuse récolte toute seule.' },
  dortoir: { role: 'caserne', tip: 'Forme les soldats à pied.' },
  chantier: { role: 'usine à véhicules', tip: 'Fabrique les chars et tout ce qui roule.' },
  phare: { role: 'tour de garde', tip: 'Tire toute seule sur les méchants qui approchent.', good: 'tout ce qui approche', bad: 'l’artillerie' },
  forge: { role: 'armes lourdes', tip: 'Débloque les grosses machines et les troupes d’élite.' },
  reliquaire: { role: 'super-pouvoir', tip: 'Donne le Rejeu : tes morts se relèvent et repartent se battre.' },
  pelerin: { role: 'soldats', tip: 'Pas chers, pas malins, très nombreux. La base de l’armée.', good: 'les soldats', bad: 'les chars, les flammes' },
  harponneur: { role: 'anti-char', tip: 'Percent les chars et décrochent ce qui vole.', good: 'les chars, les avions', bad: 'les soldats' },
  fossoyeuse: { role: 'infirmières', tip: 'Soignent les blessés autour d’elles. Ne se battent pas.', bad: 'tout le monde' },
  veuve: { role: 'tireuses d’élite', tip: 'Invisibles, elles abattent un soldat par balle.', good: 'les soldats', bad: 'les chars' },
  racleuse: { role: 'récolteuse', tip: 'Ramasse le sel et le rapporte à la Saline, toute seule.' },
  arche: { role: 'base mobile', tip: 'Se déplie en Comptoir près d’un champ de sel. Lente et chère : à escorter.', bad: 'tout ce qui tire' },
  skiff: { role: 'éclaireur', tip: 'Très rapide, voit loin, passe sur la saumure rouge.', good: 'les soldats isolés', bad: 'les chars' },
  brulesel: { role: 'lance-flammes', tip: 'Brûle les soldats par paquets de douze.', good: 'les soldats', bad: 'les chars' },
  carene: { role: 'char', tip: 'Solide et sans surprise. En grouper cinq.', good: 'les véhicules, les bâtiments', bad: 'les Harponneurs' },
  corne: { role: 'anti-aérien', tip: 'Abat ce qui vole, étourdit ce qui marche.', good: 'les avions', bad: 'les chars' },
  bombarde: { role: 'artillerie', tip: 'Tire très loin une fois ancrée (touche D). À protéger.', good: 'les bâtiments', bad: 'tout ce qui est près' },
  penitent: { role: 'brute', tip: 'Frappe au contact. Plus il a mal, plus il cogne.', good: 'les soldats, les bâtiments', bad: 'ce qui tire de loin' },
  goeland: { role: 'avion', tip: 'Vole au-dessus de tout, voit tout, casse vite.', good: 'l’artillerie, les Racleuses', bad: 'les Harponneurs, la Corne' },
  ossuaire: { role: 'colosse', tip: 'Énorme. Les morts autour de lui le réparent.', good: 'presque tout', bad: 'vingt Harponneurs' },
}
export const role = (id: string) => PLAIN[id]?.role ?? ''
/** « Dortoir · caserne » */
export const full = (d: Def) => (role(d.id) ? `${d.name} · ${role(d.id)}` : d.name)
/** The building that must be raised first, or null. `has` tells whether a finished building of this kind stands. */
export function missing(d: Def, has: (id: string) => boolean): Def | null {
  if (d.kind === 'building' && d.id !== 'nef' && !has('nef') && !has('comptoir')) return DEFS[D.nef]
  for (const n of d.needs) if (!has(n)) return DEFS[D[n]]
  return null
}
