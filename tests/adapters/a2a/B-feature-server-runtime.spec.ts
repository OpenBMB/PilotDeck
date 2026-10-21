import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test, { type TestContext } from "node:test";
import { startA2AServer } from "../../../src/adapters/a2a/A2AServer.js";
import { createAgentProjectSessionStorage } from "../../../src/session/storage/ProjectSessionStorage.js";
import { admitServerTask, appendServerTaskEvent, readServerTask } from "../../../src/session/events/A2AObservation.js";
import { createA2AServerScope } from "../../../src/permission/A2AServerScope.js";
import type { Gateway, GatewayEvent, GatewaySubmitTurnInput } from "../../../src/gateway/protocol/types.js";

function gate() { let open!: () => void; const promise = new Promise<void>(resolve => { open = resolve; }); return { promise, open }; }
async function fixture(t: TestContext, submit: (input: GatewaySubmitTurnInput) => AsyncIterable<GatewayEvent>, failBridge = false) {
  const root = await mkdtemp(join(tmpdir(), "b-server-runtime-"));
  const storage = createAgentProjectSessionStorage({ projectRoot: root, pilotHome: root, sessionId: "task" });
  const scope = await createA2AServerScope({ projectRoot: root, token: "local-test", skills: [] });
  const stopped = gate();
  let aborts = 0, closes = 0, prepares = 0, appends = 0, binding: unknown;
  const gateway = {
    async newSession() { return { sessionKey: "task" }; },
    async closeSession() { closes++; },
    submitTurn: submit,
    async reconnectInteraction(input: { nextBinding: unknown }) { binding = input.nextBinding; return { outcome: "reconnected", binding, requests: [] }; },
    async disconnectInteraction() { if (failBridge) throw new Error("bridge close failed"); return {}; },
    async listPermissions() { return { requests: [] }; }, async permissionDecide() { return { delivered: true }; },
    async abortTurnWithConfirmation(input: { sessionKey: string; runId: string }) {
      aborts++; stopped.open(); return { ...input, request: "requested", cleanup: "normal_path_completed" };
    },
  } as unknown as Gateway;
  const server = await startA2AServer({ scope, gateway, prepare: async () => { prepares++; }, facts: {
    read: async (requested, historyLength) => readServerTask((await storage.persistence.load()).entries, requested, historyLength),
    admit: input => admitServerTask(storage, input), append: fact => { appends++; return appendServerTaskEvent(storage, fact); },
  } });
  t.after(async () => {
    stopped.open(); await server.dispose().catch(() => {}); await storage.dispose(); await rm(root, { recursive: true, force: true });
  });
  const rpc = async (method: string, params: unknown) => {
    const response = await fetch(server.endpoint, { method: "POST", headers: { authorization: "Bearer local-test", "content-type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }) });
    return response.json() as Promise<{ result?: Record<string, unknown>; error?: unknown }>;
  };
  return { server, stopped, rpc, storage, root: scope.projectRoot, counts: () => ({ aborts, closes }),
    admissionCounts: () => ({ prepares, appends }) };
}
const message = { messageId: "first", role: "ROLE_USER", parts: [{ text: "hello" }] };

test("server stop still aborts, drains and closes the original run when permission cleanup fails", { timeout: 10000 }, async t => {
  const entered = gate(), release = gate();
  let finished = false;
  const f = await fixture(t, async function* (input) {
    yield { type: "assistant_text_delta", runId: input.runId, text: "started" };
    entered.open(); await release.promise;
    yield { type: "turn_completed", runId: input.runId, resultType: "aborted", finishReason: "aborted_streaming", usage: {} };
    finished = true;
  }, true);
  const sent = await f.rpc("SendMessage", { message, configuration: { returnImmediately: true } });
  assert.equal(sent.error, undefined); await entered.promise;
  const closing = f.server.dispose();
  await f.stopped.promise; assert.equal(finished, false);
  release.open(); await assert.rejects(closing, AggregateError);
  assert.equal(finished, true); assert.deepEqual(f.counts(), { aborts: 1, closes: 1 });
});

test("unknown execution closes its SSE response and preserves nonterminal native facts", { timeout: 10000 }, async t => {
  const release = gate();
  const f = await fixture(t, async function* (input) {
    yield { type: "assistant_text_delta", runId: input.runId, text: "partial" };
    await release.promise;
  });
  const deadline = AbortSignal.timeout(5000);
  const response = await fetch(f.server.endpoint, { method: "POST", headers: { authorization: "Bearer local-test", "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 2, method: "SendStreamingMessage", params: { message } }), signal: deadline });
  const reader = response.body!.getReader();
  const first = await reader.read(); assert.equal(first.done, false);
  release.open();
  let ended = false;
  try { while (!(await reader.read()).done) {} ended = true; }
  catch { assert.equal(response.body!.locked, true); ended = true; }
  assert.equal(ended, true);
  assert.equal(deadline.aborted, false, "server must close the unknown stream before the client timeout");
  const entries = (await f.storage.persistence.load()).entries;
  const view = readServerTask(entries, { projectKey: f.root, sessionId: "task", taskId: "task" })!;
  assert.equal(view.execution.kind, "result_unknown");
  assert.equal((view.task.status as { state: string }).state, "TASK_STATE_WORKING");
  assert.equal(entries.filter(entry => entry.type === "a2a_server_task_event" && entry.fact.event.kind === "status"
    && (entry.fact.event.status.state as string).includes("COMPLETED")).length, 0);
});

test("cold nonterminal task facts cannot admit a followup without a live waiting consumer", { timeout: 10000 }, async t => {
  const runs: string[] = [];
  const f = await fixture(t, async function* (input) { runs.push(input.runId!); yield { type: "assistant_text_delta", runId: input.runId, text: "partial" }; });
  const binding = { projectKey: f.root, sessionId: "task", taskId: "task", contextId: "context", runId: "original-run" };
  await admitServerTask(f.storage, { binding, eventId: "seed", message });
  for (const state of ["TASK_STATE_SUBMITTED", "TASK_STATE_WORKING", "TASK_STATE_INPUT_REQUIRED", "TASK_STATE_AUTH_REQUIRED"]) {
    await appendServerTaskEvent(f.storage, { binding, eventId: state, event: { kind: "status", status: { state } } });
    const before = (await f.storage.persistence.load()).entries;
    const rejected = await f.rpc("SendMessage", { message: { ...message, messageId: `next-${state}`, taskId: "task", contextId: binding.contextId },
      configuration: { returnImmediately: false } });
    assert.ok(rejected.error, state);
    assert.deepEqual(f.admissionCounts(), { prepares: 0, appends: 0 });
    assert.equal(runs.length, 0);
    assert.deepEqual((await f.storage.persistence.load()).entries, before);
    const queried = await f.rpc("GetTask", { id: "task" });
    assert.equal(queried.error, undefined);
    assert.deepEqual(queried.result?.status, { state });
    assert.deepEqual(readServerTask(before, binding)?.binding, binding);
  }
});
