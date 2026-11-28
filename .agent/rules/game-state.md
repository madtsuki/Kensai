---
description: Game state usage - RunState per run, MetaState across runs, never scene properties
globs: "packages/game/**/*.ts"
alwaysApply: false
paths:
  - "packages/game/**/*.ts"
---

# Game State

- `RunState.get()` holds everything for the current run: health, score, gold, talents, stats, seed, RNG streams, gameplay hooks.
- `RunState.start({ hero, sessionId, seed? })` begins a new run; never mutate a run into a new one.
- `MetaState.get()` holds persistent progression: souls, unlocks, selected hero.
- Read combat numbers from the stat pipeline (`runState.getStat("moveSpeed")`), not from hero profiles directly.
- Talents and augments change stats only through `runState.setModifiersFrom(source, modifiers)`.
- Randomness comes from `runState.rng.stream("layout" | "spawns" | "loot" | "combat" | "ai" | "draft")`. `Math.random()` is banned in `packages/game/` by ESLint.
- Both states emit EventBus `"game-state-changed"` on change.
- Do not store score/stats in scene properties (e.g. `this.score`).
