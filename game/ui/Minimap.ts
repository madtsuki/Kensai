import * as Phaser from "phaser";
import { EventBus } from "../EventBus";
import { RunState } from "../state/RunState";
import { DIRECTION_OFFSETS, type RoomPlan, type RoomType } from "../shared/dungeon/types";
import { MINIMAP_STYLE } from "../config/ui";

const ROOM_TYPE_COLORS: Readonly<Partial<Record<RoomType, number>>> = {
  boss: MINIMAP_STYLE.bossColor,
  treasure: MINIMAP_STYLE.treasureColor,
  shop: MINIMAP_STYLE.shopColor,
  elite: MINIMAP_STYLE.eliteColor,
};

/**
 * Minimap of the current floor (top-right, fixed to the screen).
 * Visited rooms are filled, rooms next to a visited room are outlined, the rest are hidden.
 */
export class Minimap {
  private readonly graphics: Phaser.GameObjects.Graphics;
  private readonly onChange = () => this.redraw();

  constructor(
    scene: Phaser.Scene,
    private right: number,
    private readonly top: number
  ) {
    this.graphics = scene.add.graphics().setScrollFactor(0).setDepth(150);
    EventBus.on("game-state-changed", this.onChange);
    this.redraw();
  }

  setRight(right: number): void {
    this.right = right;
    this.redraw();
  }

  private isKnown(room: RoomPlan, runState: RunState, plan: readonly RoomPlan[]): boolean {
    if (runState.isRoomVisited(room.id)) return true;
    return room.doors.some((side) => {
      const offset = DIRECTION_OFFSETS[side];
      const neighbour = plan.find(
        (candidate) => candidate.gridX === room.gridX + offset.x && candidate.gridY === room.gridY + offset.y
      );
      return neighbour !== undefined && runState.isRoomVisited(neighbour.id);
    });
  }

  redraw(): void {
    const runState = RunState.get();
    const plan = runState.getFloorPlan();
    const { cellWidth, cellHeight, gap } = MINIMAP_STYLE;
    const minX = Math.min(...plan.rooms.map((room) => room.gridX));
    const maxX = Math.max(...plan.rooms.map((room) => room.gridX));
    const minY = Math.min(...plan.rooms.map((room) => room.gridY));
    const maxY = Math.max(...plan.rooms.map((room) => room.gridY));
    const width = (maxX - minX + 1) * (cellWidth + gap) - gap;
    const height = (maxY - minY + 1) * (cellHeight + gap) - gap;
    const left = this.right - width;

    const graphics = this.graphics;
    graphics.clear();
    const { padding } = MINIMAP_STYLE;
    graphics.fillStyle(MINIMAP_STYLE.panelColor, MINIMAP_STYLE.panelAlpha);
    graphics.fillRect(left - padding, this.top - padding, width + padding * 2, height + padding * 2);
    for (const room of plan.rooms) {
      if (!this.isKnown(room, runState, plan.rooms)) continue;
      const x = left + (room.gridX - minX) * (cellWidth + gap);
      const y = this.top + (room.gridY - minY) * (cellHeight + gap);
      const visited = runState.isRoomVisited(room.id);
      const current = runState.getCurrentRoomId() === room.id;
      const accent = ROOM_TYPE_COLORS[room.type];

      if (visited) {
        graphics.fillStyle(current ? MINIMAP_STYLE.currentColor : MINIMAP_STYLE.visitedColor, current ? 1 : 0.85);
        graphics.fillRect(x, y, cellWidth, cellHeight);
      }
      graphics.lineStyle(1, accent ?? MINIMAP_STYLE.outlineColor, 1);
      graphics.strokeRect(x + 0.5, y + 0.5, cellWidth - 1, cellHeight - 1);
      if (accent !== undefined && !current) {
        graphics.fillStyle(accent, 1);
        graphics.fillRect(x + cellWidth / 2 - 2, y + cellHeight / 2 - 2, 4, 4);
      }
      if (visited && !runState.isRoomCleared(room.id) && !current) {
        graphics.fillStyle(MINIMAP_STYLE.dangerColor, 1);
        graphics.fillRect(x + 2, y + 2, 3, 3);
      }
    }
  }

  destroy(): void {
    EventBus.removeListener("game-state-changed", this.onChange);
    this.graphics.destroy();
  }
}
