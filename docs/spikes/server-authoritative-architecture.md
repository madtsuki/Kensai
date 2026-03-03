# Spike: Server-Authoritative Architecture on Vercel + Next.js

**Date:** 2026-03-03  
**Status:** Decision Made — proceeding with session tokens, no architecture change  
**Related:** `app/api/health/route.ts`, `lib/db.ts`, `app/game/page.tsx`

---

## Problem Statement

We want to host this game on Vercel and add leaderboards. To make leaderboards meaningful (and cheat-resistant), the server needs to be the authority on game outcomes — not the client. We need to understand:

1. Can Next.js API routes on Vercel handle server-authoritative game logic?
2. Do we need WebSockets, or can REST work for our use case?
3. What does "server-authoritative" actually mean for a single-player game vs. multiplayer?
4. What's the right architecture given what we already have (Next.js + Neon)?
5. Can we actually prevent someone from spoofing our endpoints?

---

## The Hard Truth: The Client Is Never Fully Trustworthy

This needs to be stated plainly before anything else:

> **If the game logic runs in the browser, a determined attacker can always forge a valid-looking request — even with session tokens.**

Here is the attack that session tokens alone do NOT stop:

1. Attacker opens the game normally → gets a real, server-issued session token
2. Plays for 30 seconds to establish a plausible time window
3. Submits a forged score of 50,000 instead of their actual 200
4. Server sees: valid Clerk JWT, valid session token, score within the "plausible" range → **accepts it**

The session token proves the request came from someone who started a real game. It does **not** prove the score is real. A smart cheater doesn't submit an impossible score — they submit a high-but-believable one.

This is the fundamental constraint of any web game where the game loop runs client-side. The question is not "can we prevent this completely" — we cannot — but "what level of protection is right for our threat model."

### What different protections actually stop

| Attack | Auth (Clerk JWT) | Session Token | Plausibility Check | Server Game Loop |
|--------|:---:|:---:|:---:|:---:|
| Random script POSTing to `/api/scores` | ✓ blocks | ✓ blocks | — | ✓ blocks |
| Logged-in user submitting score with no session | ✓ allows | ✓ blocks | — | ✓ blocks |
| Submitting same session result twice | — | ✓ blocks | — | ✓ blocks |
| Score that's mathematically impossible | — | — | ✓ blocks | ✓ blocks |
| Logged-in user with real session, forged plausible score | — | — | — | ✓ blocks |

The only thing that fully closes the gap is **running the game loop on the server**. Everything else is defense-in-depth against casual cheating.

---

## Key Distinction: Single-Player vs. Multiplayer Authority

"Server-authoritative" means different things depending on the game type:

| Concern | Single-Player | Multiplayer |
|---------|--------------|-------------|
| Score validity | Server validates submitted scores | Server runs the game loop |
| Cheat prevention | Heuristic checks + signed sessions | Full server-side simulation |
| Real-time sync | Not needed | Required (WebSockets) |
| Vercel compatibility | Fully compatible | Requires extra infrastructure |

**Kensai is currently a single-player game.** The goal of server authority here is to prevent casual and opportunistic cheating. It cannot prevent a determined attacker who is willing to reverse-engineer the client.

---

## What "Server-Authoritative" Looks Like for Us

The client (Phaser) runs the game loop locally. When a game session ends, the client submits a result to a Next.js API route. The server:

1. Validates the submission is plausible (score not impossibly high, session token matches, time elapsed is reasonable)
2. Writes the validated score to Neon PostgreSQL
3. Returns the player's rank

The server never runs the game loop — it only **validates outcomes**. This is the standard approach for single-player web games with leaderboards (e.g., Wordle, browser arcade games).

**What this stops:**
- Unauthenticated POST requests from random scripts hitting the endpoint cold
- Score reuse (submitting the same session result twice)
- Scores that are mathematically impossible
- Anonymous spam submissions

**What this does NOT stop:**
- A logged-in user who starts a real session and submits a forged-but-plausible score
- Someone who reverse-engineers the scoring constants and submits the theoretical maximum every game

---

## Research Findings

### 1. Next.js API Routes on Vercel — Fully Viable for Our Use Case

Vercel serverless functions (which power Next.js API routes) are stateless HTTP handlers. They are:

