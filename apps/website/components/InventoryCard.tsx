"use client";

import { useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { ApiService, type Profile } from "@kensai/game/services/ApiService";
import { MetaState } from "@kensai/game/state/MetaState";
import { LOOT_STYLE } from "@kensai/game/config/ui";
import { BALANCE } from "@kensai/game/content/balance";
import { getItemBase, ITEM_SLOTS, type ItemSlot } from "@kensai/game/shared/loot/catalog";
import { describeItem, itemName, salvageValue, type ItemInstance } from "@kensai/game/shared/loot/items";

const SLOT_TITLES: Readonly<Record<ItemSlot, string>> = { weapon: "Weapons", relic: "Relics" };

interface InventoryCardProps {
  readonly profile: Profile;
  readonly onProfile: (profile: Profile) => void;
}

/**
 * Loot the player owns: equip a weapon and a relic for the next standard run
 * (stored on this device, sent with the run start) or salvage items for souls.
 */
export function InventoryCard({ profile, onProfile }: InventoryCardProps) {
  const [equipped, setEquipped] = useState(() => MetaState.get().getEquipped());
  const [confirming, setConfirming] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const toggleEquip = (item: ItemInstance) => {
    const meta = MetaState.get();
    meta.equip(item.slot, equipped[item.slot] === item.id ? null : item.id);
    setEquipped(meta.getEquipped());
  };

  const salvage = async (item: ItemInstance) => {
    if (confirming !== item.id) {
      setConfirming(item.id);
      return;
    }
    setConfirming(null);
    setError(null);
    try {
      const result = await ApiService.salvageItem(item.id);
      if (result === null) return;
      MetaState.get().applyServerProfile(result.profile);
      setEquipped(MetaState.get().getEquipped());
      onProfile(result.profile);
    } catch {
      setError("Could not salvage that item.");
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Inventory</CardTitle>
        <CardDescription>
          Loot from standard runs: each floor&apos;s drops are yours once you clear its boss. Higher tiers drop higher item levels. Daily runs
          are gear-free. {profile.items.length}/{BALANCE.loot.inventoryCap} items · tier {profile.maxTier} unlocked.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        {error && <p className="text-sm text-destructive">{error}</p>}
        {profile.items.length === 0 && <p className="text-sm text-muted-foreground">No loot yet. Clear a floor&apos;s boss on a standard run.</p>}
        {ITEM_SLOTS.map((slot) => {
          const items = profile.items.filter((item) => item.slot === slot).sort((first, second) => second.itemLevel - first.itemLevel);
          if (items.length === 0) return null;
          return (
            <section key={slot} className="space-y-2">
              <h3 className="text-sm font-semibold text-muted-foreground">{SLOT_TITLES[slot]}</h3>
              {items.map((item) => {
                const isEquipped = equipped[slot] === item.id;
                const base = getItemBase(item.baseId);
                return (
                  <div key={item.id} className="flex items-center justify-between gap-4 rounded-md border border-border p-3">
                    <div className="flex items-center gap-3">
                      {base !== undefined && (
                        // eslint-disable-next-line @next/next/no-img-element -- tiny pixel-art sprite from /assets
                        <img src={`/assets/${base.icon}`} alt="" width={24} height={24} className="pixelated size-6 shrink-0 object-contain" />
                      )}
                      <div>
                        <p className="font-medium" style={{ color: LOOT_STYLE.rarityTextColors[item.rarity] }}>
                          {itemName(item)} <span className="text-xs text-muted-foreground">ilvl {item.itemLevel}</span>
                        </p>
                        <p className="text-xs text-muted-foreground">{describeItem(item).join(" · ")}</p>
                      </div>
                    </div>
                    <div className="flex shrink-0 gap-2">
                      <Button size="sm" variant={isEquipped ? "default" : "outline"} onClick={() => toggleEquip(item)}>
                        {isEquipped ? "Equipped" : "Equip"}
                      </Button>
                      <Button size="sm" variant="ghost" disabled={isEquipped} onClick={() => void salvage(item)}>
                        {confirming === item.id ? `Confirm +${salvageValue(item)} souls` : "Salvage"}
                      </Button>
                    </div>
                  </div>
                );
              })}
            </section>
          );
        })}
      </CardContent>
    </Card>
  );
}
