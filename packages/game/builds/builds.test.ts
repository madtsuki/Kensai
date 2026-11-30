import { describe, expect, it } from "vitest";
import { createRng } from "../core/rng";
import { GameplayHooks } from "../core/hooks";
import { TalentRuntime } from "./TalentRuntime";
import { BRAWLER_TREE, NINJA_TREE } from "../content/talents";
import { applySpend, EMPTY_BUILD, type TalentBuild } from "../content/talentRules";
import { ItemRuntime } from "./ItemRuntime";
import { EMPTY_LOADOUT } from "../shared/loot/items";
import type { GameplayEffects } from "./effects";
import { STATUS_RULES, StatusEffectSet } from "../combat/StatusEffects";
import { RunState } from "../state/RunState";
import { DEFAULT_HERO_PROFILE } from "../content/heroes";

/** A build from spends in order (each checked by the tests that care). */
function build(...spends: ReadonlyArray<readonly [string, string?]>): TalentBuild {
  return spends.reduce((current, [nodeId, choiceId]) => applySpend(current, nodeId, choiceId), EMPTY_BUILD);
}

describe("StatusEffectSet", () => {
  it("ticks damage on its interval and expires", () => {
    const statuses = new StatusEffectSet();
    statuses.apply("burn");
    const rule = STATUS_RULES.burn;
    const ticks = statuses.tick(rule.durationMs);
    expect(ticks.reduce((sum, tick) => sum + tick.damage, 0)).toBe(rule.damagePerTick * (rule.durationMs / rule.tickMs));
    expect(statuses.has("burn")).toBe(false);
  });

  it("stacks poison up to its cap and scales damage", () => {
    const statuses = new StatusEffectSet();
    statuses.apply("poison", 10);
    expect(statuses.stacks("poison")).toBe(STATUS_RULES.poison.maxStacks);
    const [tick] = statuses.tick(STATUS_RULES.poison.tickMs);
    expect(tick?.damage).toBeCloseTo(STATUS_RULES.poison.damagePerTick * STATUS_RULES.poison.maxStacks);
  });

  it("slows without dealing damage", () => {
    const statuses = new StatusEffectSet();
    statuses.apply("slow");
    expect(statuses.speedMultiplier()).toBeLessThan(1);
    expect(statuses.tick(500)).toEqual([]);
  });

  it("stuns to a standstill, and knows when anything is active", () => {
    const statuses = new StatusEffectSet();
    expect(statuses.hasAny()).toBe(false);
    statuses.apply("stun");
    expect(statuses.speedMultiplier()).toBe(0);
    expect(statuses.hasAny()).toBe(true);
    statuses.tick(STATUS_RULES.stun.durationMs);
    expect(statuses.has("stun")).toBe(false);
  });
});

function recordingEffects(): GameplayEffects & { readonly calls: string[] } {
  const calls: string[] = [];
  return {
    calls,
    rng: createRng("effects"),
    damageInRadius: (...args) => calls.push(`radius:${args[3]}`),
    damageTarget: (targetId, amount) => calls.push(`damage:${targetId}:${amount}`),
    targetHasStatus: (targetId) => targetId.startsWith("hurt"),
    applyStatus: (targetId, kind, stacks) => calls.push(`status:${targetId}:${kind}:${stacks ?? 1}`),
    applyStatusInRadius: (...args) => calls.push(`statusRadius:${args[3]}:${args[4] ?? 1}`),
    chainLightning: (...args) => calls.push(`chain:${args[1]}`),
    healPlayer: (amount) => calls.push(`heal:${amount}`),
    addShield: (amount) => calls.push(`shield:${amount}`),
    addGold: (amount) => calls.push(`gold:${amount}`),
    resetRangedCooldown: () => calls.push("reset"),
    playerPosition: () => ({ x: 0, y: 0 }),
  };
}

