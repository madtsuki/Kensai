import type * as Phaser from "phaser";
import { RunState } from "../state/RunState";
import { getAudioManager } from "../services/AudioManager";
import { HUD_ACCENT_COLOR, HUD_FONT_FAMILY, HUD_LABEL_COLOR, HUD_VALUE_COLOR, LOOT_STYLE, NEON, TALENT_TREE_STYLE } from "../config/ui";
import { itemName, rarityRank } from "../shared/loot/items";
import {
  describeTalent,
  findTalentNode,
  formatTalentRanks,
  getTalentTree,
  TALENT_POINT_CAP,
  TALENT_TIERS,
  talentIconKey,
  talentKindLabel,
  TIER_GATES,
  type TalentNode,
  type TalentPath,
  type TalentTree,
} from "../content/talents";
import { canSpend, EMPTY_BUILD, pointsInPath, pointsSpent, resolveSpec, tierLock, type SpendCheck, type TalentBuild } from "../content/talentRules";
import { ABILITIES } from "../content/abilities";
import { OverlayKit } from "./OverlayKit";
import { colorToHex, drawCorners, glowText } from "./neon";
import { formatMedalSummary } from "../shared/medals";

export type TalentOverlayMode =
  | { readonly kind: "browse" }
  | { readonly kind: "floorComplete"; readonly floor: number }
  /** Read-only look at a hero's tree outside a run (hero select), with the picked spec. */
  | { readonly kind: "preview"; readonly treeId: string; readonly heroName: string; readonly spec: string };

export interface TalentTreeOverlayCallbacks {
  onClose: () => void;
}

/** The tree plus what the player can do with it: the run's build, or nothing in a preview. */
interface TreeView {
  readonly tree: TalentTree;
  readonly spec: string;
  readonly build: TalentBuild;
  readonly points: number;
  readonly check: (nodeId: string, choiceId?: string) => SpendCheck;
}

/** How a talent slot looks: locked (tier closed), idle (open, no points), learnable, ranked, maxed. */
type SlotState = "locked" | "idle" | "learnable" | "ranked" | "maxed";

interface Point {
  readonly x: number;
  readonly y: number;
}

const STYLE = TALENT_TREE_STYLE;
const GRID_WIDTH = 2 * STYLE.slotSize + STYLE.columnGap;
const GRID_HEIGHT = TALENT_TIERS.length * STYLE.slotSize + (TALENT_TIERS.length - 1) * STYLE.rowGap;
const PATH_WIDTH = STYLE.tierGutter + GRID_WIDTH + STYLE.treePadding * 2;
const TREE_WIDTH = PATH_WIDTH * 2 + STYLE.pathGap;
const TREE_HEIGHT = STYLE.pathHeader + GRID_HEIGHT + STYLE.treePadding * 2;
const GUTTER = 24;
const CARD_WIDTH = TREE_WIDTH + STYLE.detailWidth + GUTTER * 3;
const HEADER_HEIGHT = 86;

function viewFor(mode: TalentOverlayMode): TreeView {
  if (mode.kind === "preview") {
    const tree = getTalentTree(mode.treeId);
    const spec = resolveSpec(tree, mode.spec);
    return { tree, spec, build: EMPTY_BUILD, points: 0, check: (nodeId, choiceId) => canSpend(tree, spec, EMPTY_BUILD, nodeId, choiceId, 0) };
  }
  const runState = RunState.get();
  return {
    tree: runState.getTalentTree(),
    spec: runState.spec,
    build: runState.getTalentBuild(),
    points: runState.getTalentPoints(),
    check: (nodeId, choiceId) => runState.checkTalentSpend(nodeId, choiceId),
  };
}

function rankOf(view: TreeView, node: TalentNode): number {
  return view.build.ranks.get(node.id) ?? 0;
}

function isLearnable(view: TreeView, node: TalentNode): boolean {
  if (node.kind === "choice") return node.options.some((option) => view.check(node.id, option.id).ok);
  return view.check(node.id).ok;
}

