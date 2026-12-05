import { describe, expect, it } from "vitest";
import { isGuestUser, nextGuestSessionStep, SESSION_CHECK_RETRIES, type SessionCheck } from "@/lib/guestSession";

const NO_SESSION: SessionCheck = { isPending: false, userId: null, failed: false, retriesUsed: 0, signingOut: false };

describe("nextGuestSessionStep", () => {
  it("syncs a signed-in user", () => {
    expect(nextGuestSessionStep({ ...NO_SESSION, userId: "user-1" })).toEqual({ kind: "sync", userId: "user-1" });
  });

  it("keeps a signed-in user when a later refetch fails", () => {
    expect(nextGuestSessionStep({ ...NO_SESSION, userId: "user-1", failed: true })).toEqual({ kind: "sync", userId: "user-1" });
  });

  it("waits while the session check is in flight", () => {
    expect(nextGuestSessionStep({ ...NO_SESSION, isPending: true })).toEqual({ kind: "wait" });
  });

  it("signs in as a guest only when the server answered with no session", () => {
    expect(nextGuestSessionStep(NO_SESSION)).toEqual({ kind: "sign-in-guest" });
  });

  it("never creates a guest after a failed session check", () => {
    for (let retriesUsed = 0; retriesUsed <= SESSION_CHECK_RETRIES + 1; retriesUsed += 1) {
      expect(nextGuestSessionStep({ ...NO_SESSION, failed: true, retriesUsed }).kind).not.toBe("sign-in-guest");
    }
  });

  it("retries a failed check with growing delays, then plays offline", () => {
    expect(nextGuestSessionStep({ ...NO_SESSION, failed: true, retriesUsed: 0 })).toEqual({ kind: "retry", delayMs: 500 });
    expect(nextGuestSessionStep({ ...NO_SESSION, failed: true, retriesUsed: 1 })).toEqual({ kind: "retry", delayMs: 1000 });
    expect(nextGuestSessionStep({ ...NO_SESSION, failed: true, retriesUsed: SESSION_CHECK_RETRIES })).toEqual({ kind: "offline" });
  });

  it("creates no guest while the player is signing out", () => {
    expect(nextGuestSessionStep({ ...NO_SESSION, signingOut: true })).toEqual({ kind: "wait" });
  });
});

describe("isGuestUser", () => {
  it("reads the anonymous plugin's flag", () => {
    expect(isGuestUser({ id: "guest", isAnonymous: true })).toBe(true);
    expect(isGuestUser({ id: "account", isAnonymous: false })).toBe(false);
    expect(isGuestUser({ id: "account", isAnonymous: null })).toBe(false);
    expect(isGuestUser({ id: "account" })).toBe(false);
  });
});
