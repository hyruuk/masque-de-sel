// The way in: opening cards, hints, skirmish opponents, loading screens. The step-by-step guide of missions 1 to 3 is src/game/tuto.ts.
import type { AILevel, Line } from '../sim/types.ts'
import type { Who } from './cast.ts'

/** Shown before mission 1, one card at a time. `image` is a file of public/portraits. `seconds` leaves time to read aloud; 40 in all. */
export const INTRO: { text: string; image: string; seconds: number }[] = [
  { image: 'fond-pont', seconds: 5.5, text: 'Avant, il y avait la mer. Elle rentrait deux fois par jour, sans s’essuyer les pieds.' },
  { image: 'douairiere', seconds: 6.1, text: 'Un mardi, les méchants ont retiré la bonde, au tire-bouchon. Depuis, ils vendent la mer au verre.' },
  { image: 'quittance', seconds: 7, text: 'Ils sont très méchants. Ils taxent les câlins. À dix-huit heures, le rire maléfique est obligatoire. On le pèse.' },
  { image: 'foule', seconds: 6.7, text: 'Nous, on est les pirates, donc les gentils. On tricote pour les prisonniers, et pour le canon, qui tousse.' },
  { image: 'passeuse', seconds: 7.5, text: 'La Passeuse, notre cheffe, allait reprendre la mer. Ils l’ont tuée. L’orchestre joue plus bas, pour ne pas la réveiller.' },
  { image: 'passeuse-echo', seconds: 6.7, text: 'Tu as sa taille, à un chagrin près. Mets son Masque. On va reprendre la mer, et la rendre à tout le monde.' },
]

export type HintWhen = 'debut' | 'selection' | 'premierOrdre' | 'selEnAttente' | 'batimentPret' | 'energieBasse' | 'premierPhare' | 'armeePrete' | 'attaque' | 'inactif' | 'racleusePerdue' | 'peuDeSel'
/** Mère Saumure, for someone who has never played this kind of game. One hint, one thing to do. */
export const HINTS: { id: string; when: HintWhen; text: string }[] = [
  { id: 'entourer', when: 'debut', text: 'Garde le clic gauche enfoncé, et dessine un cadre autour de tes troupes. Les gens encadrés écoutent mieux.' },
  { id: 'envoyer', when: 'selection', text: 'Maintenant, clic droit là où tu veux les envoyer. Elles ne demanderont pas pourquoi. Moi, je demanderais.' },
  { id: 'replier', when: 'premierOrdre', text: 'En route, elles se battent toutes seules. Si ça tourne mal, double clic droit : elles filent, et leur courage suit.' },
  { id: 'depenser', when: 'selEnAttente', text: 'Tu as plein de sel, mon chou. Le sel, c’est l’argent : dépense-le dans la barre de droite, avant qu’il s’ennuie.' },
  { id: 'poser', when: 'batimentPret', text: 'Ton bâtiment est prêt. Clique sur son image, puis sur du sol plat, près des autres. Seul, un mur fait des bêtises.' },
  { id: 'condenser', when: 'energieBasse', text: 'Pas assez d’énergie : tout marche au ralenti. Bâtis un Condenseur, onglet Bâtiments. Même ma louche traîne les pieds.' },
  { id: 'allumer', when: 'premierPhare', text: 'Ce vieux phare rapporte du sel. Laisse des troupes à son pied cinq secondes, et il est à nous. Il manquait de compagnie.' },
  { id: 'attaquer', when: 'armeePrete', text: 'Belle armée ! Ctrl et A pour prendre tout le monde, puis clic droit chez l’ennemi. On frappe avant d’entrer. Très fort.' },
  { id: 'regarder', when: 'attaque', text: 'On nous attaque ! Appuie sur Espace pour aller voir. Crier soulage, mais ça n’aide pas à viser.' },
  { id: 'rentrer', when: 'inactif', text: 'Tu cherches la maison ? Touche N, elle te ramène à la Nef. Mes maris n’ont jamais eu cette touche.' },
  { id: 'racler', when: 'racleusePerdue', text: 'Plus de Racleuse, donc plus d’argent. Commandes-en une autre, onglet Véhicules. Prends-la avec de l’appétit.' },
  { id: 'fouiller', when: 'peuDeSel', text: 'Presque plus de sel ? Envoie des soldats à pied toucher une épave : il y en a dedans. Qu’ils toquent, c’est plus poli.' },
]

