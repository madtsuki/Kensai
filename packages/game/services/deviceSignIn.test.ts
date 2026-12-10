import { describe, expect, it } from "vitest";
import type { DeviceSignInPoll, DeviceSignInStart } from "./ApiService";
import { DEVICE_SIGN_IN_MESSAGES, MAX_POLL_FAILURES, runDeviceSignIn, type DeviceSignInState } from "./deviceSignIn";

const CODE: DeviceSignInStart = {
  requestId: "11111111-1111-4111-8111-111111111111",
  userCode: "WXYZ1234",
  verificationUri: "https://madtsuki.com/device",
  verificationUriComplete: "https://madtsuki.com/device?user_code=WXYZ1234",
  interval: 5,
  expiresIn: 1800,
};

type PollAnswer = DeviceSignInPoll | null | "throw";

function harness(polls: readonly PollAnswer[], options: { readonly start?: () => Promise<DeviceSignInStart | null>; readonly cancelAfterWaits?: number } = {}) {
  const states: DeviceSignInState[] = [];
  const waits: number[] = [];
  let pollIndex = 0;
  const run = runDeviceSignIn({
    start: options.start ?? (async () => CODE),
    poll: async (requestId) => {
      expect(requestId).toBe(CODE.requestId);
      const answer = polls[pollIndex] ?? { status: "pending" };
      pollIndex += 1;
      if (answer === "throw") throw new Error("network");
      return answer;
    },
    wait: async (ms) => {
      waits.push(ms);
    },
    cancelled: () => options.cancelAfterWaits !== undefined && waits.length >= options.cancelAfterWaits,
    onState: (state) => states.push(state),
  });
  return { run, states, waits };
}

describe("runDeviceSignIn", () => {
  it("shows the code, waits the interval between polls and finishes when approved", async () => {
    const { run, states, waits } = harness([{ status: "pending" }, { status: "pending" }, { status: "approved" }]);
    expect(await run).toEqual({ phase: "signed-in" });
    expect(states.map((state) => state.phase)).toEqual(["starting", "waiting", "signed-in"]);
    expect(states[1]).toEqual({ phase: "waiting", code: CODE });
    expect(waits).toEqual([5000, 5000, 5000]);
  });

  it("slows down when the server says so", async () => {
    const { run, waits } = harness([{ status: "slow_down", interval: 10 }, { status: "approved" }]);
    await run;
    expect(waits).toEqual([5000, 10000]);
  });

  it.each([
    [{ status: "denied" } as const, DEVICE_SIGN_IN_MESSAGES.denied],
    [{ status: "expired" } as const, DEVICE_SIGN_IN_MESSAGES.expired],
    [{ status: "error", error: "account_not_linked" } as const, DEVICE_SIGN_IN_MESSAGES.accountNotLinked],
    [{ status: "error", error: "email_not_found" } as const, DEVICE_SIGN_IN_MESSAGES.noEmail],
  ])("stops with a message on %o", async (answer, message) => {
    const { run } = harness([answer]);
    expect(await run).toEqual({ phase: "failed", message });
  });

  it("rides out a few failed polls, then gives up", async () => {
    expect(await harness(["throw", "throw", { status: "approved" }]).run).toEqual({ phase: "signed-in" });
    const failing = harness(Array.from({ length: MAX_POLL_FAILURES }, (): PollAnswer => "throw"));
    expect(await failing.run).toEqual({ phase: "failed", message: DEVICE_SIGN_IN_MESSAGES.pollFailed });
  });

  it("reports offline and refused starts", async () => {
    expect(await harness([], { start: async () => null }).run).toEqual({ phase: "failed", message: DEVICE_SIGN_IN_MESSAGES.offline });
    const refused = harness([], {
      start: async () => {
        throw new Error("503");
      },
    });
    expect(await refused.run).toEqual({ phase: "failed", message: DEVICE_SIGN_IN_MESSAGES.startFailed });
  });

  it("stops polling once cancelled", async () => {
    const { run, waits } = harness([{ status: "pending" }], { cancelAfterWaits: 2 });
    expect(await run).toEqual({ phase: "cancelled" });
    expect(waits).toHaveLength(2);
  });
});
