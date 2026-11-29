import * as Phaser from "phaser";
import { HUD_FONT_FAMILY, NEON, OVERLAY_STYLE } from "../config/ui";

/**
 * Drawing primitives for Kensai's neon style: framed panels with corner ticks,
 * glowing text and the sword-slash underline. Every screen builds on these
 * (through OverlayKit and MenuScreenKit) so menus, overlays and the game over
 * screen look like one game. See `.agent/rules/ui-style.md`.
 */

/** "#ff2e88" → 0xff2e88. */
export function hexToColor(hex: string): number {
  return Phaser.Display.Color.HexStringToColor(hex).color;
}

/** 0xff2e88 → "#ff2e88". */
export function colorToHex(color: number): string {
  return `#${color.toString(16).padStart(6, "0")}`;
}

export interface PanelOptions {
  /** Frame color; idle panels use the divider color. */
  readonly accent?: number;
  readonly frameAlpha?: number;
  readonly fillAlpha?: number;
  /** Corner ticks in the accent color (selected or important panels). */
  readonly corners?: boolean;
  /** A glowing accent edge along the top, as under the HUD bar. */
  readonly topEdge?: boolean;
}

/** Gradient panel centered on the graphics' position. Clears the graphics first. */
export function drawPanel(graphics: Phaser.GameObjects.Graphics, width: number, height: number, options: PanelOptions = {}): Phaser.GameObjects.Graphics {
  const left = -width / 2;
  const top = -height / 2;
  const accent = options.accent;
  graphics.clear();
  const fillAlpha = options.fillAlpha ?? NEON.panelAlpha;
  graphics.fillGradientStyle(NEON.panelTop, NEON.panelTop, NEON.panelBottom, NEON.panelBottom, fillAlpha, fillAlpha, fillAlpha, fillAlpha).fillRect(left, top, width, height);
  graphics.lineStyle(1, accent ?? NEON.divider, accent === undefined ? 1 : (options.frameAlpha ?? OVERLAY_STYLE.frameAlpha)).strokeRect(left, top, width, height);
  if (accent !== undefined && options.topEdge === true) {
    graphics.fillStyle(accent, OVERLAY_STYLE.edgeGlowAlpha).fillRect(left, top, width, 6);
    graphics.fillStyle(accent, 0.95).fillRect(left, top, width, 2);
  }
  if (accent !== undefined && options.corners === true) drawCorners(graphics, width, height, accent);
  return graphics;
}

/** Corner ticks around a box centered on the graphics' position. */
export function drawCorners(graphics: Phaser.GameObjects.Graphics, width: number, height: number, color: number, tick: number = NEON.cornerTick): void {
  graphics.lineStyle(2, color, 1);
  for (const [cornerX, cornerY, directionX, directionY] of [
    [-width / 2, -height / 2, 1, 1],
    [width / 2, -height / 2, -1, 1],
    [-width / 2, height / 2, 1, -1],
    [width / 2, height / 2, -1, -1],
  ] as const) {
    graphics.lineBetween(cornerX, cornerY, cornerX + tick * directionX, cornerY);
    graphics.lineBetween(cornerX, cornerY, cornerX, cornerY + tick * directionY);
  }
}

export interface GlowTextOptions {
  readonly size: string;
  readonly color: string;
  /** Shadow blur in pixels; 0 for none. */
  readonly glow?: number;
  readonly bold?: boolean;
  readonly letterSpacing?: number;
  readonly stroke?: string;
}

/** Text with the neon glow (a same-color shadow), centered by default. */
export function glowText(scene: Phaser.Scene, x: number, y: number, value: string, options: GlowTextOptions): Phaser.GameObjects.Text {
  const style: Phaser.Types.GameObjects.Text.TextStyle = {
    fontSize: options.size,
    color: options.color,
    fontFamily: HUD_FONT_FAMILY,
    fontStyle: options.bold === false ? "normal" : "bold",
  };
  if (options.stroke !== undefined) {
    style.stroke = options.stroke;
    style.strokeThickness = 3;
  }
  const text = scene.add.text(x, y, value, style).setOrigin(0.5, 0.5).setLetterSpacing(options.letterSpacing ?? 0);
  const glow = options.glow ?? 10;
  if (glow > 0) text.setShadow(0, 0, options.stroke ?? options.color, glow, true, true);
  return text;
}

/** The sword slash under a title: a thin wedge with a white core, centered on x. */
export function drawSlash(scene: Phaser.Scene, x: number, y: number, halfWidth: number, color: number): Phaser.GameObjects.Graphics {
  const slash = scene.add.graphics({ x, y });
  slash.fillStyle(color, 1).fillTriangle(-halfWidth, 2, halfWidth, -2, halfWidth, 2);
  slash.fillStyle(0xffffff, 0.8).fillTriangle(-halfWidth * 0.66, 1.5, halfWidth, -1, halfWidth, 0);
  return slash;
}