export interface Opponent { who: Who; name: string; intro: string; taunts: string[]; victory: string; defeat: string }
/** `victory` and `defeat` are the player's: what the opponent says when we win, and when we lose. */
export const SKIRMISH: Record<AILevel, Opponent> = {
  mousse: {
    who: 'bassegarde', name: 'Commodore de Basse-Garde',
    intro: 'Tremblez ! Je suis très méchant ! J’ai raté l’examen, mais on m’a gardé pour la moustache !',
    taunts: [
      'J’ai un plan diabolique ! Il est dans ma veste ! Ma veste est chez le teinturier !',
      'Je viens brûler votre village ! Mes allumettes ont la grippe ! Disons demain !',
      'J’ai aidé une vieille dame à traverser. On m’a retenu la journée.',
      'Tremblez ! Mes hommes le font déjà, et en mesure ! On dirait une rumba !',
      'Je vois votre base ! Elle est affreuse ! Ah non, pardon, c’est la mienne !',
    ],
    victory: 'Bien joué ! J’aurai une médaille ! On m’en donne une par défaite, et deux si je pleure proprement !',
    defeat: 'J’ai gagné ? Moi ? Oh non. Je n’ai rien préparé. Voulez-vous qu’on refasse ?',
  },
  matelot: {
    who: 'loriol', name: 'Maître Loriol',
    intro: 'Maître Loriol, avocate des méchants. Vous êtes dans votre droit. Je vous attaque donc par la gauche.',
    taunts: [
      'Je vous tends un piège. Il est à droite de la grosse pierre. Merci de ne rien remarquer.',
      'Ma cliente est coupable. Je plaide le beau temps.',
      'Oui, c’est illégal. J’ai vérifié. La loi a toussé, puis elle a regardé ailleurs.',
      'J’ai menti une fois, à six ans. J’ai eu de la fièvre jusqu’à sept.',
      'Rendez-vous. Ce n’est pas dans votre intérêt, mais ça m’arrange.',
    ],
    victory: 'Vous avez gagné, et vous le méritiez. Ma robe vous applaudit. Je la laisse faire.',
    defeat: 'Vous avez perdu. Vous pouvez faire appel. Je serai la juge, le greffier et la porte.',
  },
  corsaire: {
    who: 'quittance', name: 'Perpétue Quittance',
    intro: 'Perpétue Quittance, huissière. Je viens saisir votre Nef. Signez ici, saignez là.',
    taunts: [
      'Je note : une Racleuse, usagée, deux sœurs dedans. Je prends le lot.',
      'Ce coucher de soleil est à la Compagnie. Baissez les yeux, ou prenez un abonnement.',
      'Ne rangez pas pour moi. J’emporte aussi le désordre.',
      'J’ai saisi le lit de mon mari. Il était dedans. Il est au dépôt, étagère douze.',
      'Je saisis votre ombre. La vente a lieu à midi, quand elle sera toute petite.',
    ],
    victory: 'Vous contestez avec talent. Mon tampon est tout pâle. Je vais le mettre au lit.',
    defeat: 'Tout est saisi. Je vous laisse vos chaussettes. Non, une.',
  },
  amiral: {
    who: 'douairiere', name: 'Hermance, la grande méchante',
    intro: 'Bonsoir. C’est moi qui ai volé la mer. Asseyez-vous donc. Je vais aussi prendre la chaise.',
    taunts: [
      'Je vous offre ce champ de sel. Il est miné. J’ai fait mettre un ruban à chaque mine.',
      'Souriez donc. J’ai loué des gens pour vous regarder perdre.',
      'Dix-huit heures. Excusez-moi. Ha. Ha. Ha. Où en étions-nous ?',
      'Ysolde visait mieux que vous. Dans tous les domaines.',
      'J’offre un verre de mer au vaincu. Sans les vagues. Les vagues sont en option.',
    ],
    victory: 'Vous avez gagné ? Mais je suis beaucoup plus méchante que vous ! J’ai des diplômes !',
    defeat: 'Laissez donc la tache. Le sang part très bien avec du sel, et le sel est à moi.',
  },
}

