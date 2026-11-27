---
description: Game code organization and structure
globs: "game/**/*.ts"
alwaysApply: false
paths:
  - "game/**/*.ts"
---

# Game Code Structure

- Phaser game logic: `game/`
- Entry point: `game/main.ts`
- Phaser factory extensions: `game/phaserExtensions.ts` (registers `this.add.enemy()`)
- Scenes: `game/scenes/` (BootScene, MenuScene, MainScene, UIScene, GameOverScene)
- Config/constants: `game/config/`
  - Profiles: `game/config/profiles/` (types, heroes, enemies, assetPath)
- Entities: `game/entities/` (Enemy, Monster)
- Loaders: `game/loaders/EnemyLoader.ts`; `game/CharacterLoader.ts` (root)
- Global state: `game/state/GameState.ts`
- Talents: `game/talents/` (TalentEffects)
- API calls: `game/services/ApiService.ts`
- UI components: `game/ui/` (HUD, RoundCompleteOverlay)
- Event bus: `game/EventBus.ts`

**Important:** If you make any change to the file structure (new folders, moved files, renamed modules), you must update this rule to reflect the new structure.
