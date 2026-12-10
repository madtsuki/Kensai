# API, Database and Deploys

## Local database

`docker compose up -d` starts Postgres on `localhost:5432`. Put the connection string in `apps/website/.env.local` (Next reads env files from the app folder):

```
DATABASE_URL="postgresql://kensai:kensai@localhost:5432/kensai"
AUTH_SECRET="<openssl rand -base64 32>"
```

`pnpm dev` applies pending migrations before starting (if the database is down it warns and starts anyway). To migrate by hand, run `pnpm db:migrate`. Both read `DATABASE_URL` from the shell, falling back to `apps/website/.env.local`. `pnpm db:reset` wipes the local database `DATABASE_URL` points at (every table and the migration history; local hosts only) and migrates again (`packages/db/reset.mjs`).

Schema lives in `packages/db/schema.ts`. After changing it, run `pnpm db:create` to write a new SQL migration into `packages/db/migrations/`, review the SQL, and commit both.

## Environments

| Environment | Trigger | Database | `VERCEL_ENV` |
|-------------|---------|----------|--------------|
| Local | `pnpm dev` | Docker Postgres from `apps/website/.env.local` | unset (`local`) |
| Preview | Off: skipped by `scripts/vercel-ignore-build.sh` (remove its preview check to bring them back) | Neon branch per preview (Vercel–Neon integration) | `preview` |
| Production | A Release PR merged into `main` that bumps the website version; other pushes to `main` are skipped (`scripts/vercel-ignore-build.sh`) | Neon `main` branch | `production` |

### Migrations on deploy

Vercel runs `pnpm vercel-build` (see `apps/website/vercel.json`), which runs `packages/db/migrate.mjs` before `next build`:

- With `DATABASE_URL` set, pending migrations are applied to that environment's database. A failed migration fails the deploy, so broken schema never goes live.
- Without `DATABASE_URL`, preview and local builds skip migrating; production fails the build.

Each preview gets its own Neon branch, so a PR's migrations never touch production data.

### One-time setup (needs the project owner's accounts)

1. **Neon:** create a project (region close to the Vercel region). The default `main` branch is production.
2. **Vercel:** import the GitHub repo and set **Root Directory** to `apps/website` (keep "Include files outside the root directory" on: the app imports `packages/*`). Framework and build command come from `apps/website/vercel.json`.
3. **Integration:** install the Neon integration on the Vercel project and enable "Create a branch for each preview deployment". It sets `DATABASE_URL` per environment.
4. **Env vars** in Vercel (Production and Preview): `AUTH_SECRET`, `AUTH_URL` (the site URL), `NEXT_PUBLIC_PLATFORM=web`, `CORS_ALLOWED_ORIGINS` (portal origins, for CrazyGames). Optional: `NEXT_PUBLIC_DEMO_ADS`. See `apps/website/.env.example`.
5. **Domain:** add the custom domain in Vercel and set `AUTH_URL` to it for production.
6. Check `https://<deploy>/api/health` after the first deploy.

## Health check

`GET /api/health` returns the database status plus deploy info:

- `200 { ok: true, db: "connected", environment, commit }` – DB reachable
- `503 { ok: false, db: "not-configured", environment, commit }` – no `DATABASE_URL`
- `500 { ok: false, db: "error", environment, commit }` – DB error

`environment` is `VERCEL_ENV` (`local` when unset); `commit` is the short git SHA of the deploy.

## API route pattern

Route handlers live in `apps/website/app/api/<route>/route.ts` and use the helpers in `apps/website/lib/api.ts`:

```typescript
import { handleRoute, jsonError, readJson } from "@/lib/api";
import { getDb } from "@kensai/db";

export const dynamic = "force-dynamic";

export const POST = (request: Request) =>
  handleRoute(async () => {
    const json = await readJson(request);
    if (!json.ok) return jsonError(400, "Invalid JSON");
    const body = mySchema.safeParse(json.body);
    if (!body.success) return jsonError(400, "Invalid body");
    const db = getDb(); // throws DatabaseNotConfiguredError → handleRoute answers 503
    // ...
    return Response.json({ ok: true });
  });
```

Validate every request body with zod. Rate-limit write endpoints with `apps/website/lib/rateLimit.ts`.

## Authentication

