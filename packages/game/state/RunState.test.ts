import { beforeEach, describe, expect, it } from "vitest";
import { RunState } from "./RunState";
import { EMPTY_LOADOUT } from "../shared/loot/items";
import { EventBus } from "../EventBus";
import { DEFAULT_HERO_PROFILE } from "../content/heroes";
import { TALENT_POINT_CAP } from "../content/talents";
import { generateFloor } from "../shared/dungeon/generateFloor";
import type { CheckpointRequest } from "../shared/validation/checkpoints";

function startRun(runId: string | null = null, seed = "TESTSEED"): RunState {
  return RunState.start({ hero: DEFAULT_HERO_PROFILE, runId, seed });
}

describe("RunState", () => {
  beforeEach(() => {
    RunState.clearForTests();
  });

  it("get() works before any run was started", () => {
    expect(RunState.get().getHealth()).toBe(DEFAULT_HERO_PROFILE.stats.maxHealth);
  });

  it("starts from the hero base stats", () => {
    const run = startRun("session-1");
    expect(run.getRunId()).toBe("session-1");
    expect(run.getStat("moveSpeed")).toBe(DEFAULT_HERO_PROFILE.stats.speed);
    expect(run.getHealth()).toBe(DEFAULT_HERO_PROFILE.stats.maxHealth);
    expect(run.seed).toBe("TESTSEED");
  });

  it("a new run keeps nothing from the old one", () => {
    startRun("first").recordKill(false);
    const next = startRun(null);
    expect(next.getScore()).toBe(0);
    expect(next.getRunId()).toBeNull();
  });

  it("same seed gives the same rolls", () => {
    const first = startRun(null, "SAME").rng.stream("loot").next();
    const second = startRun(null, "SAME").rng.stream("loot").next();
    expect(first).toBe(second);
  });

  it("damage never drops health below zero", () => {
    const run = startRun();
    run.takeDamage(999);
    expect(run.getHealth()).toBe(0);
    expect(run.isDead()).toBe(true);
  });

  it("emits onDamaged through gameplay hooks", () => {
    const run = startRun();
    let received = 0;
    run.hooks.on("onDamaged", (context) => {
      received = context.amount;
    });
    run.takeDamage(1, "slime");
    expect(received).toBe(1);
  });

  it("starts on floor 1 in the start room of the seed's plan", () => {
    const run = startRun(null, "FLOORSEED");
    expect(run.getFloor()).toBe(1);
    expect(run.getFloorPlan()).toEqual(generateFloor("FLOORSEED", 1));
    expect(run.getCurrentRoomId()).toBe(run.getFloorPlan().startRoomId);
    expect(run.isRoomCleared(run.getCurrentRoomId())).toBe(true);
  });

  it("tracks visited and cleared rooms", () => {
    const run = startRun();
    const other = run.getFloorPlan().rooms.find((room) => room.type !== "start");
    if (other === undefined) throw new Error("plan has only a start room");
    run.enterRoom(other.id);
    expect(run.isRoomVisited(other.id)).toBe(true);
    expect(run.clearRoom(other.id)).toBe(true);
    expect(run.clearRoom(other.id)).toBe(false);
    expect(run.getRoomsCleared()).toBe(1);
  });

  it("advances floors deterministically from the run seed", () => {
    const run = startRun(null, "FLOORSEED");
    let floorStarted = 0;
    run.hooks.on("onFloorStart", (context) => {
      floorStarted = context.floor;
    });
    run.advanceFloor();
    expect(run.getFloor()).toBe(2);
    expect(floorStarted).toBe(2);
    expect(run.getFloorPlan()).toEqual(generateFloor("FLOORSEED", 2));
    expect(run.getFloorsCleared()).toBe(1);
    run.advanceFloor();
    expect(run.isCampaignFinale()).toBe(true);
    // Endless: the campaign's last floor is not the end of the run.
    expect(run.isFinalFloor()).toBe(false);
  });

  it("victory does not count the floor as cleared; its portal does", () => {
    const run = startRun();
    run.advanceFloor();
    run.advanceFloor();
    run.markVictory();
    expect(run.isVictory()).toBe(true);
    expect(run.getFloorsCleared()).toBe(2);
    run.advanceFloor();
    expect(run.getFloor()).toBe(4);
    expect(run.toRunLog().floorsCleared).toBe(3);
  });

  it("talents feed the stat pipeline", () => {
    const run = startRun();
    expect(run.spendTalentPoint("fleet")).toBe(false);
    run.addTalentPoint();
    expect(run.spendTalentPoint("fleet")).toBe(true);
    expect(run.getStat("moveSpeed")).toBeCloseTo(DEFAULT_HERO_PROFILE.stats.speed * 1.08);
  });

  it("extra health raises max health and heals by the same amount", () => {
    const run = startRun();
    run.takeDamage(1);
    run.addTalentPoint();
    // Hardy sits in the Storm path's first tier: open to every spec.
    expect(run.spendTalentPoint("hardy")).toBe(true);
    expect(run.getMaxHealth()).toBe(DEFAULT_HERO_PROFILE.stats.maxHealth + 1);
    expect(run.getHealth()).toBe(DEFAULT_HERO_PROFILE.stats.maxHealth);
  });

  it("gold cannot be overspent", () => {
    const run = startRun();
    run.addGold(10);
    expect(run.spendGold(11)).toBe(false);
    expect(run.spendGold(10)).toBe(true);
    expect(run.getGold()).toBe(0);
  });

  it("scores from the shared rules and logs kills per room", () => {
    const run = startRun(null, "LOGSEED");
    run.recordKill(false);
    run.recordKill(false);
    expect(run.getScore()).toBe(20);
    const log = run.toRunLog();
    expect(log.rooms[0]).toMatchObject({ floor: 1, roomId: run.getFloorPlan().startRoomId, kills: 2 });
    expect(log.clientScore).toBe(20);
  });

  it("logs talent spends with the level they were taken at", () => {
    const run = startRun();
    run.recordBossKill();
    run.addTalentPoint();
    run.addTalentPoint();
    expect(run.spendTalentPoint("keen_edge")).toBe(true);
    expect(run.spendTalentPoint("lethal")).toBe(false);
    const log = run.toRunLog();
    expect(log.floorReached).toBe(1);
    expect(log.bossesKilled).toBe(1);
    expect(log.talents).toEqual([{ nodeId: "keen_edge", level: 1 }]);
    expect(log.victory).toBe(false);
  });

  it("stops earning talent points at the cap", () => {
    const run = startRun();
    for (let point = 0; point < TALENT_POINT_CAP + 5; point += 1) run.addTalentPoint();
    expect(run.getTalentPoints()).toBe(TALENT_POINT_CAP);
    expect(run.getTalentPointsToEarn()).toBe(0);
  });

  it("puts the capstone ability on the run once learned", () => {
    const run = startRun();
    for (let point = 0; point < TALENT_POINT_CAP; point += 1) run.addTalentPoint();
    for (const nodeId of ["keen_edge", "keen_edge", "keen_edge", "fleet", "fleet", "fleet", "serrated_stars", "serrated_stars"]) expect(run.spendTalentPoint(nodeId)).toBe(true);
    expect(run.spendTalentPoint("shadow_footwork", "reflex")).toBe(true);
    expect(run.getTalentChoice("shadow_footwork")).toBe("reflex");
    for (const nodeId of ["evasion", "evasion", "lethal"]) expect(run.spendTalentPoint(nodeId)).toBe(true);
    expect(run.getAbility()).toBeNull();
    expect(run.spendTalentPoint("shadow_clone")).toBe(true);
    expect(run.getAbility()).toBe("shadow_clone");
  });
});

