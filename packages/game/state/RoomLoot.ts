import type { ItemRoll } from "../shared/loot/items";
import type { RoomDrop } from "../shared/loot/rollDrops";

/** A planned enemy: its room, wave and position in the wave (as in the floor plan). */
export interface LootCarrier {
  readonly floor: number;
  readonly roomId: string;
  readonly wave: number;
  readonly slot: number;
}

/** An item that just fell to the ground at a point. */
export interface FallenItem {
  readonly item: ItemRoll;
  readonly x: number;
  readonly y: number;
}

function carrierKey(carrier: LootCarrier): string {
  return `${carrier.floor}:${carrier.roomId}:${carrier.wave}:${carrier.slot}`;
}

/**
 * Which enemies carry an item. The server reveals a room's carriers with its
 * enter checkpoint; the item falls where the carrier dies. If the reply comes
 * after the carrier died, the item falls where it died as soon as it arrives.
 */
export class RoomLoot {
  private readonly carried = new Map<string, ItemRoll[]>();
  private readonly revealedRooms = new Set<string>();
  /** Carriers that died before their room was revealed, and where. */
  private readonly deaths = new Map<string, { readonly x: number; readonly y: number }>();

  /** The server revealed a room's drops. Returns items whose carrier is already dead. */
  reveal(floor: number, roomId: string, drops: readonly RoomDrop[]): FallenItem[] {
    const roomKey = `${floor}:${roomId}`;
    if (this.revealedRooms.has(roomKey)) return [];
    this.revealedRooms.add(roomKey);
    const fallen: FallenItem[] = [];
    for (const drop of drops) {
      const key = carrierKey({ floor, roomId, wave: drop.wave, slot: drop.slot });
      const death = this.deaths.get(key);
      if (death !== undefined) fallen.push({ item: drop.item, x: death.x, y: death.y });
      else this.carried.set(key, [...(this.carried.get(key) ?? []), drop.item]);
    }
    return fallen;
  }

  /** A planned enemy died at (x, y). Returns the items it carried. */
  onKill(carrier: LootCarrier, x: number, y: number): FallenItem[] {
    const key = carrierKey(carrier);
    if (!this.revealedRooms.has(`${carrier.floor}:${carrier.roomId}`)) {
      this.deaths.set(key, { x, y });
      return [];
    }
    const items = this.carried.get(key) ?? [];
    this.carried.delete(key);
    return items.map((item) => ({ item, x, y }));
  }
}

/** Banked drops minus those picked up (matched by value, each pickup once). */
export function notPickedUp(drops: readonly ItemRoll[], pickedUp: readonly ItemRoll[]): ItemRoll[] {
  const remaining = pickedUp.map((item) => JSON.stringify(item));
  return drops.filter((drop) => {
    const index = remaining.indexOf(JSON.stringify(drop));
    if (index < 0) return true;
    remaining.splice(index, 1);
    return false;
  });
}
