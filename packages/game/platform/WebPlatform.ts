import type { RunEquipRequest } from "../shared/loot/runGear";
import type { ItemSlot } from "../shared/loot/catalog";
import type { HeroLoadouts } from "../shared/loot/loadouts";
import { ApiService, type LeaderboardBoard, type RunMode, type RunStartOptions } from "../services/ApiService";
import type { RunLog } from "../shared/runLog";
import type { CheckpointRequest } from "../shared/validation/checkpoints";
import { consentAllows } from "@kensai/settings/consent";
import { apiBaseUrl } from "@kensai/api-client/apiFetch";
import { MetaState } from "../state/MetaState";
import {
  AD_PLACEMENTS,
  InterstitialPacer,
  type AccountSignInMethod,
  type AdPlacement,
  type AdResult,
  type AnalyticsEvent,
  type PlatformAdapter,
} from "./PlatformAdapter";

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
  /** Our site shares the cookie session with the game, so sign-in is the site's redirect. */
  readonly accountSignIn: AccountSignInMethod = "redirect";
  private readonly pacer = new InterstitialPacer();

  constructor(
    private readonly ads: AdProvider | null,
    /** Checked before every ad call; injectable for tests. */
    private readonly adsAllowed: () => boolean = () => consentAllows("ads")
  ) {}

  async init(): Promise<void> {}

  /** Whether API calls can go out; on our site the session cookie is always there. */
  protected async online(): Promise<boolean> {
    return true;
  }

  async playerName(): Promise<string | null> {
    if (!(await this.online())) return null;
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
    return (await this.online()) ? ApiService.startRun(heroId, mode, options) : null;
  }

  async sendCheckpoint(runId: string, checkpoint: CheckpointRequest) {
    return (await this.online()) ? ApiService.sendCheckpoint(runId, checkpoint) : null;
  }

  async submitRun(runId: string, log: RunLog) {
    return (await this.online()) ? ApiService.completeRun(runId, log) : null;
  }

  async claimDoubleSouls(runId: string) {
    return (await this.online()) ? ApiService.claimDoubleSouls(runId) : null;
  }

  async getLeaderboard(board: LeaderboardBoard, mode: RunMode, limit: number, tier = 1) {
    return (await this.online()) ? ApiService.getLeaderboard({ board, mode, limit, tier }) : null;
  }

  async purchaseUnlock(unlockId: string) {
    return (await this.online()) ? ApiService.purchaseUnlock(unlockId) : null;
  }

  async getProfile() {
    return (await this.online()) ? ApiService.getProfile() : null;
  }

  async saveLoadoutSlot(heroId: string, slot: ItemSlot, itemId: string | null) {
    return (await this.online()) ? ApiService.saveLoadoutSlot(heroId, slot, itemId) : null;
  }

  async seedLoadouts(loadouts: HeroLoadouts) {
    return (await this.online()) ? ApiService.seedLoadouts(loadouts) : null;
  }

  async equipRunItem(runId: string, request: RunEquipRequest) {
    return (await this.online()) ? ApiService.equipRunItem(runId, request) : null;
  }

  async salvageItem(itemId: string) {
    return (await this.online()) ? ApiService.salvageItem(itemId) : null;
  }

  async getCodex() {
    return (await this.online()) ? ApiService.getCodex().catch(() => null) : null;
  }

  async getRunHistory() {
    return (await this.online()) ? ApiService.getRunHistory() : null;
  }

  async renameAccount(displayName: string) {
    return (await this.online()) ? ApiService.renameAccount(displayName) : null;
  }

  accountPageUrl(): string | null {
    return `${apiBaseUrl()}/profile`;
  }

  async startRedirectSignIn(returnPath: string): Promise<boolean> {
    if (!(await this.online())) return false;
    const url = await ApiService.startRedirectSignIn(returnPath).catch(() => null);
    if (url === null || typeof window === "undefined") return false;
    window.location.assign(url);
    return true;
  }

  async startDeviceSignIn() {
    return (await this.online()) ? ApiService.startDeviceSignIn() : null;
  }

  async pollDeviceSignIn(requestId: string) {
    return (await this.online()) ? ApiService.pollDeviceSignIn(requestId) : null;
  }

  /** On our site the site's user menu signs out (it must not leave a new guest behind). */
  async signOut(): Promise<boolean> {
    return false;
  }

  async track(events: readonly AnalyticsEvent[]): Promise<void> {
    if (events.length === 0 || !(await this.online())) return;
    await ApiService.trackEvents(events, this.id);
  }
}

/**
 * itch.io: the same game and server as our site, without ads. The game runs in
 * itch's iframe on another origin (*.itch.zone) where our cookies are blocked,
 * so it signs in as a guest on a bearer token, like the CrazyGames build. When
 * the API can't be reached (the zip opened from disk, no network), it plays
 * offline: runs aren't submitted and API features show "online only".
 */
export class ItchPlatform extends WebPlatform {
  override readonly id = "itch";
  /** itch's iframe can't use our cookies or leave the page: a device code instead. */
  override readonly accountSignIn: AccountSignInMethod = "device";
  private session: Promise<boolean> | null = null;

  constructor(
    /** Signs in and resolves false when the API is unreachable; injectable for tests. */
    private readonly signIn: () => Promise<boolean> = () => ApiService.ensureGuestSession()
  ) {
    super(null);
  }

  /** Signs in once; every API call waits for it, so even the first request carries the token. */
  protected override online(): Promise<boolean> {
    this.session ??= this.signIn();
    return this.session;
  }

  override async init(): Promise<void> {
    if (!(await this.online())) {
      console.warn("Kensai API unavailable; playing offline");
      return;
    }
    // No React GuestSession in the standalone build: load souls, unlocks and items for the menus.
    const profile = await ApiService.getProfile().catch(() => null);
    if (profile !== null) MetaState.get().applyServerProfile(profile);
  }

  /** itch players sign in on a bearer token; the site's cookie session would be someone else. */
  override accountPageUrl(): string | null {
    return null;
  }

  override async startRedirectSignIn(): Promise<boolean> {
    return false;
  }

  /** Ends the account's session; the next API call signs in as a new guest. */
  override async signOut(): Promise<boolean> {
    await ApiService.signOutBearer().catch(() => undefined);
    this.session = null;
    await this.init();
    return true;
  }
}
