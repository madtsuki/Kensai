/** Sign-up sends this header to confirm the minimum age and terms (checked in lib/auth.ts). */
export const ACCEPT_TERMS_HEADER = "x-kensai-accept-terms";

/** Where Better Auth sends players after following an email link (see app/verify-email, app/reset-password). */
export const VERIFY_EMAIL_CALLBACK = "/verify-email?verified=1";
export const RESET_PASSWORD_PAGE = "/reset-password";

/** Messages for the error codes Better Auth appends to those links. */
export function emailLinkError(code: string): string {
  switch (code) {
    case "TOKEN_EXPIRED":
      return "This link has expired.";
    case "INVALID_TOKEN":
      return "This link is invalid or was already used.";
    case "USER_NOT_FOUND":
      return "This account no longer exists.";
    case "INVALID_USER":
      return "This link belongs to a different account. Sign out and open it again.";
    default:
      return "Could not use this link.";
  }
}
