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

[Better Auth](https://www.better-auth.com), configured in `apps/website/lib/auth.ts` and served at `/api/auth/*` (`apps/website/app/api/auth/[...all]/route.ts`). Sessions are rows in `sessions` (1 year, refreshed daily, no cookie cache), so signing out, resetting a password or deleting an account takes effect immediately.

- **Email and password** (`/sign-up`, `/sign-in`): scrypt hashes in `accounts` (`provider_id = credential`). Sign-up requires the age and terms header (`ACCEPT_TERMS_HEADER` in `apps/website/lib/authLinks.ts`) and a valid display name.
- **Guests:** every visitor gets an anonymous user (`apps/website/components/GuestSession.tsx`). Signing up, or a first madtsuki/Google/Discord sign-in, moves the guest's runs, souls, unlocks, settings and events to the account (`apps/website/lib/guestTransfer.ts`, called from the anonymous plugin's `onLinkAccount`) and deletes the guest. Signing in to an account that already has progress keeps that progress.
- **Google, Discord:** enabled when `AUTH_GOOGLE_ID`/`AUTH_GOOGLE_SECRET` or `AUTH_DISCORD_ID`/`AUTH_DISCORD_SECRET` are set. A sign-in links to an existing account only when the provider says the email is verified. Provider names that break the name rules become `Player-XXXX`.
- **madtsuki** (`apps/website/lib/madtsukiOAuth.ts`): madtsuki.com is an OpenID Connect provider; Kensai is a confidential client of it through Better Auth's `genericOAuth` plugin (authorization code + PKCE, scopes `openid profile email offline_access`, ID tokens checked against the issuer's JWKS). Enabled when `MADTSUKI_CLIENT_ID`/`MADTSUKI_CLIENT_SECRET` are set; `MADTSUKI_ISSUER` (default `https://madtsuki.com/api/auth`) points it at another issuer, found through `<issuer>/.well-known/openid-configuration`. Register the redirect URI `<AUTH_URL>/api/auth/callback/madtsuki` (genericOAuth providers use the same `/callback/:id` route as Google and Discord). Kensai keeps its own users and sessions: madtsuki is one more sign-in method, rows in `accounts` with `provider_id = madtsuki`. madtsuki does not require email verification, so it is not a trusted provider: a madtsuki sign-in with an unverified email never joins an existing Kensai account of that email (`?error=account_not_linked`), and linking from the profile page needs a verified madtsuki email that matches the Kensai one. A new account takes madtsuki's name (cleaned up like any provider name) and picture once; later sign-ins don't overwrite them.
- **Linking:** the profile page's account card links any configured provider the account doesn't have yet (`authClient.linkSocial`); failures come back as `/profile?error=<code>` (messages in `oauthErrorMessage`, `apps/website/lib/authLinks.ts`).
- **Bearer tokens (CrazyGames, itch.io):** portal builds sign in as a guest with `ApiService.ensureGuestSession()`, keep the token from the `set-auth-token` header and send `Authorization: Bearer`. `CORS_ALLOWED_ORIGINS` lists the origins allowed to call the API (`*.` matches subdomains).

Routes call `currentUser()` from `apps/website/lib/profiles.ts` (cookie or bearer token). `apps/website/middleware.ts` only checks that a credential is present on protected APIs and answers CORS preflights. Better Auth's `/update-user`, `/delete-user` and `/change-email` are disabled: renames and deletion go through `/api/account`.

### Account basics

- **Email:** `apps/website/lib/email.ts` sends through Resend when `RESEND_API_KEY` is set (`EMAIL_FROM` as sender; verify the sender domain in Resend). Without a key, local and preview servers print the email, including its link, to the server console. Production refuses to send.
- **Verification:** sign-up sends a link (24 h) to `/api/auth/verify-email`, which redirects to `/verify-email`. Until verified, leaderboards show `Player-XXXX` instead of the chosen name. Resend from the profile page. Guests' placeholder emails are never mailed.
- **Password reset:** `/forgot-password` emails a link (1 h) that lands on `/reset-password?token=`. The endpoint answers the same for unknown emails. Resetting signs out every session and also verifies the email.
- **Devices:** the profile page can sign out every other session.
- **Delete and export:** the profile page deletes the user (runs, profile, settings, sessions and sign-in accounts cascade; analytics events keep no user id) and downloads all stored data as JSON (no password hashes or OAuth tokens).
- **Display names:** 3-20 characters, letters, numbers, spaces, `_` and `-`, no reserved prefixes (`Guest`, `Player-`, `Admin`...), basic profanity filter (`apps/website/lib/displayName.ts`).
- **Rate limits:** Better Auth limits each `/api/auth/*` path per IP (`auth_rate_limits`, rules in `apps/website/lib/auth.ts`); sign-in and password reset are also limited per email (`rate_limits`).
