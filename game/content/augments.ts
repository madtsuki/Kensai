import type { HookHandlers } from "../core/hooks";
import type { StatId, StatModifier } from "../core/stats";
import type { AugmentEffects } from "../builds/effects";

export const RARITIES = ["common", "rare", "epic", "legendary"] as const;
export type Rarity = (typeof RARITIES)[number];

export const AUGMENT_TAGS = [
  "melee",
  "ranged",
  "crit",
  "defense",
  "mobility",
  "economy",
  "status",
  "explosive",
] as const;
export type AugmentTag = (typeof AUGMENT_TAGS)[number];

export interface StatBonus {
  readonly stat: StatId;
  readonly kind: StatModifier["kind"];
  /** Applied once per stack. */
  readonly perStack: number;
}

export interface AugmentDefinition {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly rarity: Rarity;
  readonly tags: readonly AugmentTag[];
  readonly maxStacks: number;
  readonly stats?: readonly StatBonus[];
  /** Behavior, given the world effects and the current stack count. */
  readonly hooks?: (effects: AugmentEffects, stacks: number) => HookHandlers;
  /** Visual for drafts and shop pedestals (texture key loaded in BootScene). */
  readonly icon: AugmentIcon;
}

export const AUGMENT_ICON_IDS = ["scroll", "fire", "ice", "plant", "rock", "thunder"] as const;
export type AugmentIcon = (typeof AUGMENT_ICON_IDS)[number];

export const AUGMENT_ICONS: Readonly<Record<AugmentIcon, string>> = {
  scroll: "Items/Scroll/Scroll.png",
  fire: "Items/Scroll/ScrollFire.png",
  ice: "Items/Scroll/ScrollIce.png",
  plant: "Items/Scroll/ScrollPlant.png",
  rock: "Items/Scroll/ScrollRock.png",
  thunder: "Items/Scroll/ScrollThunder.png",
};

export function augmentIconKey(icon: AugmentIcon): string {
  return `augment-icon-${icon}`;
}

