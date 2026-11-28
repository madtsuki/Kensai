export interface Point {
  readonly x: number;
  readonly y: number;
}

/** Smallest signed difference between two angles, in (-PI, PI]. */
export function angleDifference(from: number, to: number): number {
  let difference = (to - from) % (Math.PI * 2);
  if (difference > Math.PI) difference -= Math.PI * 2;
  if (difference <= -Math.PI) difference += Math.PI * 2;
  return difference;
}

export interface ArcHitbox {
  readonly origin: Point;
  /** Direction the arc faces, in radians. */
  readonly facing: number;
  /** Total arc width, in radians. */
  readonly arc: number;
  readonly radius: number;
}

/**
 * True if a circular target overlaps the arc. Targets right next to the origin
 * always count, so point-blank hits never miss.
 */
export function isInArc(hitbox: ArcHitbox, target: Point, targetRadius = 0): boolean {
  const deltaX = target.x - hitbox.origin.x;
  const deltaY = target.y - hitbox.origin.y;
  const distance = Math.hypot(deltaX, deltaY);
  if (distance > hitbox.radius + targetRadius) return false;
  if (distance <= targetRadius) return true;
  const angleToTarget = Math.atan2(deltaY, deltaX);
  // Widen the arc by the angle the target's radius covers at this distance.
  const angularSlack = Math.asin(Math.min(1, targetRadius / distance));
  return Math.abs(angleDifference(hitbox.facing, angleToTarget)) <= hitbox.arc / 2 + angularSlack;
}

/** Velocity pushing `target` away from `source`. Zero-distance pushes along +x. */
export function knockbackVelocity(source: Point, target: Point, strength: number): Point {
  const deltaX = target.x - source.x;
  const deltaY = target.y - source.y;
  const length = Math.hypot(deltaX, deltaY);
  if (length === 0) return { x: strength, y: 0 };
  return { x: (deltaX / length) * strength, y: (deltaY / length) * strength };
}
