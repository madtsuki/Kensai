import type { RunEquipRequest } from "../shared/loot/runGear";
import { ApiService, type LeaderboardBoard, type RunMode, type RunStartOptions } from "../services/ApiService";
import type { RunLog } from "../shared/runLog";
import type { CheckpointRequest } from "../shared/validation/checkpoints";
import { consentAllows } from "@kensai/settings/consent";
import { apiBaseUrl } from "@kensai/api-client/apiFetch";
import { AD_PLACEMENTS, InterstitialPacer, type AdPlacement, type AdResult, type AnalyticsEvent, type PlatformAdapter } from "./PlatformAdapter";

/**
 * Something that can play a video ad. The web build has no ad network yet:
 * `DemoAdProvider` (development only) stands in so placements can be tested.
 */
export interface AdProvider {
  rewarded(placement: AdPlacement): Promise<AdResult>;
  interstitial(): Promise<void>;
}

/** Simulated ad for local development: resolves as completed after a short wait. */
export class DemoAdProvider implements AdProvider {
  constructor(private readonly durationMs = 1500) {}

  rewarded(): Promise<AdResult> {
    return new Promise((resolve) => setTimeout(() => resolve("completed"), this.durationMs));
  }

  interstitial(): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, this.durationMs));
  }
}

/**
 * Our own site (Next.js + API). Ads only when an AdProvider is configured and
 * the player has consented to ads (never with Global Privacy Control).
 */
export class WebPlatform implements PlatformAdapter {
  readonly id: "web" | "itch" = "web";
  private readonly pacer = new InterstitialPacer();

  constructor(
    private readonly ads: AdProvider | null,
    /** itch.io builds have no server: runs stay local. */
    private readonly online = true,
    /** Checked before every ad call; injectable for tests. */
    private readonly adsAllowed: () => boolean = () => consentAllows("ads")
  ) {}

  async init(): Promise<void> {}

  async playerName(): Promise<string | null> {
    if (!this.online) return null;
    try {
      return (await ApiService.getProfile())?.displayName ?? null;
    } catch {
      return null;
    }
  }

  gameplayStart(): void {}

  gameplayStop(): void {}

  canShowRewarded(placement: AdPlacement): boolean {
    return this.ads !== null && AD_PLACEMENTS.includes(placement) && this.adsAllowed();
  }

  async showRewardedAd(placement: AdPlacement): Promise<AdResult> {
    if (this.ads === null || !this.adsAllowed()) return "unavailable";
    try {
      return await this.ads.rewarded(placement);
    } catch {
      return "unavailable";
    }
  }

  async showInterstitial(): Promise<void> {
    this.pacer.recordRunFinished();
    const now = Date.now();
    if (this.ads === null || !this.adsAllowed() || !this.pacer.shouldShow(now)) return;
    this.pacer.markShown(now);
    try {
      await this.ads.interstitial();
    } catch {
      // An ad failing must never block the game.
    }
  }

  async startRun(heroId: string, mode: RunMode, options?: RunStartOptions) {
    return this.online ? ApiService.startRun(heroId, mode, options) : null;
  }

  async sendCheckpoint(runId: string, checkpoint: CheckpointRequest) {
    return this.online ? ApiService.sendCheckpoint(runId, checkpoint) : null;
  }

  async submitRun(runId: string, log: RunLog) {
    return this.online ? ApiService.completeRun(runId, log) : null;
  }

  async claimDoubleSouls(runId: string) {
    return this.online ? ApiService.claimDoubleSouls(runId) : null;
  }

  async getLeaderboard(board: LeaderboardBoard, mode: RunMode, limit: number, tier = 1) {
    return this.online ? ApiService.getLeaderboard({ board, mode, limit, tier }) : null;
  }

  async purchaseUnlock(unlockId: string) {
    return this.online ? ApiService.purchaseUnlock(unlockId) : null;
  }

  async getProfile() {
    return this.online ? ApiService.getProfile() : null;
  }

  async equipRunItem(runId: string, request: RunEquipRequest) {
    return this.online ? ApiService.equipRunItem(runId, request) : null;
  }

  async salvageItem(itemId: string) {
    return this.online ? ApiService.salvageItem(itemId) : null;
  }

  async getCodex() {
    return this.online ? ApiService.getCodex().catch(() => null) : null;
  }

  async getRunHistory() {
    return this.online ? ApiService.getRunHistory() : null;
  }

  async renameAccount(displayName: string) {
    return this.online ? ApiService.renameAccount(displayName) : null;
  }

  accountPageUrl(): string | null {
    return this.online ? `${apiBaseUrl()}/kensai/profile` : null;
  }

  async track(events: readonly AnalyticsEvent[]): Promise<void> {
    if (!this.online || events.length === 0) return;
    await ApiService.trackEvents(events);
  }
}

/** itch.io: same game, no ads, no server (runs, souls and boards stay local). */
export class ItchPlatform extends WebPlatform {
  override readonly id = "itch";

  constructor() {
    super(null, false);
  }
}
