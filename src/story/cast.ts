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
    name: 'Mère Saumure', title: 'Doyenne des Mères de quart, cinq fois veuve', faction: 'Sans-Rive', from: 1,
    look: 'Soixante-dix ans, forte et droite. Visage large, craquelé de sel, paupières lourdes, sourire de cuisinière. Haut col de cordages noirs tressés, tablier de cuir taché, cinq alliances enfilées sur un clou pendu au cou. Derrière elle, des bocaux éclairés par dessous. Lumière rouge basse.',
    voice: 'Grave, lente, gourmande. Recettes de cuisine et maris défunts numérotés. Tutoie. Appelle le joueur « mon chou » quand personne n’écoute, « Passeuse » en public.',
  },
  ysolde: {
    name: 'Ysolde Vantrelle', title: 'Capitaine de la flotte, corsaire en rupture de contrat', faction: 'Sans-Rive', from: 1,
    look: 'Quarante ans, longue, brune, une mèche blanche. Cicatrice fine au coin des lèvres, comme un sourire en trop. Redingote bordeaux à grands revers, col ouvert, gants noirs, un seul pendant d’oreille turquoise, cadeau de Varangue. Un fourreau de dague vide à l’épaule. Regard de côté.',
    voice: 'Basse, amusée, jamais pressée. Vouvoie tout le monde. Litotes, factures, sous-entendus. Quand elle est sincère, ses phrases raccourcissent.',
  },
  cilice: {
    name: 'Frère Cilice', title: 'Bourreau, et très bonnes manières', faction: 'Sans-Rive', from: 1,
    look: 'Trente-cinq ans, immense, voûté pour ne gêner personne. Crâne rasé, visage doux et pâle, joues rouges de timidité. Robe sombre impeccable à col blanc amidonné, tablier de caoutchouc noir, gants blancs immaculés, une hache énorme portée comme un parapluie.',
    voice: 'Ténor feutré. S’excuse avant, remercie après. Ne comprend aucun sous-entendu et y répond avec précision.',
  },
  vigie: {
    name: 'Tiphaine Courlis', title: 'La Vigie, vingt-six ans et de bons yeux', faction: 'Sans-Rive', from: 1,
    look: 'Vingt-six ans, maigre, brûlée de soleil, cheveux courts blanchis de sel, dents écartées. Longue-vue rafistolée sur le front, gros manteau de voile trop grand, ruban rouge au poignet. Yeux clairs très ouverts : elle croit à tout.',
    voice: 'Rapide, essoufflée, joyeuse. Compte tout ce qu’elle voit et ajoute un commentaire que personne n’a demandé.',
  },
  passeuse: {
    name: 'La Passeuse', title: 'Une voix restée dans le Masque', faction: 'Sans-Rive', from: 1,
    look: 'Pas un visage : le Masque lui-même, de face, vide. Fragment de figure de proue, un visage de femme en bois noir fendu, croûte de sel blanc brillant, bouche entrouverte, une coulure rouge ancienne sous l’œil gauche. Rien derrière les yeux. Fond noir.',
    voice: 'Une femme de cinquante ans, terre à terre, la bouche pleine. Le sel rejoue des bribes : des mots de tous les jours, jamais des prophéties.',
  },
  douairiere: {
    name: 'La Douairière de Varangue', title: 'Hermance, propriétaire des routes et des dettes', faction: 'Varangue', from: 2,
    look: 'Soixante ans, superbe et glacée. Haute coiffure d’argent en forme de vague, robe turquoise sombre à col montant de nacre, perles noires, bague à chaque doigt. Un paquet-cadeau minuscule posé sur la paume. Fard pâle, œil sec, demi-sourire d’hôtesse.',
    voice: 'Cristalline, exquise. Vouvoie. Offre tout, note tout. Ses menaces ont la forme d’une invitation à dîner.',
  },
  bassegarde: {
    name: 'Commodore de Basse-Garde', title: 'Fulgence, vaincu décoré', faction: 'Varangue', from: 1,
    look: 'Cinquante ans, rond, moustache cirée en crochets, uniforme turquoise trop serré couvert de médailles, perruque de travers, un pansement sur le nez. Regard inquiet de qui cherche la sortie.',
    voice: 'Fanfare enrhumée. Annonce ses défaites comme des manœuvres. Reçoit une médaille à chacune.',
  },
  quittance: {
    name: 'Perpétue Quittance', title: 'Huissière de guerre, elle saisit au canon', faction: 'Varangue', from: 8,
    look: 'Quarante-cinq ans, sèche et très droite. Cheveux roux tirés sous un bicorne turquoise, monocle, gants de cuir noir. Un registre enchaîné au poignet, un pistolet à la ceinture et un tampon encreur dans l’étui voisin. Sourire de fin de mois.',
    voice: 'Précise, presque tendre. Parle en formules de saisie. Laisse toujours un double.',
  },
  foule: {
    name: 'Les Pèlerins', title: 'Tous à la fois', faction: 'Sans-Rive', from: 1,
    look: 'Une foule de nuit : cent visages d’adultes à demi mangés par l’ombre, lanternes rouges, sabres levés, bouches ouvertes sur le même mot. Aucun ne se détache.',
    voice: 'Un chœur. Phrases de trois mots.',
  },
  loriol: {
    name: 'Maître Absinthe Loriol', title: 'Greffière, elle garde vos phrases', faction: 'Archère', from: 6,
    look: 'Trente-huit ans, sèche, lunettes à verres verts, chignon percé de quatre plumes à écrire. Manteau noir cousu de cordelettes nouées. Doigts tachés d’encre verte.',
    voice: 'Nette, sans adjectif. Vous cite, avec la date.',
  },
  sterne: {
    name: 'Sterne', title: 'Houlière, guide sans maître', faction: 'Houlières', from: 9,
    look: 'Quarante-cinq ans, trapue, peau sombre, un œil laiteux, cheveux gris en natte. Ciré gris-vert, bâton de sonde sur l’épaule. Elle regarde le sol, jamais vous.',
    voice: 'Presque muette. Répond à la question que vous auriez dû poser.',
  },
  egerie: {
    name: 'Tante Égérie', title: 'Présidente de Dorsance, morte depuis cent douze ans', faction: 'Dorsance', from: 10,
    look: 'Une aïeule desséchée et souriante dans un fauteuil de racines, robe fleurie impeccable, des fleurs vivantes à la place des yeux, un marteau de séance dans la main.',
    voice: 'Parle par la bouche d’une secrétaire gênée. Vote toujours contre.',
  },
} as const satisfies Record<string, Character>

export type Who = keyof typeof CAST
