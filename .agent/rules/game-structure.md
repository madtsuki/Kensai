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
- Shared with `app/api/` (Phaser-free only): `game/shared/` (scoring, `dungeon/` floor generator, templates, encounters)
- Dungeon runtime: `game/dungeon/` (FloorBuilder, tiles)
- Content as data: `game/content/` (types, heroes, enemies, bosses, talent trees, augments, balance)
- Builds: `game/builds/` (draft, AugmentRuntime, effects interface)
- Config/constants: `game/config/` (gameplay, ui, audio, scaling, CharacterConfig)
- Combat: `game/combat/` (Damage, Hitbox, MeleeCombo, EnemyBrain, BossBrain, StatusEffects are Phaser-free; Feedback, CombatScene)
- Entities: `game/entities/` (Player, Enemy, Monster, Boss, Projectile/ProjectilePool, Pickup)
- Loaders: `game/loaders/` (CharacterLoader, EnemyLoader, FxLoader, DungeonLoader, BossLoader, assetPath)
- State: `game/state/RunState.ts` (per run), `game/state/MetaState.ts` (persistent)
- Scenes: `game/scenes/` (BootScene, MenuScene, HeroSelectScene, DungeonScene, UIScene, GameOverScene, startRun)
- API calls: `game/services/ApiService.ts`
- UI components: `game/ui/` (HUD, Minimap, TalentTreeOverlay, DraftOverlay, PauseOverlay, DamageNumbers, BossHealthBar, OverlayKit)
- Phaser factory extensions: `game/phaserExtensions.ts` (registers `this.add.enemy()`)
- Event bus (React/UI only): `game/EventBus.ts`
- Test seam: `game/testing/testHook.ts`

**Important:** If you make any change to the file structure (new folders, moved files, renamed modules), you must update this rule to reflect the new structure.
