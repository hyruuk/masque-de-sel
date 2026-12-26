// How it all ends: the sea is back. A few cards change with what the player chose. Gives everything away.
import { deadSoFar, remembers, type Card } from './run.ts'

export function epilogue(): Card[] {
  const saved = remembers('hermance-sauvee'), dead = deadSoFar()
  return [
    { image: 'titre', seconds: 6, text: 'La mer est rentrée un mardi, sans s’essuyer les pieds. Personne ne l’a grondée.' },
    { image: 'fond-pont', seconds: 7.2, text: 'Les chars se sont remis à flotter, un peu gênés. On a sorti les poissons des trompettes, et le bal a repris.' },
    { image: 'foule', seconds: 7.3, text: 'À Belle-Épave, les câlins sont gratuits. La file va jusqu’au port. Certains la refont, avec un autre chapeau.' },
    { image: 'douairiere', seconds: 9, text: saved ? 'Hermance apprend la gentillesse, trois heures par jour, au métronome. Hier, elle a dit bonjour. Puis elle a mordu le métronome.' : 'Hermance vend des glaces trop chères sur la plage. Tout le monde lui en achète. À dix-huit heures, elle ne rit plus : elle chantonne.' },
    { image: 'bassegarde', seconds: 6.9, text: 'Basse-Garde est maître-nageur. Il n’a perdu personne. Le soir, il recompte les baigneurs, et il rougit.' },
    { image: 'ysolde', seconds: 7.2, text: 'Les cinq amants d’Ysolde se sont rencontrés. Ils ont formé un quintette. Elle arrive toujours après le solo.' },
    { image: 'cilice', seconds: 8.3, text: 'Frère Cilice a planté sa hache au fond du jardin. Le manche a fait des feuilles. Il attend des poires, et s’excuse d’avance.' },
    dead
      ? { image: 'saumure', seconds: 9, text: `Mère Saumure garde ${dead > 1 ? `${dead} bols` : 'un bol'} au chaud, pour ceux qui ne sont pas rentrés. Avec la marée, dit-elle, on ne sait jamais.` }
      : { image: 'saumure', seconds: 8, text: 'On n’a perdu personne. Mère Saumure a recompté les bols. Puis elle a salé la soupe, sans ouvrir la salière.' },
    { image: 'vigie', seconds: 8.1, text: 'Tiphaine compte les vagues. Elle en est à quatre millions. Quand elle s’endort, la mer attend, pour ne pas l’embrouiller.' },
    { image: 'passeuse', seconds: 8.4, text: 'La Passeuse a posé ses clefs au fond de l’eau, et s’est endormie à côté. L’orchestre joue plus bas, pour ne pas la réveiller.' },
    { image: 'titre', seconds: 7.4, text: 'Les gentils ont gagné, les méchants ont perdu. C’est très simple. La mer aussi : elle s’en va, et elle revient.' },
  ]
}
