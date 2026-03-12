import type { CharacterConfig } from "./CharacterConfig";

/**
 * Registry of available characters. Add entries for characters whose assets
 * live under public/assets/actor/{assetPath}/animations/ (Idle.png, Walk.png, Attack.png).
 *
 * To add a character: copy the character folder to public/assets/actor/characters/{name}/
 * with the same structure (animations/Idle.png, Walk.png, Attack.png).
 */
export const CHARACTER_REGISTRY: Record<string, CharacterConfig> = {
  Boy: { id: "Boy", assetPath: "actor/characters/boy" },
  NinjaDark: { id: "NinjaDark", assetPath: "actor/characters/ninja-dark" },
  NinjaRed: { id: "NinjaRed", assetPath: "actor/characters/ninja-red" },
  NinjaBlue: { id: "NinjaBlue", assetPath: "actor/characters/ninja-blue" },
  Cavegirl: { id: "Cavegirl", assetPath: "actor/characters/cavegirl" },
  EggBoy: { id: "EggBoy", assetPath: "actor/characters/egg-boy" },
  CaveLion2: { id: "CaveLion2", assetPath: "actor/characters/cave-lion-2" },
};

/** Character to use as the player. Change this to switch characters. */
export const PLAYER_CHARACTER_ID = "NinjaDark";

export function getCharacterConfig(id: string): CharacterConfig | undefined {
  return CHARACTER_REGISTRY[id];
}