describe("RunState floor seeds and checkpoints", () => {
  beforeEach(() => {
    RunState.clearForTests();
  });

  it("generates floors from the server's floor seeds on ranked runs", async () => {
    const sent: CheckpointRequest[] = [];
    const run = RunState.start({
      hero: DEFAULT_HERO_PROFILE,
      runId: "run-1",
      seed: "RNGSEED",
      floorSeed: "FLOOR1",
      sendCheckpoint: async (checkpoint) => {
        sent.push(checkpoint);
        return checkpoint.kind === "clear" ? { nextFloorSeed: "FLOOR2" } : {};
      },
    });
    expect(run.getFloorPlan()).toEqual(generateFloor("FLOOR1", 1));

    const room = run.getFloorPlan().rooms.find((candidate) => candidate.id !== run.getFloorPlan().startRoomId);
    if (room === undefined) throw new Error("floor too small");
    run.enterRoom(room.id);
    run.clearRoom(room.id);
    await run.flushCheckpoints();
    expect(sent.map((checkpoint) => [checkpoint.seq, checkpoint.kind, checkpoint.roomId])).toEqual([
      [0, "enter", room.id],
      [1, "clear", room.id],
    ]);

    run.advanceFloor();
    expect(run.getFloorPlan()).toEqual(generateFloor("FLOOR2", 2));
    expect(run.isRanked()).toBe(true);
  });

  it("becomes unranked when a floor seed never arrived", () => {
    const run = RunState.start({ hero: DEFAULT_HERO_PROFILE, runId: "run-1", seed: "RNGSEED", floorSeed: "FLOOR1", sendCheckpoint: async () => ({}) });
    run.advanceFloor();
    expect(run.isRanked()).toBe(false);
  });

  it("keeps generating offline floors from the run seed", () => {
    const run = startRun(null, "OFFLINE");
    expect(run.getFloorPlan()).toEqual(generateFloor("OFFLINE", 1));
    run.advanceFloor();
    expect(run.getFloorPlan()).toEqual(generateFloor("OFFLINE", 2));
    expect(run.isRanked()).toBe(false);
  });
});

