import { PHONE_TEXT } from "../config/ui";
import { isPhoneLayout } from "../input/touch";

/**
 * Phones show the 1280×800 canvas at about 0.45× scale, so a 12px label lands
 * near 5 CSS pixels. On the phone layout every text object is enlarged as it is
 * added to a scene (installPhoneText in phoneText.ts): small text up to a readable floor, mid
 * sizes by a factor (capped), large titles unchanged. Boxes that hold text grow
 * with it (uiSize). One seam instead of a size at every call site.
 */

/** Fixed for the session: the screen's size does not change with rotation. */
const phoneLayout = isPhoneLayout();

export function phoneFontSize(px: number): number {
  const grown = Math.max(px * PHONE_TEXT.factor, PHONE_TEXT.minPx);
  return Math.round(Math.min(grown, Math.max(px, PHONE_TEXT.capPx)));
}

/** Font size in pixels from a Phaser text style value ("13px", 13); null when it is not in pixels. */
export function parseFontPx(value: string | number): number | null {
  if (typeof value === "number") return value;
  const match = /^(\d+(?:\.\d+)?)px$/.exec(value.trim());
  return match === null ? null : Number(match[1]);
}

/**
 * A font size for text resized after creation (setFontSize skips the enlarging
 * hook): enlarged on the phone layout, unchanged otherwise.
 */
export function uiFontSize(size: string): string {
  const px = parseFontPx(size);
  return phoneLayout && px !== null ? `${phoneFontSize(px)}px` : size;
}

/**
 * A box size (card, cell, wrap width, offset inside a card) that holds text:
 * grown by PHONE_TEXT.boxScale on the phone layout so enlarged text still fits.
 */
export function uiSize(size: number): number {
  return phoneLayout ? Math.round(size * PHONE_TEXT.boxScale) : size;
}
