# File Structure

Kensai is a Turborepo + pnpm workspace. The full file map lives in `.agent/AGENT.md` section 2.

```
kensai/
├── apps/
│   ├── web/                   # @kensai/web: Next.js app
│   │   ├── app/               # Pages and API route handlers (app/api/)
│   │   ├── components/        # React components (PhaserGame mounts the game)
│   │   ├── lib/               # Server helpers: auth tokens, profiles, rate limits, monitoring
│   │   ├── public/assets/     # Runtime assets served at /assets
│   │   ├── e2e/               # Playwright smoke tests
│   │   ├── scripts/           # Asset helper scripts (copy-character)
│   │   ├── auth.ts, middleware.ts, instrumentation*.ts, next.config.ts
│   │   └── vercel.json        # Vercel build (project Root Directory: apps/web)
│   └── game-standalone/       # @kensai/game-standalone: Vite build for itch.io/portals → dist/
├── packages/
│   ├── game/                  # @kensai/game: Phaser game; shared/, core/, content/ are Phaser-free
│   ├── db/                    # @kensai/db: Drizzle schema, client, migrations, migrator
│   ├── settings/              # @kensai/settings: settings and consent schemas
│   └── config/                # @kensai/config: shared ESLint and tsconfig base
├── docs/                      # Documentation
├── turbo.json                 # Turborepo tasks
├── pnpm-workspace.yaml
├── docker-compose.yml         # Local Postgres
└── package.json               # Root scripts (turbo run …)
```

## Dependency direction

| Package | Depends on |
|---------|------------|
| `@kensai/web` | `@kensai/game`, `@kensai/db`, `@kensai/settings` |
| `@kensai/game-standalone` | `@kensai/game` |
| `@kensai/db` | `@kensai/game` (run log type), `@kensai/settings` |
| `@kensai/game` | `@kensai/settings` |
| `@kensai/settings` | none |

Packages never import from `apps/`. They ship TypeScript source and are imported by file path, e.g. `@kensai/game/shared/meta`.
