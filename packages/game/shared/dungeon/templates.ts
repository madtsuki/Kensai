import type { Direction, FloorTheme, RoomType } from "./types";

/**
 * Room templates as data. Every room is ROOM_WIDTH x ROOM_HEIGHT tiles with a
 * one-tile wall border and a DOOR_WIDTH gap in the middle of each side that has
 * a door. Coordinates are in tiles, relative to the room's top-left corner.
 * Obstacles must keep the door lanes and the centre free, and either touch a
 * wall or leave at least two tiles of floor around them: one-tile slots are
 * where players get cornered (templates.test.ts).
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
  /** Floor themes this template appears on (all when omitted). */
  readonly themes?: readonly FloorTheme[];
}

function block(x: number, y: number, width: number, height: number): TileRect {
  return { x, y, width, height };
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
      { x: 3, y: 3, width: 3, height: 2 },
      { x: 18, y: 3, width: 3, height: 2 },
      { x: 3, y: 9, width: 3, height: 2 },
      { x: 18, y: 9, width: 3, height: 2 },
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
    id: "pillar-ring",
    types: ["combat", "elite"],
    themes: ["dungeon", "temple"],
    obstacles: [block(7, 3, 1, 1), block(16, 3, 1, 1), block(4, 6, 1, 2), block(19, 6, 1, 2), block(7, 10, 1, 1), block(16, 10, 1, 1)],
    spawns: EDGE_SPAWNS,
  },
  {
    id: "rubble",
    types: ["combat"],
    themes: ["cavern"],
    obstacles: [block(6, 3, 2, 1), block(17, 4, 2, 2), block(8, 9, 1, 2), block(15, 9, 2, 1), block(5, 9, 1, 1), block(19, 9, 1, 1)],
    spawns: EDGE_SPAWNS,
  },
  {
    id: "split-hall",
    types: ["combat", "elite"],
    themes: ["cavern", "temple"],
    obstacles: [block(4, 6, 6, 2), block(14, 6, 6, 2)],
    spawns: [{ x: 4, y: 3 }, { x: 19, y: 3 }, { x: 4, y: 10 }, { x: 19, y: 10 }, { x: 12, y: 3 }, { x: 12, y: 10 }],
  },
  {
    id: "checker",
    types: ["combat"],
    themes: ["dungeon", "temple"],
    obstacles: [block(5, 4, 1, 1), block(9, 4, 1, 1), block(14, 4, 1, 1), block(18, 4, 1, 1), block(5, 9, 1, 1), block(9, 9, 1, 1), block(14, 9, 1, 1), block(18, 9, 1, 1)],
    spawns: EDGE_SPAWNS,
  },
  {
    id: "cave-pockets",
    types: ["combat", "elite", "treasure"],
    themes: ["cavern"],
    obstacles: [block(3, 3, 2, 3), block(19, 3, 2, 3), block(3, 8, 2, 3), block(19, 8, 2, 3)],
    spawns: [{ x: 7, y: 4 }, { x: 16, y: 4 }, { x: 7, y: 9 }, { x: 16, y: 9 }, { x: 12, y: 3 }],
  },
  {
    id: "vault",
    types: ["treasure"],
    obstacles: [block(9, 4, 1, 1), block(14, 4, 1, 1), block(9, 9, 1, 1), block(14, 9, 1, 1)],
    spawns: EDGE_SPAWNS,
  },
  {
    id: "market",
    types: ["shop"],
    obstacles: [block(3, 3, 2, 1), block(19, 3, 2, 1), block(3, 10, 2, 1), block(19, 10, 2, 1)],
    spawns: [{ x: 6, y: 3 }, { x: 17, y: 3 }, { x: 6, y: 10 }, { x: 17, y: 10 }, { x: 12, y: 3 }, { x: 12, y: 10 }],
  },
  {
    id: "arena-open",
    types: ["boss"],
    obstacles: [],
    spawns: [{ x: 6, y: 4 }, { x: 17, y: 4 }, { x: 6, y: 9 }, { x: 17, y: 9 }],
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
