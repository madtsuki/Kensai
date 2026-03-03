"use client";

import Link from "next/link";
import { SignedIn, SignedOut, SignInButton, UserButton } from "@clerk/nextjs";

export default function Home() {
  return (
    <main
      style={{
        minHeight: "100vh",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        padding: "2rem",
        background: "linear-gradient(180deg, #0a0a0f 0%, #1a0a2e 100%)",
      }}
    >
      <div
        style={{
          position: "absolute",
          top: "1rem",
          right: "1rem",
          display: "flex",
          alignItems: "center",
        }}
      >
        <SignedOut>
          <SignInButton mode="modal" forceRedirectUrl="/game">
            <button
              style={{
                padding: "0.5rem 1rem",
                background: "#39ff14",
                color: "#0a0a0f",
                border: "none",
                borderRadius: "4px",
                cursor: "pointer",
                fontFamily: "monospace",
                fontWeight: "bold",
              }}
            >
              Sign in
            </button>
          </SignInButton>
        </SignedOut>
        <SignedIn>
          <UserButton afterSignOutUrl="/" />
        </SignedIn>
      </div>
      <h1
        style={{
          fontSize: "3rem",
          fontWeight: 700,
          background: "linear-gradient(90deg, #00ffff, #ff00ff)",
          WebkitBackgroundClip: "text",
          WebkitTextFillColor: "transparent",
          marginBottom: "0.5rem",
        }}
      >
        Rando
      </h1>
      <p style={{ color: "#888", marginBottom: "2rem" }}>
        Phaser.js + Next.js + Neon DB
      </p>
      <Link
        href="/game"
        style={{
          display: "inline-block",
          padding: "1rem 2rem",
          background: "linear-gradient(90deg, #00ffff, #ff00ff)",
          color: "#0a0a0f",
          fontWeight: 600,
          borderRadius: "8px",
          textDecoration: "none",
          transition: "transform 0.2s, box-shadow 0.2s",
        }}
      >
        Play Game
      </Link>
    </main>
  );
}
