import assert from "node:assert/strict";
import test from "node:test";
import { RuntimeObservation, type RuntimeRecord } from "../../../src/agent/runtime/observation/RuntimeObservation.js";
import { A2AClientAdapter, type CallInput, type FrozenBinding } from "../../../src/adapters/a2a/A2AClientAdapter.js";
import { executeSessionA2AOperation } from "../../../src/cli/SessionA2AOperation.js";
import { createAgentProjectSessionStorage } from "../../../src/session/storage/ProjectSessionStorage.js";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

const call = { projectKey: "/project", sessionId: "s", turnId: "turn", operationId: "operation" };
const binding: FrozenBinding = { bindingId: "binding", generation: 1, projectKey: call.projectKey, sessionId: call.sessionId,
  endpoint: "http://127.0.0.1:1/rpc", cardUrl: "http://127.0.0.1:1/card", protocolBinding: "JSONRPC", protocolVersion: "1.0" };
const input = (): CallInput => ({ call, operationDeadline: new Date(Date.now() + 5000).toISOString() });
function logs() {
  const records: RuntimeRecord[] = []; const observation = new RuntimeObservation({}, { emit(record) { records.push(record); } });
  return { records, observation, named: (name: string) => records.filter(record => record.name === name) };
}
function client(fetchImpl: typeof fetch) {
  return new A2AClientAdapter({ binding, scope: { call, operations: ["card"] }, credentials: { kind: "anonymous" }, fetchImpl });
}

test("transport, read and matching cancel catches log safe original identity and keep unknown release semantics", async () => {
  const failure = Object.assign(new Error("private-header"), { code: "READ_FAILED" }); const log = logs();
  const c = client(async () => new Response(new ReadableStream({ start(controller) { controller.error(failure); } }),
    { headers: { "content-type": "application/json" } }));
  const result = await log.observation.run(() => c.readCard(input()));
  assert.equal(result.result.kind, "unavailable"); assert.equal(result.localRelease.kind, "released");
  for (const [name, level] of [["a2a.response.read", "warn"], ["a2a.request", "warn"], ["a2a.response.cancel", "debug"]]) {
    const rows = log.named(name); assert.equal(rows.length, 1); assert.equal(rows[0].data.level, level);
    assert.deepEqual(rows[0].data.fields, { ...call, error: { name: "Error", code: "READ_FAILED" } });
  }
  assert.equal(JSON.stringify(log.records).includes("private-header"), false); await c.dispose();
});

test("actual signal abort logs debug and independent reader release failure remains warn and unknown", async () => {
  const log = logs(); const controller = new AbortController(); const aborted = new Error("private-abort");
  const c = client(async (_url, init) => {
    controller.abort(aborted); if (init?.signal?.aborted) throw aborted;
    throw new Error("expected fetch cancellation");
  });
  await log.observation.run(() => c.readCard({ ...input(), signal: controller.signal }));
  assert.equal(log.named("a2a.request")[0].data.level, "debug"); await c.dispose();
  const releaseError = Object.assign(new Error("private-release"), { code: "RELEASE_FAILED" });
  const d = client(async () => ({ ok: true, status: 200, headers: new Headers({ "content-type": "application/json" }),
    body: { getReader: () => ({ read: async () => ({ done: true }), releaseLock() { throw releaseError; } }) } } as unknown as Response));
  const result = await log.observation.run(() => d.readCard(input()));
  assert.equal(result.localRelease.kind, "unknown");
  assert.equal(log.named("a2a.response.release")[0].data.level, "warn"); await d.dispose();
});

test("independent body cancel failure logs warn and preserves unknown local release", async () => {
  const failure = Object.assign(new Error("private-cancel"), { code: "CANCEL_FAILED" }); const log = logs();
  const c = client(async () => ({ ok: false, status: 503, headers: new Headers(), body: { getReader: () => ({
    cancel: async () => { throw failure; }, releaseLock() {},
  }) } } as unknown as Response));
  const result = await log.observation.run(() => c.readCard(input()));
  assert.equal(result.localRelease.kind, "unknown"); assert.equal(log.named("a2a.response.cancel")[0].data.level, "warn");
  if (result.result.kind === "unavailable") assert.equal(result.result.failure.reason, "http"); await c.dispose();
});

