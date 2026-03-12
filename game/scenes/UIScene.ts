import Phaser from "phaser";
import { EventBus } from "../EventBus";
import { GameState } from "../state/GameState";
import { HUD } from "../ui/HUD";
import { RoundCompleteOverlay } from "../ui/RoundCompleteOverlay";

export class UIScene extends Phaser.Scene {
  private hud: HUD | null = null;
  private roundOverlay: RoundCompleteOverlay | null = null;
  private roundOverlayVisible = false;
  private onRoundContinue: (() => void) | null = null;

  constructor() {
    super({ key: "UIScene" });
  }

  init(data: { onRoundContinue?: () => void }) {
    this.onRoundContinue = data.onRoundContinue ?? null;
  }

  create() {
    const w = this.scale.width;

    this.hud = new HUD(this, GameState.get());
    this.hud.create({ width: w });

    this.roundOverlay = new RoundCompleteOverlay(this, {
      onContinue: () => this.handleRoundContinue(),
    });

    EventBus.on("round-complete", this.showRoundOverlay, this);
    this.scale.on("resize", this.onResize, this);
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
    const w = this.scale.width;
    if (this.hud) {
      this.hud.rebuild({ width: w });
    }
  }

  update() {
    this.hud?.update();
  }

  shutdown() {
    this.scale.off("resize", this.onResize, this);
    EventBus.removeListener("round-complete", this.showRoundOverlay);
    this.hud?.destroy();
    this.roundOverlay?.destroy();
    this.hud = null;
    this.roundOverlay = null;
  }
}
