// What Mère Saumure says while she teaches. Apart from the tutorial itself so that tools/repliques.mjs can record every sentence.
/** t: the instruction. more: said instead after ten seconds without success. finger: the instruction on a touch screen. */
export interface Words { t: string; more?: string; finger?: string }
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
  champ: { t: 'Le champ s’épuise… Fabrique une Arche, onglet Véhicules : elle ouvrira une autre base, près d’un champ tout neuf.' },
  deplier: { t: 'Voici ton Arche. Choisis-la, puis clic droit sur un champ de sel : elle s’y déplie en Comptoir.', finger: 'Voici ton Arche. Choisis-la, puis touche un champ de sel : elle s’y déplie en Comptoir.' },
  hold: { t: 'Ils tiennent le phare. Cinq secondes, et il s’allume pour toi.' },
} satisfies Record<string, Words>
/** « Clique sur le Condenseur : … » */
export const FOR: Record<string, string> = { condenseur: 'il donne l’énergie', saline: 'elle rapporte l’argent', dortoir: 'il forme tes soldats', chantier: 'il fabrique les chars', phare: 'il garde la base' }
/** Said once when a lesson is learnt. Short: it leaves after two or three seconds. */
export const PRAISE: Record<string, string> = {
  camera: 'Tu vois loin. L’horizon t’a rendu ton salut.', zoom: 'De près, leurs verrues ont beaucoup de charme.', select: 'Ils sont à toi. L’un d’eux a rougi jusqu’aux bottes.', move: 'Ils ont obéi sans réunion. Leur chef en est malade.', attack: 'Bien fait. Ils taxaient les câlins, même les petits.',
  condenseur: 'De l’énergie ! La soupe se met à fredonner.', saline: 'L’argent rentre. Il s’essuie les pieds, lui.', dortoir: 'Les lits sont faits. Ils bâillent déjà.', chantier: 'Un Chantier ! Il sent l’huile chaude et le premier bal.',
  cars: 'Des chars ! En reculant, ils font pouet, en si bémol.', train: 'Une armée ! Elle est propre. Profites-en, c’est bref.', group: 'Groupe {n}. Appuie sur {n} et ils reviennent, comme des chats.', capture: 'La lumière est à nous. Elle avait froid, chez eux.', camp: 'Plus de camp. Le silence enlève ses chaussures.',
}
export const LAST = 'Tu sais tout. Le courage, lui, se sert à la louche.'
/** The sentence as shown and said: which wording, with the name and the number filled in. */
export function wording(w: Words, how: 't' | 'more' | 'finger', n = '', c = ''): string {
  const t = how === 'finger' ? (w.finger ?? w.t).replace(/([Cc])lique( encore| \{c\} fois)? sur/g, (_, k, q = '') => `${k === 'C' ? 'T' : 't'}ouche${q}`) : how === 'more' ? w.more ?? w.t : w.t
  return t.replaceAll('{n}', n).replaceAll('{c}', c)
}
export const praise = (id: string, touch: boolean, group: string) => (PRAISE[id] ?? 'Bien joué.').replace('Appuie sur {n}', touch ? 'Touche ce numéro' : '$&').replaceAll('{n}', group)
