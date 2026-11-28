# Kensai — Agent Instructions

> **Project:** Kensai — A hack-and-slash web game built with Phaser 3 and Next.js 16.  
> **Tile size:** 16 × 16  
> **Tech stack:** TypeScript, Phaser 3 (Arcade physics), Next.js 16, Better Auth, Neon (PostgreSQL), Drizzle ORM.

---

## 0. Agent Configuration (`.agent/`)

`.agent/` is the single source of truth for every coding agent (Claude Code, Cursor, OpenCode, Codex, …).
Tool-specific locations are **symlinks** into it — always edit files under `.agent/`, never through a symlink path.

| Path | Purpose |
|------|---------|
| `.agent/AGENT.md` | This file — canonical project instructions |
| `.agent/rules/*.md` | Scoped rules. Frontmatter carries both Cursor (`description`, `globs`, `alwaysApply`) and Claude Code (`paths`) keys |
| `.agent/skills/<name>/SKILL.md` | Shared agent skills (one folder per skill) |

| Symlink | Target | Consumed by |
|---------|--------|-------------|
| `AGENTS.md` | `.agent/AGENT.md` | Cursor, OpenCode, Codex |
| `CLAUDE.md` (real file, `@`-imports `.agent/AGENT.md`) | — | Claude Code |
| `.claude/rules`, `.claude/skills` | `.agent/rules`, `.agent/skills` | Claude Code |
| `.cursor/rules`, `.cursor/skills` | `.agent/rules`, `.agent/skills` | Cursor |
| `.opencode/skills` | `.agent/skills` | OpenCode |

`.opencode.json` `contextPaths` points at `.agent/AGENT.md` and `.agent/rules/`.

When adding a rule, give it a `paths:` list matching its `globs:` (omit both and set `alwaysApply: true` for global rules).

---

## 1. Architecture Overview

- **Phaser runs entirely on the client.** It is loaded via `next/dynamic` with `ssr: false` in `components/PhaserGame.tsx`.
- **Next.js** handles routing, API routes, and server-side rendering for non-game pages.
- **React ↔ Phaser bridge:** `game/EventBus.ts` provides typed pub/sub.
- **Physics:** Arcade physics only (not Matter.js).

### Scene Flow

```
BootScene → MenuScene
              ↓ (Play)
           HeroSelectScene
              ↓ (pick hero)
           DungeonScene (+ UIScene overlay)
              ↓ (boss cleared → portal → restart with continueRun)
           DungeonScene (next floor)
              ↓ (Game Over)
           GameOverScene
              ↓ (Retry / Menu)
           DungeonScene or MenuScene
```

### Data Flow

```
User visits /game
    → Next.js renders page (client component)
    → PhaserGame mounts, Phaser initializes
    → BootScene creates textures, starts MenuScene
    → MenuScene → DungeonScene on Play (floor generated from the run seed)
    → Game runs (movement, shooting, enemies)

API routes (e.g. /api/health, /api/runs, /api/profile, /api/leaderboard)
    → Next.js Route Handler
    → lib/db (Drizzle + postgres-js, lazy getDb())
    → PostgreSQL
```

---

## 2. File Structure

