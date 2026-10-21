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

test("two real Gateway active runs both receive cancel before either finally gate opens, without closing another connection", async t => {
  const states = [0, 1, 2].map(() => ({ entered: gate(), aborted: gate(), final: gate(), release: gate(), aborts: 0 }));
  let created = 0; const closed: string[] = [];
  const router = new SessionRouter({ idleSweepIntervalMs: 0, createSession: () => {
    const index = created++; const state = states[index];
    const session = { sessionId: `agent-${index}`, snapshot: () => ({ messages: [] }),
      abort() { state.aborts++; state.aborted.resolve(); },
      async *submit(_input: unknown, options: AgentSubmitOptions = {}) {
        try {
          yield { type: "input_accepted", sessionId: `agent-${index}`, turnId: options.turnId!, messages: [] };
          state.entered.resolve(); await state.aborted.promise;
          yield { type: "turn_completed", sessionId: `agent-${index}`, turnId: options.turnId!,
            result: { type: "aborted", stopReason: "aborted_streaming", usage: {}, errors: [] } };
        } finally { state.final.resolve(); await state.release.promise; }
      },
    } as unknown as AgentSession;
    return new AgentHandle(session);
  } });
  const gateway = new InProcessGateway(router, { setSessionCwd() {} });
  const originalClose = gateway.closeSession.bind(gateway);
  gateway.closeSession = async input => { closed.push(input.sessionKey); await originalClose(input); };
  let rootDisposals = 0; const originalDispose = gateway.dispose.bind(gateway);
  gateway.dispose = async () => { rootDisposals++; await originalDispose(); };
  t.after(async () => { for (const state of states) { state.aborted.resolve(); state.release.resolve(); } await originalDispose(); });
  const make = () => {
    const adapter = new AcpGatewayAdapter({ gateway, projectKey: "/project",
      async prepareSession(input) { return gateway.prepareSession(input); }, async sendUpdate() {} });
    adapter.initialize({ protocolVersion: 1 }); return adapter;
  };
  const adapter = make(); const other = make();
  const one = await adapter.newSession({ cwd: "/project", mcpServers: [] });
  const two = await adapter.newSession({ cwd: "/project", mcpServers: [] });
  const outside = await other.newSession({ cwd: "/project", mcpServers: [] });
  const p1 = adapter.prompt({ ...one, prompt }); const p2 = adapter.prompt({ ...two, prompt });
  await states[0].entered.promise; await states[1].entered.promise;
  let disposed = false;
  const disposal = adapter.dispose(); assert.equal(adapter.dispose(), disposal);
  const observed = disposal.then(() => { disposed = true; });
  await states[0].aborted.promise; await states[1].aborted.promise;
  await states[0].final.promise; await states[1].final.promise;
  assert.equal(disposed, false); assert.equal(closed.length, 0); assert.equal(rootDisposals, 0);
  await assert.rejects(adapter.newSession({ cwd: "/project", mcpServers: [] }), { code: "INVALID_STATE" });
  await assert.rejects(adapter.prompt({ ...one, prompt }), { code: "INVALID_STATE" });
  await assert.rejects(adapter.cancel(two), { code: "INVALID_STATE" });
  states[1].release.resolve(); assert.equal(disposed, false); states[0].release.resolve();
  assert.deepEqual(await p1, { stopReason: "cancelled" }); assert.deepEqual(await p2, { stopReason: "cancelled" }); await observed;
  assert.deepEqual([...closed].sort(), [one.sessionId, two.sessionId].sort());
  assert.equal(states[0].aborts, 1); assert.equal(states[1].aborts, 1); assert.equal(rootDisposals, 0);
  assert.equal(closed.includes(outside.sessionId), false);
  const otherPrompt = other.prompt({ ...outside, prompt }); await states[2].entered.promise;
  states[2].release.resolve(); const otherDisposal = other.dispose();
  assert.deepEqual(await otherPrompt, { stopReason: "cancelled" }); await otherDisposal;
  assert.equal(rootDisposals, 0);
});

