# Kensai

A hack-and-slash dungeon game for the browser, built with Phaser 3 and Next.js. Pick a hero, fight through generated floors, beat the boss and bank your loot.

- **Develop:** setup and pull request steps in [CONTRIBUTING.md](CONTRIBUTING.md); architecture and code rules in [AGENTS.md](AGENTS.md) and [docs/](docs).
- **Security:** report problems privately, see [SECURITY.md](SECURITY.md).

## License

Kensai's code is licensed under the [GNU Affero General Public License v3.0](LICENSE) (AGPL-3.0-only). If you run a modified version as a network service, you must offer its source to its users. Contributions are accepted under the [Contributor License Agreement](CLA.md).

The Ninja Adventure art and sound pack by Pixel-boy and AAA is [CC0](https://pixel-boy.itch.io/ninja-adventure-asset-pack); see the site's credits page.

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