| Path | Purpose |
|------|---------|
| `app/page.tsx` | Landing page with "Play Game" link |
| `app/game/page.tsx` | Game page; loads PhaserGame dynamically with `ssr: false` |
| `app/api/health/route.ts` | Health check API; pings DB, reports environment and commit |
| `instrumentation.ts`, `instrumentation-client.ts`, `next.config.ts`, `lib/monitoring/` | Sentry error monitoring (server, edge, browser), PII scrubbing, release and source maps; see `docs/MONITORING.md` |
| `game/services/errorReporting.ts` | Phaser-free seam: game context (scene, seed, floor, room) for error events and `reportError()` |
| `app/api/debug/error/route.ts` | Deliberate API errors to check monitoring (404 in production unless `ENABLE_DEBUG_ERRORS=1`) |
| `scripts/migrate.mjs`, `vercel.json` | Migrate-on-deploy (Drizzle migrator) and Vercel build config |
| `components/PhaserGame.tsx` | Mounts Phaser in a div, manages lifecycle |
| `components/arcade/` | Arcade site chrome: header, game-shell nav, CRT overlay, CSS `PixelSprite`, high-score board |
| `app/globals.css` | Arcade theme tokens (neon palette, `font-display`/`font-arcade`) and utilities (`retro-grid`, `crt-overlay`, `sprite-strip`, …) |
| `game/main.ts` | Phaser config (size, physics, scenes) |
| `game/EventBus.ts` | Event emitter for cross-framework communication |
| `game/phaserExtensions.ts` | Registers `this.add.enemy()` factory extension |
| `game/scenes/` | BootScene, MenuScene, HeroSelectScene, DungeonScene, UIScene, GameOverScene |
| `game/config/` | Config/constants |
| `game/config/ui.ts` | HUD styling (colors, font sizes, positions) |
| `game/config/gameplay.ts` | PLAYER_SPEED, PROJECTILE_SPEED, ENEMY_SPEED, etc. |
| `game/entities/` | Player (movement, dodge, combo, cooldowns), Enemy, Monster (AI via EnemyBrain), Projectile + ProjectilePool |
| `game/combat/` | Phaser-free combat logic (`Damage`, `Hitbox`, `MeleeCombo`, `EnemyBrain` state machine) plus `Feedback` (hit-stop, shake, flash) and the `CombatScene` interface |
| `game/loaders/FxLoader.ts` | Slash FX and enemy projectile sheets |
| `game/loaders/EnemyLoader.ts` | Enemy asset loading |
| `game/loaders/CharacterLoader.ts` | Character asset loading |
| `game/core/` | Phaser-free building blocks: `rng.ts` (seeded streams), `stats.ts` (stat pipeline), `hooks.ts` (gameplay hooks), `time.ts` (cooldowns) |
| `game/shared/` | Phaser-free code shared with `app/api/` (scoring) |
| `game/content/` | Data-only content: heroes, enemies, talents, types |
| `game/state/RunState.ts` | Per-run state: health, score, gold, talents, stats, seed, RNG, hooks |
| `game/state/MetaState.ts` | Persistent progression mirror: souls, unlocks (from the server profile), selected hero and skins |
| `game/shared/runLog.ts`, `game/shared/validation/` | Run log schema and server-side run validation against the seed |
| `lib/boards.ts` | UTC days, ISO weeks, HMAC daily seeds |
| `game/ui/LeaderboardPanel.ts` | In-game leaderboard (daily run, week, all time) |
| `game/platform/` | PlatformAdapter + web/itch/crazygames implementations, rewarded/interstitial ads, interstitial pacing |
| `game/standalone/`, `vite.game.config.ts` | Standalone static build (`pnpm build:game` → `dist-game/`), copies only manifest assets |
| `game/loaders/assetManifest.ts` | Every runtime asset the game can load; size budget (15 MB) checked in tests and the standalone build |
| `game/ui/RevivePrompt.ts` | Rewarded-ad revive prompt |
| `game/ui/TutorialGuide.ts`, `game/content/tutorial.ts` | First-run tutorial checklist in the start room (MetaState.tutorialDone) |
| `game/ui/ControlsPanel.ts` | Controls screen (keys, mouse, gamepad) with "replay tutorial" |
| `game/input/actions.ts` | Device-independent `ActionFrame` (move, aim, attack, secondary, dodge, interact, talents, pause) and `mergeActionFrames`; scenes never read raw keys for gameplay |
| `game/input/gamepad.ts` | Gamepad reader (sticks, buttons, one-shot presses) producing an `ActionFrame` |
| `game/input/touch.ts`, `game/ui/TouchControls.ts` | Touch: joystick math, button state, auto-aim (Phaser-free); on-screen joystick and buttons in UIScene on touch devices, fullscreen and landscape lock |
| `e2e/mobile.spec.ts` | Phone-emulation e2e: touch joystick, buttons, rotate prompt |
| `game/entities/TelegraphMarker.ts` | Attack warnings: "!" shape always, high-contrast option for colorblind players |
| `app/credits`, `app/privacy`, `app/terms` | Asset credits (Ninja Adventure, CC0), privacy policy, terms of service |
| `lib/consent.ts`, `components/ConsentBanner.tsx`, `components/LegalLinks.tsx` | Consent (analytics, ads; off until chosen, GPC honored), banner, footer and legal links; see `docs/CONSENT.md` |
| `lib/legal.ts`, `lib/retention.ts` | Minimum age; data retention (analytics events pruned after 13 months) |
| `docs/LAUNCH.md` | Manual launch checklist (itch.io, CrazyGames, domain, balance pass) |
| `app/admin/analytics` | Dashboard (D1 retention, median floor/run length, ad completion, deaths by floor) for ADMIN_EMAILS |
| `game/shared/meta.ts` | Souls formula and unlock catalog (heroes, wider drafts, augment pools, skins), shared with the API |
| `lib/auth.ts` | Better Auth server config (`getAuth()`, built lazily): email + password, guests (anonymous plugin), Google/Discord, bearer tokens, email links, rate limits; served by `app/api/auth/[...all]` |
| `lib/authClient.ts`, `lib/authLinks.ts`, `lib/oauthProviders.ts` | Browser auth client; email-link callback paths, error messages and the sign-up terms header; configured OAuth providers |
| `lib/guestTransfer.ts` | Moves a guest's runs, souls, settings and events to the account they sign up or first sign in with |
| `lib/cors.ts`, `middleware.ts` | CORS for portal origins (`CORS_ALLOWED_ORIGINS`) and a fast cookie/bearer check on protected APIs |
| `lib/profiles.ts`, `lib/runSchemas.ts` | Server helpers: `currentUser()` (session from cookie or bearer token), profiles and souls, run request schemas |
| `lib/displayName.ts`, `lib/email.ts` | Account basics: display-name rules, profanity filter and generated names; email sending (Resend or console fallback) |
| `app/forgot-password`, `app/reset-password`, `app/verify-email`, `components/AccountCard.tsx`, `components/OAuthButtons.tsx` | Account pages: password reset, email-link landing pages, profile account card (rename, sign out other devices, export, delete), OAuth buttons |
| `components/GuestSession.tsx` | Guest sign-in (cookie on web, bearer token on CrazyGames), settings and profile sync for /kensai pages |
| `game/state/types.ts` | Run counters, initial talent ranks |
| `game/services/ApiService.ts`, `game/services/apiFetch.ts` | All API calls go through here; `apiFetch` adds the API base URL (`NEXT_PUBLIC_API_BASE_URL`) and the bearer token |
| `game/ui/` | HUD (HP, level/XP, shield, gold), Minimap, TalentTreeOverlay (also the floor-complete screen), DraftOverlay, PauseOverlay, DamageNumbers, OverlayKit |
| `game/builds/` | Augment drafting (`draft.ts`), `AugmentRuntime` (subscribes augment hooks), `AugmentEffects` interface the scene implements |
| `game/content/augments.ts` | ~27 augments: rarity, tags, stacks, stat bonuses and/or hook behaviors; shop prices |
| `game/content/talents.ts` | Per-hero talent trees (ninja, hunter; 3 tiers, prerequisites) and the XP curve |
| `game/content/bosses.ts` | Giant Slime, Red Samurai, Demon Cyclop: sheets, HP, phases and attack patterns; boss per floor theme |
| `game/content/balance.ts` | Balance table: enemy/boss scaling, encounter budgets, rewards, shop prices |
| `game/combat/BossBrain.ts` | Phaser-free boss AI: HP-threshold phases cycling slam/dash/fan/spiral/summon patterns |
| `game/entities/Boss.ts` | Boss entity executing BossBrain patterns; elites get affixes (fast, shielded, explosive) via `Enemy.affix` |
| `game/ui/BossHealthBar.ts` | Boss name, faceset and HP bar |
| `game/combat/StatusEffects.ts` | Burn, poison, bleed, slow (Phaser-free) |
| `game/entities/Pickup.ts` | Gold, XP gems, hearts, potions with magnet pull |
| `game/shared/dungeon/` | Phaser-free floor generator (`generateFloor`), room templates, encounter budgets, `FloorPlan` types |
| `game/dungeon/` | Runtime: `FloorBuilder` paints a FloorPlan into one tilemap (walls, doors, obstacles); `tiles.ts` theme tile ids |
| `game/config/scaling.ts` | Enemy HP per floor and rank, room/floor clear points |
| `game/loaders/DungeonLoader.ts` | Dungeon tilesets, chest, portal, shop heart |
| `game/loaders/assets.test.ts` | Fails CI if a referenced asset is missing from `public/assets` |
| `lib/db/index.ts` | Lazy Drizzle client: `getDb()` throws `DatabaseNotConfiguredError` when `DATABASE_URL` is missing |
| `lib/db/schema.ts` | Drizzle schema; migrations in `lib/db/migrations/` |
| `lib/api.ts` | Route helpers: `handleRoute` (503 on missing DB), `jsonError`, `readJson` |
| `lib/settings.ts` | Settings zod schema (`gameSettingsSchema`), shared by client storage and `/api/settings` |
| `game/scenes/startRun.ts` | Creates the server session, then starts DungeonScene with `{ sessionId }` |
| `game/testing/testHook.ts` | `window.__TEST__` seam for Playwright and debugging (dev or `NEXT_PUBLIC_E2E=1`); see section 8.1 |
| `game/debug/` | Dev-only debug overlay (`DebugOverlayScene`, F9) and `DEBUG_TOOLS_ENABLED` |
| `e2e/` | Playwright smoke tests (`playwright.config.ts`) |
| `**/*.test.ts` | Vitest unit tests (`vitest.config.ts`) |
| `.github/workflows/ci.yml` | CI: lint, typecheck, unit tests, build, e2e. Manual only for now (`workflow_dispatch`) |
| `docs/ROADMAP.md` | v1 phases, stacked PR branches, glossary |

