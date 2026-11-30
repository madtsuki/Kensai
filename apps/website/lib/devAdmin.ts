/**
 * Local-dev admin account: `pnpm dev` seeds it (instrumentation.ts → lib/devSeed.ts), the
 * dev sign-in overlay (components/DevAdminOverlay.tsx) signs in with it, and isAdminEmail
 * treats it as an admin. Only under `next dev`; production and e2e builds never see it.
 * DEV_ADMIN=0 turns it off; DEV_ADMIN_EMAIL and DEV_ADMIN_PASSWORD override the defaults.
 */
export interface DevAdminCredentials {
  readonly email: string;
  readonly password: string;
  readonly displayName: string;
}

export function devAdminEnabled(): boolean {
  return process.env.NODE_ENV === "development" && process.env.DEV_ADMIN !== "0";
}

export function devAdminCredentials(): DevAdminCredentials {
  return {
    email: (process.env.DEV_ADMIN_EMAIL || "admin@kensai.test").trim().toLowerCase(),
    password: process.env.DEV_ADMIN_PASSWORD || "kensai-dev-admin",
    displayName: "DevAdmin",
  };
}

/** True for the dev admin's email while the dev admin is enabled. */
export function isDevAdminEmail(email: string): boolean {
  return devAdminEnabled() && email.trim().toLowerCase() === devAdminCredentials().email;
}