- **Ideal for score submission** — a POST request with a game result is exactly what serverless functions are designed for
- **Ideal for leaderboard reads** — a GET request returning top scores from Neon
- **Not ideal for persistent WebSocket connections** — functions are recycled after each request

Since our game is single-player and the client runs the game loop, we do **not** need persistent connections. REST is sufficient.

We already have the Neon connection wired up in `lib/db.ts` and a working route pattern in `app/api/health/route.ts`. The infrastructure is ready.

### 2. WebSockets on Vercel — Not Needed Now, Possible Later

**Current state (2026):** Next.js has an experimental `NextResponse.upgrade()` WebSocket API (PR #89320, merged early 2026), but Vercel has **not yet enabled it** on their platform. Serverless functions are recycled after each request, making persistent connections incompatible with the standard Vercel deployment model.

**Workarounds that exist:**
- **Rivet for Vercel Functions** — wraps Vercel Functions with WebSocket support via live migrations and persistent actor instances
- **Supabase Realtime** — external pub/sub layer, Vercel handles REST, Supabase handles real-time
- **Ably / Pusher** — managed WebSocket services, Vercel calls their API

**Verdict:** We don't need WebSockets for leaderboards. If we add real-time multiplayer later, we'll need one of the above. Rivet is the most native-to-Vercel option.

### 3. Vercel Fluid Compute — Helps with DB Connections, Not WebSockets

Vercel's Fluid Compute (enabled by default for new projects as of April 2025) is a hybrid serverless/server model that:

- Allows **persistent database connection pools** across function invocations (good for Neon)
- Supports `waitUntil()` for background tasks after response is sent (good for async logging)
- Does **not** solve the WebSocket persistence problem on Vercel's hosted platform

This is a net positive for us — our Neon queries will benefit from connection reuse.

### 4. Anti-Cheat Realities for Web Games

Full server-side anti-cheat is fundamentally hard for web games because the game code ships to the browser. A determined cheater can:

- Modify the score variable in devtools before submission
- Forge POST requests with arbitrary scores using curl or a script
- Start a real session, play normally, then intercept and modify the submission

**Practical mitigations and their real effectiveness:**

| Mitigation | Complexity | Stops casual cheating | Stops determined cheating |
|-----------|-----------|:---:|:---:|
| Clerk authentication | Medium | ✓ | ✗ |
| Signed session tokens | Low | ✓ | ✗ |
| Plausibility checks (score/time ratio) | Low | ✓ | ✗ |
| Rate limiting per user | Low | ✓ | ✗ |
| Server-side game tick validation (replay) | Very High | ✓ | ✓ |
| Server runs the game loop | Very High | ✓ | ✓ |

For a leaderboard game without prizes, the first four are the right tradeoff. Full replay validation or a server-side game loop are only worth the complexity if the leaderboard has real stakes (money, prizes, competitive ranking with consequences).

---

## Recommended Architecture

```
┌─────────────────────────────────────────────────────┐
│                    Browser (Phaser)                  │
│  - Runs game loop locally                           │
│  - Tracks score, time elapsed, session token        │
│  - On game over: POST /api/scores                   │
└─────────────────────┬───────────────────────────────┘
                      │ HTTPS (REST) + Clerk JWT
┌─────────────────────▼───────────────────────────────┐
│              Next.js API Routes (Vercel)             │
│                                                     │
│  POST /api/sessions                                 │
│    - Require Clerk JWT                              │
│    - Issue a signed session token, record start_at  │
│                                                     │
│  POST /api/scores                                   │
│    - Require Clerk JWT                              │
│    - Verify session token (exists, unused, matches  │
│      the authenticated user)                        │
│    - Plausibility check (score/time ratio)          │
│    - Write to Neon PostgreSQL                       │
│    - Return player rank                             │
│                                                     │
│  GET /api/leaderboard                               │
│    - Query top N scores from Neon                   │
│    - Return ranked list                             │
└─────────────────────┬───────────────────────────────┘
                      │
┌─────────────────────▼───────────────────────────────┐
│              Neon PostgreSQL                         │
│  - scores table (user_id, score, created_at)        │
│  - sessions table (token, user_id, started_at)      │
└─────────────────────────────────────────────────────┘
```

### Proposed Schema

```sql
CREATE TABLE sessions (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     TEXT NOT NULL,
  started_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  used        BOOLEAN NOT NULL DEFAULT false
);

CREATE TABLE scores (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     TEXT NOT NULL,
  score       INTEGER NOT NULL,
  session_id  UUID REFERENCES sessions(id),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX ON scores (score DESC);
```

### Score Submission Flow

1. **Game start** → client calls `POST /api/sessions` (with Clerk JWT) → server issues a signed token, records `started_at`
2. **Game over** → client calls `POST /api/scores` with `{ token, score }` (with Clerk JWT)
3. **Server validates:**
   - Clerk JWT is valid (user is authenticated)
   - Token exists, hasn't been used, and belongs to this user
   - Time elapsed since `started_at` is plausible for the submitted score
   - Score is within a reasonable maximum (e.g., can't score 1M in 10 seconds)
4. **Server writes** score to `scores` table, marks session as used
5. **Server returns** player's rank in the leaderboard

---

## What We Already Have

| Piece | Status |
|-------|--------|
| Next.js App Router | ✓ In place |
| Vercel deployment target | ✓ Assumed (Next.js + Neon is the canonical Vercel stack) |
| Neon PostgreSQL connection | ✓ `lib/db.ts` wired, `DATABASE_URL` env var |
| API route pattern | ✓ `app/api/health/route.ts` is a working example |
| Authentication (Clerk) | Planned (per `docs/API_AND_DATABASE.md`) |

We are **one schema migration and two API routes** away from a working server-authoritative leaderboard.

---

## What We Do NOT Need (Yet)

- WebSockets — REST is sufficient for single-player score submission
- A separate game server (Node.js, Colyseus, etc.) — Next.js API routes are enough
- Redis — Neon with a `score DESC` index handles leaderboard queries fine at our scale
- Rivet / Ably / Supabase Realtime — only needed if we add real-time multiplayer

---

## Decision

**Use Next.js API routes on Vercel with Neon PostgreSQL.** No additional infrastructure needed for server-authoritative leaderboards in a single-player game.

The existing stack is the right stack. We accept that a determined cheater with a real account can submit a plausible forged score. The mitigations we implement (auth + session tokens + plausibility checks) stop anonymous and casual cheating, which covers the vast majority of bad actors.

If leaderboard integrity becomes a higher priority (e.g., prizes, ranked seasons), the path forward is **server-side game tick validation** — the client sends a stream of inputs and the server replays them to compute the authoritative score. This is a significant architectural change and should be a separate spike.

---

## Implementation Checklist

- [ ] Add Clerk authentication (prerequisite for user-tied scores)
- [ ] Create `sessions` and `scores` tables in Neon
- [ ] `POST /api/sessions` — issue signed session token on game start
- [ ] `POST /api/scores` — validate and persist score on game over
- [ ] `GET /api/leaderboard` — return top N scores with user display names
- [ ] Wire Phaser `MainScene` to call session start on scene create
- [ ] Wire Phaser `MainScene` to call score submit on game over
- [ ] Add plausibility constants to `game/config/` (max score per second, etc.)
- [ ] Add rate limiting per user on score submission routes

---

## References

- [Vercel Fluid Compute](https://vercel.com/docs/functions/fluid-compute)
- [Neon + Vercel connection guide](https://neon.tech/docs/guides/vercel-connection-methods)
- [Next.js WebSocket PR #89320](https://github.com/vercel/next.js/pull/89320) — experimental, not yet on Vercel
- [Rivet WebSocket Servers for Vercel Functions](https://rivet.gg/blog/2025-10-20-how-we-built-websocket-servers-for-vercel-functions/)
- [GameDevAcademy — Phaser 3 Authoritative Server Series](https://gamedevacademy.org/creating-a-simple-multiplayer-game-in-phaser-3-with-an-authoritative-server-part-3)
- [Anti-cheat in web games (Stack Overflow)](https://stackoverflow.com/questions/70203830/creating-an-anti-cheat-in-an-online-web-game)
- [Redis Sorted Sets for leaderboards](https://oneuptime.com/blog/post/2026-01-27-gaming-leaderboards-redis-sorted-sets/)
- [Phaser + Next.js integration (Phaser.io news)](https://phaser.io/news/2025/12/merging-nextjs-app-and-phaser-game)