function slotState(view: TreeView, node: TalentNode, path: TalentPath): SlotState {
  const rank = rankOf(view, node);
  if (rank >= node.maxRanks) return "maxed";
  if (isLearnable(view, node)) return "learnable";
  if (rank > 0) return "ranked";
  return tierLock(node, path, view.spec, view.build) === null ? "idle" : "locked";
}

function slotColor(state: SlotState, node: TalentNode): number {
  switch (state) {
    case "maxed":
      return STYLE.maxedColor;
    case "learnable":
    case "ranked":
    case "idle":
      return node.kind === "ability" ? STYLE.abilityColor : STYLE.litColor;
    case "locked":
      return STYLE.lockedColor;
    default: {
      const exhaustiveCheck: never = state;
      throw new Error(`Unhandled slot state: ${String(exhaustiveCheck)}`);
    }
  }
}

/**
 * Talent tree: the hero's two paths side by side, tiers as rows. Your spec's path
 * opens tier by tier as you spend points in it; the other path only to tier II.
 * Choice nodes are split slots (click a side to take it), the capstone is the
 * ability. The detail panel on the right explains the hovered talent. Also the
 * floor-complete screen, and a read-only preview from hero select.
 */
export class TalentTreeOverlay {
  private readonly kit: OverlayKit;
  private readonly detailKit: OverlayKit;
  private mode: TalentOverlayMode = { kind: "browse" };
  private hovered: { readonly nodeId: string; readonly choiceId?: string } | null = null;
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
    this.hovered = null;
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
    view.tree.paths.forEach((path, index) => this.renderPath(view, path, treeLeft + index * (PATH_WIDTH + STYLE.pathGap), treeTop));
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
    const specName = view.tree.paths.find((path) => path.id === view.spec)?.name ?? view.spec;
    if (this.mode.kind === "preview") return `${this.mode.heroName}  ·  ${specName} spec  ·  talents reset every run`;
    const points = view.points;
    const pointsText = `${points} talent point${points === 1 ? "" : "s"} to spend`;
    const capText = `${pointsSpent(view.build)}/${TALENT_POINT_CAP} spent`;
    const level = `Level ${RunState.get().getLevel()}`;
    if (this.mode.kind === "floorComplete") return `${view.tree.name}  ·  ${level}  ·  ${pointsText}  ·  ${capText}`;
    return `${specName} spec  ·  ${level}  ·  ${pointsText}  ·  ${capText}`;
  }

  /** One path: header, tier rows with their gates, and the slots. */
  private renderPath(view: TreeView, path: TalentPath, pathLeft: number, pathTop: number): void {
    const isSpec = path.id === view.spec;
    const accent = isSpec ? STYLE.specColor : undefined;
    this.kit.panel(pathLeft + PATH_WIDTH / 2, pathTop + TREE_HEIGHT / 2, PATH_WIDTH, TREE_HEIGHT, accent, isSpec);
    const headerY = pathTop + STYLE.treePadding + 4;
    this.kit.add(
      glowText(this.scene, pathLeft + STYLE.treePadding, headerY, path.name.toUpperCase(), {
        size: "13px",
        color: isSpec ? NEON.text.pink : NEON.text.idle,
        letterSpacing: 3,
        glow: isSpec ? 6 : 0,
      }).setOrigin(0, 0.5)
    );
    this.kit.add(
      this.scene.add
        .text(pathLeft + PATH_WIDTH - STYLE.treePadding, headerY, isSpec ? `SPEC · ${pointsInPath(path, view.build)} PTS` : `${pointsInPath(path, view.build)} PTS`, {
          fontSize: "10px",
          color: isSpec ? NEON.text.pink : HUD_LABEL_COLOR,
          fontFamily: HUD_FONT_FAMILY,
        })
        .setOrigin(1, 0.5)
        .setLetterSpacing(1)
    );

    const gridLeft = pathLeft + STYLE.treePadding + STYLE.tierGutter;
    const gridTop = pathTop + STYLE.treePadding + STYLE.pathHeader;
    const rowY = (tier: number): number => gridTop + (tier - 1) * (STYLE.slotSize + STYLE.rowGap) + STYLE.slotSize / 2;
    const slotCenter = (node: TalentNode): Point => ({
      x: gridLeft + node.column * (STYLE.slotSize + STYLE.columnGap) + STYLE.slotSize / 2,
      y: rowY(node.tier),
    });

    const guides = this.kit.add(this.scene.add.graphics());
    for (const tier of TALENT_TIERS) {
      const y = rowY(tier);
      const closed = !isSpec && tier > 2;
      const numeralX = pathLeft + STYLE.treePadding + STYLE.tierGutter / 2 - 4;
      this.kit.add(glowText(this.scene, numeralX, y - 6, STYLE.tierNumerals[tier - 1] ?? String(tier), { size: "13px", color: closed ? NEON.text.faint : NEON.text.muted, glow: 0 }));
      const gate = TIER_GATES[tier];
      if (gate > 0) this.kit.add(glowText(this.scene, numeralX, y + 10, closed ? "spec" : `${gate} pts`, { size: "9px", color: NEON.text.faint, glow: 0 }));
      if (tier > 1) {
        const lineY = y - (STYLE.slotSize + STYLE.rowGap) / 2;
        guides.lineStyle(1, NEON.divider, 0.45).lineBetween(pathLeft + STYLE.treePadding, lineY, pathLeft + PATH_WIDTH - STYLE.treePadding, lineY);
      }
    }

    for (const node of path.nodes) {
      const center = slotCenter(node);
      const dim = !isSpec && node.tier > 2;
      if (node.kind === "choice") this.renderChoice(view, path, node, center, dim);
      else this.renderSlot(view, path, node, center, dim);
    }
  }

  /** The frame drawn behind a slot; redrawn on hover. */
  private drawFrame(frame: Phaser.GameObjects.Graphics, state: SlotState, color: number, size: number, hovered: boolean): void {
    frame.clear();
    if (state === "learnable" || hovered) frame.fillStyle(color, hovered ? 0.22 : 0.14).fillRect(-size / 2 - 5, -size / 2 - 5, size + 10, size + 10);
    frame.fillStyle(STYLE.slotFill, 1).fillRect(-size / 2, -size / 2, size, size);
    if (state !== "locked" && state !== "idle") frame.fillStyle(color, 0.1).fillRect(-size / 2, -size / 2, size, size);
    const frameAlpha = state === "locked" ? 1 : state === "idle" ? 0.45 : 0.95;
    frame.lineStyle(2, color, hovered ? 1 : frameAlpha).strokeRect(-size / 2, -size / 2, size, size);
    if (state === "learnable" || state === "maxed" || hovered) drawCorners(frame, size + 10, size + 10, color, 8);
  }

  private renderIcon(x: number, y: number, icon: string, state: SlotState, dim: boolean, scale: number = STYLE.iconScale): void {
    const image = this.kit.add(this.scene.add.image(x, y, talentIconKey(icon)).setScale(scale));
    if (state === "locked") image.setAlpha(STYLE.lockedIconAlpha).setTint(STYLE.lockedIconTint);
    else if (state === "idle") image.setAlpha(STYLE.idleIconAlpha);
    if (dim) image.setAlpha(image.alpha * STYLE.offPathAlpha);
  }

  private renderBadge(x: number, y: number, text: string, state: SlotState, color: number): void {
    const badge = this.kit.add(this.scene.add.graphics({ x, y }));
    badge.fillStyle(STYLE.slotFill, 1).fillRect(-STYLE.badgeWidth / 2, -STYLE.badgeHeight / 2, STYLE.badgeWidth, STYLE.badgeHeight);
    badge.lineStyle(1, color, state === "locked" ? 1 : 0.9).strokeRect(-STYLE.badgeWidth / 2, -STYLE.badgeHeight / 2, STYLE.badgeWidth, STYLE.badgeHeight);
    const badgeColor = state === "locked" ? NEON.text.faint : state === "idle" ? HUD_LABEL_COLOR : colorToHex(color);
    this.kit.add(glowText(this.scene, x, y, text, { size: "10px", color: badgeColor, glow: 0 }));
  }

  /** Hover and click handling for a slot (or one side of a choice). */
  private bindSlot(zone: Phaser.GameObjects.Zone, view: TreeView, nodeId: string, choiceId: string | undefined, redraw: (hovered: boolean) => void): void {
    zone.on("pointerover", () => {
      redraw(true);
      this.hovered = choiceId === undefined ? { nodeId } : { nodeId, choiceId };
      this.detailKit.clear();
      this.renderDetail(view);
    });
    zone.on("pointerout", () => redraw(false));
    zone.on("pointerdown", () => {
      this.hovered = choiceId === undefined ? { nodeId } : { nodeId, choiceId };
      if (this.mode.kind !== "preview" && RunState.get().spendTalentPoint(nodeId, choiceId)) {
        getAudioManager(this.scene)?.playSfx("talentRankUp");
        this.render();
      }
    });
  }

  private renderSlot(view: TreeView, path: TalentPath, node: TalentNode, center: Point, dim: boolean): void {
    const state = slotState(view, node, path);
    const rank = rankOf(view, node);
    const size = STYLE.slotSize;
    const color = slotColor(state, node);
    const frame = this.kit.add(this.scene.add.graphics({ x: center.x, y: center.y }));
    this.drawFrame(frame, state, color, size, false);
    if (dim) frame.setAlpha(STYLE.offPathAlpha);
    this.renderIcon(center.x, center.y, node.icon, state, dim);
    if (node.kind !== "ability") {
      this.renderBadge(center.x + size / 2 - STYLE.badgeWidth / 2 + 6, center.y + size / 2 - STYLE.badgeHeight / 2 + 6, `${rank}/${node.maxRanks}`, state, color);
    }
    const zone = this.kit.add(this.scene.add.zone(center.x, center.y, size + 10, size + 10).setInteractive({ useHandCursor: state === "learnable" }));
    this.bindSlot(zone, view, node.id, undefined, (hovered) => this.drawFrame(frame, state, color, size, hovered));
  }

  /** A choice node: two half-slots, one per option. Once picked, the other side goes dark. */
  private renderChoice(view: TreeView, path: TalentPath, node: Extract<TalentNode, { kind: "choice" }>, center: Point, dim: boolean): void {
    const nodeState = slotState(view, node, path);
    const picked = view.build.choices.get(node.id);
    const size = STYLE.slotSize;
    const offset = (size + STYLE.choiceGap) / 2;
    node.options.forEach((option, index) => {
      const x = center.x + (index === 0 ? -offset : offset);
      const state: SlotState = picked === undefined ? nodeState : picked === option.id ? "maxed" : "locked";
      const color = slotColor(state, node);
      const frame = this.kit.add(this.scene.add.graphics({ x, y: center.y }));
      this.drawFrame(frame, state, color, size, false);
      if (dim) frame.setAlpha(STYLE.offPathAlpha);
      this.renderIcon(x, center.y, option.icon, state, dim);
      const zone = this.kit.add(this.scene.add.zone(x, center.y, size + 6, size + 10).setInteractive({ useHandCursor: state === "learnable" }));
      this.bindSlot(zone, view, node.id, option.id, (hovered) => this.drawFrame(frame, state, color, size, hovered));
    });
    this.kit.add(glowText(this.scene, center.x, center.y, "or", { size: "9px", color: NEON.text.faint, glow: 0 }));
  }

  /** The hovered talent: name, kind, ranks, what it does, and why it's locked; a short guide when nothing is hovered. */
  private renderDetail(view: TreeView): void {
    const kit = this.detailKit;
    const width = STYLE.detailWidth;
    const left = this.detailLeft;
    const top = this.detailTop;
    const textLeft = left + 18;
    const textWidth = width - 36;
    const found = this.hovered === null ? undefined : findTalentNode(view.tree, this.hovered.nodeId);
    const text = (y: number, value: string, size: string, color: string): Phaser.GameObjects.Text =>
      kit.add(this.scene.add.text(textLeft, y, value, { fontSize: size, color, fontFamily: HUD_FONT_FAMILY, wordWrap: { width: textWidth }, lineSpacing: 3 }));

    if (found === undefined) {
      kit.panel(left + width / 2, top + TREE_HEIGHT / 2, width, TREE_HEIGHT);
      kit.add(glowText(this.scene, textLeft, top + 28, "TALENTS", { size: "13px", color: NEON.text.label, letterSpacing: 4, glow: 6 }).setOrigin(0, 0.5));
      const lines = [
        "Each level up gives a talent point, up to 20 a run.",
        "Your spec's path opens tier by tier as you spend points in it. The other path opens to tier II.",
        "Tier III is a choice: take one side for the run. Tier V is your ability, on the secondary button.",
        this.mode.kind === "preview" ? "Pick your spec in hero select." : "Click a glowing talent to learn a rank.",
      ];
      let y = top + 52;
      for (const line of lines) y += text(y, line, "12px", NEON.text.body).height + 10;
      return;
    }

    const { node, path } = found;
    const state = slotState(view, node, path);
    const rank = rankOf(view, node);
    const color = slotColor(state, node);
    kit.panel(left + width / 2, top + TREE_HEIGHT / 2, width, TREE_HEIGHT, color, state !== "locked");

    const option = node.kind === "choice" ? node.options.find((candidate) => candidate.id === this.hovered?.choiceId) : undefined;
    const title = option?.name ?? node.name;
    kit.add(this.scene.add.image(textLeft + 24, top + 42, talentIconKey(option?.icon ?? node.icon)).setScale(2).setAlpha(state === "locked" ? 0.5 : 1));
    kit.add(glowText(this.scene, textLeft + 58, top + 32, title.toUpperCase(), { size: "14px", color: state === "locked" ? HUD_VALUE_COLOR : colorToHex(color), letterSpacing: 2, glow: 6 }).setOrigin(0, 0.5));
    const tierLabel = `${talentKindLabel(node)}  ·  ${path.name} ${STYLE.tierNumerals[node.tier - 1] ?? node.tier}`;
    kit.add(this.scene.add.text(textLeft + 58, top + 52, tierLabel, { fontSize: "11px", color: HUD_LABEL_COLOR, fontFamily: HUD_FONT_FAMILY }).setOrigin(0, 0.5));

    let y = top + 80;
    switch (node.kind) {
      case "stat":
        if (rank > 0) y += text(y, `Rank ${rank}/${node.maxRanks}: ${describeTalent(node, rank)}`, "13px", HUD_VALUE_COLOR).height + 8;
        if (rank < node.maxRanks) y += text(y, `${rank === 0 ? "Rank 1" : "Next rank"}: ${describeTalent(node, rank + 1)}`, "13px", rank === 0 ? HUD_VALUE_COLOR : HUD_ACCENT_COLOR).height + 8;
        y += text(y, `Ranks: ${formatTalentRanks(node)}`, "11px", HUD_LABEL_COLOR).height + 12;
        break;
      case "effect":
        node.rankDescriptions.forEach((description, index) => {
          y += text(y, `Rank ${index + 1}: ${description}`, "12px", index < rank ? HUD_ACCENT_COLOR : HUD_VALUE_COLOR).height + 6;
        });
        y += 6;
        break;
      case "choice": {
        const picked = view.build.choices.get(node.id);
        for (const side of node.options) {
          const sideColor = picked === side.id ? HUD_ACCENT_COLOR : side.id === option?.id ? HUD_VALUE_COLOR : HUD_LABEL_COLOR;
          y += text(y, `${side.name}: ${side.description}`, "12px", sideColor).height + 6;
        }
        y += text(y, picked === undefined ? "Pick one side for the rest of the run." : "Picked for this run.", "11px", HUD_LABEL_COLOR).height + 10;
        break;
      }
      case "ability": {
        const ability = ABILITIES[node.ability];
        y += text(y, ability.description, "12px", HUD_VALUE_COLOR).height + 6;
        y += text(y, `Cooldown ${ability.cooldownMs / 1000}s  ·  secondary button`, "11px", HUD_LABEL_COLOR).height + 10;
        break;
      }
      default: {
        const exhaustiveCheck: never = node;
        throw new Error(`Unhandled talent node: ${JSON.stringify(exhaustiveCheck)}`);
      }
    }

    const lock = tierLock(node, path, view.spec, view.build);
    if (lock !== null) text(y, lock, "11px", NEON.text.red);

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
    const best = banked.drops.reduce((top, drop) => (rarityRank(drop.rarity) > rarityRank(top.rarity) ? drop : top));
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
