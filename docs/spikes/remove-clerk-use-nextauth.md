# Spike: Remove Clerk and Use NextAuth.js Instead

**Date:** 2026-03-06  
**Status:** Implemented — 2026-03-06  
**Related:** `middleware.ts`, `app/layout.tsx`, `app/api/*`, `docs/API_AND_DATABASE.md`, [server-authoritative-architecture.md](./server-authoritative-architecture.md)

---

## Problem Statement

The app currently uses **Clerk** for authentication. We want to evaluate migrating to **NextAuth.js** instead. This spike explores:

1. What Clerk does today and where it's used
2. What NextAuth.js offers and how it differs
3. Migration effort, risks, and data considerations
4. Recommended approach if we proceed

---

## 1. Current Clerk Usage

### 1.1 Dependencies

| Package | Purpose |
|---------|---------|
| `@clerk/nextjs` | Server/client auth, middleware, `auth()`, `clerkClient`, `UserButton`, `ClerkProvider` |
| `@clerk/elements` | Custom sign-in/sign-up UI components (email, password, OTP, etc.) |

### 1.2 Integration Points

| Location | Usage |
|----------|-------|
| `middleware.ts` | `clerkMiddleware` + `createRouteMatcher` to protect `/kensai(.*)`, `/api/sessions(.*)`, `/api/scores(.*)` |
| `app/layout.tsx` | `ClerkProvider` wraps the app |
| `app/page.tsx` | `SignedIn`, `SignedOut`, `UserButton` for home page auth UI |
| `app/kensai/layout.tsx` | `auth()` for server-side check, `UserButton` in header |
| `app/sign-in/[[...sign-in]]/page.tsx` | Full custom sign-in UI using `@clerk/elements` |
| `app/sign-up/[[...sign-up]]/page.tsx` | Full custom sign-up UI using `@clerk/elements` |
| `app/api/sessions/route.ts` | `auth()` → `userId` for creating game sessions |
| `app/api/scores/route.ts` | `auth()` → `userId` for validating and storing scores |
| `app/api/rounds/route.ts` | `auth()` → `userId` for round data |
| `app/api/leaderboard/route.ts` | `clerkClient().users.getUserList()` to fetch display names for leaderboard entries |

### 1.3 Environment Variables

```
NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=
CLERK_SECRET_KEY=
NEXT_PUBLIC_CLERK_SIGN_IN_URL=/sign-in
NEXT_PUBLIC_CLERK_SIGN_UP_URL=/sign-up
NEXT_PUBLIC_CLERK_AFTER_SIGN_IN_URL=/kensai
NEXT_PUBLIC_CLERK_AFTER_SIGN_UP_URL=/kensai
```

### 1.4 Data Model

- `sessions.userId` and `scores.userId` store **Clerk user IDs** (e.g. `user_2abc123...`)
- Leaderboard fetches display names from Clerk's API via `clerkClient().users.getUserList()`

---

## 2. NextAuth.js Overview

### 2.1 What It Is

- Open-source authentication library for Next.js
- Supports many providers: Credentials, Google, GitHub, Discord, etc.
- Session strategies: JWT (stateless) or database (stateful)
- No hosted user directory — you own the user data

### 2.2 Key Differences from Clerk

| Aspect | Clerk | NextAuth.js |
|--------|-------|-------------|
| **Hosting** | SaaS (Clerk hosts users, sessions) | Self-hosted (you store users/sessions) |
| **User directory** | Clerk API (`clerkClient`) | Your database |
| **UI** | Pre-built components + Elements | You build or use adapters |
| **Cost** | Free tier, then paid | Free (no per-user fees) |
| **Customization** | Limited to Clerk's model | Full control |
| **Migration** | N/A | Need to migrate users if any exist |

### 2.3 NextAuth.js v5 (Auth.js)

NextAuth v5 (Auth.js) is the current major version:

- App Router–first
- Simpler API: `auth()` for server, `useSession()` for client
- Middleware support via `auth.config.ts`
- Adapters for Drizzle, Prisma, etc.

---

## 3. Migration Scope

### 3.1 What Must Change

| Component | Current (Clerk) | Target (NextAuth) |
|-----------|-----------------|-------------------|
| Middleware | `clerkMiddleware` + route matcher | NextAuth middleware / `auth.config.ts` |
| Root layout | `ClerkProvider` | `SessionProvider` (or none if using server components) |
| Sign-in page | `@clerk/elements` custom UI | Custom form + `signIn()` or Credentials provider |
| Sign-up page | `@clerk/elements` custom UI | Custom form + user creation + `signIn()` |
| API routes | `auth()` from `@clerk/nextjs/server` | `auth()` from NextAuth |
| User display | `UserButton`, `clerkClient().users.getUserList()` | Custom component + query your `users` table |
| User ID in DB | Clerk `user_xxx` | NextAuth `userId` (provider-specific, e.g. `google-oauth2|123`) or custom `users.id` |

### 3.2 Database Changes

**New tables required:**

