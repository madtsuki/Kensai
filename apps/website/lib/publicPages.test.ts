import { describe, expect, it } from "vitest";
import { isGameShellPath, isPublicKensaiPath } from "@/lib/publicPages";

describe("isGameShellPath", () => {
  it("matches the game-shell pages and their subpaths", () => {
    expect(isGameShellPath("/game")).toBe(true);
    expect(isGameShellPath("/profile")).toBe(true);
    expect(isGameShellPath("/heroes/anything")).toBe(true);
  });

  it("leaves other site pages alone", () => {
    for (const pathname of ["/", "/privacy", "/sign-in", "/gamer", "/admin", "/statsx"]) {
      expect(isGameShellPath(pathname)).toBe(false);
    }
  });
});

describe("isPublicKensaiPath", () => {
  it("opens about, heroes and items without a session", () => {
    expect(isPublicKensaiPath("/about")).toBe(true);
    expect(isPublicKensaiPath("/heroes")).toBe(true);
    expect(isPublicKensaiPath("/items")).toBe(true);
  });

  it("keeps the game and profile behind a guest session", () => {
    expect(isPublicKensaiPath("/game")).toBe(false);
    expect(isPublicKensaiPath("/profile")).toBe(false);
    expect(isPublicKensaiPath(null)).toBe(false);
  });
});
