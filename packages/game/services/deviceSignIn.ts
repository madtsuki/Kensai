import type { DeviceSignInPoll, DeviceSignInStart } from "./ApiService";

/**
 * Phaser-free device sign-in with madtsuki (builds hosted elsewhere): start a code on our
 * server, show it, poll until the player approves it at madtsuki.com/device. The scene supplies
 * the waiting (scene time) and draws each state.
 */

export type DeviceSignInState =
  | { readonly phase: "starting" }
  | { readonly phase: "waiting"; readonly code: DeviceSignInStart }
  | { readonly phase: "signed-in" }
  | { readonly phase: "cancelled" }
  | { readonly phase: "failed"; readonly message: string };

export interface DeviceSignInDeps {
  /** Null when offline. Throws when the server refuses. */
  readonly start: () => Promise<DeviceSignInStart | null>;
  /** Null when offline. */
  readonly poll: (requestId: string) => Promise<DeviceSignInPoll | null>;
  /** Resolves after `ms`. */
  readonly wait: (ms: number) => Promise<void>;
  readonly cancelled: () => boolean;
  readonly onState: (state: DeviceSignInState) => void;
}

/** Polls stop after this many failed requests in a row (network drops while the player approves). */
export const MAX_POLL_FAILURES = 3;

export const DEVICE_SIGN_IN_MESSAGES = {
  offline: "Signing in needs the Kensai server. Check your connection.",
  startFailed: "Could not start madtsuki sign-in. Try again later.",
  denied: "Sign-in was declined on madtsuki.com.",
  expired: "The code expired. Start again for a new one.",
  pollFailed: "Lost touch with the Kensai server. Try again.",
  accountNotLinked: "Another Kensai account already uses this madtsuki account's email.",
  noEmail: "Your madtsuki account has no email address.",
} as const;

function errorMessage(error: string): string {
  if (error === "account_not_linked") return DEVICE_SIGN_IN_MESSAGES.accountNotLinked;
  if (error === "email_not_found") return DEVICE_SIGN_IN_MESSAGES.noEmail;
  return DEVICE_SIGN_IN_MESSAGES.pollFailed;
}

/** Runs one device sign-in to its end; returns the last state. */
export async function runDeviceSignIn(deps: DeviceSignInDeps): Promise<DeviceSignInState> {
  const finish = (state: DeviceSignInState): DeviceSignInState => {
    deps.onState(state);
    return state;
  };
  deps.onState({ phase: "starting" });
  let code: DeviceSignInStart | null;
  try {
    code = await deps.start();
  } catch {
    return finish({ phase: "failed", message: DEVICE_SIGN_IN_MESSAGES.startFailed });
  }
  if (deps.cancelled()) return finish({ phase: "cancelled" });
  if (code === null) return finish({ phase: "failed", message: DEVICE_SIGN_IN_MESSAGES.offline });
  deps.onState({ phase: "waiting", code });

  const deadline = Date.now() + code.expiresIn * 1000;
  let intervalSeconds = code.interval;
  let failures = 0;
  for (;;) {
    await deps.wait(intervalSeconds * 1000);
    if (deps.cancelled()) return finish({ phase: "cancelled" });
    if (Date.now() > deadline) return finish({ phase: "failed", message: DEVICE_SIGN_IN_MESSAGES.expired });
    let result: DeviceSignInPoll | null;
    try {
      result = await deps.poll(code.requestId);
    } catch {
      failures += 1;
      if (failures >= MAX_POLL_FAILURES) return finish({ phase: "failed", message: DEVICE_SIGN_IN_MESSAGES.pollFailed });
      continue;
    }
    if (deps.cancelled()) return finish({ phase: "cancelled" });
    if (result === null) return finish({ phase: "failed", message: DEVICE_SIGN_IN_MESSAGES.offline });
    failures = 0;
    switch (result.status) {
      case "pending":
        break;
      case "slow_down":
        intervalSeconds = result.interval;
        break;
      case "approved":
        return finish({ phase: "signed-in" });
      case "denied":
        return finish({ phase: "failed", message: DEVICE_SIGN_IN_MESSAGES.denied });
      case "expired":
        return finish({ phase: "failed", message: DEVICE_SIGN_IN_MESSAGES.expired });
      case "error":
        return finish({ phase: "failed", message: errorMessage(result.error) });
      default: {
        const exhaustiveCheck: never = result;
        throw new Error(`Unhandled device sign-in poll: ${JSON.stringify(exhaustiveCheck)}`);
      }
    }
  }
}
