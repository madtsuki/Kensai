# Kensai — Agent Instructions

> **Project:** Kensai — A hack-and-slash web game built with Phaser 3 and Next.js 16.  
> **Tile size:** 16 × 16  
> **Tech stack:** TypeScript, Phaser 3 (Arcade physics), Next.js 16, Better Auth, Neon (PostgreSQL), Drizzle ORM.  
> **Repo:** Turborepo + pnpm workspace (`apps/*`, `packages/*`). Open source on GitHub at `madtsuki/Kensai`, AGPL-3.0-only, contributions under a CLA.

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

- **Phaser runs entirely on the client.** It is loaded via `next/dynamic` with `ssr: false` in `apps/website/components/PhaserGame.tsx`.
- **Next.js** handles routing, API routes, and server-side rendering for non-game pages.
- **React ↔ Phaser bridge:** `packages/game/EventBus.ts` provides typed pub/sub.
- **Physics:** Arcade physics only (not Matter.js).

### Scene Flow

```
BootScene → MenuScene ⇄ ArmoryScene, RecordsScene, SettingsScene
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
    → packages/db (Drizzle + postgres-js, lazy getDb())
    → PostgreSQL
```

---

## 2. File Structure

### Workspace

| Package | Path | Purpose |
|---------|------|---------|
| `@kensai/website` | `apps/website/` | Next.js app: pages, API routes, auth, React components, server helpers (`lib/`), runtime assets (`public/`), Playwright e2e |
| `@kensai/kensai` | `apps/kensai/` | Vite static build of the game for itch.io and portals |
| `@kensai/game` | `packages/game/` | Phaser game, plus the Phaser-free code the API shares (`shared/`, `core/`, `content/`) |
| `@kensai/db` | `packages/db/` | Drizzle schema, lazy client, migrations, migrator, `drizzle.config.ts` |
| `@kensai/settings` | `packages/settings/` | Settings and consent zod schemas, shared by the game, the web app and the DB schema |
| `@kensai/api-client` | `packages/api-client/` | `apiFetch`: API base URL, cookies and bearer token for every client call (game and settings sync) |
| `@kensai/config` | `packages/config/` | Shared ESLint base (`eslint.mjs`) and strict `tsconfig.base.json` |

