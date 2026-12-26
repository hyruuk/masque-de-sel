// The battle told in a few sentences, from figures gathered while it was fought.
import { DEFS } from '../sim/defs.ts'
import { TICK_RATE, type Sim, type SimEvent } from '../sim/types.ts'

const clock = (ticks: number) => { const s = Math.floor(ticks / TICK_RATE); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` }, n = (k: number, one: string, many = one + 's') => `${k.toLocaleString('fr')} ${k > 1 ? many : one}`
const WINDOW = 30 * TICK_RATE
interface Hero { id: number; def: number; kills: number; rank: number; alive: boolean }

export class Chronicle {
  private first = { tick: -1, army: -1 }; private recent: { tick: number; army: number }[] = []; private melee = { tick: 0, dead: [0, 0] }
  private hero: Hero | null = null; private fallen: { tick: number; army: number; def: number }[] = []
  readonly boarded: [number, number] = [0, 0]; looted = 0; lights = 0

  /** Once after each tick. */
  note(sim: Sim, events: readonly SimEvent[]): void {
    const t = sim.tick
    for (const e of events) {
      if (e.kind === 'boarded') this.boarded[e.army as 0 | 1]++
      else if (e.kind === 'loot' && e.army === 0) this.looted++
      else if (e.kind === 'relic' && e.army === 0) this.lights++
      if (e.kind !== 'death' || e.army < 0) continue
      if (this.first.tick < 0) this.first = { tick: t, army: e.army }
      if (DEFS[e.def].kind === 'building') this.fallen.push({ tick: t, army: e.army, def: e.def })
      this.recent.push({ tick: t, army: e.army }); while (this.recent[0].tick < t - WINDOW) this.recent.shift()
      if (this.recent.length > this.melee.dead[0] + this.melee.dead[1]) { const lost = this.recent.filter(r => r.army === 0).length; this.melee = { tick: this.recent[0].tick, dead: [lost, this.recent.length - lost] } }
    }
    if (this.hero) this.hero.alive = sim.entities.has(this.hero.id)
    if (t % 20 === 0) for (const e of sim.entities.values()) if (e.army === 0 && e.kills > (this.hero?.kills ?? 0) && DEFS[e.def].kind === 'unit') this.hero = { id: e.id, def: e.def, kills: e.kills, rank: e.rank, alive: true }
  }

  /** Three to six sentences, in the order of the battle. */
  tell(sim: Sim): string[] {
    const out: string[] = [], all = this.melee.dead[0] + this.melee.dead[1], nef = this.fallen.filter(f => DEFS[f.def].id === 'nef').at(-1), { hero } = this
    if (this.first.tick >= 0) out.push(`Premier mort à ${clock(this.first.tick)}${this.first.army ? ', chez eux. La mort s’est essuyé les pieds.' : ', chez nous. La mort s’est excusée.'}`)
    if (this.lights) out.push(`${n(this.lights, 'phare rallumé', 'phares rallumés')} en chemin. Le noir a déménagé.`)
    if (all >= 8) out.push(`La grande mêlée, à ${clock(this.melee.tick)} : ${all} morts en une demi-minute, dont ${this.melee.dead[1]} en face. L’orchestre a perdu le fil.`)
    if (hero && hero.kills > 2) out.push(`Les meilleurs d’entre nous : ${DEFS[hero.def].name}, ${n(hero.kills, 'victime')}. ${hero.alive ? 'Toujours debout.' : 'Tombés avant le dernier morceau.'}`)
    const spoils = [this.boarded[0] ? n(this.boarded[0], 'véhicule pris à l’abordage', 'véhicules pris à l’abordage') : '', this.looted ? n(this.looted, 'épave fouillée', 'épaves fouillées') : '', sim.players[0].bounty ? `${sim.players[0].bounty.toLocaleString('fr')} de butin` : ''].filter(Boolean)
    if (spoils.length) out.push(`Rapporté : ${spoils.join(', ')}.`)
    if (this.boarded[1] > 1) out.push(`Ils nous ont pris ${this.boarded[1]} véhicules. On fera comme si on les avait prêtés.`)
    if (nef) out.push(nef.army ? `Leur Nef est tombée à ${clock(nef.tick)}. Elle n’a pas dit pardon.` : `Notre Nef est tombée à ${clock(nef.tick)}. La tête haute.`)
    return out
  }
}
