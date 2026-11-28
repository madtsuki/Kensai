import type { FloorTheme } from "../shared/dungeon/types";

/** Tileset textures used by dungeon floors (keys loaded in BootScene). */
export const DUNGEON_TILESETS = {
  floor: { key: "tiles-floor", path: "Backgrounds/Tilesets/TilesetFloor.png" },
  wall: { key: "tiles-wall", path: "Backgrounds/Tilesets/Interior/TilesetWallSimple.png" },
  props: { key: "tiles-props", path: "Backgrounds/Tilesets/TilesetDungeon.png" },
} as const;

/** Rendered size of one 16px tile (tiles are drawn at 2x to match 32px characters). */
export const TILE_SCALE = 2;
export const SOURCE_TILE_SIZE = 16;
export const WORLD_TILE_SIZE = SOURCE_TILE_SIZE * TILE_SCALE;

/** Tile ids inside each tileset (0-based, row-major). */
export interface ThemeTiles {
  /** Plain floor tiles; one is picked per cell. */
  readonly floor: readonly number[];
  /** Top-left tile id of the 5x5 wall block in TilesetWallSimple (10 columns wide). */
  readonly wallOrigin: number;
  /** Tile in TilesetDungeon used for obstacles and locked doors. */
  readonly obstacle: number;
  readonly lockedDoor: number;
  /** Camera background behind the rooms. */
  readonly background: string;
}

export const THEME_TILES: Readonly<Record<FloorTheme, ThemeTiles>> = {
  dungeon: { floor: [342, 410], wallOrigin: 60, obstacle: 15, lockedDoor: 16, background: "#120e0c" },
  cavern: { floor: [188, 256], wallOrigin: 65, obstacle: 14, lockedDoor: 16, background: "#0b120a" },
  temple: { floor: [429, 433], wallOrigin: 0, obstacle: 15, lockedDoor: 16, background: "#14110d" },
};

const WALL_SHEET_COLUMNS = 10;

export type WallPiece = "topLeft" | "top" | "topRight" | "left" | "right" | "bottomLeft" | "bottom" | "bottomRight";

/** Tile id for a wall piece of a 5x5 block starting at `origin`. */
export function wallTile(origin: number, piece: WallPiece, variant = 0): number {
  const row = (rowIndex: number) => origin + rowIndex * WALL_SHEET_COLUMNS;
  switch (piece) {
    case "topLeft":
      return row(0);
    case "top":
      return row(0) + 1 + (variant % 3);
    case "topRight":
      return row(0) + 4;
    case "left":
      return row(1 + (variant % 3));
    case "right":
      return row(1 + (variant % 3)) + 4;
    case "bottomLeft":
      return row(4);
    case "bottom":
      return row(4) + 1 + (variant % 3);
    case "bottomRight":
      return row(4) + 4;
    default: {
      const exhaustiveCheck: never = piece;
      throw new Error(`Unhandled wall piece: ${String(exhaustiveCheck)}`);
    }
  }
}
