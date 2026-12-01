import * as Phaser from "phaser";
import { RunState } from "../state/RunState";
import { Enemy } from "../entities/Enemy";
import { EventBus } from "../EventBus";
import { Analytics } from "../services/Analytics";
import { DEBUG_TOOLS_ENABLED } from "../debug/flags";
import type { DungeonSceneData } from "../scenes/startRun";
import { startRun } from "../scenes/startRun";
import { DungeonScene } from "../scenes/DungeonScene";
import { UIScene } from "../scenes/UIScene";
import { touchInput, type TouchButton } from "../input/touch";
import type { FloorPlan } from "../shared/dungeon/types";
import type { MedalCounts } from "../shared/medals";
import type { Rarity } from "../shared/loot/rarity";

/** Hooks and debug commands for Playwright and developers. Only installed in development or when NEXT_PUBLIC_E2E=1. */
export interface KensaiTestHook {
  ready: boolean;
  getActiveSceneKeys: () => string[];
  getScore: () => number;
  getHealth: () => number;
  getFloor: () => number;
  getCurrentRoomId: () => string;
  getGold: () => number;
  /** Medals earned this run (medal id → count). */
  getMedals: () => MedalCounts;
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
  /** Start an offline run on a fixed seed (never submitted). */
  startRunWithSeed: (seed: string, heroId?: string, tier?: number) => void;
  /** Starts a scene (e.g. ArmoryScene) in place of the active one; false when the key is unknown. */
  openScene: (sceneKey: string) => boolean;
  /** Difficulty tier of the current run. */
  getTier: () => number;
  getSeed: () => string;
  /** Visible text in a scene (e.g. the game-over summary). */
  getSceneTexts: (sceneKey: string) => string[];
  getPlayerPosition: () => { readonly x: number; readonly y: number } | null;
  /** Frames per second the game loop is reaching (smoothed by Phaser). */
  getFps: () => number;
  /** Keys of the music tracks playing now (e.g. "music-dungeon"). */
  getPlayingMusic: () => string[];
  /** On-screen touch controls are showing (touch devices). */
  isTouchControlsActive: () => boolean;
  /** Page coordinates of a touch button (attack, secondary, dodge, interact, talents, pause). */
  getTouchButtonPosition: (id: TouchButton) => { readonly x: number; readonly y: number } | null;
  /** Mute or unmute all game audio without touching saved settings. `?mute=1` mutes from boot. */
  setMuted: (muted: boolean) => void;
  isMuted: () => boolean;
  /** Same commands as the F9 debug overlay. */
  debug: {
    setGodMode: (enabled: boolean) => void;
    setOneHitKills: (enabled: boolean) => void;
    togglePhysicsDebug: () => boolean;
    spawn: (id: string) => Promise<boolean>;
    grantGold: (amount: number) => void;
    grantXp: (amount: number) => void;
    grantTalentPoints: (count: number) => void;
    /** Spend a talent point (a side for choice nodes); false when the rules refuse it. */
    spendTalent: (nodeId: string, choiceId?: string) => boolean;
    /** Equip a made-up item for this run only (base id from shared/loot/catalog.ts). */
    equipItem: (baseId: string, rarity?: Rarity, itemLevel?: number) => boolean;
    dropItem: (baseId: string, rarity?: Rarity, itemLevel?: number) => boolean;
    jumpToFloor: (floor: number) => boolean;
    killPlayer: () => void;
  };
}

declare global {
  interface Window {
    __TEST__?: KensaiTestHook;
  }
}

export function isTestHookEnabled(): boolean {
  return DEBUG_TOOLS_ENABLED;
}

export function installTestHook(game: Phaser.Game): void {
  if (typeof window === "undefined" || !isTestHookEnabled()) return;
  if (new URLSearchParams(window.location.search).get("mute") === "1") game.sound.mute = true;
  window.__TEST__ = {
    ready: false,
    getActiveSceneKeys: () =>
      game.scene.getScenes(true).map((scene) => scene.scene.key),
    getScore: () => RunState.get().getScore(),
    getHealth: () => RunState.get().getHealth(),
    getFloor: () => RunState.get().getFloor(),
    getCurrentRoomId: () => RunState.get().getCurrentRoomId(),
    getGold: () => RunState.get().getGold(),
    getMedals: () => RunState.get().getMedals(),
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
    startRunWithSeed: (seed, heroId, tier) => {
      const scene = game.scene.getScenes(true)[0];
      if (scene === undefined) return;
      const data: DungeonSceneData = {
        runId: null,
        seed,
        ...(heroId === undefined ? {} : { heroId }),
        ...(tier === undefined ? {} : { tier }),
        mode: "standard",
      };
      scene.scene.start("DungeonScene", data);
    },
    openScene: (sceneKey) => {
      const scene = game.scene.getScenes(true)[0];
      if (scene === undefined || game.scene.getScene(sceneKey) === null) return false;
      scene.scene.start(sceneKey);
      return true;
    },
    getSeed: () => RunState.get().seed,
    getTier: () => RunState.get().tier,
    setMuted: (muted) => {
      game.sound.mute = muted;
    },
    isMuted: () => game.sound.mute,
    getPlayerPosition: () => dungeonScene(game)?.debugPlayerPosition() ?? null,
    getFps: () => game.loop.actualFps,
    getPlayingMusic: () => game.sound.getAllPlaying().map((sound) => sound.key).filter((key) => key.startsWith("music-")),
    isTouchControlsActive: () => touchInput.active,
    getTouchButtonPosition: (id) => {
      const scene = game.scene.getScene("UIScene");
      return scene instanceof UIScene && scene.scene.isActive() ? scene.touchButtonPagePosition(id) : null;
    },
    getSceneTexts: (sceneKey) => {
      const scene = game.scene.getScene(sceneKey);
      if (scene === null || !scene.scene.isActive()) return [];
      return scene.children.list.flatMap((child) => (child instanceof Phaser.GameObjects.Text && child.visible ? [child.text] : []));
    },
    debug: {
      setGodMode: (enabled) => dungeonScene(game)?.debugSetGodMode(enabled),
      setOneHitKills: (enabled) => dungeonScene(game)?.debugSetOneHitKills(enabled),
      togglePhysicsDebug: () => dungeonScene(game)?.debugTogglePhysicsDebug() ?? false,
      spawn: async (id) => (await dungeonScene(game)?.debugSpawn(id)) ?? false,
      grantGold: (amount) => dungeonScene(game)?.debugGrantGold(amount),
      grantXp: (amount) => dungeonScene(game)?.debugGrantXp(amount),
      grantTalentPoints: (count) => dungeonScene(game)?.debugGrantTalentPoints(count),
      spendTalent: (nodeId, choiceId) => dungeonScene(game)?.debugSpendTalent(nodeId, choiceId) ?? false,
      equipItem: (baseId, rarity, itemLevel) => dungeonScene(game)?.debugEquipItem(baseId, rarity, itemLevel) ?? false,
      dropItem: (baseId, rarity, itemLevel) => dungeonScene(game)?.debugDropItem(baseId, rarity, itemLevel) ?? false,
      jumpToFloor: (floor) => dungeonScene(game)?.debugJumpToFloor(floor) ?? false,
      killPlayer: () => dungeonScene(game)?.debugKillPlayer(),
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
