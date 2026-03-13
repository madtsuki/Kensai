# Spike: Character and Enemy Profiles — Data-Driven Entity Design

**Date:** 2026-03-12  
**Status:** Research & Proposal — No implementation yet  
**Related:** [code-structure-and-patterns.md](./code-structure-and-patterns.md), [ARCHITECTURE.md](../ARCHITECTURE.md)

---

## Executive Summary

This spike researches and proposes a **profile-based, data-driven architecture** for heroes and enemies in Kensai. The goal is to:

1. **Make heroes discoverable** — Clear profiles showing what each hero can do (stats, abilities, animations).
2. **Separate monsters from bosses** — Distinct enemy tiers with different behaviors, stats, and spawn rules.
3. **Enable on-the-fly tuning** — Profiles that designers can adjust without touching game logic.
4. **Align with Phaser best practices** — Custom entity classes, factory methods, and data-driven configuration.

---

## 1. Current State Assessment

### 1.1 Heroes (Player Characters)

| Location | What Exists | Pain Points |
|----------|-------------|-------------|
| `game/config/characters.ts` | `CHARACTER_REGISTRY` with 8 entries (Boy, NinjaDark, NinjaRed, etc.) | Only `id` and `assetPath` — no stats, abilities, or description |
| `game/config/CharacterConfig.ts` | `CharacterConfig` interface, `NINJA_ADVENTURE_FRAME_LAYOUT` | Frame layout is hardcoded; no per-character overrides |
| `game/CharacterLoader.ts` | Loads Idle/Walk/Attack spritesheets, creates animations | Tied to Ninja Adventure pack; no hero-specific stats |
| `game/scenes/BootScene.ts` | Loads `PLAYER_CHARACTER_ID` via `getCharacterConfig()` | Single player character; no hero selection UI |
| `game/scenes/MainScene.ts` | Player uses `"player-idle"`, `"player-walk-*"`, `"player-attack"` | All heroes share same speed, damage; no differentiation |

**Current hero config shape:**
```typescript
// characters.ts — minimal
{ id: "Boy", assetPath: "Actor/Characters/Boy" }
```

**What we lack:** Speed, health, attack damage, special abilities, display name, description, unlock status.

---

### 1.2 Enemies

| Location | What Exists | Pain Points |
|----------|-------------|-------------|
| `game/scenes/BootScene.ts` | Single hardcoded `"enemy"` texture: `SkullBlue/SpriteSheet.png` | One enemy type only; path uses lowercase (`/assets/actor/monsters/skullblue/`) — may fail on case-sensitive FS |
| `game/scenes/MainScene.ts` | `spawnEnemy()` creates `physics.add.image(x, y, "enemy", 0)` | All enemies identical: same sprite, same HP (from round), same AI (chase player) |
| `game/config/rounds.ts` | `getEnemyHpForRound(round)` — global HP scaling | No per-enemy-type HP, speed, or damage |
| `game/config/gameplay.ts` | `ENEMY_SPEED = 80` | Single global speed; no monster vs boss distinction |

**Current enemy instantiation:**
```typescript
// MainScene.spawnEnemy() — monolithic
const enemy = this.physics.add.image(x, y, "enemy", 0);
enemy.setDisplaySize(32, 32);
enemy.setData("hp", hp);
this.enemies.add(enemy);
```

**Enemy AI (in `update()`):** All enemies chase the player in a straight line. No patrol, flee, or boss phases.

---

### 1.3 Asset Inventory

**Heroes (Characters):** `public/assets/Actor/Characters/{Name}/SeparateAnim/`
- 100+ characters with `Idle.png`, `Walk.png`, `Attack.png` (and often `Jump.png`, `Special1.png`, `Special2.png`, `Dead.png`, `Item.png`)
- Only 8 are in `CHARACTER_REGISTRY`; the rest are unused

**Monsters:** `public/assets/Actor/Monsters/{Name}/`
- 60+ monsters with `SpriteSheet.png` or `{Name}.png`, plus `Faceset.png`
- Examples: SkullBlue, Slime, SpiderYellow, Bear, Dragon, Octopus, etc.
- None are config-driven; BootScene hardcodes SkullBlue

