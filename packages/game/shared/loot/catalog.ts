import type { HookHandlers } from "../../core/hooks";
import type { ModifierKind, StatId } from "../../core/stats";
import type { GameplayEffects } from "../../builds/effects";

/**
 * Item bases: what can drop. A dropped item is a base plus a rarity, an item
 * level and rolled qualities (items.ts). Values here are tuned at item level 100,
 * common rarity, average quality. Phaser-free: the server rolls drops from it.
 */
/** Equipment slots, in paper-doll order: weapon, the four armor pieces, relic. */
export const ITEM_SLOTS = ["weapon", "helmet", "chest", "gloves", "boots", "relic"] as const;
export type ItemSlot = (typeof ITEM_SLOTS)[number];

export const ARMOR_SLOTS = ["helmet", "chest", "gloves", "boots"] as const satisfies readonly ItemSlot[];
export type ArmorSlot = (typeof ARMOR_SLOTS)[number];

export const ITEM_SLOT_LABELS: Readonly<Record<ItemSlot, string>> = {
  weapon: "Weapon",
  helmet: "Helmet",
  chest: "Chest",
  gloves: "Gloves",
  boots: "Boots",
  relic: "Relic",
};

/**
 * How a line grows with item level. "level" lines scale linearly with it (damage,
 * which has to keep up with tier enemy HP); "fixed" lines only scale with rarity
 * and quality (speeds and chances, which have caps).
 */
export type LineScaling = "level" | "fixed";

export interface ItemStatLine {
  readonly stat: StatId;
  readonly kind: ModifierKind;
  /** Value at item level 100 (or at any level for "fixed"), common, average quality. */
  readonly base: number;
  readonly scaling: LineScaling;
}

/**
 * Where a drop comes from: any enemy, an enemy in an elite room, or a floor
 * boss (`boss:<boss id>`, its guaranteed drop).
 */
export type DropSource = "enemy" | "elite" | `boss:${string}`;

/** A special behavior while equipped. Every relic has one; named uniques of other slots may. */
export interface ItemEffect {
  /** One-line effect for a given power (items.ts `relicPower`). */
  describe(power: number): string;
  /** Behavior while equipped; power is about 1 at item level 100, common. */
  hooks(effects: GameplayEffects, power: number): HookHandlers;
}

/**
 * A named unique: a hand-made item with a fixed name and lines, always
 * legendary, that drops only where its rules allow (shared/loot/dropTable.ts).
 */
export interface UniqueRules {
  readonly flavor: string;
  /** Where it can drop. A boss source makes it that boss's signature drop. */
  readonly sources: readonly DropSource[];
  readonly minTier: number;
  readonly minFloor: number;
  /** Relative weight among the uniques that can drop at a spot. */
  readonly weight: number;
  /**
   * Set on Mythics: how many copies can ever exist. A Mythic drops as rarity
   * "mythic" with a serial number; when every copy is taken it can't drop.
   */
  readonly supply?: number;
}

interface ItemBaseFields {
  readonly id: string;
  readonly name: string;
  /** Path under /assets. */
  readonly icon: string;
  /** Lines every item of this base has. */
  readonly lines: readonly ItemStatLine[];
  /** Set on named uniques; regular bases leave it out. */
  readonly unique?: UniqueRules;
  /** Special behavior of a named unique (relics carry theirs as `describe`/`hooks`). */
  readonly effect?: ItemEffect;
}

export interface WeaponBase extends ItemBaseFields {
  readonly slot: "weapon";
}

export interface RelicBase extends ItemBaseFields, ItemEffect {
  readonly slot: "relic";
}

export interface ArmorBase extends ItemBaseFields {
  readonly slot: ArmorSlot;
}

export type ItemBase = WeaponBase | ArmorBase | RelicBase;

