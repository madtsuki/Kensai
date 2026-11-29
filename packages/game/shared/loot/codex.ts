import { z } from "zod";
import { MYTHIC_BASES, UNIQUE_BASES, type ItemBase, type ItemSlot } from "./catalog";
import { uniqueSourceText } from "./dropTable";
import { describeItem, type ItemRarity } from "./items";

/**
 * The item codex: every named item (uniques and Mythics), where it drops and
 * what it does; for Mythics, how many copies are claimed and who holds them.
 * The static part comes from the catalog; the server adds supply and holders
 * (`GET /api/codex`). Shown in the Armory (Codex tab) and on /kensai/items.
 */
export interface CodexEntry {
  readonly id: string;
  readonly name: string;
  readonly slot: ItemSlot;
  readonly rarity: Extract<ItemRarity, "legendary" | "mythic">;
  readonly flavor: string;
  readonly source: string;
  /** Effect and stats at item level 100, average quality. */
  readonly lines: readonly string[];
  /** Copies that can exist (Mythics only). */
  readonly supply: number | null;
}

function entryFor(base: ItemBase): CodexEntry {
  const rules = base.unique;
  const rarity = rules?.supply === undefined ? "legendary" : "mythic";
  return {
    id: base.id,
    name: base.name,
    slot: base.slot,
    rarity,
    flavor: rules?.flavor ?? "",
    source: uniqueSourceText(base) ?? "",
    lines: describeItem({ baseId: base.id, slot: base.slot, rarity, itemLevel: 100, quality: 0.5, extras: [] }),
    supply: rules?.supply ?? null,
  };
}

/** Every named item: Mythics first, then uniques. */
export function codexEntries(): CodexEntry[] {
  return [...MYTHIC_BASES, ...UNIQUE_BASES].map(entryFor);
}

const nameSchema = z.string().min(1).max(64);

/** One Mythic's supply as the server reports it. */
export const mythicSupplySchema = z.object({
  id: z.string(),
  supply: z.number().int().min(0),
  claimed: z.number().int().min(0),
  holders: z.array(z.object({ serial: z.number().int().min(1), name: nameSchema })),
});
export type MythicSupply = z.infer<typeof mythicSupplySchema>;

/** A Mythic granted to a player (the "found" feed). */
export const mythicFindSchema = z.object({
  mythicId: z.string(),
  serial: z.number().int().min(1),
  supply: z.number().int().min(1),
  name: nameSchema,
  at: z.string(),
});
export type MythicFind = z.infer<typeof mythicFindSchema>;

export const codexResponseSchema = z.object({
  mythics: z.array(mythicSupplySchema).default([]),
  feed: z.array(mythicFindSchema).default([]),
});
export type CodexResponse = z.infer<typeof codexResponseSchema>;

/** "Kensai_42 found Muramasa #4 / 10". */
export function findText(find: MythicFind): string {
  const name = MYTHIC_BASES.find((base) => base.id === find.mythicId)?.name ?? find.mythicId;
  return `${find.name} found ${name} #${find.serial} / ${find.supply}`;
}

/** "7 / 10 claimed" or "All 10 claimed". */
export function claimedText(supply: MythicSupply): string {
  return supply.claimed >= supply.supply ? `All ${supply.supply} claimed` : `${supply.claimed} / ${supply.supply} claimed`;
}
