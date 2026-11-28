# Error monitoring

Kensai reports errors to [Sentry](https://sentry.io) from the browser, API routes, server components and middleware. Without a DSN nothing is sent, so local runs and forks are silent.

## How it is wired

| Piece | File |
|-------|------|
| Browser init, game context on events | `apps/website/instrumentation-client.ts` |
| Server and edge init, uncaught request errors (`onRequestError`) | `apps/website/instrumentation.ts` |
| Shared options (errors only, no tracing or replay, `sendDefaultPii: false`) | `apps/website/lib/monitoring/options.ts` |
| PII scrubbing (emails, tokens, cookies, request bodies, IPs) | `apps/website/lib/monitoring/scrub.ts` |
| Caught 5xx in API routes (`handleRoute`) | `apps/website/lib/api.ts` → `apps/website/lib/monitoring/server.ts` |
| Game context seam (Phaser-free) | `packages/game/services/errorReporting.ts` |
| Build: source map upload, release per commit | `apps/website/next.config.ts` |
| Root layout errors | `apps/website/app/global-error.tsx` |

Uncaught errors and unhandled promise rejections inside Phaser scenes are caught by Sentry's global handlers. `packages/game/main.ts` registers a context provider, so every browser event carries the tags `scene`, `seed`, `floor`, `room` and `runId` (and a `game` context). Game code never imports Sentry: caught errors go through `reportError()` from `packages/game/services/errorReporting.ts`. The standalone build (`pnpm build:game`) registers no sink yet, so it logs to the console.

Events keep only the opaque user id (when set). Emails, `token=`/`password=` query values, bearer tokens, JWTs, guest tokens, cookies and request bodies are replaced with `[redacted]` before sending.

## Releases and source maps

`apps/website/next.config.ts` sets the release to `VERCEL_GIT_COMMIT_SHA`. With `SENTRY_AUTH_TOKEN`, `SENTRY_ORG` and `SENTRY_PROJECT` set at build time, the build uploads source maps for that release and deletes them from the deploy output, so stack traces are readable in Sentry but maps are not public.

## One-time setup (project owner)

1. Create a Sentry project (platform: Next.js).
2. In Vercel, set `NEXT_PUBLIC_SENTRY_DSN` (Production and Preview), plus `SENTRY_ORG`, `SENTRY_PROJECT` and `SENTRY_AUTH_TOKEN` (an org auth token with release and source map scopes).
3. Alerts (Sentry → Alerts):
   - **New issue:** issue alert, "A new issue is created", environment `production`, action: email or the Discord integration.
   - **Spike:** metric alert on number of errors, e.g. above 50 in 5 minutes, same actions.
4. Check the pipeline once after deploying (below), then unset `ENABLE_DEBUG_ERRORS`.

## Checking it end to end

- **API:** `GET /api/debug/error` (caught, 500) and `GET /api/debug/error?mode=uncaught`. In production it returns 404 unless `ENABLE_DEBUG_ERRORS=1`.
- **Scene:** in dev or e2e builds, start a run and call `window.__TEST__.throwSceneError()` in the console. The error should show up tagged with the scene, seed, floor and room.
- **Locally without Sentry:** point `NEXT_PUBLIC_SENTRY_DSN` at any local HTTP server (e.g. `http://key@localhost:9411/1`) and inspect the envelopes it receives.
