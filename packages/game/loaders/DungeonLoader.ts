import type * as Phaser from "phaser";
import { assetPath } from "./assetPath";
import { DUNGEON_TILESETS } from "../dungeon/tiles";

export const DUNGEON_TEXTURES = {
  chest: "dungeon-chest",
  portal: "dungeon-portal",
  heart: "dungeon-heart",
} as const;

export const PORTAL_ANIMATION = "dungeon-portal-spin";

export function preloadDungeon(scene: Phaser.Scene): void {
  for (const tileset of Object.values(DUNGEON_TILESETS)) {
    scene.load.image(tileset.key, assetPath(tileset.path));
  }
  // 2 frames: closed, open.
  scene.load.spritesheet(DUNGEON_TEXTURES.chest, assetPath("Items/Treasure/LittleTreasureChest.png"), {
    frameWidth: 16,
    frameHeight: 16,
  });
  scene.load.spritesheet(DUNGEON_TEXTURES.portal, assetPath("FX/Magic/Circle/SpriteSheetWhite.png"), {
    frameWidth: 32,
    frameHeight: 32,
  });
  scene.load.image(DUNGEON_TEXTURES.heart, assetPath("Items/Potion/Heart.png"));
}

export function createDungeonAnimations(scene: Phaser.Scene): void {
  if (scene.anims.exists(PORTAL_ANIMATION)) return;
  scene.anims.create({
    key: PORTAL_ANIMATION,
    frames: scene.anims.generateFrameNumbers(DUNGEON_TEXTURES.portal, { start: 0, end: 3 }),
    frameRate: 8,
    repeat: -1,
  });
}
