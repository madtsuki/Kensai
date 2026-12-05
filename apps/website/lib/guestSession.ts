/**
 * When a browser gets a guest session (shared by `GuestSession` and the
 * server's guard on `/sign-in/anonymous`). A guest sign-in replaces the
 * browser's session cookie, so it may only happen when the server said there
 * is no session: never after a failed session check, which can hide a signed-in
 * account (cold database, network drop, rate limit).
 */

/** Error code of a guest sign-in refused because the browser holds an account session. */
export const ALREADY_SIGNED_IN = "ALREADY_SIGNED_IN";

/** Failed session checks retried before the game plays offline (no guest is created). */
export const SESSION_CHECK_RETRIES = 3;

const RETRY_BASE_DELAY_MS = 500;

/** Better Auth's `isAnonymous` user field (the anonymous plugin), true for guests. */
export function isGuestUser(user: object): boolean {
  return "isAnonymous" in user && user.isAnonymous === true;
}

export interface SessionCheck {
  /** The session request is in flight and there is no session data yet. */
  readonly isPending: boolean;
  readonly userId: string | null;
  /** The last session request failed (network, 5xx, 429): the browser may still hold an account session. */
  readonly failed: boolean;
  /** Retries already spent on failed session checks. */
  readonly retriesUsed: number;
  /** The player chose to sign out and the page is leaving: no new guest. */
  readonly signingOut: boolean;
}

export type GuestSessionStep =
  | { readonly kind: "wait" }
  | { readonly kind: "sync"; readonly userId: string }
  | { readonly kind: "retry"; readonly delayMs: number }
  | { readonly kind: "offline" }
  | { readonly kind: "sign-in-guest" };

export function nextGuestSessionStep(check: SessionCheck): GuestSessionStep {
  if (check.userId !== null) return { kind: "sync", userId: check.userId };
  if (check.isPending || check.signingOut) return { kind: "wait" };
  if (check.failed) {
    return check.retriesUsed < SESSION_CHECK_RETRIES
      ? { kind: "retry", delayMs: RETRY_BASE_DELAY_MS * 2 ** check.retriesUsed }
      : { kind: "offline" };
  }
  return { kind: "sign-in-guest" };
}
