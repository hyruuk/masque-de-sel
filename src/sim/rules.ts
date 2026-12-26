// Rules that are not per-unit numbers. Distances in px, times in ticks unless said otherwise.
export const RULES = {
  startSalt: 5000, buildReach: 12, rise: 80, queueMax: 12,
  cargo: 500, scrape: 1, unload: 60, // salt per trip, per tick, ticks at the Saline
  unfold: 100, settleClear: 14, settleSeek: 12, depotSlow: 2, // an Arche: ticks to unfold, cells to the nearest enemy building, cells it may shift to find room; a Comptoir unloads that much slower than a Saline
  sellBack: 0.5, repairCost: 0.3, repairTicks: 600, // share of the price for a full repair, and its length
  relicReach: 248, relicHold: 100, relicSight: 8, relicSalt: 5, wreckReach: 93,
  rejeuEvery: 6000, rejeuCount: 20, rejeuLife: 600, rejeuMemory: 3600,
  veil: 60, healReach: 150, healSeek: 330, healEvery: 10, heal: 6,
  fireLife: 80, fireRadius: 60, fireDamage: 4, stun: 14, stunRest: 60, feastReach: 260, feast: 40, deploy: 30,
  leash: 500, spyReach: 186, paceEach: 0.5, paceMost: 2.5, // stealth ends within spyReach of an enemy; speed of a tab per extra producer, and its limit
  bounty: 0.1, ranks: [2, 5, 10], rankDamage: 0.12, rankArmor: 0.08, mendEvery: 20, // price destroyed over own price for each rank; each rank hits harder and suffers less, the last one mends
  hullCost: 360, hullLife: 600, hullReach: 78, hullHold: 30, hullHp: 0.35, hullSeek: 220, // vehicles at least this dear can be boarded once destroyed
  lastStand: 4, // an army that lost buildings and has this many left can hide none of them
  joinReach: 640, // px: troops on the attack, blocked or nearly there, join a fight their side can see this far
  packReach: 560, packAhead: 130, packPace: 0.6, // troops sent together wait for each other
} as const
