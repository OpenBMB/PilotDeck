import assert from "node:assert/strict";
import test from "node:test";
import { AcpGatewayAdapter } from "../../../src/adapters/acp/AcpGatewayAdapter.js";
import { createGatewayContentProjectionState, projectGatewayContent } from "../../../src/adapters/acp/GatewayAcpContentProjector.js";
import type { GatewayEvent, GatewaySubmitTurnInput } from "../../../src/gateway/protocol/types.js";
import { InProcessGateway } from "../../../src/gateway/client/InProcessGateway.js";
import { SessionRouter } from "../../../src/gateway/SessionRouter.js";
import { AgentHandle } from "../../../src/agent/scope/AgentHandle.js";
import type { AgentSession } from "../../../src/agent/session/AgentSession.js";
import type { AgentSubmitOptions } from "../../../src/agent/protocol/input.js";

function gate() {
  let resolve!: () => void;
  const promise = new Promise<void>(done => { resolve = done; });
  return { promise, resolve };
}

const prompt = [{ type: "text", text: "hello" }];
const terminal = (runId?: string): GatewayEvent => ({ type: "turn_completed", runId,
  resultType: "success", finishReason: "completed", usage: {} });

function fixture(events?: (input: GatewaySubmitTurnInput) => AsyncIterable<GatewayEvent>, send?: () => Promise<void>) {
  let submits = 0;
  let creates = 0;
  let closes = 0;
  let prepares = 0;
  let rootDisposes = 0;
  let failPrepare = false;
  const inputs: GatewaySubmitTurnInput[] = [];
  const gateway = {
    async newSession() { return { sessionKey: `s${++creates}` }; },
    async closeSession() { closes++; },
    async *submitTurn(input: GatewaySubmitTurnInput) { submits++; inputs.push(input); if (events) yield* events(input); else yield terminal(input.runId); },
    dispose() { rootDisposes++; },
  };
  const adapter = new AcpGatewayAdapter({ projectKey: "/project", gateway,
    async prepareSession(input) { prepares++; if (failPrepare) throw new Error("prepare denied"); return input; },
  async sendUpdate() { await send?.(); } });
  const init = () => adapter.initialize({ protocolVersion: 1 });
  const create = () => adapter.newSession({ cwd: "/project/work", mcpServers: [] });
  return { adapter, init, create, inputs, failPreparation() { failPrepare = true; },
    counts: () => ({ submits, creates, closes, prepares, rootDisposes }) };
}

test("initialization, scope binding and whole-input validation precede submit", async () => {
  const f = fixture();
  await assert.rejects(f.create(), { code: "INVALID_STATE" });
  await assert.rejects(f.adapter.prompt({ sessionId: "s1", prompt }), { code: "INVALID_STATE" });
  assert.throws(() => f.adapter.initialize({ protocolVersion: 2 }), { code: "UNSUPPORTED_VERSION" });
  const initialized = f.init();
  assert.equal(initialized.agentCapabilities.loadSession, false);
  await assert.rejects(f.adapter.newSession({ cwd: "/project", mcpServers: [{ type: "http" }] }), { code: "CAPABILITY_UNAVAILABLE" });
  const { sessionId } = await f.create();
  await assert.rejects(f.adapter.prompt({ sessionId, prompt: [...prompt, { type: "image" }] }), { code: "INVALID_PARAMS" });
  await assert.rejects(f.adapter.prompt({ sessionId: "other", prompt }), { code: "INVALID_SESSION" });
  assert.equal(f.counts().submits, 0);
  assert.deepEqual(await f.adapter.prompt({ sessionId, prompt }), { stopReason: "end_turn" });
  assert.equal(f.inputs[0].canPrompt, false);
  assert.equal(f.inputs[0].canElicit, false);
  assert.equal(f.inputs[0].attachments, undefined);
  await f.adapter.dispose();
  assert.equal(f.counts().closes, 1);
  assert.equal(f.counts().rootDisposes, 0);
});

test("preparation failure publishes no binding", async () => {
  const f = fixture(); f.init(); f.failPreparation();
  await assert.rejects(f.create(), /prepare denied/);
  await assert.rejects(f.adapter.prompt({ sessionId: "s1", prompt }), { code: "INVALID_SESSION" });
  assert.equal(f.counts().submits, 0);
});

