"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getDb } from "@kensai/db";
import { runs, users } from "@kensai/db/schema";
import { currentAdmin } from "@/lib/admin";

const toggleSchema = z.object({ id: z.uuid(), value: z.enum(["true", "false"]) });

function readToggle(formData: FormData): { id: string; value: boolean } | null {
  const parsed = toggleSchema.safeParse({ id: formData.get("id"), value: formData.get("value") });
  return parsed.success ? { id: parsed.data.id, value: parsed.data.value === "true" } : null;
}

/** Flag or unflag one run (hidden from others' boards while flagged). */
export async function setRunFlagged(formData: FormData): Promise<void> {
  if ((await currentAdmin()) === null) return;
  const toggle = readToggle(formData);
  if (toggle === null) return;
  await getDb().update(runs).set({ flagged: toggle.value }).where(eq(runs.id, toggle.id));
  revalidatePath("/admin/flags");
}

/** Shadowban or unban a player (all their runs hidden from others' boards). */
export async function setShadowbanned(formData: FormData): Promise<void> {
  if ((await currentAdmin()) === null) return;
  const toggle = readToggle(formData);
  if (toggle === null) return;
  await getDb().update(users).set({ shadowbanned: toggle.value }).where(eq(users.id, toggle.id));
  revalidatePath("/admin/flags");
}