test("dispose invalidates permission delivery and waits the actual callback cleanup before exact session close", async () => {
  const entered = gate(); const aborted = gate(); const release = gate(); const denied = gate();
  let requestLive = true; let callbackDone = false; let closes = 0; let allows = 0;
  const adapter = new AcpGatewayAdapter({ projectKey: "/project", gateway: {
    async newSession() { return { sessionKey: "s" }; }, async closeSession() { assert.equal(callbackDone, true); closes++; },
    reconnectInteraction(input) { return { outcome: "no_pending", binding: input.nextBinding, requests: [] }; },
    async listPermissions() { return { requests: requestLive ? [{ requestId: "r", toolCallId: "tool", toolName: "effect" }] : [] }; },
    async permissionDecide(input) { if (input.decision === "allow") allows++; requestLive = false; denied.resolve(); return { delivered: true }; },
    async abortTurnWithConfirmation(input) { await denied.promise; return { ...input, request: "requested", cleanup: "normal_path_completed" }; },
    async *submitTurn(input): AsyncIterable<GatewayEvent> {
      yield { type: "permission_request", runId: input.runId, requestId: "r", toolName: "effect", payload: {} };
      await denied.promise;
      yield { type: "turn_completed", runId: input.runId, resultType: "aborted", finishReason: "aborted_tools", usage: {} };
    },
  }, async prepareSession(input) { return { sessionKey: input.sessionKey, permissionPrompt: { available: true } }; },
  async sendUpdate() {}, async requestPermission(_input, { signal }) {
    entered.resolve(); signal.addEventListener("abort", aborted.resolve, { once: true });
    await aborted.promise; await release.promise; callbackDone = true;
    return { outcome: { outcome: "selected", optionId: "allow_once" } };
  } });
  adapter.initialize({ protocolVersion: 1 }); const binding = await adapter.newSession({ cwd: "/project", mcpServers: [] });
  const running = adapter.prompt({ ...binding, prompt }); await entered.promise;
  let settled = false; const disposal = adapter.dispose().then(() => { settled = true; });
  await aborted.promise; await denied.promise;
  assert.equal(settled, false); assert.equal(closes, 0); assert.equal(callbackDone, false);
  release.resolve(); assert.deepEqual(await running, { stopReason: "cancelled" }); await disposal;
  assert.equal(allows, 0); assert.equal(closes, 1); assert.equal(callbackDone, true);
});

test("dispose captures in-flight allocation and preparation, awaits cleanup, and never publishes a late binding", async () => {
  for (const phase of ["allocation", "preparation", "prepare-failure", "close-failure"] as const) {
    const entered = gate(); const release = gate(); const closing = gate(); const closeRelease = gate();
    let prepares = 0; let closes = 0; const original = new Error(`${phase} failure`);
    const adapter = new AcpGatewayAdapter({ projectKey: "/project", gateway: {
      async newSession() { if (phase === "allocation") { entered.resolve(); await release.promise; } return { sessionKey: "new" }; },
      async closeSession() { closes++; closing.resolve(); await closeRelease.promise; if (phase === "close-failure") throw original; },
      async *submitTurn() { assert.fail("no binding can publish"); },
    }, async prepareSession(input) {
      prepares++; entered.resolve(); await release.promise;
      if (phase === "prepare-failure") throw original;
      return input;
    }, async sendUpdate() {} });
    adapter.initialize({ protocolVersion: 1 });
    const newResult = adapter.newSession({ cwd: "/project", mcpServers: [] }).then(value => ({ value }), error => ({ error }));
    await entered.promise;
    const disposal = adapter.dispose(); const second = adapter.dispose(); assert.equal(disposal, second);
    let disposed = false; const result = disposal.then(() => { disposed = true; return undefined; }, error => { disposed = true; return error; });
    assert.equal(disposed, false); release.resolve();
    if (phase !== "prepare-failure") { await closing.promise; assert.equal(disposed, false); closeRelease.resolve(); }
    const newOutcome = await newResult; assert.ok("error" in newOutcome);
    const error = await result;
    if (phase === "prepare-failure" || phase === "close-failure") {
      assert.equal(newOutcome.error, original); assert.equal(error.code, "result_unknown");
      assert.ok(error.cause instanceof AggregateError); assert.ok(error.cause.errors.includes(original));
    } else assert.equal(error, undefined);
    assert.equal(prepares, phase === "allocation" ? 0 : 1); assert.equal(closes, phase === "prepare-failure" ? 0 : 1);
    await assert.rejects(adapter.prompt({ sessionId: "new", prompt }), { code: "INVALID_STATE" });
  }
});

