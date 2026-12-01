"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";
import { getSettings, keyCodeToLabel } from "@kensai/settings/settings";
import { EventBus } from "@kensai/game/EventBus";

const PhaserGame = dynamic(
  () => import("@/components/PhaserGame").then((m) => m.PhaserGame),
  {
    ssr: false,
    loading: () => (
      <div className="flex-1 min-h-0 flex items-center justify-center font-display text-[10px] text-neon-cyan animate-blink">
        LOADING...
      </div>
    ),
  }
);

export const GAME_PATH = "/kensai/game";

function Key({ children }: { readonly children: React.ReactNode }) {
  return <span className="text-neon-cyan">{children}</span>;
}

/** Every key a run uses, read from the player's bindings. */
function ControlsHint() {
  const [settings] = useState(() => getSettings());
  const keys = settings.keybindings;
  const label = (code: number) => keyCodeToLabel(code);
  const move = [keys.moveUp, keys.moveLeft, keys.moveDown, keys.moveRight].map(label).join("");
  const aimed = settings.aimMode !== "straight";

  return (
    <p className="font-arcade text-lg leading-tight text-foreground/90">
      <Key>{move}</Key> {aimed ? "Move" : "Move & Aim"} &nbsp;|&nbsp;
      {aimed ? (
        <>
          <Key>Mouse</Key> Aim &nbsp;|&nbsp;<Key>Click</Key>/
        </>
      ) : null}
      <Key>{label(keys.attack)}</Key> Attack &nbsp;|&nbsp;
      {aimed ? (
        <>
          <Key>Right click</Key>/
        </>
      ) : null}
      <Key>{label(keys.secondary)}</Key> Ability &nbsp;|&nbsp;
      <Key>{label(keys.dodge)}</Key> Dodge &nbsp;|&nbsp;
      <Key>{label(keys.interact)}</Key> Interact &nbsp;|&nbsp;
      <Key>{label(keys.talents)}</Key> Talents &nbsp;|&nbsp;
      <Key>{label(keys.pause)}</Key> Pause
    </p>
  );
}

/** Set from apps/kensai/package.json in next.config.ts. */
const GAME_VERSION = process.env.NEXT_PUBLIC_GAME_VERSION ?? "";

/**
 * The game lives in the /kensai layout, not in the game page, so it survives
 * site navigation: opening Heroes or Items hides it (a run pauses, audio stops)
 * and coming back to the game page shows it again where the player left it.
 * Mounted on the first visit to the game page.
 */
export function GameHost() {
  const pathname = usePathname();
  const visible = pathname === GAME_PATH;
  const [mounted, setMounted] = useState(visible);
  const gameRef = useRef<Phaser.Game | null>(null);
  const onGameChange = useCallback((game: Phaser.Game | null) => {
    gameRef.current = game;
  }, []);

  // Mount on the first visit to the game page, then keep it (state adjusted while rendering, not in an effect).
  if (visible && !mounted) setMounted(true);

  useEffect(() => {
    const game = gameRef.current;
    if (!game) return;
    if (visible) {
      game.loop.wake();
      game.sound.resumeAll();
      game.scale.refresh();
      return;
    }
    EventBus.emit("game-hidden");
    game.sound.pauseAll();
    game.loop.sleep();
  }, [visible]);

  if (!mounted) return null;

  return (
    <div
      data-game-visible={visible ? "" : undefined}
      className={`${visible ? "flex" : "hidden"} relative flex-col h-full w-full overflow-hidden pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)] pb-[env(safe-area-inset-bottom)]`}
    >
      {/* Touch devices get on-screen controls instead of the keyboard hint. */}
      <div className="shrink-0 px-4 py-2 text-center pointer-coarse:hidden">
        <h1 className="mb-1 font-display text-xs text-neon-pink neon-text">KENSAI</h1>
        <ControlsHint />
      </div>
      <div className="flex-1 min-h-0 w-full overflow-hidden">
        <PhaserGame onGameChange={onGameChange} />
      </div>
      {GAME_VERSION ? (
        <p className="pointer-events-none absolute bottom-[calc(env(safe-area-inset-bottom)+0.25rem)] left-[calc(env(safe-area-inset-left)+0.5rem)] z-30 font-arcade text-base leading-none text-muted-foreground">
          v{GAME_VERSION}
        </p>
      ) : null}
      <div className="absolute inset-0 z-40 hidden flex-col items-center justify-center gap-3 bg-background/95 p-6 text-center pointer-coarse:portrait:flex">
        <p className="font-display text-xs text-neon-yellow">ROTATE YOUR DEVICE</p>
        <p className="font-arcade text-lg leading-tight text-muted-foreground">Kensai plays in landscape.</p>
      </div>
    </div>
  );
}
