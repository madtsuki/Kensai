import {
  findTalentNode,
  getTalentPath,
  OFF_PATH_MAX_TIER,
  TALENT_POINT_CAP,
  TIER_GATES,
  type TalentNode,
  type TalentPath,
  type TalentTree,
} from "./talents";

/**
 * Talent spending rules, in one Phaser-free place: the run (RunState), the tree
 * overlay, the heroes page and the server's run validation all use them.
 *
 * - Your spec's path opens tier by tier as you spend points in it (TIER_GATES).
 * - The other path only opens up to OFF_PATH_MAX_TIER.
 * - A run spends at most TALENT_POINT_CAP points.
 * - A choice node takes one of its two options, once.
 */

/** Ranks learned and the side picked on each choice node. */
export interface TalentBuild {
  readonly ranks: ReadonlyMap<string, number>;
  readonly choices: ReadonlyMap<string, string>;
}

export const EMPTY_BUILD: TalentBuild = { ranks: new Map(), choices: new Map() };

/** One point spent, as the run log records it. */
export interface TalentSpend {
  readonly nodeId: string;
  /** The option picked, for choice nodes only. */
  readonly choiceId?: string | undefined;
  /** The player's level when the point was spent. */
  readonly level: number;
}

export type SpendCheck = { readonly ok: true } | { readonly ok: false; readonly reason: string };

const OK: SpendCheck = { ok: true };

function refuse(reason: string): SpendCheck {
  return { ok: false, reason };
}

/** A spec is the id of one of the tree's paths; anything else falls back to the first path. */
export function resolveSpec(tree: TalentTree, spec: string | null | undefined): string {
  return getTalentPath(tree, spec ?? "")?.id ?? tree.paths[0].id;
}

export function isValidSpec(tree: TalentTree, spec: string): boolean {
  return getTalentPath(tree, spec) !== undefined;
}

export function pointsSpent(build: TalentBuild): number {
  let total = 0;
  for (const rank of build.ranks.values()) total += rank;
  return total;
}

export function pointsInPath(path: TalentPath, build: TalentBuild): number {
  let total = 0;
  for (const node of path.nodes) total += build.ranks.get(node.id) ?? 0;
  return total;
}

/** Deepest tier a path allows: all five in your spec, OFF_PATH_MAX_TIER in the other. */
export function maxTierFor(path: TalentPath, spec: string): number {
  return path.id === spec ? 5 : OFF_PATH_MAX_TIER;
}

/** Why a node is closed, or null when its tier is open (ignores points to spend and ranks). */
export function tierLock(node: TalentNode, path: TalentPath, spec: string, build: TalentBuild): string | null {
  if (path.id !== spec && node.tier > OFF_PATH_MAX_TIER) return `Only your spec opens tier ${node.tier} of ${path.name}`;
  const needed = TIER_GATES[node.tier];
  const spent = pointsInPath(path, build);
  if (spent < needed) return `Needs ${needed} points in ${path.name} (${spent} so far)`;
  return null;
}

/**
 * Can a point go into this node? `choiceId` names the side for a choice node and
 * must be absent for every other kind.
 */
export function canSpend(tree: TalentTree, spec: string, build: TalentBuild, nodeId: string, choiceId: string | undefined, pointsAvailable: number): SpendCheck {
  const found = findTalentNode(tree, nodeId);
  if (found === undefined) return refuse(`unknown talent ${nodeId}`);
  if (!isValidSpec(tree, spec)) return refuse(`unknown spec ${spec}`);
  const { node, path } = found;
  if (pointsAvailable < 1) return refuse("no talent points");
  if (pointsSpent(build) >= TALENT_POINT_CAP) return refuse("talent point cap reached");
  const rank = build.ranks.get(node.id) ?? 0;
  if (rank >= node.maxRanks) return refuse(`${node.name} is maxed`);
  if (node.kind === "choice") {
    if (!node.options.some((option) => option.id === choiceId)) return refuse(`${node.name} needs one of its options`);
  } else if (choiceId !== undefined) {
    return refuse(`${node.name} has no options`);
  }
  const lock = tierLock(node, path, spec, build);
  return lock === null ? OK : refuse(lock);
}

/** The build after one point goes into a node (check with `canSpend` first). */
export function applySpend(build: TalentBuild, nodeId: string, choiceId: string | undefined): TalentBuild {
  const ranks = new Map(build.ranks);
  ranks.set(nodeId, (ranks.get(nodeId) ?? 0) + 1);
  const choices = new Map(build.choices);
  if (choiceId !== undefined) choices.set(nodeId, choiceId);
  return { ranks, choices };
}

/** Points a level has earned: one per level after the first, up to the cap. */
export function pointsEarnedAt(level: number): number {
  return Math.min(TALENT_POINT_CAP, Math.max(0, level - 1));
}

/**
 * Replay a run's spends (server validation): every spend must be legal in order,
 * levels never go down, and no spend uses a point its level had not earned yet.
 */
export function replaySpends(
  tree: TalentTree,
  spec: string,
  spends: readonly TalentSpend[],
  finalLevel: number
): { readonly ok: true; readonly build: TalentBuild } | { readonly ok: false; readonly reason: string } {
  let build = EMPTY_BUILD;
  let lastLevel = 1;
  for (const spend of spends) {
    if (spend.level < lastLevel) return { ok: false, reason: "talent spends out of order" };
    if (spend.level > finalLevel) return { ok: false, reason: "talent spent above the final level" };
    lastLevel = spend.level;
    const available = pointsEarnedAt(spend.level) - pointsSpent(build);
    const check = canSpend(tree, spec, build, spend.nodeId, spend.choiceId, available);
    if (!check.ok) return { ok: false, reason: check.reason };
    build = applySpend(build, spend.nodeId, spend.choiceId);
  }
  return { ok: true, build };
}
