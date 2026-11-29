import type * as Phaser from "phaser";
import { RunState } from "../state/RunState";
import { getAudioManager } from "../services/AudioManager";
import { HUD_ACCENT_COLOR, HUD_FONT_FAMILY, HUD_LABEL_COLOR, HUD_VALUE_COLOR, LOOT_STYLE, NEON, TALENT_TREE_STYLE } from "../config/ui";
import { RARITIES } from "../content/augments";
import { itemName } from "../shared/loot/items";
import {
  formatTalentRanks,
  formatTalentValue,
  getTalentNode,
  getTalentTree,
  isTalentUnlocked,
  TALENT_GRID_COLUMNS,
  talentIconKey,
  talentPointsSpent,
  type TalentNode,
  type TalentTree,
} from "../content/talents";
import { OverlayKit } from "./OverlayKit";
import { colorToHex, drawCorners, glowText } from "./neon";
import { formatMedalSummary } from "../shared/medals";

export type TalentOverlayMode =
  | { readonly kind: "browse" }
  | { readonly kind: "floorComplete"; readonly floor: number }
  /** Read-only look at a hero's tree outside a run (hero select). */
  | { readonly kind: "preview"; readonly treeId: string; readonly heroName: string };

export interface TalentTreeOverlayCallbacks {
  onClose: () => void;
}

/** The tree plus what the player can do with it: the run's ranks, or nothing in a preview. */
interface TreeView {
  readonly tree: TalentTree;
  readonly ranks: ReadonlyMap<string, number>;
  readonly points: number;
  readonly canSpend: (id: string) => boolean;
}

/** How a talent slot looks: locked (prerequisite missing), idle (open, no points), learnable, ranked, maxed. */
type SlotState = "locked" | "idle" | "learnable" | "ranked" | "maxed";

const NO_RANKS: ReadonlyMap<string, number> = new Map();
const STYLE = TALENT_TREE_STYLE;
const GRID_WIDTH = TALENT_GRID_COLUMNS * STYLE.slotSize + (TALENT_GRID_COLUMNS - 1) * STYLE.columnGap;
const GRID_HEIGHT = 3 * STYLE.slotSize + 2 * STYLE.rowGap;
const TREE_HEADER = 26;
const TREE_WIDTH = STYLE.tierGutter + GRID_WIDTH + STYLE.treePadding * 2;
const TREE_HEIGHT = GRID_HEIGHT + STYLE.treePadding * 2 + TREE_HEADER;
const GUTTER = 24;
const CARD_WIDTH = TREE_WIDTH + STYLE.detailWidth + GUTTER * 3;
const HEADER_HEIGHT = 86;

function viewFor(mode: TalentOverlayMode): TreeView {
  if (mode.kind === "preview") return { tree: getTalentTree(mode.treeId), ranks: NO_RANKS, points: 0, canSpend: () => false };
  const runState = RunState.get();
  return {
    tree: runState.getTalentTree(),
    ranks: runState.getTalentRanks(),
    points: runState.getTalentPoints(),
    canSpend: (id) => runState.canSpendTalent(id),
  };
}

function slotState(node: TalentNode, view: TreeView): SlotState {
  const rank = view.ranks.get(node.id) ?? 0;
  if (rank >= node.maxRanks) return "maxed";
  if (view.canSpend(node.id)) return "learnable";
  if (rank > 0) return "ranked";
  return isTalentUnlocked(node, view.ranks) ? "idle" : "locked";
}

function slotColor(state: SlotState): number {
  switch (state) {
    case "maxed":
      return STYLE.maxedColor;
    case "learnable":
    case "ranked":
    case "idle":
      return STYLE.litColor;
    case "locked":
      return STYLE.lockedColor;
    default: {
      const exhaustiveCheck: never = state;
      throw new Error(`Unhandled slot state: ${String(exhaustiveCheck)}`);
    }
  }
}

/**
 * Talent tree in the style of classic RPG talent panes: icon slots on a grid,
 * tiers as rows, arrows from each prerequisite (lit once it has a rank) and a
 * rank badge per slot. The detail panel on the right explains the hovered talent.
 * Also the floor-complete screen, and a read-only preview from hero select.
 */
