import { describe, expect, it } from "vitest";
import { EventEmitter } from "node:events";
import { onSceneTeardown, SCENE_DESTROY_EVENT, SCENE_SHUTDOWN_EVENT } from "./sceneTeardown";

function fakeScene(): { readonly events: EventEmitter } {
  return { events: new EventEmitter() };
}

describe("onSceneTeardown", () => {
  it("cleans up on shutdown", () => {
    const scene = fakeScene();
    let calls = 0;
    onSceneTeardown(scene, () => (calls += 1));
    scene.events.emit(SCENE_SHUTDOWN_EVENT);
    expect(calls).toBe(1);
  });

  it("cleans up when the game is destroyed without a shutdown, and says so", () => {
    const scene = fakeScene();
    const reasons: string[] = [];
    onSceneTeardown(scene, (reason) => reasons.push(reason));
    scene.events.emit(SCENE_DESTROY_EVENT);
    expect(reasons).toEqual(["destroy"]);
  });

  it("reports a normal stop as shutdown", () => {
    const scene = fakeScene();
    const reasons: string[] = [];
    onSceneTeardown(scene, (reason) => reasons.push(reason));
    scene.events.emit(SCENE_SHUTDOWN_EVENT);
    expect(reasons).toEqual(["shutdown"]);
  });

  it("runs once when both fire and leaves no listeners behind", () => {
    const scene = fakeScene();
    let calls = 0;
    onSceneTeardown(scene, () => (calls += 1));
    scene.events.emit(SCENE_SHUTDOWN_EVENT);
    scene.events.emit(SCENE_DESTROY_EVENT);
    expect(calls).toBe(1);
    expect(scene.events.listenerCount(SCENE_SHUTDOWN_EVENT) + scene.events.listenerCount(SCENE_DESTROY_EVENT)).toBe(0);
  });
});
