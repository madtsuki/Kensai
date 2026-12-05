import { z } from "zod";

/** Event names the game may send. Anything else is dropped by the API. */
export const ANALYTICS_EVENTS = [
  "run_start",
  "room_clear",
  "floor_reached",
  "death",
  "ability_used",
  "ad_shown",
  "ad_completed",
  "run_end",
] as const;
export type AnalyticsEventName = (typeof ANALYTICS_EVENTS)[number];

/** Props per event: the game sends at most a handful. */
const MAX_EVENT_PROPS = 16;

export const analyticsBatchSchema = z.object({
  platform: z.enum(["web", "itch", "crazygames"]).default("web"),
  events: z
    .array(
      z.object({
        name: z.enum(ANALYTICS_EVENTS),
        props: z
          .record(z.string().max(40), z.union([z.string().max(80), z.number(), z.boolean()]))
          .refine((props) => Object.keys(props).length <= MAX_EVENT_PROPS, "Too many props")
          .default({}),
      })
    )
    .max(50),
});

export type AnalyticsBatch = z.infer<typeof analyticsBatchSchema>;
