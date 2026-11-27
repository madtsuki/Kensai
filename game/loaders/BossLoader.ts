import type * as Phaser from "phaser";
import { assetPath } from "./assetPath";
import { BOSSES, bossFacesetKey, bossTextureKey, type BossSheet } from "../content/bosses";

export function preloadBosses(scene: Phaser.Scene): void {
  for (const boss of BOSSES) {
    const sheets: Array<["idle" | "walk", BossSheet]> = [["idle", boss.idle]];
    if (boss.walk !== undefined) sheets.push(["walk", boss.walk]);
    for (const [name, sheet] of sheets) {
      scene.load.spritesheet(bossTextureKey(boss, name), assetPath(`${boss.assetPath}/${sheet.file}`), {
        frameWidth: sheet.frameWidth,
        frameHeight: sheet.frameHeight,
      });
    }
    scene.load.image(bossFacesetKey(boss), assetPath(`${boss.assetPath}/${boss.faceset}`));
  }
}

/** Creates `${textureKey}-loop` animations for each boss sheet. */
export function createBossAnimations(scene: Phaser.Scene): void {
  for (const boss of BOSSES) {
    const sheets: Array<["idle" | "walk", BossSheet]> = [["idle", boss.idle]];
    if (boss.walk !== undefined) sheets.push(["walk", boss.walk]);
    for (const [name, sheet] of sheets) {
      const textureKey = bossTextureKey(boss, name);
      const key = `${textureKey}-loop`;
      if (scene.anims.exists(key)) continue;
      scene.anims.create({
        key,
        frames: scene.anims.generateFrameNumbers(textureKey, { start: 0, end: sheet.frames - 1 }),
        frameRate: 8,
        repeat: -1,
      });
    }
  }
}
