/** Where players land after signing in when no (safe) callback was given. */
export const DEFAULT_SIGN_IN_CALLBACK = "/game";

/** One path segment start, then no backslash, whitespace or control character anywhere. */
const SAFE_CALLBACK_PATH = /^\/(?![/\\])[^\\\s\p{Cc}]*$/u;

/**
 * A same-site path to send a player to after sign-in, or the default. Refuses anything a
 * browser could read as another host: `//evil`, `/\evil` (browsers treat a backslash as a
 * slash), and whitespace or control characters, which browsers strip from URLs (`/<tab>/evil`).
 */
export function safeCallbackPath(requested: string | null): string {
  if (requested === null) return DEFAULT_SIGN_IN_CALLBACK;
  return SAFE_CALLBACK_PATH.test(requested) ? requested : DEFAULT_SIGN_IN_CALLBACK;
}

/** Messages for the `?error=` codes Better Auth adds when a madtsuki sign-in fails. */
export function oauthErrorMessage(code: string): string {
  switch (code) {
    case "account_not_linked":
      return "Another Kensai account already uses this madtsuki account's email. Sign in with the madtsuki account you used before.";
    case "email_not_found":
      return "Your madtsuki account has no email address. Allow email access and try again.";
    case "access_denied":
      return "Sign-in was cancelled.";
    default:
      return "Sign in failed. Please try again.";
  }
}
