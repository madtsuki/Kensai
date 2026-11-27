import * as Phaser from "phaser";
import type { EnemyProfile } from "../config/profiles/types";

/**
 * Base enemy entity. Uses typed class properties for runtime state (not setData/getData).
 */
export class Enemy extends Phaser.Physics.Arcade.Sprite {
  readonly profile: EnemyProfile;
  currentHp: number;
  readonly maxHp: number;
  readonly speed: number;

  constructor(
    scene: Phaser.Scene,
    x: number,
    y: number,
    profile: EnemyProfile,
    hp: number
  ) {
    const frameConfig = profile.frameConfig ?? { width: 16, height: 16 };
    super(scene, x, y, profile.textureKey, 0);
    this.profile = profile;
    this.currentHp = hp;
    this.maxHp = hp;
    this.speed = profile.stats.speed;
    scene.add.existing(this);
    scene.physics.add.existing(this);
    this.setDisplaySize(frameConfig.width * 2, frameConfig.height * 2);
  }

  takeDamage(amount: number): void {
    this.currentHp = Math.max(0, this.currentHp - amount);
  }

  isDead(): boolean {
    return this.currentHp <= 0;
  }

  getPoints(): number {
    return this.profile.stats.points;
  }

  getDamage(): number {
    return this.profile.stats.damage;
  }
}
