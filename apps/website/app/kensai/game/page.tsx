"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import { getSettings, keyCodeToLabel } from "@kensai/settings/settings";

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

function ControlsHint() {
  const [settings] = useState(() => getSettings());
  const attackKey = keyCodeToLabel(settings.keybindings.attack);
  const throwKey = keyCodeToLabel(settings.keybindings.secondary);
  const dodgeKey = keyCodeToLabel(settings.keybindings.dodge);

  if (settings.aimMode === "straight") {
    return (
      <p className="font-arcade text-lg leading-tight text-muted-foreground">
        <span className="text-neon-cyan">WASD</span> Move & Aim &nbsp;|&nbsp;
        <span className="text-neon-cyan">{attackKey}</span> Slash &nbsp;|&nbsp;
        <span className="text-neon-cyan">{throwKey}</span> Throw &nbsp;|&nbsp;
        <span className="text-neon-cyan">{dodgeKey}</span> Dodge
      </p>
    );
  }

  return (
    <p className="font-arcade text-lg leading-tight text-muted-foreground">
      <span className="text-neon-cyan">WASD</span> Move &nbsp;|&nbsp;
      <span className="text-neon-cyan">Mouse</span> Aim &nbsp;|&nbsp;
      <span className="text-neon-cyan">Click</span>/<span className="text-neon-cyan">{attackKey}</span> Slash &nbsp;|&nbsp;
      <span className="text-neon-cyan">Right click</span>/<span className="text-neon-cyan">{throwKey}</span> Throw &nbsp;|&nbsp;
      <span className="text-neon-cyan">{dodgeKey}</span> Dodge
    </p>
  );
}

/** Set from apps/kensai/package.json in next.config.ts. */
const GAME_VERSION = process.env.NEXT_PUBLIC_GAME_VERSION ?? "";

export default function GamePage() {
  return (
    <div className="relative flex flex-col h-full w-full overflow-hidden pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)] pb-[env(safe-area-inset-bottom)]">
      {/* Touch devices get on-screen controls instead of the keyboard hint. */}
      <div className="shrink-0 px-4 py-2 text-center pointer-coarse:hidden">
        <h1 className="mb-1 font-display text-xs text-neon-pink neon-text">KENSAI</h1>
        <ControlsHint />
      </div>
      <div className="flex-1 min-h-0 w-full overflow-hidden">
        <PhaserGame />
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