export const AUGMENTS: readonly AugmentDefinition[] = [
  // ---- Common: stat ups -------------------------------------------------
  { id: "sharpened_blade", name: "Sharpened Blade", description: "+0.5 melee damage", rarity: "common", tags: ["melee"], maxStacks: 5, icon: "rock", stats: [{ stat: "meleeDamage", kind: "flat", perStack: 0.5 }] },
  { id: "heavy_kunai", name: "Heavy Kunai", description: "+0.5 ranged damage", rarity: "common", tags: ["ranged"], maxStacks: 5, icon: "rock", stats: [{ stat: "rangedDamage", kind: "flat", perStack: 0.5 }] },
  { id: "fleet_foot", name: "Fleet Foot", description: "+8% move speed", rarity: "common", tags: ["mobility"], maxStacks: 5, icon: "plant", stats: [{ stat: "moveSpeed", kind: "percent", perStack: 0.08 }] },
  { id: "vitality", name: "Vitality", description: "+1 max health", rarity: "common", tags: ["defense"], maxStacks: 5, icon: "plant", stats: [{ stat: "maxHealth", kind: "flat", perStack: 1 }] },
  { id: "quick_hands", name: "Quick Hands", description: "+12% attack speed", rarity: "common", tags: ["melee"], maxStacks: 4, icon: "scroll", stats: [{ stat: "attackSpeed", kind: "percent", perStack: 0.12 }] },
  { id: "keen_eye", name: "Keen Eye", description: "+6% crit chance", rarity: "common", tags: ["crit"], maxStacks: 5, icon: "scroll", stats: [{ stat: "critChance", kind: "flat", perStack: 0.06 }] },
  { id: "iron_skin", name: "Iron Skin", description: "Take 8% less damage", rarity: "common", tags: ["defense"], maxStacks: 4, icon: "rock", stats: [{ stat: "armor", kind: "flat", perStack: 0.08 }] },
  { id: "magnet", name: "Magnet", description: "+40 pickup radius", rarity: "common", tags: ["economy"], maxStacks: 3, icon: "scroll", stats: [{ stat: "pickupRadius", kind: "flat", perStack: 40 }] },
  { id: "shadow_step", name: "Shadow Step", description: "Dodge recharges 15% faster", rarity: "common", tags: ["mobility"], maxStacks: 3, icon: "plant", stats: [{ stat: "dodgeCooldown", kind: "percent", perStack: -0.15 }] },
  { id: "rapid_throw", name: "Rapid Throw", description: "Throw recharges 15% faster", rarity: "common", tags: ["ranged"], maxStacks: 3, icon: "scroll", stats: [{ stat: "rangedCooldown", kind: "percent", perStack: -0.15 }] },

  // ---- Rare: procs and status ---------------------------------------------
  { id: "triple_shot", name: "Triple Shot", description: "+15% chance to throw 3 projectiles", rarity: "rare", tags: ["ranged"], maxStacks: 3, icon: "thunder", stats: [{ stat: "tripleShotChance", kind: "flat", perStack: 0.15 }] },
  { id: "omni_burst", name: "Omni Burst", description: "+10% chance to throw in every direction", rarity: "rare", tags: ["ranged"], maxStacks: 3, icon: "thunder", stats: [{ stat: "burstShotChance", kind: "flat", perStack: 0.1 }] },
  {
    id: "bleeding_edge", name: "Bleeding Edge", description: "Melee hits cause bleed", rarity: "rare", tags: ["melee", "status"], maxStacks: 3, icon: "fire",
    hooks: (effects, stacks) => ({ onHit: (hit) => { if (hit.source === "melee") effects.applyStatus(hit.targetId, "bleed", stacks); } }),
  },
  {
    id: "venom", name: "Venom", description: "Ranged hits poison", rarity: "rare", tags: ["ranged", "status"], maxStacks: 3, icon: "plant",
    hooks: (effects, stacks) => ({ onHit: (hit) => { if (hit.source === "ranged") effects.applyStatus(hit.targetId, "poison", stacks); } }),
  },
  {
    id: "ember", name: "Ember", description: "20% chance per stack to burn on hit", rarity: "rare", tags: ["status"], maxStacks: 3, icon: "fire",
    hooks: (effects, stacks) => ({ onHit: (hit) => { if (hit.source !== "effect" && effects.rng.chance(0.2 * stacks)) effects.applyStatus(hit.targetId, "burn"); } }),
  },
  {
    id: "frostbite", name: "Frostbite", description: "Hits slow enemies", rarity: "rare", tags: ["status"], maxStacks: 1, icon: "ice",
    hooks: (effects) => ({ onHit: (hit) => { if (hit.source !== "effect") effects.applyStatus(hit.targetId, "slow"); } }),
  },
  {
    id: "vampiric", name: "Vampiric", description: "8% chance per stack to heal 1 on kill", rarity: "rare", tags: ["defense"], maxStacks: 3, icon: "fire",
    hooks: (effects, stacks) => ({ onKill: () => { if (effects.rng.chance(0.08 * stacks)) effects.healPlayer(1); } }),
  },
  {
    id: "greed", name: "Greed", description: "+1 gold per kill per stack", rarity: "rare", tags: ["economy"], maxStacks: 5, icon: "scroll",
    hooks: (effects, stacks) => ({ onKill: () => effects.addGold(stacks) }),
  },
  {
    id: "thorns", name: "Thorns", description: "Getting hit damages nearby enemies", rarity: "rare", tags: ["defense", "explosive"], maxStacks: 3, icon: "rock",
    hooks: (effects, stacks) => ({ onDamaged: () => { const position = effects.playerPosition(); effects.damageInRadius(position.x, position.y, 70, 2 * stacks); } }),
  },

  // ---- Epic: build-defining -----------------------------------------------
  {
    id: "chain_lightning", name: "Chain Lightning", description: "Crits arc to nearby enemies", rarity: "epic", tags: ["crit", "explosive"], maxStacks: 2, icon: "thunder",
    hooks: (effects, stacks) => ({ onHit: (hit) => { if (hit.isCrit && hit.source !== "effect") effects.chainLightning(hit.targetId, 2 + stacks, Math.max(1, Math.round(hit.damage / 2))); } }),
  },
  {
    id: "volatile", name: "Volatile", description: "Enemies explode on death", rarity: "epic", tags: ["explosive"], maxStacks: 3, icon: "fire",
    hooks: (effects, stacks) => ({ onKill: (kill) => effects.damageInRadius(kill.x, kill.y, 55, 2 * stacks) }),
  },
  {
    id: "phantom_trail", name: "Phantom Trail", description: "Dodging poisons enemies around you", rarity: "epic", tags: ["mobility", "status"], maxStacks: 2, icon: "plant",
    hooks: (effects, stacks) => ({ onDodge: (dodge) => effects.applyStatusInRadius(dodge.x, dodge.y, 70, "poison", 2 * stacks) }),
  },
  {
    id: "reflex", name: "Reflex", description: "Dodging resets your throw", rarity: "epic", tags: ["mobility", "ranged"], maxStacks: 1, icon: "thunder",
    hooks: (effects) => ({ onDodge: () => effects.resetRangedCooldown() }),
  },
  {
    id: "aegis", name: "Aegis", description: "Gain a shield on entering a room", rarity: "epic", tags: ["defense"], maxStacks: 2, icon: "ice",
    hooks: (effects, stacks) => ({ onRoomEnter: () => effects.addShield(stacks) }),
  },
  {
    id: "glass_cannon", name: "Glass Cannon", description: "+60% damage, -1 max health", rarity: "epic", tags: ["melee", "ranged"], maxStacks: 1, icon: "fire",
    stats: [
      { stat: "meleeDamage", kind: "percent", perStack: 0.6 },
      { stat: "rangedDamage", kind: "percent", perStack: 0.6 },
      { stat: "maxHealth", kind: "flat", perStack: -1 },
    ],
  },

  // ---- Legendary ------------------------------------------------------------
  {
    id: "executioner", name: "Executioner", description: "+10% crit chance, +1x crit damage", rarity: "legendary", tags: ["crit"], maxStacks: 1, icon: "thunder",
    stats: [
      { stat: "critChance", kind: "flat", perStack: 0.1 },
      { stat: "critMultiplier", kind: "flat", perStack: 1 },
    ],
  },
  {
    id: "second_wind", name: "Second Wind", description: "Heal 1 after clearing a room", rarity: "legendary", tags: ["defense"], maxStacks: 1, icon: "plant",
    hooks: (effects) => ({ onRoomClear: () => effects.healPlayer(1) }),
  },
];

