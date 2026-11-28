# Architecture

## Getting Started

```bash
pnpm install
pnpm dev          # http://localhost:3000
pnpm build        # Uses webpack (Turbopack build has known issues with /game)
pnpm start        # Production server
```

Add `apps/website/.env.local` with `DATABASE_URL` for the health API. See [API_AND_DATABASE.md](API_AND_DATABASE.md).

## Overview

Kensai is a hack-and-slash web game built with **Phaser 3** and **Next.js 16**, designed to eventually support social features, authentication (Better Auth), and a paywall.

## Phaser + Next.js Integration

Phaser runs entirely on the **client**. Next.js handles routing, API routes, and server-side rendering for the rest of the site. The game itself is loaded only when the user visits `/game`.

### Client-Only Loading

Phaser uses the HTML5 Canvas API and browser globals (`window`, `document`). It cannot run during Next.js server-side rendering (SSR). The solution:

1. **Dynamic import with `ssr: false`** – The `PhaserGame` component is loaded via `next/dynamic` with `ssr: false`, so it never runs on the server.
2. **`"use client"`** – The game page and `PhaserGame` component are Client Components.

### React–Phaser Bridge

The `PhaserGame` component:

- Mounts Phaser into a `div` with id `game-container`
- Initializes the game via `StartGame("game-container")`
- Destroys the game instance on unmount
- Exposes an optional ref to access the game and active scene from React

### EventBus

`packages/game/EventBus.ts` provides a simple pub/sub for communication between React and Phaser:

- **`current-scene-ready`** – Emitted when the main game scene is ready. React can use this to get a reference to the scene (e.g., for UI updates, score display).

## Data Flow

```
User visits /game
    → Next.js renders page (client component)
    → PhaserGame mounts, Phaser initializes
    → BootScene creates textures, starts MainScene
    → MainScene emits "current-scene-ready"
    → Game runs (movement, shooting, enemies)

API routes (e.g. /api/health)
    → Next.js Route Handler
    → packages/db (Drizzle + postgres-js)
    → PostgreSQL
```

## Physics

The game uses **Arcade physics** (not Matter.js). Arcade is simpler for top-down movement, projectiles, and overlap detection. Matter.js is better for complex physics (e.g. pinball); Arcade fits this style of game.
