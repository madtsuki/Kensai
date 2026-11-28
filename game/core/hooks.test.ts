import { describe, expect, it } from "vitest";
import { GameplayHooks } from "./hooks";

describe("GameplayHooks", () => {
  it("runs handlers by priority, then subscription order", () => {
    const hooks = new GameplayHooks();
    const order: string[] = [];
    hooks.on("onKill", () => order.push("late"), 10);
    hooks.on("onKill", () => order.push("first-default"));
    hooks.on("onKill", () => order.push("early"), -5);
    hooks.on("onKill", () => order.push("second-default"));
    hooks.emit("onKill", { targetId: "t", enemyId: "slime", x: 0, y: 0 });
    expect(order).toEqual(["early", "first-default", "second-default", "late"]);
  });

  it("unsubscribes via the returned function", () => {
    const hooks = new GameplayHooks();
    let calls = 0;
    const remove = hooks.on("onDodge", () => {
      calls += 1;
    });
    hooks.emit("onDodge", { x: 0, y: 0 });
    remove();
    hooks.emit("onDodge", { x: 0, y: 0 });
    expect(calls).toBe(1);
  });

  it("registers and removes a handler set", () => {
    const hooks = new GameplayHooks();
    const remove = hooks.register({ onHit: () => undefined, onRoomClear: () => undefined });
    expect(hooks.count("onHit")).toBe(1);
    expect(hooks.count("onRoomClear")).toBe(1);
    remove();
    expect(hooks.count("onHit")).toBe(0);
    expect(hooks.count("onRoomClear")).toBe(0);
  });

  it("passes the context through", () => {
    const hooks = new GameplayHooks();
    let received = 0;
    hooks.on("onPickup", (context) => {
      received = context.amount;
    });
    hooks.emit("onPickup", { kind: "gold", amount: 7 });
    expect(received).toBe(7);
  });
});
