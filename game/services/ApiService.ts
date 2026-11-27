import { z } from "zod";

const leaderboardEntrySchema = z.object({
  rank: z.number(),
  score: z.number(),
  username: z.string(),
  heroId: z.string(),
  createdAt: z.string(),
});

const startRunResponseSchema = z.object({ runId: z.string(), seed: z.string(), mode: z.string() });
const completeRunResponseSchema = z.object({ rank: z.number(), soulsEarned: z.number(), souls: z.number() });
const leaderboardResponseSchema = z.object({ leaderboard: z.array(leaderboardEntrySchema) });

export const profileSchema = z.object({
  displayName: z.string(),
  isGuest: z.boolean(),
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

export interface RunResultPayload {
  readonly floorReached: number;
  readonly floorsCleared: number;
  readonly roomsCleared: number;
  readonly kills: number;
  readonly bossesKilled: number;
  readonly victory: boolean;
  readonly augments: readonly string[];
  readonly level: number;
  readonly durationMs: number;
}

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
    throw new ApiError(response.status, `API error: ${response.status} ${response.statusText}`);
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
  static async startRun(heroId: string): Promise<StartRunResponse | null> {
    return fetchApi("/api/runs", startRunResponseSchema, {
      method: "POST",
      body: JSON.stringify({ heroId, mode: "standard" }),
    });
  }

  static async completeRun(runId: string, score: number, result: RunResultPayload): Promise<CompleteRunResponse | null> {
    return fetchApi(`/api/runs/${encodeURIComponent(runId)}/complete`, completeRunResponseSchema, {
      method: "POST",
      body: JSON.stringify({ score, result }),
    });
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

  static async getLeaderboard(limit?: number): Promise<LeaderboardEntry[] | null> {
    const url = limit !== undefined ? `/api/leaderboard?limit=${limit}` : "/api/leaderboard";
    const response = await fetchApi(url, leaderboardResponseSchema);
    if (response === null) return null;
    return response.leaderboard;
  }
}