[Better Auth](https://www.better-auth.com), configured in `apps/website/lib/auth.ts` and served at `/api/auth/*` (`apps/website/app/api/auth/[...all]/route.ts`). Sessions are rows in `sessions` (1 year, refreshed daily, no cookie cache), so signing out or deleting an account takes effect immediately.

madtsuki.com is the only account system. Kensai has no passwords, no email sign-up and no other OAuth providers; besides madtsuki accounts there are only guests.

- **Guests:** every visitor gets an anonymous user (`apps/website/components/GuestSession.tsx`). A first madtsuki sign-in moves the guest's runs, souls, unlocks, settings and events to the new account (`apps/website/lib/guestTransfer.ts`, called from the anonymous plugin's `onLinkAccount`, and by the device flow below) and deletes the guest. Signing in to an account that already has progress keeps that progress.
- **madtsuki, redirect** (`apps/website/lib/madtsukiOAuth.ts`): Kensai's server is a confidential OpenID Connect client of madtsuki through Better Auth's `genericOAuth` plugin (authorization code + PKCE, scopes `openid profile email offline_access`, ID tokens checked against the issuer's JWKS). Enabled when `MADTSUKI_CLIENT_ID`/`MADTSUKI_CLIENT_SECRET` are set; `MADTSUKI_ISSUER` (default `https://madtsuki.com/api/auth`) points it at another issuer, found through `<issuer>/.well-known/openid-configuration`. The redirect URI is `<AUTH_URL>/api/auth/callback/madtsuki`. The site's "Sign in with madtsuki" button (`components/MadtsukiSignInButton.tsx`) and the in-game button on our own site use it. The browser never sees madtsuki's session or tokens, only Kensai's session cookie.
- **madtsuki, device code** (`apps/website/lib/madtsukiDevice.ts`, `apps/website/lib/madtsukiDeviceRequests.ts`): builds hosted elsewhere (itch.io, CrazyGames) can't use the redirect, so Kensai's server runs the RFC 8628 device grant for them with the same client (client_secret_basic):
  - `POST /api/madtsuki/device` → `{ requestId, userCode, verificationUri, verificationUriComplete, interval, expiresIn }`. The device code stays on the server in `madtsuki_device_requests` with its expiry; `requestId` is an opaque id.
  - `POST /api/madtsuki/device/poll` `{ requestId }` → `{ status: "pending" | "slow_down" (with interval) | "denied" | "expired" | "error" (account_not_linked, email_not_found) }` or `{ status: "approved", token }`. Polling faster than the interval answers `slow_down` without asking madtsuki. On approval the server verifies the ID token (issuer, audience, JWKS), reads the profile from userinfo when the ID token has only the subject (madtsuki's do; userinfo must name the same `sub`), finds the user by the `accounts` row (`provider_id = madtsuki`, `account_id` = madtsuki's `sub`) or creates it, creates a Kensai session and returns its token (the bearer token). A guest bearer sent with the poll has its data moved to that account and is deleted.
  - Same shape as Blockbro's device routes. The game shows the code, opens `verificationUriComplete` (madtsuki.com/device) and polls (`packages/game/services/deviceSignIn.ts`).
- **Never by email:** accounts are keyed on madtsuki's user id, never joined by email (`accountLinking` off). madtsuki's `email_verified` is often false and is stored only for information. A madtsuki sign-in whose email already belongs to another Kensai user fails with `account_not_linked`.
- **Profile:** a new account takes madtsuki's name (cleaned up by the display-name rules) and picture once; later sign-ins don't overwrite them. Renames go through `/api/account`.
- **Bearer tokens (CrazyGames, itch.io):** portal builds sign in as a guest with `ApiService.ensureGuestSession()`, keep the token from the `set-auth-token` header and send `Authorization: Bearer`; a device sign-in replaces it with the account's token. `CORS_ALLOWED_ORIGINS` lists the origins allowed to call the API (`*.` matches subdomains).

Routes call `currentUser()` from `apps/website/lib/profiles.ts` (cookie or bearer token). `apps/website/middleware.ts` only checks that a credential is present on protected APIs and answers CORS preflights. Better Auth's `/update-user`, `/delete-user`, `/change-email`, `/link-social` and `/unlink-account` are disabled: renames and deletion go through `/api/account`.

### Register Kensai on madtsuki

From the madtsuki-website repo, against its production database:

```bash
pnpm oauth:client --owner <owner email> --name "Kensai" --first-party --secret --device \
  --redirect https://kensai.madtsuki.com/api/auth/callback/madtsuki --resource https://kensai.madtsuki.com
```

Put the printed `client_id` and `client_secret` in `MADTSUKI_CLIENT_ID` and `MADTSUKI_CLIENT_SECRET` on the server. madtsuki refuses `http://` redirect URIs for web clients, so a local Kensai can only use the device grant against a local madtsuki unless madtsuki allows insecure local redirects in development.

### Admins

`users.is_admin` opens `/admin`. There is no seeded admin: sign in with madtsuki once, then run `pnpm admin:grant` (`packages/db/grant-admin.mjs`), which marks the first madtsuki account in the local `DATABASE_URL` database as admin. `--email <address>` picks one, `--revoke` clears the flag, and `--remote --email <address>` is needed for a database that isn't on this machine.

### Account basics

- **Devices:** the profile page can sign out every other session.
- **Delete and export:** the profile page deletes the Kensai user (runs, profile, settings, sessions and sign-in accounts cascade; analytics events keep no user id; the madtsuki account stays) and downloads all stored data as JSON (no OAuth tokens).
- **Display names:** 3-20 characters, letters, numbers, spaces, `_` and `-`, no reserved prefixes (`Guest`, `Player-`, `Admin`...), basic profanity filter (`apps/website/lib/displayName.ts`). Leaderboards show the display name of every account.
- **Rate limits:** Better Auth limits `/sign-in/anonymous` and `/sign-in/social` per IP (`auth_rate_limits`, rules in `apps/website/lib/auth.ts`); the device routes have their own per-IP buckets (`rate_limits`).
