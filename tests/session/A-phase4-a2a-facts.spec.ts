import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test, { type TestContext } from "node:test";
import type { FrozenBinding, LocalIdentity, QueryOutcome } from "../../src/adapters/a2a/A2AClientAdapter.js";
import { admitA2ACall, appendA2AObservation, readA2ATarget,
  type A2AQueryAdmission } from "../../src/session/events/A2AObservation.js";
import { createAgentProjectSessionStorage, readAgentProjectSessionPersistence } from "../../src/session/storage/ProjectSessionStorage.js";
import type { AgentTranscriptWriter } from "../../src/session/transcript/TranscriptWriter.js";

function gate() { let resolve!: () => void; const promise = new Promise<void>(done => { resolve = done; }); return { promise, resolve }; }
async function fixture(t: TestContext) {
  const directory = await mkdtemp(join(tmpdir(), "a-phase4-a2a-"));
  const projectKey = join(directory, "project");
  const options = { projectRoot: projectKey, pilotHome: join(directory, "home"), sessionId: "session" };
  const storage = createAgentProjectSessionStorage(options);
  t.after(async () => { await storage.dispose(); await rm(directory, { recursive: true, force: true }); });
  const binding: FrozenBinding = { bindingId: "host", generation: 1, projectKey, sessionId: options.sessionId,
    endpoint: "https://peer.example/rpc", cardUrl: "https://peer.example/card", protocolVersion: "1.0", protocolBinding: "JSONRPC" };
  const call: LocalIdentity = { projectKey, sessionId: options.sessionId, turnId: "query-turn", operationId: "query-1" };
  const admission = (taskId = "task-1", operationId = call.operationId): A2AQueryAdmission => ({
    call: { ...call, operationId }, target: { binding, originSend: { ...call, turnId: "historical-turn", operationId: "host-origin" },
      remote: { taskId, contextId: `context-${taskId}` } }, request: { method: "GetTask", params: { id: taskId, historyLength: 0 } },
  });
  return { storage, options, binding, call, admission };
}
function known(input: A2AQueryAdmission): QueryOutcome["observation"] {
  return { target: input.target, current: { kind: "known", state: "TASK_STATE_WORKING" },
    lastConfirmation: { remote: input.target.remote, state: "TASK_STATE_WORKING", source: "task_query", observedAt: "2026-10-21T00:00:00.000Z" } };
}
async function save(f: Awaited<ReturnType<typeof fixture>>, query = f.admission()) {
  const admitted = await admitA2ACall(f.storage.transcript, query);
  const observed = await appendA2AObservation(f.storage.transcript, { admission: admitted.fact, call: query.call, observation: known(query) });
  return { admitted, observed };
}

test("native save and fresh read recover exact refs for two tasks without assuming a local send", async t => {
  const f = await fixture(t); const one = await save(f); const two = await save(f, f.admission("task-2", "query-2"));
  await f.storage.dispose();
  const before = await readFile(f.storage.transcriptPath, "utf8");
  const fresh = await readAgentProjectSessionPersistence(f.options);
  for (const [saved, taskId] of [[one, "task-1"], [two, "task-2"]] as const) {
    const result = readA2ATarget(fresh.entries, { binding: f.binding, admission: saved.admitted.fact, observation: saved.observed.fact });
    assert.equal(result.provenance, "host_query_fact"); assert.equal(result.target.remote.taskId, taskId);
    assert.equal(result.call.turnId, "query-turn"); assert.equal(result.target.originSend.turnId, "historical-turn");
    assert.equal(result.target.originSend.operationId, "host-origin");
    assert.ok(Object.isFrozen(result.observation.target.binding));
  }
  assert.throws(() => readA2ATarget(fresh.entries, { binding: f.binding, admission: one.admitted.fact, observation: two.observed.fact }));
  assert.equal(await readFile(f.storage.transcriptPath, "utf8"), before);
  assert.deepEqual(fresh.entries.map(entry => entry.type), ["a2a_call_admitted", "a2a_call_observed", "a2a_call_admitted", "a2a_call_observed"]);
});

