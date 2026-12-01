/**
 * Plain-JSON description of one generated floor. Phaser-free so the server can
 * regenerate it from the seed and validate runs (Phase 7).
 */

export const ROOM_TYPES = ["start", "combat", "elite", "treasure", "shop", "boss"] as const;
export type RoomType = (typeof ROOM_TYPES)[number];

/** Rooms with a chest: their enemies must all die before it opens; the doors stay open. */
export function hasChest(type: RoomType): boolean {
  return type === "treasure" || type === "shop";
}

/**
 * The chest's loot carrier: a wave index one past the room's planned waves,
 * slot 0, so its item rides the same room drops as the enemies' (rollDrops.ts).
 */
export function chestCarrierWave(room: { readonly waves: readonly (readonly string[])[] }): number {
  return room.waves.length;
}

export const DIRECTIONS = ["north", "east", "south", "west"] as const;
export type Direction = (typeof DIRECTIONS)[number];

export const FLOOR_THEMES = ["dungeon", "cavern", "temple"] as const;
export type FloorTheme = (typeof FLOOR_THEMES)[number];

export interface GridOffset {
  readonly x: number;
  readonly y: number;
}

export const DIRECTION_OFFSETS: Readonly<Record<Direction, GridOffset>> = {
  north: { x: 0, y: -1 },
  east: { x: 1, y: 0 },
  south: { x: 0, y: 1 },
  west: { x: -1, y: 0 },
};

export const OPPOSITE_DIRECTION: Readonly<Record<Direction, Direction>> = {
  north: "south",
  east: "west",
  south: "north",
  west: "east",
};

/** One wave of enemies: content enemy ids, spawned together. */
export type EncounterWave = readonly string[];

export interface RoomPlan {
  readonly id: string;
  readonly gridX: number;
  readonly gridY: number;
  readonly type: RoomType;
  /** Sides with a door, in DIRECTIONS order. */
  readonly doors: readonly Direction[];
  readonly templateId: string;
  /** Steps from the start room. */
  readonly distance: number;
  /** Enemy budget points spent on this room's waves. */
  readonly enemyBudget: number;
  readonly waves: readonly EncounterWave[];
}

export interface FloorPlan {
  readonly seed: string;
  readonly floor: number;
  readonly theme: FloorTheme;
  readonly rooms: readonly RoomPlan[];
  readonly startRoomId: string;
  readonly bossRoomId: string;
}

export function roomIdAt(gridX: number, gridY: number): string {
  return `r${gridX}_${gridY}`;
}

/** Bit mask of door sides: north=1, east=2, south=4, west=8. */
export function doorMask(doors: readonly Direction[]): number {
  return doors.reduce((mask, direction) => mask | (1 << DIRECTIONS.indexOf(direction)), 0);
}
