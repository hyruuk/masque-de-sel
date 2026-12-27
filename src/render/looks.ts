// How each def is drawn. Written by the modeller; art3d/bake.py reads `mid` and `walk` from here, so keep one def per line.
// Model units: 1 = 1 cell = 62 px. A point at height z is drawn at y * K - z * LIFT.
/** Pictures and how long each is held: [picture, seconds, picture, seconds, ...]. */
export type Reel = readonly number[]
/** A death: seconds each picture is held (one more picture follows, the corpse), where the body then lies (px forward and left of the feet), how much of the push of the blow it follows, the picture from which it is down. */
export interface Death { t: readonly number[]; at: readonly [number, number]; push: number; down: number }
/** How the pictures of a unit follow each other. Sets: `<id>-tir-<army>`, `-repos-`, `-<death>-`, `-chute-`, frame = person * pictures + picture, in 16 headings or in 8 (HH = half the heading; found out from the set itself).
 *  A set that is not there is passed over: the unit stands on a picture of its walk, falls as it did before. */
export interface Film {
  /** At work. `kick` starts with the picture on which the shot leaves or the blow lands; `loop` fills the wait (loading); `rise` ends just as the next one comes; `ready` = taking aim after a rest; `aim` = held on a target; `hold` = seconds it goes on once the target is gone. */
  tir?: { n: number; kick: Reel; /** Work without a pause (fire, digging): turns by the clock instead of all the rest. */ steady?: Reel; loop?: Reel; rise?: Reel; ready?: Reel; aim: number; hold: number }
  /** At rest: `still` turns round and round; every so many seconds a scene, picked by `odds` (what is missing up to 1 = none). */
  repos?: { n: number; still: Reel; every: number; scenes: readonly { odds: number; reel: Reel }[] }
  /** Harvesting. */
  racle?: { n: number; reel: Reel }
  /** Deaths of people, and which of them each person can have. */
  deaths?: Record<string, Death>; who?: readonly (readonly string[])[]
  /** Fall of a big walker or a machine, one person: seconds of each picture. Then it bursts and leaves its wreck, or stays as it lies if `stays`. `boom` = picture on which it bursts, the last by default. */
  chute?: { t: readonly number[]; boom?: number; stays?: boolean }
}
export interface Look {
  /** The unit is keyed picture by picture: its walk carries its own bob, lean and swing, and its other sets follow this. */
  film?: Film
  /** Height of the sprite frame's centre: place the frame at y * K - mid * LIFT. */
  mid: number
  /** Walk frames (FF of `FF-HH`): 1 = does not walk. */
  walk: number
  /** Different people in the set, picked by unit id: frame number = person * walk + step. */
  kinds?: number
  /** Walk frames per second at the def's normal speed. */
  pace: number
  /** Ground px covered by one whole cycle of the `walk` frames, for units whose steps follow the ground (a planted foot goes back at an even speed). */
  stride?: number
  /** Ground covered by one full step cycle of each person, px: one number per person, or red army first, then teal. Goes before `stride`; the foot is then down for 0.6 of the cycle (`paces` in art3d/pose.py). */
  strides?: number[]
  /** Pictures per person in each pose set of a unit without `film`, `<id>-<pose>-<army>`: tir (aim, recoil, recovery), repos (stand, look round), chute (falling dead), racle (digging). */
  poses?: { tir?: number; repos?: number; chute?: number; racle?: number }
  /** Moving pieces drawn over a building: set `<set>-<army>`, keys `KK-00`, same frame centre as the building. */
  parts?: { set: string; n: number; fps: number; z?: number }[]
  /** Headings (HH): 16 for units, 1 for buildings (always `00-00`). */
  heads: number
  /** Extra scale on top of the one in sprites.json. */
  scale: number
  /** Height of the top of the model, for the health bar. */
  top: number
  /** Gun muzzles: [forward, left, up]. Several = fire them in turn. */
  guns: [number, number, number][]
  /** Muzzle of the firing picture where the two armies carry different weapons: red, teal. */
  muzzle?: [number, number, number][]
  /** Sprite set used while `entity.deployed`. */
  deployed?: string; deployedGuns?: [number, number, number][]; deployedFilm?: Film
  /** Death: a corpse for flesh, a wreck or a ruin for the rest. See REMAINS. */
  remains: string
  /** Chimneys that smoke: [x east, y north, up]. Buildings only. */
  smoke?: [number, number, number][]
  /** Lights: [x east, y north, up, radius px, colour]. Buildings only. */
  lights?: [number, number, number, number, number][]
}
/** People: the three deaths of art3d/pose.py (TIMES), two for each person. */
const DEATHS: Record<string, Death> = {
  ventre: { t: [0.06, 0.12, 0.16, 0.1, 0.28, 0.22, 0.11, 0.07, 0.07], at: [30, 0], push: 0.25, down: 6 },
  poitrine: { t: [0.05, 0.06, 0.07, 0.07, 0.06, 0.08, 0.25, 0.12, 0.25], at: [-85, 0], push: 1, down: 3 },
  gorge: { t: [0.07, 0.16, 0.18, 0.18, 0.18, 0.14, 0.12, 0.08, 0.07], at: [27, 85], push: 0.25, down: 6 },
}
const WHO = [['ventre', 'poitrine'], ['poitrine', 'gorge'], ['gorge', 'ventre']]
/** Rest of the people in the ranks: a breath; a stretch, a look round, a drink. */
const REST: Film['repos'] = { n: 8, still: [0, 1.1, 1, 1.1], every: 5.5, scenes: [{ odds: 0.3, reel: [2, 0.24, 3, 1.3, 2, 0.26] }, { odds: 0.32, reel: [4, 1.25, 0, 0.16, 5, 1.35] }, { odds: 0.23, reel: [7, 0.35, 6, 1.1, 7, 0.4, 6, 0.9, 7, 0.55] }] }
/** Fires, is thrown back, brings the weapon down, rams, swings it up again just in time. */
const PELERIN: Film = { tir: { n: 8, kick: [0, 0.06, 1, 0.07, 2, 0.11, 3, 0.14], loop: [4, 0.14, 5, 0.14], rise: [6, 0.15, 7, 0.12], ready: [6, 0.12, 7, 0.12], aim: 0, hold: 0.38 }, repos: REST, deaths: DEATHS, who: WHO }
/** Throws, hauls the line in hand over hand, catches the harpoon, brings it back over the shoulder. */
export const HARPON: Film = { tir: { n: 8, kick: [1, 0.12, 2, 0.22], loop: [3, 0.24, 4, 0.24], rise: [5, 0.28, 6, 0.18, 7, 0.16], ready: [6, 0.14, 7, 0.14], aim: 0, hold: 1.8 }, repos: REST, deaths: DEATHS, who: WHO }
/** Films of the other units, each to be used once its new sets are packed (see the lines kept beside: walk counts, strides and muzzles change with them). */
export const FILMS = {
  fossoyeuse: { tir: { n: 8, kick: [5, 0.08], steady: [0, 0.16, 1, 0.1, 2, 0.18, 3, 0.16, 4, 0.08, 5, 0.08, 6, 0.14, 7, 0.18], aim: 0, hold: 0.5 }, repos: REST, who: WHO, deaths: {
    ventre: { t: [0.07, 0.12, 0.14, 0.3, 0.26, 0.34, 0.09, 0.1, 0.09], at: [30, 0], push: 0.25, down: 6 }, poitrine: { t: [0.06, 0.08, 0.1, 0.3, 0.34, 0.08, 0.1, 0.08, 0.1], at: [-85, 0], push: 0.5, down: 5 } } },
  /** The blade lands on picture 5: the blow is drawn back out of the end of the wait. */
  penitent: { tir: { n: 10, kick: [5, 0.07, 6, 0.07, 7, 0.11, 8, 0.16, 9, 0.13], rise: [0, 0.12, 1, 0.1, 2, 0.1, 3, 0.18, 4, 0.06], aim: 0, hold: 0.54 }, repos: { n: 8, still: [0, 1.1, 1, 1.1], every: 7, scenes: [{ odds: 0.4, reel: [2, 0.5, 3, 1.8, 4, 0.35, 5, 0.9] }, { odds: 0.35, reel: [6, 0.28, 7, 0.28, 6, 0.28, 7, 0.28] }] }, chute: { t: [0.07, 0.14, 0.13, 0.16, 0.45, 0.16, 0.22, 0.1, 0.08], boom: 8, stays: true } },
  leger: { tir: { n: 6, kick: [1, 0.05, 2, 0.08, 3, 0.1, 4, 0.12, 5, 0.15], aim: 0, hold: 0.5 }, repos: { n: 6, still: [0, 0.42, 1, 0.42, 2, 0.42, 3, 0.42, 4, 0.42, 5, 0.42], every: 60, scenes: [] } },
  goeland: { tir: { n: 6, kick: [1, 0.05, 2, 0.08, 3, 0.1, 4, 0.12, 5, 0.15], aim: 0, hold: 0.5 } },
  brulesel: { tir: { n: 6, kick: [1, 0.1], steady: [1, 0.1, 2, 0.1, 3, 0.1, 4, 0.1], aim: 0, hold: 0.3 }, repos: { n: 6, still: [0, 0.42, 1, 0.42, 2, 0.42, 3, 0.42, 4, 0.42, 5, 0.42], every: 60, scenes: [] } },
  lourd: { tir: { n: 6, kick: [0, 0.05, 1, 0.09, 2, 0.1, 3, 0.12, 4, 0.14, 5, 0.14], aim: 5, hold: 0.64 }, repos: { n: 6, still: [0, 0.7, 1, 0.7, 2, 0.3, 3, 0.12, 4, 0.3, 5, 0.25], every: 60, scenes: [] } },
  ancre: { tir: { n: 8, kick: [0, 0.05, 1, 0.08, 2, 0.12, 3, 0.14, 4, 0.45, 5, 0.45], rise: [6, 0.6, 7, 0.4], aim: 5, hold: 1.29 }, repos: { n: 6, still: [0, 0.7, 1, 0.7, 2, 0.3, 3, 0.12, 4, 0.3, 5, 0.25], every: 60, scenes: [] } },
  racleuse: { racle: { n: 8, reel: [0, 0.12, 1, 0.07, 2, 0.12, 3, 0.2, 4, 0.1, 5, 0.12, 6, 0.15, 7, 0.15] }, repos: { n: 6, still: [0, 0.7, 1, 0.7, 2, 0.3, 3, 0.12, 4, 0.3, 5, 0.25], every: 60, scenes: [] } },
  /** One long bolt action, then a long aim. */
  veuve: { tir: { n: 8, kick: [0, 0.05, 1, 0.07, 2, 0.17, 3, 0.25, 4, 0.25, 5, 0.25, 6, 0.15, 7, 0.2], aim: 0, hold: 1.39 }, repos: REST, who: WHO, deaths: {
    poitrine: { t: [0.06, 0.08, 0.08, 0.09, 0.1, 0.09, 0.07, 0.06, 0.08], at: [-85, 0], push: 0.5, down: 6 }, gorge: { t: [0.1, 0.22, 0.42, 0.3, 0.34, 0.4, 0.1, 0.16, 0.09], at: [27, 85], push: 0.25, down: 7 } } },
  ossuaire: { tir: { n: 8, kick: [0, 0.03, 1, 0.1, 2, 0.1, 3, 0.16, 4, 0.3, 5, 0.2, 6, 0.2, 7, 0.3], aim: 0, hold: 1.39 }, repos: { n: 8, still: [0, 0.42, 1, 0.42, 2, 0.42, 3, 0.42, 4, 0.42, 5, 0.42, 6, 0.42, 7, 0.42], every: 60, scenes: [] }, chute: { t: [0.1, 0.14, 0.16, 0.28, 0.7, 0.16, 0.13, 0.08, 0.14], boom: 7 } },
} satisfies Record<string, Film>
/** Sprite set of a def: `${id}-red` or `${id}-teal`, its shadow in `${set}-ombre`, both keyed `FF-HH`. */
export const LOOKS: Record<string, Look> = {
  pelerin: { mid: 0.5, walk: 16, pace: 9, heads: 16, film: PELERIN, poses: { chute: 3 }, stride: 90, strides: [96.7, 73.1, 85.8, 96, 85.2, 74.3], kinds: 3, scale: 1, top: 1.7, guns: [[1.14, -0.25, 1]], muzzle: [[1.14, -0.25, 1], [1.75, -0.32, 0.87]], remains: 'mort' },
  harponneur: { mid: 0.5, walk: 16, pace: 9, heads: 16, film: HARPON, poses: { chute: 3 }, stride: 90, strides: [95.5, 98.4, 78.7, 80.6, 75.9, 92.6], kinds: 3, scale: 1, top: 1.7, guns: [[1.1, -0.1, 1.35]], remains: 'mort' },
  fossoyeuse: { mid: 0.5, walk: 16, pace: 6, heads: 16, film: FILMS.fossoyeuse, kinds: 3, stride: 89, strides: [89, 101, 69], scale: 1, top: 1.8, guns: [[-0.6, 1, 2]], remains: 'mort' },
  veuve: { mid: 0.5, walk: 16, pace: 6, heads: 16, film: FILMS.veuve, kinds: 3, stride: 104, strides: [104, 104, 104], scale: 1, top: 2.1, guns: [[2.04, -0.14, 1.11]], remains: 'mort' },
  arche: { mid: 1.5, walk: 8, pace: 0, heads: 16, stride: 57, film: { repos: { n: 6, still: [0, 0.5, 1, 0.5, 2, 0.7, 3, 0.9, 4, 0.5, 5, 0.5], every: 60, scenes: [] } }, scale: 1, top: 3.9, guns: [], remains: 'epave-lourd' },
  racleuse: { mid: 0.8, walk: 8, pace: 0, heads: 16, film: FILMS.racleuse, stride: 57, scale: 1, top: 3.2, guns: [], remains: 'epave-lourd' },
  skiff: { mid: 1, walk: 8, pace: 0, heads: 16, film: FILMS.leger, stride: 54, scale: 1, top: 3, guns: [[1.25, 0, 1]], remains: 'epave-leger' },
  brulesel: { mid: 0.8, walk: 8, pace: 0, heads: 16, film: FILMS.brulesel, stride: 55, scale: 1, top: 2.7, guns: [[1.75, 0, 0.75]], remains: 'epave-leger' },
  carene: { mid: 0.6, walk: 8, pace: 0, heads: 16, film: FILMS.lourd, stride: 57, scale: 1, top: 3.1, guns: [[1.26, 0, 1.97]], muzzle: [[1.26, 0, 1.97], [1.13, 0, 1.87]], remains: 'epave-lourd' },
  corne: { mid: 1, walk: 8, pace: 0, heads: 16, film: FILMS.leger, stride: 53, scale: 1, top: 2.9, guns: [[1.15, 0, 2.05]], remains: 'epave-leger' },
  bombarde: { mid: 1, walk: 8, pace: 0, heads: 16, film: FILMS.lourd, stride: 57, scale: 1, top: 2.6, guns: [[0.15, 0, 1.86]], deployed: 'bombarde-ancre', deployedGuns: [[0.06, 0, 2.24]], deployedFilm: FILMS.ancre, remains: 'epave-lourd' },
  penitent: { mid: 1.2, walk: 16, pace: 6, heads: 16, film: FILMS.penitent, stride: 143, strides: [143], scale: 1, top: 3, guns: [[2.4, 0, 1.2]], remains: 'epave-lourd' },
  goeland: { mid: 2, walk: 8, pace: 11, heads: 16, film: FILMS.goeland, scale: 1, top: 4.8, guns: [[0.95, 0.24, 3.85], [0.95, -0.24, 3.85]], remains: 'epave-leger' },
  ossuaire: { mid: 2.3, walk: 16, pace: 3, heads: 16, film: FILMS.ossuaire, stride: 176, strides: [176], scale: 1, top: 5.2, guns: [[2.3, 1.75, 2.5], [2.3, 2.15, 2.5], [2.3, 1.95, 2.75]], remains: 'epave-colosse' },
  nef: { mid: 2, walk: 1, pace: 0, heads: 1, scale: 1, top: 6.6, guns: [], remains: 'ruine-grande', smoke: [[1, 0.45, 2.5]], lights: [[-2.55, -1.9, 0.6, 280, 0xff7a30], [-2.55, -1.6, 2.6, 160, 0xff5a24]] },
  condenseur: { mid: 1.8, walk: 1, pace: 0, heads: 1, scale: 1, top: 4.6, guns: [], remains: 'ruine-petite', lights: [[0, -0.4, 1.4, 200, 0x28d8d0]] },
  comptoir: { mid: 1.6, walk: 1, pace: 0, heads: 1, scale: 1, top: 5.4, guns: [], remains: 'ruine-grande', smoke: [[-0.22, 0.56, 2.9]], lights: [[-1.2, -1, 2.3, 210, 0xff7a30], [1.45, -1.92, 1.1, 120, 0xffc890], [2.86, -0.08, 2.15, 110, 0xffc890]] },
  saline: { mid: 1.2, walk: 1, pace: 0, heads: 1, scale: 1, top: 4.2, guns: [], remains: 'ruine-grande', smoke: [[-2.2, 1.75, 3.9], [-1.55, 1.75, 3.2]], lights: [[-1.15, -0.9, 0.7, 230, 0xff6a28]] },
  dortoir: { mid: 1, walk: 1, pace: 0, heads: 1, scale: 1, top: 3, guns: [], remains: 'ruine-grande', smoke: [[-1.5, 0.95, 3]], lights: [[-0.8, -1.75, 0.5, 220, 0xff7a30]] },
  chantier: { mid: 1.4, walk: 1, pace: 0, heads: 1, scale: 1, top: 4.4, guns: [], remains: 'ruine-grande', smoke: [[-2.5, 1.9, 3.2]], lights: [[-1.5, 0.1, 0.6, 200, 0xff7a30], [2.5, -2.15, 1.05, 120, 0xffc890]] },
  phare: { mid: 1.8, walk: 1, pace: 0, heads: 1, scale: 1, top: 5.6, guns: [[0, 0, 3.9]], remains: 'ruine-petite', lights: [[0, 0, 3.9, 210, 0xffa050]] },
  forge: { mid: 1.6, walk: 1, pace: 0, heads: 1, scale: 1, top: 4.8, guns: [], remains: 'ruine-grande', smoke: [[-1.6, 1.2, 4.2], [-0.8, 1.45, 3.7], [1.5, 1.2, 3.1]], lights: [[0, -1.3, 0.6, 300, 0xff5a1c]] },
  citerne: { mid: 2.2, walk: 3, pace: 0, heads: 1, scale: 1, top: 5, guns: [], remains: '' }, // scenery of a mission: frames are states, not steps
  vanne: { mid: 1, walk: 2, pace: 0, heads: 1, scale: 1, top: 3, guns: [], remains: '' },
  reliquaire: { mid: 2, walk: 1, pace: 0, heads: 1, scale: 1, top: 6.4, guns: [], remains: 'ruine-petite', lights: [[0, -1.2, 1.3, 220, 0xd8f4ff], [0, -1.8, 0.2, 170, 0xffa050]] },
}
/** What the dead leave. Ground shadow is baked in, so draw them as decals; there is no `-ombre` set.
 *  `mort` has one set per army (`mort-red`, `mort-teal`); the others are burnt and neutral. Key `00-HH`, HH < heads, picked at random. */
export const REMAINS: Record<string, { mid: number; heads: number; army: boolean }> = {
  mort: { mid: 0.1, heads: 6, army: true },
  'epave-leger': { mid: 0.6, heads: 4, army: false },
  'epave-lourd': { mid: 0.6, heads: 4, army: false },
  'epave-colosse': { mid: 1, heads: 2, army: false },
  'ruine-petite': { mid: 0.6, heads: 1, army: false },
  'ruine-grande': { mid: 0.6, heads: 1, army: false },
}
/** Until its own model is baked, a building may borrow a kin's picture (KIN in sheets.ts) at another size. */
const shrunk = (l: Look, k: number): Look => ({ ...l, scale: k, mid: l.mid * k, top: l.top * k, smoke: l.smoke?.map(([x, y, z]) => [x * k, y * k, z * k]), lights: l.lights?.map(([x, y, z, r, c]) => [x * k, y * k, z * k, r * k, c]) })
export const BORROWED: Record<string, Look> = { comptoir: shrunk(LOOKS.nef, 0.62) }
