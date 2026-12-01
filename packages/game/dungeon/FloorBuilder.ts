import * as Phaser from "phaser";
import {
  DOOR_WIDTH,
  getRoomTemplate,
  ROOM_HEIGHT,
  ROOM_WIDTH,
  type SpawnMarker,
} from "../shared/dungeon/templates";
import type { Direction, FloorPlan, RoomPlan } from "../shared/dungeon/types";
import type { Rng } from "../core/rng";
import {
  DUNGEON_TILESETS,
  SOURCE_TILE_SIZE,
  THEME_TILES,
  TILE_SCALE,
  WORLD_TILE_SIZE,
  wallTile,
} from "./tiles";

export interface WorldRect {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export interface TileCell {
  readonly x: number;
  readonly y: number;
}

/** The built floor: one tilemap containing every room, plus lookups in world space. */
export interface BuiltFloor {
  readonly map: Phaser.Tilemaps.Tilemap;
  readonly floorLayer: Phaser.Tilemaps.TilemapLayer;
  readonly wallLayer: Phaser.Tilemaps.TilemapLayer;
  readonly doorLayer: Phaser.Tilemaps.TilemapLayer;
  readonly bounds: WorldRect;
  roomRect(room: RoomPlan): WorldRect;
  roomCenter(room: RoomPlan): Phaser.Math.Vector2;
  spawnPoint(room: RoomPlan, marker: SpawnMarker): Phaser.Math.Vector2;
  /** Room containing a world position, if any. */
  roomAt(worldX: number, worldY: number): RoomPlan | undefined;
  /** True when the position is well inside the room (past the door lanes). */
  isDeepInside(room: RoomPlan, worldX: number, worldY: number): boolean;
  lockDoors(room: RoomPlan): void;
  unlockDoors(room: RoomPlan): void;
}

/** Tile cells forming the door gap on one side of a room (room-local). */
export function doorCells(side: Direction): TileCell[] {
  const cells: TileCell[] = [];
  const midX = ROOM_WIDTH / 2 - DOOR_WIDTH / 2;
  const midY = ROOM_HEIGHT / 2 - DOOR_WIDTH / 2;
  for (let offset = 0; offset < DOOR_WIDTH; offset += 1) {
    switch (side) {
      case "north":
        cells.push({ x: midX + offset, y: 0 });
        break;
      case "south":
        cells.push({ x: midX + offset, y: ROOM_HEIGHT - 1 });
        break;
      case "west":
        cells.push({ x: 0, y: midY + offset });
        break;
      case "east":
        cells.push({ x: ROOM_WIDTH - 1, y: midY + offset });
        break;
      default: {
        const exhaustiveCheck: never = side;
        throw new Error(`Unhandled side: ${String(exhaustiveCheck)}`);
      }
    }
  }
  return cells;
}

/**
 * Add a tileset starting after the ones already on the map. A blank map gives every
 * tileset firstgid 0 unless told otherwise, and a layer with two tilesets then reads
 * low ids from the last one (floor 3's walls, ids 0-44, drew as dungeon props).
 */
function requireTileset(map: Phaser.Tilemaps.Tilemap, key: string): Phaser.Tilemaps.Tileset {
  const firstGid = map.tilesets.reduce((next, tileset) => Math.max(next, tileset.firstgid + tileset.total), 0);
  const tileset = map.addTilesetImage(key, key, SOURCE_TILE_SIZE, SOURCE_TILE_SIZE, 0, 0, firstGid);
  if (tileset === null) throw new Error(`Could not add tileset ${key}`);
  return tileset;
}

function requireLayer(layer: Phaser.Tilemaps.TilemapLayer | null, name: string): Phaser.Tilemaps.TilemapLayer {
  if (layer === null) throw new Error(`Could not create layer ${name}`);
  return layer;
}

/**
 * Paint every room of a FloorPlan into one blank tilemap. Rooms sit edge to edge
 * on the plan grid, so a door gap in one room lines up with its neighbour's.
 */
export function buildFloor(scene: Phaser.Scene, plan: FloorPlan, decorRng: Rng): BuiltFloor {
  const tiles = THEME_TILES[plan.theme];
  const minGridX = Math.min(...plan.rooms.map((room) => room.gridX));
  const minGridY = Math.min(...plan.rooms.map((room) => room.gridY));
  const gridWidth = Math.max(...plan.rooms.map((room) => room.gridX)) - minGridX + 1;
  const gridHeight = Math.max(...plan.rooms.map((room) => room.gridY)) - minGridY + 1;

  const map = scene.make.tilemap({
    tileWidth: SOURCE_TILE_SIZE,
    tileHeight: SOURCE_TILE_SIZE,
    width: gridWidth * ROOM_WIDTH,
    height: gridHeight * ROOM_HEIGHT,
  });
  const floorTileset = requireTileset(map, DUNGEON_TILESETS.floor.key);
  const wallTileset = requireTileset(map, DUNGEON_TILESETS.wall.key);
  const propsTileset = requireTileset(map, DUNGEON_TILESETS.props.key);

  const floorLayer = requireLayer(map.createBlankLayer("floor", floorTileset), "floor").setScale(TILE_SCALE).setDepth(0);
  const wallLayer = requireLayer(map.createBlankLayer("walls", [wallTileset, propsTileset]), "walls")
    .setScale(TILE_SCALE)
    .setDepth(1);
  const doorLayer = requireLayer(map.createBlankLayer("doors", propsTileset), "doors").setScale(TILE_SCALE).setDepth(1);

  const floorGid = (id: number) => floorTileset.firstgid + id;
  const wallGid = (id: number) => wallTileset.firstgid + id;
  const propGid = (id: number) => propsTileset.firstgid + id;

  const roomOrigin = (room: RoomPlan): TileCell => ({
    x: (room.gridX - minGridX) * ROOM_WIDTH,
    y: (room.gridY - minGridY) * ROOM_HEIGHT,
  });

  for (const room of plan.rooms) {
    const origin = roomOrigin(room);
    const doorGaps = new Set(room.doors.flatMap((side) => doorCells(side).map((cell) => `${cell.x},${cell.y}`)));

    for (let localY = 0; localY < ROOM_HEIGHT; localY += 1) {
      for (let localX = 0; localX < ROOM_WIDTH; localX += 1) {
        const tileX = origin.x + localX;
        const tileY = origin.y + localY;
        floorLayer.putTileAt(floorGid(decorRng.pick(tiles.floor)), tileX, tileY);

        const onLeft = localX === 0;
        const onRight = localX === ROOM_WIDTH - 1;
        const onTop = localY === 0;
        const onBottom = localY === ROOM_HEIGHT - 1;
        if (!(onLeft || onRight || onTop || onBottom)) continue;
        if (doorGaps.has(`${localX},${localY}`)) continue;

        const variant = decorRng.int(0, 2);
        const piece =
          onTop && onLeft ? "topLeft"
          : onTop && onRight ? "topRight"
          : onBottom && onLeft ? "bottomLeft"
          : onBottom && onRight ? "bottomRight"
          : onTop ? "top"
          : onBottom ? "bottom"
          : onLeft ? "left"
          : "right";
        wallLayer.putTileAt(wallGid(wallTile(tiles.wallOrigin, piece, variant)), tileX, tileY);
      }
    }

    for (const obstacle of getRoomTemplate(room.templateId).obstacles) {
      for (let offsetY = 0; offsetY < obstacle.height; offsetY += 1) {
        for (let offsetX = 0; offsetX < obstacle.width; offsetX += 1) {
          wallLayer.putTileAt(propGid(tiles.obstacle), origin.x + obstacle.x + offsetX, origin.y + obstacle.y + offsetY);
        }
      }
    }
  }

  wallLayer.setCollisionByExclusion([-1]);

  const roomRect = (room: RoomPlan): WorldRect => {
    const origin = roomOrigin(room);
    return {
      x: origin.x * WORLD_TILE_SIZE,
      y: origin.y * WORLD_TILE_SIZE,
      width: ROOM_WIDTH * WORLD_TILE_SIZE,
      height: ROOM_HEIGHT * WORLD_TILE_SIZE,
    };
  };

  const setDoors = (room: RoomPlan, locked: boolean) => {
    const origin = roomOrigin(room);
    for (const side of room.doors) {
      for (const cell of doorCells(side)) {
        const tileX = origin.x + cell.x;
        const tileY = origin.y + cell.y;
        if (locked) {
          doorLayer.putTileAt(propGid(tiles.lockedDoor), tileX, tileY)?.setCollision(true);
        } else {
          doorLayer.removeTileAt(tileX, tileY);
        }
      }
    }
  };

  return {
    map,
    floorLayer,
    wallLayer,
    doorLayer,
    bounds: { x: 0, y: 0, width: map.width * WORLD_TILE_SIZE, height: map.height * WORLD_TILE_SIZE },
    roomRect,
    roomCenter(room) {
      const rect = roomRect(room);
      return new Phaser.Math.Vector2(rect.x + rect.width / 2, rect.y + rect.height / 2);
    },
    spawnPoint(room, marker) {
      const rect = roomRect(room);
      return new Phaser.Math.Vector2(
        rect.x + (marker.x + 0.5) * WORLD_TILE_SIZE,
        rect.y + (marker.y + 0.5) * WORLD_TILE_SIZE
      );
    },
    roomAt(worldX, worldY) {
      const gridX = Math.floor(worldX / (ROOM_WIDTH * WORLD_TILE_SIZE)) + minGridX;
      const gridY = Math.floor(worldY / (ROOM_HEIGHT * WORLD_TILE_SIZE)) + minGridY;
      return plan.rooms.find((room) => room.gridX === gridX && room.gridY === gridY);
    },
    isDeepInside(room, worldX, worldY) {
      const rect = roomRect(room);
      const margin = WORLD_TILE_SIZE * 1.6;
      return (
        worldX > rect.x + margin &&
        worldX < rect.x + rect.width - margin &&
        worldY > rect.y + margin &&
        worldY < rect.y + rect.height - margin
      );
    },
    lockDoors: (room) => setDoors(room, true),
    unlockDoors: (room) => setDoors(room, false),
  };
}
