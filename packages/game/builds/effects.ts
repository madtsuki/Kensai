import type { Rng } from "../core/rng";
import type { StatusKind } from "../combat/StatusEffects";

/**
 * What talent and item behaviors can do to the world. DungeonScene implements it;
 * tests use a recording fake. Keeping this an interface keeps content Phaser-free.
 */
export interface GameplayEffects {
  readonly rng: Rng;
  /**
   * Damage every enemy within `radius` of a point. The scene scales `amount` on endless
   * floors (`effectDamageScale`) unless `scaleWithFloor` is false (amounts already taken from a hit).
   */
  damageInRadius(x: number, y: number, radius: number, amount: number, scaleWithFloor?: boolean): void;
  /** Extra damage to one enemy (an "effect" hit: never crits, never triggers on-hit talents). */
  damageTarget(targetId: string, amount: number): void;
  applyStatus(targetId: string, kind: StatusKind, stacks?: number): void;
  /** Apply a status to every enemy within `radius` of a point. */
  applyStatusInRadius(x: number, y: number, radius: number, kind: StatusKind, stacks?: number): void;
  /** True when the enemy has `kind`, or any status when `kind` is left out. */
  targetHasStatus(targetId: string, kind?: StatusKind): boolean;
  /** Lightning that jumps from a target to nearby enemies. */
  chainLightning(fromTargetId: string, jumps: number, damage: number): void;
  healPlayer(amount: number): void;
  addShield(amount: number): void;
  addGold(amount: number): void;
  resetRangedCooldown(): void;
  playerPosition(): { readonly x: number; readonly y: number };
}
