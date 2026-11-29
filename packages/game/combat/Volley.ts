const FULL_CIRCLE = Math.PI * 2;

/**
 * Sideways offsets (distance from the aim line) for one wall of blades: `width`
 * slots `spacing` apart, centred on the aim, with `gap` neighbouring slots left
 * out starting at `gapStart` (wrapped so the gap always fits).
 */
export function wallOffsets(width: number, spacing: number, gap: number, gapStart: number): number[] {
  if (width <= 0) return [];
  const gapSize = Math.min(Math.max(0, gap), width - 1);
  const start = ((gapStart % (width - gapSize + 1)) + (width - gapSize + 1)) % (width - gapSize + 1);
  const offsets: number[] = [];
  for (let slot = 0; slot < width; slot += 1) {
    if (slot >= start && slot < start + gapSize) continue;
    offsets.push((slot - (width - 1) / 2) * spacing);
  }
  return offsets;
}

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
