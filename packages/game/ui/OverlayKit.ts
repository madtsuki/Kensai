import type * as Phaser from "phaser";
import { HUD_ACCENT_COLOR, HUD_FONT_FAMILY, HUD_LABEL_COLOR, NEON, OVERLAY_STYLE } from "../config/ui";
import { drawCorners, drawPanel, glowText, hexToColor } from "./neon";
import { uiSize } from "./phoneLayout";

/**
 * Helper for full-screen UIScene overlays and menu screens: tracks created
 * objects, pins them to the screen and destroys them together. Cards, headings
 * and buttons come in the neon style (ui/neon.ts), so overlays match the menus.
 */
export class OverlayKit {
  private objects: Phaser.GameObjects.GameObject[] = [];

  constructor(
    readonly scene: Phaser.Scene,
    private readonly depth = 200
  ) {}

  add<T extends Phaser.GameObjects.GameObject>(object: T): T {
    if ("setScrollFactor" in object && typeof object.setScrollFactor === "function") {
      Reflect.apply(object.setScrollFactor, object, [0]);
    }
    if ("setDepth" in object && typeof object.setDepth === "function") {
      Reflect.apply(object.setDepth, object, [this.depth]);
    }
    this.objects.push(object);
    return object;
  }

  /** Dim the screen and draw a framed card with a glowing top edge; returns its top-left corner. */
  card(width: number, height: number, accent: number = NEON.teal): { readonly left: number; readonly top: number } {
    const centerX = this.scene.scale.width / 2;
    const centerY = this.scene.scale.height / 2;
    this.add(
      this.scene.add
        .rectangle(centerX, centerY, this.scene.scale.width + 100, this.scene.scale.height + 100, NEON.dim, NEON.dimAlpha)
        .setInteractive()
    );
    this.add(this.scene.add.rectangle(centerX + 4, centerY + 6, width, height, 0x000000, 0.5));
    drawPanel(this.add(this.scene.add.graphics({ x: centerX, y: centerY })), width, height, { accent, corners: true, topEdge: true, fillAlpha: 0.97 });
    return { left: centerX - width / 2, top: centerY - height / 2 };
  }

  /** Framed panel centered on (x, y): rows, cells and cards inside a screen. */
  panel(x: number, y: number, width: number, height: number, accent?: number, corners = false): Phaser.GameObjects.Graphics {
    const options = accent === undefined ? {} : { accent, corners };
    return drawPanel(this.add(this.scene.add.graphics({ x, y })), width, height, options);
  }

  /** Card or section heading: bold, letter-spaced, glowing. */
  heading(x: number, y: number, text: string, color: string = HUD_ACCENT_COLOR, size = "13px"): Phaser.GameObjects.Text {
    return this.add(glowText(this.scene, x, y, text.toUpperCase(), { size, color, letterSpacing: 4, glow: 8 }));
  }

  label(x: number, y: number, text: string, size = "10px", color: string = HUD_LABEL_COLOR): Phaser.GameObjects.Text {
    return this.add(
      this.scene.add.text(x, y, text, { fontSize: size, color, fontFamily: HUD_FONT_FAMILY, align: "center" }).setOrigin(0.5, 0.5)
    );
  }

  /** Neon button: outlined in its color, glows with corner ticks on hover; dim and inert when disabled. */
  /** `trigger` "pointerup" for actions browsers only allow in a user gesture (fullscreen). */
  button(x: number, y: number, minWidth: number, text: string, enabled: boolean, onClick: () => void, color: string = HUD_ACCENT_COLOR, trigger: "pointerdown" | "pointerup" = "pointerdown"): void {
    const height = uiSize(OVERLAY_STYLE.buttonHeight);
    const accent = hexToColor(color);
    const frame = this.add(this.scene.add.graphics({ x, y }));
    const caption = this.add(glowText(this.scene, x, y, text, { size: "13px", color: enabled ? color : NEON.text.faint, letterSpacing: 2, glow: 0 }));
    // Wide enough for its caption (phones enlarge text).
    const width = Math.max(minWidth, caption.width + 24);
    const draw = (hovered: boolean): void => {
      frame.clear();
      if (!enabled) {
        frame.fillStyle(0xffffff, 0.03).fillRect(-width / 2, -height / 2, width, height);
        frame.lineStyle(1, NEON.divider, 1).strokeRect(-width / 2, -height / 2, width, height);
        return;
      }
      frame.fillStyle(accent, hovered ? OVERLAY_STYLE.buttonHoverAlpha : OVERLAY_STYLE.buttonFillAlpha).fillRect(-width / 2, -height / 2, width, height);
      frame.lineStyle(1, accent, hovered ? 0.95 : 0.6).strokeRect(-width / 2, -height / 2, width, height);
      if (hovered) drawCorners(frame, width, height, accent, 7);
      caption.setShadow(0, 0, color, hovered ? 12 : 0, true, true);
    };
    draw(false);
    if (!enabled) return;
    const hitArea = this.add(this.scene.add.zone(x, y, width, height).setInteractive({ useHandCursor: true }));
    hitArea.on(trigger, onClick);
    hitArea.on("pointerover", () => draw(true));
    hitArea.on("pointerout", () => draw(false));
  }

  /**
   * One option of a set (aim mode, filters, board tabs): the active one is lit
   * and inert, the others are clickable buttons.
   */
  chip(x: number, y: number, minWidth: number, text: string, active: boolean, onClick: () => void, color: string = HUD_ACCENT_COLOR): void {
    if (!active) {
      this.button(x, y, minWidth, text, true, onClick, NEON.text.idle);
      return;
    }
    const height = uiSize(OVERLAY_STYLE.buttonHeight);
    const accent = hexToColor(color);
    const frame = this.add(this.scene.add.graphics({ x, y }));
    const caption = this.add(glowText(this.scene, x, y, text, { size: "13px", color, letterSpacing: 2, glow: 10 }));
    const width = Math.max(minWidth, caption.width + 24);
    frame.fillStyle(accent, OVERLAY_STYLE.buttonHoverAlpha).fillRect(-width / 2, -height / 2, width, height);
    frame.lineStyle(1, accent, 0.95).strokeRect(-width / 2, -height / 2, width, height);
    drawCorners(frame, width, height, accent, 7);
  }

  clear(): void {
    for (const object of this.objects) object.destroy();
    this.objects = [];
  }
}