test("request mutation cannot redirect prepared cwd, bound session or host project", async () => {
  const started = gate(); const release = gate(); const submitted: GatewaySubmitTurnInput[] = [];
  let preparedCwd = "";
  const options = { projectKey: "/project", gateway: {
    async newSession() { return { sessionKey: "bound" }; }, async closeSession() {},
    async *submitTurn(input: GatewaySubmitTurnInput) { submitted.push(input); yield terminal(input.runId); },
  }, async prepareSession(input: { sessionKey: string; workspaceCwd: string }) {
    preparedCwd = input.workspaceCwd; started.resolve(); await release.promise; return input;
  }, async sendUpdate() {} };
  const adapter = new AcpGatewayAdapter(options); adapter.initialize({ protocolVersion: 1 });
  options.projectKey = "/wrong-project";
  const request = { cwd: "/project/ready", mcpServers: [] };
  const creating = adapter.newSession(request); await started.promise;
  request.cwd = "/unprepared"; release.resolve(); await creating;
  const input = { sessionId: "bound", prompt };
  const active = adapter.prompt(input); input.sessionId = "unbound"; await active;
  assert.equal(preparedCwd, "/project/ready");
  assert.equal(submitted[0].workspaceCwd, preparedCwd);
  assert.equal(submitted[0].sessionKey, "bound");
  assert.equal(submitted[0].projectKey, "/project");
});

test("concurrent and later dispose calls await the same close failure", async () => {
  const started = gate(); const release = gate(); const original = new Error("close failed"); let closes = 0;
  const adapter = new AcpGatewayAdapter({ projectKey: "/project", gateway: {
    async newSession() { return { sessionKey: "s" }; },
    async closeSession() { closes++; started.resolve(); await release.promise; throw original; },
    async *submitTurn() { assert.fail("no submit"); },
  }, async prepareSession(input) { return input; }, async sendUpdate() {} });
  adapter.initialize({ protocolVersion: 1 }); await adapter.newSession({ cwd: "/project", mcpServers: [] });
  const first = adapter.dispose(); let secondSettled = false;
  const firstRejected = assert.rejects(first, { code: "result_unknown" });
  const second = adapter.dispose().finally(() => { secondSettled = true; });
  const secondRejected = assert.rejects(second, { code: "result_unknown" });
  await started.promise; assert.equal(secondSettled, false);
  release.resolve(); await Promise.all([firstRejected, secondRejected]);
  await assert.rejects(adapter.dispose(), { code: "result_unknown" });
  assert.equal(closes, 1);
});

test("update barrier holds result and busy admission; independent session remains usable", async () => {
  const entered = gate(); const release = gate(); const cleanup = gate();
  const f = fixture(async function* (input) {
    try {
      yield { type: "assistant_text_delta", runId: input.runId, blockId: "b", text: "a",
        timeline: { version: 1, turnId: input.runId!, id: "b", order: 1, revision: 1, offset: 0 } };
      yield { type: "assistant_text_delta", runId: input.runId, blockId: "b", text: "b",
        timeline: { version: 1, turnId: input.runId!, id: "b", order: 1, revision: 2, offset: 1 } };
      yield terminal(input.runId);
    } finally { cleanup.resolve(); }
  }, async () => { entered.resolve(); await release.promise; });
  f.init(); const first = await f.create(); const second = await f.create();
  let settled = false;
  const active = f.adapter.prompt({ ...first, prompt }).finally(() => { settled = true; });
  await entered.promise;
  assert.equal(settled, false);
  await assert.rejects(f.adapter.prompt({ ...first, prompt }), { code: "SESSION_BUSY" });
  await assert.rejects(f.adapter.dispose(), { code: "CAPABILITY_UNAVAILABLE" });
  const independent = f.adapter.prompt({ ...second, prompt });
  release.resolve();
  assert.deepEqual(await active, { stopReason: "end_turn" });
  await cleanup.promise;
  await independent;
  assert.equal(f.counts().submits, 2);
  await f.adapter.dispose();
});

