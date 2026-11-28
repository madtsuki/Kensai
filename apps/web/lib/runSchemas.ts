import { z } from "zod";
import { RUN_MODES } from "@kensai/db/schema";
import { runLogSchema } from "@kensai/game/shared/runLog";

export const startRunSchema = z.object({
  heroId: z.string().min(1).max(40),
  mode: z.enum(RUN_MODES).default("standard"),
});

/** The client sends only the log; the server computes the score. */
export const completeRunSchema = z.object({
  log: runLogSchema,
});

export type CompleteRunBody = z.infer<typeof completeRunSchema>;
