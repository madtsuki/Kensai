/**
 * One place for the numbers that shape difficulty and economy. Change values
 * here; code reads them through the helpers in config/scaling.ts,
 * shared/dungeon/encounters.ts and DungeonScene.
 */
export const BALANCE = {
  enemies: {
    /** Extra HP per floor beyond the first, as a fraction of base HP. */
    hpPerFloor: 0.75,
    /** Extra contact damage per campaign floor beyond the first (rounded down); endless floors scale every hit by `endless.damageGrowth` instead. */
    damagePerFloor: 0.5,
    eliteHpMultiplier: 2.5,
    eliteScale: 1.3,
  },
  encounters: {
    /** Budget for a combat room on floor 1; grows by `budgetPerFloor` each floor. */
    baseBudget: 6,
    budgetPerFloor: 5,
    /** Treasure and shop rooms fight a bigger crowd than a combat room, then open their chest (`rewards.chest`). */
    roomTypeMultiplier: { start: 0, combat: 1, elite: 1.6, treasure: 1.3, shop: 1.3, boss: 0.6 },
    maxEnemiesPerWave: 6,
    /** Most enemies alive in a room at once (summons included); the rest step in as others die. */
    maxAliveEnemies: 12,
  },
  bosses: {
    /** Boss HP is multiplied by this per floor beyond the first. */
    hpPerFloor: 0.6,
  },
  /**
   * Floors past the campaign (endless). Retune with the balance-tuning skill
   * (.agent/skills/balance-tuning): config/balanceModel.ts checks these
   * against player damage and health, and its snapshot shows the curve.
   */
  endless: {
    /**
     * Endless floors keep this share of the campaign's linear HP growth per floor
     * (enemies.hpPerFloor, bosses.hpPerFloor). Talent trees cap at 20 points, so
     * player power levels off after the campaign; HP grows slower to match.
     */
    hpPerFloorShare: 0.35,
    /** Enemy and boss HP compound by this much per endless floor, on top of the linear per-floor growth. */
    hpGrowth: 0.02,
    /**
     * Every hit an enemy or boss lands (contact, projectiles, patterns) is
     * multiplied by 1 + damageGrowth × √(endless depth): a fast ramp right
     * after the campaign, when builds are near full power, then flatter so the
     * deepest floors never one-shot a defensive build.
     */
    damageGrowth: 0.3,
    /** Enemies and bosses attack this much more often per endless floor: shorter cooldowns and rests (wind-ups stay readable). */
    attackTempoGrowth: 0.04,
    /** Fastest attack tempo endless floors reach, as a multiple of the campaign's. */
    maxAttackTempo: 1.6,
    /**
     * Room budget grows by this much per endless floor, up to `maxBudget`.
     * Endless floors get harder through tougher enemies, not more of them:
     * crowded rooms made deep floors lag.
     */
    budgetPerFloor: 0.5,
    maxBudget: 24,
  },
  rewards: {
    roomClearPoints: 25,
    floorClearPoints: 250,
    bossKillPointsMultiplier: 10,
    eliteKillPointsMultiplier: 2,
    roomClearGold: { min: 2, max: 6 },
    eliteClearGold: { min: 8, max: 15 },
    /** The chest of a treasure or shop room, opened once every enemy in the room is dead. */
    chest: {
      gold: { min: 12, max: 24 },
      /** XP gems, times the floor number. */
      xpPerFloor: { min: 4, max: 8 },
      hearts: { min: 1, max: 2 },
    },
    heartDropChance: 0.05,
    bossXpMultiplier: 8,
    eliteXpMultiplier: 2,
  },
  shop: {
    healPrice: 20,
    healsPerShop: 2,
  },
  /**
   * Difficulty tiers, easiest first. Tier N drops item levels (N-1)*100+1 to N*100.
   * Rarity weights are common/rare/epic/legendary; higher tiers favor rarer drops.
   */
  tiers: [
    { enemyHp: 1, enemyDamage: 1, bossHp: 1, rarityWeights: { common: 60, rare: 28, epic: 10, legendary: 2 } },
    { enemyHp: 1.6, enemyDamage: 1.25, bossHp: 1.6, rarityWeights: { common: 50, rare: 32, epic: 14, legendary: 4 } },
    { enemyHp: 2.4, enemyDamage: 1.5, bossHp: 2.4, rarityWeights: { common: 40, rare: 35, epic: 19, legendary: 6 } },
    { enemyHp: 3.4, enemyDamage: 1.75, bossHp: 3.4, rarityWeights: { common: 30, rare: 37, epic: 24, legendary: 9 } },
    { enemyHp: 4.6, enemyDamage: 2, bossHp: 4.6, rarityWeights: { common: 20, rare: 38, epic: 29, legendary: 13 } },
  ],
  loot: {
    /** Item levels per tier. */
    levelsPerTier: 100,
    /** Chance that an enemy carries an item (it falls where the enemy dies). */
    enemyDropChance: 0.03,
    /** The same chance for enemies in elite rooms. */
    eliteDropChance: 0.1,
    /** Chance the chest of a treasure or shop room holds an item (rolled like an elite's drop). */
    chestDropChance: 0.5,
    /** The floor boss always drops this many items, never common. */
    bossDrops: 1,
    /** Chance a boss's drop is one of its signature uniques (shared/loot/catalog.ts UNIQUE_BASES). */
    bossSignatureChance: 0.15,
    /** Share of legendary drops that become a named unique, where one can drop. */
    uniqueShare: 0.4,
    /**
     * Chance a drop is a Mythic, by source, where one can drop. A Mythic has a
     * fixed supply; when no copy is left (or the player is a guest) the drop
     * is a legendary instead.
     */
    mythicChance: { enemy: 0.0015, elite: 0.004, boss: 0.02 },
    /** Hours a found Mythic is held before it is the player's (a flag in that time voids it). */
    mythicHoldHours: 24,
    /** Hours a Mythic stays reserved for an unfinished run before it can drop for someone else. */
    mythicReserveHours: 3,
    /** Which loot guests can receive: everything, everything but Mythics, or nothing. */
    guestLoot: "noMythics",
    /** How far deeper floors push item levels up a tier's range (0.5: floor 1 the lower half, the last floor the upper half). */
    depthLevelShift: 0.5,
    /** Stat lines and relic power are multiplied by this. */
    rarityPower: { common: 1, rare: 1.15, epic: 1.3, legendary: 1.5, mythic: 1.8 },
    /** Rolled bonus lines on top of a base's own lines. */
    extraLines: { common: 0, rare: 1, epic: 2, legendary: 2, mythic: 0 },
    /** A roll's quality (0..1) maps to this range of its line's value. */
    qualityRange: { min: 0.85, max: 1.15 },
    /** Items a player can hold; drops beyond it are salvaged into souls. */
    inventoryCap: 60,
    salvageSouls: { common: 2, rare: 5, epic: 12, legendary: 30, mythic: 250 },
  },
} as const;
