import * as Phaser from "phaser";
import { EventBus } from "../EventBus";
import { RunState } from "../state/RunState";
import { HUD } from "../ui/HUD";
import { TalentTreeOverlay } from "../ui/TalentTreeOverlay";
import { DraftOverlay } from "../ui/DraftOverlay";
import { Minimap } from "../ui/Minimap";
import { PauseOverlay } from "../ui/PauseOverlay";
import { BossHealthBar } from "../ui/BossHealthBar";
import { MINIMAP_STYLE } from "../config/ui";

type OpenOverlay = "none" | "pause" | "talentsBrowse" | "floorComplete" | "draft";

/** Screen-space UI on top of DungeonScene: HUD, minimap and modal overlays. */
export class UIScene extends Phaser.Scene {
  private hud: HUD | null = null;
  private minimap: Minimap | null = null;
  private talentOverlay: TalentTreeOverlay | null = null;
  private draftOverlay: DraftOverlay | null = null;
  private pauseOverlay: PauseOverlay | null = null;
  private bossBar: BossHealthBar | null = null;
  private open: OpenOverlay = "none";

  constructor() {
    super({ key: "UIScene" });
  }

  create() {
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.cleanup());
    this.open = "none";
    const width = this.scale.width;

    this.hud = new HUD(this, RunState.get());
    this.hud.create({ width });
    this.minimap = new Minimap(this, width - 24, MINIMAP_STYLE.top);
    this.bossBar = new BossHealthBar(this);

    this.talentOverlay = new TalentTreeOverlay(this, { onClose: () => this.closeTalents() });
    this.draftOverlay = new DraftOverlay(this, { onPick: (augmentId) => this.pickDraft(augmentId) });
    this.pauseOverlay = new PauseOverlay(this, {
      onResume: () => this.handlePauseResume(),
      onQuit: () => {
        this.open = "none";
      },
    });

    EventBus.on("floor-complete", this.showFloorComplete, this);
    EventBus.on("talents-opened", this.showTalents, this);
    EventBus.on("draft-offered", this.showDraft, this);
    EventBus.on("pause-requested", this.showPauseOverlay, this);
    this.scale.on("resize", this.onResize, this);
  }

  private showPauseOverlay(): void {
    if (this.open !== "none" || !this.pauseOverlay) return;
    this.open = "pause";
    this.pauseOverlay.show();
  }

  private handlePauseResume(): void {
    if (this.open !== "pause" || !this.pauseOverlay) return;
    this.pauseOverlay.hide();
    this.open = "none";
    EventBus.emit("pause-resume");
  }

  private showFloorComplete(): void {
    if (!this.talentOverlay) return;
    this.open = "floorComplete";
    this.talentOverlay.show({ kind: "floorComplete", floor: RunState.get().getFloor() });
  }

  private showTalents(): void {
    if (this.open !== "none" || !this.talentOverlay) {
      // Already showing something modal: tell the game nothing opened.
      EventBus.emit("talents-closed");
      return;
    }
    this.open = "talentsBrowse";
    this.talentOverlay.show({ kind: "browse" });
  }

  private closeTalents(): void {
    if (!this.talentOverlay) return;
    const wasFloorComplete = this.open === "floorComplete";
    this.talentOverlay.hide();
    this.open = "none";
    EventBus.emit(wasFloorComplete ? "floor-continue" : "talents-closed");
  }

  private showDraft(augmentIds: readonly string[], title: string): void {
    if (!this.draftOverlay) return;
    this.open = "draft";
    this.draftOverlay.show(augmentIds, title);
  }

  private pickDraft(augmentId: string | null): void {
    if (this.open !== "draft" || !this.draftOverlay) return;
    this.draftOverlay.hide();
    this.open = "none";
    EventBus.emit("draft-picked", augmentId);
  }

  private onResize(): void {
    this.hud?.rebuild({ width: this.scale.width });
    this.minimap?.setRight(this.scale.width - 24);
  }

  update() {
    this.hud?.update();
  }

  /** Bound to Phaser's SHUTDOWN event in create(); Phaser never calls a `shutdown()` method. */
  private cleanup(): void {
    this.scale.off("resize", this.onResize, this);
    EventBus.removeListener("floor-complete", this.showFloorComplete);
    EventBus.removeListener("talents-opened", this.showTalents);
    EventBus.removeListener("draft-offered", this.showDraft);
    EventBus.removeListener("pause-requested", this.showPauseOverlay);
    this.hud?.destroy();
    this.minimap?.destroy();
    this.bossBar?.destroy();
    this.bossBar = null;
    this.talentOverlay?.destroy();
    this.draftOverlay?.destroy();
    this.pauseOverlay?.destroy();
    this.hud = null;
    this.minimap = null;
    this.talentOverlay = null;
    this.draftOverlay = null;
    this.pauseOverlay = null;
  }
}