const melee = (base: number): ItemStatLine => ({ stat: "meleeDamage", kind: "flat", base, scaling: "level" });
/** Throwing and shooting weapons: their damage goes to the hero's throw (ranged heroes). */
const ranged = (base: number): ItemStatLine => ({ stat: "rangedDamage", kind: "flat", base, scaling: "level" });
/** Max health that grows with item level: one base per slot carries it (helmet, chest, boots). */
const vitality = (base: number): ItemStatLine => ({ stat: "maxHealth", kind: "flat", base, scaling: "level" });
/** Damage reduction: every armor piece has some, chests the most. */
const guard = (base: number): ItemStatLine => ({ stat: "armor", kind: "flat", base, scaling: "fixed" });
const fixed = (stat: ItemStatLine["stat"], kind: ItemStatLine["kind"], base: number): ItemStatLine => ({ stat, kind, base, scaling: "fixed" });

/**
 * Armor: three bases per slot, each trading a little damage reduction for a
 * second stat. Icons are drawn by scripts/generate-gear-icons.mjs.
 */
export const ARMOR_BASES: readonly ArmorBase[] = [
  { id: "iron_helm", slot: "helmet", name: "Iron Helm", icon: "Items/Armor/IronHelm.png", lines: [guard(0.04), vitality(0.3)] },
  { id: "hood", slot: "helmet", name: "Shinobi Hood", icon: "Items/Armor/Hood.png", lines: [guard(0.02), fixed("critChance", "flat", 0.02)] },
  { id: "kabuto", slot: "helmet", name: "Kabuto", icon: "Items/Armor/Kabuto.png", lines: [guard(0.05), fixed("moveSpeed", "percent", -0.03)] },
  { id: "lamellar", slot: "chest", name: "Lamellar", icon: "Items/Armor/Lamellar.png", lines: [guard(0.06), vitality(0.5)] },
  { id: "gi", slot: "chest", name: "Training Gi", icon: "Items/Armor/Gi.png", lines: [guard(0.03), fixed("dodgeCooldown", "percent", -0.05)] },
  { id: "plate", slot: "chest", name: "O-yoroi Plate", icon: "Items/Armor/Plate.png", lines: [guard(0.08), fixed("moveSpeed", "percent", -0.05)] },
  { id: "tekko", slot: "gloves", name: "Tekko", icon: "Items/Armor/Tekko.png", lines: [guard(0.02), fixed("attackSpeed", "percent", 0.06)] },
  { id: "wraps", slot: "gloves", name: "Hand Wraps", icon: "Items/Armor/Wraps.png", lines: [guard(0.01), fixed("critChance", "flat", 0.03)] },
  { id: "gauntlets", slot: "gloves", name: "Gauntlets", icon: "Items/Armor/Gauntlets.png", lines: [guard(0.02), melee(0.15)] },
  { id: "tabi", slot: "boots", name: "Tabi", icon: "Items/Armor/Tabi.png", lines: [guard(0.01), fixed("moveSpeed", "percent", 0.06)] },
  { id: "greaves", slot: "boots", name: "Greaves", icon: "Items/Armor/Greaves.png", lines: [guard(0.04), vitality(0.25)] },
  { id: "sandals", slot: "boots", name: "Jade Sandals", icon: "Items/Armor/Sandals.png", lines: [guard(0.01), fixed("dodgeCooldown", "percent", -0.08)] },
];

