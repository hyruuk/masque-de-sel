// How long one step takes with 400 units at war on the largest map. node tools/pace.mjs [map]. Goal: 99 % of the steps under 3 ms.
import { World } from '../src/sim/world.ts'
import { createAI } from '../src/sim/ai.ts'
import { MAPS } from '../src/sim/maps.ts'
import { D } from '../src/sim/defs.ts'
import { CELL } from '../src/sim/types.ts'
/** Time spent by this thread only: other programs on the machine do not count. */
const clock = () => { const u = process.threadCpuUsage(); return (u.user + u.system) / 1000 }
/** How many times slower than when it is idle the machine is now: a fixed sum against its best time ever seen here (memory-bound like the game). */
const field = new Float64Array(1 << 21).map((_, i) => i % 97); const load = () => { const s = clock(); let x = 0; for (let r = 0; r < 6; r++) for (let i = 0; i < field.length; i++) x += field[(i * 7919) & 0x1fffff] * (x > 1e9 ? -1 : 1); field[0] = x % 3; return clock() - s }
load(); load()
const map = MAPS[process.argv[2] ?? 'estran'], kinds = ['pelerin', 'harponneur', 'pelerin', 'carene', 'skiff', 'brulesel', 'pelerin', 'penitent', 'corne', 'harponneur']
for (const thinks of [false, true]) {
  const w = new World(map, 3), ids = [[], []], ais = [createAI(0, 'corsaire', 4), createAI(1, 'corsaire', 5)], mid = { x: map.w / 2, y: map.h / 2 }, ms = [], mind = [], busy = []
  for (const a of [0, 1]) for (let k = 0; k < 200; k++) ids[a].push(w.spawn(D[kinds[k % 10]], a, (map.starts[a].x + (k % 20 - 10) * 1.2) * CELL, (map.starts[a].y + (a ? 5 : -20) + Math.floor(k / 20) * 1.4) * CELL))
  for (let t = 0; t < 3000; t++) {
    if (thinks) { const q = clock(); for (const ai of ais) ai.think(w); mind.push(clock() - q) }
    else if (t % 400 === 0) for (const a of [0, 1]) { const o = map.starts[1 - a], far = t % 800 ? o : mid; w.order({ player: a, army: a, kind: 'amove', units: ids[a], x: far.x * CELL, y: far.y * CELL }) }
    if (t % 300 === 0) busy.push(load())
    const s = clock(); w.step(); ms.push([clock() - s, t])
  }
  const q = ms.map(m => m[0]).sort((a, b) => a - b), at = (l, p) => l[Math.floor((l.length - 1) * p)].toFixed(2)
  busy.sort((a, b) => a - b); console.log(`calibration ${busy[0].toFixed(0)}..${busy[5].toFixed(0)} ms, ${map.id} ${thinks ? 'two AIs' : 'orders'}: step median ${at(q, 0.5)}, 99 % ${at(q, 0.99)}, worst ${ms.sort((a, b) => b[0] - a[0]).slice(0, 6).map(m => `${m[1]}:${m[0].toFixed(1)}`).join(' ')} ms, ${w.entities.size} left${thinks ? `, thought 99 % ${at(mind.sort((a, b) => a - b), 0.99)}, worst ${at(mind, 1)}` : ''}`)
}
