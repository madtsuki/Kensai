import { z } from "zod";
import { medalEventSchema } from "./medals";

/**
 * What the client reports at the end of a run. The server regenerates every
 * floor from the run seed and checks this log against it (validateRun.ts).
 */
/** Highest floor a log may name; matches MAX_FLOOR in dungeon/generateFloor.ts (kept literal so the schema has no game imports). */
const LOG_MAX_FLOOR = 30;

export const roomLogSchema = z.object({
  floor: z.number().int().min(1).max(LOG_MAX_FLOOR),
  roomId: z.string().max(20),
  /** Milliseconds since run start. */
  enteredAtMs: z.number().int().min(0),
  /** Null if the room was entered but never cleared (e.g. death). */
  clearedAtMs: z.number().int().min(0).nullable(),
  kills: z.number().int().min(0).max(500),
  eliteKills: z.number().int().min(0).max(100),
  /** Behavior signals (validation/suspicion.ts). Default 0 for logs from older clients. */
  damageTaken: z.number().min(0).max(10_000).default(0),
  /** Melee swings and shots fired. */
  attacks: z.number().int().min(0).max(10_000).default(0),
  /** Direct hits on enemies (a sweep that hits three enemies counts three). */
  hits: z.number().int().min(0).max(10_000).default(0),
  dodges: z.number().int().min(0).max(10_000).default(0),
  /** Medals earned in this room, in order (shared/medals.ts). */
  medals: z.array(medalEventSchema).max(100).default([]),
});

/** One talent point spent (content/talentRules.ts replays them on the server). */
export const talentSpendSchema = z.object({
  nodeId: z.string().max(40),
  /** The side picked on a choice node. */
  choiceId: z.string().max(40).optional(),
  /** The player's level when the point was spent. */
  level: z.number().int().min(1).max(200),
});

/** Most talent points a run can spend; matches TALENT_POINT_CAP in content/talents.ts (kept literal so the schema has no game imports). */
const LOG_MAX_TALENT_SPENDS = 20;

export const runLogSchema = z.object({
  rooms: z.array(roomLogSchema).max(LOG_MAX_FLOOR * 14),
  /** Talent points in the order they were spent. Logs from clients before talent trees v2 have none (and carried augments, now ignored). */
  talents: z.array(talentSpendSchema).max(LOG_MAX_TALENT_SPENDS).default([]),
  bossesKilled: z.number().int().min(0).max(LOG_MAX_FLOOR),
  floorReached: z.number().int().min(1).max(LOG_MAX_FLOOR),
  floorsCleared: z.number().int().min(0).max(LOG_MAX_FLOOR),
  victory: z.boolean(),
  damageTaken: z.number().min(0).max(10_000),
  revives: z.number().int().min(0).max(1),
  level: z.number().int().min(1).max(200),
  /** XP into the final level (lifetime XP, shared/lifetimeXp.ts). 0 for logs from older clients. */
  xp: z.number().int().min(0).max(10_000).default(0),
  durationMs: z.number().int().min(0),
  /** Client-side score, for display and drift detection only. */
  clientScore: z.number().int().min(0),
});

export type RoomLog = z.infer<typeof roomLogSchema>;
export type RunLog = z.infer<typeof runLogSchema>;