**Important:** If you change the file structure (new folders, moved files, renamed modules), update this section to reflect the new structure.

---

## 3. TypeScript Standards

### Forbidden Patterns

1. **`any`** — Use `unknown` or proper types instead.
2. **`as` type assertions** — Use type guards, generics, or discriminated unions instead.
3. **Single-character variables** — Use descriptive names (`index`, `item`, `key` instead of `i`, `x`, `k`).
4. **`_` prefix/suffix on identifiers** — Never use `_foo`, `foo_`, or `_` alone.
5. **`public` modifier** — TypeScript symbols are public by default; omit it.
6. **`#private` fields** — Use TypeScript's `private` keyword instead.
7. **Default exports** — Always use named exports.

### Type Safety

- Prefer `unknown` over `any`; narrow with type guards before use.
- Use discriminated unions to model complex state — make impossible states unrepresentable.
- Use `interfaces` for object shapes (extendable, better errors); use `type` for unions, intersections, and mapped types.
- Prefer `readonly` on properties that are never reassigned after construction.
- Use `as const` for literal/enum-like objects instead of TypeScript `enum`.
- Validate external data (API responses, user input) at runtime — do not assert types on unvalidated data.

```typescript
// ❌ BAD
const value = response as User;
for (let i = 0; i < items.length; i++) { ... }
export default class Foo {}

// ✅ GOOD - type guard
function isUser(value: unknown): value is User {
  return typeof value === "object" && value !== null && "id" in value;
}

// ✅ GOOD - discriminated union
type RequestState<T> =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "success"; data: T }
  | { status: "error"; error: string };

// ✅ GOOD - named export, descriptive variable, const assertion
export const HTTP_STATUS = { OK: 200, NOT_FOUND: 404 } as const;
type HttpStatusCode = typeof HTTP_STATUS[keyof typeof HTTP_STATUS];

// ✅ GOOD - arrow wrapper for callbacks (avoids `as`)
this.physics.add.overlap(objA, objB, (obj1, obj2) => this.handler(obj1, obj2));
```

