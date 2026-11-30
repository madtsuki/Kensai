"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getDb } from "@kensai/db";
import { playerItems, runs, users } from "@kensai/db/schema";
import { revokeRunCopies } from "@/lib/mythics";
import { currentAdmin } from "@/lib/admin";

const toggleSchema = z.object({ id: z.uuid(), value: z.enum(["true", "false"]) });

function readToggle(formData: FormData): { id: string; value: boolean } | null {
  const parsed = toggleSchema.safeParse({ id: formData.get("id"), value: formData.get("value") });
  return parsed.success ? { id: parsed.data.id, value: parsed.data.value === "true" } : null;
}

/**
 * Flag or unflag one run (hidden from others' boards while flagged). Flagging
 * also deletes the loot the run granted and returns its Mythics to the supply;
 * unflagging does not bring them back.
 */
export async function setRunFlagged(formData: FormData): Promise<void> {
  if ((await currentAdmin()) === null) return;
  const toggle = readToggle(formData);
  if (toggle === null) return;
  const db = getDb();
  await db.update(runs).set({ flagged: toggle.value }).where(eq(runs.id, toggle.id));
  if (toggle.value) {
    await db.delete(playerItems).where(eq(playerItems.runId, toggle.id));
    await revokeRunCopies(db, toggle.id);
  }
  revalidatePath("/admin", "layout");
}

/** Shadowban or unban a player (all their runs hidden from others' boards). */
export async function setShadowbanned(formData: FormData): Promise<void> {
  if ((await currentAdmin()) === null) return;
  const toggle = readToggle(formData);
  if (toggle === null) return;
  await getDb().update(users).set({ shadowbanned: toggle.value }).where(eq(users.id, toggle.id));
  revalidatePath("/admin", "layout");
}
