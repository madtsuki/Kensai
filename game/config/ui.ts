import { W } from "./gameplay";

/** HUD bar - unified top bar */
export const HUD_BAR_HEIGHT = 56;
export const HUD_BAR_Y = 0;
export const HUD_BAR_COLOR = 0x0a0a12;
export const HUD_BAR_ALPHA = 0.95;
export const HUD_BAR_BORDER = 1;
export const HUD_BAR_BORDER_COLOR = 0x1a1a2e;

/** Padding from edges */
export const HUD_PADDING = 24;
export const HUD_ROW_PADDING = 8;

/** Typography */
export const HUD_VALUE_FONT_SIZE = "24px";
export const HUD_LABEL_FONT_SIZE = "10px";
export const HUD_VALUE_COLOR = "#e8e8ff";
export const HUD_LABEL_COLOR = "#6b6b8a";
export const HUD_ACCENT_COLOR = "#00d4aa";
export const HUD_HEALTH_COLOR = "#ff4466";
export const HUD_FONT_FAMILY = "monospace";

/** Legacy - kept for GameOverScene */
export const HUD_SCORE_COLOR = HUD_ACCENT_COLOR;
export const HUD_SCORE_X = W / 2;
export const HUD_SCORE_Y = 30;
export const HUD_LABEL_Y = 8;
export const HUD_HEALTH_X = 80;
export const HUD_HEALTH_Y = 30;
export const HUD_ROUND_X = 1100;
export const HUD_KILLS_X = 1100;
export const HUD_TIMER_X = 1100;
export const HUD_ROUND_Y = 30;
export const HUD_KILLS_Y = 55;
export const HUD_TIMER_Y = 80;
export const HUD_SCORE_FONT_SIZE = "32px";

/** Floating damage numbers (world space). */
export const DAMAGE_NUMBER_STYLE = {
  fontFamily: HUD_FONT_FAMILY,
  fontSize: "12px",
  color: "#ffffff",
  critColor: "#ffd23f",
  playerColor: "#ff4466",
  stroke: "#000000",
} as const;

/** Tint used while an enemy telegraphs an attack. */
export const TELEGRAPH_TINT = 0xff8a3d;
