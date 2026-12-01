import { describe, expect, it } from "vitest";
import { chaseTarget, NavGrid, PATHING_TUNING } from "./Pathing";

/** "#" is a wall, "." open floor. */
function gridFrom(rows: readonly string[]): NavGrid {
  const width = rows[0]?.length ?? 0;
  return new NavGrid(width, rows.length, (tileX, tileY) => rows[tileY]?.[tileX] !== ".");
}

describe("NavGrid", () => {
  const room = gridFrom([
    "#######",
    "#.....#",
    "#.###.#",
    "#.#...#",
    "#.#.###",
    "#.....#",
    "#######",
  ]);

  it("walks around a wall instead of into it", () => {
    // From (3,3) to (3,1): straight up is the wall at (3,2); the way round is east.
    expect(room.nextStep({ x: 3, y: 3 }, { x: 3, y: 1 }, 0)).toEqual({ x: 4, y: 3 });
  });

  it("never cuts a corner diagonally", () => {
    const step = room.nextStep({ x: 1, y: 3 }, { x: 3, y: 5 }, 0);
    expect(step).toEqual({ x: 1, y: 4 });
  });

  it("returns null at the goal or when cut off", () => {
    expect(room.nextStep({ x: 1, y: 1 }, { x: 1, y: 1 }, 0)).toBeNull();
    const split = gridFrom(["#####", "#.#.#", "#####"]);
    expect(split.nextStep({ x: 1, y: 1 }, { x: 3, y: 1 }, 0)).toBeNull();
  });

  it("slides a goal inside a wall to the nearest open tile", () => {
    expect(room.nearestWalkable({ x: 3, y: 2 })).not.toBeNull();
    expect(room.nearestWalkable({ x: 1, y: 1 })).toEqual({ x: 1, y: 1 });
  });

  it("sees a clear line only across open tiles", () => {
    expect(room.clearLine({ x: 1.5, y: 1.5 }, { x: 5.5, y: 1.5 }, 1)).toBe(true);
    expect(room.clearLine({ x: 3.5, y: 3.5 }, { x: 3.5, y: 1.5 }, 1)).toBe(false);
  });
});

describe("chaseTarget", () => {
  const tile = 32;
  const player = { x: 500, y: 500 };
  const far = { x: 100, y: 500 };

  it("direct chasers aim at the player", () => {
    expect(chaseTarget("direct", far, player, { x: 200, y: 0 }, tile)).toEqual(player);
  });

  it("ambushers aim ahead of a running player", () => {
    const target = chaseTarget("ambush", far, player, { x: 0, y: 200 }, tile);
    expect(target).toEqual({ x: 500, y: 500 + PATHING_TUNING.ambushLeadTiles * tile });
  });

  it("flankers aim beside the player's line of travel, on their own side", () => {
    const above = { x: 500, y: 100 };
    const target = chaseTarget("flank", above, player, { x: 200, y: 0 }, tile);
    expect(target.x).toBeCloseTo(500);
    expect(target.y).toBeLessThan(player.y);
  });

  it("every role closes in on a player within reach", () => {
    const near = { x: 520, y: 500 };
    for (const role of ["direct", "ambush", "flank"] as const) {
      expect(chaseTarget(role, near, player, { x: 200, y: 0 }, tile)).toEqual(player);
    }
  });
});
