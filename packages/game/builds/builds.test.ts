import { describe, expect, it } from "vitest";
import { createRng } from "../core/rng";
import { GameplayHooks } from "../core/hooks";
import { AUGMENTS, getAugment, type AugmentDefinition } from "../content/augments";
import { draftWeight, isMaxed, rollDraft } from "./draft";
import { AugmentRuntime } from "./AugmentRuntime";
import { ItemRuntime } from "./ItemRuntime";
import { EMPTY_LOADOUT } from "../shared/loot/items";
import type { AugmentEffects } from "./effects";
import { STATUS_RULES, StatusEffectSet } from "../combat/StatusEffects";
import { RunState } from "../state/RunState";
import { DEFAULT_HERO_PROFILE } from "../content/heroes";

function requireAugment(id: string): AugmentDefinition {
  const augment = getAugment(id);
  if (augment === undefined) throw new Error(`missing augment ${id}`);
  return augment;
}

describe("rollDraft", () => {
  it("offers distinct augments, deterministic per rng state", () => {
    const first = rollDraft(createRng("draft"), new Map()).map((augment) => augment.id);
    const second = rollDraft(createRng("draft"), new Map()).map((augment) => augment.id);
    expect(first).toEqual(second);
    expect(new Set(first).size).toBe(3);
  });

  it("respects the minimum rarity", () => {
    for (let seed = 0; seed < 30; seed += 1) {
      for (const augment of rollDraft(createRng(`boss${seed}`), new Map(), { minRarity: "epic" })) {
        expect(["epic", "legendary"]).toContain(augment.rarity);
      }
    }
  });

  it("never offers maxed augments", () => {
    const owned = new Map(AUGMENTS.filter((augment) => augment.id !== "vitality").map((augment) => [augment.id, augment.maxStacks]));
    const offers = rollDraft(createRng("maxed"), owned);
    expect(offers.map((augment) => augment.id)).toEqual(["vitality"]);
    expect(isMaxed(requireAugment("reflex"), new Map([["reflex", 1]]))).toBe(true);
  });

  it("weights augments sharing owned tags higher", () => {
    const venom = requireAugment("venom");
    const base = draftWeight(venom, new Map());
    const synergy = draftWeight(venom, new Map([["ember", 1], ["heavy_kunai", 2]]));
    expect(synergy).toBeGreaterThan(base);
  });
});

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
});

function recordingEffects(): AugmentEffects & { readonly calls: string[] } {
  const calls: string[] = [];
  return {
    calls,
    rng: createRng("effects"),
    damageInRadius: (...args) => calls.push(`radius:${args[3]}`),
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

describe("AugmentRuntime", () => {
  it("dispatches augment hooks with the current stacks and resyncs", () => {
    const hooks = new GameplayHooks();
    const effects = recordingEffects();
    const runtime = new AugmentRuntime(hooks, effects);
    runtime.sync(new Map([["greed", 2], ["bleeding_edge", 1]]));

    hooks.emit("onKill", { targetId: "a", enemyId: "slime", x: 0, y: 0 });
    hooks.emit("onHit", { targetId: "b", damage: 1, isCrit: false, source: "melee", x: 0, y: 0 });
    hooks.emit("onHit", { targetId: "c", damage: 1, isCrit: false, source: "ranged", x: 0, y: 0 });
    expect(effects.calls).toEqual(["gold:2", "status:b:bleed:1"]);

    runtime.sync(new Map([["greed", 3]]));
    hooks.emit("onKill", { targetId: "a", enemyId: "slime", x: 0, y: 0 });
    expect(effects.calls.at(-1)).toBe("gold:3");
    expect(hooks.count("onHit")).toBe(0);
  });

  it("runs augment handlers after base handlers", () => {
    const hooks = new GameplayHooks();
    const order: string[] = [];
    hooks.on("onRoomClear", () => order.push("base"));
    const effects = recordingEffects();
    new AugmentRuntime(hooks, { ...effects, healPlayer: () => order.push("augment") }).sync(new Map([["second_wind", 1]]));
    hooks.emit("onRoomClear", { roomId: "r", roomType: "combat" });
    expect(order).toEqual(["base", "augment"]);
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
  it("applies augment stats and caps stacks", () => {
    const run = RunState.start({ hero: DEFAULT_HERO_PROFILE, runId: null, seed: "BUILD" });
    expect(run.addAugment("glass_cannon")).toBe(true);
    expect(run.addAugment("glass_cannon")).toBe(false);
    expect(run.getStat("meleeDamage")).toBeCloseTo(1.6);
    expect(run.getMaxHealth()).toBe(DEFAULT_HERO_PROFILE.stats.maxHealth - 1);
    expect(run.addAugment("not-a-thing")).toBe(false);
  });

  it("levels up from XP and grants talent points", () => {
    const run = RunState.start({ hero: DEFAULT_HERO_PROFILE, runId: null, seed: "XP" });
    const needed = run.getXpToNextLevel();
    expect(run.addXp(needed - 1)).toBe(0);
    expect(run.addXp(1)).toBe(1);
    expect(run.getLevel()).toBe(2);
    expect(run.getTalentPoints()).toBe(1);
  });

  it("only spends talent points on unlocked nodes", () => {
    const run = RunState.start({ hero: DEFAULT_HERO_PROFILE, runId: null, seed: "TALENT" });
    run.addTalentPoint();
    run.addTalentPoint();
    expect(run.spendTalentPoint("blade_dance")).toBe(false);
    expect(run.spendTalentPoint("swift")).toBe(true);
    expect(run.spendTalentPoint("blade_dance")).toBe(true);
    expect(run.getStat("attackSpeed")).toBeCloseTo(1.1);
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
