import { createAI } from '../sim/ai.ts'
import { DEFS } from '../sim/defs.ts'
import { MAPS } from '../sim/maps.ts'
import { TICK_RATE, type AI, type AILevel, type Line, type Mission, type SimEvent } from '../sim/types.ts'
import { World } from '../sim/world.ts'
import { SKIRMISH } from '../story/intro.ts'
import { Chronicle } from './chronicle.ts'
import { MissionRun, missionSetup, allowed } from '../story/run.ts'

export interface Setup { map: string; level: AILevel; mission?: Mission; seed?: number }
export interface Stats { built: number; trained: number; lost: number; razed: number; peak: number }
const zero = (): Stats => ({ built: 0, trained: 0, lost: 0, razed: 0, peak: 0 })
/** The beginner's enemy calls out each small party before it arrives. */
export const VISITS = ['Trois de mes gens passent vous voir. Soyez polis, ils ont peur.', 'J’en envoie quelques autres. Ils ont demandé à être braves, je n’ai pas osé dire non.', 'Une petite troupe part chez vous. Elle connaît le chemin, elle a vu les autres ne pas revenir.', 'Voici mes derniers volontaires. Je les ai désignés moi-même.']
/** One game: the simulation, its AI, the mission script and the numbers for the last page. */
export class Session {
  readonly sim: World; readonly run: MissionRun | null; readonly setup: Setup; over: '' | 'won' | 'lost' = ''; said: Line[] = []
  readonly stats: [Stats, Stats] = [zero(), zero()]
  private told = false
  readonly story = new Chronicle()
  readonly ai: AI | null
  constructor(setup: Setup) {
    this.setup = setup; const m = setup.mission, map = MAPS[m?.map ?? setup.map] ?? Object.values(MAPS)[0], seed = setup.seed ?? Math.floor(Math.random() * 1e9), level = m ? m.ai : setup.level
    this.sim = new World(map, seed, m ? missionSetup(m) : {}); this.run = m ? new MissionRun(this.sim, m) : null; this.ai = level ? createAI(1, level, seed + 1) : null
  }
  get seconds() { return this.sim.tick / TICK_RATE }
  /** Why the mission was lost, in one sentence. */
  get reason(): string {
    const m = this.setup.mission; if (this.over !== 'lost' || !m) return ''
    const mine = [...this.sim.entities.values()].filter(e => e.army === 0), bearer = (m as { bearer?: string }).bearer
    if (bearer && !mine.some(e => DEFS[e.def].id === bearer)) return 'Le convoi à protéger a été détruit.'
    if (mine.some(e => DEFS[e.def].kind === 'unit')) return (m as { convoys?: unknown[] }).convoys ? 'Une Racleuse est sortie par l’ouest. Il fallait les arrêter toutes.' : 'La base est tombée.'
    return 'Il ne restait plus personne debout.'
  }
  allows(def: string) { return !this.setup.mission || allowed(this.setup.mission, def) }
  /** One tick. Returns its events. */
  step(): readonly SimEvent[] {
    const { sim } = this, sent = this.ai?.visits ?? 0; this.ai?.think(sim); sim.step()
    if (this.ai && this.ai.visits > sent && !this.setup.mission) this.said.push({ who: SKIRMISH[this.setup.level].who, text: VISITS[sent % VISITS.length] })
    if (this.run) { const { say, status } = this.run.update(); this.said.push(...say); if (status !== 'playing') this.over = status } else if (sim.winner >= 0) this.over = sim.winner === 0 ? 'won' : 'lost'
    for (const e of sim.events) { if (e.army < 0) continue; const s = this.stats[e.army as 0 | 1], d = DEFS[e.def]; if (e.kind === 'built') s.built++; else if (e.kind === 'trained') s.trained++; else if (e.kind === 'death') { if (d.kind === 'building') s.razed++; else s.lost++ } }
    if (!this.told) { this.story.note(sim, sim.events); this.told = !!this.over }
    if (sim.tick % 40 === 0) { const n = [0, 0]; for (const e of sim.entities.values()) if (e.army >= 0 && DEFS[e.def].kind === 'unit') n[e.army]++; for (const a of [0, 1]) this.stats[a].peak = Math.max(this.stats[a].peak, n[a]) }
    return sim.events
  }
}
