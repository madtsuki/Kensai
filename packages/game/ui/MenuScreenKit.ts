import type * as Phaser from "phaser";
import { HUD_ACCENT_COLOR, HUD_FONT_FAMILY, HUD_LABEL_COLOR, HUD_SCORE_COLOR, MENU_SCREEN_STYLE } from "../config/ui";
import { OverlayKit } from "./OverlayKit";

/**
 * Shared layout for the full-screen menu scenes (Armory, Records, Settings):
 * title, tab row, list rows, pager and a back button. Built on OverlayKit so a
 * re-render clears everything at once.
 */
export class MenuScreenKit extends OverlayKit {
  constructor(scene: Phaser.Scene) {
    super(scene, 0);
  }

  get centerX(): number {
    return this.scene.scale.width / 2;
  }

  get rowLeft(): number {
    return this.centerX - MENU_SCREEN_STYLE.rowWidth / 2;
  }

  get rowRight(): number {
    return this.centerX + MENU_SCREEN_STYLE.rowWidth / 2;
  }

  title(title: string, subtitle: string): void {
    this.label(this.centerX, MENU_SCREEN_STYLE.titleY, title, "32px", HUD_SCORE_COLOR).setFontStyle("bold");
    this.label(this.centerX, MENU_SCREEN_STYLE.subtitleY, subtitle, "14px", MENU_SCREEN_STYLE.soulsColor);
  }

  tabs<T extends string>(tabs: ReadonlyArray<{ readonly id: T; readonly label: string }>, current: T, onSelect: (id: T) => void): void {
    const start = this.centerX - ((tabs.length - 1) * MENU_SCREEN_STYLE.tabSpacing) / 2;
    tabs.forEach((tab, index) => {
      const selected = tab.id === current;
      const text = this.label(start + index * MENU_SCREEN_STYLE.tabSpacing, MENU_SCREEN_STYLE.tabsY, selected ? `[ ${tab.label} ]` : tab.label, "18px", selected ? HUD_ACCENT_COLOR : HUD_LABEL_COLOR);
      if (!selected) this.clickable(text, () => onSelect(tab.id));
    });
  }

  /** Background for one list row; returns its vertical center. */
  row(index: number): number {
    const y = MENU_SCREEN_STYLE.contentTop + index * (MENU_SCREEN_STYLE.rowHeight + 6) + MENU_SCREEN_STYLE.rowHeight / 2;
    this.add(
      this.scene.add
        .rectangle(this.centerX, y, MENU_SCREEN_STYLE.rowWidth, MENU_SCREEN_STYLE.rowHeight, MENU_SCREEN_STYLE.rowFill, 1)
        .setStrokeStyle(1, MENU_SCREEN_STYLE.rowStroke)
    );
    return y;
  }

  /** Left-aligned text (labels are centered). */
  text(x: number, y: number, value: string, size: string, color: string): Phaser.GameObjects.Text {
    return this.add(this.scene.add.text(x, y, value, { fontSize: size, color, fontFamily: HUD_FONT_FAMILY })).setOrigin(0, 0.5);
  }

  /** "< Page 1 / 3 >" when there is more than one page. */
  pager(page: number, pageCount: number, onPage: (page: number) => void): void {
    if (pageCount <= 1) return;
    const y = MENU_SCREEN_STYLE.pagerY;
    const previous = this.label(this.centerX - 110, y, "<", "20px", page > 0 ? HUD_ACCENT_COLOR : HUD_LABEL_COLOR);
    this.label(this.centerX, y, `Page ${page + 1} / ${pageCount}`, "14px", HUD_LABEL_COLOR);
    const next = this.label(this.centerX + 110, y, ">", "20px", page < pageCount - 1 ? HUD_ACCENT_COLOR : HUD_LABEL_COLOR);
    if (page > 0) this.clickable(previous, () => onPage(page - 1));
    if (page < pageCount - 1) this.clickable(next, () => onPage(page + 1));
  }

  message(text: string, color: string = MENU_SCREEN_STYLE.errorColor): void {
    if (text !== "") this.label(this.centerX, MENU_SCREEN_STYLE.messageY, text, "13px", color);
  }

  back(onBack: () => void): void {
    this.clickable(this.label(this.centerX, MENU_SCREEN_STYLE.backY, "Back", "16px", MENU_SCREEN_STYLE.backColor), onBack);
  }

  clickable(target: Phaser.GameObjects.Text, onClick: () => void): void {
    target.setInteractive({ useHandCursor: true });
    target.on("pointerdown", onClick);
  }
}
