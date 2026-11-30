/**
 * Feature switches for parts of the game and site that exist but are hidden for now.
 *
 * Leaderboards are off until the game's scoring and progression settle. The code, API
 * route and data stay in place; flip this to bring back the menu entry, the game-over
 * rank card, the home page high scores and the stats page boards.
 */
export const LEADERBOARDS_ENABLED = false;

/**
 * Augments are paused while their place in the game is decided (talent tree or item
 * effects). No drafts after rooms, chests or bosses, no augments in the shop, and the
 * augment unlocks leave the souls shop. The augment content and runtime stay in place.
 */
export const AUGMENTS_ENABLED = false;
