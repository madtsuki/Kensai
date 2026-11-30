import * as Phaser from "phaser";
import { Enemy } from "./Enemy";
import { RunState } from "../state/RunState";
import { EnemyBrain, type BrainIntent } from "../combat/EnemyBrain";
import { isCombatScene, type CombatScene } from "../combat/CombatScene";
import { TelegraphMarker } from "./TelegraphMarker";
import type { EnemyProfile } from "../content/types";
import { volleyOffsets } from "../combat/Volley";
import { attackAtFloor } from "../config/scaling";

type Direction = "up" | "down" | "left" | "right";

/**
 * AI-driven enemy. The Phaser-free EnemyBrain picks the state; this class
 * turns its intent into velocity, animation, and attacks via the CombatScene.
 */
export class Monster extends Enemy {
  private readonly brain: EnemyBrain;
  private dashAngle = 0;
  private telegraphing = false;
  private readonly marker = new TelegraphMarker(this);

  constructor(
    scene: CombatScene,
    x: number,
    y: number,
    profile: EnemyProfile,
    hp: number
  ) {
    super(scene, x, y, profile, hp);
    const aiRng = RunState.get().rng.stream("ai");
    this.brain = new EnemyBrain(
      { archetype: profile.archetype, attack: attackAtFloor(profile.attack, RunState.get().getFloor()), noticeRange: profile.noticeRange },
      aiRng.chance(0.5) ? 1 : -1
    );
  }

  /** Wake up when hit from outside notice range. */
  alert(now: number): void {
    this.brain.alert(now);
  }

  /** Chase the player from anywhere (arena spawns, summons). */
  hunt(now: number): void {
    this.brain.hunt(now);
  }

  preUpdate(time: number, delta: number): void {
    super.preUpdate(time, delta);
    if (!this.active) return;
    const scene = this.scene;
    if (!isCombatScene(scene)) return;
    const player = scene.player;
    if (!player.active) return;

    if (this.isKnockedBack(time)) return;
    // Stunned (Ground Slam): stand still and do nothing until it wears off.
    if (this.statuses.has("stun")) {
      this.setVelocity(0, 0);
      this.setTelegraph(false);
      return;
    }

    const distance = Phaser.Math.Distance.Between(this.x, this.y, player.x, player.y);
    const angleToPlayer = Phaser.Math.Angle.Between(this.x, this.y, player.x, player.y);
    const summon = this.profile.attack.summon;
    const output = this.brain.update({
      now: time,
      distanceToPlayer: distance,
      canSummon: summon === undefined || scene.countSummons(this) < summon.maxAlive,
    });

    if (output.attackStarted) this.startAttack(scene, angleToPlayer);
    this.applyIntent(output.intent, angleToPlayer);
    this.setTelegraph(output.intent.kind === "telegraph");
  }

  private startAttack(scene: CombatScene, angleToPlayer: number): void {
    const { attack } = this.profile;
    if (attack.projectile !== undefined) {
      for (const offset of volleyOffsets(attack.projectile.count, attack.projectile.spread)) {
        scene.fireEnemyProjectile(this, angleToPlayer + offset, attack.projectile);
      }
    }
    if (attack.summon !== undefined) {
      scene.summonEnemies(this, attack.summon.enemyId, attack.summon.count);
    }
    this.dashAngle = angleToPlayer;
  }

  private applyIntent(intent: BrainIntent, angleToPlayer: number): void {
    switch (intent.kind) {
      case "stop":
      case "telegraph":
      case "shoot":
      case "summon":
        this.setVelocity(0, 0);
        return;
      case "melee":
        // Short lunge toward the player.
        this.moveAt(angleToPlayer, this.speed * 1.8);
        return;
      case "moveToward":
        this.moveAt(angleToPlayer, this.speed);
        return;
      case "moveAway":
        this.moveAt(angleToPlayer + Math.PI, this.speed);
        return;
      case "strafe":
        this.moveAt(angleToPlayer + (Math.PI / 2) * intent.direction, this.speed * 0.7);
        return;
      case "dash":
        this.moveAt(this.dashAngle, this.profile.attack.dashSpeed ?? this.speed * 3);
        return;
      default: {
        const exhaustiveCheck: never = intent;
        throw new Error(`Unhandled intent: ${JSON.stringify(exhaustiveCheck)}`);
      }
    }
  }

  private moveAt(angle: number, baseSpeed: number): void {
    const speed = baseSpeed * this.speedMultiplier * this.statuses.speedMultiplier();
    const velocityX = Math.cos(angle) * speed;
    const velocityY = Math.sin(angle) * speed;
    this.setVelocity(velocityX, velocityY);
    this.playWalk(velocityX, velocityY);
  }

  private playWalk(velocityX: number, velocityY: number): void {
    const direction: Direction =
      Math.abs(velocityY) >= Math.abs(velocityX) ? (velocityY < 0 ? "up" : "down") : velocityX < 0 ? "left" : "right";
    const key = `${this.profile.textureKey}-walk-${direction}`;
    if (this.scene.anims.exists(key) && this.anims.currentAnim?.key !== key) {
      this.anims.play(key, true);
    }
  }

  private setTelegraph(active: boolean): void {
    if (active) this.marker.follow();
    if (active === this.telegraphing) return;
    this.telegraphing = active;
    if (active) {
      this.marker.show();
    } else {
      this.marker.hide();
    }
  }

  destroy(fromScene?: boolean): void {
    this.marker.hide();
    super.destroy(fromScene);
  }
}
