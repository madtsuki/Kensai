import type { CharacterConfig } from "./CharacterConfig";

/**
 * Registry of available characters. Add entries for characters whose assets
 * have been copied to public/assets/game/{assetPrefix}-idle.png, etc.
 *
 * To add a character: copy Idle.png, Walk.png, Attack.png from
 * assets/Actor/Characters/{Name}/SeparateAnim/ to public/assets/game/
 * and rename to {assetPrefix}-idle.png, {assetPrefix}-walk.png, {assetPrefix}-attack.png
 */
export const CHARACTER_REGISTRY: Record<string, CharacterConfig> = {
  Boy: { id: "Boy", assetPrefix: "boy" },
  NinjaRed: { id: "NinjaRed", assetPrefix: "ninja-red" },
  NinjaBlue: { id: "NinjaBlue", assetPrefix: "ninja-blue" },
  Cavegirl: { id: "Cavegirl", assetPrefix: "cavegirl" },
  EggBoy: { id: "EggBoy", assetPrefix: "egg-boy" },
  CaveLion2: { id: "CaveLion2", assetPrefix: "cave-lion-2" },
};

/** Character to use as the player. Change this to switch characters. */
export const PLAYER_CHARACTER_ID = "Boy";

export function getCharacterConfig(id: string): CharacterConfig | undefined {
  return CHARACTER_REGISTRY[id];
}
