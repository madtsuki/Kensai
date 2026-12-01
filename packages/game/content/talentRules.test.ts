import { describe, expect, it } from "vitest";
import { BRAWLER_TREE, NINJA_TREE, TALENT_POINT_CAP } from "./talents";
import { applySpend, canSpend, EMPTY_BUILD, pointsEarnedAt, pointsInPath, pointsSpent, replaySpends, resolveSpec, tierLock, type TalentBuild } from "./talentRules";

function spendAll(spec: string, nodes: ReadonlyArray<readonly [string, string?]>): TalentBuild {
  let build = EMPTY_BUILD;
  for (const [nodeId, choiceId] of nodes) {
    const check = canSpend(NINJA_TREE, spec, build, nodeId, choiceId, 99);
    if (!check.ok) throw new Error(`${nodeId}: ${check.reason}`);
    build = applySpend(build, nodeId, choiceId);
  }
  return build;
}

describe("talent rules", () => {
  it("resolves a spec to one of the tree's paths", () => {
    expect(resolveSpec(NINJA_TREE, "storm")).toBe("storm");
    expect(resolveSpec(NINJA_TREE, "fury")).toBe("shadow");
    expect(resolveSpec(BRAWLER_TREE, undefined)).toBe("fury");
  });

  it("opens a path's tiers as points go into it", () => {
    expect(canSpend(NINJA_TREE, "shadow", EMPTY_BUILD, "serrated_stars", undefined, 1).ok).toBe(false);
    const three = spendAll("shadow", [["keen_edge"], ["keen_edge"], ["fleet"]]);
    expect(pointsInPath(NINJA_TREE.paths[0], three)).toBe(3);
    expect(canSpend(NINJA_TREE, "shadow", three, "serrated_stars", undefined, 1).ok).toBe(true);
    expect(tierLock({ ...NINJA_TREE.paths[0].nodes[4]! }, NINJA_TREE.paths[0], "shadow", three)).toMatch(/Needs 6 points/);
  });

  it("keeps the other path to its first two tiers", () => {
    const dip = spendAll("shadow", [["quick_draw"], ["quick_draw"], ["quick_draw"], ["split_shot"]]);
    expect(pointsSpent(dip)).toBe(4);
    const deeper = applySpend(applySpend(dip, "split_shot", undefined), "heavy_stars", undefined);
    const check = canSpend(NINJA_TREE, "shadow", deeper, "storm_fury", "volatile", 1);
    expect(check.ok).toBe(false);
    expect(canSpend(NINJA_TREE, "storm", deeper, "storm_fury", "volatile", 1).ok).toBe(true);
  });

  it("takes one side of a choice, once", () => {
    const six = spendAll("shadow", [["keen_edge"], ["keen_edge"], ["keen_edge"], ["fleet"], ["fleet"], ["fleet"]]);
    expect(canSpend(NINJA_TREE, "shadow", six, "shadow_footwork", undefined, 1).ok).toBe(false);
    expect(canSpend(NINJA_TREE, "shadow", six, "shadow_footwork", "volatile", 1).ok).toBe(false);
    const picked = applySpend(six, "shadow_footwork", "reflex");
    expect(picked.choices.get("shadow_footwork")).toBe("reflex");
    expect(canSpend(NINJA_TREE, "shadow", picked, "shadow_footwork", "phantom_trail", 1).ok).toBe(false);
    expect(canSpend(NINJA_TREE, "shadow", six, "keen_edge", "reflex", 1).ok).toBe(false);
  });

  it("needs a point and stops at the cap", () => {
    expect(canSpend(NINJA_TREE, "shadow", EMPTY_BUILD, "keen_edge", undefined, 0).ok).toBe(false);
    const capped: TalentBuild = { ranks: new Map([["keen_edge", TALENT_POINT_CAP]]), choices: new Map() };
    expect(canSpend(NINJA_TREE, "shadow", capped, "fleet", undefined, 5)).toEqual({ ok: false, reason: "talent point cap reached" });
  });

  it("earns a point per level after the first, up to the cap", () => {
    expect(pointsEarnedAt(1)).toBe(0);
    expect(pointsEarnedAt(5)).toBe(4);
    expect(pointsEarnedAt(80)).toBe(TALENT_POINT_CAP);
  });

  it("replays a run's spends and refuses ones the level had not earned", () => {
    const ok = replaySpends(NINJA_TREE, "shadow", [{ nodeId: "keen_edge", level: 2 }, { nodeId: "fleet", level: 3 }], 3);
    expect(ok.ok).toBe(true);
    expect(replaySpends(NINJA_TREE, "shadow", [{ nodeId: "keen_edge", level: 2 }, { nodeId: "fleet", level: 2 }], 3).ok).toBe(false);
    expect(replaySpends(NINJA_TREE, "shadow", [{ nodeId: "keen_edge", level: 3 }, { nodeId: "fleet", level: 2 }], 3).ok).toBe(false);
    expect(replaySpends(NINJA_TREE, "shadow", [{ nodeId: "keen_edge", level: 4 }], 3).ok).toBe(false);
  });
});
