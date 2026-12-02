---
description: Website and game feature parity
globs: "apps/website/app/kensai/**/*.tsx,apps/website/components/**/*.tsx,packages/game/scenes/**/*.ts,packages/game/ui/**/*.ts"
alwaysApply: false
paths:
  - "apps/website/app/kensai/**/*.tsx"
  - "apps/website/components/**/*.tsx"
  - "packages/game/scenes/**/*.ts"
  - "packages/game/ui/**/*.ts"
---

# Website ↔ game parity

- Every player-facing progress feature on the website (profile, inventory, unlocks, medals, stats, boards, settings) must also exist in the game, and the reverse. The website may show more, never do more.
- Exceptions: account security (sign-in, passwords, email links, export, delete), consent and legal pages. The game links to the website for those.
- Real-money purchases exist only on our site (the website and the game at `/kensai/game`). The itch.io and CrazyGames builds hide the store and never mention or link to it.
- Admin pages (`apps/website/app/admin/**`) are website only and need no game counterpart, and nothing in the game links to them.
- Game screens reach the server through `getPlatform()`; offline platforms show "online only" rather than hiding the feature.
- Adding, removing or moving a feature on either side: update the matrix in `docs/PARITY.md` in the same PR.