### Naming Conventions

| Style | Use for |
|---|---|
| `UpperCamelCase` | Classes, interfaces, types, enums, decorators |
| `lowerCamelCase` | Variables, functions, methods, properties, module aliases |
| `CONSTANT_CASE` | Global constants and `as const` enum-like values |

- Treat acronyms as whole words: `loadHttpUrl`, not `loadHTTPURL`.
- Names must be descriptive and clear to a new reader — no ambiguous abbreviations.
- Do not encode type information in names (no `opt_`, no `IFoo` interface prefix).

### Utility Types

Prefer deriving types over duplicating them:

```typescript
// ❌ BAD - duplicated type definition
type UpdateUser = { name?: string; email?: string };

// ✅ GOOD - derived from source of truth
type UpdateUser = Partial<Omit<User, "id" | "createdAt">>;
```

Commonly useful: `Partial`, `Required`, `Pick`, `Omit`, `Record`, `Readonly`, `ReturnType`, `Awaited`.

### Exhaustiveness Checking

Always add a `never` default branch in switch statements over discriminated unions:

```typescript
function handleState(state: RequestState<User>) {
  switch (state.status) {
    case "idle": return;
    case "loading": return;
    case "success": console.log(state.data); return;
    case "error": console.error(state.error); return;
    default: {
      const exhaustiveCheck: never = state;
      throw new Error(`Unhandled state: ${exhaustiveCheck}`);
    }
  }
}
```

