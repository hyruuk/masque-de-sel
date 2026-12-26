// Shared contract between simulation, AI, view, story and audio. Change it only with the lead's agreement.
// Units of measure: 1 cell = CELL ground pixels. Positions are integers in 1/FP pixel. x grows right, y grows down.
export const CELL = 62, FP = 256, TICK_RATE = 20
/** 0 = Sans-Rive (player, red), 1 = Varangue (enemy, teal), -1 = neutral. */
export type Army = -1 | 0 | 1

export interface Def {
  id: string; name: string; text: string
  kind: 'unit' | 'building'
  tab: 'Bâtiments' | 'Infanterie' | 'Véhicules' | ''
  cost: number; time: number // seconds
  needs: string[] // building ids that must stand
  from?: string // building id that trains it
  hp: number; armor: 'chair' | 'leger' | 'lourd' | 'pierre'
  sight: number // cells
  radius: number // px, units only
  speed: number // px/s
  air?: boolean; hover?: boolean // hover crosses brine
  w?: number; h?: number // footprint in cells, buildings only
  power?: number // + made, - used
  weapon?: { damage: number; range: number; min?: number; cooldown: number; splash: number; shell: number; bonus: Partial<Record<Def['armor'], number>>; ground: boolean; air: boolean }
  /** harvest, heal, stealth, siege (must deploy), burn (leaves fire), feast (repaired by nearby deaths), rage (hits harder when hurt), stun, board (takes wrecked enemy vehicles), settle (unfolds into a Comptoir) */
  traits: string[]
}

export interface MapData {
  id: string; name: string; w: number; h: number // cells
  /** h strings of w characters. '.' open, '#' reef or cliff (blocks ground), '~' brine (only hover and air cross), ',' open but not buildable */
  terrain: string[]
  starts: { x: number; y: number }[] // cell of each army's Nef centre
  salt: { x: number; y: number; amount: number }[] // cells, crystals to harvest
  relics: { x: number; y: number }[] // neutral lighthouses: stand near one to own it; gives sight and a trickle of salt
  wrecks: { x: number; y: number; salt: number }[] // loot once, by any infantry
  decor: { type: string; x: number; y: number; rot: number; s: number }[] // art only
  sites?: { x: number; y: number }[] // skirmish maps: middle cells of the places meant for a second base, level ground of 14 x 12 cells or more beside a field; first one side's, then its counterpart, in turn
}

export interface Entity {
  id: number; def: number; army: Army
  x: number; y: number; px: number; py: number // px, py: previous tick, for smooth drawing
  facing: number // 0..65535, 0 = east, counter-clockwise on screen
  hp: number; order: 'idle' | 'move' | 'attack' | 'amove' | 'harvest' | 'hold'
  target: number // entity id or -1
  cargo: number
  built: number // 0..1000, buildings rise after placement
  rally: { x: number; y: number } | null // px
  repairing?: boolean; revenant?: boolean // revenant: risen by Le Rejeu, fades after a while
  deployed: boolean; hidden: boolean // hidden: stealthed, only its owner sees it
  rank: number; kills: number // rank 0..3, earned by the price of what it destroyed
  prize?: boolean // a vehicle taken by boarding
  unfold?: number // an Arche unfolding: ticks left, 0 if it is not; it obeys nobody meanwhile
  site?: { cx: number; cy: number } | null // where an Arche is going to unfold: top-left cell of its Comptoir
}
export interface QueueItem { def: number; left: number; total: number; ready: boolean } // ready: a building waiting to be placed
export interface Player { salt: number; made: number; used: number; queues: Record<'Bâtiments' | 'Infanterie' | 'Véhicules', QueueItem[]>; kills: number; losses: number; mined: number; rejeu: number; bounty: number; repeat: number[] } // rejeu: ticks until the Mask's power is ready, -1 without a Reliquaire; bounty: salt taken from what we destroyed; repeat: units trained again and again
/** Last seen state of an enemy building, kept under the fog. */
export interface Ghost { id: number; def: number; army: Army; x: number; y: number }

/** A wrecked vehicle that infantry of `army`'s enemy can board for a while. x, y in px, left in ticks, claim 0..1. */
export interface Hull { id: number; def: number; army: Army; x: number; y: number; facing: number; left: number; claim: number }

/** Where a building may stand now. at: top-left cells of valid footprints; cells: all the cells such footprints cover; stamp changes with the content. */
export interface Plot { at: Uint8Array; cells: Uint8Array; stamp: number; tick: number; base: number }