test("one call is idempotent for the same fact and rejects request or observation conflicts", async t => {
  const f = await fixture(t); const query = f.admission();
  const [first, repeated] = await Promise.all([admitA2ACall(f.storage.transcript, query), admitA2ACall(f.storage.transcript, query)]);
  assert.deepEqual(first, repeated);
  await assert.rejects(admitA2ACall(f.storage.transcript, f.admission("other")));
  await assert.rejects(admitA2ACall(f.storage.transcript, { ...query, request: { method: "GetTask", params: { id: "wrong", historyLength: 0 } } }));
  const input = { admission: first.fact, call: query.call, observation: known(query) };
  const observed = await appendA2AObservation(f.storage.transcript, input);
  assert.deepEqual(await appendA2AObservation(f.storage.transcript, input), observed);
  await assert.rejects(appendA2AObservation(f.storage.transcript, { ...input,
    observation: { ...input.observation, current: { kind: "unknown", failure: { reason: "transport" } } } }));
  assert.equal((await readAgentProjectSessionPersistence(f.options)).entries.length, 2);
});

test("append verifies the original admission ref, call and entire target before writing", async t => {
  const f = await fixture(t); const query = f.admission(); const admitted = await admitA2ACall(f.storage.transcript, query);
  const original = { admission: admitted.fact, call: query.call, observation: known(query) };
  for (const change of [
    { admission: { ...admitted.fact, receiptId: "forged" } },
    { admission: { ...admitted.fact, entryId: "forged" } },
    { admission: { ...admitted.fact, sequence: admitted.fact.sequence + 1 } },
    { call: { ...query.call, operationId: "other" } },
    { observation: known(f.admission("other")) },
    { observation: { ...known(query), target: { ...query.target, binding: { ...f.binding, generation: 2 } } } },
  ]) await assert.rejects(appendA2AObservation(f.storage.transcript, { ...original, ...change }));
  assert.equal((await readAgentProjectSessionPersistence(f.options)).entries.length, 1);
});

test("unknown preserves a same-target old confirmation without changing current state", async t => {
  const f = await fixture(t); const query = f.admission(); const admitted = await admitA2ACall(f.storage.transcript, query);
  const old = known(query).lastConfirmation!;
  const observation: QueryOutcome["observation"] = { target: query.target, current: { kind: "unknown", failure: { reason: "http", httpStatus: 503 } }, lastConfirmation: old };
  const observed = await appendA2AObservation(f.storage.transcript, { admission: admitted.fact, call: query.call, observation });
  const result = readA2ATarget((await readAgentProjectSessionPersistence(f.options)).entries,
    { binding: f.binding, admission: admitted.fact, observation: observed.fact });
  assert.equal(result.observation.current.kind, "unknown"); assert.deepEqual(result.observation.lastConfirmation, old);
  const other = { ...observation, lastConfirmation: { ...old, remote: { taskId: "other" } } };
  await assert.rejects(appendA2AObservation(f.storage.transcript, { admission: admitted.fact, call: query.call, observation: other }));
  await assert.rejects(appendA2AObservation(f.storage.transcript, { admission: admitted.fact, call: query.call,
    observation: { ...observation, current: { kind: "unknown", failure: { reason: "transport", cause: new Error("not JSON") } } } }));
});

