import { describe, expect, it } from "vitest";
import { BossBrain, type BossPhase } from "./BossBrain";
import { BOSSES, THEME_BOSSES, getBoss } from "../content/bosses";
import { FLOOR_THEMES } from "../shared/dungeon/types";
import { MONSTER_PROFILES } from "../content/enemies/monsters";

const PHASES: BossPhase[] = [
  {
    fromHpFraction: 1,
    restMs: 100,
    moveSpeedMultiplier: 1,
    patterns: [
      { kind: "slam", radius: 50, damage: 1, windupMs: 100, activeMs: 50, recoverMs: 100 },
      { kind: "dash", speed: 300, windupMs: 100, activeMs: 50, recoverMs: 100 },
    ],
  },
  {
    fromHpFraction: 0.5,
    restMs: 50,
    moveSpeedMultiplier: 1.5,
    onEnterSummon: { enemyId: "slime", count: 2 },
    patterns: [{ kind: "fan", count: 3, spread: 1, speed: 100, damage: 1, volleys: 1, windupMs: 50, activeMs: 50, recoverMs: 50 }],
  },
];

function run(brain: BossBrain, untilMs: number, hpFraction: (now: number) => number) {
  const events: string[] = [];
  for (let now = 0; now <= untilMs; now += 10) {
    const output = brain.update(now, hpFraction(now));
    if (output.enteredPhase !== null) events.push(`phase${output.enteredPhase}`);
    if (output.telegraphStarted) events.push(`tele:${output.pattern?.kind}`);
    if (output.activeStarted) events.push(`go:${output.pattern?.kind}`);
  }
  return events;
}

describe("BossBrain", () => {
  it("cycles patterns in order with telegraphs before each", () => {
    const events = run(new BossBrain(PHASES), 1000, () => 1);
    expect(events.slice(0, 5)).toEqual(["phase0", "tele:slam", "go:slam", "tele:dash", "go:dash"]);
  });

  it("enters later phases at HP thresholds and interrupts the current pattern", () => {
    const events = run(new BossBrain(PHASES), 800, (now) => (now < 150 ? 1 : 0.4));
    expect(events).toContain("phase1");
    const afterPhase = events.slice(events.indexOf("phase1") + 1);
    expect(afterPhase[0]).toBe("tele:fan");
  });

  it("jumps straight to the deepest phase reached", () => {
    const brain = new BossBrain(PHASES);
    expect(brain.update(0, 0.1).enteredPhase).toBe(1);
  });

  it("picks up a windup where it stopped after the game was frozen", () => {
    const brain = new BossBrain(PHASES);
    brain.update(0, 1);
    expect(brain.update(100, 1).telegraphStarted).toBe(true);
    // Paused 10 s, 20 ms into a 100 ms windup.
    brain.shiftTime(10_000);
    expect(brain.update(10_120, 1).state).toBe("telegraph");
    expect(brain.update(10_200, 1).activeStarted).toBe(true);
  });
});

describe("boss content", () => {
  it("every theme has a boss and every boss is valid", () => {
    for (const theme of FLOOR_THEMES) expect(getBoss(THEME_BOSSES[theme])).toBeDefined();
    for (const boss of BOSSES) {
      expect(boss.phases[0]?.fromHpFraction).toBe(1);
      for (let index = 1; index < boss.phases.length; index += 1) {
        expect(boss.phases[index]?.fromHpFraction ?? 1).toBeLessThan(boss.phases[index - 1]?.fromHpFraction ?? 0);
      }
      for (const phase of boss.phases) {
        expect(phase.patterns.length).toBeGreaterThan(0);
        for (const pattern of phase.patterns) {
          if (pattern.kind === "summon") expect(MONSTER_PROFILES[pattern.enemyId]).toBeDefined();
        }
        if (phase.onEnterSummon) expect(MONSTER_PROFILES[phase.onEnterSummon.enemyId]).toBeDefined();
      }
    }
  });
});