export class TalentTreeOverlay {
  private readonly kit: OverlayKit;
  private readonly detailKit: OverlayKit;
  private mode: TalentOverlayMode = { kind: "browse" };
  private hoveredId: string | null = null;
  private detailLeft = 0;
  private detailTop = 0;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly callbacks: TalentTreeOverlayCallbacks
  ) {
    this.kit = new OverlayKit(scene, 220);
    this.detailKit = new OverlayKit(scene, 221);
  }

  show(mode: TalentOverlayMode): void {
    this.mode = mode;
    this.hoveredId = null;
    this.render();
    if (mode.kind === "floorComplete") getAudioManager(this.scene)?.playSfx("roundComplete");
  }

  private render(): void {
    this.kit.clear();
    this.detailKit.clear();
    const mode = this.mode;
    const view = viewFor(mode);
    const footerHeight = mode.kind === "floorComplete" ? 116 : 70;
    const height = HEADER_HEIGHT + TREE_HEIGHT + footerHeight;
    const accent = mode.kind === "floorComplete" ? NEON.gold : NEON.teal;
    const { left, top } = this.kit.card(CARD_WIDTH, height, accent);
    const centerX = left + CARD_WIDTH / 2;

    const heading = mode.kind === "floorComplete" ? `FLOOR ${mode.floor} CLEARED` : view.tree.name;
    this.kit.heading(centerX, top + 30, heading, mode.kind === "floorComplete" ? NEON.text.gold : HUD_ACCENT_COLOR, "16px");
    this.kit.label(centerX, top + 58, this.subtitle(view), "13px", HUD_VALUE_COLOR);

    const treeLeft = left + GUTTER;
    const treeTop = top + HEADER_HEIGHT;
    this.renderTree(view, treeLeft, treeTop);
    this.detailLeft = treeLeft + TREE_WIDTH + GUTTER;
    this.detailTop = treeTop;
    this.renderDetail(view);

    if (mode.kind === "floorComplete") {
      const runState = RunState.get();
      const medals = formatMedalSummary(runState.getFloorMedals());
      if (medals !== "") this.kit.label(centerX, top + height - 96, medals, "10px", HUD_LABEL_COLOR);
      this.renderBankedLoot(runState, mode.floor, centerX, top + height - 74);
    }

    const closeLabel = mode.kind === "floorComplete" ? "DESCEND  →" : "CLOSE";
    const closeColor = mode.kind === "floorComplete" ? NEON.text.green : NEON.text.amber;
    this.kit.button(centerX, top + height - 34, 200, closeLabel, true, () => this.callbacks.onClose(), closeColor);
  }

  private subtitle(view: TreeView): string {
    if (this.mode.kind === "preview") return `${this.mode.heroName}  ·  talents reset every run`;
    const points = view.points;
    const pointsText = `${points} talent point${points === 1 ? "" : "s"} to spend`;
    if (this.mode.kind === "floorComplete") return `${view.tree.name}  ·  Level ${RunState.get().getLevel()}  ·  ${pointsText}`;
    return `Level ${RunState.get().getLevel()}  ·  ${pointsText}`;
  }

  private renderTree(view: TreeView, treeLeft: number, treeTop: number): void {
    const { tree } = view;
    this.kit.panel(treeLeft + TREE_WIDTH / 2, treeTop + TREE_HEIGHT / 2, TREE_WIDTH, TREE_HEIGHT);
    const headerY = treeTop + STYLE.treePadding;
    // The card heading already names the tree, except on the floor-complete screen.
    const header = this.mode.kind === "floorComplete" ? tree.name.toUpperCase() : "TALENT TREE";
    this.kit.add(
      this.scene.add
        .text(treeLeft + STYLE.treePadding, headerY, header, { fontSize: "10px", color: NEON.text.label, fontFamily: HUD_FONT_FAMILY, fontStyle: "bold" })
        .setOrigin(0, 0.5)
        .setLetterSpacing(3)
    );
    this.kit.add(
      this.scene.add
        .text(treeLeft + TREE_WIDTH - STYLE.treePadding, headerY, `${talentPointsSpent(view.ranks)} POINTS SPENT`, { fontSize: "10px", color: HUD_LABEL_COLOR, fontFamily: HUD_FONT_FAMILY })
        .setOrigin(1, 0.5)
        .setLetterSpacing(2)
    );

    // Trees that use fewer columns sit centered on the grid.
    const usedColumns = Math.max(...tree.nodes.map((node) => node.column)) + 1;
    const columnOffset = ((TALENT_GRID_COLUMNS - usedColumns) * (STYLE.slotSize + STYLE.columnGap)) / 2;
    const gridLeft = treeLeft + STYLE.treePadding + STYLE.tierGutter + columnOffset;
    const gridTop = headerY + TREE_HEADER;
    const slotCenter = (node: TalentNode): { readonly x: number; readonly y: number } => ({
      x: gridLeft + node.column * (STYLE.slotSize + STYLE.columnGap) + STYLE.slotSize / 2,
      y: gridTop + (node.tier - 1) * (STYLE.slotSize + STYLE.rowGap) + STYLE.slotSize / 2,
    });

    const guides = this.kit.add(this.scene.add.graphics());
    STYLE.tierNumerals.forEach((numeral, index) => {
      const rowY = gridTop + index * (STYLE.slotSize + STYLE.rowGap) + STYLE.slotSize / 2;
      this.kit.add(glowText(this.scene, treeLeft + STYLE.treePadding + STYLE.tierGutter / 2 - 6, rowY, numeral, { size: "14px", color: NEON.text.faint, glow: 0 }));
      if (index > 0) {
        const lineY = rowY - (STYLE.slotSize + STYLE.rowGap) / 2;
        guides.lineStyle(1, NEON.divider, 0.45).lineBetween(treeLeft + STYLE.treePadding, lineY, treeLeft + TREE_WIDTH - STYLE.treePadding, lineY);
      }
    });

    this.renderArrows(view, slotCenter);
    for (const node of tree.nodes) {
      const center = slotCenter(node);
      this.renderSlot(view, node, center.x, center.y);
    }
  }

  /** Arrows from each prerequisite down to the talent it opens; lit ones are drawn last so they sit on top. */
  private renderArrows(view: TreeView, slotCenter: (node: TalentNode) => { readonly x: number; readonly y: number }): void {
    const graphics = this.kit.add(this.scene.add.graphics());
    const links = view.tree.nodes.flatMap((node) =>
      node.requires.flatMap((requirement) => {
        const required = getTalentNode(view.tree, requirement);
        return required === undefined ? [] : [{ from: required, to: node, lit: (view.ranks.get(requirement) ?? 0) > 0 }];
      })
    );
    links.sort((first, second) => Number(first.lit) - Number(second.lit));
    for (const link of links) {
      const color = link.lit ? STYLE.arrowLitColor : STYLE.arrowIdleColor;
      const start = slotCenter(link.from);
      const end = slotCenter(link.to);
      const startY = start.y + STYLE.slotSize / 2 + 2;
      const endY = end.y - STYLE.slotSize / 2 - 2;
      graphics.lineStyle(STYLE.arrowWidth, color, link.lit ? 1 : 0.9);
      if (start.x === end.x) {
        graphics.lineBetween(start.x, startY, end.x, endY - 6);
      } else {
        // Elbow: down to the middle of the gap, across, then down into the talent.
        const elbowY = startY + (endY - startY) / 2;
        graphics.lineBetween(start.x, startY, start.x, elbowY);
        graphics.lineBetween(start.x, elbowY, end.x, elbowY);
        graphics.lineBetween(end.x, elbowY, end.x, endY - 6);
      }
      graphics.fillStyle(color, 1).fillTriangle(end.x - 6, endY - 8, end.x + 6, endY - 8, end.x, endY);
      if (link.lit) {
        graphics.lineStyle(STYLE.arrowWidth + 6, color, 0.12);
        graphics.lineBetween(end.x, endY - 14, end.x, endY - 8);
      }
    }
  }

  private renderSlot(view: TreeView, node: TalentNode, x: number, y: number): void {
    const state = slotState(node, view);
    const rank = view.ranks.get(node.id) ?? 0;
    const size = STYLE.slotSize;
    const color = slotColor(state);
    const frame = this.kit.add(this.scene.add.graphics({ x, y }));
    const draw = (hovered: boolean): void => {
      frame.clear();
      if (state === "learnable" || hovered) {
        frame.fillStyle(color, hovered ? 0.22 : 0.14).fillRect(-size / 2 - 5, -size / 2 - 5, size + 10, size + 10);
      }
      frame.fillStyle(STYLE.slotFill, 1).fillRect(-size / 2, -size / 2, size, size);
      if (state !== "locked" && state !== "idle") frame.fillStyle(color, 0.1).fillRect(-size / 2, -size / 2, size, size);
      const frameAlpha = state === "locked" ? 1 : state === "idle" ? 0.45 : 0.95;
      frame.lineStyle(2, color, hovered ? 1 : frameAlpha).strokeRect(-size / 2, -size / 2, size, size);
      if (state === "learnable" || state === "maxed" || hovered) drawCorners(frame, size + 10, size + 10, color, 8);
    };
    draw(false);

    const icon = this.kit.add(this.scene.add.image(x, y, talentIconKey(node.icon)).setScale(STYLE.iconScale));
    if (state === "locked") icon.setAlpha(STYLE.lockedIconAlpha).setTint(STYLE.lockedIconTint);
    else if (state === "idle") icon.setAlpha(STYLE.idleIconAlpha);

    // Rank badge on the bottom-right corner.
    const badgeX = x + size / 2 - STYLE.badgeWidth / 2 + 6;
    const badgeY = y + size / 2 - STYLE.badgeHeight / 2 + 6;
    const badge = this.kit.add(this.scene.add.graphics({ x: badgeX, y: badgeY }));
    badge.fillStyle(STYLE.slotFill, 1).fillRect(-STYLE.badgeWidth / 2, -STYLE.badgeHeight / 2, STYLE.badgeWidth, STYLE.badgeHeight);
    badge.lineStyle(1, color, state === "locked" ? 1 : 0.9).strokeRect(-STYLE.badgeWidth / 2, -STYLE.badgeHeight / 2, STYLE.badgeWidth, STYLE.badgeHeight);
    const badgeColor = state === "locked" ? NEON.text.faint : state === "idle" ? HUD_LABEL_COLOR : colorToHex(color);
    this.kit.add(glowText(this.scene, badgeX, badgeY, `${rank}/${node.maxRanks}`, { size: "10px", color: badgeColor, glow: 0 }));

    const hitArea = this.kit.add(this.scene.add.zone(x, y, size + 10, size + 10).setInteractive({ useHandCursor: state === "learnable" }));
    hitArea.on("pointerover", () => {
      draw(true);
      this.hoveredId = node.id;
      this.detailKit.clear();
      this.renderDetail(view);
    });
    hitArea.on("pointerout", () => draw(false));
    hitArea.on("pointerdown", () => {
      this.hoveredId = node.id;
      if (this.mode.kind !== "preview" && RunState.get().spendTalentPoint(node.id)) {
        getAudioManager(this.scene)?.playSfx("talentRankUp");
        this.render();
      }
    });
  }

  /** The hovered talent's name, rank, current and next value, prerequisites; a short guide when nothing is hovered. */
  private renderDetail(view: TreeView): void {
    const kit = this.detailKit;
    const width = STYLE.detailWidth;
    const left = this.detailLeft;
    const top = this.detailTop;
    const textLeft = left + 18;
    const textWidth = width - 36;
    const node = this.hoveredId === null ? undefined : getTalentNode(view.tree, this.hoveredId);
    const text = (y: number, value: string, size: string, color: string): Phaser.GameObjects.Text =>
      kit.add(this.scene.add.text(textLeft, y, value, { fontSize: size, color, fontFamily: HUD_FONT_FAMILY, wordWrap: { width: textWidth }, lineSpacing: 3 }));

    if (node === undefined) {
      kit.panel(left + width / 2, top + TREE_HEIGHT / 2, width, TREE_HEIGHT);
      kit.add(glowText(this.scene, textLeft, top + 28, "TALENTS", { size: "13px", color: NEON.text.label, letterSpacing: 4, glow: 6 }).setOrigin(0, 0.5));
      const lines =
        this.mode.kind === "preview"
          ? ["Every level up in a run gives a talent point.", "Each talent opens the ones its arrows point to.", "Hover a talent to see what it does."]
          : ["Each level up gives a talent point.", "Click a glowing talent to learn a rank. Its arrows open the talents below it.", "Hover a talent to see what it does."];
      let y = top + 52;
      for (const line of lines) y += text(y, line, "12px", NEON.text.body).height + 12;
      return;
    }

    const state = slotState(node, view);
    const rank = view.ranks.get(node.id) ?? 0;
    const color = slotColor(state);
    kit.panel(left + width / 2, top + TREE_HEIGHT / 2, width, TREE_HEIGHT, color, state !== "locked");

    kit.add(this.scene.add.image(textLeft + 24, top + 42, talentIconKey(node.icon)).setScale(2).setAlpha(state === "locked" ? 0.5 : 1));
    kit.add(glowText(this.scene, textLeft + 58, top + 32, node.name.toUpperCase(), { size: "14px", color: state === "locked" ? HUD_VALUE_COLOR : colorToHex(color), letterSpacing: 2, glow: 6 }).setOrigin(0, 0.5));
    kit.add(
      this.scene.add
        .text(textLeft + 58, top + 52, `Rank ${rank}/${node.maxRanks}  ·  Tier ${STYLE.tierNumerals[node.tier - 1] ?? node.tier}`, { fontSize: "11px", color: HUD_LABEL_COLOR, fontFamily: HUD_FONT_FAMILY })
        .setOrigin(0, 0.5)
    );

    let y = top + 80;
    if (rank > 0) y += text(y, `${node.description} ${formatTalentValue(node, rank)}`, "13px", HUD_VALUE_COLOR).height + 8;
    if (rank < node.maxRanks) {
      const label = rank === 0 ? "Rank 1" : "Next rank";
      y += text(y, `${label}: ${node.description} ${formatTalentValue(node, rank + 1)}`, "13px", rank === 0 ? HUD_VALUE_COLOR : HUD_ACCENT_COLOR).height + 8;
    }
    y += text(y, `Ranks: ${formatTalentRanks(node)}`, "11px", HUD_LABEL_COLOR).height + 12;

    if (node.requires.length > 0) {
      const names = node.requires.map((requirement) => getTalentNode(view.tree, requirement)?.name ?? requirement).join(" and ");
      y += text(y, `Requires a rank in ${names}`, "11px", state === "locked" ? NEON.text.red : HUD_LABEL_COLOR).height + 8;
    }
    const opens = view.tree.nodes.filter((candidate) => candidate.requires.includes(node.id)).map((candidate) => candidate.name);
    if (opens.length > 0) text(y, `Opens ${opens.join(", ")}`, "11px", HUD_LABEL_COLOR);

    const [footer, footerColor] = this.detailFooter(state, view.points);
    kit.add(glowText(this.scene, left + width / 2, top + TREE_HEIGHT - 26, footer, { size: "12px", color: footerColor, letterSpacing: 2, glow: state === "learnable" ? 8 : 0 }));
  }

  private detailFooter(state: SlotState, points: number): readonly [string, string] {
    if (this.mode.kind === "preview") return ["LEARNED DURING RUNS", HUD_LABEL_COLOR];
    switch (state) {
      case "learnable":
        return ["CLICK TO LEARN", NEON.text.green];
      case "maxed":
        return ["MAXED", NEON.text.gold];
      case "locked":
        return ["LOCKED", NEON.text.red];
      case "ranked":
      case "idle":
        return [points === 0 ? "LEVEL UP FOR A POINT" : "AVAILABLE", HUD_LABEL_COLOR];
      default: {
        const exhaustiveCheck: never = state;
        throw new Error(`Unhandled slot state: ${String(exhaustiveCheck)}`);
      }
    }
  }

  /** The floor's banked drops (from the boss-clear checkpoint), colored by the best rarity. */
  private renderBankedLoot(runState: RunState, floor: number, x: number, y: number): void {
    const banked = runState.getBankedFloors().find((entry) => entry.floor === floor);
    if (banked === undefined || banked.drops.length === 0) return;
    const best = banked.drops.reduce((top, drop) => (RARITIES.indexOf(drop.rarity) > RARITIES.indexOf(top.rarity) ? drop : top));
    const names = banked.drops.map((drop) => itemName(drop)).join(", ");
    this.kit.label(x, y, `Loot banked: ${names}`, "11px", LOOT_STYLE.rarityTextColors[best.rarity]);
  }

  hide(): void {
    this.kit.clear();
    this.detailKit.clear();
  }

  destroy(): void {
    this.hide();
  }
}
