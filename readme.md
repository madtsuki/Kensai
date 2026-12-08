<p align="center">
  <a href="https://kensai.madtsuki.com">
    <img src=".github/assets/kensai-banner.png" alt="Kensai: a neon hack-and-slash dungeon crawler" width="800">
  </a>
</p>

<p align="center">
  <a href="https://kensai.madtsuki.com/game"><b>Play Kensai</b></a>
  ·
  <a href="https://kensai.madtsuki.com/about">How it plays</a>
  ·
  <a href="CONTRIBUTING.md">Contribute</a>
  ·
  <a href="https://github.com/madtsuki/Kensai/issues">Issues</a>
</p>

<p align="center">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-AGPL--3.0--only-ff2e88" alt="License: AGPL-3.0-only"></a>
  <a href="CLA.md"><img src="https://img.shields.io/badge/contributions-CLA-22e3ff" alt="Contributions under a CLA"></a>
  <img src="https://img.shields.io/badge/built%20with-Phaser%203%20%2B%20Next.js-ffd23f" alt="Built with Phaser 3 and Next.js">
</p>

# Kensai

A hack-and-slash dungeon game for the browser, built with Phaser 3 and Next.js. Pick a hero, fight through generated floors, beat the boss and bank your loot.

- **Play:** [kensai.madtsuki.com/game](https://kensai.madtsuki.com/game). No install; a guest session starts on its own.
- **Develop:** setup and pull request steps in [CONTRIBUTING.md](CONTRIBUTING.md); architecture and code rules in [AGENTS.md](AGENTS.md) and [docs/](docs).
- **Community:** be kind, see the [Code of Conduct](CODE_OF_CONDUCT.md). Bugs and ideas go in [issues](https://github.com/madtsuki/Kensai/issues).
- **Security:** report problems privately, see [SECURITY.md](SECURITY.md).

## Quick start

You need Node 22, pnpm 9 (`corepack enable`) and Docker.

```bash
pnpm install
docker compose up -d                                  # Postgres on localhost:5432
cp apps/website/.env.example apps/website/.env.local  # then set DATABASE_URL and AUTH_SECRET
pnpm dev                                              # migrates, then http://localhost:3000
```

Details, checks and the pull request steps are in [CONTRIBUTING.md](CONTRIBUTING.md).

## Repository

| Path | What |
|------|------|
| `apps/website` | Next.js site, API routes, auth, Playwright e2e |
| `apps/kensai` | Standalone static build of the game for itch.io and portals |
| `packages/game` | The Phaser game and the Phaser-free logic the server shares |
| `packages/db` | Drizzle schema and migrations |
| `packages/settings`, `packages/api-client`, `packages/config` | Shared settings schemas, API client, lint and TypeScript config |

## License

Kensai's code is licensed under the [GNU Affero General Public License v3.0](LICENSE) (AGPL-3.0-only). If you run a modified version as a network service, you must offer its source to its users. Contributions are accepted under the [Contributor License Agreement](CLA.md).

The Ninja Adventure art and sound pack by Pixel-boy and AAA is [CC0](https://pixel-boy.itch.io/ninja-adventure-asset-pack); see the site's [credits page](https://kensai.madtsuki.com/credits).

**Trademark:** the AGPL covers the code, not the name. "Kensai" and its logo identify the official game; forks and hosted copies must use a different name and logo.

## Assets

Tile size: 16 × 16

### Asset flow

Assets are split into two folders:

| Folder | Purpose |
|--------|---------|
| `assets/` | **Source assets** – raw files from packs, Tiled maps, tilesets. Not served to users. |
| `apps/website/public/assets/` | **Runtime assets** – only what the game loads. Served by Next.js and downloaded by the browser. |

### Workflow

1. **Edit** assets in `assets/` (Tiled maps, tilesets, character sprites, etc.).
2. **Copy** only what the game needs into `apps/website/public/assets/` before running or deploying.
3. The game loads from `/assets/...` (files in `apps/website/public/` are served at the root).

### Examples

- **Maps**: Edit in Tiled → export JSON to `assets/maps/` → copy to `apps/website/public/assets/maps/`.
- **Characters**: Run `pnpm copy-character <characterId> [assetPrefix]` (e.g. `pnpm copy-character Boy boy`) to copy from `assets/Actor/Characters/` to `apps/website/public/assets/game/`.
- **Tilesets**: Copy tileset images used by your maps to `apps/website/public/assets/tilesets/`.

Keeping source and runtime separate means you only deploy what the game actually uses.

The banner at the top is the site's link-preview image (`apps/website/app/opengraph-image.tsx`). If that changes, save a fresh copy from `http://localhost:3000/opengraph-image` during `pnpm dev` over `.github/assets/kensai-banner.png`.
