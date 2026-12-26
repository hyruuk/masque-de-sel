/** Share of the full speed when the pointer has been held against an edge for `t` seconds: nothing at first, so that aiming near the edge moves nothing, then slow, then faster. */
export const push = (t: number, boxing = false) => t < 0.25 ? 0 : boxing ? 0.25 : 0.25 + 0.5 * Math.min(1, (t - 0.25) / 1.5) ** 2
