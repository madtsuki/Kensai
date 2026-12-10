import { randomUUID } from "node:crypto";
import { like } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { getDb, type Database } from "@kensai/db";
import { runs, users } from "@kensai/db/schema";

vi.mock("@/lib/profiles", () => ({ currentUser: async () => null }));

/**
 * Names on the boards, against a real database: TEST_DATABASE_URL must point at a migrated,
 * disposable Postgres (see mythics.test.ts). Skipped otherwise.
 */
const testUrl = process.env.TEST_DATABASE_URL;
const EMAIL_DOMAIN = "board-test.invalid";

describe.skipIf(testUrl === undefined)("leaderboard names (database)", () => {
  let db: Database;
  const boardDate = "2026-12-01";

  beforeAll(() => {
    process.env.DATABASE_URL = testUrl;
    db = getDb();
  });

  afterAll(async () => {
    await db.delete(users).where(like(users.email, `%@${EMAIL_DOMAIN}`));
  });

  async function playerWithRun(fields: { displayName: string; isGuest?: boolean; emailVerified?: boolean; shadowbanned?: boolean }, score: number) {
    const id = randomUUID();
    await db.insert(users).values({ id, email: `${id}@${EMAIL_DOMAIN}`, ...fields });
    await db.insert(runs).values({ userId: id, seed: "s", heroId: "Hero", mode: "daily", status: "submitted", score, boardDate, endedAt: new Date() });
  }

  it("shows a madtsuki account's name whether or not madtsuki verified its email, and hides shadowbanned players", async () => {
    await playerWithRun({ displayName: "Unverified Ronin", emailVerified: false }, 900_001);
    await playerWithRun({ displayName: "Guest-ABCD", isGuest: true }, 900_000);
    await playerWithRun({ displayName: "Hidden One", shadowbanned: true }, 900_002);
    const { GET } = await import("./route");
    const response = await GET(new Request(`http://localhost/api/leaderboard?board=daily&mode=daily&date=${boardDate}&limit=100`));
    const body: unknown = await response.json();
    const names = JSON.stringify(body);
    expect(names).toContain("Unverified Ronin");
    expect(names).toContain("Guest-ABCD");
    expect(names).not.toContain("Hidden One");
    expect(names).not.toContain("Player-");
  }, 30_000);
});
