# Spike: Code Structure and Patterns for Game Growth

**Date:** 2026-03-03  
**Status:** Proposal — No implementation yet  
**Related:** [server-authoritative-architecture.md](./server-authoritative-architecture.md), [ARCHITECTURE.md](../ARCHITECTURE.md)

---

## Executive Summary

This spike reviews the Kensai codebase and proposes a reorganization plan to support upcoming features: **menu**, **enemy spawn points**, **UI (talent trees, pickups)**, **stats**, **leaderboards**, **social media platform with stats**, and **API/DB integration**. The goal is consistent patterns, easier reading, and reuse as the game grows.

---

## 1. Current State Assessment

### What's Working Well (Keep These Patterns)

| Pattern | Location | Why Keep |
|---------|----------|----------|
| **CharacterLoader + config** | `game/CharacterLoader.ts`, `game/config/characters.ts` | Clean separation of asset loading from scene logic. Easy to add new characters. |
| **EventBus** | `game/EventBus.ts` | Typed pub/sub for React ↔ Phaser. Extensible for new events. |
| **Config-driven constants** | `game/config/scoring.ts` | Single source of truth for scoring; shared with API validation. |
| **BootScene → MainScene flow** | `game/scenes/` | Clear preload/create separation. |
| **TypeScript standards** | `.cursor/rules/typescript-standards.mdc` | No `any`, no `as` assertions. |
| **API route structure** | `app/api/*/route.ts` | Next.js Route Handlers, NextAuth auth, Drizzle schema. |

### Pain Points (Address in Reorg)

| Issue | Impact |
|-------|--------|
| **MainScene is a monolith** | ~315 lines: map, player, input, shooting, enemies, HUD, collisions. Hard to extend. |
| **No global game state** | Score, session, stats live only in MainScene. No persistence, no cross-scene sharing. |
| **API not wired** | Sessions/scores endpoints exist but game never calls them. |
| **HUD is inline** | Score text built in MainScene. Talent trees, pickups UI will bloat it further. |
| **Enemy spawn is procedural** | Spawns from world bounds. No Tiled object-layer spawn points. |
| **No menu / game-over flow** | BootScene → MainScene only. No scene transitions. |
| **Magic numbers in MainScene** | `W`, `H`, `PLAYER_SPEED`, etc. mixed with logic. |

---

## 2. Proposed Directory Structure

```
game/
├── main.ts                    # Phaser config, scene list (unchanged)
├── EventBus.ts                # Extend EventMap for new events (keep)
├── CharacterLoader.ts         # Keep as-is
├── config/
│   ├── characters.ts          # Keep
│   ├── CharacterConfig.ts     # Keep
│   ├── scoring.ts             # Keep
│   ├── gameplay.ts            # NEW: PLAYER_SPEED, PROJECTILE_SPEED, ENEMY_SPEED, etc.
│   └── ui.ts                  # NEW: HUD dimensions, colors, font keys
├── state/
│   ├── GameState.ts           # NEW: Global state (score, sessionId, stats, inventory)
│   └── types.ts               # NEW: GameStateShape, StatKey, etc.
├── services/
│   └── ApiService.ts          # NEW: fetch wrappers for /api/sessions, /api/scores, etc.
├── entities/                  # NEW: Reusable entity logic (optional, phase 2)
│   ├── Player.ts              # Player behavior extracted from MainScene
│   └── Enemy.ts               # Enemy AI, spawn logic
├── scenes/
│   ├── BootScene.ts           # Keep; add shared asset loading helpers if needed
│   ├── MenuScene.ts           # NEW: Play, Settings, Leaderboard
│   ├── MainScene.ts           # Refactor: thinner, delegates to entities/services
│   └── GameOverScene.ts       # NEW: Score, rank, retry, menu
└── ui/                        # NEW: Phaser UI components
    ├── HUD.ts                 # Score, health, etc.
    └── TalentTreeOverlay.ts   # Future: talent tree panel
```

---

## 3. Game State Architecture

### Problem

Today: `MainScene` holds `score`, `lastFacingDirection`, etc. No persistence, no cross-scene access.

### Proposal: Centralized GameState

Create a **singleton** or **scene-injected** `GameState` that:

- Holds **session-scoped** data: `sessionId`, `score`, `startedAt`, `stats` (kills, damage dealt, etc.)
- Is the **single source of truth** for UI (HUD, game-over screen)
- Can be **serialized** for API submission
- Is **reset** on new game start

```typescript
// game/state/types.ts
export interface GameStateShape {
  sessionId: string | null;
  score: number;
  startedAt: number | null;
  stats: Record<StatKey, number>;
  inventory: string[];
}

export type StatKey = "kills" | "damageDealt" | "pickupsCollected" | "deaths";
```

