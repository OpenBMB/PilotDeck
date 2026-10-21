import assert from "node:assert/strict";
import test from "node:test";
import { AcpGatewayAdapter } from "../../../src/adapters/acp/AcpGatewayAdapter.js";
import { InProcessGateway } from "../../../src/gateway/client/InProcessGateway.js";
import { SessionRouter } from "../../../src/gateway/SessionRouter.js";
import { AgentHandle } from "../../../src/agent/scope/AgentHandle.js";
import type { AgentSession } from "../../../src/agent/session/AgentSession.js";
import type { AgentSubmitOptions } from "../../../src/agent/protocol/input.js";
import type { GatewayEvent, GatewaySubmitTurnInput } from "../../../src/gateway/protocol/types.js";

function gate() {
  let resolve!: () => void;
  const promise = new Promise<void>(done => { resolve = done; });
  return { promise, resolve };
}
const prompt = [{ type: "text", text: "hello" }];

test("real Gateway cancel waits session finally and the independent update barrier, with one abort", async t => {
  const entered = gate(); const abortSeen = gate(); const finalEntered = gate(); const finalRelease = gate();
  const sendEntered = gate(); const sendRelease = gate();
  let submits = 0; let aborts = 0;
  const session = { sessionId: "s", snapshot: () => ({ messages: [] }), abort() { aborts++; abortSeen.resolve(); },
    async *submit(_input: unknown, options: AgentSubmitOptions = {}) {
      submits++;
      try {
        yield { type: "input_accepted", sessionId: "s", turnId: options.turnId!, messages: [] };
        yield { type: "model_event", sessionId: "s", turnId: options.turnId!, event: { type: "text_delta", text: "answer" } };
        entered.resolve(); await abortSeen.promise;
        yield { type: "turn_completed", sessionId: "s", turnId: options.turnId!,
          result: { type: "aborted", stopReason: "aborted_streaming", usage: {}, errors: [] } };
      } finally { finalEntered.resolve(); await finalRelease.promise; }
    },
  } as unknown as AgentSession;
  const router = new SessionRouter({ idleSweepIntervalMs: 0, createSession: () => new AgentHandle(session) });
  const gateway = new InProcessGateway(router, { setSessionCwd() {} });
  t.after(async () => { finalRelease.resolve(); sendRelease.resolve(); await gateway.dispose(); });
  const adapter = new AcpGatewayAdapter({ gateway, projectKey: "/project", async prepareSession(input) { return gateway.prepareSession(input); },
    async sendUpdate() { sendEntered.resolve(); await sendRelease.promise; } });
  adapter.initialize({ protocolVersion: 1 });
  const binding = await adapter.newSession({ cwd: "/project", mcpServers: [] });
  assert.equal(await adapter.cancel(binding), undefined);
  let promptDone = false; let cancelDone = false;
  const running = adapter.prompt({ ...binding, prompt }).then(value => { promptDone = true; return value; });
  await entered.promise; await sendEntered.promise;
  const cancelling = adapter.cancel(binding).then(value => { cancelDone = true; return value; });
  const duplicate = adapter.cancel(binding);
  await finalEntered.promise;
  assert.equal(promptDone, false); assert.equal(cancelDone, false); assert.equal(aborts, 1);
  finalRelease.resolve();
  // Gateway queue consumer is still blocked by the awaited ACP update.
  assert.equal(promptDone, false); assert.equal(cancelDone, false);
  sendRelease.resolve();
  assert.deepEqual(await running, { stopReason: "cancelled" });
  assert.equal(await cancelling, undefined); await duplicate;
  assert.equal(submits, 1); assert.equal(aborts, 1);
  await adapter.dispose();
});

test("early cancellation prevents submission and never invents a host cancelled result", async () => {
  let submits = 0; let aborts = 0;
  const adapter = new AcpGatewayAdapter({ projectKey: "/project", gateway: {
    async newSession() { return { sessionKey: "s" }; }, async closeSession() {},
    async *submitTurn() { submits++; },
    async abortTurnWithConfirmation(input) { aborts++; return { ...input, request: "requested", cleanup: "normal_path_completed" }; },
  }, async prepareSession(input) { return input; }, async sendUpdate() {} });
  adapter.initialize({ protocolVersion: 1 }); const binding = await adapter.newSession({ cwd: "/project", mcpServers: [] });
  const running = adapter.prompt({ ...binding, prompt });
  await adapter.cancel(binding);
  await assert.rejects(running, { code: "CAPABILITY_UNAVAILABLE" });
  assert.equal(submits, 0); assert.equal(aborts, 0);
});

