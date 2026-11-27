import * as Phaser from "phaser";
import { Enemy } from "./Enemy";
import { RunState } from "../state/RunState";
import type { EnemyProfile } from "../content/types";

/** Scene that has a player sprite for enemy AI to target */
export interface SceneWithPlayer extends Phaser.Scene {
  player: Phaser.Physics.Arcade.Sprite;
}

export function isSceneWithPlayer(
  scene: Phaser.Scene
): scene is SceneWithPlayer {
  return "player" in scene && scene.player !== undefined;
}

/**
 * Monster enemy with chase, patrol, and flee behaviors.
 */
export class Monster extends Enemy {
  private patrolTimer = 0;

  constructor(
    scene: SceneWithPlayer,
    x: number,
    y: number,
    profile: EnemyProfile,
    hp: number
  ) {
    super(scene, x, y, profile, hp);
    this.patrolTimer = RunState.get().rng.stream("ai").float(0, 1000);
  }

  preUpdate(time: number, delta: number): void {
    super.preUpdate(time, delta);
    if (!this.active) return;

    const scene = this.scene;
    if (!isSceneWithPlayer(scene)) return;
    const player = scene.player;
    if (!player || !player.active) return;

    switch (this.profile.behavior) {
      case "chase": {
        const angle = Phaser.Math.Angle.Between(
          this.x,
          this.y,
          player.x,
          player.y
        );
        this.setVelocity(
          Math.cos(angle) * this.speed,
          Math.sin(angle) * this.speed
        );
        break;
      }
      case "patrol": {
        this.patrolTimer += delta;
        const period = 1500;
        const phase = (this.patrolTimer % period) / period;
        const direction = phase < 0.5 ? 1 : -1;
        this.setVelocity(this.speed * 0.5 * direction, 0);
        break;
      }
      case "flee": {
        const hpRatio = this.currentHp / Math.max(1, this.maxHp);
        if (hpRatio < 0.4) {
          const angle = Phaser.Math.Angle.Between(
            player.x,
            player.y,
            this.x,
            this.y
          );
          this.setVelocity(
            Math.cos(angle) * this.speed * 1.2,
            Math.sin(angle) * this.speed * 1.2
          );
        } else {
          const angle = Phaser.Math.Angle.Between(
            this.x,
            this.y,
            player.x,
            player.y
          );
          this.setVelocity(
            Math.cos(angle) * this.speed,
            Math.sin(angle) * this.speed
          );
        }
        break;
      }
      default: {
        const angle = Phaser.Math.Angle.Between(
          this.x,
          this.y,
          player.x,
          player.y
        );
        this.setVelocity(
          Math.cos(angle) * this.speed,
          Math.sin(angle) * this.speed
        );
      }
    }
  }
}
