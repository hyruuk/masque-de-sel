import type { AILevel, Command } from '../sim/types.ts'
import { MISSIONS } from '../story/missions.ts'
import { Session, type Setup } from './session.ts'

/** A game put aside. The simulation always answers the same orders in the same way, so its seed and the orders are enough to rebuild it. */
export interface Kept { map: string; level: AILevel; mission?: string; seed: number; tick: number; sum: number; log: [number, Command][]; groups: [number, number[]][]; cam: { x: number; y: number; zoom: number } }
const KEY = 'masque-de-sel-partie'

export function keepGame(s: Session, groups: Kept['groups'], cam: Kept['cam']): void {
  const k: Kept = { map: s.setup.map, level: s.setup.level, mission: s.setup.mission?.id, seed: s.seed, tick: s.sim.tick, sum: s.sim.checksum(), log: s.log, groups, cam: { ...cam } }
  try { localStorage.setItem(KEY, JSON.stringify(k)) } catch { /* private window or no space left: this game is not kept */ }
}
export function keptGame(): Kept | null {
  try { const k = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Kept | null; return k && k.tick > 0 && Array.isArray(k.log) && (!k.mission || MISSIONS.some(m => m.id === k.mission)) ? k : null } catch { return null }
}
export function dropGame(): void { try { localStorage.removeItem(KEY) } catch { /* same */ } }

/** Plays the orders again, a slice at a time so that the page stays alive. Null when the game itself has changed since: the result would be another battle. */
export async function replay(k: Kept, progress: (f: number) => void = () => {}, pause: () => Promise<void> = () => new Promise(r => setTimeout(r))): Promise<Session | null> {
  const setup: Setup = { map: k.map, level: k.level, seed: k.seed, mission: MISSIONS.find(m => m.id === k.mission) }, s = new Session(setup); let next = 0, t = performance.now()
  const give = () => { while (next < k.log.length && k.log[next][0] === s.sim.tick) s.sim.order(k.log[next++][1]) }
  while (s.sim.tick < k.tick && !s.over) {
    give(); s.step()
    if (performance.now() - t > 40) { progress(s.sim.tick / k.tick); await pause(); t = performance.now() }
  }
  const same = s.sim.tick === k.tick && !s.over && s.sim.checksum() === k.sum; give(); s.said.length = 0 // orders given just before leaving wait for the next tick
  return same ? s : null
}
