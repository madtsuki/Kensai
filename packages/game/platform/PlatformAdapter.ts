import type { RunEquipRequest } from "../shared/loot/runGear";
import type { Loadout } from "../shared/loot/items";
import type { ItemSlot } from "../shared/loot/catalog";
import type { HeroLoadouts } from "../shared/loot/loadouts";
import type {
  CompleteRunResponse,
  DeviceSignInPoll,
  DeviceSignInStart,
  LeaderboardBoard,
  LeaderboardEntry,
  Profile,
  RunHistoryEntry,
  RunMode,
  RunStartOptions,
  StartRunResponse,
} from "../services/ApiService";
import type { RunLog } from "../shared/runLog";
import type { CodexResponse } from "../shared/loot/codex";
import type { CheckpointRequest } from "../shared/validation/checkpoints";
import type { CheckpointReply } from "../state/CheckpointQueue";

export const AD_PLACEMENTS = ["revive", "rerollDraft", "doubleSouls"] as const;
export type AdPlacement = (typeof AD_PLACEMENTS)[number];

export type AdResult = "completed" | "skipped" | "unavailable";

/**
 * How a player signs in to a madtsuki account from inside the game: `redirect` through our site's
 * sign-in (the page goes to madtsuki.com and back), `device` with a code approved at
 * madtsuki.com/device (builds hosted elsewhere, where our cookies don't work).
 */
export type AccountSignInMethod = "redirect" | "device";

export interface AnalyticsEvent {
  readonly name: string;
  readonly props: Readonly<Record<string, string | number | boolean>>;
}

/**
 * Everything the game needs from the place it runs (our website, itch.io, a
 * game portal). Scenes talk to the platform, never to ApiService directly.
 */
export interface PlatformAdapter {
  readonly id: "web" | "itch" | "crazygames";
  /** Called once at boot; loads SDKs. Never throws. */
  init(): Promise<void>;
  /** Display name to show, if the platform knows the player. */
  playerName(): Promise<string | null>;
  /** Gameplay started/stopped (portals use this for ad pacing and analytics). */
  gameplayStart(): void;
  gameplayStop(): void;

  canShowRewarded(placement: AdPlacement): boolean;
  showRewardedAd(placement: AdPlacement): Promise<AdResult>;
  /** Between runs only; implementations cap the frequency. */
  showInterstitial(): Promise<void>;

  startRun(heroId: string, mode: RunMode, options?: RunStartOptions): Promise<StartRunResponse | null>;
  /** Live room enter/clear report for ranked runs; null when offline or signed out. */
  sendCheckpoint(runId: string, checkpoint: CheckpointRequest): Promise<CheckpointReply | null>;
  submitRun(runId: string, log: RunLog): Promise<CompleteRunResponse | null>;
  claimDoubleSouls(runId: string): Promise<{ readonly souls: number } | null>;
  getLeaderboard(board: LeaderboardBoard, mode: RunMode, limit: number, tier?: number): Promise<LeaderboardEntry[] | null>;
  purchaseUnlock(unlockId: string): Promise<Profile | null>;
  /** The signed-in player's profile; null when offline or signed out. */
  getProfile(): Promise<Profile | null>;
  /** Turn an owned item into souls; null when offline or signed out. */
  salvageItem(itemId: string): Promise<{ readonly souls: number; readonly profile: Profile } | null>;
  /** Save one slot of a hero's gear for its next run; every hero's loadout, null when offline or signed out. */
  saveLoadoutSlot(heroId: string, slot: ItemSlot, itemId: string | null): Promise<HeroLoadouts | null>;
  /** Fill an empty server copy of the loadouts with this device's; the server's copy, null when offline. */
  seedLoadouts(loadouts: HeroLoadouts): Promise<HeroLoadouts | null>;
  /** Change one slot of a ranked run's gear (Armory in the pause menu); the run's loadout, null when offline. Throws ApiError when refused. */
  equipRunItem(runId: string, request: RunEquipRequest): Promise<Loadout | null>;
  /** Mythic supply, holders and latest finds; null when offline. */
  getCodex(): Promise<CodexResponse | null>;
  /** The player's last 25 runs; null when offline or signed out. */
  getRunHistory(): Promise<RunHistoryEntry[] | null>;
  /** Change the display name (accounts only); throws ApiError with the reason when refused. */
  renameAccount(displayName: string): Promise<string | null>;
  /** Our website's account page, for what stays on the site (other devices, export, delete); null where there is none. */
  accountPageUrl(): string | null;
  /** How this build signs in with madtsuki. */
  readonly accountSignIn: AccountSignInMethod;
  /** `redirect` builds: sends the page to madtsuki and back to `returnPath`; false when it could not start. */
  startRedirectSignIn(returnPath: string): Promise<boolean>;
  /** `device` builds: a code for the player to approve; throws ApiError when refused, null when offline. */
  startDeviceSignIn(): Promise<DeviceSignInStart | null>;
  /** `device` builds: one poll; on approval the session is the account's from now on. Null when offline. */
  pollDeviceSignIn(requestId: string): Promise<DeviceSignInPoll | null>;
  /** `device` builds: signs out of the account and goes on as a new guest; false where the site handles it. */
  signOut(): Promise<boolean>;
  track(events: readonly AnalyticsEvent[]): Promise<void>;
}

/** Minimum gap between interstitials, and never before this many finished runs. */
export const INTERSTITIAL_MIN_GAP_MS = 3 * 60 * 1000;
export const INTERSTITIAL_AFTER_RUNS = 2;

/** Frequency cap shared by platforms that show interstitials. */
export class InterstitialPacer {
  private lastShownAt = Number.NEGATIVE_INFINITY;
  private runsFinished = 0;

  recordRunFinished(): void {
    this.runsFinished += 1;
  }

  shouldShow(now: number): boolean {
    return this.runsFinished >= INTERSTITIAL_AFTER_RUNS && now - this.lastShownAt >= INTERSTITIAL_MIN_GAP_MS;
  }

  markShown(now: number): void {
    this.lastShownAt = now;
  }
}
