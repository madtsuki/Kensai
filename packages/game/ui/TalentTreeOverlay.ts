import type * as Phaser from "phaser";
import { RunState } from "../state/RunState";
import { getAudioManager } from "../services/AudioManager";
import { HUD_ACCENT_COLOR, HUD_FONT_FAMILY, HUD_LABEL_COLOR, HUD_VALUE_COLOR, LOOT_STYLE, NEON } from "../config/ui";
import { RARITIES } from "../content/augments";
import { itemName } from "../shared/loot/items";
import { getTalentValue, isTalentUnlocked, type TalentNode } from "../content/talents";
import { OverlayKit } from "./OverlayKit";
import { formatMedalSummary } from "../shared/medals";

export type TalentOverlayMode =
  | { readonly kind: "browse" }
  | { readonly kind: "floorComplete"; readonly floor: number };

export interface TalentTreeOverlayCallbacks {
  onClose: () => void;
}

const NODE_WIDTH = 150;
const NODE_HEIGHT = 64;
const COLUMN_GAP = 22;
const ROW_GAP = 26;

function formatValue(node: TalentNode, rank: number): string {
  const value = getTalentValue(node, Math.max(1, rank));
  if (node.kind === "percent" || node.stat.endsWith("Chance") || node.stat === "armor") {
    return `${value > 0 ? "+" : ""}${Math.round(value * 100)}%`;
  }
  return `${value > 0 ? "+" : ""}${value}`;
}

