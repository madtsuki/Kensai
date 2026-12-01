import * as Phaser from "phaser";
import { EventBus } from "../EventBus";
import { RunState } from "../state/RunState";
import { HUD } from "../ui/HUD";
import { TalentTreeOverlay } from "../ui/TalentTreeOverlay";
import { AbilitySlot } from "../ui/AbilitySlot";
import { ABILITIES, type AbilityId } from "../content/abilities";
import { DungeonScene } from "./DungeonScene";
import { Minimap } from "../ui/Minimap";
import { PauseOverlay } from "../ui/PauseOverlay";
import { BossHealthBar } from "../ui/BossHealthBar";
import { RevivePrompt } from "../ui/RevivePrompt";
import { TutorialGuide } from "../ui/TutorialGuide";
import { MedalToast } from "../ui/MedalToast";
import { ItemToast } from "../ui/ItemToast";
import { ItemTooltip } from "../ui/ItemTooltip";
import { MINIMAP_STYLE } from "../config/ui";
import { TouchControls } from "../ui/TouchControls";
import { isTouchDevice } from "../input/touch";
import { onSceneTeardown } from "./sceneTeardown";
import type { ArmoryData } from "./ArmoryScene";

type OpenOverlay = "none" | "pause" | "talentsBrowse" | "floorComplete" | "revive";

/** Screen-space UI on top of DungeonScene: HUD, minimap and modal overlays. */
export class UIScene extends Phaser.Scene {
  private hud: HUD | null = null;
  private minimap: Minimap | null = null;
  private talentOverlay: TalentTreeOverlay | null = null;
  private abilitySlot: AbilitySlot | null = null;
  private pauseOverlay: PauseOverlay | null = null;
  private bossBar: BossHealthBar | null = null;
  private revivePrompt: RevivePrompt | null = null;
  private tutorial: TutorialGuide | null = null;
  private medalToast: MedalToast | null = null;
  private itemToast: ItemToast | null = null;
  private itemTooltip: ItemTooltip | null = null;
  private open: OpenOverlay = "none";
  private touchControls: TouchControls | null = null;

  constructor() {
    super({ key: "UIScene" });
  }

  create() {
    onSceneTeardown(this, () => this.cleanup());
    this.open = "none";
    const width = this.scale.width;

    this.hud = new HUD(this, RunState.get());
    this.hud.create({ width });
    this.minimap = new Minimap(this, width - 24, MINIMAP_STYLE.top);
    this.bossBar = new BossHealthBar(this);
    this.tutorial = new TutorialGuide(this);
    this.medalToast = new MedalToast(this);
    this.itemToast = new ItemToast(this);
    this.itemTooltip = new ItemTooltip(this);

    this.talentOverlay = new TalentTreeOverlay(this, { onClose: () => this.closeTalents() });
    this.revivePrompt = new RevivePrompt(this, {
      onAccept: () => EventBus.emit("revive-chosen", true),
      onDecline: () => {
        this.open = "none";
        EventBus.emit("revive-chosen", false);
      },
    });
    this.pauseOverlay = new PauseOverlay(this, {
      onResume: () => this.handlePauseResume(),
      onArmory: () => this.openArmory(),
      onQuit: () => {
        this.open = "none";
      },
    });

    EventBus.on("floor-complete", this.showFloorComplete, this);
    EventBus.on("talents-opened", this.showTalents, this);
    EventBus.on("ability-changed", this.onAbilityChanged, this);
    EventBus.on("revive-offered", this.showRevive, this);
    EventBus.on("revive-ad-playing", this.showReviveWaiting, this);
    EventBus.on("revive-resolved", this.hideRevive, this);
    EventBus.on("pause-requested", this.showPauseOverlay, this);
    EventBus.on("armory-closed", this.onArmoryClosed, this);
    this.scale.on("resize", this.onResize, this);
    if (isTouchDevice()) this.touchControls = new TouchControls(this);
    else this.abilitySlot = new AbilitySlot(this);
    // The dungeon put its ability on the button before this scene listened (first floor, or a new floor).
    this.onAbilityChanged(RunState.get().getAbility());
  }

