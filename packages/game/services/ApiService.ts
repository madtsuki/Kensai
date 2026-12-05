import { z } from "zod";
import type { RunLog } from "../shared/runLog";
import { medalCountsSchema } from "../shared/medals";
import { EMPTY_LOADOUT, itemInstanceSchema, itemRollSchema, loadoutSchema, type Loadout } from "../shared/loot/items";
import type { ItemSlot } from "../shared/loot/catalog";
import { roomDropSchema } from "../shared/loot/rollDrops";
import type { RunEquipRequest } from "../shared/loot/runGear";
import { codexResponseSchema, type CodexResponse } from "../shared/loot/codex";
import { heroLoadoutsSchema, loadoutsResponseSchema, type HeroLoadouts } from "../shared/loot/loadouts";
import type { CheckpointRequest } from "../shared/validation/checkpoints";
import type { CheckpointReply } from "../state/CheckpointQueue";
import { apiFetch, clearAuthToken, readAuthToken, storeAuthToken } from "@kensai/api-client/apiFetch";

const leaderboardEntrySchema = z.object({
  rank: z.number(),
  score: z.number(),
  username: z.string(),
  heroId: z.string(),
  createdAt: z.string(),
  /** The run used a rewarded revive; shown with a marker on boards. */
  revived: z.boolean().default(false),
  /** Mythics the player owns; boards show a badge. */
  mythics: z.number().int().min(0).default(0),
});
const salvageResponseSchema = z.object({ souls: z.number() });
const runEquipResponseSchema = z.object({ loadout: loadoutSchema });
const doubleSoulsResponseSchema = z.object({ souls: z.number(), bonus: z.number() });
const eventsResponseSchema = z.object({ ok: z.boolean() });

const startRunResponseSchema = z.object({
  runId: z.string(),
  /** Seed for the client's random streams. */
  seed: z.string(),
  /** Floor 1's seed; later floors arrive with the boss-clear checkpoint. */
  floorSeed: z.string(),
  mode: z.string(),
  boardDate: z.string().nullable(),
  /** Difficulty tier the server accepted (always 1 for daily runs). */
  tier: z.number().int().default(1),
  /** The equipped items as the server copied them onto the run. */
  loadout: loadoutSchema.default(EMPTY_LOADOUT),
});
const checkpointResponseSchema = z.object({
  ok: z.boolean(),
  nextFloorSeed: z.string().optional(),
  /** A boss clear on a standard run: the floor's banked drops (granted when the run is submitted). */
  floorDrops: z.array(itemRollSchema).optional(),
  /** A room enter on a standard run: which of the room's enemies carry an item. */
  roomDrops: z.array(roomDropSchema).max(200).optional(),
});
const completeRunResponseSchema = z.object({
  rank: z.number(),
  score: z.number(),
  soulsEarned: z.number(),
  souls: z.number(),
  /** Items granted for the banked floors. */
  drops: z.array(itemInstanceSchema).default([]),
  /** Mythics the run banked: the player's after the hold (BALANCE.loot.mythicHoldHours). */
  mythicsOnHold: z.array(itemRollSchema).default([]),
  /** Souls from drops over the inventory cap. */
  salvageSouls: z.number().default(0),
  maxTier: z.number().int().optional(),
});
const leaderboardResponseSchema = z.object({ leaderboard: z.array(leaderboardEntrySchema) });

export type RunMode = "standard" | "daily";

/** Tier and equipped item ids for a standard run; the server checks both. */
export interface RunStartOptions {
  readonly tier: number;
  readonly loadout: Readonly<Record<ItemSlot, string | null>>;
  /** Talent path picked in hero select (content/talentRules.ts); the server falls back to the first path. */
  readonly spec?: string;
}

