import * as Phaser from "phaser";
import { EventBus } from "../EventBus";
import { RunState } from "../state/RunState";
import { HUD } from "../ui/HUD";
import { FloorCompleteOverlay } from "../ui/FloorCompleteOverlay";
import { Minimap } from "../ui/Minimap";
import { MINIMAP_STYLE } from "../config/ui";
import { PauseOverlay } from "../ui/PauseOverlay";

export class UIScene extends Phaser.Scene {
  private hud: HUD | null = null;
  private floorOverlay: FloorCompleteOverlay | null = null;
  private minimap: Minimap | null = null;
  private pauseOverlay: PauseOverlay | null = null;
  private floorOverlayVisible = false;
  private pauseOverlayVisible = false;

  constructor() {
    super({ key: "UIScene" });
  }

  create() {
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.cleanup());
    this.floorOverlayVisible = false;
    this.pauseOverlayVisible = false;

    const width = this.scale.width;

    this.hud = new HUD(this, RunState.get());
    this.hud.create({ width });

    this.floorOverlay = new FloorCompleteOverlay(this, {
      onContinue: () => this.handleFloorContinue(),
    });
    this.minimap = new Minimap(this, width - 24, MINIMAP_STYLE.top);

    this.pauseOverlay = new PauseOverlay(this, {
      onResume: () => this.handlePauseResume(),
      onQuit: () => {
        this.pauseOverlayVisible = false;
      },
    });

    EventBus.on("floor-complete", this.showFloorOverlay, this);
    EventBus.on("pause-requested", this.showPauseOverlay, this);
    this.scale.on("resize", this.onResize, this);
  }

  private showPauseOverlay(): void {
    if (this.pauseOverlayVisible || !this.pauseOverlay) return;
    this.pauseOverlayVisible = true;
    this.pauseOverlay.show();
  }

  private handlePauseResume(): void {
    if (!this.pauseOverlayVisible || !this.pauseOverlay) return;
    this.pauseOverlay.hide();
    this.pauseOverlayVisible = false;
    EventBus.emit("pause-resume");
  }

  private showFloorOverlay(): void {
    if (this.floorOverlayVisible || !this.floorOverlay) return;
    this.floorOverlayVisible = true;
    this.floorOverlay.show();
  }

  private handleFloorContinue(): void {
    if (!this.floorOverlayVisible || !this.floorOverlay) return;
    this.floorOverlay.hide();
    this.floorOverlayVisible = false;
    EventBus.emit("floor-continue");
  }

  private onResize(): void {
    if (this.hud) {
      this.hud.rebuild({ width: this.scale.width });
    }
    this.minimap?.setRight(this.scale.width - 24);
  }

  update() {
    this.hud?.update();
  }

  /** Bound to Phaser's SHUTDOWN event in create(); Phaser never calls a `shutdown()` method. */
  private cleanup(): void {
    this.scale.off("resize", this.onResize, this);
    EventBus.removeListener("floor-complete", this.showFloorOverlay);
    EventBus.removeListener("pause-requested", this.showPauseOverlay);
    this.hud?.destroy();
    this.floorOverlay?.destroy();
    this.minimap?.destroy();
    this.pauseOverlay?.destroy();
    this.hud = null;
    this.floorOverlay = null;
    this.minimap = null;
    this.pauseOverlay = null;
  }
}
