---
description: Phaser HUD and overlay styling
globs: "packages/game/**/*.ts"
alwaysApply: false
paths:
  - "packages/game/**/*.ts"
---

# Phaser UI

- HUD and overlays use `setScrollFactor(0)` for fixed screen elements
- Use `packages/game/config/ui.ts` for styling (colors, font sizes, positions)
- Keep UI constants in config, not hardcoded in components
- One visual style (neon) for every screen: see `ui-style.md` and the `ui-style` skill
