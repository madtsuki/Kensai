---
description: Game code organization and structure
globs: "game/**/*.ts"
alwaysApply: false
paths:
  - "game/**/*.ts"
---

# Game Code Structure

- Phaser game logic: `game/`
- Entry point: `game/main.ts` (`startGame()`)
- Core, Phaser-free building blocks: `game/core/`
  - `rng.ts` seeded RNG with named streams, `stats.ts` stat pipeline, `hooks.ts` typed gameplay hooks, `time.ts` cooldowns
- Shared with `app/api/` (Phaser-free only): `game/shared/` (scoring)
- Content as data: `game/content/` (types, heroes, enemies, talents)
- Config/constants: `game/config/` (gameplay, ui, audio, rounds, CharacterConfig)
- Entities: `game/entities/` (Enemy, Monster)
- Loaders: `game/loaders/` (CharacterLoader, EnemyLoader, assetPath)
- State: `game/state/RunState.ts` (per run), `game/state/MetaState.ts` (persistent)
- Scenes: `game/scenes/` (BootScene, MenuScene, MainScene, UIScene, GameOverScene, startRun)
- API calls: `game/services/ApiService.ts`
- UI components: `game/ui/` (HUD, RoundCompleteOverlay, PauseOverlay)
- Phaser factory extensions: `game/phaserExtensions.ts` (registers `this.add.enemy()`)
- Event bus (React/UI only): `game/EventBus.ts`
- Test seam: `game/testing/testHook.ts`

**Important:** If you make any change to the file structure (new folders, moved files, renamed modules), you must update this rule to reflect the new structure.
