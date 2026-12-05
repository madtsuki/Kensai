/**
 * Local-dev admin account: `pnpm dev` seeds it (instrumentation.ts → lib/devSeed.ts), the
 * dev sign-in overlay (components/DevAdminOverlay.tsx) signs in with it, and the seed sets
 * its users.is_admin. Only under `next dev`; production and e2e builds never see it.
 * DEV_ADMIN=0 turns it off; DEV_ADMIN_EMAIL and DEV_ADMIN_PASSWORD override the defaults.
 * Its password is public (this file), so it is only ever seeded into a database on this
 * machine: a DATABASE_URL pointing anywhere else (e.g. pulled from Vercel) turns it off.
 */
export interface DevAdminCredentials {
  readonly email: string;
  readonly password: string;
  readonly displayName: string;
}

const LOCAL_DATABASE_HOSTS = new Set(["localhost", "127.0.0.1", "::1", "[::1]"]);

/** True only for a database URL whose host is this machine. */
export function isLocalDatabaseUrl(databaseUrl: string | undefined): boolean {
  if (!databaseUrl) return false;
  try {
    return LOCAL_DATABASE_HOSTS.has(new URL(databaseUrl).hostname.toLowerCase());
  } catch {
    return false;
  }
}

export function devAdminEnabled(): boolean {
  return (
    process.env.NODE_ENV === "development" &&
    process.env.DEV_ADMIN !== "0" &&
    !process.env.VERCEL &&
    isLocalDatabaseUrl(process.env.DATABASE_URL)
  );
}

export function devAdminCredentials(): DevAdminCredentials {
  return {
    email: (process.env.DEV_ADMIN_EMAIL || "admin@kensai.test").trim().toLowerCase(),
    password: process.env.DEV_ADMIN_PASSWORD || "kensai-dev-admin",
    displayName: "DevAdmin",
  };
}