### tsconfig Baseline

The project uses:

```json
{
  "compilerOptions": {
    "strict": true,
    "noUncheckedIndexedAccess": true,
    "exactOptionalPropertyTypes": true,
    "noFallthroughCasesInSwitch": true,
    "noUnusedLocals": true,
    "noUnusedParameters": true,
    "noImplicitReturns": true
  }
}
```

---

## 4. Game State Rules

- Use `RunState.get()` for the current run (score, health, stats, RNG, hooks) and `MetaState.get()` for persistent progression.
- Read combat numbers through the stat pipeline (`runState.getStat(...)`); talents and augments add `StatModifier`s.
- Draw randomness from `runState.rng.stream(name)`. `Math.random()` is banned in `game/` by ESLint.
- Emit EventBus `"game-state-changed"` when state changes.
- Do not store score/stats in scene properties (e.g. `this.score`).

---

## 5. Phaser UI Rules

- HUD and overlays use `setScrollFactor(0)` for fixed screen elements.
- Use `game/config/ui.ts` for styling (colors, font sizes, positions).
- Keep UI constants in config, not hardcoded in components.

---

## 6. API Call Rules

- Scenes and UI talk to the **platform adapter** (`getPlatform()` from `game/platform`), never to ApiService directly. Adapters: `WebPlatform` (our site + API, optional ad provider), `ItchPlatform` (offline, no ads), `CrazyGamesPlatform` (portal SDK for ads/gameplay events, our API for runs).
- All HTTP calls go through `game/services/ApiService.ts` (used by the adapters).
- Analytics: `Analytics.track(name, props)` (`game/services/Analytics.ts`) batches events to `POST /api/events`, only with analytics consent (`lib/consent.ts`). Ads on web only with ad consent; anything new that collects data or loads third-party scripts must check `consentAllows(...)`.
- No raw `fetch` in scenes or other game code.
- Report caught errors with `reportError()` (`game/services/errorReporting.ts`); never import Sentry in game code.
- Use `ApiService.startRun()`, `completeRun()`, `getProfile()`, `purchaseUnlock()`, `getLeaderboard()`.
- Every visitor has a session: `components/GuestSession.tsx` signs in as a guest (Better Auth anonymous plugin, 1-year session cookie). Signing up or a first OAuth sign-in moves the guest's progress to the account (`lib/guestTransfer.ts`) and deletes the guest. CrazyGames builds use a bearer token instead (`ApiService.ensureGuestSession()`).
- Server code reads the user with `currentUser()` (`lib/profiles.ts`).