/** `player` issues, `army` obeys: two players may share one army. x, y in px; cx, cy in cells (top-left of the footprint). */
export type Command = { player: number; army: number } & (
  | { kind: 'move' | 'amove'; units: number[]; x: number; y: number; queue?: boolean }
  | { kind: 'attack'; units: number[]; target: number }
  | { kind: 'harvest'; units: number[]; x: number; y: number }
  | { kind: 'stop' | 'hold' | 'deploy'; units: number[] }
  | { kind: 'train'; def: number } | { kind: 'cancel'; def: number } | { kind: 'repeat'; def: number }
  | { kind: 'place'; def: number; cx: number; cy: number }
  | { kind: 'settle'; units: number[]; x: number; y: number } // an Arche drives there and unfolds into a Comptoir
  | { kind: 'rally'; building: number; x: number; y: number }
  | { kind: 'repair' | 'sell'; building: number }
  | { kind: 'rejeu'; x: number; y: number }
)
export type SimEvent = { kind: 'shot' | 'hit' | 'death' | 'placed' | 'unfold' | 'nosite' | 'built' | 'trained' | 'loot' | 'relic' | 'deposit' | 'heal' | 'rejeu' | 'lowpower' | 'nomoney' | 'underattack' | 'sold' | 'win' | 'bounty' | 'boarded' | 'promoted'; def: number; army: Army; id: number; x: number; y: number; tx: number; ty: number; ticks: number; amount: number } // px. bounty: army is the one paid, def what was destroyed. boarded: army is the new owner, id the vehicle back in service

/** What the view, the AI and missions may use. `src/sim/world.ts` exports `class World implements Sim`. */
export interface Sim {
  readonly map: MapData; tick: number
  readonly entities: ReadonlyMap<number, Entity> // iteration order = id order
  readonly players: [Player, Player]; readonly controllers: [number[], number[]]
  readonly events: readonly SimEvent[] // of the last step
  readonly winner: Army // -1 while the war goes on
  /** Fog per cell: 0 never seen, 1 seen before, 2 in sight now. */
  readonly fog: [Uint8Array, Uint8Array]
  readonly saltLeft: Int32Array // same order as map.salt
  /** Burning ground, px and ticks left. */
  readonly fires?: readonly { x: number; y: number; r: number; left: number }[]
  readonly hulls?: readonly Hull[]
  readonly relicOwner: Int8Array; readonly wreckTaken: Uint8Array
  ghosts(army: 0 | 1): readonly Ghost[]
  /** True if `army` may see this entity now (fog and stealth). */
  sees(army: 0 | 1, id: number): boolean
  canPlace(army: 0 | 1, def: number, cx: number, cy: number): boolean
  /** For the eyes of the player only. refusal: '' if it can be placed, else why not, in plain French. */
  plot?(army: 0 | 1, def: number): Plot
  refusal?(army: 0 | 1, def: number, cx: number, cy: number): string
  /** The valid place nearest to a wished top-left cell. Like plot and refusal, it also answers for a Comptoir (where an Arche may unfold). */
  nearest?(army: 0 | 1, def: number, x: number, y: number, reach?: number): { cx: number; cy: number } | null
  /** Where a Comptoir may stand (top-left cell), and why not. */
  canSettle?(army: 0 | 1, cx: number, cy: number): boolean
  settleRefusal?(army: 0 | 1, cx: number, cy: number): string
  /** '' if available, else a short French reason. */
  locked(army: 0 | 1, def: number): string
  order(c: Command): void
  step(): void
  spawn(def: number, army: Army, x: number, y: number): number // missions and tests only
  checksum(): number
}
/** `src/sim/ai.ts` exports `createAI(army, level, seed): AI`. It reads only what its army sees and acts only through `sim.order`. */
export interface AI { think(sim: Sim): void; readonly visits: number; readonly yields?: boolean } // visits: small announced parties sent so far; yields: it gives up and dismantles its base
export type AILevel = 'mousse' | 'matelot' | 'corsaire' | 'amiral'

// Story. `src/story/missions.ts` exports `MISSIONS: Mission[]`.
export interface Line { who: string; text: string; mood?: string } // who: key of CAST in src/story/cast.ts
export type Goal = { kind: 'destroy'; def?: string } | { kind: 'survive'; seconds: number } | { kind: 'mine'; amount: number } | { kind: 'relics'; count: number } | { kind: 'build'; def: string; count: number } | { kind: 'reach'; x: number; y: number; r: number } // cells
export type Trigger = { at?: number; goal?: number; event?: 'firstblood' | 'relic' | 'loot' | 'basehit' | 'lowsalt'; say?: Line[]; spawn?: { def: string; army: 0 | 1; x: number; y: number; n: number }[] } // at: seconds
export interface Mission { id: string; title: string; place: string; map: string; ai: AILevel | null; briefing: Line[]; goals: { text: string; goal: Goal; optional?: boolean }[]; salt: [number, number]; allow?: string[]; start: { def: string; army: 0 | 1; x: number; y: number; n: number }[]; triggers: Trigger[]; victory: Line[]; defeat: Line[] }
