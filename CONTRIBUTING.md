# Contributing to Kensai

Thanks for helping. Bug fixes, balance ideas, new content and docs are all welcome. For a bigger change, open an issue first (bug report or idea template) so we can agree on the approach.

Everyone taking part follows the [Code of Conduct](CODE_OF_CONDUCT.md).

## Contributor License Agreement

Before we can merge your first pull request you need to sign the [CLA](CLA.md). The CLA bot comments on the pull request; reply with the sentence it asks for. You keep the copyright of your work; the CLA lets the project publish it under the AGPL-3.0 and on platforms that need other terms.

## Setup

You need Node 22 (`.nvmrc`), pnpm 9 (`corepack enable`) and Docker.

```bash
pnpm install
docker compose up -d                                  # Postgres on localhost:5432
cp apps/website/.env.example apps/website/.env.local  # then set DATABASE_URL and AUTH_SECRET
pnpm dev                                              # migrates, then http://localhost:3000
```

`DATABASE_URL="postgresql://kensai:kensai@localhost:5432/kensai"` matches `docker-compose.yml`. Make `AUTH_SECRET` with `openssl rand -base64 32`. Everything else in `.env.example` is optional. More in [docs/API_AND_DATABASE.md](docs/API_AND_DATABASE.md).

In `pnpm dev` a local admin account is seeded and the debug overlay opens with F9 during a run. Open `/game?mute=1` to play with the sound off.

## Pull requests

1. Branch from `main`.
2. Follow the project rules in [AGENTS.md](AGENTS.md): strict TypeScript (no `any`, no `as`, named exports), Phaser-free logic in `core/`, `combat/` and `shared/`, one neon UI style.
3. Run the checks:
   ```bash
   pnpm lint
   pnpm typecheck
   pnpm test
   ```
4. Add a changeset: `pnpm changeset` (pick `@kensai/kensai` for gameplay, `@kensai/website` for the site, or `pnpm changeset --empty` for internal changes). See [docs/RELEASING.md](docs/RELEASING.md).
5. Gameplay or loot changes also update the About page and `docs/PARITY.md` where relevant (see AGENTS.md).

## Assets

Only add art, music or sound you made yourself or that is under a license that allows it in Kensai (CC0 preferred). Say where it comes from in the pull request and credit it on the credits page.

## Security

Found a way past the server's validation, or a problem with accounts or data? Report it privately as described in [SECURITY.md](SECURITY.md), not in an issue.
