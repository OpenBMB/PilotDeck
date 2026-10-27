import assert from "node:assert/strict";
import test from "node:test";
import type { AgentSession, AgentSubmitOptions } from "../../src/agent/index.js";
import type { ManualCompactionResult } from "../../src/agent/session/ManualCompactionController.js";
import { AgentHandle } from "../../src/agent/scope/AgentHandle.js";
import { SessionRouter } from "../../src/gateway/SessionRouter.js";
import { InProcessGateway } from "../../src/gateway/client/InProcessGateway.js";
import type { GatewayEvent } from "../../src/gateway/protocol/types.js";
import type { WorkspaceSnapshotInput } from "../../src/storage/workspaceSnapshot.js";

function gate() {
  let resolve!: () => void;
  const promise = new Promise<void>(done => { resolve = done; });
  return { promise, resolve };
}
const flushed = () => new Promise<void>(resolve => setImmediate(resolve));

test("W6 Gateway manual failure abort and deadline retain original maintenance until cleanup before terminal", { timeout: 10000 }, async t => {
  t.mock.timers.enable({ apis: ["Date", "setTimeout"], now: Date.parse("2026-10-23T00:00:00Z") });
  for (const mode of ["failed", "abort", "deadline"] as const) {
    const entered = gate(), cleanup = gate(); let calls = 0, normalTurns = 0, finished = false;
    let signal!: AbortSignal;
    const session = { sessionId: "saved", abort() {}, snapshot() {
      return { sessionId: "saved", messages: [], usage: {}, status: "idle", permissionDenials: [] };
    }, async compact(options: { turnId: string; abortSignal: AbortSignal }): Promise<ManualCompactionResult> {
      calls++; signal = options.abortSignal; entered.resolve();
      if (mode !== "failed") await new Promise<void>(resolve => signal.addEventListener("abort", () => resolve(), { once: true }));
      await cleanup.promise;
      return { type: mode === "failed" ? "failed" : "aborted", turnId: options.turnId,
        error: "original maintenance outcome", usage: { inputTokens: 7 } };
    }, async *submit() { normalTurns++; assert.fail("manual command must not submit a normal turn"); },
    } as unknown as AgentSession;
    const handle = new AgentHandle(session);
    const router = new SessionRouter({ idleSweepIntervalMs: 0, createSession: () => handle });
    const gateway = new InProcessGateway(router);
    const events: GatewayEvent[] = [];
    await router.getOrCreate({ sessionKey: "saved", channelKey: "test" });
    const running = (async () => {
      for await (const event of gateway.submitTurn({ sessionKey: "saved", channelKey: "test", message: "/compact",
        runId: "original-manual", timeoutMs: 100 })) events.push(event);
    })().finally(() => { finished = true; });
    try {
      await entered.promise;
      if (mode === "abort") handle.abort("original-user-stop");
      if (mode === "deadline") t.mock.timers.tick(100);
      await flushed(); assert.equal(finished, false); assert.equal(events.length, 0);
      assert.equal(router.beginTurn("saved", "overlap"), false);
      await assert.rejects(router.compact("saved", { turnId: "overlap" }), /active turn/);
      if (mode !== "failed") assert.equal(signal.aborted, true);
      cleanup.resolve(); await running;
      assert.deepEqual(events.map(event => event.type), ["agent_status", "assistant_text_delta", "turn_completed"]);
      const status = events[0]; assert.equal(status.type, "agent_status");
      if (status.type === "agent_status") assert.deepEqual(status.detail, {
        outcome: mode === "failed" ? "failed" : "aborted", turnId: "original-manual",
      });
      const terminal = events[2]; assert.equal(terminal.type, "turn_completed");
      if (terminal.type === "turn_completed") {
        assert.equal(terminal.runId, "original-manual");
        assert.equal(terminal.finishReason, mode === "failed" ? "model_error" : "aborted_streaming");
        assert.deepEqual(terminal.usage, { inputTokens: 7 });
      }
      if (mode === "failed") { t.mock.timers.tick(100); assert.equal(signal.aborted, false); }
      assert.equal(router.beginTurn("saved", "after"), true); router.endTurn("saved");
      assert.equal(calls, 1); assert.equal(normalTurns, 0);
    } finally { cleanup.resolve(); handle.abort("test-cleanup"); await running; await gateway.disposeAsync(); await router.shutdown(); }
  }
});

