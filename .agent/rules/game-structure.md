---
description: Game code organization and structure
globs: "packages/game/**/*.ts"
alwaysApply: false
paths:
  - "packages/game/**/*.ts"
---

# Game Code Structure

- Phaser game logic: `packages/game/`
- Entry point: `packages/game/main.ts` (`startGame()`)
- Core, Phaser-free building blocks: `packages/game/core/`
  - `rng.ts` seeded RNG with named streams, `stats.ts` stat pipeline, `hooks.ts` typed gameplay hooks, `time.ts` cooldowns
- Shared with `apps/website/app/api/` (Phaser-free only): `packages/game/shared/` (scoring, `dungeon/` floor generator, templates, encounters)
- Dungeon runtime: `packages/game/dungeon/` (FloorBuilder, tiles)
- Content as data: `packages/game/content/` (types, heroes, enemies, bosses, talent trees and their rules, abilities, balance)
- Builds: `packages/game/builds/` (TalentRuntime, ItemRuntime, GameplayEffects interface)
- Config/constants: `packages/game/config/` (gameplay, ui, audio, scaling, CharacterConfig)
- Combat: `packages/game/combat/` (Damage, Hitbox, MeleeCombo, EnemyBrain, BossBrain, StatusEffects are Phaser-free; Feedback, CombatScene)
- Entities: `packages/game/entities/` (Player, Enemy, Monster, Boss, Projectile/ProjectilePool, Pickup, WorldItem)
- Loaders: `packages/game/loaders/` (CharacterLoader, EnemyLoader, FxLoader, DungeonLoader, BossLoader, assetPath)
- State: `packages/game/state/RunState.ts` (per run), `packages/game/state/MetaState.ts` (persistent), `RoomLoot.ts` (which enemies carry gear)
- Scenes: `packages/game/scenes/` (BootScene, MenuScene, HeroSelectScene, DungeonScene, UIScene, GameOverScene, startRun)
- API calls: `packages/game/services/ApiService.ts`
- UI components: `packages/game/ui/` (HUD, ItemToast, ItemTooltip, Minimap, TalentTreeOverlay, AbilitySlot, PauseOverlay, DamageNumbers, BossHealthBar, OverlayKit)
- Phaser factory extensions: `packages/game/phaserExtensions.ts` (registers `this.add.enemy()`)
- Event bus (React/UI only): `packages/game/EventBus.ts`
- Test seam: `packages/game/testing/testHook.ts`

**Important:** If you make any change to the file structure (new folders, moved files, renamed modules), you must update this rule to reflect the new structure.
