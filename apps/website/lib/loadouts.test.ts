import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { getDb, type Database } from "@kensai/db";
import { playerItems, playerProfiles, users } from "@kensai/db/schema";
import { EMPTY_EQUIPPED } from "@kensai/game/shared/loot/loadouts";
import { loadLoadouts, saveLoadoutSlot, seedLoadouts } from "./loadouts";
import { salvageItem } from "./loot";

/**
 * Against a real database: TEST_DATABASE_URL must point at a migrated, disposable
 * Postgres (see mythics.test.ts). Skipped otherwise.
 */
const testUrl = process.env.TEST_DATABASE_URL;

describe.skipIf(testUrl === undefined)("Hero loadouts (database)", () => {
  let db: Database;
  const players: string[] = [];

  async function playerWithItems(): Promise<{ userId: string; weaponId: string; helmetId: string }> {
    const userId = randomUUID();
    await db.insert(users).values({ id: userId, email: `${userId}@test.invalid`, displayName: `L${players.length}` });
    players.push(userId);
    const [weapon, helmet] = await db
      .insert(playerItems)
      .values([
        { userId, baseId: "katana", slot: "weapon", rarity: "rare", itemLevel: 50, quality: 0.5, floor: 1, dropIndex: 0 },
        { userId, baseId: "iron_helm", slot: "helmet", rarity: "common", itemLevel: 50, quality: 0.5, floor: 1, dropIndex: 1 },
      ])
      .returning({ id: playerItems.id });
    if (weapon === undefined || helmet === undefined) throw new Error("Items not created");
    return { userId, weaponId: weapon.id, helmetId: helmet.id };
  }

  beforeAll(() => {
    process.env.DATABASE_URL = testUrl;
    db = getDb();
  });

  afterAll(async () => {
    for (const id of players) await db.delete(users).where(eq(users.id, id));
  });

  it("changes one slot at a time, even from two requests at once", async () => {
    const { userId, weaponId, helmetId } = await playerWithItems();
    await Promise.all([
      saveLoadoutSlot(db, userId, { heroId: "Hero", slot: "weapon", itemId: weaponId }),
      saveLoadoutSlot(db, userId, { heroId: "Hero", slot: "helmet", itemId: helmetId }),
      saveLoadoutSlot(db, userId, { heroId: "NinjaDark", slot: "weapon", itemId: weaponId }),
    ]);
    expect(await loadLoadouts(db, userId)).toEqual({
      Hero: { ...EMPTY_EQUIPPED, weapon: weaponId, helmet: helmetId },
      NinjaDark: { ...EMPTY_EQUIPPED, weapon: weaponId },
    });

    const cleared = await saveLoadoutSlot(db, userId, { heroId: "Hero", slot: "weapon", itemId: null });
    expect(cleared.ok && cleared.loadouts.Hero?.weapon).toBeNull();
  });

  it("refuses items the player doesn't own or that fit another slot", async () => {
    const { userId, helmetId } = await playerWithItems();
    expect(await saveLoadoutSlot(db, userId, { heroId: "Hero", slot: "weapon", itemId: randomUUID() })).toEqual({ ok: false, reason: "Item not found" });
    const wrongSlot = await saveLoadoutSlot(db, userId, { heroId: "Hero", slot: "weapon", itemId: helmetId });
    expect(wrongSlot.ok).toBe(false);
    expect(await loadLoadouts(db, userId)).toEqual({});
  });

  it("fills an empty copy once; a later device takes the stored one", async () => {
    const { userId, weaponId, helmetId } = await playerWithItems();
    const first = await seedLoadouts(db, userId, { NinjaDark: { ...EMPTY_EQUIPPED, weapon: weaponId, boots: randomUUID() } });
    expect(first).toEqual({ NinjaDark: { ...EMPTY_EQUIPPED, weapon: weaponId } });
    const second = await seedLoadouts(db, userId, { Hero: { ...EMPTY_EQUIPPED, helmet: helmetId } });
    expect(second).toEqual(first);
  });

  it("drops a salvaged item from every hero's loadout", async () => {
    const { userId, weaponId } = await playerWithItems();
    await saveLoadoutSlot(db, userId, { heroId: "Hero", slot: "weapon", itemId: weaponId });
    await saveLoadoutSlot(db, userId, { heroId: "NinjaDark", slot: "weapon", itemId: weaponId });
    await db.insert(playerProfiles).values({ userId }).onConflictDoNothing();
    await salvageItem(db, userId, weaponId);
    expect(await loadLoadouts(db, userId)).toEqual({ Hero: { ...EMPTY_EQUIPPED }, NinjaDark: { ...EMPTY_EQUIPPED } });
  });
});
