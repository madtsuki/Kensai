import { createHmac } from "node:crypto";
import { generateFloor } from "@kensai/game/shared/dungeon/generateFloor";
import type { FloorPlan } from "@kensai/game/shared/dungeon/types";

/**
 * A run's stored seed never leaves the server. The client gets seeds derived
 * from it with a server secret: one for its own random streams (combat, loot,
 * drafts) and one per floor, revealed floor by floor as checkpoints show the
 * previous boss cleared. Without the secret, later floors can't be generated
 * ahead of time.
 */
function deriveSeed(runSeed: string, purpose: string, secret: string): string {
  return createHmac("sha256", secret).update(`${runSeed}:${purpose}`).digest("base64url").slice(0, 16);
}

function seedSecret(): string {
  return process.env.AUTH_SECRET ?? "";
}

/** Seed for the client's random streams. Floors are never generated from it on ranked runs. */
export function rngSeedFor(runSeed: string, secret: string = seedSecret()): string {
  return deriveSeed(runSeed, "rng", secret);
}

/** Seed the floor plan is generated from. */
export function floorSeedFor(runSeed: string, floor: number, secret: string = seedSecret()): string {
  return deriveSeed(runSeed, `floor${floor}`, secret);
}

/** Floor plans of a run, generated from the server-side floor seeds and cached per floor. */
export function floorPlanner(runSeed: string, secret: string = seedSecret()): (floor: number) => FloorPlan {
  const plans = new Map<number, FloorPlan>();
  return (floor) => {
    const existing = plans.get(floor);
    if (existing !== undefined) return existing;
    const plan = generateFloor(floorSeedFor(runSeed, floor, secret), floor);
    plans.set(floor, plan);
    return plan;
  };
}

/**
 * Seed a floor's loot is rolled from (shared/loot/rollDrops.ts). Never sent to the
 * client, unlike the rng seed, so drops can't be predicted. Mixes in the run id
 * because every daily run of a day shares one stored seed.
 */
export function lootSeedFor(runSeed: string, runId: string, floor: number, secret: string = seedSecret()): string {
  return deriveSeed(runSeed, `loot:${runId}:${floor}`, secret);
}