describe("RunState behavior counters", () => {
  beforeEach(() => {
    RunState.clearForTests();
  });

  it("counts attacks, hits, dodges and damage in the current room's log entry", () => {
    const run = startRun();
    const room = run.getFloorPlan().rooms.find((candidate) => candidate.id !== run.getFloorPlan().startRoomId);
    if (room === undefined) throw new Error("floor too small");
    run.enterRoom(room.id);
    run.recordAttack();
    run.recordAttack();
    run.recordHit();
    run.recordDodge();
    run.takeDamage(2);
    const entry = run.toRunLog().rooms.find((candidate) => candidate.roomId === room.id);
    expect(entry).toMatchObject({ attacks: 2, hits: 1, dodges: 1 });
    expect(entry?.damageTaken).toBeGreaterThan(0);
  });
});

describe("RunState medals", () => {
  beforeEach(() => {
    RunState.clearForTests();
  });

  it("logs medals in the room and sends their counts with the clear checkpoint", async () => {
    const sent: CheckpointRequest[] = [];
    const run = RunState.start({
      hero: DEFAULT_HERO_PROFILE,
      runId: "run-1",
      seed: "RNGSEED",
      floorSeed: "FLOOR1",
      sendCheckpoint: async (checkpoint) => {
        sent.push(checkpoint);
        return {};
      },
    });
    const room = run.getFloorPlan().rooms.find((candidate) => candidate.waves.length > 0 && candidate.type !== "boss");
    if (room === undefined) throw new Error("no combat room");
    run.enterRoom(room.id);
    run.recordKill(false);
    run.recordKill(false);
    run.clearRoom(room.id);
    await run.flushCheckpoints();

    const entry = run.toRunLog().rooms.find((candidate) => candidate.roomId === room.id);
    expect(entry?.medals.map((event) => event.medal)).toEqual(["double_slash", "untouchable"]);
    expect(run.getMedals()).toEqual({ double_slash: 1, untouchable: 1 });
    expect(sent[0]?.medals).toBeUndefined();
    expect(sent[1]).toMatchObject({ kind: "clear", medals: { double_slash: 1, untouchable: 1 } });
  });

  it("damage after a room's clear stays out of its log entry", () => {
    const run = startRun();
    const room = run.getFloorPlan().rooms.find((candidate) => candidate.waves.length > 0 && candidate.type !== "boss");
    if (room === undefined) throw new Error("no combat room");
    run.enterRoom(room.id);
    run.recordKill(false);
    run.clearRoom(room.id);
    run.takeDamage(2);

    const entry = run.toRunLog().rooms.find((candidate) => candidate.roomId === room.id);
    expect(entry?.medals.map((event) => event.medal)).toEqual(["untouchable"]);
    expect(entry?.damageTaken).toBe(0);
    expect(run.toRunLog().damageTaken).toBeGreaterThan(0);
  });

  it("a shield-absorbed hit keeps the room untouchable", () => {
    const run = startRun();
    const room = run.getFloorPlan().rooms.find((candidate) => candidate.waves.length > 0 && candidate.type !== "boss");
    if (room === undefined) throw new Error("no combat room");
    run.enterRoom(room.id);
    run.addShield(1);
    run.takeDamage(5);
    run.clearRoom(room.id);
    expect(run.getMedals()).toEqual({ untouchable: 1 });
  });
});