export const WEAPON_BASES: readonly WeaponBase[] = [
  { id: "katana", slot: "weapon", name: "Katana", icon: "Items/Weapons/Katana/Sprite.png", lines: [melee(0.6), { stat: "critChance", kind: "flat", base: 0.04, scaling: "fixed" }] },
  { id: "sword", slot: "weapon", name: "Sword", icon: "Items/Weapons/Sword/Sprite.png", lines: [melee(0.7)] },
  { id: "greatsword", slot: "weapon", name: "Greatsword", icon: "Items/Weapons/BigSword/Sprite.png", lines: [melee(0.95), { stat: "attackSpeed", kind: "percent", base: -0.1, scaling: "fixed" }] },
  { id: "rapier", slot: "weapon", name: "Rapier", icon: "Items/Weapons/Rapier/Sprite.png", lines: [melee(0.45), { stat: "attackSpeed", kind: "percent", base: 0.12, scaling: "fixed" }] },
  { id: "sai", slot: "weapon", name: "Sai", icon: "Items/Weapons/Sai/Sprite.png", lines: [melee(0.5), { stat: "dodgeCooldown", kind: "percent", base: -0.08, scaling: "fixed" }] },
  { id: "axe", slot: "weapon", name: "Axe", icon: "Items/Weapons/Axe/Sprite.png", lines: [melee(0.75), { stat: "critMultiplier", kind: "flat", base: 0.3, scaling: "fixed" }] },
  { id: "bow", slot: "weapon", name: "Bow", icon: "Items/Weapons/Bow/Sprite.png", lines: [ranged(0.6), fixed("critChance", "flat", 0.04)] },
  { id: "longbow", slot: "weapon", name: "Longbow", icon: "Items/Weapons/Bow2/Sprite.png", lines: [ranged(0.9), fixed("rangedCooldown", "percent", 0.08)] },
  { id: "spirit_wand", slot: "weapon", name: "Spirit Wand", icon: "Items/Weapons/MagicWand/Sprite.png", lines: [ranged(0.45), fixed("rangedCooldown", "percent", -0.1)] },
];

const percentText = (value: number): string => `${Math.round(value * 100)}%`;

export const RELIC_BASES: readonly RelicBase[] = [
  {
    id: "ember_heart", slot: "relic", name: "Ember Heart", icon: "Items/Resource/GemRed.png", lines: [],
    describe: (power) => `${percentText(emberChance(power))} chance for melee hits to burn`,
    hooks: (effects, power) => ({
      onHit: (hit) => { if (hit.source === "melee" && effects.rng.chance(emberChance(power))) effects.applyStatus(hit.targetId, "burn"); },
    }),
  },
  {
    id: "hourglass", slot: "relic", name: "Hourglass", icon: "Items/Object/Hourglass.png", lines: [],
    describe: (power) => `Gain ${shieldAmount(power)} shield on entering a room`,
    hooks: (effects, power) => ({ onRoomEnter: () => effects.addShield(shieldAmount(power)) }),
  },
  {
    id: "gold_key", slot: "relic", name: "Gold Key", icon: "Items/Treasure/GoldKey.png", lines: [],
    describe: (power) => `25% chance for kills to drop ${goldAmount(power)} extra gold`,
    hooks: (effects, power) => ({ onKill: () => { if (effects.rng.chance(0.25)) effects.addGold(goldAmount(power)); } }),
  },
  {
    id: "feather", slot: "relic", name: "Feather", icon: "Items/Resource/feather.png", lines: [],
    describe: (power) => `Dodging slows enemies within ${featherRadius(power)} px`,
    hooks: (effects, power) => ({ onDodge: (dodge) => effects.applyStatusInRadius(dodge.x, dodge.y, featherRadius(power), "slow") }),
  },
  {
    id: "lucky_die", slot: "relic", name: "Lucky Die", icon: "Items/Object/Dice 20.png", lines: [],
    describe: (power) => `Crits arc to ${dieJumps(power)} nearby enemies`,
    hooks: (effects, power) => ({
      onHit: (hit) => { if (hit.isCrit && hit.source !== "effect") effects.chainLightning(hit.targetId, dieJumps(power), Math.max(1, Math.round(hit.damage * 0.4))); },
    }),
  },
  {
    id: "gourd", slot: "relic", name: "Gourd", icon: "Items/Object/Gourd.png", lines: [],
    describe: (power) => `${percentText(gourdChance(power))} chance to heal 1 after clearing a room`,
    hooks: (effects, power) => ({ onRoomClear: () => { if (effects.rng.chance(gourdChance(power))) effects.healPlayer(1); } }),
  },
];

