import { describe, expect, it, vi } from "vitest";
import { EventBus } from "./EventBus";

describe("EventBus", () => {
  it("delivers typed arguments and removes a single listener", () => {
    const first = vi.fn();
    const second = vi.fn();
    EventBus.on("game-over", first);
    EventBus.on("game-over", second);

    EventBus.emit("game-over", 42, 3);
    expect(first).toHaveBeenCalledWith(42, 3);
    expect(second).toHaveBeenCalledWith(42, 3);

    EventBus.removeListener("game-over", first);
    EventBus.emit("game-over", 1, null);
    expect(first).toHaveBeenCalledTimes(1);
    expect(second).toHaveBeenCalledTimes(2);

    EventBus.removeListener("game-over");
    expect(EventBus.listenerCount("game-over")).toBe(0);
  });

  it("binds the provided context", () => {
    const target = {
      calls: 0,
      onChange(this: { calls: number }) {
        this.calls += 1;
      },
    };
    EventBus.on("game-state-changed", target.onChange, target);
    EventBus.emit("game-state-changed");
    expect(target.calls).toBe(1);
    EventBus.removeListener("game-state-changed", target.onChange);
  });

  it("tolerates a listener removing itself during emit", () => {
    const selfRemoving = vi.fn(() => EventBus.removeListener("pause-quit", selfRemoving));
    const other = vi.fn();
    EventBus.on("pause-quit", selfRemoving);
    EventBus.on("pause-quit", other);
    EventBus.emit("pause-quit");
    expect(other).toHaveBeenCalledTimes(1);
    EventBus.removeListener("pause-quit");
  });
});