```typescript
// game/state/GameState.ts
export class GameState {
  private static instance: GameState | null = null;
  private state: GameStateShape;

  static get(): GameState { ... }
  static reset(): void { ... }

  getScore(): number;
  addScore(delta: number): void;
  getStats(): Record<StatKey, number>;
  incrementStat(key: StatKey, delta?: number): void;
  setSession(sessionId: string): void;
  getSessionId(): string | null;
  toApiPayload(): { sessionId: string; score: number; stats: Record<string, number> };
}
```

**EventBus integration:** Emit `game-state-changed` when score/stats change so HUD can react without tight coupling.

**Recommendation:** Use a simple class, not Redux/Zustand. Phaser scenes are not React; a lightweight singleton is sufficient. If we add React-based overlays (e.g. talent tree in React), we can add a small bridge via EventBus.

---

## 4. API Integration Pattern

### Current Gap

`POST /api/sessions` and `POST /api/scores` exist but are never called.

### Proposal: ApiService

```typescript
// game/services/ApiService.ts
export class ApiService {
  async createSession(): Promise<{ sessionId: string }>;
  async submitScore(payload: ScorePayload): Promise<{ rank: number }>;
  async getLeaderboard(limit?: number): Promise<LeaderboardEntry[]>;
}
```

**When to call:**

| Event | API Call |
|-------|----------|
| User clicks "Play" in MenuScene | `POST /api/sessions` → store `sessionId` in GameState |
| Game over (player death or quit) | `POST /api/scores` with GameState payload |
| MenuScene "Leaderboard" tab | `GET /api/leaderboard` |

**Auth:** Use `fetch` with credentials so NextAuth session cookies are sent. Ensure game page is under authenticated route if needed.

---

## 5. Scene Flow

### Current

```
BootScene (preload/create) → MainScene
```

### Proposed

```
BootScene → MenuScene
              ↓ (Play)
           MainScene
              ↓ (Game Over)
           GameOverScene
              ↓ (Retry / Menu)
           MainScene or MenuScene
```

**BootScene:** Load all shared assets (player, enemies, maps, UI textures). No scene start—let MenuScene be the first interactive scene.

**MenuScene:** Play, Settings, Leaderboard (fetch from API). On Play → create session via API → start MainScene.

**MainScene:** Gameplay. On game over → EventBus `game-over` → transition to GameOverScene.

**GameOverScene:** Display score, rank (from API response), Retry, Back to Menu.

---

## 6. MainScene Refactor

### Extract Into

1. **Config:** Move `PLAYER_SPEED`, `PROJECTILE_SPEED`, `ENEMY_SPEED`, `ENEMY_SPAWN_INTERVAL` to `game/config/gameplay.ts`. Import in MainScene.
2. **HUD:** Extract `buildHUD()` into `game/ui/HUD.ts`. HUD subscribes to `game-state-changed` or receives GameState reference.
3. **Input:** Keep in MainScene (Phaser input is scene-scoped) or extract to `InputManager` if reused (e.g. MenuScene key handling).
4. **Enemy spawn:** See §7.
5. **Player/Enemy behavior:** Optionally extract to `entities/Player.ts` and `entities/Enemy.ts` for testability and reuse. Lower priority than state/API.

### MainScene After Refactor

- `create()`: Setup map, camera, physics, spawn Player and groups, create HUD, setup input, start spawn system, call ApiService if session needed.
- `update()`: Delegate to Player movement, Enemy AI, projectile cleanup. Keep collision handlers in scene (Phaser overlap API).
- Emit `game-over` when player dies (future: health system).

---

## 7. Enemy Spawn Points

### Current

Enemies spawn at random positions along world bounds (top/right/bottom/left edges).

### Proposal: Tiled Object Layer

Tiled supports **object layers** with points. Add an object layer `SpawnPoints` with point objects. Each object can have a custom property `enemyType` (e.g. `giantslime`).

**In BootScene/MainScene:**

```typescript
const spawnLayer = this.map.getObjectLayer("SpawnPoints");
if (spawnLayer) {
  const points = spawnLayer.objects; // { x, y, name, properties }
  // Use points for spawn positions instead of world bounds
}
```

**Fallback:** If no object layer, fall back to current edge-spawn logic.

**Config:** Add `game/config/spawn.ts` for spawn intervals per enemy type, max enemies, etc.

---

## 8. UI Patterns

### Phaser UI vs React UI

