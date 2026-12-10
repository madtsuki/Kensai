import { sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  date,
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
import type { RecordedCheckpoint } from "@kensai/game/shared/validation/checkpoints";
import type { SuspicionReport } from "@kensai/game/shared/validation/suspicion";
import type { MedalCounts } from "@kensai/game/shared/medals";
import type { ItemRarity, ItemRoll, Loadout } from "@kensai/game/shared/loot/items";
import type { ItemSlot } from "@kensai/game/shared/loot/catalog";
import type { HeroLoadouts } from "@kensai/game/shared/loot/loadouts";

export const users = pgTable(
  "users",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /**
     * Stored lowercase; unique case-insensitively. Guests get a placeholder
     * on GUEST_EMAIL_DOMAIN (see lib/auth.ts), never shown or exported.
     */
    email: text("email").notNull(),
    /** Better Auth's `name` field. Shown on leaderboards; guests get "Guest-XXXX". */
    displayName: text("display_name").notNull(),
    /** Better Auth's `isAnonymous` field (anonymous plugin). */
    isGuest: boolean("is_guest").notNull().default(false),
    /** Better Auth's field: what madtsuki says about the email. Nothing in Kensai depends on it. */
    emailVerified: boolean("email_verified").notNull().default(false),
    /** Hidden from everyone else's leaderboards (lib/shadowban.ts). The player is never told. */
    shadowbanned: boolean("shadowbanned").notNull().default(false),
    /** Opens the admin pages (lib/admin.ts) for accounts (not guests). Set with `pnpm admin:grant` or by hand in SQL. */
    isAdmin: boolean("is_admin").notNull().default(false),
    image: text("image"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex("users_email_lower_idx").on(sql`lower(${table.email})`)]
);

/** Better Auth sessions. Deleting a row signs that device out. */
export const sessions = pgTable(
  "sessions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    token: text("token").notNull().unique(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("sessions_user_idx").on(table.userId)]
);

/**
 * Better Auth accounts: the sign-in method of a user. `providerId` is "madtsuki" and `accountId`
 * the madtsuki user id (`sub`), for the redirect and the device sign-in alike. Rows from removed
 * methods ("credential", "google", "discord") no longer sign anyone in.
 */
export const accounts = pgTable(
  "accounts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: timestamp("access_token_expires_at", { withTimezone: true }),
    refreshTokenExpiresAt: timestamp("refresh_token_expires_at", { withTimezone: true }),
    scope: text("scope"),
    password: text("password"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("accounts_provider_account_idx").on(table.providerId, table.accountId),
    index("accounts_user_idx").on(table.userId),
  ]
);

/** Better Auth verification values (OAuth state during a madtsuki sign-in). */
export const verifications = pgTable(
  "verifications",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    identifier: text("identifier").notNull(),
    value: text("value").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("verifications_identifier_idx").on(table.identifier)]
);

/**
 * Device sign-ins with madtsuki in progress (builds hosted elsewhere, lib/madtsukiDevice.ts). The
 * game only knows the row id (`requestId`); madtsuki's device code never leaves the server.
 * Rows go once used or expired.
 */
export const madtsukiDeviceRequests = pgTable(
  "madtsuki_device_requests",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    deviceCode: text("device_code").notNull(),
    /** Seconds between polls madtsuki allows; slow_down raises it. */
    intervalSeconds: integer("interval_seconds").notNull(),
    /** No poll reaches madtsuki before this. */
    nextPollAt: timestamp("next_poll_at", { withTimezone: true }).notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("madtsuki_device_requests_expires_idx").on(table.expiresAt)]
);

