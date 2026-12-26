// Everyone who speaks. Keys are used by missions.ts, barks.ts and public/portraits/<key>. All characters are adults.
export interface Character {
  name: string; title: string
  faction: 'Sans-Rive' | 'Varangue' | 'Archère' | 'Dorsance' | 'Houlières'
  /** For the portrait: what must be recognised at a glance. No real-world mask, rite or costume. */
  look: string
  /** For writers, and for a synthetic voice one day. */
  voice: string
  /** First mission where the face is needed: low numbers get their portrait first. */
  from: number
}

export const CAST = {
  saumure: {
    name: 'Mère Saumure', title: 'Notre cuisinière en chef, cinq fois veuve, sans se presser', faction: 'Sans-Rive', from: 1,
    look: 'Soixante-dix ans, forte et droite. Visage large, craquelé de sel, paupières lourdes, sourire de cuisinière. Haut col de cordages noirs tressés, tablier de cuir taché, cinq alliances enfilées sur un clou pendu au cou. Derrière elle, des bocaux éclairés par dessous. Lumière rouge basse.',
    voice: 'Grave, lente, gourmande. Chez elle, les sentiments ont un temps de cuisson. Cuisine et maris numérotés, morts heureux et fatigués. Tutoie, dit « mon chou ». Explique tout simplement.',
  },
  ysolde: {
    name: 'Ysolde Vantrelle', title: 'Notre capitaine, en retard même sur son ombre', faction: 'Sans-Rive', from: 1,
    look: 'Quarante ans, longue, brune, une mèche blanche. Cicatrice fine au coin des lèvres, comme un sourire en trop. Redingote bordeaux à grands revers, col ouvert, gants noirs, un seul pendant d’oreille turquoise, cadeau de Varangue. Un fourreau de dague vide à l’épaule. Regard de côté.',
    voice: 'Basse, amusée, jamais pressée. Vouvoie tout le monde. Sous-entendus. Chaque retard a son musicien, cinq en tout. La grande méchante est son ex.',
  },
  cilice: {
    name: 'Frère Cilice', title: 'Notre bourreau, si bien élevé qu’il frappe avant d’entrer', faction: 'Sans-Rive', from: 1,
    look: 'Trente-cinq ans, immense, voûté pour ne gêner personne. Crâne rasé, visage doux et pâle, joues rouges de timidité. Robe sombre impeccable à col blanc amidonné, tablier de caoutchouc noir, gants blancs immaculés, une hache énorme portée comme un parapluie.',
    voice: 'Ténor feutré. S’excuse avant, remercie après. Ne comprend aucun sous-entendu et y répond avec précision. Parle de la mort comme d’une collègue ponctuelle.',
  },
  vigie: {
    name: 'Tiphaine Courlis', title: 'Notre vigie : elle compte tout, même les soupirs', faction: 'Sans-Rive', from: 1,
    look: 'Vingt-six ans, maigre, brûlée de soleil, cheveux courts blanchis de sel, dents écartées. Longue-vue rafistolée sur le front, gros manteau de voile trop grand, ruban rouge au poignet. Yeux clairs très ouverts : elle croit à tout.',
    voice: 'Rapide, essoufflée, joyeuse. Compte les ennemis, les bonnes actions et les chatons, et croit que les chiffres se cachent.',
  },
  passeuse: {
    name: 'La Passeuse', title: 'Notre cheffe. Morte, mais bavarde', faction: 'Sans-Rive', from: 1,
    look: 'Pas un visage : le Masque lui-même, de face, vide. Fragment de figure de proue, un visage de femme en bois noir fendu, croûte de sel blanc brillant, bouche entrouverte, une coulure rouge ancienne sous l’œil gauche. Rien derrière les yeux. Fond noir.',
    voice: 'Un fantôme de cinquante ans, terre à terre, un peu distraite. Cherche ses clefs, et trouve parfois un chagrin à la place.',
  },
  douairiere: {
    name: 'La Douairière de Varangue', title: 'La grande méchante : elle a volé la mer, avec des gants', faction: 'Varangue', from: 2,
    look: 'Soixante ans, superbe et glacée. Haute coiffure d’argent en forme de vague, robe turquoise sombre à col montant de nacre, perles noires, bague à chaque doigt. Un paquet-cadeau minuscule posé sur la paume. Fard pâle, œil sec, demi-sourire d’hôtesse.',
    voice: 'Cristalline, exquise. Annonce chaque méchanceté comme une invitation à dîner. Rit à heure fixe, et compte la monnaie.',
  },
  bassegarde: {
    name: 'Commodore de Basse-Garde', title: 'Méchant de métier, mais ça ne prend pas', faction: 'Varangue', from: 1,
    look: 'Cinquante ans, rond, moustache cirée en crochets, uniforme turquoise trop serré couvert de médailles, perruque de travers, un pansement sur le nez. Regard inquiet de qui cherche la sortie.',
    voice: 'Fanfare enrhumée. Crie des menaces et s’excuse au milieu. Ses bottes ont plus de caractère que lui. Une médaille par défaite.',
  },
  quittance: {
    name: 'Perpétue Quittance', title: 'L’huissière des méchants : elle saisit même l’occasion', faction: 'Varangue', from: 8,
    look: 'Quarante-cinq ans, sèche et très droite. Cheveux roux tirés sous un bicorne turquoise, monocle, gants de cuir noir. Un registre enchaîné au poignet, un pistolet à la ceinture et un tampon encreur dans l’étui voisin. Sourire de fin de mois.',
    voice: 'Précise, presque tendre. Saisit les meubles, les rêves et les ombres, au tarif en vigueur.',
  },
  foule: {
    name: 'Les Pèlerins', title: 'Nos pirates, tous à la fois, et sur la pointe des pieds', faction: 'Sans-Rive', from: 1,
    look: 'Une foule de nuit : cent visages d’adultes à demi mangés par l’ombre, lanternes rouges, sabres levés, bouches ouvertes sur le même mot. Aucun ne se détache.',
    voice: 'Un chœur. Phrases de trois mots, très polies.',
  },
  loriol: {
    name: 'Maître Absinthe Loriol', title: 'L’avocate des méchants : mentir lui donne de la fièvre', faction: 'Varangue', from: 6,
    look: 'Trente-huit ans, sèche, lunettes à verres verts, chignon percé de quatre plumes à écrire. Manteau noir cousu de cordelettes nouées. Doigts tachés d’encre verte.',
    voice: 'Nette, sans adjectif. Annonce ses propres pièges, avec le numéro de page.',
  },
  sterne: {
    name: 'Sterne', title: 'Guide du désert. Elle sait, mais on ne demande pas', faction: 'Sans-Rive', from: 9,
    look: 'Quarante-cinq ans, trapue, peau sombre, un œil laiteux, cheveux gris en natte. Ciré gris-vert, bâton de sonde sur l’épaule. Elle regarde le sol, jamais vous.',
    voice: 'Presque muette. Sait tout depuis le début, on ne lui a pas demandé. Trois phrases, puis le silence, qu’elle préfère.',
  },
  egerie: {
    name: 'Tante Égérie', title: 'Fondatrice de la Compagnie, morte depuis 112 ans, assidue', faction: 'Varangue', from: 10,
    look: 'Une aïeule desséchée et souriante dans un fauteuil de racines, robe fleurie impeccable, des fleurs vivantes à la place des yeux, un marteau de séance dans la main.',
    voice: 'Parle par la bouche de Prune, sa secrétaire gênée. Vote toujours contre, à l’aide d’une poulie.',
  },
} as const satisfies Record<string, Character>

export type Who = keyof typeof CAST
