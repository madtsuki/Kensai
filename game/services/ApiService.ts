import { z } from "zod";
import type { RunLog } from "../shared/runLog";

const leaderboardEntrySchema = z.object({
  rank: z.number(),
  score: z.number(),
  username: z.string(),
  heroId: z.string(),
  createdAt: z.string(),
  /** The run used a rewarded revive; shown with a marker on boards. */
  revived: z.boolean().default(false),
});
const doubleSoulsResponseSchema = z.object({ souls: z.number(), bonus: z.number() });
const eventsResponseSchema = z.object({ ok: z.boolean() });

const startRunResponseSchema = z.object({ runId: z.string(), seed: z.string(), mode: z.string(), boardDate: z.string().nullable() });
const completeRunResponseSchema = z.object({ rank: z.number(), score: z.number(), soulsEarned: z.number(), souls: z.number() });
const leaderboardResponseSchema = z.object({ leaderboard: z.array(leaderboardEntrySchema) });

export type RunMode = "standard" | "daily";
export type LeaderboardBoard = "daily" | "weekly" | "alltime";

export const profileSchema = z.object({
  displayName: z.string(),
  isGuest: z.boolean(),
  email: z.string().nullable().default(null),
  emailVerified: z.boolean().default(false),
  hasPassword: z.boolean().default(false),
  linkedProviders: z.array(z.string()).default([]),
  souls: z.number(),
  unlocks: z.array(z.string()),
  totals: z.object({
    runs: z.number(),
    kills: z.number(),
    victories: z.number(),
    bestScore: z.number(),
    deepestFloor: z.number(),
  }),
});
const profileResponseSchema = z.object({ profile: profileSchema });

export type LeaderboardEntry = z.infer<typeof leaderboardEntrySchema>;
export type StartRunResponse = z.infer<typeof startRunResponseSchema>;
export type CompleteRunResponse = z.infer<typeof completeRunResponseSchema>;
export type Profile = z.infer<typeof profileSchema>;


export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string
  ) {
    super(message);
    this.name = "ApiError";
  }
}

/**
 * Returns null when the user is not signed in (401). Throws ApiError for any other
 * non-2xx response and when the body does not match the expected schema.
 */
async function fetchApi<T>(url: string, schema: z.ZodType<T>, options: RequestInit = {}): Promise<T | null> {
  const response = await fetch(url, {
    ...options,
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      ...options.headers,
    },
  });

  if (response.status === 401) {
    return null;
  }

  if (!response.ok) {
    // Routes answer { error: "..." }; surface that message (e.g. a display-name rule).
    const errorBody: unknown = await response.json().catch(() => null);
    const message =
      typeof errorBody === "object" && errorBody !== null && "error" in errorBody && typeof errorBody.error === "string"
        ? errorBody.error
        : `API error: ${response.status} ${response.statusText}`;
    throw new ApiError(response.status, message);
  }

  const body: unknown = await response.json();
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    throw new ApiError(response.status, `Unexpected response shape from ${url}`);
  }
  return parsed.data;
}

/** Every network call from game code goes through here. */
export class ApiService {
  static async startRun(heroId: string, mode: RunMode = "standard"): Promise<StartRunResponse | null> {
    return fetchApi("/api/runs", startRunResponseSchema, {
      method: "POST",
      body: JSON.stringify({ heroId, mode }),
    });
  }

  /** Send the run log; the server validates it against the seed and returns the official score. */
  static async completeRun(runId: string, log: RunLog): Promise<CompleteRunResponse | null> {
    return fetchApi(`/api/runs/${encodeURIComponent(runId)}/complete`, completeRunResponseSchema, {
      method: "POST",
      body: JSON.stringify({ log }),
    });
  }

  static async claimDoubleSouls(runId: string): Promise<{ readonly souls: number } | null> {
    return fetchApi(`/api/runs/${encodeURIComponent(runId)}/double-souls`, doubleSoulsResponseSchema, { method: "POST" });
  }

  static async trackEvents(
    events: ReadonlyArray<{ readonly name: string; readonly props: Readonly<Record<string, string | number | boolean>> }>,
    platform: "web" | "itch" | "crazygames" = "web"
  ): Promise<void> {
    await fetchApi("/api/events", eventsResponseSchema, { method: "POST", body: JSON.stringify({ platform, events }), keepalive: true });
  }

  static async getProfile(): Promise<Profile | null> {
    const response = await fetchApi("/api/profile", profileResponseSchema);
    return response?.profile ?? null;
  }

  static async purchaseUnlock(unlockId: string): Promise<Profile | null> {
    const response = await fetchApi("/api/profile/unlock", profileResponseSchema, {
      method: "POST",
      body: JSON.stringify({ unlockId }),
    });
    return response?.profile ?? null;
  }

  /** Ask for a new verification email for the signed-in account. */
  static async resendVerification(): Promise<{ alreadyVerified: boolean } | null> {
    return fetchApi("/api/auth/resend-verification", z.object({ alreadyVerified: z.boolean() }), { method: "POST" });
  }

  /** Change the account's display name; throws ApiError (400) when the name breaks the rules. */
  static async renameAccount(displayName: string): Promise<string | null> {
    const response = await fetchApi("/api/account", z.object({ displayName: z.string() }), {
      method: "PATCH",
      body: JSON.stringify({ displayName }),
    });
    return response?.displayName ?? null;
  }

  /** Permanently delete the signed-in player and all their data. */
  static async deleteAccount(): Promise<boolean> {
    const response = await fetchApi("/api/account", z.object({ ok: z.boolean() }), {
      method: "DELETE",
      body: JSON.stringify({ confirm: "DELETE" }),
    });
    return response?.ok === true;
  }

  static async getLeaderboard(
    options: { readonly board?: LeaderboardBoard; readonly mode?: RunMode; readonly limit?: number } = {}
  ): Promise<LeaderboardEntry[] | null> {
    const query = new URLSearchParams({
      board: options.board ?? "alltime",
      mode: options.mode ?? "standard",
      limit: String(options.limit ?? 10),
    });
    const response = await fetchApi(`/api/leaderboard?${query.toString()}`, leaderboardResponseSchema);
    if (response === null) return null;
    return response.leaderboard;
  }
}
