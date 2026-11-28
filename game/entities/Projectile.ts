import * as Phaser from "phaser";

export type ProjectileOwner = "player" | "enemy";

export interface FireOptions {
  readonly x: number;
  readonly y: number;
  readonly angle: number;
  readonly speed: number;
  readonly damage: number;
  readonly textureKey: string;
  readonly lifetimeMs: number;
  readonly now: number;
  /** Rotate the sprite to face its travel direction. */
  readonly rotate?: boolean;
}

/** Pooled projectile. Inactive projectiles are reused instead of destroyed. */
export class Projectile extends Phaser.Physics.Arcade.Image {
  damage = 1;
  owner: ProjectileOwner = "player";
  private expiresAt = 0;

  launch(options: FireOptions, owner: ProjectileOwner): void {
    this.owner = owner;
    this.damage = options.damage;
    this.expiresAt = options.now + options.lifetimeMs;
    this.setTexture(options.textureKey, 0);
    this.enableBody(true, options.x, options.y, true, true);
    this.setRotation(options.rotate === false ? 0 : options.angle);
    if (this.body instanceof Phaser.Physics.Arcade.Body) {
      this.body.setAllowGravity(false);
      this.body.setCircle(Math.max(3, Math.min(this.width, this.height) / 3));
    }
    this.setVelocity(Math.cos(options.angle) * options.speed, Math.sin(options.angle) * options.speed);
    this.setDepth(5);
  }

  despawn(): void {
    this.disableBody(true, true);
  }

  update(time: number): void {
    if (this.active && time >= this.expiresAt) this.despawn();
  }
}

/** Fixed-size pool for one owner (player or enemy). */
export class ProjectilePool {
  readonly group: Phaser.Physics.Arcade.Group;

  constructor(
    scene: Phaser.Scene,
    private readonly owner: ProjectileOwner,
    maxSize: number
  ) {
    this.group = scene.physics.add.group({
      classType: Projectile,
      maxSize,
      runChildUpdate: true,
      allowGravity: false,
    });
  }

  fire(options: FireOptions): Projectile | null {
    const candidate: unknown = this.group.get(options.x, options.y, options.textureKey);
    if (!(candidate instanceof Projectile)) return null;
    candidate.launch(options, this.owner);
    return candidate;
  }

  despawnAll(): void {
    for (const child of this.group.getChildren()) {
      if (child instanceof Projectile) child.despawn();
    }
  }

  /** Despawn projectiles that left the given bounds. */
  cull(bounds: Phaser.Geom.Rectangle, margin = 24): void {
    for (const child of this.group.getChildren()) {
      if (!(child instanceof Projectile) || !child.active) continue;
      if (
        child.x < bounds.left - margin ||
        child.x > bounds.right + margin ||
        child.y < bounds.top - margin ||
        child.y > bounds.bottom + margin
      ) {
        child.despawn();
      }
    }
  }
}
