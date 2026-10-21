import assert from "node:assert/strict";
import test from "node:test";
import { createGatewayTurnExecution } from "../../../src/agent/runtime/GatewayTurnExecution.js";
import type { GatewayEvent, GatewaySubmitTurnInput } from "../../../src/gateway/protocol/types.js";
import { InProcessGateway } from "../../../src/gateway/client/InProcessGateway.js";
import { SessionRouter } from "../../../src/gateway/SessionRouter.js";
import { AgentHandle } from "../../../src/agent/scope/AgentHandle.js";
import type { AgentSession } from "../../../src/agent/session/AgentSession.js";
import type { AgentSubmitOptions } from "../../../src/agent/protocol/input.js";

function gate() {
  let open!: () => void;
  const promise = new Promise<void>(resolve => { open = resolve; });
  return { promise, open };
}
const input: GatewaySubmitTurnInput & { runId: string } = {
  sessionKey: "session", runId: "run", channelKey: "api_server", message: "hello",
};
const delta = (text: string): GatewayEvent => ({ type: "assistant_text_delta", runId: "run", text });
const terminal = (): Extract<GatewayEvent, { type: "turn_completed" }> => ({ type: "turn_completed", runId: "run", resultType: "success",
  finishReason: "completed", usage: {} });
const tick = () => new Promise<void>(resolve => setImmediate(resolve));

test("business sink applies backpressure and terminal waits for original cleanup", async () => {
  const sink = gate(), cleanup = gate(), entered = gate();
  let pulls = 0, done = false;
  const events: string[] = [];
  const run = createGatewayTurnExecution({ input, gateway: { async *submitTurn() {
    pulls++; yield delta("one"); pulls++; yield delta("two"); yield terminal();
    entered.open(); await cleanup.promise;
  } }, onEvent: async event => {
    events.push(event.type);
    if (events.length === 1) await sink.promise;
  } });
  void run.finished.then(() => { done = true; });
  await tick(); assert.equal(pulls, 1);
  sink.open(); await entered.promise;
  assert.equal(done, false); assert.equal(events.includes("turn_completed"), false);
  cleanup.open(); assert.equal((await run.finished).kind, "terminal");
  assert.deepEqual(events, ["assistant_text_delta", "assistant_text_delta", "turn_completed"]);
});

test("permission wait continues once and disconnected subscriber does not restart execution", async () => {
  const permission = gate(), entered = gate();
  let sends = 0, connected = true;
  const facts: string[] = [], network: string[] = [];
  const run = createGatewayTurnExecution({ input, gateway: { async *submitTurn() {
    sends++; yield { type: "permission_request", runId: "run", requestId: "p", toolName: "write", payload: {} };
    entered.open(); await permission.promise; yield delta("continued"); yield terminal();
  } }, onEvent: event => {
    facts.push(event.type); if (connected) network.push(event.type);
  } });
  await entered.promise; connected = false; permission.open();
  assert.equal((await run.finished).kind, "terminal"); assert.equal(sends, 1);
  assert.deepEqual(network, ["permission_request"]);
  assert.deepEqual(facts, ["permission_request", "assistant_text_delta", "turn_completed"]);
});

test("exact cancellation and dispose wait for in-flight consumer and original cleanup", async () => {
  const consumer = gate(), entered = gate(), aborted = gate(), cleanup = gate();
  const requests: unknown[] = [];
  let disposed = false;
  const run = createGatewayTurnExecution({ input, gateway: {
    async *submitTurn() {
      yield delta("one"); await aborted.promise;
      yield { ...terminal(), resultType: "aborted", finishReason: "aborted_streaming" };
      await cleanup.promise;
    },
    async abortTurnWithConfirmation(request) {
      requests.push(request); aborted.open(); await cleanup.promise;
      return { sessionKey: "session", runId: "run", request: "requested", cleanup: "normal_path_completed" };
    },
  }, onEvent: async event => { if (event.type === "assistant_text_delta") { entered.open(); await consumer.promise; } } });
  await entered.promise;
  const closing = run.dispose().then(() => { disposed = true; });
  await tick(); assert.equal(requests.length, 1); assert.equal(disposed, false);
  consumer.open(); await tick(); assert.equal(disposed, false);
  cleanup.open(); await closing;
  assert.equal((await run.finished).kind, "terminal");
  assert.deepEqual(requests, [{ sessionKey: "session", runId: "run", reason: "gateway_execution_disposed" }]);
});

for (const [name, events, reason] of [
  ["missing", [delta("one")], "missing_terminal"],
  ["wrong identity", [{ ...delta("one"), runId: "other" }, terminal()], "event_identity_mismatch"],
  ["duplicate", [terminal(), terminal()], "duplicate_terminal"],
] as const) {
  test(`${name} terminal remains unknown without replay`, async () => {
    let sends = 0, terminals = 0;
    const run = createGatewayTurnExecution({ input, gateway: {
      async *submitTurn() { sends++; yield* events; },
      async abortTurnWithConfirmation() { return { sessionKey: "session", runId: "run", request: "requested", cleanup: "normal_path_completed" }; },
    }, onEvent: event => { if (event.type === "turn_completed") terminals++; } });
    const result = await run.finished;
    assert.equal(result.kind, "unknown");
    if (result.kind === "unknown") assert.equal(result.reason, reason);
    assert.equal(sends, 1); assert.equal(terminals, 0);
  });
}

