import type { HookHandlers } from "../../core/hooks";
import type { ModifierKind, StatId } from "../../core/stats";
import type { AugmentEffects } from "../../builds/effects";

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

interface ItemBaseFields {
  readonly id: string;
  readonly name: string;
  /** Path under /assets. */
  readonly icon: string;
  /** Lines every item of this base has. */
  readonly lines: readonly ItemStatLine[];
}

export interface WeaponBase extends ItemBaseFields {
  readonly slot: "weapon";
}

export interface RelicBase extends ItemBaseFields {
  readonly slot: "relic";
  /** One-line effect for a given power (items.ts `relicPower`). */
  describe(power: number): string;
  /** Behavior while equipped; power is about 1 at item level 100, common. */
  hooks(effects: AugmentEffects, power: number): HookHandlers;
}

export interface ArmorBase extends ItemBaseFields {
  readonly slot: ArmorSlot;
}

export type ItemBase = WeaponBase | ArmorBase | RelicBase;

const melee = (base: number): ItemStatLine => ({ stat: "meleeDamage", kind: "flat", base, scaling: "level" });
/** Damage reduction: every armor piece has some, chests the most. */
const guard = (base: number): ItemStatLine => ({ stat: "armor", kind: "flat", base, scaling: "fixed" });
const fixed = (stat: ItemStatLine["stat"], kind: ItemStatLine["kind"], base: number): ItemStatLine => ({ stat, kind, base, scaling: "fixed" });

/**
 * Armor: three bases per slot, each trading a little damage reduction for a
 * second stat. Icons are drawn by scripts/generate-gear-icons.mjs.
 */
export const ARMOR_BASES: readonly ArmorBase[] = [
  { id: "iron_helm", slot: "helmet", name: "Iron Helm", icon: "Items/Armor/IronHelm.png", lines: [guard(0.04)] },
  { id: "hood", slot: "helmet", name: "Shinobi Hood", icon: "Items/Armor/Hood.png", lines: [guard(0.02), fixed("critChance", "flat", 0.02)] },
  { id: "kabuto", slot: "helmet", name: "Kabuto", icon: "Items/Armor/Kabuto.png", lines: [guard(0.05), fixed("moveSpeed", "percent", -0.03)] },
  { id: "lamellar", slot: "chest", name: "Lamellar", icon: "Items/Armor/Lamellar.png", lines: [guard(0.06)] },
  { id: "gi", slot: "chest", name: "Training Gi", icon: "Items/Armor/Gi.png", lines: [guard(0.03), fixed("dodgeCooldown", "percent", -0.05)] },
  { id: "plate", slot: "chest", name: "O-yoroi Plate", icon: "Items/Armor/Plate.png", lines: [guard(0.08), fixed("moveSpeed", "percent", -0.05)] },
  { id: "tekko", slot: "gloves", name: "Tekko", icon: "Items/Armor/Tekko.png", lines: [guard(0.02), fixed("attackSpeed", "percent", 0.06)] },
  { id: "wraps", slot: "gloves", name: "Hand Wraps", icon: "Items/Armor/Wraps.png", lines: [guard(0.01), fixed("critChance", "flat", 0.03)] },
  { id: "gauntlets", slot: "gloves", name: "Gauntlets", icon: "Items/Armor/Gauntlets.png", lines: [guard(0.02), melee(0.15)] },
  { id: "tabi", slot: "boots", name: "Tabi", icon: "Items/Armor/Tabi.png", lines: [guard(0.01), fixed("moveSpeed", "percent", 0.06)] },
  { id: "greaves", slot: "boots", name: "Greaves", icon: "Items/Armor/Greaves.png", lines: [guard(0.04)] },
  { id: "sandals", slot: "boots", name: "Jade Sandals", icon: "Items/Armor/Sandals.png", lines: [guard(0.01), fixed("dodgeCooldown", "percent", -0.08)] },
];

export const WEAPON_BASES: readonly WeaponBase[] = [
  { id: "katana", slot: "weapon", name: "Katana", icon: "Items/Weapons/Katana/Sprite.png", lines: [melee(0.6), { stat: "critChance", kind: "flat", base: 0.04, scaling: "fixed" }] },
  { id: "sword", slot: "weapon", name: "Sword", icon: "Items/Weapons/Sword/Sprite.png", lines: [melee(0.7)] },
  { id: "greatsword", slot: "weapon", name: "Greatsword", icon: "Items/Weapons/BigSword/Sprite.png", lines: [melee(0.95), { stat: "attackSpeed", kind: "percent", base: -0.1, scaling: "fixed" }] },
  { id: "rapier", slot: "weapon", name: "Rapier", icon: "Items/Weapons/Rapier/Sprite.png", lines: [melee(0.45), { stat: "attackSpeed", kind: "percent", base: 0.12, scaling: "fixed" }] },
  { id: "sai", slot: "weapon", name: "Sai", icon: "Items/Weapons/Sai/Sprite.png", lines: [melee(0.5), { stat: "dodgeCooldown", kind: "percent", base: -0.08, scaling: "fixed" }] },
  { id: "axe", slot: "weapon", name: "Axe", icon: "Items/Weapons/Axe/Sprite.png", lines: [melee(0.75), { stat: "critMultiplier", kind: "flat", base: 0.3, scaling: "fixed" }] },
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

export const ITEM_BASES: readonly ItemBase[] = [...WEAPON_BASES, ...ARMOR_BASES, ...RELIC_BASES];

/** Bases that fit one slot. */
export function itemBasesFor(slot: ItemSlot): ItemBase[] {
  return ITEM_BASES.filter((base) => base.slot === slot);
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
