"use client";

import dynamic from "next/dynamic";

const GAME_WIDTH = 480;
const GAME_HEIGHT = 680;

const PhaserGame = dynamic(
  () => import("@/components/PhaserGame").then((m) => m.PhaserGame),
  {
    ssr: false,
    loading: () => (
      <div
        className="flex items-center justify-center text-muted-foreground font-mono"
        style={{ width: GAME_WIDTH, height: GAME_HEIGHT }}
      >
        Loading game...
      </div>
    ),
  }
);

export default function GamePage() {
  return (
    <div className="flex flex-col items-center p-8">
      <h1 className="text-xl font-bold mb-2">Kensai</h1>
      <p className="text-sm text-muted-foreground mb-4 text-center">
        <span className="text-primary">WASD</span> Move &nbsp;|&nbsp;
        <span className="text-primary">Mouse</span> Aim &nbsp;|&nbsp;
        <span className="text-primary">Click</span> or{" "}
        <span className="text-primary">SPACE</span> Shoot
      </p>
      <div style={{ width: GAME_WIDTH, height: GAME_HEIGHT }}>
        <PhaserGame />
      </div>
    </div>
  );
}
