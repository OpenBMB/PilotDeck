import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test, { type TestContext } from "node:test";
import { startA2AServer } from "../../../src/adapters/a2a/A2AServer.js";
import type { Gateway, GatewayEvent, GatewaySubmitTurnInput } from "../../../src/gateway/protocol/types.js";
import { createA2AServerContinuationPolicy } from "../../../src/permission/A2AServerContinuationPolicy.js";
import { createA2AServerScope } from "../../../src/permission/A2AServerScope.js";
import { admitServerTask, appendServerTaskEvent, consumeServerTaskWait, publishServerTaskWait,
  readServerTask } from "../../../src/session/events/A2AObservation.js";
import { createAgentProjectSessionStorage } from "../../../src/session/storage/ProjectSessionStorage.js";

function gate() {
  let open!: () => void;
  const promise = new Promise<void>(resolve => { open = resolve; });
  return { promise, open };
}

async function fixture(t: TestContext, input: {
  submit?: (turn: GatewaySubmitTurnInput) => AsyncIterable<GatewayEvent>;
  consumeFailure?: "before_save" | "after_save";
  cleanup?: ReturnType<typeof gate>;
} = {}) {
  const root = await mkdtemp(join(tmpdir(), "b-admission-runtime-"));
  const storage = createAgentProjectSessionStorage({ projectRoot: root, pilotHome: root, sessionId: "task" });
  const scope = await createA2AServerScope({ projectRoot: root, token: "test-only", skills: [] });
  const runs: GatewaySubmitTurnInput[] = [];
  const abortRequested = gate();
  const unknownSaved = gate();
  let prepares = 0, closes = 0, aborts = 0;
  const gateway = {
    async newSession() { return { sessionKey: "task" }; },
    async closeSession() { closes++; },
    async *submitTurn(turn: GatewaySubmitTurnInput) {
      runs.push(turn);
      if (input.submit) yield* input.submit(turn);
      else yield { type: "turn_completed", runId: turn.runId, resultType: "success", finishReason: "completed", usage: {} };
    },
    async reconnectInteraction(request: { nextBinding: unknown }) {
      return { outcome: "reconnected", binding: request.nextBinding, requests: [] };
    },
    async disconnectInteraction() { return {}; },
    async listPermissions() { return { requests: [] }; },
    async permissionDecide() { return { delivered: true }; },
    async abortTurnWithConfirmation(turn: { sessionKey: string; runId: string }) {
      aborts++; abortRequested.open(); await input.cleanup?.promise;
      return { ...turn, request: "requested", cleanup: "normal_path_completed" };
    },
  } as unknown as Gateway;
  const server = await startA2AServer({ gateway, scope,
    continuation: createA2AServerContinuationPolicy({ kind: "input", prompt: "Supply task input" }),
    prepare: async () => { prepares++; },
    facts: {
      read: async (requested, historyLength) => readServerTask((await storage.persistence.load()).entries, requested, historyLength),
      admit: request => admitServerTask(storage, request),
      append: async fact => {
        const receipt = await appendServerTaskEvent(storage, fact);
        if (fact.event.kind === "result_unknown") unknownSaved.open();
        return receipt;
      },
      suspend: request => publishServerTaskWait(storage, request),
      consume: async request => {
        if (input.consumeFailure === "before_save") throw new Error("Injected wait save failure");
        const consumed = await consumeServerTaskWait(storage, request);
        if (input.consumeFailure === "after_save" && consumed.kind === "consumed") throw new Error("Injected lost consume confirmation");
        return consumed;
      },
    },
  });
  t.after(async () => {
    input.cleanup?.open();
    await server.dispose(); await storage.dispose(); await rm(root, { recursive: true, force: true });
  });
  const rpc = async (method: string, params: unknown) => {
    const response = await fetch(server.endpoint, { method: "POST",
      headers: { authorization: "Bearer test-only", "content-type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }) });
    return response.json() as Promise<{ result?: { task?: Record<string, unknown> }; error?: unknown }>;
  };
  const view = async () => readServerTask((await storage.persistence.load()).entries,
    { projectKey: scope.projectRoot, sessionId: "task", taskId: "task" })!;
  await rpc("SendMessage", { message: { messageId: "initial", role: "ROLE_USER", parts: [{ text: "Start" }] } });
  const waiting = await view();
  assert.equal((waiting!.task.status as { state: string }).state, "TASK_STATE_INPUT_REQUIRED");
  assert.equal(waiting!.wait!.release.kind, "not_started");
  assert.equal(prepares, 0); assert.equal(runs.length, 0);
  const reply = { messageId: "answer", role: "ROLE_USER", taskId: "task", contextId: waiting!.binding.contextId,
    parts: [{ text: "Run with Ada" }] };
  return { rpc, reply, server, view, runs, abortRequested, unknownSaved,
    counts: () => ({ prepares, closes, aborts }) };
}

test("a failed wait consume cannot prepare or submit the first run", { timeout: 10000 }, async t => {
  const f = await fixture(t, { consumeFailure: "before_save" });
  const before = await f.view();
  assert.ok((await f.rpc("SendMessage", { message: f.reply })).error);
  assert.deepEqual(await f.view(), before);
  assert.equal(f.runs.length, 0); assert.equal(f.counts().prepares, 0);
});

test("a saved consume with lost confirmation cannot mint a run on retry", { timeout: 10000 }, async t => {
  const f = await fixture(t, { consumeFailure: "after_save" });
  assert.ok((await f.rpc("SendMessage", { message: f.reply })).error);
  assert.equal((await f.view())!.wait!.consumed!.messageId, f.reply.messageId);
  assert.equal((await f.rpc("SendMessage", { message: f.reply })).error, undefined);
  assert.equal(f.runs.length, 0); assert.equal(f.counts().prepares, 0);
});

test("concurrent answers consume the original wait and execute at most once", { timeout: 10000 }, async t => {
  const release = gate();
  t.after(() => release.open());
  const f = await fixture(t, { submit: async function* (turn) {
    await release.promise;
    yield { type: "turn_completed", runId: turn.runId, resultType: "success", finishReason: "completed", usage: {} };
  } });
  const answers = await Promise.all([1, 2].map(() => f.rpc("SendMessage", { message: f.reply, configuration: { returnImmediately: true } })));
  assert.ok(answers.some(answer => !answer.error));
  assert.equal(f.counts().prepares, 1); assert.equal(f.runs.length, 1);
  const view = (await f.view())!;
  assert.equal(f.runs[0].runId, view.wait!.consumed!.resumeRunId);
  assert.notEqual(f.runs[0].runId, view.binding.runId);
  assert.equal(f.runs[0].sessionKey, view.binding.sessionId);
  assert.equal(f.runs[0].message, "Run with Ada");
  release.open();
});

test("server disposal waits for both original iterator EOF and cancellation cleanup", { timeout: 10000 }, async t => {
  const entered = gate(), eof = gate(), cleanup = gate();
  t.after(() => { eof.open(); cleanup.open(); });
  const f = await fixture(t, { cleanup, submit: async function* (turn) {
    entered.open(); await eof.promise;
    yield { type: "turn_completed", runId: turn.runId, resultType: "aborted", finishReason: "aborted_streaming", usage: {} };
  } });
  assert.equal((await f.rpc("SendMessage", { message: f.reply, configuration: { returnImmediately: true } })).error, undefined);
  await entered.promise;
  let disposed = false;
  const closing = f.server.dispose().then(() => { disposed = true; });
  await f.abortRequested.promise;
  eof.open(); await new Promise(resolve => setImmediate(resolve));
  assert.equal(disposed, false); assert.equal(f.counts().closes, 0);
  cleanup.open(); await closing;
  assert.deepEqual(f.counts(), { prepares: 1, closes: 1, aborts: 1 });
});

test("an unknown first execution never resends a consumed wait reply", { timeout: 10000 }, async t => {
  const f = await fixture(t, { submit: async function* (turn) {
    yield { type: "assistant_text_delta", runId: turn.runId, text: "partial" };
  } });
  assert.ok((await f.rpc("SendMessage", { message: f.reply })).error);
  await f.unknownSaved.promise;
  assert.equal((await f.view())!.execution.kind, "result_unknown");
  assert.ok((await f.rpc("SendMessage", { message: f.reply })).error);
  assert.equal(f.runs.length, 1); assert.equal(f.counts().prepares, 1);
});
