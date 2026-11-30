import { describe, expect, it } from "vitest";
import { generateFloor, MAX_ROOMS, MIN_ROOMS, roomAtGrid, themeForFloor } from "./generateFloor";
import { DIRECTION_OFFSETS, OPPOSITE_DIRECTION, type FloorPlan } from "./types";
import { doorLane, getRoomTemplate, rectsOverlap, ROOM_TEMPLATES } from "./templates";
import { enemyCost, wavesCost } from "./encounters";
import { createRng } from "../../core/rng";
import { floorDifficulty, MAX_ENEMIES_PER_WAVE, planWaves, roomBudget } from "./encounters";
import { CAMPAIGN_FLOORS, MAX_FLOOR } from "./floors";
import { BALANCE } from "../../content/balance";

const SEEDS = [...Array(60).keys()].map((index) => `SEED${index * 7919}`);

function plansForAllSeeds(): FloorPlan[] {
  return SEEDS.flatMap((seed) => [1, 2, 3].map((floor) => generateFloor(seed, floor)));
}

function reachableFromStart(plan: FloorPlan): Set<string> {
  const start = plan.rooms.find((room) => room.id === plan.startRoomId);
  const seen = new Set<string>();
  const queue = start === undefined ? [] : [start];
  while (queue.length > 0) {
    const room = queue.shift();
    if (room === undefined || seen.has(room.id)) continue;
    seen.add(room.id);
    for (const side of room.doors) {
      const offset = DIRECTION_OFFSETS[side];
      const neighbour = roomAtGrid(plan, room.gridX + offset.x, room.gridY + offset.y);
      if (neighbour !== undefined) queue.push(neighbour);
    }
  }
  return seen;
}

describe("generateFloor", () => {
  const plans = plansForAllSeeds();

  it("is deterministic per seed and floor", () => {
    expect(generateFloor("ABC", 2)).toEqual(generateFloor("ABC", 2));
    expect(generateFloor("ABC", 1)).not.toEqual(generateFloor("ABD", 1));
  });

  it("has 8-12 rooms, all connected", () => {
    for (const plan of plans) {
      expect(plan.rooms.length).toBeGreaterThanOrEqual(MIN_ROOMS);
      expect(plan.rooms.length).toBeLessThanOrEqual(MAX_ROOMS);
      expect(reachableFromStart(plan).size).toBe(plan.rooms.length);
    }
  });

  it("has exactly one start and one boss, and the boss is farthest", () => {
    for (const plan of plans) {
      expect(plan.rooms.filter((room) => room.type === "start")).toHaveLength(1);
      const bosses = plan.rooms.filter((room) => room.type === "boss");
      expect(bosses).toHaveLength(1);
      const boss = bosses[0];
      const deadEnds = plan.rooms.filter((room) => room.doors.length === 1 && room.type !== "start");
      const candidates = deadEnds.length > 0 ? deadEnds : plan.rooms.filter((room) => room.type !== "start");
      expect(boss?.distance).toBe(Math.max(...candidates.map((room) => room.distance)));
      expect(plan.bossRoomId).toBe(boss?.id);
    }
  });

  it("has matching doors on both sides of every connection", () => {
    for (const plan of plans) {
      for (const room of plan.rooms) {
        for (const side of room.doors) {
          const offset = DIRECTION_OFFSETS[side];
          const neighbour = roomAtGrid(plan, room.gridX + offset.x, room.gridY + offset.y);
          expect(neighbour).toBeDefined();
          expect(neighbour?.doors).toContain(OPPOSITE_DIRECTION[side]);
        }
      }
    }
  });

  it("picks templates whose obstacles keep every door lane clear", () => {
    for (const plan of plans) {
      for (const room of plan.rooms) {
        const template = getRoomTemplate(room.templateId);
        expect(template.types).toContain(room.type);
        for (const side of room.doors) {
          for (const obstacle of template.obstacles) {
            expect(rectsOverlap(obstacle, doorLane(side))).toBe(false);
          }
        }
      }
    }
  });

  it("only gives enemies to fighting rooms and never exceeds the budget", () => {
    for (const plan of plans) {
      for (const room of plan.rooms) {
        if (room.type === "start" || room.type === "treasure" || room.type === "shop") {
          expect(room.waves).toHaveLength(0);
        } else if (room.type === "boss") {
          const [bossWave, ...rest] = room.waves;
          expect(bossWave).toHaveLength(1);
          expect(wavesCost(rest)).toBeLessThanOrEqual(room.enemyBudget);
        } else {
          expect(room.waves.length).toBeGreaterThan(0);
          expect(wavesCost(room.waves)).toBeLessThanOrEqual(room.enemyBudget);
        }
      }
    }
  });

  it("only uses templates allowed on the floor's theme", () => {
    for (const plan of plans) {
      for (const room of plan.rooms) {
        const template = getRoomTemplate(room.templateId);
        if (template.themes !== undefined) expect(template.themes).toContain(plan.theme);
      }
    }
  });

  it("offers about ten templates per theme", () => {
    for (const theme of ["dungeon", "cavern", "temple"] as const) {
      const available = ROOM_TEMPLATES.filter((template) => template.themes === undefined || template.themes.includes(theme));
      expect(available.length).toBeGreaterThanOrEqual(9);
      expect(available.filter((template) => template.types.includes("shop")).length).toBeGreaterThanOrEqual(2);
      expect(available.filter((template) => template.types.includes("treasure")).length).toBeGreaterThanOrEqual(2);
      expect(available.filter((template) => template.types.includes("boss")).length).toBeGreaterThanOrEqual(1);
    }
  });

  it("themes floors in order", () => {
    expect(generateFloor("X", 1).theme).toBe("dungeon");
    expect(generateFloor("X", 2).theme).toBe("cavern");
    expect(generateFloor("X", 3).theme).toBe("temple");
  });
});

describe("endless floors", () => {
  it("cycle themes and bosses after the campaign", () => {
    expect(themeForFloor(4)).toBe(themeForFloor(1));
    expect(themeForFloor(8)).toBe(themeForFloor(2));
    expect(generateFloor("ENDLESS", 4).theme).toBe("dungeon");
  });

  it("grow room budgets only slowly, up to a cap", () => {
    expect(roomBudget(CAMPAIGN_FLOORS + 1, "combat")).toBeGreaterThanOrEqual(roomBudget(CAMPAIGN_FLOORS, "combat"));
    expect(floorDifficulty(MAX_FLOOR)).toBeLessThanOrEqual(BALANCE.endless.maxBudget);
    for (let floor = 1; floor <= MAX_FLOOR; floor += 1) {
      for (const room of generateFloor(`CAP${floor}`, floor).rooms) {
        for (const wave of room.waves) expect(wave.length).toBeLessThanOrEqual(MAX_ENEMIES_PER_WAVE);
      }
    }
  });
});

describe("planWaves", () => {
  it("spends the budget without overspending", () => {
    const waves = planWaves(10, "dungeon", createRng("waves"));
    const spent = wavesCost(waves);
    expect(spent).toBeLessThanOrEqual(10);
    expect(spent).toBeGreaterThan(10 - Math.max(...waves.flat().map(enemyCost)));
  });

  it("returns nothing for a zero budget", () => {
    expect(planWaves(0, "cavern", createRng("none"))).toEqual([]);
  });
});