export const DEFAULT_RUN_START: RunStartOptions = {
  tier: 1,
  loadout: { weapon: null, helmet: null, chest: null, gloves: null, boots: null, relic: null },
};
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
    lifetimeXp: z.number().default(0),
  }),
  medalTotals: medalCountsSchema.default({}),
  pendingRewards: z.array(z.object({ unlockId: z.string(), grantAt: z.string() })).default([]),
  items: z.array(itemInstanceSchema).default([]),
  /** Mythics found and banked, on hold until `grantAt` (then they join `items`). */
  mythicsOnHold: z.array(z.object({ item: itemRollSchema, grantAt: z.string() })).default([]),
  maxTier: z.number().int().default(1),
  /** Gear per hero for its next standard run; empty until this account first syncs a device's choices. */
  loadouts: heroLoadoutsSchema.default({}),
});
const profileResponseSchema = z.object({ profile: profileSchema });

/** One row of GET /api/runs; `result` is the stored run log (null while the run is active). */
const runHistoryRowSchema = z.object({
  id: z.string(),
  heroId: z.string(),
  mode: z.string().default("standard"),
  tier: z.number().int().default(1),
  status: z.string(),
  score: z.number(),
  soulsEarned: z.number(),
  startedAt: z.string(),
  result: z
    .object({
      floorReached: z.number(),
      victory: z.boolean(),
      rooms: z.array(z.object({ kills: z.number() })).default([]),
    })
    .nullable(),
});
const runHistoryResponseSchema = z.object({ runs: z.array(runHistoryRowSchema) });

export interface RunHistoryEntry {
  readonly id: string;
  readonly heroId: string;
  readonly mode: string;
  readonly tier: number;
  readonly status: string;
  readonly score: number;
  readonly soulsEarned: number;
  readonly startedAt: string;
  /** Null while the run is still active. */
  readonly result: { readonly floorReached: number; readonly victory: boolean; readonly kills: number } | null;
}

