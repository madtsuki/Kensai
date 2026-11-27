---
description: Game state usage - use GameState, not scene properties
globs: "game/**/*.ts"
alwaysApply: false
paths:
  - "game/**/*.ts"
---

# Game State

- Use `GameState.get()` for reading/writing score and stats
- Emit EventBus `"game-state-changed"` when state changes
- Do not store score/stats in scene properties (e.g. `this.score`)
