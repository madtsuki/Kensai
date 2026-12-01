# Kensai v1 Roadmap

Goal: a roguelite dungeon crawler (procedural rooms, melee + ranged, talents + augments,
light meta-progression) shipped to web, itch.io and a game portal, with leaderboards and
rewarded ads.

Each phase is one GitHub issue and one pull request. The PRs are stacked with `gh stack`:
each phase branch is based on the previous one, so they review and merge in order.

| Phase | Issue | Branch | Summary |
|---|---|---|---|
| 0 | #4 | `angel/phase-0-stabilize` | Fix blockers, strict TypeScript, Vitest, Playwright, CI |
| 1 | #5 | `angel/phase-1-architecture` | Seeded RNG, stat pipeline, gameplay hooks, RunState/MetaState |
| 2 | #6 | `angel/phase-2-combat` | Melee, dodge, hit feedback, enemy AI state machine |
| 3 | #7 | `angel/phase-3-dungeon` | Room templates, seeded floor generator, rooms and doors |
| 4 | #8 | `angel/phase-4-builds` | Augments, talent trees, pickups, shop, status effects |
| 5 | #9 | `angel/phase-5-content` | 3 floors, 3 bosses, 2 heroes, elites, balance table |
| 6 | #10 | `angel/phase-6-accounts` | Guest play, runs schema, souls and unlocks |
| 7 | #11 | `angel/phase-7-leaderboards` | Daily/standard modes, server-side run validation |
| 8 | #12 | `angel/phase-8-distribution` | Platform adapter, rewarded ads, analytics |
| 9 | #13 | `angel/phase-9-polish` | Tutorial, gamepad, accessibility, launch pages |

Cross-cutting issues (#14 to #20) get their own stacked PRs after the phases.

## Glossary

| Term | Meaning |
|---|---|
| **Run** | One attempt from floor 1 until death or victory. Replaces "session" and "round". |
| **Floor** | One generated dungeon level (graph of rooms) ending in a boss room. |
| **Room template** | Hand-made room layout (walls, doors, spawn markers, props). |
| **Talent** | Per-hero tree node; points come from leveling up during a run. Resets each run. |
| **Augment** | Removed in talent trees v2: their effects became talent nodes (`docs/TALENT_TREE_PLAN.md`). |
| **Gold** | In-run currency for shop rooms. |
| **Souls** | Persistent meta currency earned per run; spent on unlocks. |

## Cross-cutting rules

- Content is data-driven; every new definition gets a typed schema and a Vitest invariant test.
- No `Math.random()` in game logic; use the run's RNG streams.
- Phaser-free shared code lives in `packages/game/shared/` and is the only game code `apps/website/app/api/` imports.
- Update `.agent/AGENT.md` and `docs/` at the end of each phase.
- Each phase is its own branch and PR, CI green, deployable.
