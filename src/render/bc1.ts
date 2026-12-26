/** Packs an opaque picture as BC1 (S3TC DXT1), the format graphics cards read directly: half a byte per pixel, an eighth of the plain size.
 *  Gives the picture and all its smaller versions, largest first. The picture is first laid in a square of `size` px (a power of two), its last row and column repeated.
 *  Runs inside the decoding worker, which receives it as text: it may use nothing from outside itself. */
export function pack(rgba: Uint8Array | Uint8ClampedArray, w: number, h: number, size: number): Uint8Array[] {
  let n = size, px = new Uint8Array(n * n * 4)
  for (let y = 0; y < n; y++) {
    const from = Math.min(y, h - 1) * w * 4, to = y * n * 4; px.set(rgba.subarray(from, from + Math.min(w, n) * 4), to)
    for (let x = w; x < n; x++) { px[to + x * 4] = rgba[from + w * 4 - 4]; px[to + x * 4 + 1] = rgba[from + w * 4 - 3]; px[to + x * 4 + 2] = rgba[from + w * 4 - 2] }
  }
  const out: Uint8Array[] = [], R = new Float32Array(16), G = new Float32Array(16), B = new Float32Array(16), pick = new Uint8Array(16), clamp = (v: number, top: number) => v <= 0 ? 0 : v >= top ? top : (v + 0.5) | 0
  for (;;) {
    const side = Math.max(1, n >> 2), blocks = new Uint8Array(side * side * 8)
    for (let by = 0, o = 0; by < side; by++) for (let bx = 0; bx < side; bx++, o += 8) {
      let mr = 0, mg = 0, mb = 0
      for (let i = 0; i < 16; i++) { const p = (Math.min(n - 1, by * 4 + (i >> 2)) * n + Math.min(n - 1, bx * 4 + (i & 3))) * 4; mr += R[i] = px[p]; mg += G[i] = px[p + 1]; mb += B[i] = px[p + 2] }
      mr /= 16; mg /= 16; mb /= 16
      let rr = 0, rg = 0, rb = 0, gg = 0, gb = 0, bb = 0; for (let i = 0; i < 16; i++) { const r = R[i] - mr, g = G[i] - mg, b = B[i] - mb; rr += r * r; rg += r * g; rb += r * b; gg += g * g; gb += g * b; bb += b * b }
      let ar = 0.6, ag = 0.7, ab = 0.5; for (let k = 0; k < 3; k++) { const r = ar * rr + ag * rg + ab * rb, g = ar * rg + ag * gg + ab * gb, b = ar * rb + ag * gb + ab * bb, l = Math.sqrt(r * r + g * g + b * b); if (l < 1e-6) break; ar = r / l; ag = g / l; ab = b / l } // the line along which the 16 colours spread
      let lo = 1e9, hi = -1e9; for (let i = 0; i < 16; i++) { const t = (R[i] - mr) * ar + (G[i] - mg) * ag + (B[i] - mb) * ab; if (t < lo) lo = t; if (t > hi) hi = t }
      const trim = (hi - lo) / 24; lo += trim; hi -= trim
      let r0 = mr + ar * hi, g0 = mg + ag * hi, b0 = mb + ab * hi, r1 = mr + ar * lo, g1 = mg + ag * lo, b1 = mb + ab * lo, c0 = 0, c1 = 0, bits = 0, best = 1e12, b_0 = 0, b_1 = 0
      for (let pass = 0; pass < 2; pass++) {
        const q0r = clamp(r0 * 31 / 255, 31), q0g = clamp(g0 * 63 / 255, 63), q0b = clamp(b0 * 31 / 255, 31), q1r = clamp(r1 * 31 / 255, 31), q1g = clamp(g1 * 63 / 255, 63), q1b = clamp(b1 * 31 / 255, 31); c0 = q0r << 11 | q0g << 5 | q0b; c1 = q1r << 11 | q1g << 5 | q1b
        const Ar = q0r * 255 / 31, Ag = q0g * 255 / 63, Ab = q0b * 255 / 31, dr = q1r * 255 / 31 - Ar, dg = q1g * 255 / 63 - Ag, db = q1b * 255 / 31 - Ab, l = dr * dr + dg * dg + db * db, f = l ? 3 / l : 0; let err = 0
        for (let i = 0; i < 16; i++) { const r = R[i] - Ar, g = G[i] - Ag, b = B[i] - Ab, t = clamp((r * dr + g * dg + b * db) * f, 3), k = t / 3, er = r - dr * k, eg = g - dg * k, eb = b - db * k; pick[i] = t; err += er * er + eg * eg + eb * eb }
        if (err < best) { best = err; b_0 = c0; b_1 = c1; const turn = c0 < c1; bits = 0; if (c0 !== c1) for (let i = 15; i >= 0; i--) { const t = turn ? 3 - pick[i] : pick[i]; bits = bits << 2 | (t === 0 ? 0 : t === 3 ? 1 : t + 1) } } // first colour, last colour, then the two between
        if (pass || best < 300) break
        // Given who sits where, the two ends that fit best
        let aa = 0, xx = 0, ax = 0, pr = 0, pg = 0, pb = 0, sr = 0, sg = 0, sb = 0; for (let i = 0; i < 16; i++) { const x = pick[i] / 3, a = 1 - x; aa += a * a; xx += x * x; ax += a * x; pr += a * R[i]; pg += a * G[i]; pb += a * B[i]; sr += x * R[i]; sg += x * G[i]; sb += x * B[i] }
        const det = aa * xx - ax * ax; if (Math.abs(det) < 1e-4) break; r0 = (pr * xx - sr * ax) / det; g0 = (pg * xx - sg * ax) / det; b0 = (pb * xx - sb * ax) / det; r1 = (sr * aa - pr * ax) / det; g1 = (sg * aa - pg * ax) / det; b1 = (sb * aa - pb * ax) / det
      }
      const a = b_0 > b_1 ? b_0 : b_1, z = b_0 > b_1 ? b_1 : b_0; blocks[o] = a; blocks[o + 1] = a >> 8; blocks[o + 2] = z; blocks[o + 3] = z >> 8; blocks[o + 4] = bits; blocks[o + 5] = bits >> 8; blocks[o + 6] = bits >> 16; blocks[o + 7] = bits >>> 24
    }
    out.push(blocks); if (n === 1) return out
    const m = n >> 1, next = new Uint8Array(m * m * 4); for (let y = 0, t = 0; y < m; y++) for (let x = 0; x < m; x++, t += 4) { const p = (y * 2 * n + x * 2) * 4, q = p + n * 4; for (let c = 0; c < 3; c++) next[t + c] = (px[p + c] + px[p + 4 + c] + px[q + c] + px[q + 4 + c] + 2) >> 2 }
    px = next; n = m
  }
}
