import { describe, expect, it } from "vitest";
import {
  containsProfanity,
  displayNameFromProvider,
  guestDisplayName,
  maskedDisplayName,
  sanitizeDisplayName,
  validateDisplayName,
} from "./displayName";
import { appBaseUrl } from "./email";

describe("validateDisplayName", () => {
  it("accepts plain names and tidies whitespace", () => {
    expect(validateDisplayName("  Ronin  Blade ")).toEqual({ ok: true, name: "Ronin Blade" });
    expect(validateDisplayName("ash_99-x")).toEqual({ ok: true, name: "ash_99-x" });
  });

  it("enforces length and characters", () => {
    expect(validateDisplayName("ab").ok).toBe(false);
    expect(validateDisplayName("a".repeat(21)).ok).toBe(false);
    expect(validateDisplayName("<script>").ok).toBe(false);
    expect(validateDisplayName("-edge").ok).toBe(false);
    expect(validateDisplayName("émile").ok).toBe(false);
  });

  it("reserves generated and staff-looking prefixes", () => {
    expect(validateDisplayName("Guest-ABCD").ok).toBe(false);
    expect(validateDisplayName("Player-1234").ok).toBe(false);
    expect(validateDisplayName("Admin").ok).toBe(false);
  });

  it("blocks profanity, including leetspeak and repeats", () => {
    expect(containsProfanity("sh1t")).toBe(true);
    expect(containsProfanity("FFUUCCKK")).toBe(true);
    expect(containsProfanity("big ass")).toBe(true);
    expect(validateDisplayName("b1tch_slayer").ok).toBe(false);
  });

  it("does not flag normal words that contain short blocked words", () => {
    expect(containsProfanity("Cassandra")).toBe(false);
    expect(containsProfanity("Scunthorpe Glass")).toBe(false);
    expect(containsProfanity("Peacock")).toBe(false);
  });
});

describe("sanitizeDisplayName", () => {
  it("turns provider names into valid names or null", () => {
    expect(sanitizeDisplayName("José Álvarez")).toBe("Jose Alvarez");
    expect(sanitizeDisplayName("✨✨")).toBeNull();
  });

  it("masks unverified names with a stable id prefix", () => {
    expect(maskedDisplayName("abcd1234-0000")).toBe("Player-ABCD");
  });
});

describe("account helpers", () => {
  it("names guests Guest-XXXX", () => {
    expect(guestDisplayName()).toMatch(/^Guest-[0-9A-F]{4}$/);
  });

  it("cleans up OAuth names or generates one", () => {
    expect(displayNameFromProvider("Ronin Blade!")).toBe("Ronin Blade");
    expect(displayNameFromProvider("x")).toMatch(/^Player-[0-9A-F]{4}$/);
    expect(displayNameFromProvider(null)).toMatch(/^Player-[0-9A-F]{4}$/);
  });

  it("prefers the configured URL over the request host for email links", () => {
    const previous = process.env.AUTH_URL;
    process.env.AUTH_URL = "https://play.example.com/";
    expect(appBaseUrl(new Request("https://evil.example.net/api"))).toBe("https://play.example.com");
    if (previous === undefined) delete process.env.AUTH_URL;
    else process.env.AUTH_URL = previous;
  });
});
