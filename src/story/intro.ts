// The way in: opening cards, hints for a first RTS, skirmish opponents, loading screens. Nothing here gives the plot away.
import type { AILevel, Line } from '../sim/types.ts'
import type { Who } from './cast.ts'

/** Shown before mission 1, one card at a time. `image` is a file of public/portraits. `seconds` leaves time to read aloud. */
export const INTRO: { text: string; image: string; seconds: number }[] = [
  { image: 'fond-pont', seconds: 9, text: 'Halmyre n’était que de l’eau. Dix mille îles, dix mille rancunes, et la mer entre elles pour éviter les visites.' },
  { image: 'fond-pont', seconds: 8, text: 'Puis la mer s’en alla. En trois générations, sans un mot, comme un mari qui recule vers la porte.' },
  { image: 'titre', seconds: 9, text: 'Les navires se couchèrent. Les îles devinrent des montagnes. Et chacun put enfin marcher jusque chez son ennemi.' },
  { image: 'fond-nef', seconds: 8, text: 'Les pirates échoués ne se sont pas résignés. Ils ont mis des chenilles à leurs galions, et sauvé le rhum.' },
  { image: 'passeuse', seconds: 9, text: 'Une femme leur a promis la mer. Ils furent quatre à la suivre, puis cent, puis quarante mille. On l’appelle la Passeuse.' },
  { image: 'fond-nef', seconds: 8, text: 'Elle devait leur parler à l’aube. Elle est morte à minuit. Deux personnes le savent. Trois, avec vous.' },
  { image: 'titre', seconds: 7, text: 'Il reste une armée qui attend, une galaxie qui dort, et un Masque posé sur une table.' },
  { image: 'passeuse-echo', seconds: 6, text: 'Il faut bien que quelqu’un le mette. Approchez. Il ne mord plus.' },
]

export type HintWhen = 'debut' | 'selection' | 'premierOrdre' | 'selEnAttente' | 'batimentPret' | 'energieBasse' | 'premierPhare' | 'armeePrete' | 'attaque' | 'inactif' | 'racleusePerdue' | 'peuDeSel'
/** Mère Saumure, for someone who has never played this kind of game. One hint, one thing to do. */
export const HINTS: { id: string; when: HintWhen; text: string }[] = [
  { id: 'entourer', when: 'debut', text: 'Garde le clic gauche enfoncé et glisse autour de tes troupes, mon chou. Elles adorent qu’on les entoure.' },
  { id: 'envoyer', when: 'selection', text: 'Maintenant, clic droit là où tu veux les envoyer. Ils ne demanderont pas pourquoi.' },
  { id: 'replier', when: 'premierOrdre', text: 'En route, ils se battent tout seuls. Si ça tourne mal, double clic droit : ils filent sans discuter.' },
  { id: 'depenser', when: 'selEnAttente', text: 'Tu as du sel qui dort. Commande quelque chose dans la barre de droite. Ça ne se mange pas, j’ai essayé.' },
  { id: 'poser', when: 'batimentPret', text: 'Ton bâtiment est prêt. Clique sur son image, puis sur un sol plat près des autres. Pas trop de travers.' },
  { id: 'condenser', when: 'energieBasse', text: 'Plus assez d’énergie, tout traîne. Bâtis un Condenseur, onglet Bâtiments. Les bougies ne suffisent pas.' },
  { id: 'allumer', when: 'premierPhare', text: 'Ce vieux phare rapporte du sel. Laisse des troupes à son pied, sans ennemi, le temps d’un long soupir.' },
  { id: 'attaquer', when: 'armeePrete', text: 'Ctrl et A : toute l’armée est à toi. Envoie-la chez l’ennemi. Une armée qui attend, ça mange.' },
  { id: 'regarder', when: 'attaque', text: 'On nous attaque ! Touche Espace pour aller voir. Crier soulage, mais vise moins bien.' },
  { id: 'rentrer', when: 'inactif', text: 'Perdu ? Touche N : elle ramène à la Nef. J’aurais aimé avoir la même pour mes maris.' },
  { id: 'racler', when: 'racleusePerdue', text: 'La Racleuse est morte. Commandes-en une autre, onglet Véhicules. Sans elle, plus un grain.' },
  { id: 'fouiller', when: 'peuDeSel', text: 'Presque plus de sel. Envoie des gens à pied contre une épave : ils la videront. Personne ne réclamera.' },
]

