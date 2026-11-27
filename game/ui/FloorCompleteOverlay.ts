import * as Phaser from "phaser";
import { RunState } from "../state/RunState";
import { getAudioManager } from "../services/AudioManager";
import {
  HUD_ACCENT_COLOR,
  HUD_FONT_FAMILY,
  HUD_LABEL_COLOR,
  HUD_VALUE_COLOR,
} from "../config/ui";
import { TALENT_IDS, getTalentDefinition } from "../content/talents";

export interface FloorCompleteOverlayCallbacks {
  onContinue: () => void;
}

export class FloorCompleteOverlay {
  private scene: Phaser.Scene;
  private callbacks: FloorCompleteOverlayCallbacks;
  private objects: Phaser.GameObjects.GameObject[] = [];

  constructor(
    scene: Phaser.Scene,
    callbacks: FloorCompleteOverlayCallbacks
  ) {
    this.scene = scene;
    this.callbacks = callbacks;
  }

  show(): void {
    this.hide();

    getAudioManager(this.scene)?.playSfx("roundComplete");

    const gameState = RunState.get();
    // Use scale for fixed screen coordinates (UIScene has no camera scroll)
    const cx = this.scene.scale.width / 2;
    const cy = this.scene.scale.height / 2;

    const durationMs = gameState.getFloorDurationMs();
    const minutes = Math.floor(durationMs / 60000);
    const seconds = Math.floor((durationMs % 60000) / 1000);
    const timeStr = `${minutes}:${seconds.toString().padStart(2, "0")}`;

    const floor = gameState.getFloor();
    const kills = gameState.getFloorKills();
    const score = gameState.getScore();

    const overlayWidth = 440;
    const overlayHeight = 480;
    const halfH = overlayHeight / 2;

    const add = <T extends Phaser.GameObjects.GameObject>(obj: T): T => {
      if ("setScrollFactor" in obj && typeof obj.setScrollFactor === "function") {
        Reflect.apply(obj.setScrollFactor, obj, [0]);
      }
      if ("setDepth" in obj && typeof obj.setDepth === "function") {
        Reflect.apply(obj.setDepth, obj, [200]);
      }
      this.objects.push(obj);
      return obj;
    };

    const canContinue =
      gameState.getTalentPoints() === 0 ||
      TALENT_IDS.every((id) => gameState.getTalentRank(id) >= getTalentDefinition(id).maxRanks);

    const w = this.scene.scale.width;
    const h = this.scene.scale.height;

    // Full-screen dim (cover viewport)
    add(
      this.scene.add
        .rectangle(cx, cy, w + 100, h + 100, 0x000000, 0.72)
        .setInteractive({ useHandCursor: false })
    );

    // Card shadow
    add(this.scene.add.rectangle(cx + 4, cy + 6, overlayWidth, overlayHeight, 0x000000, 0.5));

    // Card body
    add(
      this.scene.add
        .rectangle(cx, cy, overlayWidth, overlayHeight, 0x0d0d18, 1)
        .setStrokeStyle(1, 0x2a2a3e)
    );

    // Top accent bar
    add(this.scene.add.rectangle(cx, cy - halfH, overlayWidth, 3, 0x00d4aa, 1));

    // "ROUND N" label
    add(
      this.scene.add
        .text(cx, cy - halfH + 36, `FLOOR ${floor} CLEARED`, {
          fontSize: "11px",
          color: HUD_ACCENT_COLOR,
          fontFamily: HUD_FONT_FAMILY,
          letterSpacing: 4,
        })
        .setOrigin(0.5, 0.5)
    );

    // "COMPLETE" heading
    add(
      this.scene.add
        .text(cx, cy - halfH + 62, "COMPLETE", {
          fontSize: "32px",
          color: "#ffffff",
          fontFamily: HUD_FONT_FAMILY,
          fontStyle: "bold",
        })
        .setOrigin(0.5, 0.5)
    );

    // Divider
    add(this.scene.add.rectangle(cx, cy - halfH + 92, overlayWidth - 60, 1, 0x2a2a3e, 1));

    // Stat cards
    const statY = cy - 70;
    const statSpacing = 130;
    const statDefs: { label: string; value: string; color: string }[] = [
      { label: "KILLS", value: String(kills), color: HUD_VALUE_COLOR },
      { label: "TIME",  value: timeStr,       color: HUD_VALUE_COLOR },
      { label: "SCORE", value: String(score),  color: HUD_ACCENT_COLOR },
    ];

    statDefs.forEach(({ label, value, color }, i) => {
      const x = cx + (i - 1) * statSpacing;
      add(
        this.scene.add
          .rectangle(x, statY, statSpacing - 12, 68, 0x13131f, 1)
          .setStrokeStyle(1, 0x1e1e30)
      );
      add(
        this.scene.add
          .text(x, statY - 18, label, {
            fontSize: "9px",
            color: HUD_LABEL_COLOR,
            fontFamily: HUD_FONT_FAMILY,
            letterSpacing: 2,
          })
          .setOrigin(0.5, 0.5)
      );
      add(
        this.scene.add
          .text(x, statY + 12, value, {
            fontSize: "26px",
            color,
            fontFamily: HUD_FONT_FAMILY,
            fontStyle: "bold",
          })
          .setOrigin(0.5, 0.5)
      );
    });

    // Talent selection section
    const talentSectionY = cy + 20;
    const talentCardW = 100;
    const talentCardH = 88;
    const talentGap = 12;
    const talentStartX = cx - (talentCardW * 2 + talentGap) / 2 + talentCardW / 2 + talentGap / 2;
    const talentStartY = talentSectionY;

    add(
      this.scene.add
        .text(cx, talentSectionY - 52, "CHOOSE TALENT", {
          fontSize: "9px",
          color: HUD_LABEL_COLOR,
          fontFamily: HUD_FONT_FAMILY,
          letterSpacing: 2,
        })
        .setOrigin(0.5, 0.5)
    );

    TALENT_IDS.forEach((talentId, i) => {
      const col = i % 2;
      const row = Math.floor(i / 2);
      const cardX = talentStartX + col * (talentCardW + talentGap);
      const cardY = talentStartY + row * (talentCardH + talentGap);

      const def = getTalentDefinition(talentId);
      const rank = gameState.getTalentRank(talentId);
      const canSpend =
        gameState.getTalentPoints() > 0 && rank < def.maxRanks;

      const cardBg = add(
        this.scene.add
          .rectangle(cardX, cardY, talentCardW, talentCardH, 0x13131f, 1)
          .setStrokeStyle(1, canSpend ? 0x00d4aa : 0x1e1e30)
          .setInteractive({ useHandCursor: canSpend })
      );

      add(
        this.scene.add
          .text(cardX, cardY - 28, def.name, {
            fontSize: "9px",
            color: HUD_ACCENT_COLOR,
            fontFamily: HUD_FONT_FAMILY,
            align: "center",
          })
          .setOrigin(0.5, 0.5)
      );

      add(
        this.scene.add
          .text(cardX, cardY - 8, def.description, {
            fontSize: "8px",
            color: HUD_LABEL_COLOR,
            fontFamily: HUD_FONT_FAMILY,
            align: "center",
            wordWrap: { width: talentCardW - 8 },
          })
          .setOrigin(0.5, 0.5)
      );

      // Rank circles
      const rankRadius = 4;
      const rankGap = 6;
      for (let r = 0; r < def.maxRanks; r++) {
        const rx = cardX + (r - 1) * rankGap;
        const filled = r < rank;
        add(
          this.scene.add
            .circle(rx, cardY + 18, rankRadius, filled ? 0x00d4aa : 0x2a2a3e)
            .setStrokeStyle(1, filled ? 0x00d4aa : 0x1e1e30)
        );
      }

      if (canSpend) {
        const plusText = add(
          this.scene.add
            .text(cardX, cardY + 38, "+", {
              fontSize: "18px",
              color: HUD_ACCENT_COLOR,
              fontFamily: HUD_FONT_FAMILY,
              fontStyle: "bold",
            })
            .setOrigin(0.5, 0.5)
            .setInteractive({ useHandCursor: true })
        );

        const onSpend = () => {
          if (gameState.spendTalentPoint(talentId)) {
            this.show();
          }
        };

        cardBg.on("pointerdown", onSpend);
        plusText.on("pointerdown", onSpend);
      }
    });

    // Continue button
    const btnWidth = 200;
    const btnHeight = 42;
    const btnY = cy + halfH - 40;

    const btnAlpha = canContinue ? 0.15 : 0.06;
    const labelColor = canContinue ? HUD_ACCENT_COLOR : HUD_LABEL_COLOR;

    const btnBg = add(
      this.scene.add
        .rectangle(cx, btnY, btnWidth, btnHeight, 0x00d4aa, btnAlpha)
        .setStrokeStyle(1, 0x00d4aa)
    );
    if (canContinue) {
      btnBg.setInteractive({ useHandCursor: true });
      btnBg.on("pointerdown", () => this.callbacks.onContinue());
      btnBg.on("pointerover", () => btnBg.setFillStyle(0x00d4aa, 0.28));
      btnBg.on("pointerout", () => btnBg.setFillStyle(0x00d4aa, btnAlpha));
    }

    const btnLabel = add(
      this.scene.add
        .text(cx, btnY, "NEXT ROUND  →", {
          fontSize: "13px",
          color: labelColor,
          fontFamily: HUD_FONT_FAMILY,
          fontStyle: "bold",
          letterSpacing: 2,
        })
        .setOrigin(0.5, 0.5)
    );
    if (canContinue) {
      btnLabel.setInteractive({ useHandCursor: true });
      btnLabel.on("pointerdown", () => this.callbacks.onContinue());
    }
  }

  hide(): void {
    this.objects.forEach((obj) => obj.destroy());
    this.objects = [];
  }

  destroy(): void {
    this.hide();
  }
}
