import { describe, expect, it } from "vitest";
import { AUTH_TOKEN_HEADER, corsHeaders, isOriginAllowed, parseAllowedOrigins } from "./cors";

const allowed = parseAllowedOrigins(" https://*.crazygames.com, http://localhost:4173/ ,");

describe("CORS origins", () => {
  it("parses a comma-separated list", () => {
    expect(allowed).toEqual(["https://*.crazygames.com", "http://localhost:4173"]);
  });

  it("matches exact origins and subdomain wildcards", () => {
    expect(isOriginAllowed("http://localhost:4173", allowed)).toBe(true);
    expect(isOriginAllowed("https://games.crazygames.com", allowed)).toBe(true);
    expect(isOriginAllowed("https://a.b.crazygames.com", allowed)).toBe(true);
  });

  it("rejects other origins, schemes, ports and look-alikes", () => {
    expect(isOriginAllowed("https://crazygames.com.evil.net", allowed)).toBe(false);
    expect(isOriginAllowed("https://evilcrazygames.com", allowed)).toBe(false);
    expect(isOriginAllowed("http://games.crazygames.com", allowed)).toBe(false);
    expect(isOriginAllowed("http://localhost:3000", allowed)).toBe(false);
    expect(isOriginAllowed("null", allowed)).toBe(false);
    expect(isOriginAllowed(null, allowed)).toBe(false);
  });

  it("allows the bearer header and exposes the new-token header, without credentials", () => {
    const headers = corsHeaders("https://games.crazygames.com", allowed);
    expect(headers?.["Access-Control-Allow-Origin"]).toBe("https://games.crazygames.com");
    expect(headers?.["Access-Control-Allow-Headers"]).toContain("Authorization");
    expect(headers?.["Access-Control-Expose-Headers"]).toBe(AUTH_TOKEN_HEADER);
    expect(headers).not.toHaveProperty("Access-Control-Allow-Credentials");
    expect(corsHeaders("https://evil.example", allowed)).toBeNull();
  });
});
