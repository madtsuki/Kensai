import * as Phaser from "phaser";

import { PICKUP_TEXTURES, type PickupKind } from "../content/pickups";

export { PICKUP_TEXTURES, type PickupKind } from "../content/pickups";

/** Collect distance and magnet pull speed (px/s). */
export const PICKUP_COLLECT_DISTANCE = 18;
export const PICKUP_MAGNET_SPEED = 320;
/** XP gems are always pulled from this far, regardless of the pickup radius stat. */
export const XP_BASE_MAGNET = 60;

/**
 * A dropped item. Pulled toward the player inside the magnet radius; collected
 * on contact. Pooled: collected pickups are hidden and reused by PickupPool.
 */
export class Pickup extends Phaser.GameObjects.Image {
  kind: PickupKind = "gold";
  amount = 0;

  constructor(scene: Phaser.Scene) {
    super(scene, 0, 0, PICKUP_TEXTURES.gold.key);
    scene.add.existing(this);
    this.setDepth(6);
  }

  spawn(x: number, y: number, kind: PickupKind, amount: number): this {
    const texture = PICKUP_TEXTURES[kind];
    this.kind = kind;
    this.amount = amount;
    this.setTexture(texture.key).setScale(texture.scale).setPosition(x, y).setActive(true).setVisible(true);
    // Small pop so drops scatter instead of stacking.
    this.scene.tweens.add({ targets: this, y: y - 6, duration: 120, yoyo: true, ease: "Quad.easeOut" });
    return this;
  }

  recycle(): void {
    this.scene.tweens.killTweensOf(this);
    this.setActive(false).setVisible(false);
  }

  /** Move toward a point if within `radius`. Returns true once close enough to collect. */
  pullToward(targetX: number, targetY: number, radius: number, deltaMs: number): boolean {
    const distance = Phaser.Math.Distance.Between(this.x, this.y, targetX, targetY);
    if (distance <= PICKUP_COLLECT_DISTANCE) return true;
    if (distance > radius) return false;
    const step = Math.min(distance, (PICKUP_MAGNET_SPEED * deltaMs) / 1000);
    const angle = Phaser.Math.Angle.Between(this.x, this.y, targetX, targetY);
    this.x += Math.cos(angle) * step;
    this.y += Math.sin(angle) * step;
    return false;
  }
}

/** Reuses Pickup objects so dense fights don't churn garbage. */
export class PickupPool {
  private readonly free: Pickup[] = [];
  private readonly live: Pickup[] = [];

  constructor(private readonly scene: Phaser.Scene) {}

  spawn(x: number, y: number, kind: PickupKind, amount: number): void {
    const pickup = this.free.pop() ?? new Pickup(this.scene);
    this.live.push(pickup.spawn(x, y, kind, amount));
  }

  /** Visit live pickups; return true from the callback to collect (recycle) one. */
  update(visit: (pickup: Pickup) => boolean): void {
    for (let index = this.live.length - 1; index >= 0; index -= 1) {
      const pickup = this.live[index];
      if (pickup === undefined || !visit(pickup)) continue;
      pickup.recycle();
      this.live.splice(index, 1);
      this.free.push(pickup);
    }
  }

  get liveCount(): number {
    return this.live.length;
  }
}
