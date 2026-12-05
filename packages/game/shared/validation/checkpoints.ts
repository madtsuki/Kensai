import { z } from "zod";
import { MAX_FLOOR, findRoom } from "../dungeon/generateFloor";
import type { FloorPlan, RoomPlan } from "../dungeon/types";
import { medalCountsSchema, type MedalCounts } from "../medals";
import type { RunLog } from "../runLog";
import { areAdjacent, minClearMs } from "./validateRun";

/**
 * Server-timestamped checkpoints. The client reports each room it enters and
 * clears while it plays; the server stamps the time with its own clock and
 * only reveals the next floor's seed once the current floor's boss is cleared.
 * A forged run therefore has to talk to the server room by room, in real time.
 */
export const CHECKPOINT_KINDS = ["enter", "clear"] as const;
export type CheckpointKind = (typeof CHECKPOINT_KINDS)[number];

export const checkpointRequestSchema = z.object({
  /** 0-based position in the run's checkpoint list; makes retries idempotent. */
  seq: z.number().int().min(0).max(1000),
  kind: z.enum(CHECKPOINT_KINDS),
  floor: z.number().int().min(1).max(MAX_FLOOR),
  roomId: z.string().min(1).max(20),
  /** Medals earned in the room, sent with its clear so they carry the server's time. */
  medals: medalCountsSchema.optional(),
});

export type CheckpointRequest = z.infer<typeof checkpointRequestSchema>;

export const recordedCheckpointSchema = checkpointRequestSchema.extend({
  /** Server milliseconds since the run started. */
  atMs: z.number().int().min(0),
});

export type RecordedCheckpoint = z.infer<typeof recordedCheckpointSchema>;

/** Network delay can shorten the gap between two checkpoints by this much. */
export const CHECKPOINT_CLOCK_SLACK_MS = 1000;

export type CheckpointResult =
  | { readonly ok: true; readonly bossCleared: boolean }
  | { readonly ok: false; readonly reason: string };

/** Server-measured time to clear one fighting room. */
export interface RoomClearTiming {
  readonly floor: number;
  readonly roomId: string;
  /** Least time the room can be cleared in (`minClearMs`). */
  readonly minimumMs: number;
  readonly clearMs: number;
}

function roomKey(floor: number, roomId: string): string {
  return `${floor}:${roomId}`;
}

/**
 * Replays checkpoints against the floor plans and checks each new one:
 * rooms exist, are entered next to a visited room, are cleared after they were
 * entered and no faster than a room allows, and floors change only after
 * the boss. Pure: the server rebuilds it from the stored list on each request.
 */
export class CheckpointTracker {
  private floor = 1;
  private count = 0;
  private readonly visited = new Map<number, RoomPlan[]>();
  private readonly enteredAt = new Map<string, number>();
  private readonly cleared = new Set<string>();
  private readonly bossCleared = new Set<number>();
  private readonly clearTimings: RoomClearTiming[] = [];
  private readonly clearMedals = new Map<string, MedalCounts>();

  constructor(private readonly planFor: (floor: number) => FloorPlan) {
    this.startFloor(1, 0);
  }

  /** Rebuild from checkpoints the server already accepted. */
  static replay(history: readonly RecordedCheckpoint[], planFor: (floor: number) => FloorPlan): CheckpointResult & { tracker: CheckpointTracker } {
    const tracker = new CheckpointTracker(planFor);
    for (const checkpoint of history) {
      const result = tracker.apply(checkpoint);
      if (!result.ok) return { ...result, tracker };
    }
    return { ok: true, bossCleared: false, tracker };
  }

  get size(): number {
    return this.count;
  }

  get currentFloor(): number {
    return this.floor;
  }

  get bossesCleared(): number {
    return this.bossCleared.size;
  }

  isBossCleared(floor: number): boolean {
    return this.bossCleared.has(floor);
  }

  hasVisited(floor: number, roomId: string): boolean {
    return this.enteredAt.has(roomKey(floor, roomId));
  }

  hasCleared(floor: number, roomId: string): boolean {
    return this.cleared.has(roomKey(floor, roomId));
  }

  /** Medals the clear checkpoint of a room reported (none if it reported none). */
  medalsFor(floor: number, roomId: string): MedalCounts {
    return this.clearMedals.get(roomKey(floor, roomId)) ?? {};
  }

  /** Clear times of fighting rooms, in the order they were cleared. */
  timings(): readonly RoomClearTiming[] {
    return this.clearTimings;
  }

