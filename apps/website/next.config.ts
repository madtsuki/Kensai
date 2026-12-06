import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import type { NextConfig } from "next";
import { withSentryConfig } from "@sentry/nextjs/config";
import { allowedOriginsFromEnv } from "./lib/cors";
import { securityHeaders } from "./lib/securityHeaders";

const release = process.env.VERCEL_GIT_COMMIT_SHA ?? "";
const sentryAuthToken = process.env.SENTRY_AUTH_TOKEN;
/** Monorepo root. Set explicitly so Next never picks a lockfile further up (e.g. in a git worktree). */
const workspaceRoot = fileURLToPath(new URL("../..", import.meta.url));
/** The game's version (apps/kensai/package.json), shown on the game's main menu. */
const gameManifest: unknown = JSON.parse(readFileSync(new URL("../kensai/package.json", import.meta.url), "utf8"));
const gameVersion =
  typeof gameManifest === "object" && gameManifest !== null && "version" in gameManifest && typeof gameManifest.version === "string"
    ? gameManifest.version
    : "";

const nextConfig: NextConfig = {
  // Workspace packages ship TypeScript source; Next compiles them with the app.
  transpilePackages: ["@kensai/game", "@kensai/db", "@kensai/settings", "@kensai/api-client"],
  outputFileTracingRoot: workspaceRoot,
  turbopack: { root: workspaceRoot },
  env: {
    // Every deploy tags its errors with the commit it was built from.
    NEXT_PUBLIC_SENTRY_RELEASE: release,
    // Always defined so production bundles fold the debug-tools check to false
    // and drop the dev overlay (see game/main.ts).
    NEXT_PUBLIC_E2E: process.env.NEXT_PUBLIC_E2E ?? "",
    NEXT_PUBLIC_GAME_VERSION: gameVersion,
  },
  poweredByHeader: false,
  // The game shell used to live under /kensai; old links and installed home-screen apps still point there.
  async redirects() {
    return [
      { source: "/kensai", destination: "/game", permanent: true },
      { source: "/kensai/:path*", destination: "/:path*", permanent: true },
    ];
  },
  // Read at build time: changing CORS_ALLOWED_ORIGINS (also the framing allowlist) needs a redeploy.
  async headers() {
    return [{ source: "/:path*", headers: [...securityHeaders(allowedOriginsFromEnv())] }];
  },
};

/**
 * Source maps are uploaded to Sentry (and then deleted from the deploy) only
 * when SENTRY_AUTH_TOKEN, SENTRY_ORG and SENTRY_PROJECT are set, i.e. on Vercel.
 */
export default withSentryConfig(nextConfig, {
  ...(process.env.SENTRY_ORG ? { org: process.env.SENTRY_ORG } : {}),
  ...(process.env.SENTRY_PROJECT ? { project: process.env.SENTRY_PROJECT } : {}),
  ...(sentryAuthToken ? { authToken: sentryAuthToken } : {}),
  silent: !process.env.CI,
  telemetry: false,
  widenClientFileUpload: true,
  sourcemaps: {
    disable: !sentryAuthToken,
    deleteSourcemapsAfterUpload: true,
  },
  release: {
    ...(release ? { name: release } : {}),
    create: Boolean(sentryAuthToken && release),
  },
});
