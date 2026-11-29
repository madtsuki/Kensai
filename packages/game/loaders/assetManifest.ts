import { HERO_PROFILES, V1_HERO_IDS } from "../content/heroes";
import { ALL_ENEMY_PROFILES } from "../content/enemies";
import { BOSSES } from "../content/bosses";
import { AUGMENT_ICONS } from "../content/augments";
import { MEDAL_ICONS } from "../content/medalIcons";
import { talentIconPaths } from "../content/talents";
import { AUDIO_ASSETS } from "../config/audio";
import { DUNGEON_TILESETS } from "../dungeon/tiles";
import { PICKUP_TEXTURES } from "../content/pickups";
import { UNLOCKS } from "../shared/meta";
import { SLASH_FX } from "./FxLoader";
import { ITEM_BASES } from "../shared/loot/catalog";

/** Files loaded outside the content tables (FX sheets, dungeon props). */
const EXTRA_ASSETS = [
  "FX/Projectile/EnergyBall.png",
  "Items/Treasure/LittleTreasureChest.png",
  "FX/Magic/Circle/SpriteSheetWhite.png",
  "Items/Potion/Heart.png",
] as const;

/**
 * Every file under public/assets the game can load, relative to /assets.
 * Drives the standalone build (only these are copied) and the size budget test.
 */
export function collectRuntimeAssets(): string[] {
  const files = new Set<string>();
  const characters = new Set<string>(V1_HERO_IDS);
  for (const unlock of UNLOCKS) {
    if (unlock.kind === "skin" && unlock.characterId !== undefined) characters.add(unlock.characterId);
  }
  for (const characterId of characters) {
    const hero = HERO_PROFILES[characterId];
    if (hero === undefined) continue;
    for (const sheet of ["Idle.png", "Walk.png", "Attack.png"]) files.add(`${hero.assetPath}/SeparateAnim/${sheet}`);
    files.add(`${hero.assetPath}/Faceset.png`);
  }
  for (const hero of Object.values(HERO_PROFILES)) files.add(hero.projectileAssetPath);
  for (const enemy of Object.values(ALL_ENEMY_PROFILES)) files.add(`${enemy.assetPath}/${enemy.assetFileName ?? "SpriteSheet.png"}`);
  for (const boss of BOSSES) {
    files.add(`${boss.assetPath}/${boss.idle.file}`);
    if (boss.walk !== undefined) files.add(`${boss.assetPath}/${boss.walk.file}`);
    files.add(`${boss.assetPath}/${boss.faceset}`);
  }
  for (const path of Object.values(SLASH_FX)) files.add(path);
  for (const tileset of Object.values(DUNGEON_TILESETS)) files.add(tileset.path);
  for (const texture of Object.values(PICKUP_TEXTURES)) files.add(texture.path);
  for (const path of Object.values(AUGMENT_ICONS)) files.add(path);
  for (const path of Object.values(MEDAL_ICONS)) files.add(path);
  for (const path of talentIconPaths()) files.add(path);
  for (const base of ITEM_BASES) files.add(base.icon);
  for (const path of EXTRA_ASSETS) files.add(path);
  for (const group of [AUDIO_ASSETS.music, AUDIO_ASSETS.sfx]) {
    for (const path of Object.values(group)) files.add(`Audio/${path}`);
  }
  return [...files].sort();
}

/** Initial download budget for the game's runtime assets (bytes). */
export const ASSET_BUDGET_BYTES = 15 * 1024 * 1024;
