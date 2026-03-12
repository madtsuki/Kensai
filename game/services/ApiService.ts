export interface LeaderboardEntry {
  rank: number;
  score: number;
  username: string;
  createdAt: string;
}

export interface CreateSessionResponse {
  sessionId: string;
}

export interface SubmitScoreResponse {
  rank: number;
}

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

async function fetchApi<T>(
  url: string,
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

  // 401 = unauthorized; 404 = NextAuth middleware redirects unauthenticated API requests
  if (response.status === 401 || response.status === 404) {
    return null;
  }

  if (!response.ok) {
    throw new Error(`API error: ${response.status} ${response.statusText}`);
  }

  // JSON.parse returns unknown; API responses are trusted per endpoint contract
  // eslint-disable-next-line @typescript-eslint/consistent-type-assertions
  return response.json() as Promise<T>;
}

export class ApiService {
  static async createSession(): Promise<CreateSessionResponse | null> {
    return fetchApi<CreateSessionResponse>("/api/sessions", {
      method: "POST",
    });
  }

  static async submitScore(
    payload: SubmitScorePayload
  ): Promise<SubmitScoreResponse | null> {
    return fetchApi<SubmitScoreResponse>("/api/scores", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  }

  static async submitRound(
    payload: SubmitRoundPayload
  ): Promise<{ ok: boolean } | null> {
    return fetchApi<{ ok: boolean }>("/api/rounds", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  }

  static async getLeaderboard(
    limit?: number
  ): Promise<LeaderboardEntry[] | null> {
    const url = limit != null ? `/api/leaderboard?limit=${limit}` : "/api/leaderboard";
    const response = await fetchApi<{ leaderboard: LeaderboardEntry[] }>(url);
    if (response === null) return null;
    return response.leaderboard;
  }
}