function emberChance(power: number): number {
  return Math.min(0.5, 0.1 * power);
}
function shieldAmount(power: number): number {
  return Math.max(1, Math.round(power / 2));
}
function goldAmount(power: number): number {
  return Math.max(1, Math.round(power));
}
function featherRadius(power: number): number {
  return Math.round(Math.min(140, 50 + 10 * power));
}
function dieJumps(power: number): number {
  return Math.min(6, 1 + Math.floor(power / 2));
}
function gourdChance(power: number): number {
  return Math.min(0.6, 0.15 * power);
}

/**
 * Named uniques: hand-made legendaries with fixed lines and, often, an effect.
 * Each boss has a signature unique; the rest drop anywhere their rules allow.
 * Armor icons are drawn by scripts/generate-gear-icons.mjs.
 */
export const UNIQUE_BASES: readonly ItemBase[] = [
  {
    id: "kagemaru", slot: "weapon", name: "Kagemaru", icon: "Items/Weapons/Ninjaku/Sprite.png",
    lines: [melee(0.85), fixed("critChance", "flat", 0.08)],
    unique: { flavor: "The Red Samurai's shadow blade. It cuts twice: once now, once later.", sources: ["boss:giant_red_samurai"], minTier: 1, minFloor: 1, weight: 1 },
    effect: {
      describe: (power) => `Crits make enemies bleed (${bleedStacks(power)} stacks)`,
      hooks: (effects, power) => ({ onHit: (hit) => { if (hit.isCrit && hit.source === "melee") effects.applyStatus(hit.targetId, "bleed", bleedStacks(power)); } }),
    },
  },
  {
    id: "stormcaller", slot: "weapon", name: "Stormcaller", icon: "Items/Weapons/Lance/Sprite.png",
    lines: [melee(0.7), fixed("attackSpeed", "percent", 0.08)],
    unique: { flavor: "Forged on the thirtieth floor, where the sky leaks through the stone.", sources: ["enemy", "elite"], minTier: 1, minFloor: 4, weight: 1 },
    effect: {
      describe: (power) => `${percentText(stormChance(power))} chance for melee hits to call lightning`,
      hooks: (effects, power) => ({
        onHit: (hit) => { if (hit.source === "melee" && effects.rng.chance(stormChance(power))) effects.chainLightning(hit.targetId, 2, Math.max(1, Math.round(hit.damage * 0.5))); },
      }),
    },
  },
  {
    id: "oni_kabuto", slot: "helmet", name: "Oni Kabuto", icon: "Items/Armor/OniKabuto.png",
    lines: [guard(0.05), fixed("critMultiplier", "flat", 0.35)],
    unique: { flavor: "Wear the demon's face and the demons hesitate.", sources: ["elite", "boss:demon_cyclop"], minTier: 1, minFloor: 1, weight: 1 },
  },
  {
    id: "shadow_gi", slot: "chest", name: "Shadow Gi", icon: "Items/Armor/ShadowGi.png",
    lines: [guard(0.04), fixed("dodgeCooldown", "percent", -0.12)],
    unique: { flavor: "Stitched from the cloth between two shadows.", sources: ["enemy", "elite"], minTier: 1, minFloor: 2, weight: 1 },
    effect: {
      describe: (power) => `${percentText(shadowChance(power))} chance to gain 1 shield when you dodge`,
      hooks: (effects, power) => ({ onDodge: () => { if (effects.rng.chance(shadowChance(power))) effects.addShield(1); } }),
    },
  },
  {
    id: "dragon_claws", slot: "gloves", name: "Dragon Claws", icon: "Items/Armor/DragonClaws.png",
    lines: [guard(0.02), fixed("attackSpeed", "percent", 0.1), melee(0.2)],
    unique: { flavor: "Each knuckle is a scale. Each scale remembers a fire.", sources: ["enemy", "elite"], minTier: 2, minFloor: 1, weight: 1 },
  },
  {
    id: "wind_tabi", slot: "boots", name: "Wind Tabi", icon: "Items/Armor/WindTabi.png",
    lines: [guard(0.01), fixed("moveSpeed", "percent", 0.1), fixed("dodgeCooldown", "percent", -0.08)],
    unique: { flavor: "The floor never quite catches you.", sources: ["enemy", "elite"], minTier: 1, minFloor: 1, weight: 1 },
  },
  {
    id: "slime_core", slot: "relic", name: "Slime Core", icon: "Items/Resource/GemGreen.png", lines: [],
    unique: { flavor: "Still warm. Still wobbling.", sources: ["boss:giant_slime"], minTier: 1, minFloor: 1, weight: 1 },
    describe: (power) => `${percentText(coreChance(power))} chance for kills to heal 1`,
    hooks: (effects, power) => ({ onKill: () => { if (effects.rng.chance(coreChance(power))) effects.healPlayer(1); } }),
  },
  {
    id: "cyclops_eye", slot: "relic", name: "Eye of the Cyclop", icon: "Items/Resource/GemYellow.png", lines: [],
    unique: { flavor: "It still watches. It still hates.", sources: ["boss:demon_cyclop"], minTier: 1, minFloor: 1, weight: 1 },
    describe: (power) => `${percentText(eyeChance(power))} chance for melee hits to poison nearby enemies`,
    hooks: (effects, power) => ({
      onHit: (hit) => { if (hit.source === "melee" && effects.rng.chance(eyeChance(power))) effects.applyStatusInRadius(hit.x, hit.y, 48, "poison"); },
    }),
  },
];

