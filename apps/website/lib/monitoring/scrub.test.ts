import { describe, expect, it } from "vitest";
import { REDACTED, scrubEvent, scrubString } from "./scrub";
import { gameErrorTags, reportError, setErrorSink } from "@kensai/game/services/errorReporting";

describe("scrubString", () => {
  it("removes emails, tokens and bearer headers", () => {
    expect(scrubString("user ronin@example.com failed")).toBe(`user ${REDACTED} failed`);
    expect(scrubString("/reset-password?token=abc123XYZ&x=1")).toBe(`/reset-password?token=${REDACTED}&x=1`);
    expect(scrubString("Authorization: Bearer abc.def.ghi")).toBe(`Authorization: Bearer ${REDACTED}`);
    expect(scrubString("guest 2f1c8a6e-1111-4222-8333-944455556666.AbCdEfGhIjKlMnOpQrStUv")).toBe(`guest ${REDACTED}`);
  });

  it("keeps ordinary text, seeds and room ids", () => {
    expect(scrubString("Floor 3 room r-5 seed 9f2a")).toBe("Floor 3 room r-5 seed 9f2a");
  });
});

describe("scrubEvent", () => {
  it("keeps only the user id and drops cookies, bodies and sensitive keys", () => {
    const event = scrubEvent({
      message: "login failed for a@b.co",
      user: { id: "user-1", email: "a@b.co", ip_address: "1.2.3.4" },
      request: { url: "https://x.test/verify-email?token=secret-token", cookies: "authjs.session-token=abc", data: { password: "pw" } },
      extra: { password: "pw", nested: { email: "c@d.io", score: 10 } },
    });
    expect(event.message).toBe(`login failed for ${REDACTED}`);
    expect(event.user).toEqual({ id: "user-1" });
    expect(event.request?.cookies).toBeUndefined();
    expect(event.request?.data).toBe(REDACTED);
    expect(JSON.stringify(event)).not.toContain("secret-token");
    expect(event.extra).toEqual({ password: REDACTED, nested: { email: REDACTED, score: 10 } });
  });
});

describe("error reporting seam", () => {
  it("turns game context into string tags", () => {
    expect(gameErrorTags({ scenes: "DungeonScene,UIScene", runId: null, seed: "abc", floor: 2, room: "r3" })).toEqual({
      scene: "DungeonScene,UIScene",
      seed: "abc",
      floor: "2",
      room: "r3",
    });
  });

  it("sends caught errors to the registered sink", () => {
    const received: unknown[] = [];
    setErrorSink((error) => received.push(error));
    const error = new Error("boom");
    reportError(error);
    setErrorSink(null);
    expect(received).toEqual([error]);
  });
});
