# Monetization plan

Goal: put Kensai on every platform that will take it and earn on each one,
without splitting the game. Researched 2026-11-29. Platform terms change
often, so check each platform's current terms before signing up. Lines marked
**(verify)** came from third-party sources or could not be confirmed.

## Principles

1. **One game everywhere.** Every build has the full game. Platforms differ
   only in how they earn (ads, paid copy, store) and what they connect to
   (accounts, leaderboards). Portals rank games by playtime and retention, so
   a cut-down "lite" build gets less traffic.
2. **Cosmetics only, never power.** Paid items are skins, effects and
   supporter packs. Heroes, tiers, augment pools and loot stay earned with
   souls and runs. Leaderboards and anti-cheat (`docs/ARCHITECTURE.md`)
   assume no one can buy an advantage.
3. **Souls stay free.** Players earn souls by playing. Real money never
   buys souls (no "buy 500 souls"). The money catalog is a separate list.
4. **Each platform sells through its own store.** Steam, Apple, Google,
   Discord, Telegram and CrazyGames all require their own payment system for
   digital goods. The web uses ours.
5. **One account, items kept on the server.** A purchase becomes an
   entitlement row on our server, whichever store sold it. A skin bought on
   Steam shows on the website when the accounts are linked. Prices are the
   same everywhere (several stores require this).
6. **No purchases on itch.io or CrazyGames** (decided 2026-12-01). Those
   builds earn from pay-what-you-want (itch) and ads (CrazyGames) only. The
   store exists on our site: the website and the game played there
   (`/game`). The itch and CrazyGames builds hide the store, never
   mention it and never link to it. This is a parity exception
   (`docs/PARITY.md`). Items bought on our site show wherever that account
   plays; portal players are separate guests, so they never see them. That
   only works because purchases are cosmetic (principle 2).

## Revenue streams

| Stream | Where | Notes |
|--------|-------|-------|
| Rewarded ads (revive, reroll, double souls) | Web, CrazyGames, other portals, YouTube Playables | Already built (`packages/game/platform/`). Opt-in only |
| Interstitial ads between runs | Web, portals | Already paced (`interstitial pacing`). Never mid-run |
| Cosmetic store (skins, hit effects, trails, name colors) | Web, later Steam, mobile, Discord, Telegram. Not itch or CrazyGames | Main new work |
| Supporter pack (one-time: exclusive skin, badge on boards, no ads on web) | Web, Steam, mobile | Simple first product. "No ads" applies to our own ad slots only |
| Paid copy | Steam (premium), itch (pay-what-you-want) | Steam copy includes the supporter pack, no ads |
| Season pass (cosmetic track from playing) | Later, once there's an audience | Needs live content |
| Donations / tips | itch, website (Ko-fi / GitHub Sponsors link) | No cost, small |

## Platforms

Ordered by effort, smallest first. "Build" names the `KENSAI_PLATFORM` adapter.

### 1. Our website (main version)

- **Build:** `WebPlatform`. Has accounts, leaderboards, loot sync and every
  feature.
- **Earns from:** our own ad provider (only with ad consent,
  `packages/settings/consent.ts`), the cosmetic store and the supporter pack.
- **Payments:** use a **merchant of record** (Paddle, Lemon Squeezy, or the
  Xsolla Web Shop) instead of plain Stripe, so it handles VAT/sales tax and
  refunds worldwide.
- **Ads:** a web-game ad network (e.g. AdinPlay, Google H5 Games Ads (verify
  eligibility)) behind the existing ad-provider interface.
- **Cost:** domain and hosting (Vercel, Neon), plus the payment provider's fee.

### 2. itch.io

- **Build:** `ItchPlatform` (no ads; same server, progress and loot as the website, as a bearer-token guest).
- **Earns from:** pay-what-you-want (free with a suggested price), donations,
  and a "supporter" reward tier on the page that gives a code for the
  supporter pack on our site.
- **No in-game store:** itch has no payment API for browser games, and the
  itch build hides our store (principle 6).
- **Links:** itch is fine with linking to our site. Players are guests on a
  bearer token; moving that guest to a site account is not built yet.
- **Cost:** free. itch takes a share the developer chooses (default 10%).

### 3. CrazyGames

