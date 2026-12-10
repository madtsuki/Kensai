import { describe, expect, it } from "vitest";
import { isAdminAccount } from "./admin";

describe("isAdminAccount", () => {
  it("lets in a madtsuki account with the admin flag, whatever madtsuki says about its email", () => {
    expect(isAdminAccount({ isGuest: false }, true)).toBe(true);
  });

  it("keeps out accounts without the flag and every guest", () => {
    expect(isAdminAccount({ isGuest: false }, false)).toBe(false);
    expect(isAdminAccount({ isGuest: true }, true)).toBe(false);
  });
});