test("send failure preserves cause, keeps consuming cleanup and never resubmits or resends", async () => {
  let sends = 0; const finished = gate(); const release = gate();
  const original = new Error("send failed");
  const f = fixture(async function* (input) {
    try {
      yield { type: "assistant_text_delta", runId: input.runId, text: "a" };
      yield { type: "assistant_text_delta", runId: input.runId, text: "b" };
      yield terminal(input.runId);
    } finally { finished.resolve(); await release.promise; }
  }, async () => { sends++; throw original; });
  f.init(); const session = await f.create();
  const active = f.adapter.prompt({ ...session, prompt });
  const rejected = assert.rejects(active, error => (error as Error).cause === original);
  await finished.promise;
  await assert.rejects(f.adapter.prompt({ ...session, prompt }), { code: "SESSION_BUSY" });
  release.resolve(); await rejected;
  assert.equal(sends, 1); assert.equal(f.counts().submits, 1);
});

test("missing, ambiguous, failed, cancelled and timeout terminals do not succeed", async () => {
  for (const mode of ["missing", "legacy", "unknown", "cancelled", "timeout", "duplicate", "error", "status", "mismatch"]) {
    const f = fixture(async function* (input) {
      if (mode === "missing") return;
      if (mode === "error") yield { type: "error", runId: input.runId, message: "failed", recoverable: false };
      if (mode === "status") yield { type: "agent_status", runId: input.runId, event: "gateway_delivery_failed" };
      const end = terminal(input.runId) as Extract<GatewayEvent, { type: "turn_completed" }>;
      if (mode === "legacy") delete end.resultType;
      if (["unknown", "cancelled", "timeout"].includes(mode)) end.finishReason = mode;
      if (mode === "mismatch") end.runId = "other";
      yield end;
      if (mode === "duplicate") yield end;
    });
    f.init(); const session = await f.create();
    await assert.rejects(f.adapter.prompt({ ...session, prompt }), { code: "result_unknown" });
    await assert.rejects(f.adapter.prompt({ ...session, prompt }), { code: "result_unknown" });
    assert.equal(f.counts().submits, 1);
  }
});

test("incremental cursor retains offset/replay identity and stops at a fixed capacity", () => {
  const state = createGatewayContentProjectionState({ maxEvents: 3, maxChars: 10000 });
  const event: GatewayEvent = { type: "assistant_text_delta", runId: "r", blockId: "b", text: "x",
    timeline: { version: 1, turnId: "r", id: "b", order: 1, revision: 1, offset: 0 } };
  assert.equal(projectGatewayContent([event], state).updates.length, 1);
  assert.equal(projectGatewayContent([structuredClone(event)], state).updates.length, 0);
  assert.equal(projectGatewayContent([{ ...event, timeline: { ...event.timeline!, revision: 2, offset: 1 } }], state).updates.length, 1);
  assert.match(projectGatewayContent([event], state).unmappable[0].reason, /capacity/);
  assert.equal(state.seen.size, 0);
  assert.equal(state.streams.size, 0);
  assert.equal(projectGatewayContent([event], state).updates.length, 0);
});

test("real InProcessGateway waits session finally and blocks host-success-then-throw delivery failure", async t => {
  for (const failAfterSuccess of [false, true]) {
    const entered = gate(); const release = gate(); let submits = 0;
    const session = { sessionId: "session", snapshot: () => ({ messages: [] }),
      async *submit(_input: unknown, options: AgentSubmitOptions = {}) {
        submits++;
        try {
          yield { type: "turn_completed", sessionId: "session", turnId: options.turnId!,
            result: { type: "success", stopReason: "completed", usage: {}, messages: [] } };
          if (failAfterSuccess) throw new Error("post-success failure");
        } finally { entered.resolve(); await release.promise; }
      }, recordAgentStatusMessage: async () => true,
    } as unknown as AgentSession;
    const router = new SessionRouter({ idleSweepIntervalMs: 0, createSession: () => new AgentHandle(session) });
    const gateway = new InProcessGateway(router, { setSessionCwd() {} });
    t.after(() => gateway.dispose());
    const adapter = new AcpGatewayAdapter({ gateway, projectKey: "/project",
      async prepareSession(input) { return gateway.prepareSession(input); }, async sendUpdate() {} });
    adapter.initialize({ protocolVersion: 1 });
    const binding = await adapter.newSession({ cwd: "/project", mcpServers: [] });
    let settled = false;
    const active = adapter.prompt({ ...binding, prompt }).finally(() => { settled = true; });
    const outcome = failAfterSuccess ? assert.rejects(active, { code: "result_unknown" }) : active;
    await entered.promise;
    assert.equal(settled, false);
    release.resolve(); await outcome;
    assert.equal(submits, 1);
    assert.equal(router.activeTurnRunId(binding.sessionId), undefined);
  }
});
