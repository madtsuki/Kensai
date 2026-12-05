---
"@kensai/website": patch
"@kensai/kensai": patch
---

Security fixes. Dependencies are upgraded so every known advisory is closed (the shadcn CLI is no longer installed, vitest moves to v4). The server now refuses run logs that list a room twice, locks the player's profile while a run completes so a purchase made at the same moment is not refunded, gives no double souls on flagged runs, no longer names the failed check when it rejects a run, caps request body sizes and analytics props, and drops the run seed from the data export. Sign-in only returns to paths on this site, the dev admin is seeded only into a local database, and the debug error route is off in every production build. Checkpoints on floors 11 to 30 are accepted again, so deep endless runs stay ranked and bank their loot.
