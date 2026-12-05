# Website ↔ game parity

**Rule:** anything a player can do or see about their progress on the website, they can also do or see in the game. The website can add depth (longer history, bigger tables, a shareable page) but never owns a player action.

Why: most players reach Kensai through a portal (itch.io, CrazyGames) or straight into `/kensai/game` and never open the profile page. A feature that only exists on the website is invisible to them.

## Exceptions

These stay on the website, and the game links to them (an "Account" button that opens the site):

- **Account security:** sign up, sign in, password reset, email verification, OAuth linking, signing other devices out, data export, account deletion. They need email links, real form fields and password managers.
- **Consent and legal:** the consent banner, privacy policy, terms and credits.
- **About page:** `/kensai/about` explains the game (runs, heroes, enemies, bosses, loot, uniques and Mythics). It shows no progress and offers no action; the game teaches the same through its tutorial, Controls screen, hero select and Codex.
- **Purchases (real money):** the cosmetic store is on our site only, on the website and in the game played there (`/kensai/game`). The itch.io and CrazyGames builds hide it, never mention it and never link to it (CrazyGames bans sending players to a playable web version). Purchases stay cosmetic, so portal players lose nothing that matters for runs or leaderboards. See `docs/MONETIZATION.md`, principle 6.
- **Admin:** `/admin/*` is for us, not players: website only, never in the game (overview, analytics, players, flags and bans, item drops).

When the API can't be reached (no network, the itch zip opened from disk), features that need it show "online only" instead of hiding.

## Feature matrix

| Feature | Website | Game | Status |
|---|---|---|---|
| Leaderboards: daily run, today, this week, all time | `/kensai/stats` | Menu → Leaderboard | Hidden (`LEADERBOARDS_ENABLED`) |
| Leaderboards per tier, revive marker | `/kensai/stats` | Menu → Leaderboard | Hidden (`LEADERBOARDS_ENABLED`) |
| Run history (last 25 runs, mode and tier) | `/kensai/stats` | Menu → Records → Run history | Done |
| Lifetime totals (runs, victories, kills, best score, deepest floor, lifetime XP, account level) | `/kensai/profile` | Menu → Records | Done |
| Name, guest status, souls | `/kensai/profile` | Menu → Records | Done |
| Rename | `/kensai/profile` | Menu → Records | Done |
| Account security (sign-up, password, export, delete) | `/kensai/profile` | Records → "Manage account" opens the site (web only) | Exception |
| Inventory: paper doll (6 slots) per hero (hero switcher, which also selects the hero; items worn by another hero are marked and can't be salvaged), bag filter and sort dropdowns, drag-and-drop equip (saved to the account, so both sides and every device see the same gear), stat comparison against the equipped item | `/kensai/profile` (hero tabs) | Menu → Armory → Inventory (`<` `>` by the hero name); hero select shows the selected hero's gear and links there | Done |
| Mythics on hold (serial, time left) | `/kensai/profile` (inventory card) | Armory (detail panel) and the game over screen | Done |
| Item codex: named items, Mythic supply, holders, latest finds | `/kensai/items` | Menu → Armory → Codex; latest find on the main menu | Done |
| Mythic holder badge (◆) on leaderboards | `/kensai/stats`, home high-score board | Menu leaderboard | Hidden (`LEADERBOARDS_ENABLED`) |
| Salvage | `/kensai/profile` | Menu → Armory | Done |
| Unlock shop (heroes, skins) | `/kensai/profile` | Menu → Armory → Unlocks; heroes also in hero select | Done |
| Medal totals (with medal art), exclusive progress, pending rewards | `/kensai/profile` | Menu → Records → Medals | Done |
| Heroes: stats, unlock cost, talent trees | `/kensai/heroes` | Hero select ("View talents"), in a run (T) | Done |
| Skins | — | Hero select | Done |
| Tier select | — | Hero select | Done (a run setting, game only) |
| Change gear mid-run (owned items and drops of banked floors) | — | Pause → Armory in a run | Done (a run action, game only) |
| Audio, screen shake, high-contrast warnings | `/kensai/settings` | Menu → Settings; also Pause → Settings in a run | Done |
| Aim mode, key bindings | `/kensai/settings` | Menu → Settings | Done |
| Touch controls (button size, left-handed) | `/kensai/settings` | Menu → Settings → Touch controls (touch devices; key bindings tab elsewhere) | Done |
| Controls reference, replay tutorial | — | Menu → Controls | Done (game only) |

Update this table when either side gains or loses a feature.