test("consumer failure preserves cause, cancels once, and still drains the original generator", async () => {
  const cause = new Error("sink failed"), cleanup = gate(), entered = gate();
  let aborts = 0, done = false;
  const run = createGatewayTurnExecution({ input, gateway: {
    async *submitTurn() { yield delta("one"); yield delta("two"); yield terminal(); entered.open(); await cleanup.promise; },
    async abortTurnWithConfirmation() { aborts++; return { sessionKey: "session", runId: "run", request: "requested", cleanup: "normal_path_completed" }; },
  }, onEvent: () => { throw cause; } });
  void run.finished.then(() => { done = true; });
  await entered.promise; assert.equal(done, false); cleanup.open();
  const result = await run.finished;
  assert.equal(result.kind, "unknown");
  if (result.kind === "unknown") assert.equal(result.cause, cause);
  assert.equal(aborts, 1);
});

test("pre-start dispose sends nothing and a new same-session run owns a new execution", async () => {
  let sends = 0;
  const gateway = { async *submitTurn(request: GatewaySubmitTurnInput) { sends++; yield { ...terminal(), runId: request.runId }; } };
  const old = createGatewayTurnExecution({ input, gateway, onEvent() {} });
  await old.dispose(); assert.equal(sends, 0); assert.equal((await old.finished).kind, "unknown");
  const next = createGatewayTurnExecution({ input: { ...input, runId: "next" }, gateway, onEvent() {} });
  assert.equal((await next.finished).kind, "terminal"); assert.equal(sends, 1);
});

test("cancellation mismatch stays unknown and dispose preserves the cancellation cause", async () => {
  const entered = gate(), release = gate();
  const run = createGatewayTurnExecution({ input, gateway: {
    async *submitTurn() { yield delta("one"); entered.open(); await release.promise; yield terminal(); },
    async abortTurnWithConfirmation() { release.open(); return { sessionKey: "other", runId: "run", request: "requested", cleanup: "normal_path_completed" }; },
  }, onEvent() {} });
  await entered.promise;
  let failure: unknown;
  await assert.rejects(run.cancel(), error => { failure = error; return true; });
  const result = await run.finished;
  assert.equal(result.kind, "unknown");
  if (result.kind === "unknown") { assert.equal(result.reason, "cancellation_unconfirmed"); assert.equal(result.cause, failure); }
  await assert.rejects(run.dispose(), error => error === failure);
});

test("iteration cleanup failure keeps its original cause and does not publish a terminal", async () => {
  const cause = new Error("cleanup failed");
  let terminals = 0;
  const run = createGatewayTurnExecution({ input, gateway: {
    async *submitTurn() { try { yield terminal(); } finally { throw cause; } },
    async abortTurnWithConfirmation() { return { sessionKey: "session", runId: "run", request: "no_active_turn", cleanup: "unknown" }; },
  }, onEvent(event) { if (event.type === "turn_completed") terminals++; } });
  const result = await run.finished;
  assert.equal(result.kind, "unknown");
  if (result.kind === "unknown") assert.equal(result.cause, cause);
  assert.equal(terminals, 0);
});

test("real Gateway cancellation fence and sink backpressure drain without a circular wait", async t => {
  const entered = gate(), aborted = gate(), finalEntered = gate(), finalRelease = gate();
  const sinkEntered = gate(), sinkRelease = gate();
  let aborts = 0, sends = 0, disposed = false;
  const session = { sessionId: "session", snapshot: () => ({ messages: [] }),
    abort() { aborts++; aborted.open(); },
    async *submit(_input: unknown, options: AgentSubmitOptions = {}) {
      sends++;
      try {
        yield { type: "input_accepted", sessionId: "session", turnId: options.turnId!, messages: [] };
        yield { type: "model_event", sessionId: "session", turnId: options.turnId!, event: { type: "text_delta", text: "part" } };
        entered.open(); await aborted.promise;
        yield { type: "turn_completed", sessionId: "session", turnId: options.turnId!,
          result: { type: "aborted", stopReason: "aborted_streaming", usage: {}, errors: [] } };
      } finally { finalEntered.open(); await finalRelease.promise; }
    },
  } as unknown as AgentSession;
  const router = new SessionRouter({ idleSweepIntervalMs: 0, createSession: () => new AgentHandle(session) });
  const gateway = new InProcessGateway(router, { setSessionCwd() {} });
  t.after(async () => { finalRelease.open(); sinkRelease.open(); await gateway.closeSession({ sessionKey: "session" }); gateway.dispose(); });
  const events: GatewayEvent[] = [];
  const run = createGatewayTurnExecution({ input, gateway, async onEvent(event) {
    events.push(event);
    if (event.type === "assistant_text_delta") { sinkEntered.open(); await sinkRelease.promise; }
  } });
  await entered.promise; await sinkEntered.promise;
  const closing = run.dispose().then(() => { disposed = true; });
  await finalEntered.promise; assert.equal(disposed, false); assert.equal(aborts, 1);
  finalRelease.open(); await tick(); assert.equal(disposed, false);
  sinkRelease.open(); await closing;
  const outcome = await run.finished;
  assert.equal(outcome.kind, "terminal");
  if (outcome.kind === "terminal") assert.equal(outcome.terminal.resultType, "aborted");
  assert.equal(events.filter(event => event.type === "turn_completed").length, 1);
  assert.equal(sends, 1); assert.equal(aborts, 1);
});
