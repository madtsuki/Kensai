import type * as Phaser from "phaser";
import { assetPath } from "./assetPath";
import { ENEMY_PROJECTILE_TEXTURE } from "../content/enemies/monsters";

/** Slash FX spritesheets: 4 frames of 32x32 in a row. Keys match ComboStep.fxKey. */
export const SLASH_FX = {
  "fx-slash": "FX/SlashFx/Slash/SpriteSheet.png",
  "fx-slash-curved": "FX/SlashFx/SlashCurved/SpriteSheet.png",
  "fx-slash-double": "FX/SlashFx/SlashDouble/SpriteSheet.png",
} as const;

export function preloadFx(scene: Phaser.Scene): void {
  for (const [key, path] of Object.entries(SLASH_FX)) {
    scene.load.spritesheet(key, assetPath(path), { frameWidth: 32, frameHeight: 32 });
  }
  scene.load.spritesheet(ENEMY_PROJECTILE_TEXTURE, assetPath("FX/Projectile/EnergyBall.png"), {
    frameWidth: 16,
    frameHeight: 16,
  });
}

/** Creates `${key}-play` one-shot animations for every slash sheet. */
export function createFxAnimations(scene: Phaser.Scene): void {
  for (const key of Object.keys(SLASH_FX)) {
    const animationKey = `${key}-play`;
    if (scene.anims.exists(animationKey)) continue;
    scene.anims.create({
      key: animationKey,
      frames: scene.anims.generateFrameNumbers(key, { start: 0, end: 3 }),
      frameRate: 24,
      repeat: 0,
    });
  }
}
