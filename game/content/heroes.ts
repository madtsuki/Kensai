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
    description: "Swift and deadly.",
    assetPath: "Actor/Characters/NinjaDark",
    stats: { speed: 220, maxHealth: 3, projectileDamage: 1 },
    projectileTextureKey: "projectile-shuriken",
    projectileAssetPath: "Items/Projectile/Shuriken.png",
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
    assetPath: "Actor/Characters/Cavegirl",
    stats: { speed: 200, maxHealth: 3, projectileDamage: 1 },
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

/** Character to use as the player. Change this to switch characters. */
export const PLAYER_CHARACTER_ID = "NinjaDark";

export function getHeroProfile(id: string): HeroProfile | undefined {
  return HERO_PROFILES[id];
}