**Bosses:** `public/assets/Actor/Boss/{Name}/`
- 20+ bosses with `Idle.png`, `Walk.png`, `Attack.png`, `Hit.png`, `Charge.png`, `Jump.png`, etc.
- Examples: GiantFrog, GiantSlime, DemonCyclop, TenguRed, DragonGreen
- Bosses have richer animation sets but are not used in the game

---

## 2. Web Research: Phaser Best Practices

### 2.1 Custom Entity Classes (Ourcade, Phaser Docs)

**Recommendation:** Extend `Phaser.GameObjects.Sprite` (or `Phaser.Physics.Arcade.Sprite`) for each entity type. Do not embed all logic in scenes.

```typescript
// Example: Slime extends Sprite
class Slime extends Phaser.Physics.Arcade.Sprite {
  constructor(scene: Phaser.Scene, x: number, y: number, config: EnemyProfile) {
    super(scene, x, y, config.textureKey, 0);
    scene.add.existing(this);
    scene.physics.add.existing(this);
    this.setData("hp", config.baseHp);
    this.setData("speed", config.speed);
    // ... apply config
  }
  preUpdate(time: number, delta: number) {
    super.preUpdate(time, delta);
    // AI logic here
  }
}
```

**Benefits:** Reusable, testable, encapsulates behavior. Scenes stay thin.

---

### 2.2 GameObjectFactory Registration (Ourcade)

**Recommendation:** Register custom classes with `Phaser.GameObjects.GameObjectFactory.register()` so you can use `this.add.slime(x, y)` instead of `new Slime(...)` + `add.existing()`.

```typescript
Phaser.GameObjects.GameObjectFactory.register(
  "slime",
  function (this: Phaser.GameObjects.GameObjectFactory, x: number, y: number, profile: EnemyProfile) {
    const slime = new Slime(this.scene, x, y, profile);
    this.displayList.add(slime);
    this.updateList.add(slime);
    return slime;
  }
);
```

**Benefits:** Readable, Phaser-idiomatic, supports TypeScript declaration merging for `this.add.slime()`.

---

### 2.3 Data-Driven Configuration (Stack Overflow, Phaser Dev Logs)

**Recommendation:** Use JSON or TypeScript config objects for entity stats. Load via `this.load.json()` or import as modules. Avoid hardcoding stats in scene logic.

```json
{
  "enemies": {
    "skull_blue": {
      "textureKey": "enemy-skull-blue",
      "baseHp": 1,
      "speed": 80,
      "damage": 1,
      "points": 10,
      "behavior": "chase"
    },
    "giant_slime": {
      "textureKey": "boss-giant-slime",
      "baseHp": 20,
      "speed": 40,
      "damage": 2,
      "points": 100,
      "behavior": "boss_phase"
    }
  }
}
```

**Benefits:** Designers can tune without code changes; easy to add new entities; supports modding.

---

### 2.4 Enemy AI Patterns (Phaser Discourse, Pablo.gg)

**Recommendation:** Use **strategy/mixin functions** or **behavior keys** to vary AI:

- **chase** — Move toward player (current behavior)
- **patrol** — Move back and forth on a path
- **flee** — Move away from player when low HP
- **boss_phase** — Multi-phase behavior (idle → charge → attack → vulnerable)

**Performance:** Consider staggered updates (only process N enemies per frame) for large enemy counts. Pre-calculate patrol paths at level load when possible.

---

### 2.5 State Pattern for Movement (Ourcade)

**Recommendation:** For complex character movement, use a State Machine (e.g. `IdleState`, `WalkState`, `AttackState`). Each state has `enter()`, `update()`, `exit()`. Lower priority for initial implementation; useful when heroes have distinct abilities.

---

## 3. Proposed Architecture

### 3.1 Profile Schema (TypeScript-First, JSON-Optional)

Define profiles as TypeScript interfaces. Export as const objects or load from JSON.

