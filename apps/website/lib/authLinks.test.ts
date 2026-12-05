import { describe, expect, it } from "vitest";
import { DEFAULT_SIGN_IN_CALLBACK, safeCallbackPath } from "@/lib/authLinks";

describe("safeCallbackPath", () => {
  it("keeps same-site paths", () => {
    expect(safeCallbackPath("/kensai/heroes")).toBe("/kensai/heroes");
    expect(safeCallbackPath("/kensai/heroes?hero=Monk#tree")).toBe("/kensai/heroes?hero=Monk#tree");
    expect(safeCallbackPath("/")).toBe("/");
  });

  it("falls back to the default when nothing was asked for", () => {
    expect(safeCallbackPath(null)).toBe(DEFAULT_SIGN_IN_CALLBACK);
  });

  it.each([
    "https://evil.example",
    "//evil.example",
    "/\\evil.example",
    "/\\/evil.example",
    "/\t/evil.example",
    "/\n/evil.example",
    "/ /evil.example",
    "/kensai\\..\\..",
    "javascript:alert(1)",
    "",
    "kensai",
  ])("refuses %j", (requested) => {
    expect(safeCallbackPath(requested)).toBe(DEFAULT_SIGN_IN_CALLBACK);
  });
});
