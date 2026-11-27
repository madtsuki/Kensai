import type * as Phaser from "phaser";
import { RunState } from "../state/RunState";
import { Enemy } from "../entities/Enemy";
import { startRun } from "../scenes/startRun";

/** Read-only hooks for Playwright. Only installed in development or when NEXT_PUBLIC_E2E=1. */
export interface KensaiTestHook {
  ready: boolean;
  getActiveSceneKeys: () => string[];
  getScore: () => number;
  getHealth: () => number;
  getRound: () => number;
  getEnemyCount: () => number;
  getEnemyPositions: () => Array<{ readonly id: string; readonly x: number; readonly y: number }>;
  /** Start a run from whichever scene is active (menu or game over). */
  startRun: () => void;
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
    getRound: () => RunState.get().getRound(),
    getEnemyCount: () => activeEnemies(game).length,
    getEnemyPositions: () => activeEnemies(game).map((enemy) => ({ id: enemy.enemyId, x: enemy.x, y: enemy.y })),
    startRun: () => {
      const scene = game.scene.getScenes(true)[0];
      if (scene !== undefined) void startRun(scene);
    },
  };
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
