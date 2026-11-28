import { z } from "zod";
import { medalEventSchema } from "./medals";

/**
 * What the client reports at the end of a run. The server regenerates every
 * floor from the run seed and checks this log against it (validateRun.ts).
 */
export const roomLogSchema = z.object({
  floor: z.number().int().min(1).max(10),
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

export const augmentPickSchema = z.object({
  augmentId: z.string().max(40),
  floor: z.number().int().min(1).max(10),
  roomId: z.string().max(20),
});

export const runLogSchema = z.object({
  rooms: z.array(roomLogSchema).max(200),
  augments: z.array(augmentPickSchema).max(100),
  bossesKilled: z.number().int().min(0).max(10),
  floorReached: z.number().int().min(1).max(10),
  floorsCleared: z.number().int().min(0).max(10),
  victory: z.boolean(),
  damageTaken: z.number().min(0).max(10_000),
  revives: z.number().int().min(0).max(1),
  level: z.number().int().min(1).max(200),
  durationMs: z.number().int().min(0),
  /** Client-side score, for display and drift detection only. */
  clientScore: z.number().int().min(0),
});

export type RoomLog = z.infer<typeof roomLogSchema>;
export type AugmentPick = z.infer<typeof augmentPickSchema>;
export type RunLog = z.infer<typeof runLogSchema>;
