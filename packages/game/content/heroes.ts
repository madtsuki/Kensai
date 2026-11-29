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
    stats: { speed: 200, maxHealth: 3, projectileDamage: 1 },
    projectileTextureKey: "projectile-shuriken",
    projectileAssetPath: "Items/Projectile/Shuriken.png",
  },
  NinjaDark: {
    id: "NinjaDark",
    displayName: "Shadow Ninja",
    description: "Blade master. Hits hard up close and dodges often.",
    assetPath: "Actor/Characters/NinjaDark",
    stats: { speed: 220, maxHealth: 3, projectileDamage: 1 },
    baseStats: { meleeDamage: 1.4, dodgeCooldown: 700, rangedCooldown: 450 },
    talentTreeId: "ninja",
    projectileTextureKey: "projectile-shuriken",
    projectileAssetPath: "Items/Projectile/Shuriken.png",
  },
  Hero: {
    id: "Hero",
    displayName: "Hero",
    description: "Brawler. Tough and hits hard, but slow to dodge.",
    assetPath: "Actor/Characters/Hero",
    stats: { speed: 190, maxHealth: 4, projectileDamage: 1 },
    baseStats: { meleeDamage: 1.5, armor: 0.1, dodgeCooldown: 1100, rangedCooldown: 500 },
    talentTreeId: "brawler",
    projectileTextureKey: "projectile-kunai",
    projectileAssetPath: "Items/Projectile/Kunai.png",
  },
  Monk: {
    id: "Monk",
    displayName: "Monk",
    description: "Martial artist. Fast hands and feet, dodges constantly, light on health.",
    assetPath: "Actor/Characters/Monk",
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
    stats: { speed: 210, maxHealth: 3, projectileDamage: 1 },
    projectileTextureKey: "projectile-shuriken",
    projectileAssetPath: "Items/Projectile/Shuriken.png",
  },
  NinjaBlue: {
    id: "NinjaBlue",
    displayName: "Blue Ninja",
    assetPath: "Actor/Characters/NinjaBlue",
    stats: { speed: 210, maxHealth: 3, projectileDamage: 1 },
    projectileTextureKey: "projectile-shuriken",
    projectileAssetPath: "Items/Projectile/Shuriken.png",
  },
  Cavegirl: {
    id: "Cavegirl",
    displayName: "Cavegirl",
    description: "Archer. Fast, strong arrows; weak in melee.",
    assetPath: "Actor/Characters/Cavegirl",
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
    stats: { speed: 190, maxHealth: 3, projectileDamage: 1 },
    projectileTextureKey: "projectile-kunai",
    projectileAssetPath: "Items/Projectile/Kunai.png",
  },
  NinjaMasked: {
    id: "NinjaMasked",
    displayName: "Masked Ninja",
    assetPath: "Actor/Characters/NinjaMasked",
    stats: { speed: 210, maxHealth: 3, projectileDamage: 1 },
    projectileTextureKey: "projectile-shuriken",
    projectileAssetPath: "Items/Projectile/Shuriken.png",
  },
  LionYellow: {
    id: "LionYellow",
    displayName: "Lion Hunter",
    assetPath: "Actor/Characters/LionYellow",
    stats: { speed: 200, maxHealth: 3, projectileDamage: 1 },
    projectileTextureKey: "projectile-arrow",
    projectileAssetPath: "Items/Projectile/Arrow.png",
  },
  CaveLion2: {
    id: "CaveLion2",
    displayName: "Cave Lion",
    assetPath: "Actor/Characters/CaveLion2",
    stats: { speed: 200, maxHealth: 3, projectileDamage: 1 },
    projectileTextureKey: "projectile-kunai",
    projectileAssetPath: "Items/Projectile/Kunai.png",
  },
} satisfies Record<string, HeroProfile>;

export const HERO_PROFILES: Readonly<Record<string, HeroProfile>> = HERO_PROFILE_ENTRIES;

/** Fallback when a configured hero id is unknown. */
export const DEFAULT_HERO_PROFILE: HeroProfile = HERO_PROFILE_ENTRIES.Boy;

/** Heroes playable in v1. Other pack characters become cosmetics later. */
export const V1_HERO_IDS = ["NinjaDark", "Cavegirl", "Hero", "Monk"] as const;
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