- Dependency direction: `website` → `game`, `db`, `settings`; `db` → `game` (run log type), `settings`; `game` → `settings`, `api-client`; `settings` → `api-client`. Packages never import from `apps/`.
- Packages ship TypeScript source, no build step. Import by file path: `@kensai/game/shared/meta`, `@kensai/db/schema`, `@kensai/settings/consent`. Next compiles them (`transpilePackages` in `apps/website/next.config.ts`).
- Inside a package use relative imports. The `@/` alias exists only in `apps/website` (its own files).
- Each package has its own `package.json` scripts (`lint`, `typecheck`, `test`, `build`), `tsconfig.json` (extends `@kensai/config/tsconfig.base.json`), `eslint.config.mjs` (extends `baseConfig`) and `vitest.config.ts` where it has tests.
- `turbo.json` defines the tasks (`apps/website/turbo.json`: build waits for typecheck, since `next build` rewrites the `.next/types` that `tsc` reads). A `transit` task makes `typecheck`, `test` and `build` cache keys include the source of dependency packages. Env vars that change build output are listed in `build.env`; secrets only in `passThroughEnv`. Add a new env var there or turbo hides it from the task.
- Runtime assets stay in `apps/website/public/assets/`. `packages/game/loaders/assets.test.ts` and the standalone build read them from there (declared as turbo inputs in each package's `turbo.json`).

### Files

| Path | Purpose |
|------|---------|
| `apps/website/app/page.tsx` | Landing page with "Play Game" link |
| `apps/website/app/(kensai)/game/page.tsx`, `apps/website/components/GameHost.tsx` | Game page (renders nothing); `GameHost` in the game-shell layout (`app/(kensai)`) loads PhaserGame dynamically with `ssr: false` on the first visit and keeps it mounted, so opening Heroes or Items hides the game (a run pauses via `"game-hidden"`, the loop sleeps, audio pauses) and coming back resumes it. Also the keyboard hint (every bound key) |
| `apps/website/app/api/health/route.ts` | Health check API; pings DB, reports environment and commit |
| `apps/website/instrumentation.ts`, `apps/website/instrumentation-client.ts`, `apps/website/next.config.ts`, `apps/website/lib/monitoring/` | Sentry error monitoring (server, edge, browser), PII scrubbing, release and source maps; see `docs/MONITORING.md` |
| `packages/game/services/errorReporting.ts` | Phaser-free seam: game context (scene, seed, floor, room) for error events and `reportError()` |
| `apps/website/app/api/debug/error/route.ts` | Deliberate API errors to check monitoring (404 in production unless `ENABLE_DEBUG_ERRORS=1`) |
| `packages/db/migrate.mjs`, `packages/db/reset.mjs`, `apps/website/vercel.json`, `scripts/vercel-ignore-build.sh` | Migrate-on-deploy (Drizzle migrator), local wipe and re-migrate (`pnpm db:reset`), Vercel build config, and the ignored-build step (deploy only website releases) |
| `apps/website/components/PhaserGame.tsx` | Mounts Phaser in a div, manages lifecycle |
| `apps/website/components/arcade/` | Arcade site chrome: header, game shell (`KensaiShell`: sidebar or phone top bar with `KensaiNav`, used by the game-shell pages (`app/(kensai)`: `/game`, `/about`, `/heroes`, `/items`, `/profile`, `/stats`, `/settings`) and `/admin/*`), CRT overlay, CSS `PixelSprite`, high-score board |
| `apps/website/app/(kensai)/heroes`, `apps/website/components/heroes/` | Heroes page: each v1 hero's sprite, base stats, unlock cost and talent tree (`TalentTreeView`, same grid and arrows as the in-game tree; `?hero=Monk` opens a hero) |
| `apps/website/app/(kensai)/about`, `.agent/rules/about-page.md` | About page: what Kensai is, how a run works, heroes, enemies, bosses, loot and banking, tiers, named uniques and Mythics (supply, reservation, hold), progress. Lists and numbers come from game content (`BALANCE`, `MONSTER_PROFILES`, `BOSSES`, `MYTHIC_BASES`, …); the rule makes every gameplay or loot change update its prose in the same PR |
| `apps/website/components/CommunityLinks.tsx` | Icon links to the madtsuki GitHub org, madtsuki.com and the Discord server, in the site footer, the landing page footer and the game-shell sidebar |
| `apps/website/lib/ogImage.tsx`, `apps/website/app/**/opengraph-image.tsx` | Link-preview images (1200×630, `next/og`): neon card with the game's sprites upscaled by `sharp`, Press Start 2P and VT323 fetched from Google Fonts at build (pack font fallback). One for the site (`app/`), `/game`, `/heroes` and `/items`; `metadataBase` in `app/layout.tsx` from `configuredBaseUrl()` |
| `apps/website/app/globals.css`, `apps/website/app/shadcn.css` | Arcade theme tokens (neon palette, `font-display`/`font-arcade`) and utilities (`retro-grid`, `crt-overlay`, `sprite-strip`, …); the shadcn/ui variants, copied in so the shadcn CLI is not a dependency (add components with `pnpm dlx shadcn@latest add <name>`) |
| `packages/game/main.ts` | Phaser config (size, physics, scenes) |
| `packages/game/EventBus.ts` | Event emitter for cross-framework communication |
| `packages/game/phaserExtensions.ts` | Registers `this.add.enemy()` factory extension |
| `packages/game/scenes/` | BootScene, MenuScene, HeroSelectScene, ArmoryScene, RecordsScene, SettingsScene, DungeonScene, UIScene, GameOverScene |
| `packages/game/scenes/ArmoryScene.ts`, `packages/game/ui/armoryModel.ts`, `packages/game/ui/MenuScreenKit.ts` | Armory (menu, or Pause → Armory in a run: `ArmoryData.inRun`, equipping changes the run's gear including banked drops, no unlock shop): Codex tab (named items, Mythic supply and holders), paper-doll inventory (one loadout per hero: `<` `>` by the hero name switch between unlocked heroes and select the one shown; equipped slots around the hero, bag grid with filter and sort dropdowns (`MenuScreenKit.dropdown`), a hover card comparing an item with the equipped one (`compareItems` in `shared/loot/items.ts`), drag and drop to equip or unequip, salvage; layout in `ARMORY_STYLE`) and unlock shop, the profile page's features in game; Phaser-free view model shared with `InventoryCard` (`paperDoll`, `inventoryView`, `filterCounts`); shared layout for full-screen menu scenes |
| `packages/game/scenes/RecordsScene.ts`, `packages/game/ui/recordsModel.ts`, `packages/game/ui/TextEntry.ts` | Records (menu): lifetime totals, account summary, "Sign in with madtsuki" for guests (redirect on our site, device code in portal builds: `PlatformAdapter.accountSignIn`, `packages/game/services/deviceSignIn.ts`), rename, sign out (portal builds) or a link to the site's account page (`PlatformAdapter.accountPageUrl()`), medals and exclusives, run history; keyboard text entry for menu scenes |
| `packages/game/scenes/SettingsScene.ts` | Settings (menu): audio, screen shake, high-contrast warnings, aim mode, key bindings (touch devices: a Touch controls tab instead, `touchButtonSize` and `touchLeftHanded`); labels and helpers shared with the settings page (`KEYBINDING_LABELS`, `AIM_MODE_TEXT`, `stepVolume`, `defaultSettings` in `packages/settings/settings.ts`) |
| `packages/game/config/` | Config/constants |
| `packages/game/config/features.ts` | Feature switches: `LEADERBOARDS_ENABLED` (off) hides the menu Leaderboard, the game-over rank card, the home page high scores and the stats page boards; the leaderboard code, API and data stay |
| `packages/game/config/ui.ts` | HUD styling (colors, font sizes, positions) |
| `packages/game/config/gameplay.ts` | PLAYER_SPEED, PROJECTILE_SPEED, ENEMY_SPEED, etc. |
| `packages/game/entities/` | Player (movement, dodge, combo, cooldowns), Enemy, Monster (AI via EnemyBrain), Projectile + ProjectilePool, Pickup, WorldItem (glowing gear on the ground) |
| `packages/game/combat/` | Phaser-free combat logic (`Damage`, `Hitbox`, `MeleeCombo`, `EnemyBrain` state machine, `Pathing`: Pac-Man style chase roles (direct, ambush, flank) and BFS flow fields over the floor tiles so enemies walk around walls) plus `Feedback` (hit-stop, shake, flash) and the `CombatScene` interface |
| `packages/game/loaders/FxLoader.ts` | Slash FX and enemy projectile sheets |
| `packages/game/loaders/EnemyLoader.ts` | Enemy asset loading |
| `packages/game/loaders/CharacterLoader.ts` | Character asset loading |
| `packages/game/core/` | Phaser-free building blocks: `rng.ts` (seeded streams), `stats.ts` (stat pipeline), `hooks.ts` (gameplay hooks), `time.ts` (cooldowns) |
| `packages/game/shared/` | Phaser-free code shared with `apps/website/app/api/` (scoring) |
| `packages/game/content/` | Data-only content: heroes (`V1_HERO_IDS`: Shadow Ninja, ranged, and Hero, the melee brawler; Cavegirl and Monk keep their data but are not playable. `attackStyle` puts the hero's one attack on the attack button; the secondary button does nothing), enemies, talents, types |
| `packages/game/state/RunState.ts` | Per-run state: health, score, gold, talents, stats, seed, RNG, hooks |
| `packages/game/state/MetaState.ts` | Persistent progression mirror: souls, unlocks (from the server profile), selected hero and skins, gear per hero (`loadouts`: each hero's equipped item ids, sent with that hero's run start; one item can sit in several loadouts; synced to `player_profiles.loadouts` through `setLoadoutSync` (wired by `getPlatform()`): each equip saves its slot, a profile with stored loadouts replaces the device's, an empty one gets the device's sent up once) |
| `packages/game/shared/runLog.ts`, `packages/game/shared/validation/` | Run log schema, server-side run validation against the floor seeds, live checkpoint checks (`checkpoints.ts`), behavior signals for valid runs (`suspicion.ts`: pace, damage, accuracy, kill caps, score share, medal rates → `runs.suspicion`), medal cross-checks (`medals.ts`: each medal against its room's stats and clear checkpoint; a mismatch flags the run as `impossible_medal` instead of rejecting it) |
| `apps/website/lib/runSeeds.ts` | Client and per-floor seeds derived from the stored run seed with `AUTH_SECRET`; next floor revealed on boss-clear checkpoints |
| `apps/website/lib/boards.ts` | UTC days, ISO weeks, HMAC daily seeds |
| `packages/game/ui/LeaderboardPanel.ts` | In-game leaderboard (daily run, today, week, all time; standard boards per tier), same boards as `/stats`. Hidden while `LEADERBOARDS_ENABLED` is off |
| `packages/game/platform/` | PlatformAdapter + web/itch/crazygames implementations, rewarded/interstitial ads, interstitial pacing |
| `apps/kensai/`, `apps/kensai/vite.config.ts` | Standalone static build (`pnpm build:game` → `apps/kensai/dist/`), copies only manifest assets |
| `packages/game/loaders/assetManifest.ts` | Every runtime asset the game can load; size budget (15 MB) checked in tests and the standalone build |
| `packages/game/services/AudioManager.ts`, `packages/game/config/audio.ts` | Music and sound effects. Boot loads the sound effects and the menu track only; other tracks load on demand through the scene that plays them (`playMusic(key, scene)`) or ahead of time (`prefetchMusic`), so phones reach the menu sooner |
| `packages/game/ui/RevivePrompt.ts` | Rewarded-ad revive prompt |
| `packages/game/ui/TutorialGuide.ts`, `packages/game/content/tutorial.ts` | First-run tutorial checklist in the start room (MetaState.tutorialDone) |
| `packages/game/ui/ControlsPanel.ts` | Controls screen (keys, mouse, gamepad) with "replay tutorial" |
| `packages/game/input/actions.ts` | Device-independent `ActionFrame` (move, aim, attack, secondary, dodge, interact, talents, pause) and `mergeActionFrames`; scenes never read raw keys for gameplay |
| `packages/game/input/gamepad.ts` | Gamepad reader (sticks, buttons, one-shot presses) producing an `ActionFrame` |
| `packages/game/input/touch.ts`, `packages/game/ui/TouchControls.ts` | Touch: joystick math, button state, auto-aim, `isPhoneLayout()` (Phaser-free); on-screen joystick and buttons in UIScene on touch devices, fullscreen and landscape lock |
| `packages/game/ui/phoneLayout.ts`, `packages/game/ui/phoneText.ts`, `packages/game/ui/fullscreen.ts` | Phone layout (touch screen with a short side under 600 CSS px): every text object is enlarged as scenes add it (`PHONE_TEXT` in `config/ui.ts`); boxes that hold text use `uiSize()`, text resized later uses `uiFontSize()`. Lay out text-holding UI from measured text sizes, not fixed offsets. Fullscreen (`ui/fullscreen.ts`): the first tap on a phone, `FullscreenButton` in the top-right corner of the main menu, menu screens and game over screen, a pause menu entry, and the `[ ]` touch button in a run; triggered on pointerup (browsers need a user gesture) and hidden where the browser has no fullscreen. iPhones get an Add to Home Screen hint instead: `apps/website/app/manifest.ts` (display fullscreen, start `/game`) and `appleWebApp` metadata make the installed game open without Safari's bars; icons in `apps/website/public/icons`, `app/icon.png`, `app/apple-icon.png`. The site bar is hidden over the game in landscape (`pointer-coarse:group-has-[[data-game-visible]]` variant in `apps/website/app/(kensai)/layout.tsx`) |
| `apps/website/e2e/mobile.spec.ts` | Phone-emulation e2e: touch joystick, buttons, rotate prompt |
| `packages/game/entities/TelegraphMarker.ts` | Attack warnings: "!" shape always, high-contrast option for colorblind players |
| `apps/website/app/credits`, `apps/website/app/privacy`, `apps/website/app/terms` | Asset credits (Ninja Adventure, CC0), privacy policy, terms of service |
| `packages/settings/consent.ts`, `apps/website/components/ConsentBanner.tsx`, `apps/website/components/LegalLinks.tsx` | Consent (analytics, ads; off until chosen, GPC honored), banner, footer and legal links; see `docs/CONSENT.md` |
| `apps/website/lib/legal.ts`, `apps/website/lib/retention.ts` | Minimum age; data retention (analytics events pruned after 13 months) |
| `docs/LAUNCH.md` | Manual launch checklist (itch.io, CrazyGames, domain, balance pass) |
| `docs/MONETIZATION.md` | Monetization plan: platforms (web, itch, CrazyGames, portals, YouTube Playables, Discord, Steam, mobile), revenue streams, cosmetic store and entitlements design, rollout |
| `packages/db/grant-admin.mjs` | Admin flag without passwords: `pnpm admin:grant` marks the first madtsuki account in the local `DATABASE_URL` database as admin (`--email`, `--revoke`; `--remote --email` for a database not on this machine). Dev also trusts any localhost port as an auth origin (`lib/auth.ts`) |
| `apps/website/app/admin/layout.tsx`, `apps/website/app/admin/page.tsx`, `apps/website/lib/adminOverview.ts`, `apps/website/app/admin/AdminToggle.tsx` | Admin menu (Overview, Analytics, Players, Flags & bans, Item drops, Heroes) inside the game shell's sidebar (back to the game in one click) and the admin home: player, run and flag counts, deepest floor, latest runs; one-button forms for the admin server actions. Admin pages are website only (no game parity) |
| `apps/website/app/admin/users`, `apps/website/lib/adminUsers.ts` | Players: search by name, email or id, filters (accounts, guests, shadowbanned, with flagged runs), paging, shadowban; a player page (`users/[id]`) with account, sign-in methods, sessions, profile, latest runs (flag or unflag) and owned items |
| `apps/website/app/admin/items`, `apps/website/lib/adminItems.ts`, `packages/game/shared/loot/dropOdds.ts` | Item drops: every version that can drop per slot (weapons first): each rarity of a regular base (Common to Legendary Katana), each named unique and Mythic, with stats at item level 100, the bonus lines it can roll, where it drops, its drop rate per kill on every tier (`dropOdds.ts`: exact odds of `rollItem`), how many players own it, each Mythic copy and its holder; rarity odds and item levels per tier, the `BALANCE.loot` knobs |
| `apps/website/app/admin/heroes`, `apps/website/lib/adminHeroes.ts` | Heroes: each playable hero's full base stat block, stats with each spec's path maxed, unlock cost and every talent (path, kind, what each rank does, the points it opens at, tree view) |
| `apps/website/app/api/admin/status`, `apps/website/components/useIsAdmin.ts` | Admin link in the site header, user menu and game-shell nav, shown to admins only (`GET /api/admin/status`) |
| `apps/website/app/admin/analytics` | Dashboard (D1 retention, median floor/run length, ad completion, deaths by floor, cheat-signal flags and distributions) for admins |
| `apps/website/app/admin/flags`, `apps/website/lib/shadowban.ts`, `apps/website/lib/admin.ts` | Shadowbans: suspicious runs are flagged on submit, players with 3 flagged runs are shadowbanned; both are hidden from everyone else's leaderboards but still shown to the player. Admin review page (flag/unflag, ban/unban, medal outliers) via server actions; `currentAdmin()` guards admin pages |
| `apps/website/lib/rewards.ts`, `apps/website/lib/medalSignals.ts` | Medal persistence: unflagged runs add their cleared rooms' medals to `player_profiles.medal_totals`; exclusive unlocks they earn go to `pending_rewards` and are granted (or voided if the run or player got flagged) on the first profile load after a 24h hold. Lifetime medal rates per fighting room list players for review on `admin/flags` |
| `packages/game/shared/meta.ts`, `apps/website/lib/retiredUnlocks.ts` | Souls formula and unlock catalog (heroes, skins), shared with the API; `RETIRED_UNLOCKS` (the augment drafts and pools removed with talent trees v2) are refunded in souls on the next profile load |
| `apps/website/lib/auth.ts` | Better Auth server config (`getAuth()`, built lazily): madtsuki is the only account system (OpenID Connect through `genericOAuth`, `apps/website/lib/madtsukiOAuth.ts`; never linked by email), guests (anonymous plugin), bearer tokens, rate limits; served by `apps/website/app/api/auth/[...all]` |
| `apps/website/lib/madtsukiDevice.ts`, `apps/website/lib/madtsukiDeviceRequests.ts`, `apps/website/app/api/madtsuki/device` | madtsuki device sign-in for builds hosted elsewhere: Kensai's server runs the device grant (client_secret_basic), keeps the device code in `madtsuki_device_requests`, verifies the ID token, finds or creates the user by the `madtsuki` account row, moves a guest's data and returns a Kensai session token |
| `apps/website/lib/authClient.ts`, `apps/website/lib/authLinks.ts`, `apps/website/lib/siteUrl.ts` | Browser auth client; callback paths and OAuth error messages; the site's configured base URL |
| `apps/website/lib/guestTransfer.ts` | Moves a guest's runs, souls, settings and events to the account they first sign in with (redirect or device code) |
| `apps/website/lib/cors.ts`, `apps/website/middleware.ts`, `apps/website/lib/securityHeaders.ts` | CORS for portal origins (`CORS_ALLOWED_ORIGINS`), a fast cookie/bearer check on protected APIs, and security headers on every response (`next.config.ts`; `CORS_ALLOWED_ORIGINS` is also the `frame-ancestors` allowlist, read at build time) |
| `apps/website/lib/profiles.ts`, `apps/website/lib/runSchemas.ts` | Server helpers: `currentUser()` (session from cookie or bearer token), profiles and souls, run request schemas |
| `apps/website/lib/displayName.ts` | Account basics: display-name rules, profanity filter and generated names |
| `apps/website/components/InventoryCard.tsx` | Profile page inventory, the same paper doll as the Armory (hero tabs: one loadout per hero, switching selects the hero): six slots (weapon, helmet, chest, gloves, boots, relic), bag with filters and sorting, drag and drop or double-click to equip for that hero's next standard run (MetaState), salvage items for souls. Hero select shows the tier and the equipped gear with a "Change gear" link to the Armory (`HeroSelectScene`, hidden for daily runs) |
| `apps/website/app/sign-in`, `apps/website/components/AccountCard.tsx`, `apps/website/components/MadtsukiSignInButton.tsx` | Sign-in page (madtsuki only; `/sign-up` redirects there), profile account card (rename, sign in with madtsuki for guests, sign out other devices, export, delete), the madtsuki button |
| `apps/website/components/GuestSession.tsx`, `apps/website/lib/guestSession.ts`, `apps/website/lib/publicPages.ts` (also `GAME_SHELL_PATHS`) | Guest sign-in (cookie on web, bearer token on CrazyGames), settings and profile sync for game-shell pages. A guest is made only when the server answered "no session": a failed session check is retried, then the game plays offline (`nextGuestSessionStep`), and `/sign-in/anonymous` refuses a browser that holds an account session (`ALREADY_SIGNED_IN`, `lib/auth.ts`). Guests get "Sign in" in the user menu, no Sign out; `signOutAndLeave` (`lib/authClient.ts`) signs out without making a new guest. Public pages (`PUBLIC_KENSAI_PATHS`: `/about`, `/heroes`, `/items`) render without waiting and start no guest session |
| `packages/game/state/types.ts` | Run counters, initial talent ranks |
| `packages/game/services/ApiService.ts`, `packages/api-client/apiFetch.ts` | All API calls go through here; `apiFetch` adds the API base URL (`NEXT_PUBLIC_API_BASE_URL`) and the bearer token |
| `packages/game/ui/` | HUD (HP, level/XP, shield, gold), Minimap, TalentTreeOverlay (the hero's two paths side by side, tiers as rows with their point gates, split slots for choice nodes, the capstone ability, rank badges and a detail panel, `TALENT_TREE_STYLE`; also the floor-complete screen with the floor's banked loot, and a read-only preview from hero select), AbilitySlot (the learned capstone ability, its key and cooldown, `ABILITY_SLOT_STYLE`; touch devices get the SKILL button instead), PauseOverlay (resume, Armory over the paused run, settings, fullscreen, quit), DamageNumbers, MedalToast, ItemToast (loot picked up or banked), ItemTooltip (stats of gear on the ground, `LOOT_STYLE.tooltip`), OverlayKit (neon modal cards, headings, buttons, chips), MenuScreenKit (full-screen menus on a calm neon backdrop), `neon.ts` (panel, corner, glow-text and slash primitives), NeonBackdrop (grid floor, embers and vignette (static layers baked into textures once) behind the main menu, menu screens and game over screen; palette `NEON` and styles `MAIN_MENU_STYLE`, `MENU_SCREEN_STYLE`, `OVERLAY_STYLE`, `HUD_STYLE`, `GAME_OVER_STYLE` in `config/ui.ts`) |
| `packages/game/shared/lifetimeXp.ts` | Lifetime XP (every XP point earned, from the run log's level and `xp`, tallied server side into `stats_totals.lifetimeXp`) and the unlimited account level |
| `scripts/generate-gear-icons.mjs` | Draws Kensai's own 16×16 armor icons (one per armor base, unique armor included) into `apps/website/public/assets/Items/Armor/` |
| `scripts/generate-ui-sounds.mjs` | Synthesizes Kensai's own UI sounds (level-up ding, room-clear ding, draft chime) into `apps/website/public/assets/Audio/Sounds/Kensai/` |
| `packages/game/shared/loot/`, `apps/website/lib/loot.ts`, `apps/website/lib/loadouts.ts` | Persistent loot: gear per hero (`loadouts.ts`: schemas, `sanitizeLoadouts`, stored in `player_profiles.loadouts`), difficulty tiers (`tiers.ts`: enemy scaling, item level ranges, rarity weights, tier unlock on victory, `gearPower`), item bases for six slots (`catalog.ts`: weapons, armor for helmet, chest, gloves and boots, relics; `ITEM_SLOTS`; named uniques in `UNIQUE_BASES`: fixed name, lines, flavor, an optional effect and drop rules, always legendary), the curated drop table (`dropTable.ts`: which uniques can drop by source (`enemy`, `elite`, `boss:<id>`), tier and floor; bosses' signature uniques; deeper floors roll higher item levels; `itemLore` for flavor and "Drops from"), regular drops pick the slot first so each slot drops as often, item rolls, stat modifiers, relic power and loadout totals (`items.ts`), drop rolls from a server-only seed (`rollDrops.ts`: every planned enemy has a small chance to carry an item, higher in elite rooms, the floor boss always drops, the chest of a treasure or shop room carries one at `chestDropChance` as carrier `wave = waves.length`, `slot 0`; `lootSeedFor` in `apps/website/lib/runSeeds.ts`), banked drops from the checkpoints (`banked.ts`: a floor banks the drops of its cleared rooms on its boss clear). In game the item falls where its carrier dies (`state/RoomLoot.ts`), glows in its rarity color (`entities/WorldItem.ts`), shows its stats on hover or when the player stands next to it (`ui/ItemTooltip.ts`) and is picked up by walking over it; items left on the ground still bank. Server helpers: loadout check, inventory cap, grants, salvage, `lootEligibility` (guests get no Mythics; `BALANCE.loot.guestLoot` can widen it) |
| `packages/game/shared/loot/codex.ts`, `apps/website/app/api/codex/route.ts`, `apps/website/app/(kensai)/items`, `apps/website/components/ItemCodex.tsx` | Item codex: every named unique and Mythic with lore, lines and where it drops; Mythic supply (`7 / 10 claimed`), holders by serial and the latest finds (`GET /api/codex`, public; `loadCodex` in `lib/mythics.ts`). In game: the Armory's Codex tab and the main menu's latest-find ticker. Leaderboards return `mythics` (owned count) and show ◆ next to the name (`boardName` in `ui/armoryModel.ts`) |
| `apps/website/lib/mythics.ts` | Mythics (`MYTHIC_BASES`, rarity `mythic`): a fixed supply of numbered copies (`mythic_copies`). A room enter reserves the lowest free copy for a Mythic candidate (accounts only; else its legendary fallback), submit holds banked copies for `mythicHoldHours` and releases the rest, the profile load grants or voids held copies (flagged run, shadowban). Salvage, an admin flag and account deletion return copies to the supply; `mythic_events` keeps each copy's history. Tests run against Postgres when `TEST_DATABASE_URL` is set |
| `packages/game/content/medalIcons.ts` | Medal art (pack skill icons), used by the in-game popups (`MedalToast`: left edge, Halo style), Records and the profile page |
| `packages/game/shared/medals.ts`, `packages/game/state/MedalTracker.ts` | Medals (multi-kill chains, rampage streaks, untouchable/flawless rooms, last breath, shadow strike): ids, rarity, rules (`MEDAL_RULES`); the tracker turns kills, damage, dodges and room clears into medals. RunState logs them per room (`RoomLog.medals`), emits `"medal-earned"` and sends each room's counts with its clear checkpoint |
| `packages/game/builds/` | `TalentRuntime` (subscribes the hooks of learned effect talents and the picked side of choice talents), `ItemRuntime` (subscribes the hooks of equipped items with an effect: relics and uniques), `GameplayEffects` interface the scene implements |
| `packages/game/content/talents.ts`, `packages/game/content/talentRules.ts`, `packages/game/content/abilities.ts` | Talent trees v2 (`docs/TALENT_TREE_PLAN.md`): per hero (ninja, brawler) two paths of 16 points over 5 tiers; node kinds `stat`, `effect` (hooks, the old augment behaviors), `choice` (pick one side for the run) and `ability` (the capstone). Rules in one Phaser-free place shared by the run, the overlays, the heroes page and the server: the spec's path opens tier by tier (`TIER_GATES`), the other path to tier II, `TALENT_POINT_CAP` = 20 a run, `replaySpends` for validation. Abilities (Shadow Clone, Fan of Blades, Whirlwind, Ground Slam) go on the secondary button; DungeonScene runs them (`performAbility`, `ABILITY_TUNING`). Also value formatting and the XP curve |
| `packages/game/combat/Volley.ts` | Angle offsets for enemy and boss projectile volleys (fans and evenly spaced rings) |
| `packages/game/content/bosses.ts` | Giant Slime, Red Samurai, Demon Cyclop: sheets, HP, phases and attack patterns (slam, dash with an end slash, fan, spiral, blade wall `wave`, summon); boss per floor theme. `loaders/assets.test.ts` checks each sheet slices into whole frames |
| `packages/game/content/balance.ts` | Balance table: enemy/boss scaling, encounter budgets, rewards, shop prices. Change difficulty numbers with the `balance-tuning` skill |
| `packages/game/combat/BossBrain.ts` | Phaser-free boss AI: HP-threshold phases cycling slam/dash/fan/spiral/summon patterns |
| `packages/game/entities/Boss.ts` | Boss entity executing BossBrain patterns; elites get affixes (fast, shielded, explosive) via `Enemy.affix` |
| `packages/game/ui/BossHealthBar.ts` | Boss name, faceset and HP bar |
| `packages/game/combat/StatusEffects.ts` | Burn, poison, bleed, slow (Phaser-free) |
| `packages/game/entities/Pickup.ts` | Gold, XP gems, hearts, potions with magnet pull |
| `packages/game/shared/dungeon/` | Phaser-free floor generator (`generateFloor`), room templates, encounter budgets, `FloorPlan` types. Treasure and shop rooms are fighting rooms with a chest (`hasChest`): doors stay open, the chest opens once the room is cleared and drops gold, XP gems, hearts and maybe an item (`BALANCE.rewards.chest`). `floors.ts`: endless floors (`CAMPAIGN_FLOORS` = 3 is the victory, the run goes on to `MAX_FLOOR` = 30; themes and bosses cycle; `endlessDepth` drives the extra scaling in `BALANCE.endless`) |
| `packages/game/dungeon/` | Runtime: `FloorBuilder` paints a FloorPlan into one tilemap (walls, doors, obstacles); `tiles.ts` theme tile ids |
| `packages/game/config/scaling.ts` | Enemy HP per floor, rank and tier, `tierDamage` (all damage to the player), `effectDamageScale` (procs and damage over time follow enemy HP on endless floors), room/floor clear points |
| `packages/game/config/balanceModel.ts`, `packages/game/config/balanceModel.test.ts`, `.agent/skills/balance-tuning/` | Balance model: best-case player damage and health per floor (read from heroes, the spec's talents and gear) against enemy scaling; `ENDLESS_TARGETS` guardrails for every hero, spec and tier; curve snapshot in `config/__snapshots__/balance-curve.md` (`pnpm --filter @kensai/game balance`, `balance:update`). Retune with the `balance-tuning` skill |
| `packages/game/loaders/DungeonLoader.ts` | Dungeon tilesets, chest, portal, shop heart |
| `packages/game/loaders/assets.test.ts` | Fails CI if a referenced asset is missing from `apps/website/public/assets` |
| `packages/db/index.ts` | Lazy Drizzle client: `getDb()` throws `DatabaseNotConfiguredError` when `DATABASE_URL` is missing |
| `packages/db/schema.ts` | Drizzle schema; migrations in `packages/db/migrations/` |
| `apps/website/lib/api.ts` | Route helpers: `handleRoute` (503 on missing DB), `jsonError`, `readJson` (refuses bodies over 64 KB, `RUN_LOG_MAX_JSON_BYTES` for run logs) |
| `packages/settings/settings.ts` | Settings zod schema (`gameSettingsSchema`), shared by client storage and `/api/settings` |
| `packages/game/scenes/startRun.ts` | Creates the server session, then starts DungeonScene with `{ sessionId }` |
| `packages/game/testing/testHook.ts` | `window.__TEST__` seam for Playwright and debugging (dev or `NEXT_PUBLIC_E2E=1`); see section 8.1 |
| `packages/game/debug/` | Dev-only debug overlay (`DebugOverlayScene`, F9) and `DEBUG_TOOLS_ENABLED` |
| `apps/website/e2e/` | Playwright smoke tests (`apps/website/playwright.config.ts`) |
| `.agent/skills/qa/` | QA skill: start the dev server and play-test with audio muted (`?mute=1`, `__TEST__.setMuted`) |
| `.agent/skills/ui-style/`, `.agent/rules/ui-style.md` | UI style skill and rule: one neon style for every game screen (kits, palette tokens, button colors); raw hex colors in `packages/game/ui` and `scenes` fail lint (`packages/game/eslint.config.mjs`) |
| `**/*.test.ts` | Vitest unit tests (one `vitest.config.ts` per package) |
| `turbo.json`, `pnpm-workspace.yaml` | Turborepo tasks and workspace packages |
| `.github/workflows/ci.yml` | CI: `turbo run lint typecheck test build`, standalone build, e2e (turbo cache in `.turbo/cache`). Manual only for now (`workflow_dispatch`) |
| `.changeset/`, `.github/workflows/changeset.yml` | Changesets: every PR adds one (`pnpm changeset`; `--empty` for internal changes) naming the game (`@kensai/kensai`, gameplay) and/or the website (`@kensai/website`, the site); other packages are ignored. `changeset.yml` refuses a PR without one |
| `.github/workflows/version.yml`, `.github/workflows/release.yml`, `scripts/release-tag.sh`, `scripts/release-notes.mjs`, `docs/RELEASING.md` | Release flow: the game and the website each have a version and `CHANGELOG.md` in their app folder. A "Release" PR bumps them; merging it tags `game-vX.Y.Z` / `website-vX.Y.Z`, and a game tag makes `release.yml` zip the itch and CrazyGames builds into a GitHub release |
| `LICENSE`, `CLA.md`, `.github/workflows/cla.yml` | AGPL-3.0-only (every `package.json` says `"license": "AGPL-3.0-only"`); Contributor License Agreement, checked on every PR by the CLA bot (signatures in `signatures/cla.json` on the `cla-signatures` branch; maintainers and bots allowlisted). The name "Kensai" is not covered by the license (trademark note in `readme.md`) |
| `CONTRIBUTING.md`, `SECURITY.md`, `CODE_OF_CONDUCT.md`, `readme.md`, `.github/assets/kensai-ninja.png` | Contributor setup and PR steps; private vulnerability reporting and what counts; Contributor Covenant 2.1; project intro (Shadow Ninja idle sprite at 10×), quick start, license and trademark |
| `.github/ISSUE_TEMPLATE/`, `.github/pull_request_template.md`, `.github/CODEOWNERS`, `.github/dependabot.yml` | Issue forms (bug, idea; blank issues off, security and privacy links), PR checklist (checks, changeset, About/PARITY, assets, CLA), review requests, monthly Dependabot bumps of the SHA-pinned actions (`changeset.yml` lets `dependabot/*` branches through without a changeset) |
| `.editorconfig`, `.nvmrc` | Editor defaults (UTF-8, LF, 2 spaces) and Node 22 (also `engines` in the root `package.json`) |
| `docs/ROADMAP.md` | v1 phases, stacked PR branches, glossary |
| `docs/LOOT_PLAN.md` | Loot v2 plan: curated drops and named uniques, Mythics (fixed supply, serials, accounts only), codex and announcements |
| `docs/TALENT_TREE_PLAN.md` | Talent trees v2 design (built): two paths per hero (spec picked in hero select), capstone abilities on the secondary button, point cap and tier gates, either/or nodes taking over the augments |
| `docs/PARITY.md`, `.agent/rules/parity.md` | Website ↔ game feature parity: the rule, its exceptions and the feature matrix |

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
- Read combat numbers through the stat pipeline (`runState.getStat(...)`); talents, items and abilities add `StatModifier`s.
- Draw randomness from `runState.rng.stream(name)`. `Math.random()` is banned in `packages/game/` by ESLint.
- Emit EventBus `"game-state-changed"` when state changes.
- Do not store score/stats in scene properties (e.g. `this.score`).

---

## 5. Phaser UI Rules

- HUD and overlays use `setScrollFactor(0)` for fixed screen elements.
- Use `packages/game/config/ui.ts` for styling (colors, font sizes, positions).
- Keep UI constants in config, not hardcoded in components.

### One visual style (neon)

Every screen uses the neon look of the main menu, HUD and game over screen.
- **Colors:** come from `NEON` and the `*_STYLE` objects in `config/ui.ts`. ESLint rejects raw hex colors in `packages/game/ui/` and `scenes/`, except black and white. `DungeonScene`'s world-space effects are exempt.
- **Full-screen menus:** build on `MenuScreenKit`.
- **Modal cards:** build on `OverlayKit`.
- **One-offs:** use the primitives in `ui/neon.ts`.

Rule: `.agent/rules/ui-style.md`. How-to and skeletons: the `ui-style` skill (`.agent/skills/ui-style/SKILL.md`).

### Website ↔ game parity

Anything a player can do or see about their progress on the website, they can do or see in the game, and the reverse. The website may add depth (longer history, bigger tables), never a player action of its own. Exceptions: account security (other devices, export, delete; passwords and email live on madtsuki.com), consent and legal; the game links to the site for those. Real-money purchases exist only on our site (website and `/game`); the itch.io and CrazyGames builds hide the store and never link to it. Admin pages (`/admin/*`) are website only and need no parity at all. The feature matrix lives in `docs/PARITY.md`: update it in the same PR when either side changes.

### About page

`/about` (`apps/website/app/(kensai)/about/page.tsx`) explains the game to players. It is public: no sign-in and no guest session (`PUBLIC_KENSAI_PATHS` in `apps/website/lib/publicPages.ts`). Any change to heroes, enemies, bosses, loot, drops, tiers, Mythics, medals or run rules updates that page in the same PR (`.agent/rules/about-page.md`).

---

## 6. API Call Rules

- Scenes and UI talk to the **platform adapter** (`getPlatform()` from `packages/game/platform`), never to ApiService directly. Adapters: `WebPlatform` (our site + API, optional ad provider), `ItchPlatform` (our API on a bearer-token guest, no ads), `CrazyGamesPlatform` (portal SDK for ads/gameplay events, our API for runs).
- All HTTP calls go through `packages/game/services/ApiService.ts` (used by the adapters).
- Analytics: `Analytics.track(name, props)` (`packages/game/services/Analytics.ts`) batches events to `POST /api/events`, only with analytics consent (`packages/settings/consent.ts`). Ads on web only with ad consent; anything new that collects data or loads third-party scripts must check `consentAllows(...)`.
- No raw `fetch` in scenes or other game code.
- Report caught errors with `reportError()` (`packages/game/services/errorReporting.ts`); never import Sentry in game code.
- Use `ApiService.startRun()`, `completeRun()`, `getProfile()`, `purchaseUnlock()`, `getLeaderboard()`.
- Every visitor has a session: `apps/website/components/GuestSession.tsx` signs in as a guest (except on public pages, `apps/website/lib/publicPages.ts`, which anyone can read with no session) (Better Auth anonymous plugin, 1-year session cookie). Signing up or a first OAuth sign-in moves the guest's progress to the account (`apps/website/lib/guestTransfer.ts`) and deletes the guest. CrazyGames and itch.io builds use a bearer token instead (`ApiService.ensureGuestSession()`).
- Server code reads the user with `currentUser()` (`apps/website/lib/profiles.ts`).

### When to Call APIs

| Event | API Call |
|-------|----------|
| Hero picked in HeroSelectScene | `POST /api/runs` `{ heroId, mode, tier?, loadout?: { weapon?, helmet?, chest?, gloves?, boots?, relic? }, spec? }` (item ids; `spec` the talent path, stored as `runs.spec`, the tree's first path when missing) → `{ runId, seed, floorSeed, boardDate, tier, loadout }`; standard = random seed, daily = the UTC day's seed. Standard runs check the tier against `player_profiles.max_tier` and copy the owned items onto the run; daily runs are tier 1 with no gear. The stored seed stays on the server: `seed` drives the client's random streams, `floorSeed` is floor 1 (`apps/website/lib/runSeeds.ts`) |
| Room entered or cleared (ranked runs) | `POST /api/runs/:id/checkpoint` `{ seq, kind, floor, roomId, medals? }` (medal counts only on clears), queued in order by `RunState` (`packages/game/state/CheckpointQueue.ts`); the server stamps its own time and checks it (`packages/game/shared/validation/checkpoints.ts`). On standard runs a room enter returns `roomDrops` (`{ wave, slot, item }`: which planned enemies carry an item (every planned enemy spawns on room entry, `wave` and `slot` only name it); a Mythic reserves its copy here and carries `mythic: { serial, supply }`). A boss clear returns `nextFloorSeed` and, on standard runs, `floorDrops` (a preview of the floor's banked loot). A checkpoint that can't be delivered makes the run unranked (never submitted) |
| Run ends (death, quit, floor 30 cleared) | `POST /api/runs/:id/complete` with `RunState.toRunLog()` (including `talents`, every point spent and the level it was spent at); the server regenerates floors, checks the log against the stored checkpoints, validates (`packages/game/shared/validation/validateRun.ts`; talent spends are replayed against the run's hero and spec with `replaySpends`) and computes the score → rank (on its mode and tier board), score, souls, `drops` (banked loot granted), `mythicsOnHold` (banked Mythics, granted after the hold), `salvageSouls`, `maxTier` |
| Page load (game-shell pages), Armory opened | `GET /api/profile` → souls, unlocks, items, Mythics on hold, max tier and gear per hero (`loadouts`) into `MetaState` (grants held Mythics whose hold is over) |
| Gear changed mid-run (Pause → Armory, standard ranked runs) | `POST /api/runs/:id/equip` `{ slot, item: null | { kind: "owned", id } | { kind: "banked", floor, index } }` → `{ loadout }`: an owned item or a drop of a floor whose boss clear this run checkpointed (`shared/loot/runGear.ts`; banked drops are worn as `run:<floor>:<index>` and still granted on submit). Updates `runs.loadout` and `runs.peak_gear_power` (suspicion uses the strongest gear worn) |
| Item salvaged (profile page, Armory) | `POST /api/profile/salvage` `{ itemId }` → souls (`BALANCE.loot.salvageSouls`) |
| Gear equipped outside a run (Armory, profile page) | `PATCH /api/profile/loadout` `{ heroId, slot, itemId: uuid | null }` → `{ loadouts }` (owned item of that slot, playable hero; one slot changes per request). First sync of a device: `PUT /api/profile/loadout` `{ loadouts }` fills the stored copy only while it is `{}` and returns the stored one (`apps/website/lib/loadouts.ts`, `shared/loot/loadouts.ts`) |
| Unlock bought (hero select, Armory or profile page) | `POST /api/profile/unlock` (exclusives with a medal `requirement` are refused: they are earned, never bought) |
| Account (sign-in page, profile page) | Better Auth through `authClient`: `signIn.social({ provider: "madtsuki" })`, `signIn.anonymous`, `revokeOtherSessions`, `signOut`. Ours: `PATCH /api/account` (rename, also in Records), `DELETE /api/account` (`{ confirm: "DELETE" }`), `GET /api/account/export` |
| Sign in with madtsuki in a portal build (Records) | `POST /api/madtsuki/device` → `{ requestId, userCode, verificationUri, verificationUriComplete, interval, expiresIn }`; `POST /api/madtsuki/device/poll` `{ requestId }` (with the guest's bearer token) → `{ status: pending | slow_down | denied | expired | error }` or `{ status: "approved", token }` (the account's bearer token; the guest's data moves to it). On our site the game uses the redirect (`POST /api/auth/sign-in/social`) |
| Armory Codex tab, main menu, `/items` | `GET /api/codex` → Mythic supply, holders and the latest finds (`getPlatform().getCodex()`) |
| Stats page, Records, menu leaderboard | `GET /api/runs` (history, `ApiService.getRunHistory()`), `GET /api/leaderboard?board=daily|weekly|alltime&mode=standard|daily&tier=1-5&date=&limit=` (best per player per tier, with `mythics` owned; flagged runs and shadowbanned players only show to themselves) |

### Database

| Table | Purpose |
|-------|---------|
| `users` | Accounts and guests. Better Auth's user: `display_name` is its `name`, `is_guest` its `isAnonymous`. Guests have a placeholder email on `guest.kensai.invalid`. `email_verified` is madtsuki's claim, informational only. `shadowbanned` hides all their runs from others. `is_admin` opens `/admin` for non-guests (`currentAdmin()` in `lib/admin.ts`); set it with `pnpm admin:grant` |
| `sessions` | Better Auth sessions (1 year); deleting a row signs that device out |
| `accounts` | Sign-in methods per user: `madtsuki` only (`account_id` = madtsuki's `sub`) |
| `madtsuki_device_requests` | Pending device sign-ins: the device code (server only), poll interval and expiry behind the opaque `requestId` |
| `verifications` | Better Auth's short-lived values (OAuth state) |
| `auth_rate_limits` | Better Auth's per-IP limits on `/api/auth/*` |
| `runs` | One row per run: seed (server only), mode, hero, `spec` (talent path), `tier`, `loadout` (items equipped, changed mid-run by the equip route), `peak_gear_power`, status (active → submitted/rejected), result, score, souls, server-timestamped `checkpoints`, `suspicion` report, `flagged` (hidden from others' boards) |
| `player_profiles` | Souls, unlocks, stat totals (incl. fighting rooms cleared and lifetime XP), lifetime medal totals, `max_tier`, `loadouts` (gear per hero for its next standard run; items no longer owned are dropped on read) per user |
| `player_items` | Loot a player owns: base, slot, rarity, item level, quality, extra lines, `mythic_serial` for Mythics. Granted on submit for unflagged standard runs (one row per run, floor and drop); over the inventory cap drops become souls. Flagging a run on `admin/flags` deletes its items |
| `mythic_copies` | One row per Mythic copy (`mythic_id`, `serial`): available, reserved (run, drop, `reserved_until`), held (`grant_at`) or owned (`player_item_id`). A copy whose user is gone counts as free |
| `mythic_events` | Each copy's history: found, granted, voided, released, salvaged, revoked |
| `pending_rewards` | Exclusive unlocks earned with medals, on hold until `grant_at`; one per user and unlock |
| `user_settings` | Game settings JSON |
| `rate_limits` | Token buckets (`apps/website/lib/rateLimit.ts`) for run start/checkpoint/complete, device sign-in start and poll, unlocks, account changes and export, settings saves |

The client never sends a score: `packages/game/shared/scoring.ts` (`computeScore`) is the single score formula, used for the HUD and recomputed by the server from the validated run log.

---

## 7. Asset Workflow

Assets are split into two folders:

| Folder | Purpose |
|--------|---------|
| `assets/` | **Source assets** – raw files from packs, Tiled maps, tilesets. Not served to users. |
| `apps/website/public/assets/` | **Runtime assets** – only what the game loads. Served by Next.js and downloaded by the browser. |

### Workflow

1. **Edit** assets in `assets/` (Tiled maps, tilesets, character sprites, etc.).
2. **Copy** only what the game needs into `apps/website/public/assets/` before running or deploying.
3. The game loads from `/assets/...` (files in `apps/website/public/` are served at the root).

### Examples

- **Maps**: Edit in Tiled → export JSON to `assets/maps/` → copy to `apps/website/public/assets/maps/`.
- **Characters**: Run `pnpm copy-character <characterId> [assetPrefix]` (e.g. `pnpm copy-character Boy boy`) to copy from `assets/Actor/Characters/` to `apps/website/public/assets/game/`.
- **Tilesets**: Copy tileset images used by your maps to `apps/website/public/assets/tilesets/`.

---

## 8. Build & Development

Run everything from the repo root. Root scripts call `turbo run <task>` (cached in `.turbo/`) or `pnpm --filter <package>`.

```bash
pnpm install
pnpm dev          # Applies pending migrations (warns if the DB is down), then web app at http://localhost:3000
pnpm build        # Web app; uses webpack (Turbopack build has known issues with /game)
pnpm start        # Production server
pnpm lint         # ESLint in every package (no default exports outside Next.js files)
pnpm typecheck    # tsc --noEmit in every package, strict flags in section 3
pnpm test         # Vitest unit tests in every package
pnpm test:e2e     # Playwright smoke tests (builds the web app first)
pnpm build:game   # Standalone game for itch.io/portals → apps/kensai/dist/ (KENSAI_PLATFORM=itch|crazygames|web)
pnpm admin:grant  # Mark the first local madtsuki account as admin (sign in once first; --email, --revoke)
pnpm db:migrate   # Also db:create (generate a migration), db:studio, db:reset (wipe the local DATABASE_URL database and migrate again; refuses non-local hosts)
pnpm changeset    # Add a changeset to every PR (`--empty` for docs-only or internal); see docs/RELEASING.md
```

One package only: `pnpm turbo run test --filter=@kensai/game`. Add a dependency: `pnpm --filter @kensai/website add <name>`.

Add `apps/website/.env.local` with `DATABASE_URL` and `AUTH_SECRET` (Next reads it from the app folder). `pnpm db:migrate` reads `DATABASE_URL` from the shell environment, falling back to `apps/website/.env.local` (never on Vercel).

**Deploys:** the Vercel project's Root Directory is `apps/website`. Vercel runs `pnpm vercel-build` (`apps/website/vercel.json`), which applies migrations (`packages/db/migrate.mjs`) before `next build`. Only website releases deploy: `scripts/vercel-ignore-build.sh` (`ignoreCommand`) skips PR previews and every push to `main` that does not bump `apps/website/package.json`, so production deploys when a Release PR with a website bump merges. `/api/health` reports DB status, `VERCEL_ENV` and commit. Setup steps: `docs/API_AND_DATABASE.md`.

### 8.1 Debug tools

Available in `pnpm dev` and e2e builds (`NEXT_PUBLIC_E2E=1`) only. Production bundles fold the check in `packages/game/main.ts` to false and leave the overlay out (`apps/website/next.config.ts` always defines `NEXT_PUBLIC_E2E` so this works). Any debug command marks the run as a debug run: it is never submitted to the server.

**Overlay (F9 during a run):** FPS, entity and enemy counts, seed, floor, room, HP, gold, level. Buttons: god mode, one-hit kills, hitboxes (Arcade physics debug), kill all enemies, +100 gold, +1 level of XP, +1 talent point, equip any item base (legendary, this run only), spawn any enemy or boss (other floors' bosses load on demand), next floor, restart with a seed (offline run), kill player.

**`window.__TEST__`** (browser console or Playwright):

| Call | Does |
|------|------|
| `ready`, `getActiveSceneKeys()`, `getSeed()`, `getFloor()`, `getCurrentRoomId()`, `getScore()`, `getHealth()`, `getGold()` | Read state |
| `startRun()` / `startRunWithSeed(seed, heroId?, tier?)`, `getTier()` | Server run / offline run on a fixed seed and tier |
| `openScene(key)` | Start a scene (e.g. `ArmoryScene`) in place of the active one |
| `getFloorPlan()`, `teleportToRoom(id)`, `isRoomCleared(id)`, `interact()`, `continueFloor()` | Move through a floor |
| `getEnemyCount()`, `getEnemyPositions()`, `killAllEnemies()` | Enemies |
| `debug.setGodMode(on)`, `debug.setOneHitKills(on)`, `debug.togglePhysicsDebug()` | Cheats and hitboxes |
| `debug.spawn(id)`, `debug.grantGold(n)`, `debug.grantXp(n)`, `debug.grantTalentPoints(n)`, `debug.spendTalent(nodeId, choiceId?)`, `debug.equipItem(baseId, rarity?, itemLevel?)`, `debug.dropItem(baseId, rarity?, itemLevel?)` (glowing item next to the player), `debug.jumpToFloor(n)`, `debug.killPlayer()` | Same as the overlay |
| `getSceneTexts(sceneKey)`, `debugState()` | Inspect a scene's text, stuck-state flags |
| `flushAnalytics()`, `throwSceneError()` | Analytics consent and error-monitoring checks |
| `getFps()`, `getPlayingMusic()` | Frame rate the loop reaches; music keys playing now |
| `setMuted(on)`, `isMuted()` | Mute all game audio without changing saved settings; `?mute=1` on the page URL mutes from boot |

`apps/website/e2e/smoke.spec.ts` uses it for the fixed-seed smoke test (boot, start run, die, game-over summary). Always QA with audio muted: open `/game?mute=1` and follow the `qa` skill (`.agent/skills/qa/SKILL.md`).

---

## 9. Rules Evolution

If you modify any files/styles/structures/configurations/workflows mentioned in this file, **update this AGENTS.md** to keep it up-to-date.

---

## 10. Glossary

| Term | Meaning |
|---|---|
| **Run** | One attempt from floor 1 until death, quit or floor 30. Replaces "session" and "round". |
| **Floor** | One generated dungeon level (graph of rooms) ending in a boss room. Floors 1-3 are the campaign (beating floor 3 is the victory); deeper floors are endless. |
| **Room template** | Hand-made room layout (walls, doors, spawn markers, props). |
| **Talent** | Per-hero tree node; points come from leveling up during a run. Resets each run. |
| **Spec** | The talent path a hero plays a run in, picked in hero select. Opens all five tiers of that path and its capstone ability. |
| **Ability** | A spec's capstone talent: an active skill on the secondary button with a cooldown. |
| **Gold** | In-run currency for shop rooms. |
| **Souls** | Persistent meta currency earned per run; spent on unlocks. |

Roadmap and stacked-PR branches: `docs/ROADMAP.md`.
