import type * as Phaser from "phaser";
import type { EnemyProjectileConfig } from "../content/types";
import type { Enemy } from "../entities/Enemy";
import type { ChaseRole } from "./Pathing";

/** What enemy and boss AI need from the scene they live in. */
export interface CombatScene extends Phaser.Scene {
  readonly player: Phaser.Physics.Arcade.Sprite;
  /** Pause menu, talent tree or revive prompt open: enemies and bosses do nothing. */
  isGameplayFrozen(): boolean;
  /** Fired from `from`, or from `origin` when given (boss blade walls). */
  fireEnemyProjectile(from: Enemy, angle: number, config: EnemyProjectileConfig, origin?: { readonly x: number; readonly y: number }): void;
  summonEnemies(summoner: Enemy, enemyId: string, count: number): void;
  countSummons(summoner: Enemy): number;
  /** Warning circle on the floor (boss slams, explosive elites). */
  telegraphCircle(x: number, y: number, radius: number, durationMs: number): void;
  /** Warning line (boss dashes). */
  telegraphLine(x: number, y: number, angle: number, length: number, durationMs: number): void;
  /** Heading (radians) for an enemy chasing the player in its role, around walls and pillars. */
  chaseAngle(enemy: Enemy, role: ChaseRole): number;
  /** Hurt the player if they stand within `radius` of a point. */
  damagePlayerInRadius(x: number, y: number, radius: number, damage: number, sourceId: string): void;
}

export function isCombatScene(scene: Phaser.Scene): scene is CombatScene {
  return (
    "player" in scene &&
    scene.player !== undefined &&
    "isGameplayFrozen" in scene &&
    "fireEnemyProjectile" in scene &&
    "summonEnemies" in scene &&
    "countSummons" in scene &&
    "telegraphCircle" in scene &&
    "damagePlayerInRadius" in scene &&
    "chaseAngle" in scene
  );
}
