"use client";

import { forwardRef, useEffect, useLayoutEffect, useRef } from "react";
import { startGame } from "@kensai/game/main";
import { EventBus } from "@kensai/game/EventBus";
import { removeTestHook } from "@kensai/game/testing/testHook";
import { setGameErrorContextProvider } from "@kensai/game/services/errorReporting";

export interface IRefPhaserGame {
  game: Phaser.Game | null;
  scene: Phaser.Scene | null;
}

interface PhaserGameProps {
  currentActiveScene?: (scene: Phaser.Scene) => void;
  /** The game instance once started, and null once destroyed. */
  onGameChange?: (game: Phaser.Game | null) => void;
}

export const PhaserGame = forwardRef<IRefPhaserGame, PhaserGameProps>(
  function PhaserGame({ currentActiveScene, onGameChange }, ref) {
    const gameRef = useRef<Phaser.Game | null>(null);

    useLayoutEffect(() => {
      const container = document.getElementById("game-container");
      if (!container || gameRef.current) return;

      const game = startGame("game-container");
      gameRef.current = game;
      onGameChange?.(game);

      if (typeof ref === "function") {
        ref({ game, scene: null });
      } else if (ref) {
        ref.current = { game, scene: null };
      }

      return () => {
        if (gameRef.current) {
          gameRef.current.destroy(true);
          removeTestHook();
          setGameErrorContextProvider(null);
          gameRef.current = null;
          onGameChange?.(null);
        }
        if (typeof ref === "function") {
          ref({ game: null, scene: null });
        } else if (ref) {
          ref.current = { game: null, scene: null };
        }
      };
    }, [ref, onGameChange]);

    useEffect(() => {
      const handler = (scene: Phaser.Scene) => {
        currentActiveScene?.(scene);
        if (typeof ref === "function") {
          ref({ game: gameRef.current, scene });
        } else if (ref) {
          ref.current = { game: gameRef.current, scene };
        }
      };
      EventBus.on("current-scene-ready", handler);
      return () => {
        EventBus.removeListener("current-scene-ready", handler);
      };
    }, [currentActiveScene, ref]);

    return (
      <div
        id="game-container"
        className="w-full h-full min-h-[200px] overflow-hidden"
      />
    );
  }
);