test("dispose diagnoses every captured task rejection or unknown release without changing aggregation", async () => {
  const log = logs(); const c = client(async () => { throw new Error("unused"); });
  const owner = c as unknown as { pending: Set<{ controller: AbortController; task: Promise<unknown> }> };
  let reject!: (error: Error) => void; const failure = new Error("private-task");
  const rejected = new Promise((_, fail) => { reject = fail; });
  owner.pending.add({ controller: new AbortController(), task: rejected });
  owner.pending.add({ controller: new AbortController(), task: Promise.resolve({ localRelease: { kind: "unknown", cause: failure } }) });
  await log.observation.run(async () => { const disposal = c.dispose(); reject(failure); await assert.rejects(disposal, /release is unknown/); });
  assert.equal(log.named("a2a.dispose.task").length, 1); assert.equal(log.named("a2a.dispose.release").length, 1);
});

test("logger and terminal stderr failure cannot replace the original transport outcome", async () => {
  const write = process.stderr.write; const failure = new Error("private-original");
  const c = client(async () => { throw failure; });
  const observation = new RuntimeObservation({}, { emit() { throw new Error("logger down"); } });
  process.stderr.write = (() => { throw new Error("stderr down"); }) as typeof write;
  try {
    const result = await observation.run(() => c.readCard(input()));
    assert.equal(result.result.kind, "unavailable");
    if (result.result.kind === "unavailable") assert.equal(result.result.failure.reason, "transport");
    assert.equal(result.localRelease.kind, "released");
  } finally { process.stderr.write = write; await c.dispose(); }
});

test("native query append uncertainty logs original call and keeps remote terminal separate from finite persistence", async t => {
  const root = await mkdtemp(join(tmpdir(), "e-query-log-"));
  const storage = createAgentProjectSessionStorage({ projectRoot: root, pilotHome: root, sessionId: call.sessionId });
  t.after(async () => { await storage.dispose(); await rm(root, { recursive: true, force: true }); });
  const failure = new Error("private-append"); const record = storage.transcript.recordSessionEvent.bind(storage.transcript);
  storage.transcript.recordSessionEvent = async (...args) => {
    if (args[2].type === "a2a_call_observed") throw failure; return record(...args);
  };
  const target = { originSend: call, binding, remote: { taskId: "task" } }; const log = logs();
  const c = new A2AClientAdapter({ binding, scope: { call, operations: ["query"] }, credentials: { kind: "anonymous" },
    fetchImpl: async (_url, init) => {
      const request = JSON.parse(String(init?.body)); return Response.json({ jsonrpc: "2.0", id: request.id,
        result: { id: "task", status: { state: "TASK_STATE_COMPLETED" } } });
    } });
  const result = await log.observation.run(() => executeSessionA2AOperation({ client: c, binding, writer: storage.transcript,
    finite: { consumeA2AObservation: async input => {
      assert.equal(input.observationPersistence.kind, "unknown");
      return { kind: "unknown", reason: "observation_unconfirmed", remote: { kind: "unavailable" },
        contentView: { kind: "unavailable", reason: "observation_unconfirmed" },
        localRelease: input.localRelease, observationPersistence: input.observationPersistence, usage: { kind: "unavailable" } };
    } }, operation: { ...input(), action: "query", target,
      consumer: { kind: "one-shot-subagent", sessionId: call.sessionId, turnId: "parent", subagentId: "child", subagentSessionId: "child-session", definitionId: "definition" } } }));
  assert.equal(result.remote.result.kind, "terminal"); assert.equal(result.finite.kind, "unknown");
  const rows = log.named("a2a.host.query.observation_unconfirmed"); assert.equal(rows.length, 1);
  assert.deepEqual(rows[0].data.fields, { ...call, error: { name: "CommitResultUnknownError", code: "AGENT_LOOP_RESULT_UNKNOWN" } }); await c.dispose();
});
