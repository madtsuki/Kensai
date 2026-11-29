import { createRng, type Rng } from "../../core/rng";
import { maxEnemiesPerWave, planWaves, roomBudget } from "./encounters";
import { THEME_BOSSES } from "../../content/bosses";
import { doorLane, rectsOverlap, ROOM_TEMPLATES } from "./templates";
import {
  DIRECTIONS,
  DIRECTION_OFFSETS,
  FLOOR_THEMES,
  OPPOSITE_DIRECTION,
  roomIdAt,
  type Direction,
  type FloorPlan,
  type FloorTheme,
  type RoomPlan,
  type RoomType,
} from "./types";

export const MIN_ROOMS = 8;
export const MAX_ROOMS = 12;
export { CAMPAIGN_FLOORS, MAX_FLOOR, endlessDepth } from "./floors";

interface Cell {
  readonly x: number;
  readonly y: number;
  readonly doors: Set<Direction>;
}

/** Themes (and their bosses) cycle: floor 4 is the dungeon again, stronger. */
export function themeForFloor(floor: number): FloorTheme {
  return FLOOR_THEMES[(Math.max(1, floor) - 1) % FLOOR_THEMES.length] ?? "dungeon";
}

/** Independent RNG for one floor, so floor N never depends on what happened on floor N-1. */
export function floorRng(seed: string, floor: number, purpose: string): Rng {
  return createRng(`${seed}:floor${floor}:${purpose}`);
}

function key(x: number, y: number): string {
  return `${x},${y}`;
}

/** Random walk on a grid: grow a tree of rooms from (0,0). */
function growLayout(rng: Rng, roomCount: number): Map<string, Cell> {
  const cells = new Map<string, Cell>();
  cells.set(key(0, 0), { x: 0, y: 0, doors: new Set() });
  let attempts = 0;
  while (cells.size < roomCount && attempts < 5000) {
    attempts += 1;
    const from = rng.pick([...cells.values()]);
    // Prefer growing from cells with few neighbours: longer, branchier floors.
    if (from.doors.size >= 3 && rng.chance(0.7)) continue;
    const direction = rng.pick(DIRECTIONS);
    const offset = DIRECTION_OFFSETS[direction];
    const target = key(from.x + offset.x, from.y + offset.y);
    if (cells.has(target)) continue;
    from.doors.add(direction);
    cells.set(target, {
      x: from.x + offset.x,
      y: from.y + offset.y,
      doors: new Set([OPPOSITE_DIRECTION[direction]]),
    });
  }
  return cells;
}

function distancesFromStart(cells: Map<string, Cell>): Map<string, number> {
  const distances = new Map<string, number>([[key(0, 0), 0]]);
  const queue: Cell[] = [];
  const start = cells.get(key(0, 0));
  if (start !== undefined) queue.push(start);
  while (queue.length > 0) {
    const cell = queue.shift();
    if (cell === undefined) break;
    const distance = distances.get(key(cell.x, cell.y)) ?? 0;
    for (const direction of cell.doors) {
      const offset = DIRECTION_OFFSETS[direction];
      const neighbourKey = key(cell.x + offset.x, cell.y + offset.y);
      const neighbour = cells.get(neighbourKey);
      if (neighbour === undefined || distances.has(neighbourKey)) continue;
      distances.set(neighbourKey, distance + 1);
      queue.push(neighbour);
    }
  }
  return distances;
}