/** Better Auth's rate limiter for /api/auth/* (per IP and path). Our own buckets are `rate_limits`. */
export const authRateLimits = pgTable("auth_rate_limits", {
  id: uuid("id").primaryKey().defaultRandom(),
  key: text("key").notNull().unique(),
  count: integer("count").notNull(),
  lastRequest: bigint("last_request", { mode: "number" }).notNull(),
});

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
    /** Talent path picked in hero select (content/talentRules.ts); null for runs before talent trees v2. */
    spec: text("spec"),
    /** Difficulty tier (shared/loot/tiers.ts); always 1 for daily runs. */
    tier: integer("tier").notNull().default(1),
    /** Equipped items, copied from player_items at run start; null for daily runs and older rows. */
    loadout: jsonb("loadout").$type<Loadout>(),
    /** Highest gear power (shared/loot/tiers.ts `gearPower`) the run wore once its gear changed mid-run; null if it never did. */
    peakGearPower: real("peak_gear_power"),
    startedAt: timestamp("started_at", { withTimezone: true }).notNull().defaultNow(),
    endedAt: timestamp("ended_at", { withTimezone: true }),
    status: text("status").$type<RunStatus>().notNull().default("active"),
    result: jsonb("result").$type<RunResult>(),
    score: integer("score").notNull().default(0),
    soulsEarned: integer("souls_earned").notNull().default(0),
    /** A rewarded ad doubled this run's souls (at most once). */
    soulsDoubled: boolean("souls_doubled").notNull().default(false),
    /** Room enters and clears stamped with the server clock while the run is played (validation/checkpoints.ts). */
    checkpoints: jsonb("checkpoints").$type<RecordedCheckpoint[]>().notNull().default([]),
    /** Behavior signals for submitted runs (validation/suspicion.ts); null for runs before they existed. */
    suspicion: jsonb("suspicion").$type<SuspicionReport>(),
    /** Suspicion score reached the flag score, or an admin flagged it: hidden from others' boards. */
    flagged: boolean("flagged").notNull().default(false),
  },
  (table) => [
    index("runs_user_id_idx").on(table.userId),
    index("runs_status_score_idx").on(table.status, table.score.desc()),
    index("runs_mode_tier_score_idx").on(table.status, table.mode, table.tier, table.score.desc()),
  ]
);

export interface StatsTotals {
  readonly runs: number;
  readonly kills: number;
  readonly victories: number;
  readonly bestScore: number;
  readonly deepestFloor: number;
  /** Fighting rooms cleared in unflagged runs: the denominator of lifetime medal rates. Missing on older rows. */
  readonly fightingRoomsCleared?: number;
  /** Every XP point earned in unflagged runs, never reset (shared/lifetimeXp.ts). Missing on older rows. */
  readonly lifetimeXp?: number;
}