test("natural success wins cancellation; unknown or missing confirmation cannot produce cancelled", async () => {
  for (const mode of ["success", "success-unknown", "success-mismatch", "unknown", "missing", "wrong-id", "aborted-tools"] as const) {
    const started = gate(); const release = gate(); let submits = 0; let aborts = 0;
    const gateway = {
      async newSession() { return { sessionKey: "s" }; }, async closeSession() {},
      async *submitTurn(input: GatewaySubmitTurnInput): AsyncIterable<GatewayEvent> {
        submits++; yield { type: "input_accepted", runId: input.runId! }; started.resolve(); await release.promise;
        yield { type: "turn_completed", runId: input.runId, usage: {}, resultType: mode.startsWith("success") ? "success" : "aborted",
          finishReason: mode.startsWith("success") ? "completed" : mode === "aborted-tools" ? "aborted_tools" : "aborted_streaming" };
      },
      ...(mode === "missing" ? {} : { async abortTurnWithConfirmation(input: { sessionKey: string; runId: string }) {
        aborts++; return { ...input, runId: mode === "wrong-id" ? "wrong" : input.runId,
          request: mode === "success-mismatch" ? "turn_mismatch" as const : "requested" as const,
          cleanup: mode === "unknown" || mode === "success-unknown" ? "unknown" as const : "normal_path_completed" as const };
      } }),
    };
    const adapter = new AcpGatewayAdapter({ gateway, projectKey: "/project", async prepareSession(input) { return input; }, async sendUpdate() {} });
    adapter.initialize({ protocolVersion: 1 }); const binding = await adapter.newSession({ cwd: "/project", mcpServers: [] });
    const running = adapter.prompt({ ...binding, prompt });
    const result = mode.startsWith("success") || mode === "aborted-tools" ? running : assert.rejects(running);
    await started.promise;
    const cancelling = adapter.cancel(binding);
    if (mode === "missing") await assert.rejects(cancelling, { code: "CAPABILITY_UNAVAILABLE" });
    else if (mode === "wrong-id") await assert.rejects(cancelling, { code: "result_unknown" });
    else await cancelling;
    release.resolve(); const outcome = await result;
    if (mode.startsWith("success")) assert.deepEqual(outcome, { stopReason: "end_turn" });
    if (mode === "aborted-tools") assert.deepEqual(outcome, { stopReason: "cancelled" });
    assert.equal(submits, 1); assert.equal(aborts, mode === "missing" ? 0 : 1);
    if (mode === "unknown" || mode === "missing" || mode === "wrong-id" || mode === "success-unknown" || mode === "success-mismatch") {
      await assert.rejects(adapter.prompt({ ...binding, prompt }), { code: "result_unknown" }); assert.equal(submits, 1);
    }
  }
});

test("late cancel after iterator EOF keeps natural success but isolates unknown before reuse", async () => {
  const confirmEntered = gate(); const confirmRelease = gate(); let submits = 0;
  let adapter!: AcpGatewayAdapter; let lateCancel: Promise<void> | undefined;
  adapter = new AcpGatewayAdapter({ projectKey: "/project", gateway: {
    async newSession() { return { sessionKey: "s" }; }, async closeSession() {},
    submitTurn(input): AsyncIterable<GatewayEvent> {
      let sent = false; submits++;
      return { [Symbol.asyncIterator]() { return { async next() {
        if (!sent) { sent = true; return { done: false as const, value: { type: "turn_completed" as const,
          runId: input.runId, resultType: "success" as const, finishReason: "completed", usage: {} } }; }
        queueMicrotask(() => queueMicrotask(() => { lateCancel = adapter.cancel({ sessionId: "s" }); }));
        return { done: true as const, value: undefined };
      } }; } };
    },
    async abortTurnWithConfirmation(input) { confirmEntered.resolve(); await confirmRelease.promise;
      return { ...input, request: "no_active_turn", cleanup: "unknown" }; },
  }, async prepareSession(input) { return input; }, async sendUpdate() {} });
  adapter.initialize({ protocolVersion: 1 }); await adapter.newSession({ cwd: "/project", mcpServers: [] });
  const running = adapter.prompt({ sessionId: "s", prompt });
  await confirmEntered.promise;
  await assert.rejects(adapter.prompt({ sessionId: "s", prompt }), { code: "SESSION_BUSY" });
  confirmRelease.resolve(); await lateCancel;
  assert.deepEqual(await running, { stopReason: "end_turn" });
  await assert.rejects(adapter.prompt({ sessionId: "s", prompt }), { code: "result_unknown" });
  assert.equal(submits, 1);
});
