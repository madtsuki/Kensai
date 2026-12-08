import * as Phaser from "phaser";
import type { EnemyProfile } from "../content/types";
import { StatusEffectSet } from "../combat/StatusEffects";

export const ELITE_AFFIXES = ["fast", "shielded", "explosive"] as const;
export type EliteAffix = (typeof ELITE_AFFIXES)[number];

let nextEnemyId = 0;

/**
 * Base enemy entity. Uses typed class properties for runtime state (not setData/getData).
 */
export class Enemy extends Phaser.Physics.Arcade.Sprite {
  readonly profile: EnemyProfile;
  readonly enemyId: string;
  currentHp: number;
  readonly maxHp: number;
  readonly speed: number;
  /** The planned enemy this is (room, wave, slot): the server may have given it an item to drop. Null for summons. */
  lootCarrier: { readonly roomId: string; readonly wave: number; readonly slot: number } | null = null;
  /** Set when this enemy was spawned by a summoner. */
  summonerId: string | null = null;
  /** Encounter rank: elites and the floor boss are scaled up. */
  rank: "normal" | "elite" | "boss" = "normal";
  /** Elite modifier (Phase 5). */
  affix: EliteAffix | null = null;
  /** Shielded elites block this many hits before taking damage. */
  blockHits = 0;
  /** Movement multiplier from affixes (fast elites). */
  speedMultiplier = 1;
  protected knockbackUntil = 0;
  /** Staggered by a melee hit: deals no contact damage and its attack windup is cancelled. */
  protected staggeredUntil = 0;
  readonly statuses = new StatusEffectSet();

  constructor(
    scene: Phaser.Scene,
    x: number,
    y: number,
    profile: EnemyProfile,
    hp: number
  ) {
    const frameConfig = profile.frameConfig ?? { width: 16, height: 16 };
    super(scene, x, y, profile.textureKey, 0);
    nextEnemyId += 1;
    this.enemyId = `${profile.id}-${nextEnemyId}`;
    this.profile = profile;
    this.currentHp = hp;
    this.maxHp = hp;
    this.speed = profile.stats.speed;
    scene.add.existing(this);
    scene.physics.add.existing(this);
    this.setDisplaySize(frameConfig.width * 2, frameConfig.height * 2);
    this.setDepth(8);
  }

  takeDamage(amount: number): void {
    this.currentHp = Math.max(0, this.currentHp - amount);
  }

  /** Shielded elites: consume a block instead of taking the hit. */
  tryBlock(): boolean {
    if (this.blockHits <= 0) return false;
    this.blockHits -= 1;
    return true;
  }

  /** Push the enemy; resistance reduces the push and shortens it. */
  applyKnockback(velocityX: number, velocityY: number, now: number, durationMs: number): void {
    const factor = 1 - this.profile.knockbackResistance;
    if (factor <= 0) return;
    this.setVelocity(velocityX * factor, velocityY * factor);
    this.knockbackUntil = now + durationMs * factor;
  }

  isKnockedBack(now: number): boolean {
    return now < this.knockbackUntil;
  }

  /** A melee hit staggers the enemy for a moment. Bosses override this to shrug it off. */
  stagger(now: number, durationMs: number): void {
    this.staggeredUntil = Math.max(this.staggeredUntil, now + durationMs);
  }

  isStaggered(now: number): boolean {
    return now < this.staggeredUntil;
  }

  /**
   * The game was frozen (pause, talents, revive) for `ms`: move every timer on by
   * that much so the enemy carries on where it stopped. Subclasses shift their AI too.
   */
  shiftTime(ms: number): void {
    this.knockbackUntil += ms;
    this.staggeredUntil += ms;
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