describe("RunState loot", () => {
  beforeEach(() => {
    RunState.clearForTests();
  });

  const katana = { id: "item-1", baseId: "katana", slot: "weapon", rarity: "common", itemLevel: 100, quality: 0.5, extras: [] } as const;

  it("applies the equipped weapon's stats and keeps the tier", () => {
    const unarmed = startRun().getStat("meleeDamage");
    const run = RunState.start({ hero: DEFAULT_HERO_PROFILE, runId: null, tier: 3, loadout: { ...EMPTY_LOADOUT, weapon: { ...katana, extras: [] } } });
    expect(run.tier).toBe(3);
    expect(run.getStat("meleeDamage")).toBeCloseTo(unarmed + 0.6, 2);
    expect(run.getModifiers().every((modifier) => modifier.source === "item:weapon")).toBe(true);
    expect(startRun().tier).toBe(1);
    expect(RunState.start({ hero: DEFAULT_HERO_PROFILE, runId: null, tier: 42 }).tier).toBe(5);
  });

  it("setLoadout swaps gear mid-run: stats follow and loadout-changed fires", () => {
    let changes = 0;
    const listener = () => {
      changes += 1;
    };
    EventBus.on("loadout-changed", listener);
    const unarmed = startRun().getStat("meleeDamage");
    const run = RunState.start({ hero: DEFAULT_HERO_PROFILE, runId: null, mode: "standard" });
    run.setLoadout({ ...EMPTY_LOADOUT, weapon: { ...katana, extras: [] } });
    expect(run.getStat("meleeDamage")).toBeCloseTo(unarmed + 0.6, 2);
    expect(run.loadout.weapon?.id).toBe("item-1");
    run.setLoadout(EMPTY_LOADOUT);
    expect(run.getStat("meleeDamage")).toBeCloseTo(unarmed, 5);
    expect(run.getModifiers().some((modifier) => modifier.source.startsWith("item:"))).toBe(false);
    expect(changes).toBe(2);
    expect(run.mode).toBe("standard");
    expect(RunState.start({ hero: DEFAULT_HERO_PROFILE, runId: null, mode: "daily" }).mode).toBe("daily");
    EventBus.removeListener("loadout-changed", listener);
  });

  it("banks a floor's drops once when its boss clear returns them", async () => {
    const banked: number[] = [];
    const listener = (floor: number) => banked.push(floor);
    EventBus.on("loot-banked", listener);
    const drop = { baseId: "katana", slot: "weapon", rarity: "rare", itemLevel: 50, quality: 0.5, extras: [] } as const;
    const run = RunState.start({
      hero: DEFAULT_HERO_PROFILE,
      runId: "run-1",
      seed: "RNGSEED",
      floorSeed: "FLOOR1",
      sendCheckpoint: async (checkpoint) => (checkpoint.kind === "clear" ? { floorDrops: [{ ...drop, extras: [] }] } : {}),
    });
    const room = run.getFloorPlan().rooms.find((candidate) => candidate.id !== run.getFloorPlan().startRoomId);
    if (room === undefined) throw new Error("floor too small");
    run.enterRoom(room.id);
    run.clearRoom(room.id);
    await run.flushCheckpoints();
    EventBus.removeListener("loot-banked", listener);
    expect(run.getBankedFloors()).toEqual([{ floor: 1, drops: [{ ...drop, extras: [] }] }]);
    expect(banked).toEqual([1]);
  });

  it("drops a revealed item from its carrier and remembers it was picked up", async () => {
    const drop = { baseId: "katana", slot: "weapon", rarity: "rare", itemLevel: 50, quality: 0.5, extras: [] } as const;
    const fallen: number[] = [];
    const listener = (items: readonly unknown[]) => fallen.push(items.length);
    EventBus.on("loot-dropped", listener);
    const run = RunState.start({
      hero: DEFAULT_HERO_PROFILE,
      runId: "run-2",
      seed: "RNGSEED",
      floorSeed: "FLOOR1",
      sendCheckpoint: async (checkpoint) =>
        checkpoint.kind === "enter" ? { roomDrops: [{ wave: 0, slot: 0, item: { ...drop, extras: [] } }] } : {},
    });
    const room = run.getFloorPlan().rooms.find((candidate) => candidate.waves.length > 0);
    if (room === undefined) throw new Error("no fighting room");
    // The carrier dies before the reply lands: the item falls where it died once it does.
    run.enterRoom(room.id);
    expect(run.dropCarriedLoot({ roomId: room.id, wave: 0, slot: 0 }, 12, 34)).toEqual([]);
    await run.flushCheckpoints();
    EventBus.removeListener("loot-dropped", listener);
    expect(fallen).toEqual([1]);
    run.pickUpItem({ ...drop, extras: [] });
    expect(run.getPickedUp()).toEqual([{ ...drop, extras: [] }]);
    expect(run.getPickedUp(2)).toEqual([]);
  });
});
