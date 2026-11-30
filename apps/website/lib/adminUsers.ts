import { sql, type SQL } from "drizzle-orm";
import { z } from "zod";
import type { Database } from "@kensai/db";

/** Player list and player detail for the admin pages (website only). */
export const USER_FILTERS = ["all", "accounts", "guests", "shadowbanned", "flagged"] as const;
export type UserFilter = (typeof USER_FILTERS)[number];

export const USER_FILTER_LABELS: Readonly<Record<UserFilter, string>> = {
  all: "All",
  accounts: "Accounts",
  guests: "Guests",
  shadowbanned: "Shadowbanned",
  flagged: "With flagged runs",
};

export const USERS_PAGE_SIZE = 50;

export function parseUserFilter(value: string | undefined): UserFilter {
  return USER_FILTERS.find((filter) => filter === value) ?? "all";
}

export function parsePage(value: string | undefined): number {
  const page = Number(value);
  return Number.isInteger(page) && page >= 1 ? page : 1;
}

/** Escape LIKE wildcards so a search for "50%" matches the text "50%". */
export function likePattern(search: string): string {
  return `%${search.replace(/[\\%_]/g, (match) => `\\${match}`)}%`;
}

const dateSchema = z.union([z.string(), z.date()]);

const userRowSchema = z.object({
  id: z.string(),
  display_name: z.string(),
  email: z.string(),
  is_guest: z.boolean(),
  email_verified: z.boolean(),
  shadowbanned: z.boolean(),
  created_at: dateSchema,
  last_seen: dateSchema.nullable(),
  runs: z.coerce.number(),
  flagged_runs: z.coerce.number(),
  best_score: z.coerce.number().nullable(),
  souls: z.coerce.number().nullable(),
  max_tier: z.coerce.number().nullable(),
  items: z.coerce.number(),
});

export type AdminUserRow = z.infer<typeof userRowSchema>;

function filterClause(filter: UserFilter): SQL {
  switch (filter) {
    case "all":
      return sql`TRUE`;
    case "accounts":
      return sql`NOT u.is_guest`;
    case "guests":
      return sql`u.is_guest`;
    case "shadowbanned":
      return sql`u.shadowbanned`;
    case "flagged":
      return sql`EXISTS (SELECT 1 FROM runs fr WHERE fr.user_id = u.id AND fr.flagged)`;
    default: {
      const exhaustiveCheck: never = filter;
      throw new Error(`Unhandled filter: ${String(exhaustiveCheck)}`);
    }
  }
}

export interface UserListQuery {
  readonly search: string;
  readonly filter: UserFilter;
  readonly page: number;
}

export interface UserList {
  readonly rows: readonly AdminUserRow[];
  readonly total: number;
}

/** One page of players matching a name, email or id search and a filter, newest first. */
export async function loadAdminUsers(db: Database, query: UserListQuery): Promise<UserList> {
  const search = query.search.trim();
  const searchClause =
    search === "" ? sql`TRUE` : sql`(u.display_name ILIKE ${likePattern(search)} OR u.email ILIKE ${likePattern(search)} OR u.id::text = ${search})`;
  const where = sql`${filterClause(query.filter)} AND ${searchClause}`;
  const totalResult = await db.execute(sql`SELECT count(*) AS total FROM users u WHERE ${where}`);
  const total = z.object({ total: z.coerce.number() }).parse([...totalResult][0]).total;
  const result = await db.execute(sql`
    SELECT u.id, u.display_name, u.email, u.is_guest, u.email_verified, u.shadowbanned, u.created_at,
      (SELECT max(s.updated_at) FROM sessions s WHERE s.user_id = u.id) AS last_seen,
      (SELECT count(*) FROM runs r WHERE r.user_id = u.id) AS runs,
      (SELECT count(*) FROM runs r WHERE r.user_id = u.id AND r.flagged) AS flagged_runs,
      (SELECT max(r.score) FROM runs r WHERE r.user_id = u.id AND r.status = 'submitted') AS best_score,
      p.souls, p.max_tier,
      (SELECT count(*) FROM player_items i WHERE i.user_id = u.id) AS items
    FROM users u LEFT JOIN player_profiles p ON p.user_id = u.id
    WHERE ${where}
    ORDER BY u.created_at DESC
    LIMIT ${USERS_PAGE_SIZE} OFFSET ${(query.page - 1) * USERS_PAGE_SIZE}`);
  return { rows: z.array(userRowSchema).parse([...result]), total };
}

