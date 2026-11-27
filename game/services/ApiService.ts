import { z } from "zod";

const leaderboardEntrySchema = z.object({
  rank: z.number(),
  score: z.number(),
  username: z.string(),
  createdAt: z.string(),
});

const createSessionResponseSchema = z.object({ sessionId: z.string() });
const submitScoreResponseSchema = z.object({ rank: z.number() });
const okResponseSchema = z.object({ ok: z.boolean() });
const leaderboardResponseSchema = z.object({
  leaderboard: z.array(leaderboardEntrySchema),
});

export type LeaderboardEntry = z.infer<typeof leaderboardEntrySchema>;
export type CreateSessionResponse = z.infer<typeof createSessionResponseSchema>;
export type SubmitScoreResponse = z.infer<typeof submitScoreResponseSchema>;

export interface SubmitScorePayload {
  sessionId: string;
  score: number;
  stats?: Record<string, number>;
}

export interface SubmitRoundPayload {
  sessionId: string;
  roundNumber: number;
  kills: number;
  durationMs: number;
  scoreAtEnd: number;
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
async function fetchApi<T>(
  url: string,
  schema: z.ZodType<T>,
  options: RequestInit = {}
): Promise<T | null> {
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

export class ApiService {
  static async createSession(): Promise<CreateSessionResponse | null> {
    return fetchApi("/api/sessions", createSessionResponseSchema, {
      method: "POST",
    });
  }

  static async submitScore(
    payload: SubmitScorePayload
  ): Promise<SubmitScoreResponse | null> {
    return fetchApi("/api/scores", submitScoreResponseSchema, {
      method: "POST",
      body: JSON.stringify(payload),
    });
  }

  static async submitRound(
    payload: SubmitRoundPayload
  ): Promise<{ ok: boolean } | null> {
    return fetchApi("/api/rounds", okResponseSchema, {
      method: "POST",
      body: JSON.stringify(payload),
    });
  }

  static async getLeaderboard(
    limit?: number
  ): Promise<LeaderboardEntry[] | null> {
    const url = limit !== undefined ? `/api/leaderboard?limit=${limit}` : "/api/leaderboard";
    const response = await fetchApi(url, leaderboardResponseSchema);
    if (response === null) return null;
    return response.leaderboard;
  }
}
