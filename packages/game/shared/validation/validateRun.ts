import { generateFloor, CAMPAIGN_FLOORS, MAX_FLOOR, findRoom } from "../dungeon/generateFloor";
import { DIRECTION_OFFSETS, type FloorPlan, type RoomPlan } from "../dungeon/types";
import { computeScore } from "../scoring";
import { getHeroProfile } from "../../content/heroes";
import { DEFAULT_TALENT_TREE_ID, getTalentTree } from "../../content/talents";
import { replaySpends, resolveSpec } from "../../content/talentRules";
import type { RunLog } from "../runLog";
import { MONSTER_PROFILES } from "../../content/enemies/monsters";
import { getBoss } from "../../content/bosses";

/** Minimum time to clear a fighting room: every planned enemy spawns on entry, then a few hits. */
export const MIN_ROOM_CLEAR_MS = 1200;
/** Summoners and bosses add enemies beyond the plan; allow this many extra kills per summoning enemy. */
export const SUMMON_KILL_ALLOWANCE = 12;
/** The hero and talent spec the run was started with (stored on the run row). */
export interface RunBuildContext {
  readonly heroId: string;
  /** Null for runs started before specs existed: the tree's first path. */
  readonly spec: string | null;
}

export type ValidationResult =
  | { readonly ok: true; readonly score: number }
  | { readonly ok: false; readonly reason: string };

function reject(reason: string): ValidationResult {
  return { ok: false, reason };
}

export function areAdjacent(first: RoomPlan, second: RoomPlan): boolean {
  return first.doors.some((side) => {
    const offset = DIRECTION_OFFSETS[side];
    return first.gridX + offset.x === second.gridX && first.gridY + offset.y === second.gridY;
  });
}

/** Least time a room can be cleared in: 0 for peaceful rooms. */
export function minClearMs(room: RoomPlan): number {
  return room.waves.length > 0 ? MIN_ROOM_CLEAR_MS : 0;
}

/** Most kills a room can produce: its planned enemies plus summon allowances. */
export function maxKillsForRoom(room: RoomPlan): number {
  let max = 0;
  for (const wave of room.waves) {
    for (const enemyId of wave) {
      max += 1;
      const summons = MONSTER_PROFILES[enemyId]?.attack.summon !== undefined || getBoss(enemyId) !== undefined;
      if (summons) max += SUMMON_KILL_ALLOWANCE;
    }
  }
  return max;
}

/**
 * Check a run log against the floors regenerated from their seeds, and recompute
 * the score. Pure: used by the server; unit tested with synthetic logs.
 */
export function validateRun(floorSeed: (floor: number) => string, log: RunLog, build: RunBuildContext): ValidationResult {
  if (log.floorReached > MAX_FLOOR) return reject("floor out of range");
  // A floor counts as cleared when the player takes its portal. Logs from clients
  // before endless floors also counted the last floor on victory.
  const legacyVictory = log.victory && log.floorReached === CAMPAIGN_FLOORS && log.floorsCleared === log.floorReached;
  if (log.floorsCleared !== log.floorReached - 1 && !legacyVictory) return reject("floors cleared does not match floor reached");
  // Victory is clearing the campaign's last boss; going deeper requires it.
  if (log.victory && (log.floorReached < CAMPAIGN_FLOORS || log.bossesKilled < CAMPAIGN_FLOORS)) return reject("victory before the last floor");
  if (!log.victory && log.floorReached > CAMPAIGN_FLOORS) return reject("past the campaign without a victory");
  // The current floor's boss may be dead without its portal taken.
  if (log.bossesKilled > log.floorReached) return reject("more bosses than floors reached");

  const plans = new Map<number, FloorPlan>();
  const planFor = (floor: number): FloorPlan => {
    const existing = plans.get(floor);
    if (existing !== undefined) return existing;
    const plan = generateFloor(floorSeed(floor), floor);
    plans.set(floor, plan);
    return plan;
  };

  const visited = new Map<number, RoomPlan[]>();
  let lastTime = 0;
  let roomsCleared = 0;
  let kills = 0;
  let eliteKills = 0;
  let minimumDuration = 0;
  const clearedRoomKeys = new Set<string>();
  const loggedRoomKeys = new Set<string>();

  for (const entry of log.rooms) {
    if (entry.floor > log.floorReached) return reject("room on a floor that was never reached");
    const plan = planFor(entry.floor);
    const room = findRoom(plan, entry.roomId);
    if (room === undefined) return reject(`room ${entry.roomId} does not exist on floor ${entry.floor}`);
    // The game logs each room once (its first visit); repeats would add the room's kills again.
    const roomKey = `${entry.floor}:${entry.roomId}`;
    if (loggedRoomKeys.has(roomKey)) return reject(`room ${entry.roomId} logged twice`);
    loggedRoomKeys.add(roomKey);

    const seen = visited.get(entry.floor) ?? [];
    const start = findRoom(plan, plan.startRoomId);
    const reachable = room.id === plan.startRoomId || seen.some((previous) => areAdjacent(previous, room)) || (start !== undefined && areAdjacent(start, room));
    if (!reachable) return reject(`room ${entry.roomId} is not adjacent to any visited room`);
    if (!seen.includes(room)) seen.push(room);
    visited.set(entry.floor, seen);

    if (entry.enteredAtMs < lastTime - 1) return reject("room log is not in time order");
    lastTime = entry.enteredAtMs;

    if (entry.kills > maxKillsForRoom(room)) return reject(`too many kills in ${entry.roomId}`);
    if (entry.eliteKills > (room.type === "elite" ? entry.kills : 0)) return reject(`elite kills outside an elite room`);
    kills += entry.kills;
    eliteKills += entry.eliteKills;

    if (entry.clearedAtMs !== null) {
      if (clearedRoomKeys.has(roomKey)) return reject(`room ${entry.roomId} cleared twice`);
      clearedRoomKeys.add(roomKey);
      if (room.waves.length > 0) {
        const clearTime = entry.clearedAtMs - entry.enteredAtMs;
        const needed = minClearMs(room);
        if (clearTime < needed) return reject(`room ${entry.roomId} cleared too fast`);
        minimumDuration += needed;
        roomsCleared += 1;
      }
    }
  }

  if (log.durationMs < minimumDuration) return reject("run shorter than its room clears");

  const tree = getTalentTree(getHeroProfile(build.heroId)?.talentTreeId ?? DEFAULT_TALENT_TREE_ID);
  const talents = replaySpends(tree, resolveSpec(tree, build.spec), log.talents, log.level);
  if (!talents.ok) return reject(`talents: ${talents.reason}`);

  const score = computeScore({
    kills,
    eliteKills,
    bossesKilled: log.bossesKilled,
    roomsCleared,
    floorsCleared: log.floorsCleared,
    victory: log.victory,
  });
  return { ok: true, score };
}