describe("TalentRuntime", () => {
  it("dispatches learned effect talents with their rank and resyncs", () => {
    const hooks = new GameplayHooks();
    const effects = recordingEffects();
    const runtime = new TalentRuntime(hooks, effects);
    runtime.sync(NINJA_TREE, build(["keen_edge"], ["keen_edge"], ["keen_edge"], ["serrated_stars"], ["serrated_stars"]));

    hooks.emit("onHit", { targetId: "a", damage: 1, isCrit: false, source: "ranged", x: 0, y: 0 });
    hooks.emit("onHit", { targetId: "b", damage: 1, isCrit: false, source: "melee", x: 0, y: 0 });
    expect(effects.calls).toEqual(["status:a:bleed:2"]);

    runtime.sync(NINJA_TREE, EMPTY_BUILD);
    expect(hooks.count("onHit")).toBe(0);
  });

  it("subscribes only the picked side of a choice", () => {
    const hooks = new GameplayHooks();
    const effects = recordingEffects();
    new TalentRuntime(hooks, effects).sync(BRAWLER_TREE, build(["iron_will", "second_wind"]));
    hooks.emit("onRoomEnter", { roomId: "r", roomType: "combat" });
    hooks.emit("onRoomClear", { roomId: "r", roomType: "combat" });
    expect(effects.calls).toEqual(["heal:1"]);
  });

  it("hits harder on enemies with a status (Opportunist)", () => {
    const hooks = new GameplayHooks();
    const effects = recordingEffects();
    new TalentRuntime(hooks, effects).sync(NINJA_TREE, build(["opportunist"], ["opportunist"]));
    hooks.emit("onHit", { targetId: "hurt-1", damage: 4, isCrit: false, source: "ranged", x: 0, y: 0 });
    hooks.emit("onHit", { targetId: "fresh-1", damage: 4, isCrit: false, source: "ranged", x: 0, y: 0 });
    hooks.emit("onHit", { targetId: "hurt-2", damage: 4, isCrit: false, source: "effect", x: 0, y: 0 });
    expect(effects.calls).toEqual(["damage:hurt-1:2"]);
  });

  it("shockwaves on the third swing of the combo", () => {
    const hooks = new GameplayHooks();
    const effects = recordingEffects();
    new TalentRuntime(hooks, effects).sync(BRAWLER_TREE, build(["shockwave"]));
    hooks.emit("onMeleeSwing", { comboIndex: 0, x: 0, y: 0, damage: 2 });
    hooks.emit("onMeleeSwing", { comboIndex: 2, x: 0, y: 0, damage: 2 });
    expect(effects.calls).toEqual(["radius:1"]);
  });

  it("runs talent handlers after base handlers", () => {
    const hooks = new GameplayHooks();
    const order: string[] = [];
    hooks.on("onRoomClear", () => order.push("base"));
    const effects = recordingEffects();
    new TalentRuntime(hooks, { ...effects, healPlayer: () => order.push("talent") }).sync(BRAWLER_TREE, build(["iron_will", "second_wind"]));
    hooks.emit("onRoomClear", { roomId: "r", roomType: "combat" });
    expect(order).toEqual(["base", "talent"]);
  });
});

describe("ItemRuntime", () => {
  const hourglass = { id: "r1", baseId: "hourglass", slot: "relic", rarity: "common", itemLevel: 100, quality: 0.5, extras: [] } as const;

  it("subscribes the equipped relic and unsubscribes on re-equip", () => {
    const hooks = new GameplayHooks();
    const effects = recordingEffects();
    const runtime = new ItemRuntime(hooks, effects);
    runtime.equip({ ...EMPTY_LOADOUT, relic: { ...hourglass, extras: [] } });
    hooks.emit("onRoomEnter", { roomId: "r", roomType: "combat" });
    expect(effects.calls).toEqual(["shield:1"]);
    runtime.equip({ ...EMPTY_LOADOUT, relic: null });
    expect(hooks.count("onRoomEnter")).toBe(0);
  });

  it("scales relic effects with item level", () => {
    const hooks = new GameplayHooks();
    const effects = recordingEffects();
    new ItemRuntime(hooks, effects).equip({ ...EMPTY_LOADOUT, relic: { ...hourglass, extras: [], itemLevel: 500, rarity: "legendary" } });
    hooks.emit("onRoomEnter", { roomId: "r", roomType: "combat" });
    expect(effects.calls).toEqual(["shield:4"]);
  });
});

describe("RunState builds", () => {
  it("applies stat talents through the stat pipeline", () => {
    const run = RunState.start({ hero: DEFAULT_HERO_PROFILE, runId: null, seed: "BUILD", spec: "storm" });
    run.addTalentPoint();
    run.addTalentPoint();
    expect(run.spendTalentPoint("hardy")).toBe(true);
    expect(run.spendTalentPoint("hardy")).toBe(true);
    expect(run.getMaxHealth()).toBe(DEFAULT_HERO_PROFILE.stats.maxHealth + 2);
    expect(run.spendTalentPoint("not-a-thing")).toBe(false);
  });

  it("levels up from XP and grants talent points", () => {
    const run = RunState.start({ hero: DEFAULT_HERO_PROFILE, runId: null, seed: "XP" });
    const needed = run.getXpToNextLevel();
    expect(run.addXp(needed - 1)).toBe(0);
    expect(run.addXp(1)).toBe(1);
    expect(run.getLevel()).toBe(2);
    expect(run.getTalentPoints()).toBe(1);
  });

  it("only spends talent points on open tiers", () => {
    const run = RunState.start({ hero: DEFAULT_HERO_PROFILE, runId: null, seed: "TALENT" });
    for (let point = 0; point < 4; point += 1) run.addTalentPoint();
    expect(run.spendTalentPoint("evasion")).toBe(false);
    for (const nodeId of ["fleet", "fleet", "fleet"]) expect(run.spendTalentPoint(nodeId)).toBe(true);
    expect(run.spendTalentPoint("evasion")).toBe(true);
    expect(run.getStat("dodgeCooldown")).toBeCloseTo((DEFAULT_HERO_PROFILE.baseStats?.dodgeCooldown ?? 900) * 0.85);
  });

  it("a shield absorbs one hit", () => {
    const run = RunState.start({ hero: DEFAULT_HERO_PROFILE, runId: null, seed: "SHIELD" });
    run.addShield(1);
    run.takeDamage(2);
    expect(run.getHealth()).toBe(DEFAULT_HERO_PROFILE.stats.maxHealth);
    run.takeDamage(1);
    expect(run.getHealth()).toBe(DEFAULT_HERO_PROFILE.stats.maxHealth - 1);
  });
});
