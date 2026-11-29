import type * as Phaser from "phaser";
import { EventBus, type EventMap } from "../EventBus";
import { LOOT_STYLE } from "../config/ui";
import { getAudioManager } from "../services/AudioManager";
import { itemIconKey } from "../shared/loot/catalog";
import { itemName, type ItemRoll } from "../shared/loot/items";
import { RunState } from "../state/RunState";
import { notPickedUp } from "../state/RoomLoot";

/**
 * Loot popups under the HUD, colored by rarity: one for each item picked up
 * off the ground, and when a boss clear banks the floor, one for each banked
 * item that wasn't picked up (left behind, it is still the player's). Banked
 * items are the player's once the run is submitted, even if they die later.
 */
export class ItemToast {
  private readonly toasts: Phaser.GameObjects.Container[] = [];

  constructor(private readonly scene: Phaser.Scene) {
    EventBus.on("loot-banked", this.onBanked);
    EventBus.on("item-picked-up", this.onPickedUp);
  }

  private onPickedUp = (...[item]: EventMap["item-picked-up"]): void => {
    this.announce([item]);
  };

  private onBanked = (...[floor, drops]: EventMap["loot-banked"]): void => {
    this.announce(notPickedUp(drops, RunState.get().getPickedUp(floor)));
  };

  private announce(drops: readonly ItemRoll[]): void {
    if (drops.length === 0) return;
    getAudioManager(this.scene)?.playSfx(drops.some((drop) => drop.rarity === "legendary") ? "medalLegendary" : "medalRare");
    drops.slice(0, LOOT_STYLE.toast.maxVisible).forEach((drop, index) => {
      this.scene.time.delayedCall(index * LOOT_STYLE.toast.staggerMs, () => this.show(drop, this.toasts.length % LOOT_STYLE.toast.maxVisible));
    });
  }

  private show(drop: ItemRoll, slot: number): void {
    const style = LOOT_STYLE.toast;
    const color = LOOT_STYLE.rarityTextColors[drop.rarity];
    const label = this.scene.add
      .text(style.iconSize / 2 + 4, 0, `${itemName(drop)} · ilvl ${drop.itemLevel}`, {
        fontFamily: "monospace",
        fontSize: style.fontSize,
        color,
      })
      .setOrigin(0.5);
    const icon = this.scene.add.image(0, 0, itemIconKey(drop.baseId));
    icon.setScale(style.iconSize / Math.max(icon.width, icon.height, 1));
    const width = label.width + style.iconSize + 8 + style.paddingX * 2;
    icon.setX(-width / 2 + style.paddingX + style.iconSize / 2);
    label.setX(icon.x + style.iconSize / 2 + 6 + label.width / 2);
    const panel = this.scene.add
      .rectangle(0, 0, width, style.height, style.background, style.backgroundAlpha)
      .setStrokeStyle(1, Number.parseInt(color.slice(1), 16));
    const container = this.scene.add
      .container(this.scene.scale.width / 2, style.top + slot * style.spacing, [panel, icon, label])
      .setScrollFactor(0)
      .setDepth(style.depth)
      .setAlpha(0);
    this.toasts.push(container);
    this.scene.tweens.add({ targets: container, alpha: 1, duration: style.inMs });
    this.scene.tweens.add({
      targets: container,
      alpha: 0,
      delay: style.inMs + style.holdMs,
      duration: style.outMs,
      onComplete: () => this.remove(container),
    });
  }

  private remove(container: Phaser.GameObjects.Container): void {
    const index = this.toasts.indexOf(container);
    if (index >= 0) this.toasts.splice(index, 1);
    this.scene.tweens.killTweensOf(container);
    container.destroy();
  }

  destroy(): void {
    EventBus.removeListener("loot-banked", this.onBanked);
    EventBus.removeListener("item-picked-up", this.onPickedUp);
    for (const container of [...this.toasts]) this.remove(container);
  }
}

