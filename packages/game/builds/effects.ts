import type { Rng } from "../core/rng";
import type { StatusKind } from "../combat/StatusEffects";

/**
 * What augment behaviors can do to the world. DungeonScene implements it; tests
 * use a recording fake. Keeping this an interface keeps augment content Phaser-free.
 */
export interface AugmentEffects {
  readonly rng: Rng;
  /** Damage every enemy within `radius` of a point. The scene scales `amount` on endless floors (`effectDamageScale`). */
  damageInRadius(x: number, y: number, radius: number, amount: number): void;
  applyStatus(targetId: string, kind: StatusKind, stacks?: number): void;
  /** Apply a status to every enemy within `radius` of a point. */
  applyStatusInRadius(x: number, y: number, radius: number, kind: StatusKind, stacks?: number): void;
  /** Lightning that jumps from a target to nearby enemies. */
  chainLightning(fromTargetId: string, jumps: number, damage: number): void;
  healPlayer(amount: number): void;
  addShield(amount: number): void;
  addGold(amount: number): void;
  resetRangedCooldown(): void;
  playerPosition(): { readonly x: number; readonly y: number };
}
