import { describe, expect, it } from "vitest";
import { shouldTransferGuest } from "./guestTransfer";

describe("shouldTransferGuest", () => {
  it("moves progress to a fresh account", () => {
    expect(shouldTransferGuest({ guestId: "guest", newUserId: "account", newUserHasProfile: false })).toBe(true);
  });

  it("keeps an existing account's progress", () => {
    expect(shouldTransferGuest({ guestId: "guest", newUserId: "account", newUserHasProfile: true })).toBe(false);
  });

  it("does nothing when the guest is the same user", () => {
    expect(shouldTransferGuest({ guestId: "same", newUserId: "same", newUserHasProfile: false })).toBe(false);
  });
});
