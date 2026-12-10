---
"@kensai/website": minor
"@kensai/kensai": minor
---

madtsuki is now Kensai's only account system. Sign in with madtsuki on the site, from the profile page or from the game's Records screen; guests keep their progress when they sign in. Email and password accounts, Google and Discord sign-in, password reset and email verification are gone, and accounts are never joined by email.

Builds hosted elsewhere (itch.io, CrazyGames) sign in with a device code: the game shows a code, opens madtsuki.com/device and finishes on its own once the player approves. Leaderboards show every account's name, and admins are set with `pnpm admin:grant` instead of a seeded dev account.
