import * as Phaser from "phaser";
import { EventBus } from "../EventBus";
import { GameState } from "../state/GameState";
import { HUD } from "../ui/HUD";
import { RoundCompleteOverlay } from "../ui/RoundCompleteOverlay";
import { PauseOverlay } from "../ui/PauseOverlay";

export class UIScene extends Phaser.Scene {
  private hud: HUD | null = null;
  private roundOverlay: RoundCompleteOverlay | null = null;
  private pauseOverlay: PauseOverlay | null = null;
  private roundOverlayVisible = false;
  private pauseOverlayVisible = false;
  private onRoundContinue: (() => void) | null = null;

  constructor() {
    super({ key: "UIScene" });
  }

  init(data: { onRoundContinue?: () => void }) {
    this.onRoundContinue = data.onRoundContinue ?? null;
  }

  create() {
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.cleanup());
    this.roundOverlayVisible = false;
    this.pauseOverlayVisible = false;

    const width = this.scale.width;

    this.hud = new HUD(this, GameState.get());
    this.hud.create({ width });

    this.roundOverlay = new RoundCompleteOverlay(this, {
      onContinue: () => this.handleRoundContinue(),
    });

    this.pauseOverlay = new PauseOverlay(this, {
      onResume: () => this.handlePauseResume(),
      onQuit: () => {
        this.pauseOverlayVisible = false;
      },
    });

    EventBus.on("round-complete", this.showRoundOverlay, this);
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

  private showRoundOverlay(): void {
    if (this.roundOverlayVisible || !this.roundOverlay) return;
    this.roundOverlayVisible = true;
    this.roundOverlay.show();
  }

  private handleRoundContinue(): void {
    if (!this.roundOverlayVisible || !this.roundOverlay) return;
    this.roundOverlay.hide();
    this.roundOverlayVisible = false;
    EventBus.emit("round-continue");
    this.onRoundContinue?.();
  }

  private onResize(): void {
    if (this.hud) {
      this.hud.rebuild({ width: this.scale.width });
    }
  }

  update() {
    this.hud?.update();
  }

  /** Bound to Phaser's SHUTDOWN event in create(); Phaser never calls a `shutdown()` method. */
  private cleanup(): void {
    this.scale.off("resize", this.onResize, this);
    EventBus.removeListener("round-complete", this.showRoundOverlay);
    EventBus.removeListener("pause-requested", this.showPauseOverlay);
    this.hud?.destroy();
    this.roundOverlay?.destroy();
    this.pauseOverlay?.destroy();
    this.hud = null;
    this.roundOverlay = null;
    this.pauseOverlay = null;
  }
}