/** Mid-battle exchanges between our people, for skirmishes. Play one at a quiet moment, never the same twice in a game. */
export const BANTER: Line[][] = [
  [
    { who: 'vigie', text: 'On a des têtes de mort sur le drapeau. On est sûrs d’être les gentils ?' },
    { who: 'saumure', text: 'Regarde bien, ma fille. Elles sourient.' },
  ],
  [
    { who: 'ysolde', text: 'Le piano du bal est faux.' },
    { who: 'cilice', text: 'Il a perdu la mer. C’est elle qui lui donnait le la.' },
    { who: 'ysolde', text: 'Alors jouons faux avec lui. Il se sentira moins seul.' },
  ],
  [
    { who: 'cilice', text: 'On m’a offert des fleurs, ce matin.' },
    { who: 'ysolde', text: 'Une admiratrice ?' },
    { who: 'cilice', text: 'Un condamné. Des pissenlits. Il voulait savoir de quel côté on commence.' },
  ],
  [
    { who: 'vigie', text: 'Bonnes actions, aujourd’hui : quarante-deux ! Mauvaises : zéro !', mood: 'rire' },
    { who: 'cilice', text: 'J’ai fini le fromage. Il me regardait.' },
    { who: 'vigie', text: 'Quarante-deux à un ! On devient dangereux !', mood: 'peur' },
  ],
  [
    { who: 'ysolde', text: 'Cinq maris, Mère Saumure. De quoi sont-ils morts ?' },
    { who: 'saumure', text: 'De bonheur.' },
    { who: 'cilice', text: 'Est-ce que c’est contagieux ?' },
    { who: 'saumure', text: 'Dans un lit étroit, oui.', mood: 'rire' },
  ],
  [
    { who: 'bassegarde', text: 'Ici Basse-Garde ! Je propose une trêve d’une heure, pour le déjeuner !' },
    { who: 'cilice', text: 'Qu’y a-t-il à manger ?' },
    { who: 'bassegarde', text: 'Un rôti ! Il fredonne dans son jus !' },
    { who: 'cilice', text: 'Chef. Je connais cet air.' },
  ],
]

/** Loading screens: one that helps, one that does not. */
export const TIPS: string[] = [
  'Pose la Saline tout près des cristaux : la Racleuse marche moins, l’argent rentre plus vite, les deux sœurs crient moins.',
  'Règlement des pirates, article premier : on dit pardon, puis on tire. Pas l’inverse.',
  'Les Harponneurs percent les chars. Les Pèlerins, eux, leur font de la peine.',
  'Le rire maléfique de la Compagnie a lieu à dix-huit heures. Les absents envoient le leur par la poste, affranchi.',
  'Un phare ancien rapporte du sel tout seul, tant que personne ne te le reprend. Il aime bien qu’on lui dise bonsoir.',
  'Aucun chaton n’a été blessé pendant cette guerre. Un seul s’est vexé. Il a reçu des excuses écrites.',
  'Tout ralentit ? Il manque de l’énergie. Un Condenseur de plus, et ça repart.',
  'On a vidé le piano du bal : quarante litres d’eau et une sole. Il joue mieux, mais il regrette la sole.',
  'La Bombarde tire très loin et se défend très mal. Donne-lui des amis.',
  'Il est interdit d’embrasser une Veuve en service. Il y a une plaque, et une liste de noms.',
  'Attaque les Racleuses ennemies : une armée sans argent, c’est une chorale.',
  'À la Compagnie, le sourire est facturé au centimètre. Les timides font des économies.',
]
