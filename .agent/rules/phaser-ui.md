---
description: Phaser HUD and overlay styling
globs: "game/**/*.ts"
alwaysApply: false
paths:
  - "game/**/*.ts"
---

# Phaser UI

- HUD and overlays use `setScrollFactor(0)` for fixed screen elements
- Use `game/config/ui.ts` for styling (colors, font sizes, positions)
- Keep UI constants in config, not hardcoded in components
