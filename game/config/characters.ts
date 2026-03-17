import type { CharacterConfig } from "./CharacterConfig";

/**
 * @deprecated Use HERO_PROFILES from config/profiles/heroes.ts instead.
 * Registry of available characters. Add entries for characters whose assets
 * live under public/assets/Actor/Characters/{Name}/SeparateAnim/ (Idle.png, Walk.png, Attack.png).
 *
 * To add a character: ensure the folder exists at public/assets/Actor/Characters/{Name}/SeparateAnim/
 * with Idle.png, Walk.png, and Attack.png.
 */
export const CHARACTER_REGISTRY: Record<string, CharacterConfig> = {
  Boy: { id: "Boy", assetPath: "Actor/Characters/Boy" },
  NinjaDark: { id: "NinjaDark", assetPath: "Actor/Characters/NinjaDark" },
  NinjaRed: { id: "NinjaRed", assetPath: "Actor/Characters/NinjaRed" },
  NinjaBlue: { id: "NinjaBlue", assetPath: "Actor/Characters/NinjaBlue" },
  Cavegirl: { id: "Cavegirl", assetPath: "Actor/Characters/Cavegirl" },
  EggBoy: { id: "EggBoy", assetPath: "Actor/Characters/EggBoy" },
  CaveLion2: { id: "CaveLion2", assetPath: "Actor/Characters/CaveLion2" },
};

/** Character to use as the player. Change this to switch characters. */
export const PLAYER_CHARACTER_ID = "NinjaDark";

export function getCharacterConfig(id: string): CharacterConfig | undefined {
  return CHARACTER_REGISTRY[id];
}
