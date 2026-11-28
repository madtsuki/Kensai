import { beforeAll, describe, expect, it } from "vitest";
import { guestDisplayName, signGuestToken, verifyGuestToken } from "./guest";

describe("guest tokens", () => {
  beforeAll(() => {
    process.env.AUTH_SECRET = "test-secret";
  });

  it("round-trips a user id", () => {
    const token = signGuestToken("0f8fad5b-d9cb-469f-a165-70867728950e");
    expect(verifyGuestToken(token)).toBe("0f8fad5b-d9cb-469f-a165-70867728950e");
  });

  it("rejects tampered or malformed tokens", () => {
    const token = signGuestToken("user-a");
    expect(verifyGuestToken(token.replace("user-a", "user-b"))).toBeNull();
    expect(verifyGuestToken("no-signature")).toBeNull();
    expect(verifyGuestToken(`${token}x`)).toBeNull();
  });

  it("names guests Guest-XXXX", () => {
    expect(guestDisplayName()).toMatch(/^Guest-[0-9A-F]{4}$/);
  });
});