const runRowSchema = z.object({
  id: z.string(),
  hero_id: z.string(),
  mode: z.string(),
  tier: z.coerce.number(),
  status: z.string(),
  flagged: z.boolean(),
  score: z.coerce.number(),
  souls_earned: z.coerce.number(),
  floor_reached: z.coerce.number().nullable(),
  victory: z.boolean().nullable(),
  suspicion_score: z.coerce.number().nullable(),
  signals: z.array(z.string()).nullable(),
  started_at: dateSchema,
  ended_at: dateSchema.nullable(),
});

const itemRowSchema = z.object({
  id: z.string(),
  base_id: z.string(),
  slot: z.string(),
  rarity: z.string(),
  item_level: z.coerce.number(),
  mythic_serial: z.coerce.number().nullable(),
  floor: z.coerce.number(),
  created_at: dateSchema,
});

const detailSchema = userRowSchema.extend({
  unlocks: z.array(z.string()).catch([]),
  sign_in_methods: z.array(z.string()).nullable(),
  sessions: z.coerce.number(),
});

export interface AdminUserDetail {
  readonly user: z.infer<typeof detailSchema>;
  readonly runs: ReadonlyArray<z.infer<typeof runRowSchema>>;
  readonly items: ReadonlyArray<z.infer<typeof itemRowSchema>>;
}

const RUN_LIMIT = 50;

/** One player: account, profile, latest runs and owned items. Null when the id is unknown. */
export async function loadAdminUser(db: Database, userId: string): Promise<AdminUserDetail | null> {
  if (!z.uuid().safeParse(userId).success) return null;
  const userResult = await db.execute(sql`
    SELECT u.id, u.display_name, u.email, u.is_guest, u.email_verified, u.shadowbanned, u.created_at,
      (SELECT max(s.updated_at) FROM sessions s WHERE s.user_id = u.id) AS last_seen,
      (SELECT count(*) FROM sessions s WHERE s.user_id = u.id AND s.expires_at > now()) AS sessions,
      (SELECT count(*) FROM runs r WHERE r.user_id = u.id) AS runs,
      (SELECT count(*) FROM runs r WHERE r.user_id = u.id AND r.flagged) AS flagged_runs,
      (SELECT max(r.score) FROM runs r WHERE r.user_id = u.id AND r.status = 'submitted') AS best_score,
      p.souls, p.max_tier, COALESCE(p.unlocks, '[]'::jsonb) AS unlocks,
      ARRAY(SELECT a.provider_id FROM accounts a WHERE a.user_id = u.id ORDER BY a.provider_id) AS sign_in_methods,
      (SELECT count(*) FROM player_items i WHERE i.user_id = u.id) AS items
    FROM users u LEFT JOIN player_profiles p ON p.user_id = u.id
    WHERE u.id = ${userId}`);
  const [userRow] = [...userResult];
  if (userRow === undefined) return null;
  const runsResult = await db.execute(sql`
    SELECT r.id, r.hero_id, r.mode, r.tier, r.status, r.flagged, r.score, r.souls_earned,
      (r.result->>'floorReached')::int AS floor_reached,
      (r.result->>'victory')::boolean AS victory,
      (r.suspicion->>'score')::int AS suspicion_score,
      ARRAY(SELECT jsonb_array_elements_text(COALESCE(r.suspicion->'flags', '[]'::jsonb))) AS signals,
      r.started_at, r.ended_at
    FROM runs r WHERE r.user_id = ${userId}
    ORDER BY r.started_at DESC LIMIT ${RUN_LIMIT}`);
  const itemsResult = await db.execute(sql`
    SELECT i.id, i.base_id, i.slot, i.rarity, i.item_level, i.mythic_serial, i.floor, i.created_at
    FROM player_items i WHERE i.user_id = ${userId}
    ORDER BY i.created_at DESC`);
  return {
    user: detailSchema.parse(userRow),
    runs: z.array(runRowSchema).parse([...runsResult]),
    items: z.array(itemRowSchema).parse([...itemsResult]),
  };
}

/** "2026-11-29 14:05" (UTC), or "–" when missing. */
export function formatAdminTime(value: string | Date | null): string {
  if (value === null) return "–";
  return new Date(value).toISOString().slice(0, 16).replace("T", " ");
}