test("cold refs reject missing, duplicate, corrupt and cross-binding complete commits", async t => {
  const f = await fixture(t); const stored = await save(f); const entries = (await readAgentProjectSessionPersistence(f.options)).entries;
  const refs = { binding: f.binding, admission: stored.admitted.fact, observation: stored.observed.fact };
  assert.throws(() => readA2ATarget([], refs));
  assert.throws(() => readA2ATarget(entries.slice(0, 1), refs));
  assert.throws(() => readA2ATarget([...entries, entries[0]], refs));
  assert.throws(() => readA2ATarget(entries, { ...refs, binding: { ...f.binding, projectKey: "/other" } }));
  assert.throws(() => readA2ATarget(entries, { ...refs, admission: { ...refs.admission, receiptId: "forged" } }));
  for (const change of [
    (entry: any) => { entry.schemaVersion = 2; },
    (entry: any) => { entry.action = "send"; },
    (entry: any) => { entry.runtimeCommit.input.call.operationId = "other"; },
    (entry: any) => { entry.runtimeCommit.receiptId = "other"; },
    (entry: any) => { entry.query.target.originSend.projectKey = "/other"; },
    (entry: any) => { entry.query.request.params.historyLength = 1; },
  ]) {
    const corrupt = structuredClone(entries); change(corrupt[0]);
    assert.throws(() => readA2ATarget(corrupt, refs));
  }
});

test("append acknowledgement loss recovers only the original full commit without a second append", async t => {
  const f = await fixture(t); const writer = f.storage.transcript; const original = writer.recordSessionEvent.bind(writer);
  let writes = 0;
  writer.recordSessionEvent = async (...args) => { writes++; await original(...args); throw new Error("ack lost"); };
  const query = f.admission();
  await assert.rejects(admitA2ACall(writer, query), error => (error as { outcome?: string }).outcome === "result_unknown");
  const admitted = await admitA2ACall(writer, query); assert.equal(writes, 1);
  const input = { admission: admitted.fact, call: query.call, observation: known(query) };
  await assert.rejects(appendA2AObservation(writer, input), error => (error as { outcome?: string }).outcome === "result_unknown");
  const observed = await appendA2AObservation(writer, input); assert.equal(writes, 2);
  assert.equal(readA2ATarget((await readAgentProjectSessionPersistence(f.options)).entries,
    { binding: f.binding, admission: admitted.fact, observation: observed.fact }).target.remote.taskId, "task-1");
});

test("held and missing persistence acknowledgement never return a fact confirmation", async t => {
  const f = await fixture(t); const entered = gate(); const release = gate(); const original = f.storage.transcript.recordSessionEvent.bind(f.storage.transcript);
  f.storage.transcript.recordSessionEvent = async (...args) => { entered.resolve(); await release.promise; await original(...args); };
  let done = false; const running = admitA2ACall(f.storage.transcript, f.admission()); void running.then(() => { done = true; });
  await entered.promise; await new Promise<void>(resolve => setImmediate(resolve)); assert.equal(done, false);
  release.resolve(); await running;
  const skipped: AgentTranscriptWriter = { queryCommitEntries: async () => [], recordSessionEvent: async () => {},
    recordAcceptedInput: async () => {}, recordDurableMessage: async () => {}, recordTurnResult: async () => {} };
  await assert.rejects(admitA2ACall(skipped, f.admission("other", "skipped")), error => (error as { outcome?: string }).outcome === "result_unknown");
  const noReader = { ...skipped, queryCommitEntries: undefined };
  await assert.rejects(admitA2ACall(noReader, f.admission("other", "no-reader")), /read capability/);
});

test("a known query may learn context from its actual confirmation without rewriting the host target", async t => {
  const f = await fixture(t); const original = f.admission();
  const query = { ...original, target: { ...original.target, remote: { taskId: original.target.remote.taskId } } };
  const admitted = await admitA2ACall(f.storage.transcript, query);
  const observation = { ...known(original), target: query.target };
  const observed = await appendA2AObservation(f.storage.transcript, { admission: admitted.fact, call: query.call, observation });
  const result = readA2ATarget((await readAgentProjectSessionPersistence(f.options)).entries,
    { binding: f.binding, admission: admitted.fact, observation: observed.fact });
  assert.equal(result.target.remote.contextId, undefined);
  assert.equal(result.observation.lastConfirmation?.remote.contextId, original.target.remote.contextId);
});
