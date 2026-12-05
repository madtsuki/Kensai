"use client";

import { anonymousClient } from "better-auth/client/plugins";
import { createAuthClient } from "better-auth/react";

/** Browser client for /api/auth (same origin, session cookie). */
export const authClient = createAuthClient({
  plugins: [anonymousClient()],
});

let signingOut = false;

/** True once the player chose to sign out: `GuestSession` must not sign this page in as a new guest. */
export function isSigningOut(): boolean {
  return signingOut;
}

/** Signs out, then loads `path` (a full page load, so no page keeps the old session in memory). */
export async function signOutAndLeave(path: string): Promise<void> {
  signingOut = true;
  try {
    await authClient.signOut();
  } finally {
    window.location.assign(path);
  }
}

/** Error message from a Better Auth client call, for the forms. */
export function authErrorMessage(error: { readonly message?: string | undefined; readonly status: number } | null, fallback: string): string {
  if (error === null) return fallback;
  if (error.status === 429) return "Too many attempts. Wait a few minutes and try again.";
  return error.message || fallback;
}
