/**
 * Stat pipeline: base stats -> flat modifiers -> percent modifiers -> caps.
 * Talents, augments and status effects contribute StatModifier[]; the run
 * recomputes the final stats whenever its modifier list changes.
 */

export const STAT_IDS = [
  "maxHealth",
  "moveSpeed",
  "meleeDamage",
  "rangedDamage",
  "attackSpeed",
  "critChance",
  "critMultiplier",
  "dodgeCooldown",
  "rangedCooldown",
  "pickupRadius",
  "armor",
  "tripleShotChance",
  "burstShotChance",
] as const;

export type StatId = (typeof STAT_IDS)[number];
export type StatBlock = Readonly<Record<StatId, number>>;

export type ModifierKind = "flat" | "percent";

export interface StatModifier {
  readonly stat: StatId;
  readonly kind: ModifierKind;
  /** flat: added to the base. percent: 0.1 means +10%. */
  readonly value: number;
  /** Where the modifier came from, e.g. "talent:swift" or "augment:glass_cannon". */
  readonly source: string;
}

export interface StatCap {
  readonly min: number;
  readonly max: number;
}

export const DEFAULT_STAT_CAPS: Readonly<Partial<Record<StatId, StatCap>>> = {
  maxHealth: { min: 1, max: 99 },
  moveSpeed: { min: 40, max: 600 },
  attackSpeed: { min: 0.25, max: 4 },
  critChance: { min: 0, max: 1 },
  critMultiplier: { min: 1, max: 10 },
  dodgeCooldown: { min: 150, max: 10_000 },
  rangedCooldown: { min: 80, max: 10_000 },
  pickupRadius: { min: 0, max: 400 },
  armor: { min: 0, max: 0.8 },
  tripleShotChance: { min: 0, max: 1 },
  burstShotChance: { min: 0, max: 1 },
};

/** Base values every hero starts from before hero-specific overrides. */
export const DEFAULT_BASE_STATS: StatBlock = {
  maxHealth: 3,
  moveSpeed: 200,
  meleeDamage: 1,
  rangedDamage: 1,
  attackSpeed: 1,
  critChance: 0.05,
  critMultiplier: 2,
  dodgeCooldown: 900,
  rangedCooldown: 350,
  pickupRadius: 48,
  armor: 0,
  tripleShotChance: 0,
  burstShotChance: 0,
};

export function makeBaseStats(overrides: Partial<Record<StatId, number>> = {}): StatBlock {
  return { ...DEFAULT_BASE_STATS, ...overrides };
}

export function computeStats(
  base: StatBlock,
  modifiers: readonly StatModifier[],
  caps: Readonly<Partial<Record<StatId, StatCap>>> = DEFAULT_STAT_CAPS
): StatBlock {
  const flat: Partial<Record<StatId, number>> = {};
  const percent: Partial<Record<StatId, number>> = {};
  for (const modifier of modifiers) {
    const bucket = modifier.kind === "flat" ? flat : percent;
    bucket[modifier.stat] = (bucket[modifier.stat] ?? 0) + modifier.value;
  }

  const result: Record<StatId, number> = { ...base };
  for (const stat of STAT_IDS) {
    const withFlat = base[stat] + (flat[stat] ?? 0);
    let value = withFlat * (1 + (percent[stat] ?? 0));
    const cap = caps[stat];
    if (cap !== undefined) {
      value = Math.min(cap.max, Math.max(cap.min, value));
    }
    result[stat] = value;
  }
  return result;
}

/** Remove every modifier from one source (e.g. when an augment is lost). */
export function withoutSource(
  modifiers: readonly StatModifier[],
  source: string
): StatModifier[] {
  return modifiers.filter((modifier) => modifier.source !== source);
}