  apply(checkpoint: RecordedCheckpoint): CheckpointResult {
    if (checkpoint.seq !== this.count) return { ok: false, reason: "checkpoint out of order" };

    if (checkpoint.floor === this.floor + 1) {
      if (!this.bossCleared.has(this.floor)) return { ok: false, reason: "next floor before the boss" };
      if (checkpoint.floor > MAX_FLOOR) return { ok: false, reason: "floor out of range" };
      this.floor = checkpoint.floor;
      this.startFloor(this.floor, checkpoint.atMs);
    } else if (checkpoint.floor !== this.floor) {
      return { ok: false, reason: "checkpoint on the wrong floor" };
    }

    const plan = this.planFor(this.floor);
    const room = findRoom(plan, checkpoint.roomId);
    if (room === undefined) return { ok: false, reason: `room ${checkpoint.roomId} does not exist on floor ${this.floor}` };
    const key = roomKey(this.floor, room.id);

    if (checkpoint.kind === "enter" && checkpoint.medals !== undefined) return { ok: false, reason: "medals on a room enter" };
    const result = checkpoint.kind === "enter" ? this.enter(room, key, checkpoint.atMs) : this.clear(room, key, checkpoint.atMs);
    if (result.ok) {
      this.count += 1;
      if (checkpoint.kind === "clear" && checkpoint.medals !== undefined) this.clearMedals.set(key, checkpoint.medals);
    }
    return result;
  }

  private startFloor(floor: number, atMs: number): void {
    const plan = this.planFor(floor);
    const start = findRoom(plan, plan.startRoomId);
    if (start === undefined) return;
    this.visited.set(floor, [start]);
    this.enteredAt.set(roomKey(floor, start.id), atMs);
    this.cleared.add(roomKey(floor, start.id));
  }

  private enter(room: RoomPlan, key: string, atMs: number): CheckpointResult {
    const seen = this.visited.get(this.floor) ?? [];
    if (seen.includes(room)) return { ok: true, bossCleared: false };
    if (!seen.some((previous) => areAdjacent(previous, room))) {
      return { ok: false, reason: `room ${room.id} is not adjacent to any visited room` };
    }
    seen.push(room);
    this.visited.set(this.floor, seen);
    this.enteredAt.set(key, atMs);
    return { ok: true, bossCleared: false };
  }

  private clear(room: RoomPlan, key: string, atMs: number): CheckpointResult {
    const enteredAt = this.enteredAt.get(key);
    if (enteredAt === undefined) return { ok: false, reason: `room ${room.id} cleared before it was entered` };
    if (this.cleared.has(key)) return { ok: false, reason: `room ${room.id} cleared twice` };
    if (room.waves.length > 0) {
      const clearMs = atMs - enteredAt;
      const minimumMs = minClearMs(room);
      if (clearMs < minimumMs - CHECKPOINT_CLOCK_SLACK_MS) {
        return { ok: false, reason: `room ${room.id} cleared too fast` };
      }
      this.clearTimings.push({ floor: this.floor, roomId: room.id, minimumMs, clearMs });
    }
    this.cleared.add(key);
    const bossCleared = room.type === "boss";
    if (bossCleared) this.bossCleared.add(this.floor);
    return { ok: true, bossCleared };
  }
}

/**
 * The final log has to agree with what the server saw live: every room in it
 * was entered, every fighting room it clears was cleared, and it claims no
 * more floors or bosses than the checkpoints show.
 */
export function checkLogAgainstCheckpoints(log: RunLog, tracker: CheckpointTracker, planFor: (floor: number) => FloorPlan): string | null {
  // A cleared boss lets the player reach the next floor's start room before any checkpoint there.
  const lastReachableFloor = tracker.currentFloor + (tracker.bossesCleared >= tracker.currentFloor ? 1 : 0);
  if (log.floorReached > lastReachableFloor) return "floor reached has no checkpoint";
  for (const entry of log.rooms) {
    const isStartRoom = entry.floor <= lastReachableFloor && entry.roomId === planFor(entry.floor).startRoomId;
    if (!isStartRoom && !tracker.hasVisited(entry.floor, entry.roomId)) return `room ${entry.roomId} has no checkpoint`;
    if (entry.clearedAtMs === null) continue;
    const room = findRoom(planFor(entry.floor), entry.roomId);
    if (room !== undefined && room.waves.length > 0 && !tracker.hasCleared(entry.floor, entry.roomId)) {
      return `room ${entry.roomId} clear has no checkpoint`;
    }
  }
  if (log.floorsCleared > tracker.bossesCleared) return "more floors cleared than checkpoints show";
  if (log.bossesKilled > tracker.bossesCleared) return "more bosses than checkpoints show";
  return null;
}
