const FULL_CIRCLE = Math.PI * 2;

/**
 * Angle offsets (radians, relative to the aim) for one volley of `count`
 * projectiles over `spread`. A full circle spaces them evenly with no
 * doubled shot at the seam; `rotation` turns rings between volleys.
 */
export function volleyOffsets(count: number, spread: number, rotation = 0): number[] {
  if (count <= 0) return [];
  if (spread >= FULL_CIRCLE - 0.001) {
    return [...Array(count).keys()].map((index) => (index / count) * FULL_CIRCLE + rotation);
  }
  if (count === 1) return [0];
  return [...Array(count).keys()].map((index) => -spread / 2 + (spread * index) / (count - 1));
}
