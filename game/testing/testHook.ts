import type * as Phaser from "phaser";
import { RunState } from "../state/RunState";
import { Enemy } from "../entities/Enemy";
import { EventBus } from "../EventBus";
import { Analytics } from "../services/Analytics";
import { startRun } from "../scenes/startRun";
import { DungeonScene } from "../scenes/DungeonScene";
import type { FloorPlan } from "../shared/dungeon/types";

/** Read-only hooks for Playwright. Only installed in development or when NEXT_PUBLIC_E2E=1. */
export interface KensaiTestHook {
  ready: boolean;
  getActiveSceneKeys: () => string[];
  getScore: () => number;
  getHealth: () => number;
  getFloor: () => number;
  getCurrentRoomId: () => string;
  getGold: () => number;
  getEnemyCount: () => number;
  getEnemyPositions: () => Array<{ readonly id: string; readonly x: number; readonly y: number }>;
  /** Start a run from whichever scene is active (menu or game over). */
  startRun: () => void;
  getFloorPlan: () => FloorPlan;
  isRoomCleared: (roomId: string) => boolean;
  /** Debug commands; no-ops outside DungeonScene. */
  teleportToRoom: (roomId: string) => boolean;
  killAllEnemies: () => number;
  interact: () => void;
  /** Skip the floor-complete overlay. */
  continueFloor: () => void;
  debugState: () => Record<string, unknown> | null;
  /** Throw an uncaught error inside the next game step (error monitoring check). */
  throwSceneError: () => void;
  /** Record a test analytics event and send the queue now (consent checks still apply). */
  flushAnalytics: () => void;
}

declare global {
  interface Window {
    __TEST__?: KensaiTestHook;
  }
}

export function isTestHookEnabled(): boolean {
  return process.env.NODE_ENV !== "production" || process.env.NEXT_PUBLIC_E2E === "1";
}

export function installTestHook(game: Phaser.Game): void {
  if (typeof window === "undefined" || !isTestHookEnabled()) return;
  window.__TEST__ = {
    ready: false,
    getActiveSceneKeys: () =>
      game.scene.getScenes(true).map((scene) => scene.scene.key),
    getScore: () => RunState.get().getScore(),
    getHealth: () => RunState.get().getHealth(),
    getFloor: () => RunState.get().getFloor(),
    getCurrentRoomId: () => RunState.get().getCurrentRoomId(),
    getGold: () => RunState.get().getGold(),
    getEnemyCount: () => activeEnemies(game).length,
    getEnemyPositions: () => activeEnemies(game).map((enemy) => ({ id: enemy.enemyId, x: enemy.x, y: enemy.y })),
    getFloorPlan: () => RunState.get().getFloorPlan(),
    isRoomCleared: (roomId) => RunState.get().isRoomCleared(roomId),
    teleportToRoom: (roomId) => dungeonScene(game)?.debugTeleport(roomId) ?? false,
    killAllEnemies: () => dungeonScene(game)?.debugKillAll() ?? 0,
    interact: () => dungeonScene(game)?.debugInteract(),
    continueFloor: () => EventBus.emit("floor-continue"),
    debugState: () => dungeonScene(game)?.debugState() ?? null,
    flushAnalytics: () => {
      Analytics.track("run_start", { test: true });
      Analytics.flush();
    },
    throwSceneError: () => {
      game.events.once("step", () => {
        throw new Error("Deliberate scene error (test hook)");
      });
    },
    startRun: () => {
      const scene = game.scene.getScenes(true)[0];
      if (scene !== undefined) void startRun(scene);
    },
  };
}

function dungeonScene(game: Phaser.Game): DungeonScene | null {
  const scene = game.scene.getScene("DungeonScene");
  return scene instanceof DungeonScene && scene.scene.isActive() ? scene : null;
}

function activeEnemies(game: Phaser.Game): Enemy[] {
  const enemies: Enemy[] = [];
  for (const scene of game.scene.getScenes(true)) {
    for (const child of scene.children.list) {
      if (child instanceof Enemy && child.active) enemies.push(child);
    }
  }
  return enemies;
}

export function markTestHookReady(): void {
  if (typeof window === "undefined" || window.__TEST__ === undefined) return;
  window.__TEST__.ready = true;
}

export function removeTestHook(): void {
  if (typeof window === "undefined") return;
  delete window.__TEST__;
}