| UI Type | Recommendation |
|---------|----------------|
| In-game HUD (score, health, minimap) | Phaser GameObjects. Use `setScrollFactor(0)` for fixed overlay. |
| Talent tree, inventory grid | Phaser Container + Graphics/Text, or React overlay if complex. Start with Phaser for consistency. |
| Menu (Play, Settings, Leaderboard) | Phaser MenuScene with Text/Container. Keeps game self-contained. |
| Social/stats dashboard (website) | React pages, separate from game. Fetch from same API. |

### HUD Component

```typescript
// game/ui/HUD.ts
export class HUD {
  constructor(scene: Phaser.Scene, gameState: GameState);
  create(): void;
  update(): void;  // Called from scene update, or subscribe to EventBus
  destroy(): void;
}
```

Use a consistent style: `game/config/ui.ts` for colors, font sizes, positions.

---

## 9. Stats and "Tons of Stats"

### Use Case

- In-game: kills, damage, pickups
- Website: leaderboards, per-user stats, social feed

### Proposal

1. **GameState.stats:** `Record<StatKey, number>`. Increment during gameplay.
2. **API payload:** Extend `POST /api/scores` to accept `stats: Record<string, number>` (optional). Schema: add `stats JSONB` to `scores` table if needed.
3. **New API:** `GET /api/stats/me` for current user's aggregate stats. `GET /api/stats/leaderboard?stat=kills` for stat-specific leaderboards.
4. **DB schema:** Consider `user_stats` table for aggregated stats (total kills, total games, etc.) updated on score submission.

**Spike follow-up:** A separate spike for "stats schema and API" when we implement.

---

## 10. Cursor Rules Recommendations

### Existing Rule to Keep

- `typescript-standards.mdc` — No `any`, no `as`. **Keep as-is.**

### New Rules to Add (Spike Only — Implement Later)

| Rule | Purpose |
|------|---------|
| **game-structure.mdc** | Game code lives in `game/`. Scenes in `game/scenes/`. Config in `game/config/`. State in `game/state/`. Services in `game/services/`. |
| **game-state.mdc** | Mutate game state only via `GameState` methods. No ad-hoc `this.score += 10` in scenes. |
| **api-calls.mdc** | All API calls go through `ApiService`. No raw `fetch` in scenes. |
| **phaser-ui.mdc** | HUD and overlays use `setScrollFactor(0)` for fixed screen elements. Use `game/config/ui.ts` for styling. |

### Rule Content Sketches

**game-structure.mdc:**
```markdown
# Game Code Structure
- Phaser game logic: `game/`
- Scenes: `game/scenes/`
- Config/constants: `game/config/`
- Global state: `game/state/GameState.ts`
- API calls: `game/services/ApiService.ts`
- UI components: `game/ui/`
```

**game-state.mdc:**
```markdown
# Game State
- Use GameState.get() for reading/writing score and stats
- Emit EventBus "game-state-changed" when state changes
- Do not store score/stats in scene properties
```

---

## 11. Implementation Phases (Recommendation)

| Phase | Scope | Effort |
|-------|-------|--------|
| **1** | GameState + ApiService + wire session/score | Small |
| **2** | MenuScene, GameOverScene, scene flow | Medium |
| **3** | Extract HUD, config (gameplay, ui) | Small |
| **4** | Enemy spawn points (Tiled object layer) | Small |
| **5** | Stats schema + API + GameState.stats | Medium |
| **6** | Cursor rules | Small |
| **7** | Talent trees, pickups, inventory | Large (separate spikes) |

---

## 12. Summary

| Area | Current | Proposed |
|------|---------|----------|
| **State** | Local to MainScene | Centralized GameState |
| **API** | Not wired | ApiService, called on session start / game over |
| **Scenes** | Boot → Main | Boot → Menu → Main → GameOver |
| **Config** | Mixed in MainScene | `gameplay.ts`, `ui.ts` |
| **HUD** | Inline in MainScene | `game/ui/HUD.ts` |
| **Enemy spawn** | World bounds | Tiled object layer + fallback |
| **Stats** | Score only | GameState.stats + API |
| **Rules** | TypeScript only | + game-structure, game-state, api-calls |

**Keep:** CharacterLoader, EventBus, config/characters, config/scoring, API route structure, TypeScript standards.

**Next step:** Implement Phase 1 (GameState + ApiService + wire) as the foundation, then Phase 2 (scenes).

---

## References

- [server-authoritative-architecture.md](./server-authoritative-architecture.md) — Session/score flow
- [ARCHITECTURE.md](../ARCHITECTURE.md) — Current architecture
- [Phaser 3 Scenes](https://photonstorm.github.io/phaser3-docs/Phaser.Scenes.SceneManager.html)
- [Tiled Object Layers](https://doc.mapeditor.org/en/stable/manual/objects/)
