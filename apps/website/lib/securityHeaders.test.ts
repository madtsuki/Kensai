import { describe, expect, it } from "vitest";
import { frameAncestors, securityHeaders } from "./securityHeaders";

describe("securityHeaders", () => {
  it("lets only the site and portal origins frame the site", () => {
    expect(frameAncestors([])).toBe("'self'");
    expect(frameAncestors(["https://*.crazygames.com", "https://*.itch.zone"])).toBe(
      "'self' https://*.crazygames.com https://*.itch.zone"
    );
  });

  it("sends a frame-ancestors policy, nosniff and HSTS", () => {
    const headers = new Map(securityHeaders(["https://*.crazygames.com"]).map((header) => [header.key, header.value]));
    expect(headers.get("Content-Security-Policy")).toContain("frame-ancestors 'self' https://*.crazygames.com;");
    expect(headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(headers.get("Strict-Transport-Security")).toMatch(/^max-age=\d+/);
  });
});
