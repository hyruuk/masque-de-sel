// How each def is drawn. Written by the modeller; art3d/bake.py reads `mid` and `walk` from here, so keep one def per line.
// Model units: 1 = 1 cell = 62 px. A point at height z is drawn at y * K - z * LIFT.
export interface Look {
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
  /** Pictures per person in each pose set, `<id>-<pose>-<army>`: tir (aim, recoil, recovery), repos (stand, look round), chute (falling dead), racle (digging). */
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
  /** Sprite set used while `entity.deployed`. */
  deployed?: string; deployedGuns?: [number, number, number][]
  /** Death: a corpse for flesh, a wreck or a ruin for the rest. See REMAINS. */
  remains: string
  /** Chimneys that smoke: [x east, y north, up]. Buildings only. */
  smoke?: [number, number, number][]
  /** Lights: [x east, y north, up, radius px, colour]. Buildings only. */
  lights?: [number, number, number, number, number][]
}
/** Sprite set of a def: `${id}-red` or `${id}-teal`, its shadow in `${set}-ombre`, both keyed `FF-HH`. */
export const LOOKS: Record<string, Look> = {
  pelerin: { mid: 0.5, walk: 12, pace: 9, heads: 16, poses: { tir: 3, repos: 2, chute: 3 }, stride: 90, kinds: 3, scale: 1, top: 1.7, guns: [[1.05, -0.15, 1.25]], remains: 'mort' },
  harponneur: { mid: 0.5, walk: 12, pace: 9, heads: 16, poses: { tir: 3, repos: 2, chute: 3 }, stride: 90, kinds: 3, scale: 1, top: 1.7, guns: [[1.3, -0.25, 1.2]], remains: 'mort' },
  fossoyeuse: { mid: 0.5, walk: 4, pace: 6, heads: 16, scale: 1, top: 1.8, guns: [[0.6, 0.3, 0.9]], remains: 'mort' },
  veuve: { mid: 0.5, walk: 4, pace: 6, heads: 16, scale: 1, top: 2.1, guns: [[1.6, 0, 1.25]], remains: 'mort' },
  racleuse: { mid: 0.8, walk: 4, pace: 0, heads: 16, poses: { racle: 4 }, stride: 19, scale: 1, top: 2.2, guns: [], remains: 'epave-lourd' },
  skiff: { mid: 1, walk: 4, pace: 0, heads: 16, stride: 18, scale: 1, top: 3, guns: [[1.2, 0, 0.95]], remains: 'epave-leger' },
  brulesel: { mid: 0.8, walk: 4, pace: 0, heads: 16, stride: 18, scale: 1, top: 2, guns: [[1.7, 0, 0.75]], remains: 'epave-leger' },
  carene: { mid: 0.6, walk: 4, pace: 0, heads: 16, stride: 19, scale: 1, top: 2.3, guns: [[1.9, 0, 1.68]], remains: 'epave-lourd' },
  corne: { mid: 1, walk: 4, pace: 0, heads: 16, stride: 18, scale: 1, top: 2.7, guns: [[1.5, 0, 2]], remains: 'epave-leger' },
  bombarde: { mid: 1, walk: 4, pace: 0, heads: 16, stride: 19, scale: 1, top: 2.3, guns: [[1.3, 0, 1.7]], deployed: 'bombarde-ancre', deployedGuns: [[0.6, 0, 2.4]], remains: 'epave-lourd' },
  penitent: { mid: 1.2, walk: 8, pace: 6, heads: 16, stride: 104, scale: 1, top: 3, guns: [[1.1, 0, 1.1]], remains: 'epave-lourd' },
  goeland: { mid: 2, walk: 6, pace: 8, heads: 16, scale: 1, top: 4.8, guns: [[0.9, 0, 3.9]], remains: 'epave-leger' },
  ossuaire: { mid: 2.3, walk: 4, pace: 3, heads: 16, scale: 1, top: 5.2, guns: [[2.3, 1.75, 2.5], [2.3, 2.15, 2.5], [2.3, 1.95, 2.75]], remains: 'epave-colosse' },
  nef: { mid: 2, walk: 1, pace: 0, heads: 1, scale: 1, top: 6.6, guns: [], remains: 'ruine-grande', smoke: [[1, 0.45, 2.5]], lights: [[-2.55, -1.9, 0.6, 280, 0xff7a30], [-2.55, -1.6, 2.6, 160, 0xff5a24]] },
  condenseur: { mid: 1.8, walk: 1, pace: 0, heads: 1, scale: 1, top: 4.6, guns: [], remains: 'ruine-petite', lights: [[0, -0.4, 1.4, 200, 0x28d8d0]] },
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
