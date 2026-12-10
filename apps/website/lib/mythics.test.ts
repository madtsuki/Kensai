import { randomUUID } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { getDb, type Database } from "@kensai/db";
import { mythicCopies, mythicEvents, playerItems, runs, users } from "@kensai/db/schema";
import type { RolledFloor } from "@kensai/game/shared/loot/banked";
import type { ItemRoll } from "@kensai/game/shared/loot/items";
import { lootEligibility, planGrant, salvageItem } from "./loot";
import {
  claimedCounts,
  decideMythic,
  loadCodex,
  loadHeldMythics,
  reserveMythic,
  resolveFloors,
  revokeRunCopies,
  settleHeldMythics,
  settleRunMythics,
} from "./mythics";

const mythic: ItemRoll = { baseId: "muramasa", slot: "weapon", rarity: "mythic", itemLevel: 80, quality: 0.5, extras: [] };
const fallback: ItemRoll = { baseId: "katana", slot: "weapon", rarity: "legendary", itemLevel: 80, quality: 0.4, extras: [] };

describe("lootEligibility", () => {
  it("gives accounts everything and guests everything but Mythics", () => {
    expect(lootEligibility({ isGuest: false })).toEqual({ items: true, mythics: true });
    expect(lootEligibility({ isGuest: true })).toEqual({ items: true, mythics: false });
  });
});

describe("resolveFloors", () => {
  const floors: RolledFloor[] = [{ floor: 1, drops: [{ key: "r1_0:0:2", item: mythic, fallback }, { key: "r2_0:0:0", item: fallback }] }];

  it("uses the reserved copy, else the fallback", () => {
    const reserved = resolveFloors(floors, new Map([["1|r1_0:0:2", { serial: 3, supply: 10 }]]));
    expect(reserved[0]?.drops).toEqual([{ ...mythic, mythic: { serial: 3, supply: 10 } }, fallback]);
    expect(resolveFloors(floors, new Map())[0]?.drops).toEqual([fallback, fallback]);
  });

  it("keeps Mythics out of the inventory grant (they are held instead)", () => {
    const resolved = resolveFloors(floors, new Map([["1|r1_0:0:2", { serial: 3, supply: 10 }]]));
    const plan = planGrant(resolved, 0);
    expect(plan.keep.map((drop) => drop.dropIndex)).toEqual([1]);
  });
});

describe("decideMythic", () => {
  const now = new Date("2026-01-02T00:00:00Z");
  it("voids flagged finds and grants after the hold", () => {
    expect(decideMythic({ grantAt: new Date("2026-01-03T00:00:00Z"), runFlagged: false, shadowbanned: false }, now)).toBe("wait");
    expect(decideMythic({ grantAt: new Date("2026-01-01T00:00:00Z"), runFlagged: false, shadowbanned: false }, now)).toBe("grant");
    expect(decideMythic({ grantAt: new Date("2026-01-01T00:00:00Z"), runFlagged: true, shadowbanned: false }, now)).toBe("void");
    expect(decideMythic({ grantAt: new Date("2026-01-03T00:00:00Z"), runFlagged: false, shadowbanned: true }, now)).toBe("void");
  });
});

/**
 * Against a real database: TEST_DATABASE_URL must point at a migrated, disposable
 * Postgres (e.g. `docker run -e POSTGRES_PASSWORD=pw -p 5544:5432 postgres:17-alpine`,
 * then `DATABASE_URL=… pnpm db:migrate`). Skipped otherwise.
 */
const testUrl = process.env.TEST_DATABASE_URL;