```typescript
// game/config/profiles/types.ts

/** Base stats and assets for any playable hero */
export interface HeroProfile {
  id: string;
  displayName: string;
  description?: string;
  assetPath: string;           // e.g. "Actor/Characters/NinjaDark"
  frameLayout?: FrameLayout;    // Override if not Ninja Adventure standard
  stats: {
    speed: number;
    maxHealth: number;
    projectileDamage: number;
  };
  abilities?: string[];        // Future: talent IDs or ability keys
}

/** Base stats and assets for any enemy */
export interface EnemyProfile {
  id: string;
  displayName: string;
  tier: "monster" | "boss";
  textureKey: string;          // Preloaded key, e.g. "enemy-skull-blue"
  assetPath: string;            // For loader: "Actor/Monsters/SkullBlue"
  frameConfig?: { width: number; height: number };  // Default 16x16
  stats: {
    baseHp: number;
    speed: number;
    damage: number;            // Damage to player on contact
    points: number;            // Score on kill
  };
  behavior: "chase" | "patrol" | "flee" | "boss_phase";
  spawnWeight?: number;        // Relative probability when random-spawning
  bossOnly?: boolean;          // If true, only spawn as round boss
}
```

---

### 3.2 Hero Registry (Extended)

```typescript
// game/config/profiles/heroes.ts

export const HERO_PROFILES: Record<string, HeroProfile> = {
  Boy: {
    id: "Boy",
    displayName: "Boy",
    description: "A young adventurer.",
    assetPath: "Actor/Characters/Boy",
    stats: { speed: 200, maxHealth: 3, projectileDamage: 1 },
  },
  NinjaDark: {
    id: "NinjaDark",
    displayName: "Shadow Ninja",
    description: "Swift and deadly.",
    assetPath: "Actor/Characters/NinjaDark",
    stats: { speed: 220, maxHealth: 3, projectileDamage: 1 },
  },
  Cavegirl: {
    id: "Cavegirl",
    displayName: "Cavegirl",
    assetPath: "Actor/Characters/Cavegirl",
    stats: { speed: 200, maxHealth: 3, projectileDamage: 1 },
  },
  // ... expand from CHARACTER_REGISTRY
};
```

---

### 3.3 Enemy Registry (Monsters + Bosses)

```typescript
// game/config/profiles/enemies/monsters.ts

export const MONSTER_PROFILES: Record<string, EnemyProfile> = {
  skull_blue: {
    id: "skull_blue",
    displayName: "Blue Skull",
    tier: "monster",
    textureKey: "enemy-skull-blue",
    assetPath: "Actor/Monsters/SkullBlue",
    frameConfig: { width: 16, height: 16 },
    stats: { baseHp: 1, speed: 80, damage: 1, points: 10 },
    behavior: "chase",
    spawnWeight: 10,
  },
  slime: {
    id: "slime",
    displayName: "Slime",
    tier: "monster",
    textureKey: "enemy-slime",
    assetPath: "Actor/Monsters/Slime",
    stats: { baseHp: 1, speed: 60, damage: 1, points: 8 },
    behavior: "chase",
    spawnWeight: 8,
  },
  spider_yellow: {
    id: "spider_yellow",
    displayName: "Yellow Spider",
    tier: "monster",
    textureKey: "enemy-spider-yellow",
    assetPath: "Actor/Monsters/SpiderYellow",
    stats: { baseHp: 2, speed: 100, damage: 1, points: 15 },
    behavior: "chase",
    spawnWeight: 5,
  },
  // ... more monsters
};

// game/config/profiles/enemies/bosses.ts

export const BOSS_PROFILES: Record<string, EnemyProfile> = {
  giant_slime: {
    id: "giant_slime",
    displayName: "Giant Slime",
    tier: "boss",
    textureKey: "boss-giant-slime",
    assetPath: "Actor/Boss/GiantSlime",
    frameConfig: { width: 32, height: 32 },
    stats: { baseHp: 20, speed: 40, damage: 2, points: 100 },
    behavior: "boss_phase",
    spawnWeight: 0,
    bossOnly: true,
  },
  // ... more bosses
};

// game/config/profiles/enemies/index.ts

export { MONSTER_PROFILES, BOSS_PROFILES };
export const ALL_ENEMY_PROFILES = { ...MONSTER_PROFILES, ...BOSS_PROFILES };
```

---

### 3.4 Directory Structure

