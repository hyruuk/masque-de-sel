// Proves that every map is playable: large vehicles pass, both sides walk the same distances, nothing is out of reach.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import type { MapData } from '../src/sim/types.ts'

const LARGE = 2.02 // cells: radius of the widest unit (Ossuaire, 125 px)
const load = (id: string): MapData => JSON.parse(readFileSync(new URL(`../maps/${id}.json`, import.meta.url), 'utf8'))

/** Cells whose centre keeps a disc of radius r clear of blocked cells. */
function clear(m: MapData, r: number, hover = false): Uint8Array {
  const out = new Uint8Array(m.w * m.h), k = Math.ceil(r)
  const bad = (x: number, y: number) => x < 0 || y < 0 || x >= m.w || y >= m.h || m.terrain[y][x] === '#' || (!hover && m.terrain[y][x] === '~')
  for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) {
    let ok = !bad(x, y)
    for (let dy = -k; ok && dy <= k; dy++) for (let dx = -k; ok && dx <= k; dx++)
      if (Math.hypot(Math.max(0, Math.abs(dx) - .5), Math.max(0, Math.abs(dy) - .5)) < r && bad(x + dx, y + dy)) ok = false
    out[y * m.w + x] = ok ? 1 : 0
  }
  return out
}
function walk(m: MapData, free: Uint8Array, sx: number, sy: number): Float64Array {
  const d = new Float64Array(m.w * m.h).fill(Infinity); let front = [sy * m.w + sx]; d[front[0]] = 0
  while (front.length) { // relaxation until nothing improves
    const next: number[] = []
    for (const i of front) for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const x = i % m.w + dx, y = (i / m.w | 0) + dy, j = y * m.w + x
      if (x < 0 || y < 0 || x >= m.w || y >= m.h || !free[j]) continue
      const q = d[i] + Math.hypot(dx, dy); if (q < d[j] - 1e-9) { d[j] = q; next.push(j) }
    }
    front = next
  }
  return d
}
const near = (m: MapData, d: Float64Array, x: number, y: number, r: number) => {
  let best = Infinity, k = Math.ceil(r)
  for (let dy = -k; dy <= k; dy++) for (let dx = -k; dx <= k; dx++) if (Math.hypot(dx, dy) <= r && y + dy >= 0 && y + dy < m.h && x + dx >= 0 && x + dx < m.w) best = Math.min(best, d[(y + dy) * m.w + x + dx])
  return best
}

