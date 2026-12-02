"use client";

import { useState, type DragEvent } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { ApiService, type Profile } from "@kensai/game/services/ApiService";
import { MetaState } from "@kensai/game/state/MetaState";
import { LOOT_STYLE, NEON } from "@kensai/game/config/ui";
import { BALANCE } from "@kensai/game/content/balance";
import { HERO_PROFILES, PLAYER_CHARACTER_ID, V1_HERO_IDS } from "@kensai/game/content/heroes";
import { isHeroUnlocked } from "@kensai/game/shared/meta";
import { getItemBase, ITEM_SLOT_LABELS, type ItemSlot } from "@kensai/game/shared/loot/catalog";
import { itemLore } from "@kensai/game/shared/loot/dropTable";
import { compareItems, describeItem, describeLoadout, isItemSlot, itemEffectLine, itemName, salvageValue, type ItemInstance } from "@kensai/game/shared/loot/items";
import {
  equippedItems,
  filterCounts,
  heldMythicLines,
  fitsSlot,
  INVENTORY_FILTER_LABELS,
  INVENTORY_FILTERS,
  INVENTORY_SORT_LABELS,
  INVENTORY_SORTS,
  inventoryView,
  paperDoll,
  type InventoryFilter,
  type InventorySort,
} from "@kensai/game/ui/armoryModel";

/** Paper-doll columns, as in the game's Armory: armor on the left, weapon, boots and relic on the right. */
const LEFT_SLOTS: readonly ItemSlot[] = ["helmet", "chest", "gloves"];
const RIGHT_SLOTS: readonly ItemSlot[] = ["weapon", "boots", "relic"];

const DRAG_TYPE = "application/x-kensai-item";

/** Where a dragged item came from or is dropped: a paper-doll slot or the bag. */
type DragPlace = ItemSlot | "bag";

interface DragPayload {
  readonly itemId: string;
  readonly from: DragPlace;
}

function parseDragPayload(raw: string): DragPayload | null {
  try {
    const value: unknown = JSON.parse(raw);
    if (typeof value !== "object" || value === null || !("itemId" in value) || !("from" in value)) return null;
    const { itemId, from } = value;
    if (typeof itemId !== "string" || typeof from !== "string") return null;
    if (from !== "bag" && !isItemSlot(from)) return null;
    return { itemId, from };
  } catch {
    return null;
  }
}

function heroFaceset(heroId: string): string | null {
  const hero = HERO_PROFILES[MetaState.get().getSkin(heroId)] ?? HERO_PROFILES[heroId];
  return hero === undefined ? null : `/assets/${hero.assetPath}/Faceset.png`;
}

function heroName(heroId: string): string {
  return HERO_PROFILES[heroId]?.displayName ?? heroId;
}

/** The selected hero when it's unlocked, else the first unlocked one (as the game's Armory picks). */
function shownHero(heroes: readonly string[]): string {
  const selected = MetaState.get().getSelectedHeroId() ?? PLAYER_CHARACTER_ID;
  return heroes.includes(selected) ? selected : (heroes[0] ?? PLAYER_CHARACTER_ID);
}

interface InventoryCardProps {
  readonly profile: Profile;
  readonly onProfile: (profile: Profile) => void;
}

/**
 * Loot the player owns, as the game's Armory shows it: a paper doll with one
 * slot per equipment piece and a bag with filters and sorting. Each hero keeps
 * its own gear: the hero tabs switch (and select) the hero. Drag an item onto
 * its slot to equip it for that hero's next standard run (stored on this device,
 * sent with the run start), drag it back to the bag to take it off, or salvage it.
 */
