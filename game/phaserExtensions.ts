import * as Phaser from "phaser";
import { Monster } from "./entities/Monster";
import type { EnemyProfile } from "./config/profiles/types";
import { isSceneWithPlayer } from "./entities/Monster";

/* eslint-disable @typescript-eslint/no-namespace -- Phaser type augmentation requires declare global namespace */
declare global {
  namespace Phaser.GameObjects {
    interface GameObjectFactory {
      enemy(
        x: number,
        y: number,
        profile: EnemyProfile,
        hp: number
      ): Monster;
    }
  }
}
/* eslint-enable @typescript-eslint/no-namespace */

/**
 * Registers custom game object factory methods.
 * Call before creating the Phaser game.
 */
export function registerPhaserExtensions(): void {
  /* eslint-disable @typescript-eslint/consistent-type-assertions -- Phaser prototype patching requires assertion */
  const proto = Phaser.GameObjects.GameObjectFactory.prototype as unknown as Record<
    string,
    (x: number, y: number, profile: EnemyProfile, hp: number) => Monster
  >;
  /* eslint-enable @typescript-eslint/consistent-type-assertions */
  proto.enemy = function (
    this: Phaser.GameObjects.GameObjectFactory,
    x: number,
    y: number,
    profile: EnemyProfile,
    hp: number
  ) {
    if (!isSceneWithPlayer(this.scene)) {
      throw new Error("Enemy factory requires scene with player");
    }
    const scene = this.scene;
    const enemy = new Monster(scene, x, y, profile, hp);
    this.displayList.add(enemy);
    this.updateList.add(enemy);
    return enemy;
  };
}