/**
 * Mythics: named items with a fixed supply. Each copy is numbered; the server
 * hands them out one at a time (apps/website/lib/mythics.ts). Accounts only.
 */
export const MYTHIC_BASES: readonly ItemBase[] = [
  {
    id: "muramasa", slot: "weapon", name: "Muramasa", icon: "Items/Weapons/Sword2/Sprite.png",
    lines: [melee(1.15), fixed("critChance", "flat", 0.1), fixed("attackSpeed", "percent", 0.06)],
    unique: { flavor: "It was never forged. It was summoned, and it is still hungry.", sources: ["enemy", "elite", "boss:giant_slime", "boss:giant_red_samurai", "boss:demon_cyclop"], minTier: 1, minFloor: 1, weight: 1, supply: 10 },
    effect: {
      describe: (power) => `Kills have a ${percentText(hungerChance(power))} chance to heal 1 and reset your throw`,
      hooks: (effects, power) => ({ onKill: () => { if (effects.rng.chance(hungerChance(power))) { effects.healPlayer(1); effects.resetRangedCooldown(); } } }),
    },
  },
  {
    id: "tengu_mask", slot: "helmet", name: "Tengu Mask", icon: "Items/Armor/TenguMask.png",
    lines: [guard(0.07), fixed("moveSpeed", "percent", 0.08), fixed("dodgeCooldown", "percent", -0.1)],
    unique: { flavor: "The mountain spirit lends you its face, and asks for nothing. Yet.", sources: ["enemy", "elite", "boss:giant_slime", "boss:giant_red_samurai", "boss:demon_cyclop"], minTier: 1, minFloor: 1, weight: 1, supply: 10 },
    effect: {
      describe: (power) => `Dodging leaves a gust that slows enemies within ${tenguRadius(power)} px`,
      hooks: (effects, power) => ({ onDodge: (dodge) => effects.applyStatusInRadius(dodge.x, dodge.y, tenguRadius(power), "slow") }),
    },
  },
  {
    id: "heart_of_kensai", slot: "relic", name: "Heart of Kensai", icon: "Items/Resource/GemPurple.png", lines: [],
    unique: { flavor: "The first sword saint's heart, crystallized. It beats when you fight.", sources: ["enemy", "elite", "boss:giant_slime", "boss:giant_red_samurai", "boss:demon_cyclop"], minTier: 1, minFloor: 1, weight: 1, supply: 10 },
    describe: (power) => `Gain ${heartShield(power)} shield on entering a room; melee crits burn`,
    hooks: (effects, power) => ({
      onRoomEnter: () => effects.addShield(heartShield(power)),
      onHit: (hit) => { if (hit.isCrit && hit.source === "melee") effects.applyStatus(hit.targetId, "burn"); },
    }),
  },
];

