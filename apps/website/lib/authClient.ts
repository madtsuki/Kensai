"use client";

import { anonymousClient } from "better-auth/client/plugins";
import { createAuthClient } from "better-auth/react";

/** Browser client for /api/auth (same origin, session cookie). */
export const authClient = createAuthClient({
  plugins: [anonymousClient()],
});

/** Error message from a Better Auth client call, for the forms. */
export function authErrorMessage(error: { readonly message?: string | undefined; readonly status: number } | null, fallback: string): string {
  if (error === null) return fallback;
  if (error.status === 429) return "Too many attempts. Wait a few minutes and try again.";
  return error.message || fallback;
}
