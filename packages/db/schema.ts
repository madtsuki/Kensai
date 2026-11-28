import { sql } from "drizzle-orm";
import {
  boolean,
  date,
  primaryKey,
  index,
  integer,
  jsonb,
  pgTable,
  real,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import type { GameSettings } from "@kensai/settings/settings";
import type { RunLog } from "@kensai/game/shared/runLog";

export const users = pgTable(
  "users",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** Null for guests. Stored lowercase; unique case-insensitively. */
    email: text("email"),
    name: text("name"),
    /** Shown on leaderboards; guests get "Guest-XXXX". */
    displayName: text("display_name").notNull(),
    /** Null for guests until they sign up. */
    passwordHash: text("password_hash"),
    isGuest: boolean("is_guest").notNull().default(false),
    /** Set once the player proves they own the email (link, reset or OAuth). Names show on boards only after this. */
    emailVerifiedAt: timestamp("email_verified_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex("users_email_lower_idx").on(sql`lower(${table.email})`)]
);

export const RUN_MODES = ["standard", "daily"] as const;
export type RunMode = (typeof RUN_MODES)[number];
export const RUN_STATUSES = ["active", "submitted", "rejected"] as const;
export type RunStatus = (typeof RUN_STATUSES)[number];

/** The validated run log, plus the reason when a run was rejected. */
export type RunResult = RunLog & { readonly rejectionReason?: string };

/** One run: floor 1 until death or victory. Replaces the old sessions, scores and rounds tables. */
export const runs = pgTable(
  "runs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    seed: text("seed").notNull(),
    mode: text("mode").$type<RunMode>().notNull().default("standard"),
    boardDate: date("board_date"),
    heroId: text("hero_id").notNull(),
    startedAt: timestamp("started_at", { withTimezone: true }).notNull().defaultNow(),
    endedAt: timestamp("ended_at", { withTimezone: true }),
    status: text("status").$type<RunStatus>().notNull().default("active"),
    result: jsonb("result").$type<RunResult>(),
    score: integer("score").notNull().default(0),
    soulsEarned: integer("souls_earned").notNull().default(0),
    /** A rewarded ad doubled this run's souls (at most once). */
    soulsDoubled: boolean("souls_doubled").notNull().default(false),
  },
  (table) => [
    index("runs_user_id_idx").on(table.userId),
    index("runs_status_score_idx").on(table.status, table.score.desc()),
  ]
);

export interface StatsTotals {
  readonly runs: number;
  readonly kills: number;
  readonly victories: number;
  readonly bestScore: number;
  readonly deepestFloor: number;
}

/** Persistent meta progression per user. */
export const playerProfiles = pgTable("player_profiles", {
  userId: uuid("user_id")
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  souls: integer("souls").notNull().default(0),
  unlocks: jsonb("unlocks").$type<string[]>().notNull().default(sql`'[]'::jsonb`),
  statsTotals: jsonb("stats_totals").$type<StatsTotals>(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const userSettings = pgTable("user_settings", {
  userId: uuid("user_id")
    .primaryKey()
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  settings: jsonb("settings").$type<GameSettings>().notNull(),
  updatedAt: timestamp("updated_at", {
    withTimezone: true,
  })
    .notNull()
    .defaultNow(),
});

export type User = typeof users.$inferSelect;
export type NewUser = typeof users.$inferInsert;
export type Run = typeof runs.$inferSelect;
export type NewRun = typeof runs.$inferInsert;
export type PlayerProfile = typeof playerProfiles.$inferSelect;
/** Product analytics events (run_start, room_clear, death, ad_completed, ...). */
export const events = pgTable(
  "events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id").references(() => users.id, { onDelete: "set null" }),
    name: text("name").notNull(),
    props: jsonb("props").$type<Record<string, string | number | boolean>>().notNull().default(sql`'{}'::jsonb`),
    platform: text("platform").notNull().default("web"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("events_name_created_idx").on(table.name, table.createdAt), index("events_user_idx").on(table.userId)]
);

/** Token buckets for rate limiting (key = action + user or IP). */
export const rateLimits = pgTable("rate_limits", {
  key: text("key").primaryKey(),
  tokens: real("tokens").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export type UserSetting = typeof userSettings.$inferSelect;
export type NewUserSetting = typeof userSettings.$inferInsert;

export const AUTH_TOKEN_PURPOSES = ["verify-email", "reset-password"] as const;
export type AuthTokenPurpose = (typeof AUTH_TOKEN_PURPOSES)[number];

/** Single-use, expiring tokens for email links. Only the SHA-256 hash is stored. */
export const authTokens = pgTable(
  "auth_tokens",
  {
    tokenHash: text("token_hash").primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    purpose: text("purpose").$type<AuthTokenPurpose>().notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    usedAt: timestamp("used_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("auth_tokens_user_purpose_idx").on(table.userId, table.purpose)]
);

/** OAuth identities (Google, Discord) linked to a user. */
export const oauthAccounts = pgTable(
  "oauth_accounts",
  {
    provider: text("provider").notNull(),
    providerAccountId: text("provider_account_id").notNull(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.provider, table.providerAccountId] }),
    index("oauth_accounts_user_idx").on(table.userId),
  ]
);
