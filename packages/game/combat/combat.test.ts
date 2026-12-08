import { describe, expect, it } from "vitest";
import { createRng } from "../core/rng";
import { applyArmor, rollDamage } from "./Damage";
import { angleDifference, isInArc, knockbackVelocity } from "./Hitbox";
import { COMBO_STEPS, COMBO_WINDOW_MS, MeleeCombo } from "./MeleeCombo";
import { EnemyBrain, NOTICE_DURATION_MS, type BrainConfig } from "./EnemyBrain";

describe("rollDamage", () => {
  it("never crits at 0 and always crits at 1", () => {
    const rng = createRng("dmg");
    expect(rollDamage(2, { critChance: 0, critMultiplier: 2 }, rng)).toEqual({ amount: 2, isCrit: false });
    expect(rollDamage(2, { critChance: 1, critMultiplier: 2 }, rng)).toEqual({ amount: 4, isCrit: true });
  });

  it("deals at least 1", () => {
    expect(rollDamage(0.1, { critChance: 0, critMultiplier: 2 }, createRng("x")).amount).toBe(1);
  });

  it("armor reduces but never fully negates", () => {
    expect(applyArmor(2, 0.5)).toBe(1);
    expect(applyArmor(1, 5)).toBeCloseTo(0.5);
  });
});

describe("hitbox geometry", () => {
  const hitbox = { origin: { x: 0, y: 0 }, facing: 0, arc: Math.PI / 2, radius: 40 };

  it("wraps angle differences", () => {
    expect(angleDifference(Math.PI * 0.9, -Math.PI * 0.9)).toBeCloseTo(Math.PI * 0.2);
  });

  it("hits targets inside the arc and range", () => {
    expect(isInArc(hitbox, { x: 30, y: 5 })).toBe(true);
  });

  it("misses targets behind or out of range", () => {
    expect(isInArc(hitbox, { x: -30, y: 0 })).toBe(false);
    expect(isInArc(hitbox, { x: 50, y: 0 })).toBe(false);
  });

  it("counts target radius at the edges", () => {
    expect(isInArc(hitbox, { x: 48, y: 0 }, 10)).toBe(true);
    expect(isInArc(hitbox, { x: 0, y: 0 }, 4)).toBe(true);
  });

  it("knockback points away from the source", () => {
    const push = knockbackVelocity({ x: 0, y: 0 }, { x: 0, y: 10 }, 100);
    expect(push.x).toBeCloseTo(0);
    expect(push.y).toBeCloseTo(100);
  });
});

describe("MeleeCombo", () => {
  it("chains three steps then wraps", () => {
    const combo = new MeleeCombo();
    let now = 0;
    const indexes: number[] = [];
    for (let swing = 0; swing < 4; swing += 1) {
      const step = combo.trySwing(now, 1);
      expect(step).not.toBeNull();
      indexes.push(step?.index ?? -1);
      now += (step?.recoveryMs ?? 0) + 1;
    }
    expect(indexes).toEqual([0, 1, 2, 0]);
  });

  it("blocks swings during recovery", () => {
    const combo = new MeleeCombo();
    combo.trySwing(0, 1);
    expect(combo.trySwing(10, 1)).toBeNull();
  });

  it("resets the combo after the window", () => {
    const combo = new MeleeCombo();
    combo.trySwing(0, 1);
    expect(combo.trySwing(COMBO_WINDOW_MS + 1, 1)?.index).toBe(0);
  });

  it("attack speed shortens recovery", () => {
    const combo = new MeleeCombo();
    const first = COMBO_STEPS[0];
    combo.trySwing(0, 2);
    expect(combo.trySwing((first?.recoveryMs ?? 0) / 2, 2)).not.toBeNull();
  });
});

function runBrain(config: BrainConfig, distances: number[], stepMs = 50): string[] {
  const brain = new EnemyBrain(config);
  return distances.map((distance, index) => {
    const output = brain.update({ now: index * stepMs, distanceToPlayer: distance });
    return output.attackStarted ? `${output.state}!` : output.state;
  });
}

