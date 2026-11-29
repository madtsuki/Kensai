import type * as Phaser from "phaser";
import { HUD_ACCENT_COLOR, HUD_LABEL_COLOR, MENU_SCREEN_STYLE, NEON } from "../config/ui";
import { NeonBackdrop } from "./NeonBackdrop";
import { drawSlash, glowText } from "./neon";
import { OverlayKit } from "./OverlayKit";
import { FullscreenButton } from "./fullscreen";

const STYLE = MENU_SCREEN_STYLE;

/**
 * Shared layout for the full-screen menu scenes (hero select, Armory, Records,
 * Settings): the main menu's neon backdrop (calmer), a glowing title with a
 * kicker and slash, tabs, framed list rows, pager and a back button. Built on
 * OverlayKit so a re-render clears everything at once; the backdrop stays.
 * Call update() from the scene's update().
 */
export class MenuScreenKit extends OverlayKit {
  private readonly backdrop: NeonBackdrop;

  constructor(scene: Phaser.Scene) {
    super(scene, 0);
    scene.cameras.main.setBackgroundColor(STYLE.background);
    this.backdrop = new NeonBackdrop(scene, STYLE.backdrop);
    new FullscreenButton(scene);
  }

  update(time: number, delta: number): void {
    this.backdrop.update(time, delta);
  }

  get centerX(): number {
    return this.scene.scale.width / 2;
  }

  get rowLeft(): number {
    return this.centerX - STYLE.rowWidth / 2;
  }

  get rowRight(): number {
    return this.centerX + STYLE.rowWidth / 2;
  }

  /** Kicker (small pink line, e.g. "武器庫 · GEAR AND UNLOCKS"), glowing title, slash, subtitle. */
  title(title: string, subtitle: string, kicker: string): void {
    this.add(glowText(this.scene, this.centerX, STYLE.kickerY, kicker, { size: "13px", color: NEON.text.pink, letterSpacing: 4, glow: 0 }));
    this.add(
      glowText(this.scene, this.centerX, STYLE.titleY, title.toUpperCase(), {
        size: STYLE.titleFontSize,
        color: STYLE.titleColor,
        stroke: STYLE.titleStroke,
        letterSpacing: 6,
        glow: 18,
      })
    );
    this.add(drawSlash(this.scene, this.centerX, STYLE.slashY, 220, NEON.pink));
    this.label(this.centerX, STYLE.subtitleY, subtitle, "14px", STYLE.soulsColor);
  }

  /** Tab row: the current tab glows teal over a pink underline; the others brighten on hover. Returns the row's right edge. */
  tabs<T extends string>(tabs: ReadonlyArray<{ readonly id: T; readonly label: string }>, current: T, onSelect: (id: T) => void): number {
    let right = this.centerX;
    const start = this.centerX - ((tabs.length - 1) * STYLE.tabSpacing) / 2;
    tabs.forEach((tab, index) => {
      const x = start + index * STYLE.tabSpacing;
      const selected = tab.id === current;
      const text = this.add(
        glowText(this.scene, x, STYLE.tabsY, tab.label.toUpperCase(), { size: "16px", color: selected ? HUD_ACCENT_COLOR : NEON.text.idle, letterSpacing: 3, glow: selected ? 10 : 0 })
      );
      right = Math.max(right, x + text.width / 2);
      if (selected) {
        const underline = this.add(this.scene.add.graphics({ x, y: STYLE.tabsY + 16 }));
        underline.fillStyle(NEON.pink, 0.25).fillRect(-text.width / 2 - 12, -2, text.width + 24, 6);
        underline.fillStyle(NEON.pink, 1).fillRect(-text.width / 2 - 12, 0, text.width + 24, 2);
        return;
      }
      // A padded hit area: the label alone is a small target for a thumb.
      const hitArea = this.add(this.scene.add.zone(x, STYLE.tabsY, text.width + 32, text.height + 20).setInteractive({ useHandCursor: true }));
      hitArea.on("pointerdown", () => onSelect(tab.id));
      hitArea.on("pointerover", () => text.setColor(NEON.text.bright));
      hitArea.on("pointerout", () => text.setColor(NEON.text.idle));
    });
    return right;
  }

  /** Framed panel for one list row; returns its vertical center. */
  row(index: number, accent?: number): number {
    const y = STYLE.contentTop + index * (STYLE.rowHeight + 6) + STYLE.rowHeight / 2;
    this.panel(this.centerX, y, STYLE.rowWidth, STYLE.rowHeight, accent);
    return y;
  }

  /** Left-aligned text (labels are centered). */
  text(x: number, y: number, value: string, size: string, color: string): Phaser.GameObjects.Text {
    return this.label(x, y, value, size, color).setOrigin(0, 0.5).setAlign("left");
  }

  /** "< Page 1 / 3 >" when there is more than one page. */
  pager(page: number, pageCount: number, onPage: (page: number) => void): void {
    if (pageCount <= 1) return;
    const y = STYLE.pagerY;
    this.button(this.centerX - 120, y, 44, "<", page > 0, () => onPage(page - 1));
    this.label(this.centerX, y, `PAGE ${page + 1} / ${pageCount}`, "13px", HUD_LABEL_COLOR).setLetterSpacing(2);
    this.button(this.centerX + 120, y, 44, ">", page < pageCount - 1, () => onPage(page + 1));
  }

  message(text: string, color: string = STYLE.errorColor): void {
    if (text !== "") this.label(this.centerX, STYLE.messageY, text, "13px", color);
  }

  back(onBack: () => void): void {
    this.button(this.centerX, STYLE.backY, 180, "◀  BACK", true, onBack, STYLE.backColor);
  }

  clickable(target: Phaser.GameObjects.Text, onClick: () => void): void {
    target.setInteractive({ useHandCursor: true });
    target.on("pointerdown", onClick);
  }
}
