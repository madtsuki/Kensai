/** Item rarities below Mythic (Mythics are their own rarity, see catalog.ts). */
export const RARITIES = ["common", "rare", "epic", "legendary"] as const;
export type Rarity = (typeof RARITIES)[number];
