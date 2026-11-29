import * as Phaser from "phaser";
import { registerPhaserExtensions } from "./phaserExtensions";
import { BootScene } from "./scenes/BootScene";
import { MenuScene } from "./scenes/MenuScene";
import { DungeonScene } from "./scenes/DungeonScene";
import { HeroSelectScene } from "./scenes/HeroSelectScene";
import { UIScene } from "./scenes/UIScene";
import { GameOverScene } from "./scenes/GameOverScene";
import { ArmoryScene } from "./scenes/ArmoryScene";
import { RecordsScene } from "./scenes/RecordsScene";
import { SettingsScene } from "./scenes/SettingsScene";
import { getSettings, getAllKeyCodes } from "@kensai/settings/settings";
import { installTestHook } from "./testing/testHook";
import { getPlatform } from "./platform";
import { RunState } from "./state/RunState";
import { setGameErrorContextProvider } from "./services/errorReporting";
import { isPhoneLayout } from "./input/touch";
import { installPhoneText } from "./ui/phoneText";
import { fullscreenOnFirstTap } from "./ui/fullscreen";

export function startGame(containerId: string): Phaser.Game {
  const settings = getSettings();
  const captureKeys = getAllKeyCodes(settings);

  const config: Phaser.Types.Core.GameConfig = {
    type: Phaser.AUTO,
    width: 1280,
    height: 800,
    parent: containerId,
    backgroundColor: "#0a0a0f",
    scale: {
      mode: Phaser.Scale.FIT,
      autoCenter: Phaser.Scale.CENTER_BOTH,
    },
    physics: {
      default: "arcade",
      arcade: {
        debug: false,
      },
    },
    input: {
      keyboard: {
        capture: captureKeys,
      },
      gamepad: true,
    },
    scene: [BootScene, MenuScene, HeroSelectScene, ArmoryScene, RecordsScene, SettingsScene, DungeonScene, UIScene, GameOverScene],
  };

  registerPhaserExtensions();
  // Portal SDKs load in the background; the game never waits for them.
  void getPlatform().init();
  const game = new Phaser.Game(config);
  if (isPhoneLayout()) {
    installPhoneText(game);
    const container = document.getElementById(containerId);
    if (container !== null) fullscreenOnFirstTap(game, container);
  }
  installTestHook(game);
  // Dev and e2e builds only. The condition is inlined (not DEBUG_TOOLS_ENABLED) so
  // bundlers fold it to false in production and leave the overlay out entirely.
  if (process.env.NODE_ENV !== "production" || process.env.NEXT_PUBLIC_E2E === "1") {
    // The import is async: React (StrictMode remounts, fast navigation) can destroy the
    // game before it resolves, and adding a scene to a destroyed game throws.
    let destroyed = false;
    game.events.once(Phaser.Core.Events.DESTROY, () => {
      destroyed = true;
    });
    void import("./debug/DebugOverlayScene").then(({ DebugOverlayScene, DEBUG_OVERLAY_KEY }) => {
      if (destroyed) {
        return;
      }
      game.scene.add(DEBUG_OVERLAY_KEY, DebugOverlayScene, true);
    });
  }
  // Errors from players carry the scene and run they happened in.
  setGameErrorContextProvider(() => {
    const run = RunState.peek();
    return {
      scenes: game.scene.getScenes(true).map((scene) => scene.scene.key).join(",") || "none",
      runId: run?.runId ?? null,
      seed: run?.seed ?? null,
      floor: run?.getFloor() ?? null,
      room: run?.getCurrentRoomId() ?? null,
    };
  });
  return game;
}