- **Build:** `CrazyGamesPlatform`.
- **Earns from:** ad revenue share through their SDK (only their ads are
  allowed; none until Full Launch). Lean on rewarded ads (revive, double
  souls); keep interstitials between runs at the current pacing.
- **No in-game purchases** (principle 6). Their Xsolla integration
  (invite-only, Full Launch, signed-in CrazyGames users only) stays an option
  if that changes.
- **Links:** the menu may link to Discord or a developer site only if the link
  doesn't lead straight to a playable web version of the game. No
  cross-promotion during play. So: no "play the full game on our site."
- **Exclusivity:** current terms say this is not exclusive **(verify)**.
- **Cost:** free.

### 4. Other web portals

Each needs a small adapter (SDK for ads and gameplay events) like
`CrazyGamesPlatform`.

| Portal | Model | Catch |
|--------|-------|-------|
| **Poki** | Ad revenue share, negotiated per game | Asks for **web exclusivity** (five to seven years by source, verify). Going exclusive rules out every other web portal, including CrazyGames. Decide this before submitting anywhere |
| **GameDistribution** | Ad revenue share, sends the game to hundreds of partner sites | Not exclusive, but conflicts with Poki exclusivity |
| **Newgrounds** | Ad revenue share, supporter culture | Small, allows links |
| **Game Jolt** | Ad revenue share, paid or PWYW | Small |
| **Armor Games, Y8, Kongregate** | Sponsorship or ad share (check what each still offers) | Varies |

**Decision needed:** Poki exclusive (deeper partnership, one portal) or
"everywhere" (CrazyGames + GameDistribution + the rest). This plan assumes
**everywhere**, so Poki is skipped unless they offer a non-exclusive deal.

### 5. YouTube Playables

- **Build:** a new adapter for the Playables SDK (WebGL/Canvas supported).
- **Earns from:** ads (pre-roll by YouTube, interstitials we trigger). Revenue
  share is still a pilot with selected creators. Developer access is through
  an application form.
- **Catch:** strict size and load-time limits **(verify)**. The asset budget is
  15 MB today (`packages/game/loaders/assetManifest.ts`). No external links.

### 6. Discord Activities

- **Build:** a new adapter using the Embedded App SDK. The game runs in an
  iframe inside Discord voice channels. Good fit for co-op later.
- **Earns from:** Premium Apps: durable SKUs (skins) and consumables, sold
  through Discord's checkout. Prices are set in USD and localized by Discord. Fee
  reported as 15% up to $1M then 30% **(verify)**.
