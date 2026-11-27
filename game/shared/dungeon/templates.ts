import type { Direction, RoomType } from "./types";

/**
 * Room templates as data. Every room is ROOM_WIDTH x ROOM_HEIGHT tiles with a
 * one-tile wall border and a DOOR_WIDTH gap in the middle of each side that has
 * a door. Coordinates are in tiles, relative to the room's top-left corner.
 * Obstacles must keep the door lanes and the centre free.
 */
export const ROOM_WIDTH = 24;
export const ROOM_HEIGHT = 14;
export const DOOR_WIDTH = 2;

export interface TileRect {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export interface SpawnMarker {
  readonly x: number;
  readonly y: number;
}

export interface RoomTemplate {
  readonly id: string;
  readonly types: readonly RoomType[];
  /** Solid blocks (pillars, crates). */
  readonly obstacles: readonly TileRect[];
  readonly spawns: readonly SpawnMarker[];
  /** Sides this template cannot have a door on (an obstacle sits in that lane). */
  readonly blockedSides?: readonly Direction[];
}

const EDGE_SPAWNS: readonly SpawnMarker[] = [
  { x: 4, y: 3 },
  { x: 19, y: 3 },
  { x: 4, y: 10 },
  { x: 19, y: 10 },
  { x: 12, y: 3 },
  { x: 12, y: 10 },
];

export const ROOM_TEMPLATES: readonly RoomTemplate[] = [
  { id: "open", types: ["start", "combat", "elite", "treasure", "shop", "boss"], obstacles: [], spawns: EDGE_SPAWNS },
  {
    id: "four-pillars",
    types: ["combat", "elite"],
    obstacles: [
      { x: 6, y: 4, width: 2, height: 2 },
      { x: 16, y: 4, width: 2, height: 2 },
      { x: 6, y: 8, width: 2, height: 2 },
      { x: 16, y: 8, width: 2, height: 2 },
    ],
    spawns: EDGE_SPAWNS,
  },
  {
    id: "twin-walls",
    types: ["combat", "elite"],
    obstacles: [
      { x: 8, y: 3, width: 1, height: 3 },
      { x: 15, y: 3, width: 1, height: 3 },
      { x: 8, y: 8, width: 1, height: 3 },
      { x: 15, y: 8, width: 1, height: 3 },
    ],
    spawns: [
      { x: 3, y: 3 },
      { x: 20, y: 3 },
      { x: 3, y: 10 },
      { x: 20, y: 10 },
      { x: 12, y: 2 },
      { x: 12, y: 11 },
    ],
  },
  {
    id: "corner-blocks",
    types: ["combat", "elite", "treasure"],
    obstacles: [
      { x: 2, y: 2, width: 3, height: 2 },
      { x: 19, y: 2, width: 3, height: 2 },
      { x: 2, y: 10, width: 3, height: 2 },
      { x: 19, y: 10, width: 3, height: 2 },
    ],
    spawns: [
      { x: 6, y: 4 },
      { x: 17, y: 4 },
      { x: 6, y: 9 },
      { x: 17, y: 9 },
      { x: 12, y: 3 },
    ],
  },
  {
    id: "central-block",
    types: ["combat"],
    obstacles: [{ x: 10, y: 5, width: 4, height: 1 }, { x: 10, y: 8, width: 4, height: 1 }],
    spawns: EDGE_SPAWNS,
  },
  {
    id: "arena",
    types: ["boss"],
    obstacles: [
      { x: 4, y: 3, width: 1, height: 1 },
      { x: 19, y: 3, width: 1, height: 1 },
      { x: 4, y: 10, width: 1, height: 1 },
      { x: 19, y: 10, width: 1, height: 1 },
    ],
    spawns: [{ x: 12, y: 4 }, { x: 6, y: 7 }, { x: 18, y: 7 }],
  },
];

export function getRoomTemplate(id: string): RoomTemplate {
  const template = ROOM_TEMPLATES.find((candidate) => candidate.id === id);
  if (template === undefined) throw new Error(`Unknown room template: ${id}`);
  return template;
}

/** Tiles left free for a door lane on a side, so obstacles never block a door. */
export function doorLane(side: Direction): TileRect {
  const midX = ROOM_WIDTH / 2 - DOOR_WIDTH / 2;
  const midY = ROOM_HEIGHT / 2 - DOOR_WIDTH / 2;
  switch (side) {
    case "north":
      return { x: midX, y: 0, width: DOOR_WIDTH, height: 3 };
    case "south":
      return { x: midX, y: ROOM_HEIGHT - 3, width: DOOR_WIDTH, height: 3 };
    case "west":
      return { x: 0, y: midY, width: 3, height: DOOR_WIDTH };
    case "east":
      return { x: ROOM_WIDTH - 3, y: midY, width: 3, height: DOOR_WIDTH };
    default: {
      const exhaustiveCheck: never = side;
      throw new Error(`Unhandled side: ${String(exhaustiveCheck)}`);
    }
  }
}

export function rectsOverlap(first: TileRect, second: TileRect): boolean {
  return (
    first.x < second.x + second.width &&
    second.x < first.x + first.width &&
    first.y < second.y + second.height &&
    second.y < first.y + first.height
  );
}
