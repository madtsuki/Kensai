/**
 * Phaser-free enemy navigation, in the spirit of Pac-Man's ghosts: every
 * enemy chases a *target tile* picked by its role (straight at the player,
 * ahead of where the player runs, or around their flank), and walks there
 * along a breadth-first flow field over the floor's tiles, so pillars and
 * walls never pin it in place.
 */

export interface GridPoint {
  readonly x: number;
  readonly y: number;
}

export interface Vector {
  readonly x: number;
  readonly y: number;
}

/**
 * How an enemy picks the tile it heads for (Pac-Man's ghost personalities).
 * - `direct`: the player's tile (Blinky).
 * - `ambush`: a few tiles ahead of where the player is running (Pinky).
 * - `flank`: beside the player, on the side the enemy already is, so a group closes in from several sides (Inky).
 */
export const CHASE_ROLES = ["direct", "ambush", "flank"] as const;
export type ChaseRole = (typeof CHASE_ROLES)[number];

export const PATHING_TUNING = {
  /** Ambushers aim this many tiles ahead of a running player. */
  ambushLeadTiles: 4,
  /** Flankers aim this many tiles to the side of the player. */
  flankTiles: 3,
  /** Within this many tiles of the player every role goes straight for them. */
  closeInTiles: 2.5,
  /** Flow fields are reused for this long (ms) before being rebuilt. */
  fieldLifetimeMs: 200,
} as const;

/** Where an enemy with this role wants to go, in world units. */
export function chaseTarget(
  role: ChaseRole,
  enemy: Vector,
  player: Vector,
  playerVelocity: Vector,
  tileSize: number
): Vector {
  const distance = Math.hypot(player.x - enemy.x, player.y - enemy.y);
  if (distance <= PATHING_TUNING.closeInTiles * tileSize) return player;
  switch (role) {
    case "direct":
      return player;
    case "ambush": {
      const speed = Math.hypot(playerVelocity.x, playerVelocity.y);
      if (speed < 1) return player;
      const lead = PATHING_TUNING.ambushLeadTiles * tileSize;
      return { x: player.x + (playerVelocity.x / speed) * lead, y: player.y + (playerVelocity.y / speed) * lead };
    }
    case "flank": {
      // Beside the player's line of travel (or the line to the enemy when they stand still), on the enemy's side.
      const speed = Math.hypot(playerVelocity.x, playerVelocity.y);
      const lineX = speed >= 1 ? playerVelocity.x / speed : (enemy.x - player.x) / distance;
      const lineY = speed >= 1 ? playerVelocity.y / speed : (enemy.y - player.y) / distance;
      const perpendicularX = -lineY;
      const perpendicularY = lineX;
      const side = perpendicularX * (enemy.x - player.x) + perpendicularY * (enemy.y - player.y) >= 0 ? 1 : -1;
      const offset = PATHING_TUNING.flankTiles * tileSize;
      return { x: player.x + perpendicularX * side * offset, y: player.y + perpendicularY * side * offset };
    }
    default: {
      const exhaustiveCheck: never = role;
      throw new Error(`Unhandled chase role: ${String(exhaustiveCheck)}`);
    }
  }
}

const NEIGHBORS: readonly GridPoint[] = [
  { x: 1, y: 0 },
  { x: -1, y: 0 },
  { x: 0, y: 1 },
  { x: 0, y: -1 },
  { x: 1, y: 1 },
  { x: 1, y: -1 },
  { x: -1, y: 1 },
  { x: -1, y: -1 },
];

const UNREACHED = -1;

/**
 * Breadth-first distance fields over a tile grid. `isBlocked` is read live, so
 * doors locking and unlocking need no rebuild beyond the field's short lifetime.
 */
export class NavGrid {
  private readonly fields = new Map<number, { readonly builtAt: number; readonly distances: Int32Array }>();

  constructor(
    private readonly width: number,
    private readonly height: number,
    private readonly isBlocked: (tileX: number, tileY: number) => boolean
  ) {}

  private inside(tileX: number, tileY: number): boolean {
    return tileX >= 0 && tileY >= 0 && tileX < this.width && tileY < this.height;
  }

  private walkable(tileX: number, tileY: number): boolean {
    return this.inside(tileX, tileY) && !this.isBlocked(tileX, tileY);
  }