/** Persistent meta progression per user. */
export const playerProfiles = pgTable("player_profiles", {
  userId: uuid("user_id")
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  souls: integer("souls").notNull().default(0),
  unlocks: jsonb("unlocks").$type<string[]>().notNull().default(sql`'[]'::jsonb`),
  statsTotals: jsonb("stats_totals").$type<StatsTotals>(),
  /** Lifetime medals from unflagged runs (checkpointed rooms only). */
  medalTotals: jsonb("medal_totals").$type<MedalCounts>().notNull().default(sql`'{}'::jsonb`),
  /** Highest difficulty tier unlocked: a victory on it unlocks the next (shared/loot/tiers.ts). */
  maxTier: integer("max_tier").notNull().default(1),
  /** Gear per hero for its next standard run (heroId -> slot -> item id), synced from the Armory and profile page; `{}` until first synced. */
  loadouts: jsonb("loadouts").$type<HeroLoadouts>().notNull().default(sql`'{}'::jsonb`),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

/**
 * Exclusive unlocks earned with medals, held until `grantAt` so a run flagged
 * after the fact (admin review, later signals) never pays out. Granted on the
 * next profile load after the hold; voided if the run or player is flagged by then.
 */
export const pendingRewards = pgTable(
  "pending_rewards",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    unlockId: text("unlock_id").notNull(),
    runId: uuid("run_id")
      .notNull()
      .references(() => runs.id, { onDelete: "cascade" }),
    grantAt: timestamp("grant_at", { withTimezone: true }).notNull(),
    /** Set once granted or voided; `voided` tells which. */
    resolvedAt: timestamp("resolved_at", { withTimezone: true }),
    voided: boolean("voided").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex("pending_rewards_user_unlock_idx").on(table.userId, table.unlockId)]
);

/**
 * Loot a player owns. Rolled on the server from the run seed for floors whose boss
 * clear is checkpointed (shared/loot/rollDrops.ts) and granted when the run is
 * submitted unflagged. (run_id, floor, drop_index) keeps a grant idempotent.
 */
export const playerItems = pgTable(
  "player_items",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    baseId: text("base_id").notNull(),
    slot: text("slot").$type<ItemSlot>().notNull(),
    rarity: text("rarity").$type<ItemRarity>().notNull(),
    itemLevel: integer("item_level").notNull(),
    quality: real("quality").notNull(),
    extras: jsonb("extras").$type<ItemRoll["extras"]>().notNull().default(sql`'[]'::jsonb`),
    runId: uuid("run_id").references(() => runs.id, { onDelete: "set null" }),
    floor: integer("floor").notNull(),
    dropIndex: integer("drop_index").notNull(),
    /** Set on a Mythic: its copy's number (the copy row is in mythic_copies). */
    mythicSerial: integer("mythic_serial"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("player_items_user_id_idx").on(table.userId),
    uniqueIndex("player_items_run_drop_idx").on(table.runId, table.floor, table.dropIndex),
  ]
);

export const MYTHIC_COPY_STATUSES = ["available", "reserved", "held", "owned"] as const;
export type MythicCopyStatus = (typeof MYTHIC_COPY_STATUSES)[number];

/**
 * Every copy of every Mythic, numbered 1..supply (apps/website/lib/mythics.ts).
 * A copy is available, reserved for a run that found it (until reserved_until),
 * held after the run banked it (until grant_at, so a flag can still void it) or
 * owned (player_item_id). A copy whose user is gone counts as available.
 */
export const mythicCopies = pgTable(
  "mythic_copies",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    mythicId: text("mythic_id").notNull(),
    serial: integer("serial").notNull(),
    status: text("status").$type<MythicCopyStatus>().notNull().default("available"),
    userId: uuid("user_id").references(() => users.id, { onDelete: "set null" }),
    runId: uuid("run_id").references(() => runs.id, { onDelete: "set null" }),
    floor: integer("floor"),
    /** The drop that found it: room, wave and slot (shared/loot/rollDrops.ts `dropKey`). */
    dropKey: text("drop_key"),
    /** The rolled item (item level, quality) while reserved or held. */
    item: jsonb("item").$type<ItemRoll>(),
    /** Index among the floor's banked drops, for the player_items row. */
    dropIndex: integer("drop_index"),
    reservedUntil: timestamp("reserved_until", { withTimezone: true }),
    grantAt: timestamp("grant_at", { withTimezone: true }),
    playerItemId: uuid("player_item_id").references(() => playerItems.id, { onDelete: "set null" }),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("mythic_copies_serial_idx").on(table.mythicId, table.serial),
    uniqueIndex("mythic_copies_drop_idx").on(table.runId, table.floor, table.dropKey),
    index("mythic_copies_user_idx").on(table.userId),
  ]
);

export const MYTHIC_EVENT_KINDS = ["found", "granted", "voided", "released", "salvaged", "revoked"] as const;
export type MythicEventKind = (typeof MYTHIC_EVENT_KINDS)[number];

/** What happened to each Mythic copy, in order: its provenance (and the "found" feed). */
export const mythicEvents = pgTable(
  "mythic_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    mythicId: text("mythic_id").notNull(),
    serial: integer("serial").notNull(),
    kind: text("kind").$type<MythicEventKind>().notNull(),
    userId: uuid("user_id").references(() => users.id, { onDelete: "set null" }),
    runId: uuid("run_id").references(() => runs.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("mythic_events_created_idx").on(table.createdAt),
    index("mythic_events_copy_idx").on(table.mythicId, table.serial),
  ]
);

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
export type PendingReward = typeof pendingRewards.$inferSelect;
export type PlayerItem = typeof playerItems.$inferSelect;
export type MythicCopyRow = typeof mythicCopies.$inferSelect;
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
