import type Phaser from "phaser";
import { assetPath } from "./assetPath";
import type { EnemyProfile } from "../content/types";

/**
 * Loads enemy textures from profiles.
 * Monsters: SpriteSheet.png or {assetFileName} (e.g. Slime.png)
 */
export function preloadEnemy(
  scene: Phaser.Scene,
  profile: EnemyProfile
): void {
  const frameConfig = profile.frameConfig ?? { width: 16, height: 16 };
  const fileName = profile.assetFileName ?? "SpriteSheet.png";
  const fullPath = assetPath(`${profile.assetPath}/${fileName}`);

  if (fileName.endsWith(".png") && fileName !== "SpriteSheet.png") {
    scene.load.image(profile.textureKey, fullPath);
  } else {
    scene.load.spritesheet(profile.textureKey, fullPath, {
      frameWidth: frameConfig.width,
      frameHeight: frameConfig.height,
    });
  }
}
