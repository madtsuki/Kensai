# Kensai

Tile size: 16 × 16

## Asset flow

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