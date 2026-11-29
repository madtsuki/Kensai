# Website ↔ game parity

**Rule:** anything a player can do or see about their progress on the website, they can also do or see in the game. The website can add depth (longer history, bigger tables, a shareable page) but never owns a player action.

Why: most players reach Kensai through a portal (itch.io, CrazyGames) or straight into `/kensai/game` and never open the profile page. A feature that only exists on the website is invisible to them.

## Exceptions

These stay on the website, and the game links to them (an "Account" button that opens the site):

- **Account security:** sign up, sign in, password reset, email verification, OAuth linking, signing other devices out, data export, account deletion. They need email links, real form fields and password managers.
- **Consent and legal:** the consent banner, privacy policy, terms and credits.
- **Admin:** `/admin/*` is for us, not players.

Offline builds (itch.io) have no server: features that need the API show "online only" instead of hiding.

## Feature matrix

| Feature | Website | Game | Status |
|---|---|---|---|
| Leaderboards: daily run, today, this week, all time | `/kensai/stats` | Menu → Leaderboard | Game lacks "Today" (PR 4) |
| Leaderboards per tier, revive marker | — | Menu → Leaderboard | Website lacks both (PR 4) |
| Run history (last 25 runs) | `/kensai/stats` | — | Gap (PR 3) |
| Lifetime totals (runs, victories, kills, best score, deepest floor) | `/kensai/profile` | — | Gap (PR 3) |
| Name, guest status, souls | `/kensai/profile` | Souls only | Gap (PR 3) |
| Rename | `/kensai/profile` | — | Gap (PR 3) |
| Inventory: browse, equip | `/kensai/profile` | Hero select (cycle only) | Gap: browse (PR 2) |
| Salvage | `/kensai/profile` | — | Gap (PR 2) |
| Unlock shop (heroes, drafts, augment pools, skins) | `/kensai/profile` | Hero select (heroes only) | Gap (PR 2) |
| Medal totals, exclusive progress, pending rewards | `/kensai/profile` | One line per hero in hero select | Gap (PR 2) |
| Skins | — | Hero select | Done |
| Tier select | — | Hero select | Done (a run setting, game only) |
| Audio, screen shake, high-contrast warnings | `/kensai/settings` | Pause → Settings (in a run only) | Gap: from the menu (PR 4) |
| Aim mode, key bindings | `/kensai/settings` | — | Gap (PR 4) |
| Controls reference, replay tutorial | — | Menu → Controls | Done (game only) |

Update this table when either side gains or loses a feature.
