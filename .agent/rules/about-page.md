---
description: Keep the player-facing About page in step with the game
globs: "packages/game/content/**/*.ts,packages/game/shared/loot/**/*.ts,packages/game/shared/dungeon/floors.ts,packages/game/shared/medals.ts,packages/game/shared/meta.ts,packages/game/combat/**/*.ts,apps/website/lib/mythics.ts,apps/website/lib/rewards.ts,apps/website/app/(kensai)/about/**/*.tsx"
alwaysApply: false
paths:
  - "packages/game/content/**/*.ts"
  - "packages/game/shared/loot/**/*.ts"
  - "packages/game/shared/dungeon/floors.ts"
  - "packages/game/shared/medals.ts"
  - "packages/game/shared/meta.ts"
  - "packages/game/combat/**/*.ts"
  - "apps/website/lib/mythics.ts"
  - "apps/website/lib/rewards.ts"
  - "apps/website/app/(kensai)/about/**/*.tsx"
---

# About page (`apps/website/app/(kensai)/about/page.tsx`)

The About page explains Kensai to players: what it is, how a run works, heroes, enemies, bosses, loot, named uniques, Mythics and progress. It must always match the game.

- **Every gameplay or loot change updates the page in the same PR.** New or removed heroes, specs or abilities, enemies, enemy archetypes, bosses or themes, item slots, rarities, drop sources, banking, tiers, Mythic rules (supply, hold, reservation, guest access), medals, exclusives, run modes, floor counts: read the page and fix any sentence that is now wrong or missing.
- **Read numbers and lists from the game's content, never type them into the prose.** The page imports `BALANCE`, `MONSTER_PROFILES`, `BOSSES`, `V1_HERO_IDS`, `MYTHIC_BASES`, `UNIQUE_BASES`, `MEDALS`, `UNLOCKS`, `getTier` and the floor constants. A new value the page talks about gets imported the same way.
- **The prose is the part that goes stale.** Data-driven lists update themselves; descriptions of mechanics (how drops bank, how a Mythic is reserved and held, what elites do) do not. Check them whenever the mechanic changes.
- `ARCHETYPE_TEXT` is a `Record<EnemyArchetype, string>`, so a new archetype fails typecheck until it has a line.
- The page is public (`PUBLIC_KENSAI_PATHS` in `apps/website/lib/publicPages.ts`): it renders with no session, so it must never read the session, the profile or other player data. Keep it a server component built from static game content.
- Keep the page player-facing: no internal names (table names, function names, env vars), plain words, the neon arcade style of the other game-shell pages.
- If the change also touches what the item codex, heroes page or `docs/PARITY.md` say, update those too.
