# File Structure

```
rando-game/
├── app/
│   ├── api/
│   │   └── health/
│   │       └── route.ts       # GET /api/health – DB connectivity check
│   ├── game/
│   │   └── page.tsx           # /game – game page (client)
│   ├── layout.tsx             # Root layout, metadata
│   ├── page.tsx               # Landing page
│   └── globals.css            # Global styles
├── components/
│   └── PhaserGame.tsx         # React wrapper that mounts Phaser
├── game/
│   ├── main.ts                # Phaser config, scene list
│   ├── EventBus.ts            # Pub/sub for React ↔ Phaser
│   └── scenes/
│       ├── BootScene.ts       # Generates textures (player, projectile, enemy)
│       └── MainScene.ts       # Gameplay logic
├── lib/
│   └── db.ts                  # Neon serverless client
├── docs/                      # Documentation
├── .env.example               # DATABASE_URL template
├── next.config.ts
├── package.json
└── tsconfig.json
```

## Responsibilities

| Path | Purpose |
|------|---------|
| `app/page.tsx` | Landing page with "Play Game" link |
| `app/game/page.tsx` | Game page; loads PhaserGame dynamically with `ssr: false` |
| `app/api/health/route.ts` | Health check API; pings DB if configured |
| `components/PhaserGame.tsx` | Mounts Phaser in a div, manages lifecycle |
| `game/main.ts` | Phaser config (size, physics, scenes) |
| `game/EventBus.ts` | Event emitter for cross-framework communication |
| `game/scenes/BootScene.ts` | Creates procedural textures, starts MainScene |
| `game/scenes/MainScene.ts` | Player, projectiles, enemies, input, collisions |
| `lib/db.ts` | Exports Neon `sql` client (null if no DATABASE_URL) |
