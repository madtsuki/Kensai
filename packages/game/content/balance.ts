/**
 * One place for the numbers that shape difficulty and economy. Change values
 * here; code reads them through the helpers in config/scaling.ts,
 * shared/dungeon/encounters.ts, content/augments.ts and builds/draft.ts.
 */
export const BALANCE = {
  enemies: {
    /** Extra HP per floor beyond the first, as a fraction of base HP. */
    hpPerFloor: 0.6,
    /** Extra contact damage per floor beyond the first (rounded down). */
    damagePerFloor: 0.5,
    eliteHpMultiplier: 2.5,
    eliteScale: 1.3,
  },
  encounters: {
    /** Budget for a combat room on floor 1; grows by `budgetPerFloor` each floor. */
    baseBudget: 6,
    budgetPerFloor: 4,
    roomTypeMultiplier: { start: 0, combat: 1, elite: 1.6, treasure: 0, shop: 0, boss: 0.6 },
    maxEnemiesPerWave: 6,
  },
  bosses: {
    /** Boss HP is multiplied by this per floor beyond the first. */
    hpPerFloor: 0.5,
  },
  rewards: {
    roomClearPoints: 25,
    floorClearPoints: 250,
    bossKillPointsMultiplier: 10,
    eliteKillPointsMultiplier: 2,
    roomClearGold: { min: 2, max: 6 },
    eliteClearGold: { min: 8, max: 15 },
    treasureGold: { min: 10, max: 20 },
    heartDropChance: 0.05,
    roomClearDraftChance: 0.35,
    bossXpMultiplier: 8,
    eliteXpMultiplier: 2,
  },
  shop: {
    basePrices: { common: 25, rare: 45, epic: 70, legendary: 110 },
    /** +25% per floor after the first. */
    pricePerFloor: 0.25,
    healPrice: 20,
    healsPerShop: 2,
    rerollBase: 10,
    rerollStep: 5,
  },
} as const;
