# Launch checklist

Steps that need a person (accounts, store pages, legal review). Code-side
preparation is done in the repo; each item says what is already in place.

## Before launch

- [ ] **Balance pass** from a closed playtest. Use `/admin/analytics` (needs
      `users.is_admin`) for D1 retention, median floor, run length and deaths by
      floor; tune `packages/game/content/balance.ts`.
- [ ] **Trailer GIF / screenshots** for the landing page and store pages
      (record a run on floor 1 and a boss fight; 10–15 s, under 5 MB).
- [ ] **Privacy page review** (`apps/website/app/privacy/page.tsx`): describes what the code
      collects today; have it reviewed before ads go live.
- [ ] **Performance check** on a mid-range laptop: 60 fps with ~40 enemies on
      screen (projectiles, damage numbers and pickups are pooled).

## itch.io

1. `KENSAI_PLATFORM=itch KENSAI_API_BASE_URL=https://<domain> pnpm build:game` → `apps/kensai/dist/` (no ads; our API on a bearer-token guest).
2. Zip the contents of `apps/kensai/dist/` and upload as an HTML5 game
   (viewport 1280×800, "fullscreen button" on, "mobile friendly" on, orientation landscape).
   The game's own fullscreen button only shows when itch's iframe allows fullscreen.
3. Credits: link `/credits` text (Ninja Adventure pack by Pixel-boy & AAA, CC0).
4. Add `https://*.itch.zone` to `CORS_ALLOWED_ORIGINS` in Vercel (itch serves HTML5 games
   from `html-classic.itch.zone`; check the game's origin in the browser if requests fail).
   Without it the game still runs, offline.

## CrazyGames

1. Host the web build (Vercel) and submit the URL
   `https://<domain>/kensai/game?platform=crazygames`, or upload
   `KENSAI_PLATFORM=crazygames KENSAI_API_BASE_URL=https://<domain> pnpm build:game`.
2. Test in their QA tool: rewarded ads (revive, reroll, double souls),
   midgame ads between runs, `gameplayStart/Stop`.
3. Set `CORS_ALLOWED_ORIGINS` in Vercel to the CrazyGames origins the game runs on
   (e.g. `https://*.crazygames.com`). The CrazyGames build signs in as a guest with a
   bearer token, so runs keep saving when their iframe blocks our cookies.

## Own domain (Vercel + Neon)

1. Neon database; set `DATABASE_URL`, `AUTH_SECRET` in Vercel. Make yourself an admin after signing up and verifying your email: `UPDATE users SET is_admin = true WHERE lower(email) = 'you@example.com';`
2. `pnpm db:migrate` against Neon before the first deploy.
3. Point the domain at Vercel; check `/api/health` reports `connected`.

## After launch

- Monetization and more platforms: `docs/MONETIZATION.md`.
- More floors and bosses, more heroes (other pack characters), Steam build via
  Tauri, input recording + replay verification for leaderboards.