function assignTypes(cells: Map<string, Cell>, distances: Map<string, number>, rng: Rng): Map<string, RoomType> {
  const types = new Map<string, RoomType>();
  const startKey = key(0, 0);
  types.set(startKey, "start");

  const others = [...cells.values()].filter((cell) => key(cell.x, cell.y) !== startKey);
  const distanceOf = (cell: Cell) => distances.get(key(cell.x, cell.y)) ?? 0;
  const deadEnds = others.filter((cell) => cell.doors.size === 1);

  // Boss: farthest dead end (ties broken by the rng).
  const bossCandidates = deadEnds.length > 0 ? deadEnds : others;
  const farthest = Math.max(...bossCandidates.map(distanceOf));
  const boss = rng.pick(bossCandidates.filter((cell) => distanceOf(cell) === farthest));
  types.set(key(boss.x, boss.y), "boss");

  // Treasure and shop prefer the remaining dead ends.
  const unassigned = () => others.filter((cell) => !types.has(key(cell.x, cell.y)));
  const pickSpecial = (type: RoomType) => {
    const remainingDeadEnds = unassigned().filter((cell) => cell.doors.size === 1);
    const pool = remainingDeadEnds.length > 0 ? remainingDeadEnds : unassigned().filter((cell) => distanceOf(cell) >= 1);
    if (pool.length === 0) return;
    const cell = rng.pick(pool);
    types.set(key(cell.x, cell.y), type);
  };
  pickSpecial("treasure");
  pickSpecial("shop");

  // One or two elites, never next to the start.
  const eliteCount = cells.size >= 10 ? 2 : 1;
  for (let index = 0; index < eliteCount; index += 1) {
    const pool = unassigned().filter((cell) => distanceOf(cell) >= 2);
    if (pool.length === 0) break;
    const cell = rng.pick(pool);
    types.set(key(cell.x, cell.y), "elite");
  }

  for (const cell of unassigned()) types.set(key(cell.x, cell.y), "combat");
  return types;
}

function pickTemplate(type: RoomType, theme: FloorTheme, doors: readonly Direction[], rng: Rng): string {
  const fits = ROOM_TEMPLATES.filter((template) => {
    if (!template.types.includes(type)) return false;
    if (template.themes !== undefined && !template.themes.includes(theme)) return false;
    if (doors.some((side) => template.blockedSides?.includes(side) ?? false)) return false;
    // Obstacles must never cover a door lane on this room's door sides.
    return doors.every((side) => template.obstacles.every((obstacle) => !rectsOverlap(obstacle, doorLane(side))));
  });
  if (fits.length === 0) throw new Error(`No room template fits type ${type} with doors ${doors.join(",")}`);
  return rng.pick(fits).id;
}

/**
 * Generate floor `floor` for a run seed. Pure and deterministic: the same seed
 * and floor always give the same plan, on client and server.
 */
export function generateFloor(seed: string, floor: number): FloorPlan {
  const layoutRng = floorRng(seed, floor, "layout");
  const encounterRng = floorRng(seed, floor, "encounters");
  const theme = themeForFloor(floor);

  const roomCount = layoutRng.int(MIN_ROOMS, MAX_ROOMS);
  const cells = growLayout(layoutRng, roomCount);
  const distances = distancesFromStart(cells);
  const types = assignTypes(cells, distances, layoutRng);

  const rooms: RoomPlan[] = [...cells.values()]
    .sort((left, right) => left.y - right.y || left.x - right.x)
    .map((cell) => {
      const cellKey = key(cell.x, cell.y);
      const type = types.get(cellKey) ?? "combat";
      const doors = DIRECTIONS.filter((direction) => cell.doors.has(direction));
      const budget = roomBudget(floor, type);
      let waves = planWaves(budget, theme, encounterRng, maxEnemiesPerWave(floor));
      if (type === "boss") {
        // The floor's boss is the first wave; adds come after.
        waves = [[THEME_BOSSES[theme]], ...waves];
      }
      return {
        id: roomIdAt(cell.x, cell.y),
        gridX: cell.x,
        gridY: cell.y,
        type,
        doors,
        templateId: pickTemplate(type, theme, doors, layoutRng),
        distance: distances.get(cellKey) ?? 0,
        enemyBudget: budget,
        waves,
      };
    });

  const boss = rooms.find((room) => room.type === "boss");
  if (boss === undefined) throw new Error("generateFloor: no boss room");
  return { seed, floor, theme, rooms, startRoomId: roomIdAt(0, 0), bossRoomId: boss.id };
}

export function findRoom(plan: FloorPlan, roomId: string): RoomPlan | undefined {
  return plan.rooms.find((room) => room.id === roomId);
}

export function roomAtGrid(plan: FloorPlan, gridX: number, gridY: number): RoomPlan | undefined {
  return findRoom(plan, roomIdAt(gridX, gridY));
}