describe("EnemyBrain", () => {
  const chaser: BrainConfig = {
    archetype: "chaser",
    noticeRange: 200,
    attack: { range: 20, windupMs: 100, activeMs: 50, recoverMs: 100, cooldownMs: 500 },
  };

  it("idles until the player is in notice range", () => {
    const brain = new EnemyBrain(chaser);
    expect(brain.update({ now: 0, distanceToPlayer: 500 }).state).toBe("idle");
    expect(brain.update({ now: 10, distanceToPlayer: 150 }).state).toBe("notice");
    expect(brain.update({ now: 10 + NOTICE_DURATION_MS, distanceToPlayer: 150 }).state).toBe("chase");
  });

  it("runs the full attack cycle once per cooldown", () => {
    const states = runBrain(chaser, [...Array(20).keys()].map((index) => (index < 1 ? 100 : 10)));
    expect(states).toContain("telegraph");
    expect(states.filter((state) => state === "attack!")).toHaveLength(1);
    expect(states).toContain("recover");
  });

  it("chasers move toward the player", () => {
    const brain = new EnemyBrain(chaser);
    brain.update({ now: 0, distanceToPlayer: 100 });
    brain.update({ now: NOTICE_DURATION_MS, distanceToPlayer: 100 });
    expect(brain.update({ now: NOTICE_DURATION_MS + 1, distanceToPlayer: 100 }).intent.kind).toBe("moveToward");
  });

  it("shooters back away when crowded and strafe in range", () => {
    const shooter: BrainConfig = {
      archetype: "shooter",
      noticeRange: 300,
      attack: { range: 200, windupMs: 100, activeMs: 50, recoverMs: 100, cooldownMs: 99_999 },
    };
    const brain = new EnemyBrain(shooter);
    brain.update({ now: 0, distanceToPlayer: 150 });
    brain.update({ now: NOTICE_DURATION_MS, distanceToPlayer: 150 });
    // First engaged update starts an attack (cooldown is ready); walk it through.
    let now = NOTICE_DURATION_MS + 1;
    for (let step = 0; step < 10; step += 1) {
      brain.update({ now, distanceToPlayer: 150 });
      now += 100;
    }
    expect(brain.update({ now, distanceToPlayer: 50 }).intent.kind).toBe("moveAway");
    expect(brain.update({ now: now + 1, distanceToPlayer: 150 }).intent.kind).toBe("strafe");
  });

  it("summoners wait while the minion cap is reached", () => {
    const summoner: BrainConfig = {
      archetype: "summoner",
      noticeRange: 300,
      attack: { range: 250, windupMs: 100, activeMs: 50, recoverMs: 100, cooldownMs: 100 },
    };
    const brain = new EnemyBrain(summoner);
    brain.update({ now: 0, distanceToPlayer: 150 });
    brain.update({ now: NOTICE_DURATION_MS, distanceToPlayer: 150 });
    const output = brain.update({ now: NOTICE_DURATION_MS + 1, distanceToPlayer: 150, canSummon: false });
    expect(output.state).toBe("keepDistance");
  });

  it("loses interest when the player gets far away", () => {
    const brain = new EnemyBrain(chaser);
    brain.update({ now: 0, distanceToPlayer: 100 });
    brain.update({ now: NOTICE_DURATION_MS, distanceToPlayer: 100 });
    expect(brain.update({ now: NOTICE_DURATION_MS + 1, distanceToPlayer: 10_000 }).state).toBe("idle");
  });

  it("hunting enemies never lose interest", () => {
    const brain = new EnemyBrain(chaser);
    brain.hunt(0);
    brain.update({ now: NOTICE_DURATION_MS, distanceToPlayer: 10_000 });
    expect(brain.update({ now: NOTICE_DURATION_MS + 1, distanceToPlayer: 10_000 }).state).toBe("chase");
  });

  it("alert wakes an idle enemy", () => {
    const brain = new EnemyBrain(chaser);
    brain.alert(0);
    expect(brain.state).toBe("notice");
  });

  it("does not skip ahead after the game was frozen", () => {
    const brain = new EnemyBrain(chaser);
    brain.alert(0);
    brain.shiftTime(10_000);
    expect(brain.update({ now: 10_000 + NOTICE_DURATION_MS - 1, distanceToPlayer: 10 }).state).toBe("notice");
    expect(brain.update({ now: 10_000 + NOTICE_DURATION_MS, distanceToPlayer: 10 }).state).not.toBe("notice");
  });
});