export interface Opponent { who: Who; name: string; intro: string; taunts: string[]; victory: string; defeat: string }
/** `victory` and `defeat` are the player's: what the opponent says when we win, and when we lose. */
export const SKIRMISH: Record<AILevel, Opponent> = {
  mousse: {
    who: 'bassegarde', name: 'Commodore Fulgence de Basse-Garde',
    intro: 'Rendez-vous ! Ou bien je me rends, mais il faut que l’un de nous deux s’y mette !',
    taunts: [
      'J’ai un plan ! Il est à l’envers, mais je l’ai !',
      'Tremblez ! Mes hommes le font déjà !',
      'Je vois votre base ! Non, pardon, c’est la mienne !',
      'Mon médecin m’interdit la guerre ! Vous aurez de ses nouvelles !',
      'Ce n’était pas un repli, c’était un demi-tour vers l’avant !',
    ],
    victory: 'Bien joué ! Dites à Madame que vous étiez mille. Arrondissez.',
    defeat: 'J’ai gagné ? Moi ? Que personne ne touche à rien !',
  },
  corsaire: {
    who: 'quittance', name: 'Perpétue Quittance',
    intro: 'Perpétue Quittance, huissière de guerre. Je viens pour la Nef. Signez ici, saignez là.',
    taunts: [
      'Je note : une Racleuse, usagée. Je la saisis dans un instant.',
      'Vos pèlerins sont-ils à vous, ou en location ?',
      'Ne rangez pas pour moi. J’emporte aussi le désordre.',
      'Troisième relance. D’habitude, on pleure à la deuxième.',
      'J’ai saisi le lit de mon mari. Il était dedans. La procédure est la procédure.',
    ],
    victory: 'Vous contestez avec talent. Je reviendrai avec le bon formulaire.',
    defeat: 'Tout est réglé. Il vous reste un reçu et un très beau coucher de soleil.',
  },
  amiral: {
    who: 'douairiere', name: 'Hermance, Douairière de Varangue',
    intro: 'Vous venez sans invitation ? C’est charmant. J’ai fait ajouter un couvert et enlever les sorties.',
    taunts: [
      'Je vous laisse ce champ de sel. Vous me direz s’il est bon, je l’ai fait miner.',
      'Reprenez donc des Pèlerins, ma chère. Vous en avez laissé partout.',
      'Tenez-vous droite. On vous regarde perdre.',
      'Ysolde visait mieux. Dans tous les domaines.',
      'Je vous offre une minute. Voilà, elle est passée. Vous me la devez.',
    ],
    victory: 'Vous avez gagné. C’est la première chose que je ne vous ai pas offerte.',
    defeat: 'Ne vous excusez pas pour la tache, ma chère. Le sang part très bien avec du sel.',
  },
}

/** Mid-battle exchanges between our people, for skirmishes. Play one at a quiet moment, never the same twice in a game. */
export const BANTER: Line[][] = [
  [
    { who: 'cilice', text: 'Mère Saumure, ce bocal a cligné.' },
    { who: 'saumure', text: 'Quel œil ?' },
    { who: 'cilice', text: 'Le gauche.' },
    { who: 'saumure', text: 'Alors c’est affectueux.' },
  ],
  [
    { who: 'ysolde', text: 'Un homme m’attend dans chaque port.' },
    { who: 'vigie', text: 'Il n’y a plus de ports.' },
    { who: 'ysolde', text: 'Justement. Ils attendent très bien.', mood: 'rire' },
  ],
  [
    { who: 'cilice', text: 'On m’a offert des fleurs, ce matin.' },
    { who: 'ysolde', text: 'Une admiratrice ?' },
    { who: 'cilice', text: 'Un condamné. C’était pour sa femme.' },
    { who: 'cilice', text: 'Elle a trouvé que j’avais de belles mains.' },
  ],
  [
    { who: 'vigie', text: 'J’ai compté les ennemis ! Trois cent douze !', mood: 'rire' },
    { who: 'saumure', text: 'Et les nôtres ?' },
    { who: 'vigie', text: 'Ah non, ça porte malheur.' },
    { who: 'saumure', text: 'Bien, ma fille. Ne commence jamais.', mood: 'froid' },
  ],
  [
    { who: 'ysolde', text: 'Votre cinquième mari, Mère Saumure. Vous n’en parlez pas.' },
    { who: 'saumure', text: 'Il ronflait.' },
    { who: 'ysolde', text: 'C’est tout ?' },
    { who: 'saumure', text: 'Il ne ronfle plus.', mood: 'froid' },
  ],
  [
    { who: 'bassegarde', text: 'Ici Basse-Garde ! Je propose une trêve d’une heure, pour le déjeuner !' },
    { who: 'cilice', text: 'Qu’y a-t-il à manger ?' },
    { who: 'bassegarde', text: 'Du rôti !' },
    { who: 'cilice', text: 'Prophétesse. Il y a du rôti.' },
  ],
]

/** Loading screens: one that helps, one that does not. */
export const TIPS: string[] = [
  'La Saline se pose au plus près du sel : une Racleuse qui marche est une Racleuse qui ne rapporte pas.',
  'Selon la tradition, on ne compte pas les Pèlerins avant la bataille. Après non plus.',
  'Les Harponneurs percent les chars. Les Pèlerins les énervent.',
  'Si votre épave vous parle, répondez poliment. Si elle vous tutoie, partez.',
  'Un phare ancien donne la vue et du sel, tant que personne ne vient vous le reprendre.',
  'Mère Saumure ne goûte jamais ses propres conserves. Elle dit qu’elle les a bien connues.',
  'Deux doigts de sel sous l’oreiller éloignent les cauchemars, les mites et les conjoints.',
  'La Bombarde tire très loin et se défend très mal. Donnez-lui des amis.',
  'Le règlement interdit d’embrasser une Veuve en service. Il ne précise pas pourquoi. Il y a une plaque.',
  'Le Skiff passe sur la saumure. La Carène aussi, mais une seule fois.',
  'Les médailles du commodore de Basse-Garde ont coulé un navire. Le sien.',
  'Coulez les Racleuses ennemies : une armée sans sel est une chorale.',
]
