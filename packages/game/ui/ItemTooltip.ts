import type * as Phaser from "phaser";
import { EventBus, type EventMap } from "../EventBus";
import { HUD_FONT_FAMILY, HUD_LABEL_COLOR, LOOT_STYLE, NEON } from "../config/ui";
import { ITEM_SLOT_LABELS } from "../shared/loot/catalog";
import { itemLore } from "../shared/loot/dropTable";
import { describeItem, itemName, salvageValue, type ItemRoll } from "../shared/loot/items";
import { RunState } from "../state/RunState";
import { drawPanel } from "./neon";

/**
 * Stat card for an item lying in the dungeon: name in its rarity color, slot
 * and item level, its stat lines, and what is equipped in that slot now.
 * DungeonScene sends the hovered item (or the one next to the player) as
 * `item-hover` with a screen point; the card sits above it, kept on screen.
 */
export class ItemTooltip {
  private container: Phaser.GameObjects.Container | null = null;
  private shown: ItemRoll | null = null;

  constructor(private readonly scene: Phaser.Scene) {
    EventBus.on("item-hover", this.onHover);
  }

  private onHover = (...[item, screenX, screenY]: EventMap["item-hover"]): void => {
    if (item === null) {
      this.hide();
      return;
    }
    if (item !== this.shown) this.build(item);
    this.place(screenX, screenY);
  };

  private build(item: ItemRoll): void {
    this.hide();
    const style = LOOT_STYLE.tooltip;
    const color = LOOT_STYLE.rarityColors[item.rarity];
    const textWidth = style.width - style.paddingX * 2;
    const left = -style.width / 2 + style.paddingX;
    const texts: Phaser.GameObjects.Text[] = [];
    let y = 0;
    const addLine = (value: string, size: string, textColor: string): void => {
      const text = this.scene.add
        .text(left, y, value, { fontFamily: HUD_FONT_FAMILY, fontSize: size, color: textColor, wordWrap: { width: textWidth } })
        .setOrigin(0, 0);
      texts.push(text);
      y += text.height + style.lineGap;
    };

    addLine(itemName(item), style.titleSize, LOOT_STYLE.rarityTextColors[item.rarity]);
    addLine(`${ITEM_SLOT_LABELS[item.slot]}  ·  ilvl ${item.itemLevel}`, style.hintSize, NEON.text.label);
    for (const line of describeItem(item)) addLine(line, style.lineSize, NEON.text.body);
    for (const line of itemLore(item)) addLine(line, style.hintSize, NEON.text.purple);
    const equipped = RunState.get().loadout[item.slot];
    addLine(
      equipped === null ? "Equipped: nothing" : `Equipped: ${itemName(equipped)} · ilvl ${equipped.itemLevel}`,
      style.hintSize,
      HUD_LABEL_COLOR
    );
    addLine(`FREE: walk over it to pick up  ·  salvages for ${salvageValue(item)} souls`, style.hintSize, NEON.text.gold);
    addLine("Banks when the floor boss falls", style.hintSize, NEON.text.idle);

    const height = y - style.lineGap + style.paddingY * 2;
    for (const text of texts) text.setY(text.y - height / 2 + style.paddingY);
    const panel = drawPanel(this.scene.add.graphics(), style.width, height, { accent: color, corners: true, topEdge: true });
    this.container = this.scene.add.container(0, 0, [panel, ...texts]).setScrollFactor(0).setDepth(style.depth);
    this.container.setSize(style.width, height);
    this.shown = item;
  }

  private place(screenX: number, screenY: number): void {
    const container = this.container;
    if (container === null) return;
    const style = LOOT_STYLE.tooltip;
    const halfWidth = container.width / 2;
    const halfHeight = container.height / 2;
    const { width, height } = this.scene.scale;
    const x = Math.min(Math.max(screenX, halfWidth + 4), width - halfWidth - 4);
    const above = screenY - style.offsetY - halfHeight;
    const y = above - halfHeight < 4 ? screenY + style.offsetY + halfHeight : above;
    container.setPosition(Math.round(x), Math.round(Math.min(y, height - halfHeight - 4)));
  }

  private hide(): void {
    this.container?.destroy();
    this.container = null;
    this.shown = null;
  }

  destroy(): void {
    EventBus.removeListener("item-hover", this.onHover);
    this.hide();
  }
}
