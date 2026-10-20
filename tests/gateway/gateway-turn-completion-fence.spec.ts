import assert from "node:assert/strict";
import test from "node:test";

import type { AgentSession, AgentSubmitOptions } from "../../src/agent/index.js";
import { InProcessGateway } from "../../src/gateway/client/InProcessGateway.js";
import { GatewayTurnCompletionFence } from "../../src/gateway/client/GatewayTurnCompletionFence.js";
import type {
  GatewayTurnCompletionFencePort,
  GatewayTurnCompletionHandle,
} from "../../src/gateway/client/GatewayTurnCompletionFencePort.js";
import type { SessionRouter } from "../../src/gateway/SessionRouter.js";
import type { GatewayEvent } from "../../src/gateway/protocol/types.js";

test("GatewayTurnCompletionFence waits for the exact in-flight turn and preserves a newer handle", async () => {
  const fence = new GatewayTurnCompletionFence();
  const first = fence.begin("web:fence", "run-1");
  const firstWait = fence.waitForCompletion("web:fence");
  const second = fence.begin("web:fence", "run-2");

  fence.complete("web:fence", first);
  await firstWait;
  assert.equal(fence.isCurrent("web:fence", second), true);

  let secondSettled = false;
  const secondWait = fence.waitForCompletion("web:fence").then(() => { secondSettled = true; });
  await Promise.resolve();
  assert.equal(secondSettled, false);
  fence.complete("web:fence", second);
  await secondWait;
  assert.equal(fence.isCurrent("web:fence", second), false);
});

test("GatewayTurnCompletionFence cancels only the matching run", () => {
  const fence = new GatewayTurnCompletionFence();
  const handle = fence.begin("web:cancel", "run-current");
  assert.equal(fence.cancel("web:cancel", "wrong", "run-other"), false);
  assert.equal(handle.signal.aborted, false);
  assert.equal(fence.cancel("web:cancel", "stop", "run-current"), true);
  assert.equal(handle.signal.aborted, true);
  assert.equal(handle.signal.reason, "stop");
  fence.complete("web:cancel", handle);
});

test("InProcessGateway ignores an abort for a stale run id", async () => {
  const fence = new GatewayTurnCompletionFence();
  const handle = fence.begin("web:stale", "run-current");
  let abortCalls = 0;
  const gateway = new InProcessGateway({
    abort: async () => { abortCalls += 1; },
    activeTurnRunId: () => "run-current",
  } as unknown as SessionRouter, { turnCompletionFence: fence });

  await gateway.abortTurn({ sessionKey: "web:stale", runId: "run-old" });

  assert.equal(abortCalls, 0);
  assert.equal(handle.signal.aborted, false);
  fence.complete("web:stale", handle);
});

test("InProcessGateway delegates submit drain and abort waiting to an injected completion fence", async () => {
  const calls: string[] = [];
  const handle: GatewayTurnCompletionHandle = {
    runId: "turn-fence",
    signal: new AbortController().signal,
    done: Promise.resolve(),
  };
  const fence: GatewayTurnCompletionFencePort = {
    begin: () => {
      calls.push("begin");
      return handle;
    },
    isCurrent: () => {
      calls.push("current");
      return true;
    },
    cancel: () => { calls.push("cancel"); return true; },
    complete: () => { calls.push("complete"); },
    waitForCompletion: async () => { calls.push("wait"); },
  };
  const activeTurns = new Map<string, string>();
  const session = {
    async *submit(_input: unknown, options: AgentSubmitOptions = {}) {
      const record = options.observation!.record.bind(options.observation);
      options.observation!.record = (...args) => { calls.push(args[1]); record(...args); };
      const turnId = options.turnId ?? "turn-fence";
      yield { type: "input_accepted", sessionId: "web:fence", turnId, messages: [] } as const;
      yield {
        type: "turn_completed",
        sessionId: "web:fence",
        turnId,
        result: {
          type: "success",
          sessionId: "web:fence",
          turnId,
          stopReason: "completed",
          usage: {},
          permissionDenials: [],
          turns: 1,
          startedAt: "2026-09-10T00:00:00.000Z",
          completedAt: "2026-09-10T00:00:01.000Z",
        },
      } as const;
    },
  } as unknown as AgentSession;
  const router = {
    beginTurn(sessionKey: string, runId: string) {
      if (activeTurns.has(sessionKey)) return false;
      activeTurns.set(sessionKey, runId);
      return true;
    },
    endTurn(sessionKey: string) { activeTurns.delete(sessionKey); },
    activeTurnRunId(sessionKey: string) { return activeTurns.get(sessionKey); },
    async getOrCreate() { return session; },
    async abort() { calls.push("router-abort"); },
  } as unknown as SessionRouter;
  const gateway = new InProcessGateway(router, { turnCompletionFence: fence });

  for await (const _event of gateway.submitTurn({
    sessionKey: "web:fence",
    channelKey: "web",
    message: "continue",
    runId: "turn-fence",
  })) {
    // Drain the complete native submit path.
  }
  await gateway.abortTurn({ sessionKey: "web:fence", runId: "turn-fence" });

  assert.ok(calls.includes("begin"));
  assert.ok(calls.includes("current"));
  assert.ok(calls.includes("complete"));
  assert.ok(calls.indexOf("delivery.drained") > calls.indexOf("complete"));
  assert.ok(calls.indexOf("producer.ended") > calls.indexOf("delivery.drained"));
  assert.deepEqual(calls.slice(-3), ["cancel", "router-abort", "wait"]);
});

