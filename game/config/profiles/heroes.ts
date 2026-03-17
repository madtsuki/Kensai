import type { HeroProfile } from "./types";

/**
 * Registry of hero profiles. Migrated from CHARACTER_REGISTRY.
 * Assets live under public/assets/Actor/Characters/{Name}/SeparateAnim/
 */
export const HERO_PROFILES: Record<string, HeroProfile> = {
  Boy: {
    id: "Boy",
    displayName: "Boy",
    description: "A young adventurer.",
    assetPath: "Actor/Characters/Boy",
    stats: { speed: 200, maxHealth: 3, projectileDamage: 1 },
  },
  NinjaDark: {
    id: "NinjaDark",
    displayName: "Shadow Ninja",
    description: "Swift and deadly.",
    assetPath: "Actor/Characters/NinjaDark",
    stats: { speed: 220, maxHealth: 3, projectileDamage: 1 },
  },
  NinjaRed: {
    id: "NinjaRed",
    displayName: "Red Ninja",
    assetPath: "Actor/Characters/NinjaRed",
    stats: { speed: 210, maxHealth: 3, projectileDamage: 1 },
  },
  NinjaBlue: {
    id: "NinjaBlue",
    displayName: "Blue Ninja",
    assetPath: "Actor/Characters/NinjaBlue",
    stats: { speed: 210, maxHealth: 3, projectileDamage: 1 },
  },
  Cavegirl: {
    id: "Cavegirl",
    displayName: "Cavegirl",
    assetPath: "Actor/Characters/Cavegirl",
    stats: { speed: 200, maxHealth: 3, projectileDamage: 1 },
  },
  EggBoy: {
    id: "EggBoy",
    displayName: "Egg Boy",
    assetPath: "Actor/Characters/EggBoy",
    stats: { speed: 190, maxHealth: 3, projectileDamage: 1 },
  },
  CaveLion2: {
    id: "CaveLion2",
    displayName: "Cave Lion",
    assetPath: "Actor/Characters/CaveLion2",
    stats: { speed: 200, maxHealth: 3, projectileDamage: 1 },
  },
};

/** Character to use as the player. Change this to switch characters. */
export const PLAYER_CHARACTER_ID = "NinjaDark";

export function getHeroProfile(id: string): HeroProfile | undefined {
  return HERO_PROFILES[id];
}
