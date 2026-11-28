# API, Database and Deploys

## Local database

`docker compose up -d` starts Postgres on `localhost:5432`. Put the connection string in `apps/web/.env.local` (Next reads env files from the app folder):

```
DATABASE_URL="postgresql://kensai:kensai@localhost:5432/kensai"
AUTH_SECRET="<npx auth secret>"
```

Then apply migrations with `pnpm db:migrate` (it reads `DATABASE_URL` from the shell, e.g. `DATABASE_URL=... pnpm db:migrate`). `pnpm db:reset` wipes the volume and migrates again.

Schema lives in `packages/db/schema.ts`. After changing it, run `pnpm db:create` to write a new SQL migration into `packages/db/migrations/`, review the SQL, and commit both.

## Environments

| Environment | Trigger | Database | `VERCEL_ENV` |
|-------------|---------|----------|--------------|
| Local | `pnpm dev` | Docker Postgres from `apps/web/.env.local` | unset (`local`) |
| Preview | Every pull request | Neon branch per preview (Vercel–Neon integration) | `preview` |
| Production | Merge to `main` | Neon `main` branch | `production` |

### Migrations on deploy

Vercel runs `pnpm vercel-build` (see `apps/web/vercel.json`), which runs `packages/db/migrate.mjs` before `next build`:

- With `DATABASE_URL` set, pending migrations are applied to that environment's database. A failed migration fails the deploy, so broken schema never goes live.
- Without `DATABASE_URL`, preview and local builds skip migrating; production fails the build.

Each preview gets its own Neon branch, so a PR's migrations never touch production data.

### One-time setup (needs the project owner's accounts)

1. **Neon:** create a project (region close to the Vercel region). The default `main` branch is production.
2. **Vercel:** import the GitHub repo and set **Root Directory** to `apps/web` (keep "Include files outside the root directory" on: the app imports `packages/*`). Framework and build command come from `apps/web/vercel.json`.
3. **Integration:** install the Neon integration on the Vercel project and enable "Create a branch for each preview deployment". It sets `DATABASE_URL` per environment.
4. **Env vars** in Vercel (Production and Preview): `AUTH_SECRET`, `ADMIN_EMAILS`, `NEXT_PUBLIC_PLATFORM=web`. Optional: `NEXT_PUBLIC_DEMO_ADS`. See `apps/web/.env.example`.
5. **Domain:** add the custom domain in Vercel and set `AUTH_URL` to it for production.
6. Check `https://<deploy>/api/health` after the first deploy.

## Health check

`GET /api/health` returns the database status plus deploy info:

- `200 { ok: true, db: "connected", environment, commit }` – DB reachable
- `503 { ok: false, db: "not-configured", environment, commit }` – no `DATABASE_URL`
- `500 { ok: false, db: "error", environment, commit }` – DB error

`environment` is `VERCEL_ENV` (`local` when unset); `commit` is the short git SHA of the deploy.

## API route pattern

Route handlers live in `apps/web/app/api/<route>/route.ts` and use the helpers in `apps/web/lib/api.ts`:

```typescript
import { handleRoute, jsonError, readJson } from "@/lib/api";
import { getDb } from "@/lib/db";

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

Validate every request body with zod. Rate-limit write endpoints with `apps/web/lib/rateLimit.ts`.

## Authentication

NextAuth.js v5 with two Credentials providers:

- `credentials`: email and password accounts (`/sign-up`, `/sign-in`).
- `guest`: every visitor gets a guest user (`apps/web/components/GuestSession.tsx`); signing up upgrades the guest row in place.

- `google`, `discord`: enabled when `AUTH_GOOGLE_ID`/`AUTH_GOOGLE_SECRET` or `AUTH_DISCORD_ID`/`AUTH_DISCORD_SECRET` are set. An OAuth sign-in links to an existing identity, then to an account with the same verified email, then upgrades the current guest (`/api/auth/link-guest` sets a short-lived cookie before the redirect), else creates an account.

Routes call `auth()` from `@/auth` to read the current user.

### Account basics

- **Email:** `apps/web/lib/email.ts` sends through Resend when `RESEND_API_KEY` is set (`EMAIL_FROM` as sender; verify the sender domain in Resend). Without a key, local and preview servers print the email, including its link, to the server console. Production refuses to send.
- **Verification:** sign-up sends a link (24 h). Until verified, leaderboards show `Player-XXXX` instead of the chosen name. Resend from the profile page.
- **Password reset:** `/forgot-password` emails a single-use link (1 h). The endpoint answers the same for unknown emails. Redeeming it also verifies the email.
- **Delete and export:** the profile page deletes the user (runs, profile, settings, tokens and OAuth links cascade; analytics events keep no user id) and downloads all stored data as JSON.
- **Display names:** 3-20 characters, letters, numbers, spaces, `_` and `-`, no reserved prefixes (`Guest`, `Player-`, `Admin`...), basic profanity filter (`apps/web/lib/displayName.ts`).
- **Rate limits:** sign-in per IP and per email, reset per IP and per email, verification emails per user, token redemption per IP.
