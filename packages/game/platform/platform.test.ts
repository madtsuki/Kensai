import { afterEach, describe, expect, it, vi } from "vitest";
import { INTERSTITIAL_AFTER_RUNS, INTERSTITIAL_MIN_GAP_MS, InterstitialPacer } from "./PlatformAdapter";
import { DemoAdProvider, ItchPlatform, WebPlatform } from "./WebPlatform";
import { analyticsBatchSchema } from "../shared/analytics";
import { ApiService } from "../services/ApiService";

describe("InterstitialPacer", () => {
  it("waits for a few runs, then caps frequency", () => {
    const pacer = new InterstitialPacer();
    for (let run = 1; run < INTERSTITIAL_AFTER_RUNS; run += 1) {
      pacer.recordRunFinished();
      expect(pacer.shouldShow(0)).toBe(false);
    }
    pacer.recordRunFinished();
    expect(pacer.shouldShow(0)).toBe(true);
    pacer.markShown(0);
    expect(pacer.shouldShow(INTERSTITIAL_MIN_GAP_MS - 1)).toBe(false);
    expect(pacer.shouldShow(INTERSTITIAL_MIN_GAP_MS)).toBe(true);
  });
});

describe("WebPlatform", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("has no rewarded ads without a provider", async () => {
    const platform = new WebPlatform(null);
    expect(platform.canShowRewarded("revive")).toBe(false);
    expect(await platform.showRewardedAd("revive")).toBe("unavailable");
  });

  it("completes demo rewarded ads", async () => {
    vi.useFakeTimers();
    const platform = new WebPlatform(new DemoAdProvider(100), () => true);
    expect(platform.canShowRewarded("doubleSouls")).toBe(true);
    const result = platform.showRewardedAd("doubleSouls");
    await vi.advanceTimersByTimeAsync(100);
    expect(await result).toBe("completed");
  });

  it("never calls the ad provider without ad consent", async () => {
    let calls = 0;
    const provider = {
      rewarded: async () => {
        calls += 1;
        return "completed" as const;
      },
      interstitial: async () => {
        calls += 1;
      },
    };
    const platform = new WebPlatform(provider, () => false);
    expect(platform.canShowRewarded("revive")).toBe(false);
    expect(await platform.showRewardedAd("revive")).toBe("unavailable");
    for (let run = 0; run < 5; run += 1) await platform.showInterstitial();
    expect(calls).toBe(0);
  });

});

describe("ItchPlatform", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("has no ads and no account page link", () => {
    const platform = new ItchPlatform(async () => true);
    expect(platform.id).toBe("itch");
    expect(platform.canShowRewarded("revive")).toBe(false);
    expect(platform.accountPageUrl()).toBeNull();
  });

  it("signs in once, before its first API call", async () => {
    const order: string[] = [];
    let signIns = 0;
    const platform = new ItchPlatform(async () => {
      signIns += 1;
      order.push("sign-in");
      return true;
    });
    const leaderboard = vi.spyOn(ApiService, "getLeaderboard").mockImplementation(async () => {
      order.push("leaderboard");
      return [];
    });
    expect(await platform.getLeaderboard("alltime", "standard", 10)).toEqual([]);
    await platform.getLeaderboard("weekly", "standard", 10);
    expect(signIns).toBe(1);
    expect(order).toEqual(["sign-in", "leaderboard", "leaderboard"]);
    expect(leaderboard).toHaveBeenCalledTimes(2);
  });

  it("plays offline when the API is unreachable", async () => {
    const startRun = vi.spyOn(ApiService, "startRun");
    const platform = new ItchPlatform(async () => false);
    expect(await platform.startRun("NinjaDark", "standard")).toBeNull();
    expect(await platform.getProfile()).toBeNull();
    expect(startRun).not.toHaveBeenCalled();
  });

  it("tags analytics with its platform", async () => {
    const track = vi.spyOn(ApiService, "trackEvents").mockResolvedValue(undefined);
    await new ItchPlatform(async () => true).track([{ name: "run_start", props: {} }]);
    expect(track).toHaveBeenCalledWith([{ name: "run_start", props: {} }], "itch");
  });
});

describe("analytics batch schema", () => {
  it("accepts known events and rejects unknown ones", () => {
    expect(analyticsBatchSchema.safeParse({ events: [{ name: "run_start", props: { hero: "NinjaDark" } }] }).success).toBe(true);
    expect(analyticsBatchSchema.safeParse({ events: [{ name: "credit_card", props: {} }] }).success).toBe(false);
  });
});