### When to Call APIs

| Event | API Call |
|-------|----------|
| Hero picked in HeroSelectScene | `POST /api/runs` `{ heroId, mode }` → `{ runId, seed, boardDate }`; standard = random seed, daily = the UTC day's seed |
| Run ends (death, quit, victory) | `POST /api/runs/:id/complete` with `RunState.toRunLog()`; the server regenerates floors, validates (`game/shared/validation/validateRun.ts`) and computes the score → rank, score, souls |
| Page load (/kensai) | `GET /api/profile` → souls and unlocks into `MetaState` |
| Unlock bought (hero select or profile page) | `POST /api/profile/unlock` |
| Account (auth pages, profile page) | Better Auth through `authClient`: `signUp.email`, `signIn.email`, `signIn.social`, `signIn.anonymous`, `requestPasswordReset`, `resetPassword`, `sendVerificationEmail`, `revokeOtherSessions`, `signOut`. Ours: `PATCH /api/account` (rename), `DELETE /api/account` (`{ confirm: "DELETE" }`), `GET /api/account/export` |
| Stats page, menu leaderboard | `GET /api/runs` (history), `GET /api/leaderboard?board=daily|weekly|alltime&mode=standard|daily&date=&limit=` (best per player) |

### Database

| Table | Purpose |
|-------|---------|
| `users` | Accounts and guests. Better Auth's user: `display_name` is its `name`, `is_guest` its `isAnonymous`. Guests have a placeholder email on `guest.kensai.invalid`. Names show on boards only once `email_verified` |
| `sessions` | Better Auth sessions (1 year); deleting a row signs that device out |
| `accounts` | Sign-in methods per user: `credential` (scrypt password hash), `google`, `discord` |
| `verifications` | Email verification and password reset values |
| `auth_rate_limits` | Better Auth's per-IP limits on `/api/auth/*` |
| `runs` | One row per run: seed, mode, hero, status (active → submitted/rejected), result, score, souls |
| `player_profiles` | Souls, unlocks, stat totals per user |
| `user_settings` | Game settings JSON |
| `rate_limits` | Token buckets (`lib/rateLimit.ts`) for run start/complete, per-email sign-in and password reset, unlocks, account changes and export |

The client never sends a score: `game/shared/scoring.ts` (`computeScore`) is the single score formula, used for the HUD and recomputed by the server from the validated run log.

---

## 7. Asset Workflow

Assets are split into two folders:

| Folder | Purpose |
|--------|---------|
| `assets/` | **Source assets** – raw files from packs, Tiled maps, tilesets. Not served to users. |
| `public/assets/` | **Runtime assets** – only what the game loads. Served by Next.js and downloaded by the browser. |

### Workflow

1. **Edit** assets in `assets/` (Tiled maps, tilesets, character sprites, etc.).
2. **Copy** only what the game needs into `public/assets/` before running or deploying.
3. The game loads from `/assets/...` (files in `public/` are served at the root).

### Examples

- **Maps**: Edit in Tiled → export JSON to `assets/maps/` → copy to `public/assets/maps/`.
- **Characters**: Run `pnpm copy-character <characterId> [assetPrefix]` (e.g. `pnpm copy-character Boy boy`) to copy from `assets/Actor/Characters/` to `public/assets/game/`.
- **Tilesets**: Copy tileset images used by your maps to `public/assets/tilesets/`.

---

## 8. Build & Development

