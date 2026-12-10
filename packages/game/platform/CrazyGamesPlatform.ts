import type { RunEquipRequest } from "../shared/loot/runGear";
import type { ItemSlot } from "../shared/loot/catalog";
import type { HeroLoadouts } from "../shared/loot/loadouts";
import { ApiService, type LeaderboardBoard, type RunMode, type RunStartOptions } from "../services/ApiService";
import type { RunLog } from "../shared/runLog";
import type { CheckpointRequest } from "../shared/validation/checkpoints";
import {
  AD_PLACEMENTS,
  InterstitialPacer,
  type AccountSignInMethod,
  type AdPlacement,
  type AdResult,
  type AnalyticsEvent,
  type PlatformAdapter,
} from "./PlatformAdapter";

const SDK_URL = "https://sdk.crazygames.com/crazygames-sdk-v3.js";

/** The parts of the CrazyGames v3 SDK we use, checked at runtime (the SDK is untyped JS). */
interface CrazyAdCallbacks {
  adStarted?: () => void;
  adFinished?: () => void;
  adError?: (error: unknown) => void;
}

function getProperty(target: unknown, key: string): unknown {
  if (typeof target !== "object" || target === null) return undefined;
  return Reflect.get(target, key);
}

function callMethod(target: unknown, method: string, args: unknown[]): unknown {
  const fn = getProperty(target, method);
  if (typeof fn !== "function") return undefined;
  return Reflect.apply(fn, target, args);
}

function sdk(): unknown {
  if (typeof window === "undefined") return undefined;
  return getProperty(getProperty(window, "CrazyGames"), "SDK");
}

function loadScript(url: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = url;
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error(`Failed to load ${url}`));
    document.head.appendChild(script);
  });
}

/**
 * CrazyGames portal: their SDK for ads, gameplay events and user; our API for
 * runs and leaderboards (as a guest on a bearer token, so it works when the
 * iframe blocks our cookies and in the standalone upload on their origin).
 */
export class CrazyGamesPlatform implements PlatformAdapter {
  readonly id = "crazygames";
  private ready = false;
  private readonly pacer = new InterstitialPacer();

  async init(): Promise<void> {
    // Our API on a bearer token: portal iframes often block our cookies, and the
    // standalone upload runs on the portal's origin with no React GuestSession.
    const session = ApiService.ensureGuestSession();
    try {
      if (sdk() === undefined) await loadScript(SDK_URL);
      await callMethod(sdk(), "init", []);
      this.ready = true;
    } catch (error) {
      console.warn("CrazyGames SDK unavailable", error);
    }
    if (!(await session)) console.warn("Kensai API unavailable; playing offline");
  }

  async playerName(): Promise<string | null> {
    if (!this.ready) return null;
    try {
      const user = await callMethod(getProperty(sdk(), "user"), "getUser", []);
      const name = getProperty(user, "username");
      return typeof name === "string" ? name : null;
    } catch {
      return null;
    }
  }

  gameplayStart(): void {
    if (this.ready) callMethod(getProperty(sdk(), "game"), "gameplayStart", []);
  }

  gameplayStop(): void {
    if (this.ready) callMethod(getProperty(sdk(), "game"), "gameplayStop", []);
  }

  canShowRewarded(placement: AdPlacement): boolean {
    return this.ready && AD_PLACEMENTS.includes(placement);
  }

  showRewardedAd(placement: AdPlacement): Promise<AdResult> {
    if (!this.ready) return Promise.resolve("unavailable");
    return this.requestAd("rewarded", placement);
  }

  async showInterstitial(): Promise<void> {
    this.pacer.recordRunFinished();
    const now = Date.now();
    if (!this.ready || !this.pacer.shouldShow(now)) return;
    this.pacer.markShown(now);
    await this.requestAd("midgame", null);
  }

  private requestAd(type: "rewarded" | "midgame", placement: AdPlacement | null): Promise<AdResult> {
    return new Promise((resolve) => {
      const callbacks: CrazyAdCallbacks = {
        adFinished: () => resolve("completed"),
        adError: () => resolve(placement === null ? "skipped" : "unavailable"),
      };
      try {
        callMethod(getProperty(sdk(), "ad"), "requestAd", [type, callbacks]);
      } catch {
        resolve("unavailable");
      }
    });
  }

  startRun(heroId: string, mode: RunMode, options?: RunStartOptions) {
    return ApiService.startRun(heroId, mode, options).catch(() => null);
  }

  sendCheckpoint(runId: string, checkpoint: CheckpointRequest) {
    return ApiService.sendCheckpoint(runId, checkpoint).catch(() => null);
  }

  submitRun(runId: string, log: RunLog) {
    return ApiService.completeRun(runId, log).catch(() => null);
  }

  claimDoubleSouls(runId: string) {
    return ApiService.claimDoubleSouls(runId).catch(() => null);
  }

  getLeaderboard(board: LeaderboardBoard, mode: RunMode, limit: number, tier = 1) {
    return ApiService.getLeaderboard({ board, mode, limit, tier }).catch(() => null);
  }

  purchaseUnlock(unlockId: string) {
    return ApiService.purchaseUnlock(unlockId).catch(() => null);
  }

  getProfile() {
    return ApiService.getProfile().catch(() => null);
  }

  saveLoadoutSlot(heroId: string, slot: ItemSlot, itemId: string | null) {
    return ApiService.saveLoadoutSlot(heroId, slot, itemId).catch(() => null);
  }

  seedLoadouts(loadouts: HeroLoadouts) {
    return ApiService.seedLoadouts(loadouts).catch(() => null);
  }

  equipRunItem(runId: string, request: RunEquipRequest) {
    return ApiService.equipRunItem(runId, request).catch(() => null);
  }

  salvageItem(itemId: string) {
    return ApiService.salvageItem(itemId).catch(() => null);
  }

  getCodex() {
    return ApiService.getCodex().catch(() => null);
  }

  getRunHistory() {
    return ApiService.getRunHistory().catch(() => null);
  }

  /** Rename errors carry the reason, so they are not swallowed. */
  renameAccount(displayName: string) {
    return ApiService.renameAccount(displayName);
  }

  /** Portal players sign in on a bearer token; the site's cookie session would be someone else. */
  accountPageUrl(): string | null {
    return null;
  }

  /** The portal's iframe can't use our cookies or leave the page: a device code instead. */
  readonly accountSignIn: AccountSignInMethod = "device";

  async startRedirectSignIn(): Promise<boolean> {
    return false;
  }

  startDeviceSignIn() {
    return ApiService.startDeviceSignIn();
  }

  pollDeviceSignIn(requestId: string) {
    return ApiService.pollDeviceSignIn(requestId);
  }

  /** Ends the account's session and goes on as a new guest. */
  async signOut(): Promise<boolean> {
    await ApiService.signOutBearer().catch(() => undefined);
    await ApiService.ensureGuestSession();
    return true;
  }

  async track(events: readonly AnalyticsEvent[]): Promise<void> {
    await ApiService.trackEvents(events, "crazygames").catch(() => undefined);
  }
}
