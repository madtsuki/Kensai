# Launch checklist

Steps that need a person (accounts, store pages, legal review). Code-side
preparation is done in the repo; each item says what is already in place.

## Before launch

- [ ] **Balance pass** from a closed playtest. Use `/admin/analytics` (set
      `ADMIN_EMAILS`) for D1 retention, median floor, run length and deaths by
      floor; tune `packages/game/content/balance.ts`.
- [ ] **Trailer GIF / screenshots** for the landing page and store pages
      (record a run on floor 1 and a boss fight; 10–15 s, under 5 MB).
- [ ] **Privacy page review** (`apps/web/app/privacy/page.tsx`): describes what the code
      collects today; have it reviewed before ads go live.
- [ ] **Performance check** on a mid-range laptop: 60 fps with ~40 enemies on
      screen (projectiles, damage numbers and pickups are pooled).

## itch.io

1. `KENSAI_PLATFORM=itch pnpm build:game` → `apps/game-standalone/dist/` (offline, no ads).
2. Zip the contents of `apps/game-standalone/dist/` and upload as an HTML5 game
   (viewport 1280×800, "fullscreen button" on).
3. Credits: link `/credits` text (Ninja Adventure pack by Pixel-boy & AAA, CC0).

## CrazyGames

1. Host the web build (Vercel) and submit the URL
   `https://<domain>/kensai/game?platform=crazygames`, or upload
   `KENSAI_PLATFORM=crazygames pnpm build:game`.
2. Test in their QA tool: rewarded ads (revive, reroll, double souls),
   midgame ads between runs, `gameplayStart/Stop`.
3. Third-party cookies may be blocked in their iframe; runs then play offline.

## Own domain (Vercel + Neon)

1. Neon database; set `DATABASE_URL`, `AUTH_SECRET`, `ADMIN_EMAILS` in Vercel.
2. `pnpm db:migrate` against Neon before the first deploy.
3. Point the domain at Vercel; check `/api/health` reports `connected`.

## After launch

- More floors and bosses, more heroes (other pack characters), Steam build via
  Tauri, input recording + replay verification for leaderboards.