for (const id of ['estran', 'recif', 'naufrage', 'estran-ancien', 'recif-ancien', 'naufrage-ancien']) test(`map ${id}`, () => {
  const m = load(id); assert.equal(m.id, id); assert.equal(m.terrain.length, m.h)
  for (const r of m.terrain) assert.match(r, new RegExp(`^[.,#~]{${m.w}}$`))
  const free = clear(m, LARGE), D = m.starts.map(s => walk(m, free, s.x, s.y)), at = (d: Float64Array, p: { x: number; y: number }, r: number) => near(m, d, p.x, p.y, r)
  const road = at(D[0], m.starts[1], 0); assert.ok(road < Infinity, 'large vehicles cannot go from base to base')
  for (const [what, list, reach] of [['salt', m.salt, 2], ['relic', m.relics, 3], ['wreck', m.wrecks, 1.5]] as const) for (const p of list) for (const d of D)
    assert.ok(at(d, p, reach) < Infinity, `${what} ${p.x},${p.y} out of reach`)
  for (const s of m.salt) assert.ok('.,'.includes(m.terrain[s.y][s.x]), `salt ${s.x},${s.y} in ${m.terrain[s.y][s.x]}`)
  if (!id.endsWith('ancien')) { // the skirmish maps: places for a second base, equally far for both sides, on level ground, beside salt, with a wide way in
    const S = m.sites ?? [], roomy = walk(m, clear(m, 4.9), m.starts[0].x, m.starts[0].y); assert.ok(S.length >= 6 && S.length % 2 === 0)
    for (const [i, s] of S.entries()) {
      for (let y = s.y - 6; y < s.y + 6; y++) for (let x = s.x - 7; x < s.x + 7; x++) assert.ok(m.terrain[y][x] === '.' && !m.salt.some(q => q.x === x && q.y === y), `site ${s.x},${s.y}: cell ${x},${y} is taken`)
      const rich = m.salt.filter(q => Math.hypot(q.x - s.x, q.y - s.y) < 24).reduce((a, q) => a + q.amount, 0); assert.ok(rich >= 16000, `site ${s.x},${s.y}: only ${rich} salt`)
      assert.ok(near(m, roomy, s.x, s.y, 1) < Infinity, `site ${s.x},${s.y}: no way in 10 cells wide`); assert.ok(Math.abs(at(D[i % 2], s, 0) - at(D[1 - i % 2], S[i ^ 1], 0)) < 3, `site ${s.x},${s.y}: nearer for one side`)
    }
    for (const s of m.starts) assert.ok(S.filter(q => Math.hypot(q.x - s.x, q.y - s.y) < road * .5).length >= 3, 'three sites on each side')
    for (const p of [...m.relics, ...m.salt]) assert.ok(near(m, roomy, p.x, p.y, 7) < Infinity, `no road 10 cells wide to ${p.x},${p.y}`)
    console.log(`${id}: sites ${S.filter((_, i) => i % 2 === 0).map(s => at(D[0], s, 0).toFixed(0) + '/' + at(D[1], s, 0).toFixed(0)).join(' ')}, a pilgrim crosses in ${(road * 62 / 98).toFixed(0)} s`)
  }
  // Wide lanes: a passage 8 cells wide, without a break, to the other base, every lighthouse and every salt field.
  const wide = walk(m, clear(m, 3.9), m.starts[0].x, m.starts[0].y)
  assert.ok(near(m, wide, m.starts[1].x, m.starts[1].y, 3) < Infinity, 'no wide road from base to base')
  for (const p of [...m.relics, ...m.salt]) assert.ok(near(m, wide, p.x, p.y, 6) < Infinity, `no wide road to ${p.x},${p.y}`)
  // The clearing: at most 6 % of blocked cells within 16 cells of a Nef, the rim of the map aside.
  for (const s of m.starts) { let bad = 0, all = 0; for (let y = 4; y < m.h - 4; y++) for (let x = 4; x < m.w - 4; x++) if (Math.hypot(x - s.x, y - s.y) <= 16) { all++; if (!'.,'.includes(m.terrain[y][x])) bad++ }
    assert.ok(bad / all < .06, `clearing at ${s.x},${s.y}: ${bad} of ${all} cells blocked`) }
  // Fairness: same profile of distances to salt, relics and wrecks.
  const close = (a: number, b: number, tol: number, what: string) => assert.ok(Math.abs(a - b) <= tol * Math.max(a, b), `${what}: ${a.toFixed(1)} against ${b.toFixed(1)}`)
  const wealth = (d: Float64Array) => m.salt.reduce((a, p) => a + p.amount / (10 + at(d, p, 3)), 0) // the closer the better
  const mean = (d: Float64Array, list: readonly { x: number; y: number }[], n: number) => list.map(p => at(d, p, 3)).sort((a, b) => a - b).slice(0, n).reduce((a, b) => a + b, 0) / n
  close(mean(D[0], m.salt, 13), mean(D[1], m.salt, 13), .1, 'home field distance'); close(mean(D[0], m.salt, m.salt.length), mean(D[1], m.salt, m.salt.length), .1, 'mean salt distance')
  close(mean(D[0], m.relics, 1), mean(D[1], m.relics, 1), .1, 'nearest relic'); close(mean(D[0], m.relics, m.relics.length), mean(D[1], m.relics, m.relics.length), .1, 'mean relic distance')
  close(wealth(D[0]), wealth(D[1]), .1, 'salt weighted by nearness'); const closer = (i: 0 | 1) => m.salt.filter(p => at(D[i], p, 3) < at(D[1 - i], p, 3) - road * .15).reduce((a, p) => a + p.amount, 0)
  close(closer(0), closer(1), .1, 'salt on one\'s own side')
  // Room for the whole tech tree, one free cell around each building, near the start.
  for (const [i, s] of m.starts.entries()) {
    const used = new Set<number>(m.salt.map(q => q.y * m.w + q.x)); let placed = 0; const at = (x: number, y: number) => y * m.w + x
    for (let y = s.y - 3; y < s.y + 3; y++) for (let x = s.x - 5; x < s.x + 5; x++) used.add(at(x, y))
    for (const [w, h] of [[6, 5], [6, 5], [6, 4], [5, 4], [4, 4], [4, 3], [4, 3], [6, 5], [4, 3], [2, 2]]) {
      let best: [number, number, number] | null = null
      for (let y = 1; y + h < m.h; y++) for (let x = 1; x + w < m.w; x++) {
        let ok = D[i][at(x, y)] < 24 || near(m, D[i], x, y, 2) < 24
        for (let v = 0; ok && v < h; v++) for (let u = 0; ok && u < w; u++) if (m.terrain[y + v][x + u] !== '.' || used.has(at(x + u, y + v))) ok = false
        const q = Math.hypot(x + w / 2 - s.x, y + h / 2 - s.y); if (ok && (!best || q < best[0])) best = [q, x, y]
      }
      if (!best) continue
      placed++; for (let v = -1; v <= h; v++) for (let u = -1; u <= w; u++) used.add(at(best[1] + u, best[2] + v))
    }
    assert.ok(placed === 10, `base ${i}: only ${placed} of 10 buildings fit`)
  }
  const salted = new Set(m.salt.map(q => q.y * m.w + q.x))
  const salines = m.starts.map(s => { // Saline footprints, 6 x 5, clear of the Nef (8 x 5) and of the crystals
    let n = 0
    for (let y = 0; y + 5 <= m.h; y++) for (let x = 0; x + 6 <= m.w; x++) {
      if (Math.hypot(x + 3 - s.x, y + 2.5 - s.y) > 16 || (x < s.x + 4 && x + 6 > s.x - 4 && y < s.y + 3 && y + 5 > s.y - 2)) continue
      let ok = true; for (let v = 0; v < 5; v++) for (let u = 0; u < 6; u++) if (m.terrain[y + v][x + u] !== '.' || salted.has((y + v) * m.w + x + u)) ok = false
      if (ok) n++
    }
    return n
  })
  for (const n of salines) assert.ok(n >= 250, `only ${salines} places for a Saline`)
  console.log(`${id}: places for a Saline ${salines.join('/')}, road ${road.toFixed(0)}, home salt ${mean(D[0], m.salt, 13).toFixed(1)}/${mean(D[1], m.salt, 13).toFixed(1)}, relics ${m.relics.map(p => at(D[0], p, 3).toFixed(0) + '/' + at(D[1], p, 3).toFixed(0)).join(' ')}`)
})
