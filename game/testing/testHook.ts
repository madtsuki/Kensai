import type * as Phaser from "phaser";
import { RunState } from "../state/RunState";

/** Read-only hooks for Playwright. Only installed in development or when NEXT_PUBLIC_E2E=1. */
export interface KensaiTestHook {
  ready: boolean;
  getActiveSceneKeys: () => string[];
  getScore: () => number;
  getHealth: () => number;
  getRound: () => number;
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
  };
}

export function markTestHookReady(): void {
  if (typeof window === "undefined" || window.__TEST__ === undefined) return;
  window.__TEST__.ready = true;
}

export function removeTestHook(): void {
  if (typeof window === "undefined") return;
  delete window.__TEST__;
}