test("a buffered late terminal cannot enter a newer Gateway run", async () => {
  const fence = new GatewayTurnCompletionFence();
  let newer: GatewayTurnCompletionHandle | undefined;
  const session = {
    async *submit(_input: unknown, options: AgentSubmitOptions = {}) {
      const turnId = options.turnId!;
      yield { type: "turn_completed", sessionId: "web:late", turnId, result: {
        type: "success", sessionId: "web:late", turnId, stopReason: "completed", usage: {},
        permissionDenials: [], turns: 1, startedAt: "now", completedAt: "now",
      } } as const;
      newer = fence.begin("web:late", "newer");
      yield { type: "session_ended", sessionId: "web:late", reason: "prompt_input_exit" } as const;
    },
  } as unknown as AgentSession;
  const router = { beginTurn: () => true, endTurn() {}, getOrCreate: async () => session } as unknown as SessionRouter;
  const gateway = new InProcessGateway(router, { turnCompletionFence: fence });
  const events: GatewayEvent[] = [];
  for await (const event of gateway.submitTurn({ sessionKey: "web:late", channelKey: "test", message: "hello", runId: "old" })) events.push(event);
  assert.equal(events.some(event => event.type === "turn_completed"), false);
  assert.equal(fence.isCurrent("web:late", newer!), true);
  fence.complete("web:late", newer!);
});

for (const failureMode of ["sync", "async"] as const) {
  test(`E-04 ${failureMode} post-turn failure preserves completion and releases workspace`, async () => {
    const observations: string[] = [];
    const session = {
      async *submit(_input: unknown, options: AgentSubmitOptions = {}) {
        const record = options.observation!.record.bind(options.observation);
        options.observation!.record = (...args) => { observations.push(args[1]); record(...args); };
        const turnId = options.turnId!;
        yield { type: "turn_completed", sessionId: "session", turnId, result: {
          type: "success", sessionId: "session", turnId, stopReason: "completed", usage: {},
          permissionDenials: [], turns: 1, startedAt: "now", completedAt: "now",
        } } as const;
      },
    } as unknown as AgentSession;
    const router = { beginTurn: () => true, endTurn() {}, getOrCreate: async () => session } as unknown as SessionRouter;
    const gateway = new InProcessGateway(router, {
      workspaceId: "same-workspace",
      afterTurnCompleted: () => {
        if (failureMode === "sync") throw new Error("post-turn failed");
        return Promise.reject(new Error("post-turn failed"));
      },
    });
    for (const sessionKey of ["first", "second"]) {
      const events: GatewayEvent[] = [];
      for await (const event of gateway.submitTurn({ sessionKey, channelKey: "test", message: "hello", runId: sessionKey })) {
        events.push(event);
      }
      assert.equal(events.filter((event) => event.type === "turn_completed").length, 1);
      assert.equal(events.some((event) => event.type === "error"), false);
    }
    await new Promise<void>((resolve) => setImmediate(resolve));
    assert.equal(observations.filter((name) => name === "delivery.drained").length, 2);
    assert.equal(observations.filter((name) => name === "producer.ended").length, 2);
  });
}
