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
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          width: GAME_WIDTH,
          height: GAME_HEIGHT,
          background: "#0a0a0f",
          color: "#00ffff",
          fontFamily: "monospace",
        }}
      >
        Loading game...
      </div>
    ),
  }
);

export default function GamePage() {
  return (
    <main
      style={{
        minHeight: "100vh",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        padding: "2rem",
        background: "#0a0a0f",
      }}
    >
      <h1
        style={{
          fontSize: "1.5rem",
          marginBottom: "1rem",
          background: "linear-gradient(90deg, #00ffff, #ff00ff)",
          WebkitBackgroundClip: "text",
          WebkitTextFillColor: "transparent",
        }}
      >
        Rando
      </h1>
      <p
        style={{
          color: "#888",
          marginBottom: "1rem",
          fontSize: "0.85rem",
          textAlign: "center",
          lineHeight: 1.6,
        }}
      >
        <span style={{ color: "#39ff14" }}>WASD</span> Move &nbsp;|&nbsp;
        <span style={{ color: "#39ff14" }}>Mouse</span> Aim &nbsp;|&nbsp;
        <span style={{ color: "#ffaa00" }}>Click</span> or{" "}
        <span style={{ color: "#ffaa00" }}>SPACE</span> Shoot
      </p>
      <div style={{ width: GAME_WIDTH, height: GAME_HEIGHT }}>
        <PhaserGame />
      </div>
    </main>
  );
}