/** Totals a run log's per-room kills; the stored log has no run-wide count. */
export function toRunHistoryEntry(row: z.infer<typeof runHistoryRowSchema>): RunHistoryEntry {
  const { result, ...rest } = row;
  return {
    ...rest,
    result:
      result === null
        ? null
        : { floorReached: result.floorReached, victory: result.victory, kills: result.rooms.reduce((sum, room) => sum + room.kills, 0) },
  };
}
const sessionSchema = z.object({ user: z.object({ id: z.string() }) });
const anonymousSignInSchema = z.object({ token: z.string().optional() });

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
  const response = await apiFetch(url, {
    ...options,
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
  /**
   * Make sure this client has a session it can send as a bearer token
   * (portal builds, where cookies may be blocked): reuse the stored token if
   * the server still accepts it, otherwise sign in as a new guest.
   * Returns false when the API is unreachable (the game then plays offline).
   */
  static async ensureGuestSession(): Promise<boolean> {
    try {
      if (readAuthToken() !== null) {
        const current = await apiFetch("/api/auth/get-session");
        // A failed check (cold database, rate limit) says nothing about the token: keep it and play offline,
        // since a new guest would replace the player's session for good.
        if (!current.ok) return false;
        const body: unknown = await current.json();
        if (sessionSchema.safeParse(body).success) return true;
        clearAuthToken();
      }
      const response = await apiFetch("/api/auth/sign-in/anonymous", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{}",
      });
      if (!response.ok) return false;
      const body: unknown = await response.json().catch(() => null);
      const parsed = anonymousSignInSchema.safeParse(body);
      // apiFetch stored the set-auth-token header; fall back to the token in the body.
      if (readAuthToken() === null && parsed.success && parsed.data.token) storeAuthToken(parsed.data.token);
      return readAuthToken() !== null;
    } catch {
      return false;
    }
  }

  static async startRun(heroId: string, mode: RunMode = "standard", options: RunStartOptions = DEFAULT_RUN_START): Promise<StartRunResponse | null> {
    return fetchApi("/api/runs", startRunResponseSchema, {
      method: "POST",
      body: JSON.stringify({ heroId, mode, tier: options.tier, loadout: options.loadout, spec: options.spec }),
    });
  }

  /**
   * Report a room enter or clear; the server stamps the time. A boss clear
   * returns the next floor's seed. A 4xx other than 429 means the server
   * will never accept this checkpoint (e.g. the run was rejected): `refused`.
   */
  static async sendCheckpoint(runId: string, checkpoint: CheckpointRequest): Promise<CheckpointReply | null> {
    try {
      return await fetchApi(`/api/runs/${encodeURIComponent(runId)}/checkpoint`, checkpointResponseSchema, {
        method: "POST",
        body: JSON.stringify(checkpoint),
      });
    } catch (error) {
      if (error instanceof ApiError && error.status >= 400 && error.status < 500 && error.status !== 429) return { refused: true };
      throw error;
    }
  }

  /** Send the run log; the server validates it against the seed and returns the official score. */
  static async completeRun(runId: string, log: RunLog): Promise<CompleteRunResponse | null> {
    return fetchApi(`/api/runs/${encodeURIComponent(runId)}/complete`, completeRunResponseSchema, {
      method: "POST",
      body: JSON.stringify({ log }),
    });
  }

  /** Change one slot of a run's gear mid-run (owned item or a banked drop); returns the run's loadout. */
  static async equipRunItem(runId: string, request: RunEquipRequest): Promise<Loadout | null> {
    const response = await fetchApi(`/api/runs/${encodeURIComponent(runId)}/equip`, runEquipResponseSchema, {
      method: "POST",
      body: JSON.stringify(request),
    });
    return response?.loadout ?? null;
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

  /** Turn an owned item into souls; returns the souls gained and the updated profile. */
  static async salvageItem(itemId: string): Promise<{ readonly souls: number; readonly profile: Profile } | null> {
    return fetchApi("/api/profile/salvage", salvageResponseSchema.extend({ profile: profileSchema }), {
      method: "POST",
      body: JSON.stringify({ itemId }),
    });
  }

  /** Change one slot of a hero's saved gear; returns every hero's loadout as the server keeps it. */
  static async saveLoadoutSlot(heroId: string, slot: ItemSlot, itemId: string | null): Promise<HeroLoadouts | null> {
    const response = await fetchApi("/api/profile/loadout", loadoutsResponseSchema, {
      method: "PATCH",
      body: JSON.stringify({ heroId, slot, itemId }),
    });
    return response?.loadouts ?? null;
  }

  /** Fill an empty server copy with this device's loadouts; returns the server's copy (the existing one when it was filled). */
  static async seedLoadouts(loadouts: HeroLoadouts): Promise<HeroLoadouts | null> {
    const response = await fetchApi("/api/profile/loadout", loadoutsResponseSchema, {
      method: "PUT",
      body: JSON.stringify({ loadouts }),
    });
    return response?.loadouts ?? null;
  }

  static async purchaseUnlock(unlockId: string): Promise<Profile | null> {
    const response = await fetchApi("/api/profile/unlock", profileResponseSchema, {
      method: "POST",
      body: JSON.stringify({ unlockId }),
    });
    return response?.profile ?? null;
  }

  /** Mythic supply, holders and the latest finds (public). */
  static async getCodex(): Promise<CodexResponse | null> {
    return fetchApi("/api/codex", codexResponseSchema);
  }

  /** The signed-in player's last 25 runs, newest first. */
  static async getRunHistory(): Promise<RunHistoryEntry[] | null> {
    const response = await fetchApi("/api/runs", runHistoryResponseSchema);
    return response === null ? null : response.runs.map(toRunHistoryEntry);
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
    options: { readonly board?: LeaderboardBoard; readonly mode?: RunMode; readonly tier?: number; readonly limit?: number } = {}
  ): Promise<LeaderboardEntry[] | null> {
    const query = new URLSearchParams({
      board: options.board ?? "alltime",
      mode: options.mode ?? "standard",
      tier: String(options.tier ?? 1),
      limit: String(options.limit ?? 10),
    });
    const response = await fetchApi(`/api/leaderboard?${query.toString()}`, leaderboardResponseSchema);
    if (response === null) return null;
    return response.leaderboard;
  }
}