```bash
pnpm install
pnpm dev          # http://localhost:3000
pnpm build        # Uses webpack (Turbopack build has known issues with /game)
pnpm start        # Production server
pnpm lint         # ESLint (no default exports outside Next.js files)
pnpm typecheck    # tsc --noEmit with the strict flags in section 3
pnpm test         # Vitest unit tests
pnpm test:e2e     # Playwright smoke tests (run pnpm build first)
pnpm build:game   # Standalone game for itch.io/portals → dist-game/ (KENSAI_PLATFORM=itch|crazygames|web)
```

Add `.env.local` with `DATABASE_URL` and `AUTH_SECRET`, then `pnpm db:migrate`.

**Deploys:** Vercel runs `pnpm vercel-build` (`vercel.json`), which applies migrations (`scripts/migrate.mjs`) before `next build`. PRs get preview deploys on their own Neon branch; `main` deploys production. `/api/health` reports DB status, `VERCEL_ENV` and commit. Setup steps: `docs/API_AND_DATABASE.md`.

### 8.1 Debug tools

Available in `pnpm dev` and e2e builds (`NEXT_PUBLIC_E2E=1`) only. Production bundles fold the check in `game/main.ts` to false and leave the overlay out (`next.config.ts` always defines `NEXT_PUBLIC_E2E` so this works). Any debug command marks the run as a debug run: it is never submitted to the server.

**Overlay (F9 during a run):** FPS, entity and enemy counts, seed, floor, room, HP, gold, level. Buttons: god mode, one-hit kills, hitboxes (Arcade physics debug), kill all enemies, +100 gold, +1 level of XP, +1 talent point, grant any augment, spawn any enemy or boss (other floors' bosses load on demand), next floor, restart with a seed (offline run), kill player.

**`window.__TEST__`** (browser console or Playwright):

| Call | Does |
|------|------|
| `ready`, `getActiveSceneKeys()`, `getSeed()`, `getFloor()`, `getCurrentRoomId()`, `getScore()`, `getHealth()`, `getGold()` | Read state |
| `startRun()` / `startRunWithSeed(seed, heroId?)` | Server run / offline run on a fixed seed |
| `getFloorPlan()`, `teleportToRoom(id)`, `isRoomCleared(id)`, `interact()`, `continueFloor()` | Move through a floor |
| `getEnemyCount()`, `getEnemyPositions()`, `killAllEnemies()` | Enemies |
| `debug.setGodMode(on)`, `debug.setOneHitKills(on)`, `debug.togglePhysicsDebug()` | Cheats and hitboxes |
| `debug.spawn(id)`, `debug.grantGold(n)`, `debug.grantXp(n)`, `debug.grantTalentPoints(n)`, `debug.grantAugment(id)`, `debug.jumpToFloor(n)`, `debug.killPlayer()` | Same as the overlay |
| `getSceneTexts(sceneKey)`, `debugState()` | Inspect a scene's text, stuck-state flags |
| `flushAnalytics()`, `throwSceneError()` | Analytics consent and error-monitoring checks |

`e2e/smoke.spec.ts` uses it for the fixed-seed smoke test (boot, start run, die, game-over summary). Keep audio muted (settings volume 0) when driving the game in a visible browser.

---

## 9. Rules Evolution

If you modify any files/styles/structures/configurations/workflows mentioned in this file, **update this AGENTS.md** to keep it up-to-date.

---

## 10. Glossary

| Term | Meaning |
|---|---|
| **Run** | One attempt from floor 1 until death or victory. Replaces "session" and "round". |
| **Floor** | One generated dungeon level (graph of rooms) ending in a boss room. |
| **Room template** | Hand-made room layout (walls, doors, spawn markers, props). |
| **Talent** | Per-hero tree node; points come from leveling up during a run. Resets each run. |
| **Augment** | Random drafted modifier (pick 1 of 3) with rarity and tags. Resets each run. |
| **Gold** | In-run currency for shop rooms. |
| **Souls** | Persistent meta currency earned per run; spent on unlocks. |

Roadmap and stacked-PR branches: `docs/ROADMAP.md`.