- **Accounts:** link the Discord user to their madtsuki account (madtsuki is
  Kensai's only account system).

### 7. Steam (PC)

- **Build:** desktop wrapper (Tauri, already on the roadmap in
  `docs/LAUNCH.md`) around the standalone build, plus Steamworks
  (achievements, cloud save, overlay).
- **Earns from:** a premium price (e.g. $4.99–$9.99) and cosmetic DLC or
  in-game items through Steam Microtransactions. In-game digital purchases on
  Steam must use Steam's payment system.
- **Cost:** $100 Steam Direct fee per game (recouped after sales). Steam takes
  30% (25% after $10M, 20% after $50M).
- **Extra work:** a store page, a trailer, capsule art, a demo for Next Fest,
  and controller support (already done, `packages/game/input/gamepad.ts`). Steam
  Deck verified is a plus (touch-free, 1280×800 already the base size).
- **Accounts:** sign in with the Steam ticket and link it to our account.
  Without a link, the game runs offline.

### 8. Mobile stores

- **Build:** Capacitor (or a TWA for Android) wrapper around the web build.
  Phone layout and touch controls are already done.
- **Google Play:** $25 one-time. Play Billing is required for digital goods.
  15% on the first $1M a year.
- **Apple App Store:** $99/year. Apple In-App Purchase is required for
  digital goods (US rules on external purchase links changed in 2025,
  verify for your region). 15% with the Small Business Program.
- **Earns from:** free with ads (AdMob instead of web ads) plus the cosmetic
  store, or a paid version.
- **Catch:** store review, privacy labels, age rating, and an account-deletion
  flow inside the app (we have `DELETE /api/account`).

### 9. Others to check

- **Microsoft Store:** can list the PWA. Registration for individual
  developers reportedly became free in 2025 **(verify)**.
- **Telegram Mini Apps:** digital goods must be sold for Telegram Stars.
- **Facebook / Meta Instant Games:** check whether Meta still accepts new web
  games before doing any work.
- **Epic Games Store, GOG:** only after Steam shows traction.
- **Reddit (Devvit games):** experimental, check monetization.

## What we build

In order. Each step ships on its own.

1. **Entitlements on the server.** New `purchases` / `entitlements` tables
   (user, item, source store, store transaction id, refunded). `GET
   /api/profile` returns entitlements next to unlocks. Refunds and chargebacks
   remove them. The paid catalog goes next to the unlock catalog in
   `packages/game/shared/meta.ts` (kind `"paid"`, price in cents, never souls).
2. **Store capability on `PlatformAdapter`.**
   `platform.store(): StoreProvider | null`, with `listProducts()`,
   `purchase(id)` and `restore()`. The UI shows the store only when it isn't
   null. Implementations: web (merchant of record), later Steam, Play
   Billing, Apple IAP, Discord SKUs, Telegram Stars. itch and CrazyGames
   return null.
3. **Store UI.** A Store tab in the Armory (on our site) and on the profile
   page, built on `MenuScreenKit` and `InventoryCard`. Hero select previews
   skins.
4. **Webhooks.** One route per store (`/api/purchases/<store>/webhook`)
   that checks the signature, grants the entitlement and is idempotent on the
   transaction id.
5. **Website first**, then Steam, mobile, Discord.
6. **More cosmetics.** The pack has many characters for skins. Add hit
   effects, slash colors, dash trails and name colors (stat-free, so safe
   for leaderboards).

## Rollout

| Phase | Platforms | Money |
|-------|-----------|-------|
| 1. Launch | Website, itch, CrazyGames | Ads, PWYW, donations |
| 2. Store | Website store + supporter pack | Cosmetics |
| 3. More web | GameDistribution, Newgrounds, Game Jolt, YouTube Playables (apply), Discord | Ads, Discord SKUs |
| 4. Steam | Steam page early (wishlists), demo in Next Fest, then release | Premium + DLC |
| 5. Mobile | Google Play, then App Store | Ads + IAP |

Start the Steam page during phase 1: wishlists take months to build up.

## Metrics

Add to `/admin/analytics`: revenue per platform, ARPDAU (average revenue per
daily active user), ad fill and completion per platform, store conversion
(store opened → purchase), refunds. Every purchase event needs analytics
consent like other events.

## Legal and admin

- Terms of service and privacy page: add purchases, refunds, the payment
  providers and each platform's data.
- Tax: a merchant of record covers web sales. Steam, Apple, Google and
  CrazyGames handle tax on their own sales. Each one needs tax forms (W-9 /
  W-8) and bank details. The user fills these in.
- Age: no loot boxes or random paid items (banned or regulated in several
  countries). Sell named items at a fixed price.
- Keep the asset credits (`/credits`) in every build. The Ninja Adventure pack
  is CC0, so selling skins made from it is allowed.

## Sources

- [CrazyGames: in-game purchases](https://docs.crazygames.com/sdk/in-game-purchases/)
- [CrazyGames: requirements](https://docs.crazygames.com/requirements/intro/)
- [CrazyGames: gameplay requirements](https://docs.crazygames.com/requirements/gameplay/)
- [CrazyGames developer terms (2025)](https://files.crazygames.com/documents/developer_terms_20250818.pdf)
- [Poki: deals](https://sdk.poki.com/deals)
- [Poki: bonus](https://sdk.poki.com/bonus)
- [itch.io: how buying works](https://itch.io/docs/creators/how-buying-works)
- [itch.io forum: API for in-game purchases](https://itch.io/t/2849723/itchio-api-for-in-game-purchases)
- [Discord: app monetization](https://docs.discord.com/developers/platform/app-monetization)
- [Discord: IAP for Activities](https://docs.discord.com/developers/monetization/implementing-iap-for-activities.md)
- [YouTube Playables: monetization](https://developers.google.com/youtube/gaming/playables/reference/monetization)
- [YouTube Playables FAQ](https://developers.google.com/youtube/gaming/playables/support/faq)
