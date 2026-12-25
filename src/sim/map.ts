// The first battlefield. Model space is the one used in art3d/scene.py (y up); the ground is in pixels (y down).
export const PPU = 62
export const MAP_W = 52 * PPU, MAP_H = 36 * PPU
export const gx = (x: number) => Math.round((x + 26) * PPU), gy = (y: number) => Math.round((17 - y) * PPU)
export interface Building { id: string; x: number; y: number }
const at = (id: string, x: number, y: number): Building => ({ id, x: gx(x), y: gy(y) })
export const BUILDINGS: Building[] = [at('nef', -9, 4.2), at('condenseur', -14.2, -3.4), at('saline', -7, -5.2), at('dortoir', 0.4, 3.6)]
export const TOWERS = [at('phare', 1.6, -3), at('phare', 5.4, 6.3)]
/** Round obstacles: x, y, radius in ground pixels. */
export const BLOCKS: [number, number, number][] = ([
  [-12.2, 4.8, 2.3], [-9.6, 4.2, 2.2], [-6.6, 3.3, 1.9], [-14.2, -3.4, 2.2], [-8.2, -4.4, 2.3], [-5.3, -5.3, 1.8], [-1, 4, 1.6], [0.6, 3.6, 1.6], [2.2, 3, 1.5],
  [7.9, -8.6, 2.1], [10.5, -8.6, 2.5], [13.1, -8.6, 2.1],
] as [number, number, number][]).map(([x, y, r]) => [gx(x), gy(y), r * PPU])
export const SALT = { x: gx(1.6), y: gy(-10.2) }, DOCK = { x: gx(-3.2), y: gy(-7.6) }
export const RALLY = { x: gx(3.4), y: gy(0.6) }
/** Northern cliff: nothing walks above this line. */
export const minY = (x: number) => Math.max(60, gy(0.35 * (x / PPU - 26) + 11.4))
