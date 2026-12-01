import { describe, expect, it } from "vitest";
import { ROOM_HEIGHT, ROOM_TEMPLATES, ROOM_WIDTH, type RoomTemplate } from "./templates";

/** Tiles inside the wall border that no obstacle covers. */
function openTiles(template: RoomTemplate): boolean[][] {
  const grid = Array.from({ length: ROOM_HEIGHT }, (_, rowIndex) =>
    Array.from({ length: ROOM_WIDTH }, (__, columnIndex) => rowIndex > 0 && columnIndex > 0 && rowIndex < ROOM_HEIGHT - 1 && columnIndex < ROOM_WIDTH - 1)
  );
  for (const obstacle of template.obstacles) {
    for (let row = obstacle.y; row < obstacle.y + obstacle.height; row += 1) {
      for (let column = obstacle.x; column < obstacle.x + obstacle.width; column += 1) {
        const cells = grid[row];
        if (cells !== undefined) cells[column] = false;
      }
    }
  }
  return grid;
}

/** Open tiles that sit in a one-tile-wide gap: no fully open 2x2 square holds them. */
function pocketTiles(template: RoomTemplate): string[] {
  const grid = openTiles(template);
  const open = (column: number, row: number) => grid[row]?.[column] === true;
  const pockets: string[] = [];
  for (let row = 0; row < ROOM_HEIGHT; row += 1) {
    for (let column = 0; column < ROOM_WIDTH; column += 1) {
      if (!open(column, row)) continue;
      const inOpenSquare = [
        [0, 0],
        [-1, 0],
        [0, -1],
        [-1, -1],
      ].some(([offsetX = 0, offsetY = 0]) => {
        const left = column + offsetX;
        const top = row + offsetY;
        return open(left, top) && open(left + 1, top) && open(left, top + 1) && open(left + 1, top + 1);
      });
      if (!inOpenSquare) pockets.push(`${column},${row}`);
    }
  }
  return pockets;
}

describe("room templates", () => {
  // One-tile slots between an obstacle and a wall (or two obstacles) are where players get cornered.
  it.each(ROOM_TEMPLATES.map((template) => [template.id, template] as const))("%s has no one-tile-wide pockets", (_id, template) => {
    expect(pocketTiles(template)).toEqual([]);
  });

  it("keeps spawn markers on open tiles", () => {
    for (const template of ROOM_TEMPLATES) {
      const grid = openTiles(template);
      for (const spawn of template.spawns) expect(grid[spawn.y]?.[spawn.x], `${template.id} spawn ${spawn.x},${spawn.y}`).toBe(true);
    }
  });
});
