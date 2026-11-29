---
description: Kensai's one visual style (neon) for every game screen
globs: "packages/game/ui/**/*.ts,packages/game/scenes/**/*.ts,packages/game/config/ui.ts"
alwaysApply: false
paths:
  - "packages/game/ui/**/*.ts"
  - "packages/game/scenes/**/*.ts"
  - "packages/game/config/ui.ts"
---

# UI style: neon, everywhere

Kensai has one look: neon on near-black, as on the main menu, the HUD and the game over screen. Every new or changed screen uses it. There is no "flat" or "default Phaser" variant.

- **Colors come from `NEON`** (and the `*_STYLE` objects) in `packages/game/config/ui.ts`. No raw `0xRRGGBB` / `"#rrggbb"` in `ui/` or `scenes/`: ESLint fails the build (`packages/game/eslint.config.mjs`). Only black and white are allowed (shadows, highlights). `DungeonScene` (world-space tints and telegraphs) is the one exception. Need a new color? Add a named token to `NEON` or the screen's `*_STYLE`, in the palette's family.
- **Build with the kits, not raw rectangles:**
  - Full-screen menus (hero select, Armory, Records, Settings, anything new off the main menu): `MenuScreenKit`. It draws the calm neon backdrop (call `kit.update(time, delta)` from the scene's `update()`), `title(title, subtitle, kicker)`, `tabs`, `row`, `panel`, `pager`, `message`, `back`.
  - Modal cards over the game or menu (pause, draft, talents, controls, leaderboard, revive): `OverlayKit`. Use `card(width, height, accent)`, `heading`, `label`, `panel`, `button(…, color)`, `chip(…, active, …)`.
  - Anything else: the primitives in `packages/game/ui/neon.ts` (`drawPanel`, `drawCorners`, `glowText`, `drawSlash`, `hexToColor`).
- **Vocabulary:**
  - Panels are the dark purple gradient with a 1px frame.
  - Selected, hovered or important items get the accent frame plus corner ticks.
  - Headings are bold, letter-spaced and UPPERCASE with a glow.
  - Small labels are pink (`NEON.text.label`), body text `NEON.text.body`, secondary text `HUD_LABEL_COLOR` (muted).
  - Full-screen titles get a kicker line: kanji, then ` · `, then an English subtitle (e.g. `"武器庫  ·  GEAR AND UNLOCKS"`).
- **Button colors carry meaning:** green to go on (play, resume, descend, revive), amber for back or close, red for quit or give up, teal for the default action, idle grey for an option that is off. Disabled buttons are faint and inert.
- **Readability first:** the animated grid and embers stay calm behind lists (`MENU_SCREEN_STYLE.backdrop`). Re-rendered screens use no entrance tweens, so they don't flicker on every click.
- Checklist and examples: the `ui-style` skill (`.agent/skills/ui-style/SKILL.md`).