```
game/
├── config/
│   ├── profiles/
│   │   ├── types.ts              # HeroProfile, EnemyProfile, FrameLayout
│   │   ├── heroes.ts             # HERO_PROFILES
│   │   └── enemies/
│   │       ├── index.ts          # Re-exports, ALL_ENEMY_PROFILES
│   │       ├── monsters.ts       # MONSTER_PROFILES
│   │       └── bosses.ts         # BOSS_PROFILES
│   ├── characters.ts             # DEPRECATED: migrate to profiles/heroes
│   ├── CharacterConfig.ts        # Keep for frame layout; extend if needed
│   ├── gameplay.ts
│   ├── rounds.ts
│   └── spawn.ts
├── entities/
│   ├── Hero.ts                   # Extends Sprite; uses HeroProfile
│   ├── Enemy.ts                  # Base class; uses EnemyProfile
│   ├── Monster.ts                # Extends Enemy; chase/patrol/flee
│   └── Boss.ts                   # Extends Enemy; boss_phase AI
├── loaders/
│   ├── CharacterLoader.ts        # Keep; accept HeroProfile
│   └── EnemyLoader.ts            # NEW: Load monster/boss sprites from profiles
├── scenes/
│   ├── BootScene.ts              # Load heroes + enemies from profile registries
│   └── MainScene.ts              # Use EntityFactory; delegate AI to entities
└── factories/
    └── EntityFactory.ts          # Optional: spawnEnemy(profileId), spawnHero(profileId)
```

---

### 3.5 BootScene: Profile-Driven Loading

```typescript
// BootScene.preload()

// Load player hero (from profile)
const heroProfile = HERO_PROFILES[PLAYER_CHARACTER_ID] ?? HERO_PROFILES.Boy;
const heroLoader = new CharacterLoader(this, heroProfile);
heroLoader.preload("player");

// Load enemies from profiles (monsters + bosses)
const enemyIdsToLoad = Object.keys(ALL_ENEMY_PROFILES);
// Or: only load monsters used in round 1–5, then lazy-load bosses
for (const id of enemyIdsToLoad) {
  const profile = ALL_ENEMY_PROFILES[id];
  EnemyLoader.preload(this, profile);
}
```

---

### 3.6 MainScene: Profile-Driven Spawning

```typescript
// MainScene.spawnEnemy()

const round = GameState.get().getRound();
const isBossRound = round % 5 === 0 && round > 0;

let profile: EnemyProfile;
if (isBossRound) {
  profile = pickRandomBoss();
} else {
  profile = pickWeightedMonster(round);
}

const hp = getEnemyHpForRound(round, profile);  // profile.stats.baseHp as multiplier
const enemy = this.add.enemy(spawnX, spawnY, profile, hp);
this.enemies.add(enemy);
```

---

### 3.7 Enemy AI: Behavior Separation

```typescript
// entities/Monster.ts — chase behavior

preUpdate(time: number, delta: number) {
  super.preUpdate(time, delta);
  if (this.behavior === "chase") {
    const angle = Phaser.Math.Angle.Between(
      this.x, this.y,
      this.scene.player.x, this.scene.player.y
    );
    this.setVelocity(
      Math.cos(angle) * this.getData("speed"),
      Math.sin(angle) * this.getData("speed")
    );
  }
  // ... patrol, flee
}

// entities/Boss.ts — boss_phase behavior (simplified)

preUpdate(time: number, delta: number) {
  super.preUpdate(time, delta);
  // State machine: idle → charge → attack → vulnerable → repeat
  // Use this.phase and this.phaseTimer
}
```

---

## 4. Implementation Phases

| Phase | Scope | Effort |
|-------|-------|--------|
| **1** | Add `HeroProfile` and `EnemyProfile` types; create `profiles/heroes.ts` and `profiles/enemies/monsters.ts` with 3–5 entries | Small |
| **2** | Create `Enemy` class extending `Arcade.Sprite`; register with GameObjectFactory; migrate `spawnEnemy()` to use profile | Medium |
| **3** | Add `EnemyLoader`; load multiple monster textures in BootScene; fix asset path case (Actor/Monsters) | Small |
| **4** | Add `BOSS_PROFILES`; implement boss rounds (e.g. every 5 rounds); create `Boss` class with phase AI | Medium |
| **5** | Extend `CharacterConfig` → `HeroProfile`; wire hero stats (speed, health) from profile; hero selection UI (future) | Medium |
| **6** | Add `patrol` and `flee` behaviors; spawn weight system for variety | Small |