describe.skipIf(testUrl === undefined)("Mythic supply (database)", () => {
  let db: Database;
  const players: string[] = [];

  async function player(): Promise<{ userId: string; runId: string }> {
    const userId = randomUUID();
    await db.insert(users).values({ id: userId, email: `${userId}@test.invalid`, displayName: `P${players.length}` });
    players.push(userId);
    const runId = randomUUID();
    await db.insert(runs).values({ id: runId, userId, seed: "SEED", heroId: "ninja" });
    return { userId, runId };
  }

  beforeAll(() => {
    process.env.DATABASE_URL = testUrl;
    db = getDb();
  });

  beforeEach(async () => {
    await db.delete(mythicEvents);
    // Copy rows are created once per process; put every copy back in the supply.
    await db.update(mythicCopies).set({
      status: "available",
      userId: null,
      runId: null,
      floor: null,
      dropKey: null,
      item: null,
      dropIndex: null,
      reservedUntil: null,
      grantAt: null,
      playerItemId: null,
    });
  });

  afterAll(async () => {
    for (const id of players) await db.delete(users).where(eq(users.id, id));
  });

  it("hands out each serial once, even to concurrent finds, then runs dry", async () => {
    const finders = await Promise.all(Array.from({ length: 12 }, () => player()));
    const copies = await Promise.all(
      finders.map((finder) => reserveMythic(db, { ...finder, floor: 1, dropKey: "r1_0:0:0", item: mythic }))
    );
    const serials = copies.filter((copy) => copy !== null).map((copy) => copy.serial);
    expect(serials.sort((left, right) => left - right)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(copies.filter((copy) => copy === null)).toHaveLength(2);
    expect((await claimedCounts(db)).get("muramasa")).toBe(10);
  });

  it("is idempotent for the same drop", async () => {
    const finder = await player();
    const first = await reserveMythic(db, { ...finder, floor: 1, dropKey: "r1_0:0:0", item: mythic });
    const again = await reserveMythic(db, { ...finder, floor: 1, dropKey: "r1_0:0:0", item: mythic });
    expect(again).toEqual(first);
    expect((await claimedCounts(db)).get("muramasa")).toBe(1);
  });

  it("frees an expired reservation for someone else", async () => {
    const slow = await player();
    const past = new Date(Date.now() - 10 * 60 * 60 * 1000);
    await reserveMythic(db, { ...slow, floor: 1, dropKey: "a", item: mythic, now: past });
    const others = await Promise.all(Array.from({ length: 10 }, () => player()));
    const copies = await Promise.all(others.map((other) => reserveMythic(db, { ...other, floor: 1, dropKey: "b", item: mythic })));
    expect(copies.every((copy) => copy !== null)).toBe(true);
  });

  it("holds banked copies, releases the rest, then grants after the hold", async () => {
    const finder = await player();
    const banked = await reserveMythic(db, { ...finder, floor: 1, dropKey: "boss", item: mythic });
    await reserveMythic(db, { ...finder, floor: 2, dropKey: "lost", item: mythic });
    if (banked === null) throw new Error("no copy");
    const held = await settleRunMythics(db, {
      ...finder,
      banked: [{ floor: 1, drops: [{ ...mythic, mythic: banked }] }],
      keep: true,
    });
    expect(held).toHaveLength(1);
    expect((await claimedCounts(db)).get("muramasa")).toBe(1);
    expect(await loadHeldMythics(db, finder.userId)).toHaveLength(1);

    await settleHeldMythics(db, finder.userId, new Date());
    expect(await db.select().from(playerItems).where(eq(playerItems.userId, finder.userId))).toHaveLength(0);

    const later = new Date(Date.now() + 25 * 60 * 60 * 1000);
    await settleHeldMythics(db, finder.userId, later);
    const owned = await db.select().from(playerItems).where(eq(playerItems.userId, finder.userId));
    expect(owned).toHaveLength(1);
    expect(owned[0]?.mythicSerial).toBe(banked.serial);
    const [copy] = await db.select().from(mythicCopies).where(and(eq(mythicCopies.mythicId, "muramasa"), eq(mythicCopies.serial, banked.serial)));
    expect(copy?.status).toBe("owned");

    const codex = await loadCodex(db);
    const muramasa = codex.mythics.find((entry) => entry.id === "muramasa");
    expect(muramasa?.claimed).toBe(1);
    // The holder's chosen name: accounts are madtsuki sign-ins, nothing is masked until an email is verified.
    expect(muramasa?.holders).toEqual([{ serial: banked.serial, name: expect.stringMatching(/^P\d+$/) }]);
    expect(codex.feed[0]).toMatchObject({ mythicId: "muramasa", serial: banked.serial, supply: 10 });

    // Salvage puts it back for someone else.
    const itemId = owned[0]?.id ?? "";
    expect(await salvageItem(db, finder.userId, itemId)).toBe(250);
    expect((await claimedCounts(db)).get("muramasa") ?? 0).toBe(0);
  });

  it("voids a held copy when the run is flagged, and an admin flag returns found copies", async () => {
    const cheater = await player();
    const copy = await reserveMythic(db, { ...cheater, floor: 1, dropKey: "x", item: mythic });
    if (copy === null) throw new Error("no copy");
    await settleRunMythics(db, { ...cheater, banked: [{ floor: 1, drops: [{ ...mythic, mythic: copy }] }], keep: true });
    await db.update(runs).set({ flagged: true }).where(eq(runs.id, cheater.runId));
    await settleHeldMythics(db, cheater.userId, new Date(Date.now() + 25 * 60 * 60 * 1000));
    expect(await db.select().from(playerItems).where(eq(playerItems.userId, cheater.userId))).toHaveLength(0);
    expect((await claimedCounts(db)).get("muramasa") ?? 0).toBe(0);

    const other = await player();
    await reserveMythic(db, { ...other, floor: 1, dropKey: "y", item: mythic });
    await revokeRunCopies(db, other.runId);
    expect((await claimedCounts(db)).get("muramasa") ?? 0).toBe(0);
  });

  it("frees the copies of a deleted account", async () => {
    const leaver = await player();
    await reserveMythic(db, { ...leaver, floor: 1, dropKey: "z", item: mythic });
    await db.delete(users).where(eq(users.id, leaver.userId));
    expect((await claimedCounts(db)).get("muramasa") ?? 0).toBe(0);
  });
});
