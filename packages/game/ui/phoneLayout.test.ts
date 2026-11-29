import { describe, expect, it } from "vitest";
import { parseFontPx, phoneFontSize, uiFontSize, uiSize } from "./phoneLayout";
import { PHONE_TEXT } from "../config/ui";

describe("phoneFontSize", () => {
  it("raises small text to the readable floor", () => {
    expect(phoneFontSize(8)).toBe(PHONE_TEXT.minPx);
    expect(phoneFontSize(9)).toBe(PHONE_TEXT.minPx);
  });

  it("grows mid sizes by the factor", () => {
    expect(phoneFontSize(12)).toBe(Math.round(12 * PHONE_TEXT.factor));
    expect(phoneFontSize(16)).toBe(Math.round(16 * PHONE_TEXT.factor));
  });

  it("caps growth and leaves large titles alone", () => {
    expect(phoneFontSize(24)).toBe(PHONE_TEXT.capPx);
    expect(phoneFontSize(38)).toBe(38);
    expect(phoneFontSize(104)).toBe(104);
  });

  it("never shrinks text", () => {
    for (let px = 6; px <= 120; px += 1) expect(phoneFontSize(px)).toBeGreaterThanOrEqual(px);
  });
});

describe("parseFontPx", () => {
  it("reads pixel sizes and rejects other units", () => {
    expect(parseFontPx("13px")).toBe(13);
    expect(parseFontPx("10.5px")).toBe(10.5);
    expect(parseFontPx(18)).toBe(18);
    expect(parseFontPx("1.2em")).toBeNull();
  });
});

describe("desktop layout (no touch screen in tests)", () => {
  it("keeps sizes unchanged", () => {
    expect(uiFontSize("12px")).toBe("12px");
    expect(uiSize(150)).toBe(150);
  });
});