---

## 5. Asset Path Conventions

**Current inconsistency:** BootScene uses `/assets/actor/monsters/skullblue/` (lowercase). Actual paths are `Actor/Monsters/SkullBlue/` (mixed case). On case-sensitive filesystems (Linux), lowercase may 404.

**Recommendation:** Use exact asset paths matching the filesystem. Add a helper:

```typescript
const ASSETS_BASE = "/assets";
function assetPath(relative: string): string {
  return `${ASSETS_BASE}/${relative}`;
}
// Usage: assetPath("Actor/Monsters/SkullBlue/SpriteSheet.png")
```

---

## 6. What Could Be Stronger

### 6.1 `abilities?: string[]` is too vague

Listing ability keys as plain strings (`abilities: ["dash", "fireball"]`) gives no type safety and no way to know what a key actually does. It is fine as a placeholder for now, but an `AbilityProfile` type must be defined before this field is wired up. Do not leave it as `string[]` at implementation time.

### 6.2 Boss phases are not described in the profile

A boss with `behavior: "boss_phase"` cannot describe which phases it has, in what order, or at what HP thresholds they trigger. `EnemyProfile` will need to be extended — or a `BossProfile extends EnemyProfile` created — to carry phase definitions before `Boss.ts` can be implemented:

```typescript
interface BossPhase {
  readonly hpThreshold: number;  // 0.0–1.0 fraction of maxHp
  readonly behavior: "charge" | "idle" | "vulnerable";
  readonly durationMs?: number;
}
```

### 6.3 `setData` / `getData` bypasses TypeScript

The spike uses Phaser's built-in `setData("hp", ...)` / `getData("speed")` for runtime state, which is stringly-typed and invisible to the compiler. Mutable runtime state (current HP, current speed) should be typed class properties on `Enemy.ts`. Reserve `setData` only for values that must cross scene or plugin boundaries.

### 6.4 No profile validation for JSON loading

The spike mentions JSON as an optional loading strategy but does not address runtime validation. If profiles are ever loaded from JSON rather than TypeScript imports, a schema validator (e.g. Zod) is required to catch missing fields or typos at load time rather than silently at runtime. TypeScript-first imports are safer until this is addressed.

### 6.5 Asset path case sensitivity needs enforcement

The `assetPath()` helper is a good start, but the real fix is a check — lint rule or test — that verifies every `assetPath` value in the profile registries resolves on a case-sensitive filesystem. Without it, silent 404s on Linux will continue to appear whenever a new profile is added.

---

## 7. Summary

| Area | Current | Proposed |
|------|---------|----------|
| **Heroes** | `CharacterConfig` with id + assetPath only | `HeroProfile` with stats, displayName, abilities |
| **Enemies** | Single hardcoded SkullBlue; all identical | `EnemyProfile` per type; monsters vs bosses |
| **Enemy code** | Inline in MainScene `update()` | `Monster` and `Boss` classes with behavior methods |
| **Loading** | BootScene hardcodes player + enemy | Profile-driven; load from registries |
| **Tuning** | Edit gameplay.ts, rounds.ts | Edit profile objects; no logic changes |
| **Discoverability** | No single view of heroes/enemies | `profiles/heroes.ts`, `profiles/enemies/*.ts` as source of truth |

---

## 7. References

- [Ourcade: GameObjectFactory Methods](https://blog.ourcade.co/posts/2020/organize-phaser-3-code-game-object-factory-methods/)
- [Ourcade: State Pattern for Character Movement](https://blog.ourcade.co/posts/2020/state-pattern-character-movement-phaser-3/)
- [Phaser: Custom Sprite Class (ES6)](https://phaser.io/examples/v3.85.0/game-objects/sprites/view/custom-sprite-class-es6)
- [Phaser Discourse: Enemy AI](https://phaser.discourse.group/t/how-to-efficiently-deal-with-enemies-ai/8086)
- [Data-Driven Games with Phaser 3](https://stackoverflow.com/questions/67992580/data-driven-game-with-phaser-3)
- [code-structure-and-patterns.md](./code-structure-and-patterns.md) — Entity extraction, spawn points
