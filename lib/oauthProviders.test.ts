import { describe, expect, it } from "vitest";
import { configuredOAuthProviders, enabledOAuthProviders } from "./oauthProviders";

describe("OAuth providers", () => {
  it("enables a provider only when both its id and secret are set", () => {
    const env = { AUTH_GOOGLE_ID: "id", AUTH_GOOGLE_SECRET: "secret", AUTH_DISCORD_ID: "only-id" };
    expect(configuredOAuthProviders(env)).toEqual({ google: { clientId: "id", clientSecret: "secret" } });
    expect(enabledOAuthProviders(env)).toEqual([{ id: "google", name: "Google" }]);
    expect(enabledOAuthProviders({})).toEqual([]);
  });
});