/** Talent tree: tiers as rows, prerequisites unlock the next tier. Also the floor-complete screen. */
export class TalentTreeOverlay {
  private readonly kit: OverlayKit;
  private mode: TalentOverlayMode = { kind: "browse" };

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly callbacks: TalentTreeOverlayCallbacks
  ) {
    this.kit = new OverlayKit(scene, 220);
  }

  show(mode: TalentOverlayMode): void {
    this.mode = mode;
    this.render();
    if (mode.kind === "floorComplete") getAudioManager(this.scene)?.playSfx("roundComplete");
  }

  private render(): void {
    this.kit.clear();
    const runState = RunState.get();
    const tree = runState.getTalentTree();
    const ranks = runState.getTalentRanks();
    const width = NODE_WIDTH * 3 + COLUMN_GAP * 2 + 80;
    const height = NODE_HEIGHT * 3 + ROW_GAP * 2 + 200;
    const { left, top } = this.kit.card(width, height, this.mode.kind === "floorComplete" ? NEON.gold : NEON.teal);
    const centerX = left + width / 2;

    const heading = this.mode.kind === "floorComplete" ? `FLOOR ${this.mode.floor} CLEARED` : tree.name.toUpperCase();
    this.kit.heading(centerX, top + 30, heading, this.mode.kind === "floorComplete" ? NEON.text.gold : HUD_ACCENT_COLOR);
    this.kit.label(
      centerX,
      top + 56,
      `Level ${runState.getLevel()}  ·  ${runState.getTalentPoints()} talent point${runState.getTalentPoints() === 1 ? "" : "s"}`,
      "14px",
      HUD_VALUE_COLOR
    );
    if (this.mode.kind === "floorComplete") {
      const medals = formatMedalSummary(runState.getFloorMedals());
      if (medals !== "") this.kit.label(centerX, top + 78, medals, "10px", HUD_LABEL_COLOR);
    }

    const gridTop = top + 100;
    for (const tier of [1, 2, 3] as const) {
      const nodes = tree.nodes.filter((node) => node.tier === tier);
      const rowWidth = nodes.length * NODE_WIDTH + (nodes.length - 1) * COLUMN_GAP;
      nodes.forEach((node, index) => {
        const x = centerX - rowWidth / 2 + index * (NODE_WIDTH + COLUMN_GAP) + NODE_WIDTH / 2;
        const y = gridTop + (tier - 1) * (NODE_HEIGHT + ROW_GAP) + NODE_HEIGHT / 2;
        this.renderNode(node, x, y, ranks.get(node.id) ?? 0, isTalentUnlocked(node, ranks), runState.canSpendTalent(node.id));
      });
    }

    if (this.mode.kind === "floorComplete") this.renderBankedLoot(runState, this.mode.floor, centerX, top + height - 70);

    const closeLabel = this.mode.kind === "floorComplete" ? "DESCEND  →" : "CLOSE";
    const closeColor = this.mode.kind === "floorComplete" ? NEON.text.green : NEON.text.amber;
    this.kit.button(centerX, top + height - 34, 200, closeLabel, true, () => this.callbacks.onClose(), closeColor);
  }

  /** The floor's banked drops (from the boss-clear checkpoint), colored by the best rarity. */
  private renderBankedLoot(runState: RunState, floor: number, x: number, y: number): void {
    const banked = runState.getBankedFloors().find((entry) => entry.floor === floor);
    if (banked === undefined || banked.drops.length === 0) return;
    const best = banked.drops.reduce((top, drop) => (RARITIES.indexOf(drop.rarity) > RARITIES.indexOf(top.rarity) ? drop : top));
    const names = banked.drops.map((drop) => itemName(drop)).join(", ");
    this.kit.label(x, y, `Loot banked: ${names}`, "11px", LOOT_STYLE.rarityTextColors[best.rarity]);
  }

  private renderNode(node: TalentNode, x: number, y: number, rank: number, unlocked: boolean, canSpend: boolean): void {
    // Spendable nodes glow teal with corner ticks, ranked nodes keep a soft teal frame, locked nodes fade.
    const frame = this.kit.panel(x, y, NODE_WIDTH, NODE_HEIGHT, canSpend || rank > 0 ? NEON.teal : undefined, canSpend);
    if (!unlocked) frame.setAlpha(0.55);
    const background = this.kit.add(this.scene.add.rectangle(x, y, NODE_WIDTH, NODE_HEIGHT, 0x000000, 0));
    const nameColor = unlocked ? HUD_ACCENT_COLOR : HUD_LABEL_COLOR;
    this.kit.add(
      this.scene.add.text(x - NODE_WIDTH / 2 + 8, y - 22, node.name, { fontSize: "11px", color: nameColor, fontFamily: HUD_FONT_FAMILY })
    );
    this.kit.add(
      this.scene.add.text(x - NODE_WIDTH / 2 + 8, y - 6, `${node.description} ${formatValue(node, rank + (canSpend ? 1 : 0))}`, {
        fontSize: "9px",
        color: HUD_LABEL_COLOR,
        fontFamily: HUD_FONT_FAMILY,
        wordWrap: { width: NODE_WIDTH - 16 },
      })
    );
    for (let index = 0; index < node.maxRanks; index += 1) {
      const filled = index < rank;
      this.kit.add(
        this.scene.add
          .circle(x - NODE_WIDTH / 2 + 12 + index * 12, y + 20, 4, filled ? NEON.teal : NEON.panelBottom)
          .setStrokeStyle(1, filled ? NEON.teal : NEON.divider)
      );
    }
    if (!unlocked) {
      this.kit.add(
        this.scene.add.text(x + NODE_WIDTH / 2 - 8, y + 14, "locked", { fontSize: "8px", color: HUD_LABEL_COLOR, fontFamily: HUD_FONT_FAMILY }).setOrigin(1, 0)
      );
    }
    if (canSpend) {
      background.setInteractive({ useHandCursor: true });
      background.on("pointerdown", () => {
        if (RunState.get().spendTalentPoint(node.id)) {
          getAudioManager(this.scene)?.playSfx("talentRankUp");
          this.render();
        }
      });
      this.kit.add(
        this.scene.add
          .text(x + NODE_WIDTH / 2 - 10, y - 24, "+", { fontSize: "16px", color: HUD_ACCENT_COLOR, fontFamily: HUD_FONT_FAMILY, fontStyle: "bold" })
          .setOrigin(1, 0)
      );
    }
  }

  hide(): void {
    this.kit.clear();
  }

  destroy(): void {
    this.kit.clear();
  }
}