test("W6 Gateway failed completed event waits cleanup and preserves original failure snapshot classification", { timeout: 10000 }, async () => {
  for (const type of ["error", "aborted", "success"] as const) {
    const completing = gate(), release = gate(); const snapshots: WorkspaceSnapshotInput[] = [];
    let calls = 0, finished = false;
    const stopReason = type === "error" ? "model_error" : type === "aborted" ? "aborted_streaming" : "completed";
    const session = { sessionId: "saved", abort() {}, snapshot() {
      return { sessionId: "saved", messages: [], usage: {}, status: "idle", permissionDenials: [] };
    }, snapshotForRuntimeReload() { return { cwd: "/project", transcriptPath: "" }; },
    async *submit(_input: unknown, options: AgentSubmitOptions = {}) {
      calls++; const turnId = options.turnId!;
      yield { type: "input_accepted", sessionId: "saved", turnId, messages: [] } as const;
      try {
        yield { type: "turn_completed", sessionId: "saved", turnId, result: {
          type, sessionId: "saved", turnId, stopReason, usage: {}, permissionDenials: [], turns: 1,
          startedAt: "now", completedAt: "now", ...(type === "error" ? { errors: [{ code: "agent_model_error", message: "original failure" }] } : {}),
        } } as const;
      } finally { completing.resolve(); await release.promise; }
    } } as unknown as AgentSession;
    const router = new SessionRouter({ idleSweepIntervalMs: 0, createSession: () => new AgentHandle(session) });
    const gateway = new InProcessGateway(router, { workspaceId: "workspace", snapshotRecorder: {
      async capturePreUser() { return { snapshotId: "pre", phase: "pre_user", state: "committed" }; },
      async capturePostAgent(input) { snapshots.push(input); return { snapshotId: "post", phase: "post_agent", state: "committed" }; },
    } });
    const events: GatewayEvent[] = [];
    const running = (async () => {
      for await (const event of gateway.submitTurn({ sessionKey: "saved", channelKey: "test", projectKey: "/project",
        runId: "original-run", message: "original input" })) events.push(event);
    })().finally(() => { finished = true; });
    try {
      await completing.promise; await flushed(); assert.equal(finished, false);
      assert.equal(events.some(event => event.type === "turn_completed"), false);
      assert.deepEqual(snapshots, []); release.resolve(); await running;
      const terminals = events.filter(event => event.type === "turn_completed"); assert.equal(terminals.length, 1);
      const terminal = terminals[0]; assert.equal(terminal.type, "turn_completed");
      if (terminal.type === "turn_completed") {
        assert.equal(terminal.runId, "original-run"); assert.equal(terminal.resultType, type); assert.equal(terminal.finishReason, stopReason);
        if (type === "error") assert.deepEqual(terminal.errors, [{ code: "agent_model_error", message: "original failure" }]);
      }
      if (type === "success") assert.deepEqual(snapshots, []);
      else {
        assert.equal(snapshots.length, 1);
        assert.deepEqual(snapshots[0], { workspaceId: "workspace", sessionId: "saved", turnId: "original-run",
          runId: "original-run", workspaceDir: "/project", workspaceStable: true,
          failureKind: type === "error" ? "agent_error" : "interrupted", failureReason: `turn_completed:${stopReason}` });
      }
      assert.equal(calls, 1); assert.equal(router.hasActiveTurn("saved"), false);
    } finally { release.resolve(); await running; await gateway.disposeAsync(); await router.shutdown(); }
  }
});
