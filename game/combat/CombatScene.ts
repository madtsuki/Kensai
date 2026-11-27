import type * as Phaser from "phaser";
import type { EnemyProjectileConfig } from "../content/types";
import type { Enemy } from "../entities/Enemy";

/** What enemy AI needs from the scene it lives in. */
export interface CombatScene extends Phaser.Scene {
  readonly player: Phaser.Physics.Arcade.Sprite;
  fireEnemyProjectile(from: Enemy, angle: number, config: EnemyProjectileConfig): void;
  summonEnemies(summoner: Enemy, enemyId: string, count: number): void;
  countSummons(summoner: Enemy): number;
}

export function isCombatScene(scene: Phaser.Scene): scene is CombatScene {
  return (
    "player" in scene &&
    scene.player !== undefined &&
    "fireEnemyProjectile" in scene &&
    "summonEnemies" in scene &&
    "countSummons" in scene
  );
}