const AUGMENTS_BY_ID = new Map(AUGMENTS.map((augment) => [augment.id, augment]));

export function getAugment(id: string): AugmentDefinition | undefined {
  return AUGMENTS_BY_ID.get(id);
}

/** Stat modifiers an augment contributes at a stack count. */
export function augmentModifiers(augment: AugmentDefinition, stacks: number): StatModifier[] {
  if (stacks <= 0 || augment.stats === undefined) return [];
  return augment.stats.map((bonus) => ({
    stat: bonus.stat,
    kind: bonus.kind,
    value: bonus.perStack * stacks,
    source: `augment:${augment.id}`,
  }));
}

export const RARITY_WEIGHTS: Readonly<Record<Rarity, number>> = {
  common: 60,
  rare: 28,
  epic: 10,
  legendary: 2,
};

export const RARITY_COLORS: Readonly<Record<Rarity, number>> = {
  common: 0xb8b8d0,
  rare: 0x4aa3ff,
  epic: 0xb35cff,
  legendary: 0xffd23f,
};

const BASE_PRICES: Readonly<Record<Rarity, number>> = {
  common: 25,
  rare: 45,
  epic: 70,
  legendary: 110,
};

/** Shop price for an augment on a floor (+25% per floor after the first). */
export function augmentPrice(rarity: Rarity, floor: number): number {
  return Math.round(BASE_PRICES[rarity] * (1 + 0.25 * Math.max(0, floor - 1)));
}

export function rerollPrice(rerollsUsed: number): number {
  return 10 + rerollsUsed * 5;
}