test("unknown or failed cancellation is aggregated while independent confirmed sessions still close; borrowed root stays owned", async () => {
  const entered = [gate(), gate()]; const release = [gate(), gate()];
  let allocated = 0; const closed: string[] = []; let rootDisposals = 0;
  const adapter = new AcpGatewayAdapter({ projectKey: "/project", gateway: {
    async newSession() { return { sessionKey: String(allocated++) }; }, async closeSession(input) { closed.push(input.sessionKey); },
    async *submitTurn(input: GatewaySubmitTurnInput): AsyncIterable<GatewayEvent> {
      const index = Number(input.sessionKey); entered[index].resolve(); await release[index].promise;
      yield { type: "turn_completed", runId: input.runId, resultType: "aborted", finishReason: "aborted_tools", usage: {} };
    },
    async abortTurnWithConfirmation(input) { release[Number(input.sessionKey)].resolve();
      return { ...input, request: "requested", cleanup: input.sessionKey === "0" ? "unknown" : "normal_path_completed" }; },
  }, async prepareSession(input) { return input; }, async sendUpdate() {} });
  adapter.initialize({ protocolVersion: 1 });
  const a = await adapter.newSession({ cwd: "/project", mcpServers: [] }); const b = await adapter.newSession({ cwd: "/project", mcpServers: [] });
  const p1 = assert.rejects(adapter.prompt({ ...a, prompt })); const p2 = adapter.prompt({ ...b, prompt });
  await entered[0].promise; await entered[1].promise;
  const disposing = adapter.dispose(); assert.equal(adapter.dispose(), disposing);
  const errors = await Promise.all([disposing.catch(error => error), adapter.dispose().catch(error => error)]);
  assert.equal(errors[0], errors[1]); assert.equal(errors[0].code, "result_unknown");
  await p1; assert.deepEqual(await p2, { stopReason: "cancelled" });
  assert.deepEqual(closed, ["1"]); assert.equal(rootDisposals, 0);
});

test("dispose before prompt admission prevents submit and preserves its original error in the shared failure", async () => {
  let submits = 0; let closes = 0;
  const adapter = new AcpGatewayAdapter({ projectKey: "/project", gateway: {
    async newSession() { return { sessionKey: "s" }; }, async closeSession() { closes++; },
    async *submitTurn() { submits++; },
  }, async prepareSession(input) { return input; }, async sendUpdate() {} });
  adapter.initialize({ protocolVersion: 1 }); const binding = await adapter.newSession({ cwd: "/project", mcpServers: [] });
  const running = adapter.prompt({ ...binding, prompt }).catch(error => error);
  const disposal = adapter.dispose();
  const outcome = disposal.catch(error => error);
  const error = await running; assert.equal(error.code, "CAPABILITY_UNAVAILABLE");
  const cleanupError = await outcome;
  assert.equal(cleanupError.code, "result_unknown"); assert.ok(cleanupError.cause.errors.includes(error));
  assert.equal(submits, 0); assert.equal(closes, 1);
  assert.equal(await adapter.dispose().catch(error => error), cleanupError);
});

test("one rejected cancellation or close never prevents other captured sessions from cancelling and closing", async () => {
  const entered = [gate(), gate(), gate()]; const release = [gate(), gate(), gate()];
  const cancelError = new Error("cancel rejected"); const closeError = new Error("close rejected");
  const cancelled: string[] = []; const closed: string[] = []; let allocated = 0;
  const adapter = new AcpGatewayAdapter({ projectKey: "/project", gateway: {
    async newSession() { return { sessionKey: String(allocated++) }; },
    async closeSession(input) { closed.push(input.sessionKey); if (input.sessionKey === "1") throw closeError; },
    async *submitTurn(input): AsyncIterable<GatewayEvent> {
      const index = Number(input.sessionKey); entered[index].resolve(); await release[index].promise;
      yield { type: "turn_completed", runId: input.runId, resultType: "aborted", finishReason: "aborted_tools", usage: {} };
    },
    async abortTurnWithConfirmation(input) {
      cancelled.push(input.sessionKey); release[Number(input.sessionKey)].resolve();
      if (input.sessionKey === "0") throw cancelError;
      return { ...input, request: "requested", cleanup: "normal_path_completed" };
    },
  }, async prepareSession(input) { return input; }, async sendUpdate() {} });
  adapter.initialize({ protocolVersion: 1 });
  const running: Promise<unknown>[] = [];
  for (let index = 0; index < 3; index++) {
    const binding = await adapter.newSession({ cwd: "/project", mcpServers: [] });
    running.push(adapter.prompt({ ...binding, prompt }).catch(error => error)); await entered[index].promise;
  }
  const error = await adapter.dispose().catch(error => error);
  assert.equal(error.code, "result_unknown"); assert.ok(error.cause.errors.includes(cancelError));
  assert.ok(error.cause.errors.includes(closeError));
  await Promise.all(running);
  assert.deepEqual(cancelled.sort(), ["0", "1", "2"]); assert.deepEqual(closed.sort(), ["1", "2"]);
});
