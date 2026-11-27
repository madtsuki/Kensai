import { z } from "zod";
import { RUN_MODES } from "@/lib/db/schema";

export const startRunSchema = z.object({
  heroId: z.string().min(1).max(40),
  mode: z.enum(RUN_MODES).default("standard"),
});

export const runResultSchema = z.object({
  floorReached: z.number().int().min(1).max(10),
  floorsCleared: z.number().int().min(0).max(10),
  roomsCleared: z.number().int().min(0).max(100),
  kills: z.number().int().min(0).max(5000),
  bossesKilled: z.number().int().min(0).max(10),
  victory: z.boolean(),
  augments: z.array(z.string().max(40)).max(100),
  level: z.number().int().min(1).max(200),
  durationMs: z.number().int().min(0),
});

export const completeRunSchema = z.object({
  score: z.number().int().min(0),
  result: runResultSchema,
});

export type CompleteRunBody = z.infer<typeof completeRunSchema>;
