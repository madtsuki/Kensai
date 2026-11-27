/** Pickup kinds and their textures (Phaser-free so build tools can read them). */
export const PICKUP_KINDS = ["gold", "xp", "heart", "potion"] as const;
export type PickupKind = (typeof PICKUP_KINDS)[number];

export const PICKUP_TEXTURES: Readonly<Record<PickupKind, { readonly key: string; readonly path: string; readonly scale: number }>> = {
  gold: { key: "pickup-gold", path: "Items/Treasure/GoldCoin.png", scale: 1.6 },
  xp: { key: "pickup-xp", path: "Items/Resource/GemGreen.png", scale: 0.9 },
  heart: { key: "pickup-heart", path: "Items/Potion/Heart.png", scale: 1.4 },
  potion: { key: "pickup-potion", path: "Items/Potion/LifePot.png", scale: 1.4 },
};
