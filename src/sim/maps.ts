// Every map of maps/*.json, checked and ready to play. Works in the browser (through Vite) and in Node.
import type { MapData } from './types.ts'

declare global { interface ImportMeta { glob<T = unknown>(pattern: string | string[], options?: { eager?: boolean; import?: string; query?: string }): Record<string, T> } }

/** What is wrong with a map, in plain words. An empty list means it can be played. */
export function validateMap(m: MapData): string[] {
  const bad: string[] = [], say = (s: string) => { if (bad.length < 20) bad.push(s) }
  if (!m || typeof m !== 'object') return ['not an object']
  if (!m.id || !m.name) say('id and name are required')
  if (!(Number.isInteger(m.w) && Number.isInteger(m.h) && m.w >= 16 && m.h >= 16 && m.w <= 256 && m.h <= 256)) return [...bad, 'w and h must be integers from 16 to 256']
  if (!Array.isArray(m.terrain) || m.terrain.length !== m.h) return [...bad, `terrain must have ${m.h} rows`]
  m.terrain.forEach((row, y) => { if (typeof row !== 'string' || row.length !== m.w) say(`row ${y} must have ${m.w} characters`); else if (/[^.#~,]/.test(row)) say(`row ${y} has an unknown character`) })
  for (const key of ['starts', 'salt', 'relics', 'wrecks', 'decor'] as const) if (!Array.isArray(m[key])) say(`${key} must be a list`)
  if (bad.length) return bad
  const at = (x: number, y: number) => m.terrain[Math.floor(y)]?.[Math.floor(x)]
  const open = (x: number, y: number) => at(x, y) === '.' || at(x, y) === ','
  if (m.starts.length !== 2) say('two starts are required')
  m.starts.forEach((s, i) => { for (let y = s.y - 2; y < s.y + 3; y++) for (let x = s.x - 4; x < s.x + 4; x++) if (!open(x, y)) { say(`start ${i}: the Nef does not fit (cell ${x},${y})`); return } })
  m.salt.forEach((s, i) => { if (!open(s.x, s.y)) say(`salt ${i} is not on open ground`); if (!(Number.isInteger(s.amount) && s.amount > 0)) say(`salt ${i} has no amount`) })
  m.relics.forEach((s, i) => { if (!open(s.x, s.y)) say(`relic ${i} is not on open ground`) })
  m.wrecks.forEach((s, i) => { if (!open(s.x, s.y)) say(`wreck ${i} is not on open ground`); if (!Number.isInteger(s.salt)) say(`wreck ${i} has no salt amount`) })
  return bad
}

function load(): Record<string, MapData> {
  const node = typeof process !== 'undefined' && typeof process.getBuiltinModule === 'function'
  let raw: [string, unknown][]
  if (node) {
    const fs = process.getBuiltinModule('node:fs'), dir = new URL('../../maps/', import.meta.url)
    raw = fs.readdirSync(dir).filter(f => f.endsWith('.json')).sort().map(f => { try { return [f, JSON.parse(fs.readFileSync(new URL(f, dir), 'utf8'))] } catch (e) { return [f, String(e)] } })
  } else raw = Object.entries(import.meta.glob('../../maps/*.json', { eager: true, import: 'default' }))
  const out: Record<string, MapData> = {}
  for (const [file, m] of raw) {
    const bad = validateMap(m as MapData)
    if (bad.length) console.error(`map ${file} refused: ${bad.join('; ')}`); else out[(m as MapData).id] = m as MapData
  }
  // The large grounds of these two are still being painted: until then the game plays them at their first size.
  if (!node) for (const id of ['estran', 'naufrage']) if (out[`${id}-ancien`]) out[id] = out[`${id}-ancien`]
  return out
}
export const MAPS: Record<string, MapData> = load()
/** The maps offered for a skirmish. Those of the story keep their first, smaller size under the name "<id>-ancien". */
export const skirmishes = (): MapData[] => ['estran', 'naufrage', 'recif'].map(id => MAPS[id]).filter(Boolean)
