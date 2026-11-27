import * as Phaser from "phaser";

export const PICKUP_KINDS = ["gold", "xp", "heart", "potion"] as const;
export type PickupKind = (typeof PICKUP_KINDS)[number];

export const PICKUP_TEXTURES: Readonly<Record<PickupKind, { readonly key: string; readonly path: string; readonly scale: number }>> = {
  gold: { key: "pickup-gold", path: "Items/Treasure/GoldCoin.png", scale: 1.6 },
  xp: { key: "pickup-xp", path: "Items/Resource/GemGreen.png", scale: 0.9 },
  heart: { key: "pickup-heart", path: "Items/Potion/Heart.png", scale: 1.4 },
  potion: { key: "pickup-potion", path: "Items/Potion/LifePot.png", scale: 1.4 },
};

/** Collect distance and magnet pull speed (px/s). */
export const PICKUP_COLLECT_DISTANCE = 18;
export const PICKUP_MAGNET_SPEED = 320;
/** XP gems are always pulled from this far, regardless of the pickup radius stat. */
export const XP_BASE_MAGNET = 60;

/** A dropped item. Pulled toward the player inside the magnet radius; collected on contact. */
export class Pickup extends Phaser.GameObjects.Image {
  constructor(
    scene: Phaser.Scene,
    x: number,
    y: number,
    readonly kind: PickupKind,
    readonly amount: number
  ) {
    const texture = PICKUP_TEXTURES[kind];
    super(scene, x, y, texture.key);
    scene.add.existing(this);
    this.setScale(texture.scale).setDepth(6);
    // Small pop so drops scatter instead of stacking.
    scene.tweens.add({ targets: this, y: y - 6, duration: 120, yoyo: true, ease: "Quad.easeOut" });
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