  private onAbilityChanged(ability: AbilityId | null): void {
    this.abilitySlot?.setAbility(ability);
    this.touchControls?.setAbility(ability === null ? null : ABILITIES[ability].buttonLabel);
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

  /** The Armory over the paused run (it stays paused); closing it shows the pause menu again. */
  private openArmory(): void {
    if (this.open !== "pause") return;
    const data: ArmoryData = { inRun: true };
    this.scene.launch("ArmoryScene", data);
    this.scene.bringToTop("ArmoryScene");
  }

  private onArmoryClosed(): void {
    if (this.open === "pause") this.pauseOverlay?.show();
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

  private showRevive(): void {
    this.open = "revive";
    this.revivePrompt?.show();
  }

  /** While the ad plays; closed by revive-resolved. */
  private showReviveWaiting(): void {
    this.revivePrompt?.showWaiting();
  }

  private hideRevive(): void {
    this.revivePrompt?.hide();
    if (this.open === "revive") this.open = "none";
  }

  private onResize(): void {
    this.hud?.rebuild({ width: this.scale.width });
    this.minimap?.setRight(this.scale.width - 24);
    this.touchControls?.layout();
    this.abilitySlot?.layout();
  }

  /** For tests: where a touch button is on the page, or null without touch controls. */
  touchButtonPagePosition(id: Parameters<TouchControls["buttonPagePosition"]>[0]): { readonly x: number; readonly y: number } | null {
    return this.touchControls?.buttonPagePosition(id) ?? null;
  }

  update() {
    this.hud?.update();
    // Overlays (talents, pause, revive) take taps themselves.
    this.touchControls?.setVisible(this.open === "none");
    this.abilitySlot?.setVisible(this.open === "none");
    const dungeon = this.scene.get("DungeonScene");
    const cooldown = dungeon instanceof DungeonScene ? dungeon.abilityCooldownFraction() : null;
    if (cooldown !== null) {
      this.abilitySlot?.setCooldown(cooldown);
      this.touchControls?.setAbilityCooldown(cooldown);
    }
  }

  /** Bound in create() to SHUTDOWN and to DESTROY (the game torn down without a shutdown); Phaser never calls a `shutdown()` method. */
  private cleanup(): void {
    this.scale.off("resize", this.onResize, this);
    this.touchControls?.destroy();
    this.touchControls = null;
    EventBus.removeListener("floor-complete", this.showFloorComplete);
    EventBus.removeListener("talents-opened", this.showTalents);
    EventBus.removeListener("ability-changed", this.onAbilityChanged);
    EventBus.removeListener("revive-offered", this.showRevive);
    EventBus.removeListener("revive-ad-playing", this.showReviveWaiting);
    EventBus.removeListener("revive-resolved", this.hideRevive);
    this.revivePrompt?.destroy();
    this.revivePrompt = null;
    EventBus.removeListener("pause-requested", this.showPauseOverlay);
    EventBus.removeListener("armory-closed", this.onArmoryClosed);
    if (this.scene.isActive("ArmoryScene")) this.scene.stop("ArmoryScene");
    this.hud?.destroy();
    this.minimap?.destroy();
    this.bossBar?.destroy();
    this.bossBar = null;
    this.tutorial?.destroy();
    this.tutorial = null;
    this.medalToast?.destroy();
    this.medalToast = null;
    this.itemToast?.destroy();
    this.itemToast = null;
    this.itemTooltip?.destroy();
    this.itemTooltip = null;
    this.talentOverlay?.destroy();
    this.abilitySlot?.destroy();
    this.pauseOverlay?.destroy();
    this.hud = null;
    this.minimap = null;
    this.talentOverlay = null;
    this.abilitySlot = null;
    this.pauseOverlay = null;
  }
}
