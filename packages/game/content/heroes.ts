import type { HeroProfile } from "./types";

/**
 * Registry of hero profiles. Migrated from CHARACTER_REGISTRY.
 * Assets live under public/assets/Actor/Characters/{Name}/SeparateAnim/
 */
const HERO_PROFILE_ENTRIES = {
  Boy: {
    id: "Boy",
    displayName: "Boy",
    description: "A young adventurer.",
    assetPath: "Actor/Characters/Boy",
    attackStyle: "melee",
    stats: { speed: 200, maxHealth: 3, projectileDamage: 1 },
    projectileTextureKey: "projectile-shuriken",
    projectileAssetPath: "Items/Projectile/Shuriken.png",
  },
  NinjaDark: {
    id: "NinjaDark",
    displayName: "Shadow Ninja",
    description: "Shuriken thrower. Keeps his distance and dodges often.",
    assetPath: "Actor/Characters/NinjaDark",
    attackStyle: "ranged",
    stats: { speed: 220, maxHealth: 3, projectileDamage: 1.2 },
    baseStats: { dodgeCooldown: 700, rangedCooldown: 300 },
    talentTreeId: "ninja",
    projectileTextureKey: "projectile-shuriken",
    projectileAssetPath: "Items/Projectile/Shuriken.png",
  },
  Hero: {
    id: "Hero",
    displayName: "Hero",
    description: "Brawler. Fights up close: tough and hits hard, but slow to dodge.",
    assetPath: "Actor/Characters/Hero",
    attackStyle: "melee",
    stats: { speed: 190, maxHealth: 5, projectileDamage: 1 },
    baseStats: { meleeDamage: 1.5, armor: 0.25, dodgeCooldown: 1100 },
    talentTreeId: "brawler",
    projectileTextureKey: "projectile-kunai",
    projectileAssetPath: "Items/Projectile/Kunai.png",
  },
  Monk: {
    id: "Monk",
    displayName: "Monk",
    description: "Martial artist. Fast hands and feet, dodges constantly, light on health.",
    assetPath: "Actor/Characters/Monk",
    attackStyle: "melee",
    stats: { speed: 235, maxHealth: 3, projectileDamage: 0.8 },
    baseStats: { meleeDamage: 1.1, attackSpeed: 1.25, dodgeCooldown: 550, rangedCooldown: 550, critChance: 0.05, pickupRadius: 64 },
    talentTreeId: "monk",
    projectileTextureKey: "projectile-kunai",
    projectileAssetPath: "Items/Projectile/Kunai.png",
  },
  NinjaRed: {
    id: "NinjaRed",
    displayName: "Red Ninja",
    assetPath: "Actor/Characters/NinjaRed",
    attackStyle: "melee",
    stats: { speed: 210, maxHealth: 3, projectileDamage: 1 },
    projectileTextureKey: "projectile-shuriken",
    projectileAssetPath: "Items/Projectile/Shuriken.png",
  },
  NinjaBlue: {
    id: "NinjaBlue",
    displayName: "Blue Ninja",
    assetPath: "Actor/Characters/NinjaBlue",
    attackStyle: "melee",
    stats: { speed: 210, maxHealth: 3, projectileDamage: 1 },
    projectileTextureKey: "projectile-shuriken",
    projectileAssetPath: "Items/Projectile/Shuriken.png",
  },
  Cavegirl: {
    id: "Cavegirl",
    displayName: "Cavegirl",
    description: "Archer. Fast, strong arrows; weak in melee.",
    assetPath: "Actor/Characters/Cavegirl",
    attackStyle: "ranged",
    stats: { speed: 200, maxHealth: 3, projectileDamage: 1.6 },
    baseStats: { meleeDamage: 0.7, rangedCooldown: 200, critChance: 0.08 },
    talentTreeId: "hunter",
    projectileTextureKey: "projectile-arrow",
    projectileAssetPath: "Items/Projectile/Arrow.png",
  },
  EggBoy: {
    id: "EggBoy",
    displayName: "Egg Boy",
    assetPath: "Actor/Characters/EggBoy",
    attackStyle: "melee",
    stats: { speed: 190, maxHealth: 3, projectileDamage: 1 },
    projectileTextureKey: "projectile-kunai",
    projectileAssetPath: "Items/Projectile/Kunai.png",
  },
  NinjaMasked: {
    id: "NinjaMasked",
    displayName: "Masked Ninja",
    assetPath: "Actor/Characters/NinjaMasked",
    attackStyle: "melee",
    stats: { speed: 210, maxHealth: 3, projectileDamage: 1 },
    projectileTextureKey: "projectile-shuriken",
    projectileAssetPath: "Items/Projectile/Shuriken.png",
  },
  LionYellow: {
    id: "LionYellow",
    displayName: "Lion Hunter",
    assetPath: "Actor/Characters/LionYellow",
    attackStyle: "melee",
    stats: { speed: 200, maxHealth: 3, projectileDamage: 1 },
    projectileTextureKey: "projectile-arrow",
    projectileAssetPath: "Items/Projectile/Arrow.png",
  },
  CaveLion2: {
    id: "CaveLion2",
    displayName: "Cave Lion",
    assetPath: "Actor/Characters/CaveLion2",
    attackStyle: "melee",
    stats: { speed: 200, maxHealth: 3, projectileDamage: 1 },
    projectileTextureKey: "projectile-kunai",
    projectileAssetPath: "Items/Projectile/Kunai.png",
  },
} satisfies Record<string, HeroProfile>;

export const HERO_PROFILES: Readonly<Record<string, HeroProfile>> = HERO_PROFILE_ENTRIES;

/** Fallback when a configured hero id is unknown. */
export const DEFAULT_HERO_PROFILE: HeroProfile = HERO_PROFILE_ENTRIES.Boy;

/**
 * Heroes playable in v1: one ranged (Shadow Ninja) and one melee (Hero, the brawler).
 * Cavegirl and Monk keep their profiles and talent trees but are not offered for now.
 * Other pack characters become cosmetics later.
 */
export const V1_HERO_IDS = ["NinjaDark", "Hero"] as const;
export type V1HeroId = (typeof V1_HERO_IDS)[number];

/** Hero used when nothing has been selected yet. */
export const PLAYER_CHARACTER_ID: V1HeroId = "NinjaDark";

/** Animation/texture prefix for a hero (BootScene loads one set per v1 hero). */
export function heroAnimationPrefix(heroId: string): string {
  return `hero-${heroId}`;
}

export function heroFacesetKey(heroId: string): string {
  return `hero-${heroId}-faceset`;
}

/** Resolve a stored hero id to a playable v1 hero, falling back to the default. */
export function resolveV1Hero(heroId: string | null | undefined): HeroProfile {
  const id = V1_HERO_IDS.find((candidate) => candidate === heroId) ?? PLAYER_CHARACTER_ID;
  return HERO_PROFILES[id] ?? DEFAULT_HERO_PROFILE;
}

export function getHeroProfile(id: string): HeroProfile | undefined {
  return HERO_PROFILES[id];
}
