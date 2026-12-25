// Rules that are not per-unit numbers. Distances in px, times in ticks unless said otherwise.
export const RULES = {
  startSalt: 5000, buildReach: 5, rise: 80, queueMax: 12,
  cargo: 700, scrape: 6, unload: 30, // salt per trip, per tick, ticks at the Saline
  sellBack: 0.5, repairCost: 0.3, repairTicks: 600, // share of the price for a full repair, and its length
  relicReach: 248, relicHold: 100, relicSight: 8, relicSalt: 5, wreckReach: 93,
  rejeuEvery: 6000, rejeuCount: 20, rejeuLife: 600, rejeuMemory: 3600,
  veil: 60, healReach: 150, healSeek: 330, healEvery: 10, heal: 6,
  fireLife: 80, fireRadius: 60, fireDamage: 4, stun: 14, stunRest: 60, feastReach: 260, feast: 40, deploy: 30,
  leash: 500, spyReach: 186, paceEach: 0.5, paceMost: 2.5, // stealth ends within spyReach of an enemy; speed of a tab per extra producer, and its limit
} as const
