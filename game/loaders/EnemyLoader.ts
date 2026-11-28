import type * as Phaser from "phaser";
import { assetPath } from "./assetPath";
import type { EnemyProfile } from "../content/types";
import { NINJA_ADVENTURE_FRAME_LAYOUT } from "../config/CharacterConfig";

/**
 * Loads enemy textures from profiles.
 * Every Ninja Adventure monster sheet (SpriteSheet.png or {Name}.png) is a 4x4 grid
 * with the same layout as character walk sheets.
 */
export function preloadEnemy(scene: Phaser.Scene, profile: EnemyProfile): void {
  const frameConfig = profile.frameConfig ?? { width: 16, height: 16 };
  const fileName = profile.assetFileName ?? "SpriteSheet.png";
  scene.load.spritesheet(profile.textureKey, assetPath(`${profile.assetPath}/${fileName}`), {
    frameWidth: frameConfig.width,
    frameHeight: frameConfig.height,
  });
}

/** Creates `${textureKey}-walk-{down|up|left|right}` animations. Call once in BootScene.create. */
export function createEnemyAnimations(scene: Phaser.Scene, profile: EnemyProfile): void {
  for (const [direction, frames] of Object.entries(NINJA_ADVENTURE_FRAME_LAYOUT.walk)) {
    const key = `${profile.textureKey}-walk-${direction}`;
    if (scene.anims.exists(key)) continue;
    scene.anims.create({
      key,
      frames: scene.anims.generateFrameNumbers(profile.textureKey, { frames: [...frames] }),
      frameRate: 8,
      repeat: -1,
    });
  }
}