  /** A walkable tile at or near `goal` (a target inside a pillar slides to the closest open tile). */
  nearestWalkable(goal: GridPoint, maxRadius = 3): GridPoint | null {
    if (this.walkable(goal.x, goal.y)) return goal;
    for (let radius = 1; radius <= maxRadius; radius += 1) {
      for (let offsetY = -radius; offsetY <= radius; offsetY += 1) {
        for (let offsetX = -radius; offsetX <= radius; offsetX += 1) {
          if (Math.max(Math.abs(offsetX), Math.abs(offsetY)) !== radius) continue;
          if (this.walkable(goal.x + offsetX, goal.y + offsetY)) return { x: goal.x + offsetX, y: goal.y + offsetY };
        }
      }
    }
    return null;
  }

  /** Steps from every tile to `goal` (UNREACHED where walls cut it off). Cached for `fieldLifetimeMs`. */
  private field(goal: GridPoint, now: number): Int32Array {
    const key = goal.y * this.width + goal.x;
    const cached = this.fields.get(key);
    if (cached !== undefined && now - cached.builtAt < PATHING_TUNING.fieldLifetimeMs) return cached.distances;
    if (this.fields.size > 64) this.fields.clear();

    const distances = new Int32Array(this.width * this.height).fill(UNREACHED);
    const queue = new Int32Array(this.width * this.height);
    let head = 0;
    let tail = 0;
    distances[key] = 0;
    queue[tail] = key;
    tail += 1;
    while (head < tail) {
      const current = queue[head] ?? 0;
      head += 1;
      const currentX = current % this.width;
      const currentY = Math.floor(current / this.width);
      const step = (distances[current] ?? 0) + 1;
      // Four-way spread: the fields stay honest around corners.
      for (const neighbor of NEIGHBORS.slice(0, 4)) {
        const nextX = currentX + neighbor.x;
        const nextY = currentY + neighbor.y;
        if (!this.walkable(nextX, nextY)) continue;
        const index = nextY * this.width + nextX;
        if (distances[index] !== UNREACHED) continue;
        distances[index] = step;
        queue[tail] = index;
        tail += 1;
      }
    }
    this.fields.set(key, { builtAt: now, distances });
    return distances;
  }

  /** True when a straight walk between two world points crosses only open tiles (sampled every half tile). */
  clearLine(from: Vector, to: Vector, tileSize: number): boolean {
    const length = Math.hypot(to.x - from.x, to.y - from.y);
    const samples = Math.max(1, Math.ceil(length / (tileSize / 2)));
    for (let index = 0; index <= samples; index += 1) {
      const progress = index / samples;
      const tileX = Math.floor((from.x + (to.x - from.x) * progress) / tileSize);
      const tileY = Math.floor((from.y + (to.y - from.y) * progress) / tileSize);
      if (!this.walkable(tileX, tileY)) return false;
    }
    return true;
  }

  /**
   * The next tile to step to on the way from `from` to `goal`, or null when
   * `from` is already there or cut off. Diagonal steps never clip a corner.
   */
  nextStep(from: GridPoint, goal: GridPoint, now: number): GridPoint | null {
    if (!this.inside(from.x, from.y) || !this.inside(goal.x, goal.y)) return null;
    if (from.x === goal.x && from.y === goal.y) return null;
    const distances = this.field(goal, now);
    const here = distances[from.y * this.width + from.x] ?? UNREACHED;
    let best: GridPoint | null = null;
    let bestDistance = here === UNREACHED ? Number.POSITIVE_INFINITY : here;
    for (const neighbor of NEIGHBORS) {
      const nextX = from.x + neighbor.x;
      const nextY = from.y + neighbor.y;
      if (!this.walkable(nextX, nextY)) continue;
      const diagonal = neighbor.x !== 0 && neighbor.y !== 0;
      if (diagonal && (!this.walkable(from.x + neighbor.x, from.y) || !this.walkable(from.x, from.y + neighbor.y))) continue;
      const distance = distances[nextY * this.width + nextX] ?? UNREACHED;
      if (distance === UNREACHED) continue;
      // Prefer diagonals on ties (they cover more ground), never a longer path.
      const score = distance - (diagonal ? 0.5 : 0);
      if (score < bestDistance) {
        best = { x: nextX, y: nextY };
        bestDistance = score;
      }
    }
    return best;
  }
}
