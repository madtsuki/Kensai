import { z } from "zod";
import { RUN_MODES } from "@kensai/db/schema";
import { runLogSchema } from "@kensai/game/shared/runLog";
import { MIN_TIER, tierSchema } from "@kensai/game/shared/loot/tiers";
import { loadoutRequestSchema } from "@/lib/loot";

export const startRunSchema = z.object({
  heroId: z.string().min(1).max(40),
  mode: z.enum(RUN_MODES).default("standard"),
  /** Ignored for daily runs (always tier 1, no gear). */
  tier: tierSchema.default(MIN_TIER),
  loadout: loadoutRequestSchema,
  /** Talent path picked in hero select; unknown or missing becomes the hero's first path. */
  spec: z.string().max(40).optional(),
});

/** The client sends only the log; the server computes the score. */
export const completeRunSchema = z.object({
  log: runLogSchema,
});

export type CompleteRunBody = z.infer<typeof completeRunSchema>;
