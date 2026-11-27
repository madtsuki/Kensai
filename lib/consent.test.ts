import { describe, expect, it } from "vitest";
import { CONSENT_VERSION, resolveConsent } from "./consent";

const stored = (analytics: boolean, ads: boolean) => ({ version: CONSENT_VERSION, analytics, ads, decidedAt: "2026-11-27T00:00:00Z" });

describe("resolveConsent", () => {
  it("allows nothing until the player decides", () => {
    expect(resolveConsent({ stored: null, globalPrivacyControl: false })).toEqual({
      decided: false,
      analytics: false,
      ads: false,
      globalPrivacyControl: false,
    });
  });

  it("follows the stored choice", () => {
    expect(resolveConsent({ stored: stored(true, false), globalPrivacyControl: false })).toMatchObject({ decided: true, analytics: true, ads: false });
    expect(resolveConsent({ stored: stored(false, true), globalPrivacyControl: false })).toMatchObject({ analytics: false, ads: true });
  });

  it("keeps ads off under Global Privacy Control even after accepting", () => {
    expect(resolveConsent({ stored: stored(true, true), globalPrivacyControl: true })).toMatchObject({ analytics: true, ads: false });
  });

  it("asks again when the stored choice is from another version or malformed", () => {
    expect(resolveConsent({ stored: { ...stored(true, true), version: 0 }, globalPrivacyControl: false }).decided).toBe(false);
    expect(resolveConsent({ stored: "yes", globalPrivacyControl: false }).decided).toBe(false);
  });
});
