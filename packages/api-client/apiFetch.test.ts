import { afterEach, describe, expect, it, vi } from "vitest";
import { apiFetch, apiUrl, clearAuthToken, readAuthToken, rememberAuthToken, storeAuthToken, type TokenStorage } from "./apiFetch";

function memoryStorage(): TokenStorage {
  const values = new Map<string, string>();
  return {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => void values.set(key, value),
    removeItem: (key) => void values.delete(key),
  };
}

describe("bearer token storage", () => {
  it("stores, reads and clears the token", () => {
    const storage = memoryStorage();
    expect(readAuthToken(storage)).toBeNull();
    storeAuthToken("abc", storage);
    expect(readAuthToken(storage)).toBe("abc");
    clearAuthToken(storage);
    expect(readAuthToken(storage)).toBeNull();
  });

  it("keeps the token from the set-auth-token header", () => {
    const storage = memoryStorage();
    rememberAuthToken(new Response(null, { headers: { "set-auth-token": "fresh" } }), storage);
    expect(readAuthToken(storage)).toBe("fresh");
    rememberAuthToken(new Response(null), storage);
    expect(readAuthToken(storage)).toBe("fresh");
  });

  it("survives storage that throws (sandboxed iframes)", () => {
    const broken: TokenStorage = {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("blocked");
      },
      removeItem: () => {
        throw new Error("blocked");
      },
    };
    expect(readAuthToken(broken)).toBeNull();
    expect(() => storeAuthToken("x", broken)).not.toThrow();
    expect(() => clearAuthToken(broken)).not.toThrow();
  });
});

describe("apiFetch", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("uses relative URLs and cookies on our own site", async () => {
    const fetchMock = vi.fn(async () => new Response("{}"));
    vi.stubGlobal("fetch", fetchMock);
    await apiFetch("/api/profile");
    expect(apiUrl("/api/profile")).toBe("/api/profile");
    expect(fetchMock).toHaveBeenCalledWith("/api/profile", expect.objectContaining({ credentials: "include" }));
  });

  it("uses the configured API origin without cookies for standalone builds", async () => {
    vi.stubEnv("NEXT_PUBLIC_API_BASE_URL", "https://kensai.example/");
    const fetchMock = vi.fn(async () => new Response("{}"));
    vi.stubGlobal("fetch", fetchMock);
    await apiFetch("/api/runs");
    expect(fetchMock).toHaveBeenCalledWith("https://kensai.example/api/runs", expect.objectContaining({ credentials: "omit" }));
  });
});
