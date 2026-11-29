import { describe, expect, it } from "vitest";
import { CHECKPOINT_RETRY_DELAYS_MS, CheckpointQueue, type CheckpointReply } from "./CheckpointQueue";
import type { CheckpointRequest } from "../shared/validation/checkpoints";

const instant = (): Promise<void> => Promise.resolve();

describe("CheckpointQueue", () => {
  it("sends checkpoints in order with increasing seq", async () => {
    const sent: CheckpointRequest[] = [];
    const queue = new CheckpointQueue({
      send: async (checkpoint) => {
        sent.push(checkpoint);
        return {};
      },
      onFloorSeed: () => undefined,
      onFailure: () => undefined,
      wait: instant,
    });
    queue.push("enter", 1, "r1_0");
    queue.push("clear", 1, "r1_0");
    await queue.flush();
    expect(sent).toEqual([
      { seq: 0, kind: "enter", floor: 1, roomId: "r1_0" },
      { seq: 1, kind: "clear", floor: 1, roomId: "r1_0" },
    ]);
  });

  it("passes a revealed floor seed on for the next floor", async () => {
    const seeds: Array<[number, string]> = [];
    const queue = new CheckpointQueue({
      send: async (): Promise<CheckpointReply> => ({ nextFloorSeed: "FLOOR2" }),
      onFloorSeed: (floor, seed) => seeds.push([floor, seed]),
      onFailure: () => undefined,
      wait: instant,
    });
    queue.push("clear", 1, "boss");
    await queue.flush();
    expect(seeds).toEqual([[2, "FLOOR2"]]);
  });

  it("passes a room's revealed drops on with the room it was entered", async () => {
    const item = { baseId: "katana", slot: "weapon", rarity: "rare", itemLevel: 40, quality: 0.5, extras: [] } as const;
    const revealed: Array<[number, string, number]> = [];
    const queue = new CheckpointQueue({
      send: async (checkpoint): Promise<CheckpointReply> =>
        checkpoint.kind === "enter" ? { roomDrops: [{ wave: 0, slot: 1, item: { ...item, extras: [] } }] } : {},
      onFloorSeed: () => undefined,
      onRoomDrops: (floor, roomId, drops) => revealed.push([floor, roomId, drops.length]),
      onFailure: () => undefined,
      wait: instant,
    });
    queue.push("enter", 1, "r1_0");
    queue.push("clear", 1, "r1_0");
    await queue.flush();
    expect(revealed).toEqual([[1, "r1_0", 1]]);
  });

  it("retries a failed checkpoint, then succeeds", async () => {
    let calls = 0;
    const queue = new CheckpointQueue({
      send: async () => {
        calls += 1;
        if (calls < 3) throw new Error("offline");
        return {};
      },
      onFloorSeed: () => undefined,
      onFailure: () => {
        throw new Error("should not fail");
      },
      wait: instant,
    });
    queue.push("enter", 1, "r1_0");
    await queue.flush();
    expect(calls).toBe(3);
    expect(queue.hasFailed).toBe(false);
  });

  it("gives up after the retries and stops sending", async () => {
    let calls = 0;
    let failures = 0;
    const queue = new CheckpointQueue({
      send: async () => {
        calls += 1;
        return null;
      },
      onFloorSeed: () => undefined,
      onFailure: () => {
        failures += 1;
      },
      wait: instant,
    });
    queue.push("enter", 1, "r1_0");
    queue.push("clear", 1, "r1_0");
    await queue.flush();
    expect(calls).toBe(CHECKPOINT_RETRY_DELAYS_MS.length + 1);
    expect(failures).toBe(1);
    expect(queue.hasFailed).toBe(true);
  });

  it("stops at once when the server refuses a checkpoint", async () => {
    let calls = 0;
    let failures = 0;
    const queue = new CheckpointQueue({
      send: async () => {
        calls += 1;
        return { refused: true };
      },
      onFloorSeed: () => undefined,
      onFailure: () => {
        failures += 1;
      },
      wait: instant,
    });
    queue.push("enter", 1, "r9_9");
    queue.push("clear", 1, "r9_9");
    await queue.flush();
    expect(calls).toBe(1);
    expect(failures).toBe(1);
  });
});