- `users` — id, email, name, image, etc. (if using database session strategy)
- `accounts` — OAuth provider links (if using OAuth)
- `sessions` — NextAuth sessions (if using database strategy; **conflicts with existing `sessions` table**)

**Critical:** The app already has a `sessions` table for **game sessions**. NextAuth's database adapter also uses a `sessions` table for **auth sessions**. You must either:

- Rename one (e.g. `game_sessions` vs `auth_sessions`), or
- Use JWT strategy so NextAuth doesn't need a sessions table

**Recommendation:** Use **JWT strategy** to avoid table name collision and keep the existing `sessions`/`scores` schema. Store a stable `userId` in JWT (e.g. from your own `users` table) and use that in `scores.userId` and `sessions.userId`.

### 3.3 Leaderboard Display Names

Today: Clerk provides usernames via `clerkClient().users.getUserList()`.

With NextAuth: You must store display names yourself. Options:

1. **Credentials provider** — store name/email in your `users` table at sign-up
2. **OAuth provider** — use `profile.name`, `profile.email` from the provider in the `signIn` callback and persist to `users`
3. **Adapter** — Drizzle/Prisma adapter can auto-create users from OAuth profiles

The leaderboard route would then `SELECT` from your `users` table instead of calling Clerk.

---

## 4. Effort Estimate

| Task | Effort | Notes |
|------|--------|-------|
| Install NextAuth, remove Clerk deps | Low | `pnpm remove @clerk/nextjs @clerk/elements` |
| Add `users` table + migration | Low | Drizzle schema, run migration |
| Configure NextAuth (auth.config.ts, route handlers) | Medium | Providers, callbacks, JWT vs DB |
| Replace middleware | Low | NextAuth middleware pattern |
| Replace sign-in/sign-up pages | Medium–High | Rebuild forms; Credentials vs OAuth UX |
| Update API routes (auth → userId) | Low | Swap `auth()` import, adjust `userId` shape |
| Update leaderboard to use `users` table | Medium | Query users by IDs, handle missing |
| Replace `UserButton` with custom component | Low | Simple dropdown/sign-out |
| Update `.env.example`, docs | Low | Remove Clerk vars, add NextAuth vars |
| **User migration** | High (if users exist) | Export from Clerk, import to `users`, map IDs |

**Total:** Roughly 1–2 days of focused work if no existing users. Add 0.5–1 day if users exist and need migration.

---

## 5. Risks and Considerations

### 5.1 Existing Users

If the app has real users with Clerk accounts:

- Clerk user IDs (`user_xxx`) will not match NextAuth IDs
- Need a migration script: export Clerk users, create `users` rows, update `scores.userId` and `sessions.userId` to new IDs
- Users must re-register or link accounts (no automatic migration of passwords)

### 5.2 Clerk Deprecation Note

`pnpm-lock.yaml` shows `@clerk/elements` is deprecated:

> "This package is no longer supported. Please see the Core 3 release for more information"

This may accelerate the case for moving off Clerk if Elements are part of the plan.

### 5.3 Feature Parity

| Feature | Clerk | NextAuth |
|---------|-------|----------|
| Email/password | ✓ | ✓ (Credentials provider) |
| OAuth (Google, etc.) | ✓ | ✓ |
| Magic link | ✓ | Via Email provider |
| MFA/2FA | ✓ | Limited (custom) |
| User management UI | Dashboard | You build |
| Webhooks | ✓ | You implement |

If you rely on Clerk's dashboard or webhooks, you'll need alternatives.

---

## 6. Recommended Approach

### 6.1 If Proceeding

1. **Use NextAuth v5 (Auth.js)** with **JWT strategy** to avoid `sessions` table conflict
2. **Add a `users` table** — id (uuid), email, name, image, createdAt
3. **Credentials provider** for email/password — match current sign-in/sign-up flow
4. **Optional:** Add OAuth (Google, GitHub) for convenience
5. **Migration path:** If no production users, clean cut. If users exist, plan a one-time ID mapping migration

### 6.2 Implementation Order

1. Add NextAuth, `users` table, auth config
2. Implement sign-in/sign-up with Credentials provider
3. Replace middleware and layout provider
4. Update API routes to use NextAuth `auth()`
5. Update leaderboard to read from `users`
6. Remove Clerk packages and env vars
7. Update docs (ARCHITECTURE.md, API_AND_DATABASE.md, .env.example)

---

## 7. References

- [NextAuth.js v5 docs](https://authjs.dev/)
- [NextAuth Drizzle adapter](https://authjs.dev/reference/adapter/drizzle)
- [Credentials provider](https://authjs.dev/getting-started/authentication/credentials)
- [Clerk deprecation notice](https://clerk.com/changelog/2026-03-03-core-3) (Elements)

---

## 8. Decision

**Status:** Proposal — no decision yet.

**Next steps:** Decide whether to proceed. If yes, create a migration task list and assign. If no, document reasons (e.g. "Clerk meets needs, migration cost not justified").