function hungerChance(power: number): number {
  return Math.min(0.4, 0.12 * power);
}
function tenguRadius(power: number): number {
  return Math.round(Math.min(160, 70 + 12 * power));
}
function heartShield(power: number): number {
  return Math.max(1, Math.round(power * 0.8));
}

function bleedStacks(power: number): number {
  return Math.min(4, 1 + Math.floor(power / 2));
}
function stormChance(power: number): number {
  return Math.min(0.35, 0.08 * power);
}
function shadowChance(power: number): number {
  return Math.min(0.8, 0.3 * power);
}
function coreChance(power: number): number {
  return Math.min(0.3, 0.06 * power);
}
function eyeChance(power: number): number {
  return Math.min(0.4, 0.1 * power);
}

export const ITEM_BASES: readonly ItemBase[] = [...WEAPON_BASES, ...ARMOR_BASES, ...RELIC_BASES, ...UNIQUE_BASES, ...MYTHIC_BASES];

/** A Mythic's supply, or null for any other base. */
export function mythicSupply(baseId: string): number | null {
  return getItemBase(baseId)?.unique?.supply ?? null;
}

/** Bases that fit one slot, named uniques included. */
export function itemBasesFor(slot: ItemSlot): ItemBase[] {
  return ITEM_BASES.filter((base) => base.slot === slot);
}

/** Regular (not unique) bases of one slot: what an ordinary drop picks from. */
export function regularBasesFor(slot: ItemSlot): ItemBase[] {
  return ITEM_BASES.filter((base) => base.slot === slot && base.unique === undefined);
}

/** A base's special behavior: a relic's effect, or a named unique's. */
export function itemEffectOf(base: ItemBase): ItemEffect | undefined {
  if (base.slot === "relic") return base;
  return base.effect;
}

const ITEM_BASES_BY_ID = new Map<string, ItemBase>(ITEM_BASES.map((base) => [base.id, base]));

export function getItemBase(id: string): ItemBase | undefined {
  return ITEM_BASES_BY_ID.get(id);
}

/** Texture key of an item base's icon (loaded in BootScene). */
export function itemIconKey(baseId: string): string {
  return `item-icon-${baseId}`;
}

/**
 * Bonus lines a rare or better item can roll on top of its base lines. Keyed so a
 * stored item refers to a line by id and picks up balance changes.
 */
export const EXTRA_LINES = {
  attackSpeed: { stat: "attackSpeed", kind: "percent", base: 0.06, scaling: "fixed" },
  critChance: { stat: "critChance", kind: "flat", base: 0.03, scaling: "fixed" },
  critMultiplier: { stat: "critMultiplier", kind: "flat", base: 0.2, scaling: "fixed" },
  moveSpeed: { stat: "moveSpeed", kind: "percent", base: 0.04, scaling: "fixed" },
  armor: { stat: "armor", kind: "flat", base: 0.03, scaling: "fixed" },
  dodgeCooldown: { stat: "dodgeCooldown", kind: "percent", base: -0.05, scaling: "fixed" },
  rangedDamage: { stat: "rangedDamage", kind: "flat", base: 0.4, scaling: "level" },
} as const satisfies Record<string, ItemStatLine>;

export type ExtraLineId = keyof typeof EXTRA_LINES;

function isExtraLineId(value: string): value is ExtraLineId {
  return Object.hasOwn(EXTRA_LINES, value);
}

export const EXTRA_LINE_IDS: readonly ExtraLineId[] = Object.keys(EXTRA_LINES).filter(isExtraLineId);
