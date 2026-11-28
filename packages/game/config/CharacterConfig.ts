/**
 * Configuration for loading a Ninja Adventure pack character.
 * All characters in the pack share the same frame layout.
 */
export interface CharacterConfig {
  /** Unique ID (e.g. "Boy", "NinjaRed") */
  id: string;
  /** Asset path under /assets/ (e.g. "Actor/Characters/Boy" -> .../Actor/Characters/Boy/SeparateAnim/Idle.png) */
  assetPath: string;
}

/**
 * Ninja Adventure SeparateAnim frame layout (consistent across pack):
 * - Idle.png: 4 frames = [down, up, left, right] (static directional poses)
 * - Walk.png: 4x4 grid, each row = [down, up, left, right]; columns = walk cycle
 *   walk-down: [0,4,8,12], walk-up: [1,5,9,13], walk-left: [2,6,10,14], walk-right: [3,7,11,15]
 * - Attack.png: 4 frames in a row (play once)
 */
export const NINJA_ADVENTURE_FRAME_LAYOUT = {
  idle: { down: 0, up: 1, left: 2, right: 3 },
  walk: {
    down: [0, 4, 8, 12],
    up: [1, 5, 9, 13],
    left: [2, 6, 10, 14],
    right: [3, 7, 11, 15],
  },
  attack: { start: 0, end: 3 },
} as const;
