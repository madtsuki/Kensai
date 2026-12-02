# Consent, privacy and terms

## Decision: our own consent banner for now

The web build has no ad network yet (only the development `DemoAdProvider`), and analytics are first-party (`POST /api/events`, no third-party scripts). A small first-party banner (`apps/website/components/ConsentBanner.tsx`) is enough today and keeps the bundle free of CMP scripts.

**Before adding Google ad networks (AdSense, Ad Manager, AdMob H5) on our domain**, switch to a Google-certified CMP that implements IAB TCF v2.2 for EEA/UK visitors. The free option is Google's "Privacy & messaging" (Funding Choices); paid options include Cookiebot and Didomi. Keep `packages/settings/consent.ts` as the single place the game reads consent from: the CMP's callback calls `saveConsent({ analytics, ads })`, so the platform adapter and analytics gates stay unchanged.

Portals (CrazyGames, itch.io) run their own consent for their own embeds and ads. The standalone itch and CrazyGames builds call only our API (and the CrazyGames SDK); analytics still waits for consent.

## How consent is enforced

| Purpose | Default | Gate |
|---------|---------|------|
| Gameplay analytics | off until accepted | `Analytics.track` / `flush` (`packages/game/services/Analytics.ts`) |
| Ads on our site | off until accepted; always off with Global Privacy Control | `WebPlatform.canShowRewarded` / `showRewardedAd` / `showInterstitial` |
| Error monitoring | on (needed to keep the game working; PII scrubbed, no ad/analytics network) | `apps/website/lib/monitoring/` |
| Sign-in cookie, local storage for guest and settings | on (strictly necessary) | — |

The choice is stored in `localStorage["kensai-consent"]` with a version. Bumping `CONSENT_VERSION` asks everyone again. "Privacy choices" links (footer, game sidebar) reopen the banner.

The e2e test `declining consent sends no analytics or ad requests` checks the definition of done.

## Age policy

Accounts are for players aged 13 or older (`MINIMUM_AGE` in `apps/website/lib/legal.ts`, COPPA). Sign-up requires confirming age and accepting the terms. The OAuth buttons state the same. The game is not directed at children. Ads only run after explicit consent and are never targeted at children. If an ad network is added, request non-personalized ads for users who have not consented and set the network's child-directed / under-age-of-consent flags where it offers them.

## Pages

- `/privacy`: what we collect, consent and GPC, ads, retention (analytics events pruned after 13 months by `apps/website/lib/retention.ts`), deletion and export, children, processors, contact.
- `/terms`: age, accounts, leaderboard conduct and cheating, virtual items, warranty.
- Footer links (privacy, terms, credits, privacy choices) on every page; in the game shell they sit at the bottom of the sidebar.

Set `NEXT_PUBLIC_CONTACT_EMAIL` to show a contact address. Have both pages reviewed by someone qualified before launch.