export function InventoryCard({ profile, onProfile }: InventoryCardProps) {
  const heroes = V1_HERO_IDS.filter((heroId) => isHeroUnlocked(heroId, profile.unlocks));
  const [heroId, setHeroId] = useState(() => shownHero(heroes));
  const [equipped, setEquipped] = useState(() => MetaState.get().getEquipped(heroId));
  const [filter, setFilter] = useState<InventoryFilter>("all");
  // Hold times are read once per mount; the profile reloads often enough.
  const [mountedAt] = useState(() => Date.now());
  const [sort, setSort] = useState<InventorySort>("slot");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [dragging, setDragging] = useState<ItemInstance | null>(null);
  const [confirming, setConfirming] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const faceset = heroFaceset(heroId);
  const otherWearers = (itemId: string) => MetaState.get().heroesWearing(itemId).filter((wearer) => wearer !== heroId);

  const switchHero = (next: string) => {
    const meta = MetaState.get();
    meta.selectHero(next);
    setHeroId(next);
    setEquipped(meta.getEquipped(next));
    setSelectedId(null);
    setConfirming(null);
  };

  const doll = paperDoll(profile.items, equipped);
  const equippedIds = new Set(doll.flatMap((entry) => (entry.item === null ? [] : [entry.item.id])));
  const bag = profile.items.filter((item) => !equippedIds.has(item.id));
  const counts = filterCounts(bag);
  const shown = inventoryView(bag, filter, sort);
  const selected = profile.items.find((item) => item.id === selectedId) ?? null;
  const totals = describeLoadout(equippedItems(profile.items, equipped));

  const equip = (slot: ItemSlot, itemId: string | null) => {
    const meta = MetaState.get();
    meta.equip(heroId, slot, itemId);
    setEquipped(meta.getEquipped(heroId));
    setConfirming(null);
  };

  const toggleEquip = (item: ItemInstance) => equip(item.slot, equipped[item.slot] === item.id ? null : item.id);

  const startDrag = (event: DragEvent, item: ItemInstance, from: DragPlace) => {
    const payload: DragPayload = { itemId: item.id, from };
    event.dataTransfer.setData(DRAG_TYPE, JSON.stringify(payload));
    event.dataTransfer.effectAllowed = "move";
    setDragging(item);
    setSelectedId(item.id);
  };

  const readDrop = (event: DragEvent): { readonly item: ItemInstance; readonly from: DragPlace } | null => {
    const payload = parseDragPayload(event.dataTransfer.getData(DRAG_TYPE));
    const item = payload === null ? undefined : profile.items.find((candidate) => candidate.id === payload.itemId);
    return payload === null || item === undefined ? null : { item, from: payload.from };
  };

  const dropOnSlot = (event: DragEvent, slot: ItemSlot) => {
    event.preventDefault();
    setDragging(null);
    const drop = readDrop(event);
    if (drop === null || !fitsSlot(drop.item, slot)) return;
    equip(slot, drop.item.id);
  };

  const dropOnBag = (event: DragEvent) => {
    event.preventDefault();
    setDragging(null);
    const drop = readDrop(event);
    if (drop === null || drop.from === "bag") return;
    equip(drop.from, null);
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
      setEquipped(MetaState.get().getEquipped(heroId));
      setSelectedId(null);
      onProfile(result.profile);
    } catch {
      setError("Could not salvage that item.");
    }
  };

  const renderSlot = (slot: ItemSlot) => {
    const item = doll.find((entry) => entry.slot === slot)?.item ?? null;
    const lit = dragging !== null && fitsSlot(dragging, slot);
    return (
      <div key={slot} className="flex flex-col items-center gap-1">
        <button
          type="button"
          aria-label={item === null ? `${ITEM_SLOT_LABELS[slot]}: empty` : `${ITEM_SLOT_LABELS[slot]}: ${itemName(item)}`}
          className={`flex size-16 items-center justify-center rounded-md border-2 bg-muted/30 transition ${lit ? "ring-2 ring-primary" : ""} ${item !== null && item.id === selectedId ? "ring-2 ring-offset-1 ring-offset-background" : ""}`}
          style={{ borderColor: item === null ? undefined : LOOT_STYLE.rarityTextColors[item.rarity] }}
          draggable={item !== null}
          onDragStart={(event) => item !== null && startDrag(event, item, slot)}
          onDragEnd={() => setDragging(null)}
          onDragOver={(event) => dragging !== null && fitsSlot(dragging, slot) && event.preventDefault()}
          onDrop={(event) => dropOnSlot(event, slot)}
          onClick={() => item !== null && setSelectedId(item.id)}
          onDoubleClick={() => item !== null && equip(slot, null)}
        >
          {item === null ? <span className="text-[10px] text-muted-foreground">Empty</span> : <ItemIcon item={item} size={40} />}
        </button>
        <span className="text-[10px] uppercase tracking-widest text-muted-foreground">{ITEM_SLOT_LABELS[slot]}</span>
      </div>
    );
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Inventory</CardTitle>
        <CardDescription>
          Loot from standard runs: each floor&apos;s drops are yours once you clear its boss. Higher tiers drop higher item levels. Daily runs
          are gear-free. Drag an item onto its slot to equip it, or back to the bag to take it off. {profile.items.length}/
          {BALANCE.loot.inventoryCap} items · tier {profile.maxTier} unlocked.
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-6 md:grid-cols-[minmax(240px,300px)_1fr]">
        {error && <p className="text-sm text-destructive md:col-span-2">{error}</p>}

        <section aria-label="Equipped gear" className="space-y-4 rounded-md border border-border p-4">
          {heroes.length > 1 && (
            <div role="tablist" aria-label="Hero" className="flex justify-center gap-1">
              {heroes.map((tabHero) => (
                <Button key={tabHero} role="tab" aria-selected={tabHero === heroId} size="sm" variant={tabHero === heroId ? "default" : "outline"} onClick={() => switchHero(tabHero)}>
                  {heroName(tabHero)}
                </Button>
              ))}
            </div>
          )}
          <h3 className="text-center text-sm font-semibold text-muted-foreground">{heroName(heroId)}&apos;s gear</h3>
          <div className="grid grid-cols-[auto_1fr_auto] items-center gap-3">
            <div className="flex flex-col gap-3">{LEFT_SLOTS.map(renderSlot)}</div>
            <div className="flex justify-center">
              {faceset !== null && (
                // eslint-disable-next-line @next/next/no-img-element -- pixel-art faceset from /assets
                <img src={faceset} alt="" width={96} height={96} className="pixelated size-24 object-contain" />
              )}
            </div>
            <div className="flex flex-col gap-3">{RIGHT_SLOTS.map(renderSlot)}</div>
          </div>
          <div className="text-center">
            <p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">Gear totals</p>
            {totals.length === 0 ? (
              <p className="text-xs text-muted-foreground">Nothing equipped.</p>
            ) : (
              <ul className="text-xs">
                {totals.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
            )}
          </div>
        </section>

        <section aria-label="Bag" className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <label className="flex items-center gap-2 text-xs text-muted-foreground">
              Show
              <select
                className="rounded-md border border-border bg-background px-2 py-1 text-sm text-foreground"
                value={filter}
                onChange={(event) => setFilter(INVENTORY_FILTERS.find((option) => option === event.target.value) ?? "all")}
              >
                {INVENTORY_FILTERS.map((option) => (
                  <option key={option} value={option}>
                    {INVENTORY_FILTER_LABELS[option]} ({counts[option]})
                  </option>
                ))}
              </select>
            </label>
            <label className="ml-auto flex items-center gap-2 text-xs text-muted-foreground">
              Sort
              <select
                className="rounded-md border border-border bg-background px-2 py-1 text-sm text-foreground"
                value={sort}
                onChange={(event) => setSort(INVENTORY_SORTS.find((option) => option === event.target.value) ?? "slot")}
              >
                {INVENTORY_SORTS.map((option) => (
                  <option key={option} value={option}>
                    {INVENTORY_SORT_LABELS[option]}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {profile.mythicsOnHold.length > 0 && (
            <div className="rounded-md border p-2 text-sm" style={{ borderColor: LOOT_STYLE.rarityTextColors.mythic }}>
              <p className="font-medium" style={{ color: LOOT_STYLE.rarityTextColors.mythic }}>
                Mythics on hold
              </p>
              <ul className="text-xs text-muted-foreground">
                {heldMythicLines(profile.mythicsOnHold, mountedAt).map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
            </div>
          )}

          <div
            className={`grid min-h-32 grid-cols-[repeat(auto-fill,minmax(3.5rem,1fr))] gap-2 rounded-md border border-dashed p-2 ${dragging !== null && equippedIds.has(dragging.id) ? "border-primary" : "border-border"}`}
            onDragOver={(event) => event.preventDefault()}
            onDrop={dropOnBag}
          >
            {shown.length === 0 && (
              <p className="col-span-full self-center text-center text-sm text-muted-foreground">
                {profile.items.length === 0 ? "No loot yet. Clear a floor's boss on a standard run." : bag.length === 0 ? "Everything you own is equipped." : "Nothing in this filter."}
              </p>
            )}
            {shown.map((item) => (
              <button
                key={item.id}
                type="button"
                aria-label={`${itemName(item)}, item level ${item.itemLevel}`}
                title={`${itemName(item)} · ilvl ${item.itemLevel}`}
                className={`relative flex aspect-square items-center justify-center rounded-md border-2 bg-muted/30 ${item.id === selectedId ? "ring-2 ring-offset-1 ring-offset-background" : ""}`}
                style={{ borderColor: LOOT_STYLE.rarityTextColors[item.rarity] }}
                draggable
                onDragStart={(event) => startDrag(event, item, "bag")}
                onDragEnd={() => setDragging(null)}
                onClick={() => {
                  setSelectedId(item.id);
                  setConfirming(null);
                }}
                onDoubleClick={() => toggleEquip(item)}
              >
                <ItemIcon item={item} size={32} />
                <span className="absolute bottom-0.5 right-1 text-[9px] text-muted-foreground">{item.itemLevel}</span>
                {otherWearers(item.id).length > 0 && (
                  <span className="absolute right-1 top-0.5 text-[9px]" style={{ color: NEON.text.gold }} title={`Worn by ${otherWearers(item.id).map(heroName).join(", ")}`}>
                    ●
                  </span>
                )}
              </button>
            ))}
          </div>

          <div className="min-h-24 rounded-md border border-border p-3">
            {selected === null ? (
              <p className="text-sm text-muted-foreground">Click an item for details. Double-click to equip or take it off.</p>
            ) : (
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="flex items-start gap-3">
                  <ItemIcon item={selected} size={40} />
                  <div>
                    <p className="font-medium" style={{ color: LOOT_STYLE.rarityTextColors[selected.rarity] }}>
                      {itemName(selected)}{" "}
                      <span className="text-xs text-muted-foreground">
                        {ITEM_SLOT_LABELS[selected.slot]} · ilvl {selected.itemLevel}
                      </span>
                    </p>
                    <ul className="text-xs text-muted-foreground">
                      {describeItem(selected).map((line) => (
                        <li key={line}>{line}</li>
                      ))}
                      {itemLore(selected).map((line) => (
                        <li key={line} className="italic text-primary/80">
                          {line}
                        </li>
                      ))}
                    </ul>
                    {otherWearers(selected.id).length > 0 && (
                      <p className="text-xs" style={{ color: NEON.text.gold }}>
                        Also worn by {otherWearers(selected.id).map(heroName).join(", ")}
                      </p>
                    )}
                    <ItemComparison item={selected} equipped={doll.find((entry) => entry.slot === selected.slot)?.item ?? null} />
                  </div>
                </div>
                <div className="flex shrink-0 gap-2">
                  <Button size="sm" variant={equipped[selected.slot] === selected.id ? "default" : "outline"} onClick={() => toggleEquip(selected)}>
                    {equipped[selected.slot] === selected.id ? "Unequip" : "Equip"}
                  </Button>
                  {/* Salvage takes the item off every hero, so it waits until no hero wears it. */}
                  <Button size="sm" variant="ghost" disabled={MetaState.get().heroesWearing(selected.id).length > 0} onClick={() => void salvage(selected)}>
                    {confirming === selected.id ? `Confirm +${salvageValue(selected)} souls` : "Salvage"}
                  </Button>
                </div>
              </div>
            )}
          </div>
        </section>
      </CardContent>
    </Card>
  );
}

function ItemIcon({ item, size }: { readonly item: ItemInstance; readonly size: number }) {
  const base = getItemBase(item.baseId);
  if (base === undefined) return null;
  return (
    // eslint-disable-next-line @next/next/no-img-element -- tiny pixel-art sprite from /assets
    <img src={`/assets/${base.icon}`} alt="" width={size} height={size} draggable={false} className="pixelated shrink-0 object-contain" style={{ width: size, height: size }} />
  );
}

/** What wearing `item` changes against the item in its slot now (the Armory's hover card). */
function ItemComparison({ item, equipped }: { readonly item: ItemInstance; readonly equipped: ItemInstance | null }) {
  if (equipped?.id === item.id) return <p className="mt-1 text-xs text-primary">Equipped</p>;
  const changes = compareItems(item, equipped);
  const lostEffect = equipped === null ? null : itemEffectLine(equipped);
  const losesEffect = lostEffect !== null && lostEffect !== itemEffectLine(item);
  return (
    <div className="mt-2 border-t border-border pt-1 text-xs">
      <p className="text-muted-foreground">{equipped === null ? `Vs empty ${ITEM_SLOT_LABELS[item.slot].toLowerCase()} slot` : `Vs equipped: ${itemName(equipped)} · ilvl ${equipped.itemLevel}`}</p>
      <ul>
        {changes.map((change) => (
          <li key={change.line} style={{ color: change.better ? NEON.text.green : NEON.text.red }}>
            {change.line}
          </li>
        ))}
        {losesEffect && <li style={{ color: NEON.text.red }}>Loses: {lostEffect}</li>}
        {changes.length === 0 && !losesEffect && <li className="text-muted-foreground">No stat change</li>}
      </ul>
    </div>
  );
}
