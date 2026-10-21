import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test, { type TestContext } from "node:test";
import type { CancelTaskObservation, QueryOutcome, FirstSendObservation } from "../../src/adapters/a2a/A2AClientAdapter.js";
import { admitA2ACall, appendA2AObservation, prepareLiveA2ASend, appendA2ASendObservation,
  prepareLiveA2ACancel, appendA2ACancelObservation, readA2ACancelFacts,
  type A2ACancelAdmission, type A2AConfirmedFact } from "../../src/session/events/A2AObservation.js";
import { createAgentProjectSessionStorage, readAgentProjectSessionPersistence } from "../../src/session/storage/ProjectSessionStorage.js";

function gate() { let resolve!: () => void; const promise = new Promise<void>(done => { resolve = done; }); return { promise, resolve }; }
const observedAt = "2026-10-21T00:00:00.000Z";
async function fixture(t: TestContext) {
  const directory = await mkdtemp(join(tmpdir(), "a-phase4-cancel-"));
  const options = { projectRoot: join(directory, "project"), pilotHome: join(directory, "home"), sessionId: "session" };
  const storage = createAgentProjectSessionStorage(options);
  t.after(async () => { await storage.dispose(); await rm(directory, { recursive: true, force: true }); });
  const call = (operationId: string) => ({ projectKey: options.projectRoot, sessionId: options.sessionId, turnId: "turn", operationId });
  const binding = { bindingId: "host", generation: 1, projectKey: options.projectRoot, sessionId: options.sessionId,
    endpoint: "https://peer.example/rpc", cardUrl: "https://peer.example/card", protocolVersion: "1.0" as const, protocolBinding: "JSONRPC" as const };
  async function query(mode: "unknown" | "known" | "old" = "unknown", name = "query"): Promise<A2ACancelAdmission> {
    const target = { originSend: call(`origin-${name}`), binding, remote: { taskId: `task-${name}` } };
    const admitted = await admitA2ACall(storage.transcript, { call: call(name), target,
      request: { method: "GetTask", params: { id: target.remote.taskId, historyLength: 0 } } });
    const previous = { remote: mode === "known" ? { ...target.remote, contextId: "learned" } : target.remote,
      state: "TASK_STATE_WORKING" as const, source: "task_query" as const, observedAt };
    const observation: QueryOutcome["observation"] = mode === "known"
      ? { target, current: { kind: "known", state: previous.state }, lastConfirmation: previous }
      : { target, current: { kind: "unknown", failure: { reason: "transport" } }, ...(mode === "old" ? { lastConfirmation: previous } : {}) };
    const observed = await appendA2AObservation(storage.transcript, { admission: admitted.fact, call: call(name), observation });
    return { call: call(`cancel-${name}`), target: { ...target, remote: observation.lastConfirmation?.remote ?? target.remote },
      targetSource: { kind: "query", admission: admitted.fact, observation: observed.fact }, request: { id: target.remote.taskId },
      ...(observation.lastConfirmation ? { previousConfirmation: observation.lastConfirmation } : {}) };
  }
  async function send(kind: "task" | "message" | "unknown"): Promise<A2ACancelAdmission> {
    const name = `send-${kind}`; const origin = call(name);
    const admitted = await prepareLiveA2ASend(storage.transcript, { call: origin, originSend: origin, binding,
      request: { message: { messageId: name, role: "ROLE_USER", parts: [{ text: "input" }] },
        configuration: { acceptedOutputModes: ["text/plain"], historyLength: 0, returnImmediately: true } } }, () => ({}));
    const remote = { taskId: `task-${name}`, contextId: "context" };
    const current: FirstSendObservation["current"] = kind === "task"
      ? { kind, remote, state: "TASK_STATE_WORKING", source: "send_response", observedAt }
      : kind === "message" ? { kind, remote: { messageId: "reply", contextId: "context" }, source: "send_response", observedAt }
        : { kind, failure: { reason: "transport" } };
    const observed = await appendA2ASendObservation(storage.transcript, { admission: admitted.admission.fact, call: origin,
      observation: { originSend: origin, binding, requestMessageId: name, current } });
    return { call: call(`cancel-${name}`), target: { originSend: origin, binding, remote },
      targetSource: { kind: "send", admission: admitted.admission.fact, observation: observed.fact }, request: { id: remote.taskId },
      ...(current.kind === "task" ? { previousConfirmation: { remote, state: current.state, source: current.source, observedAt } } : {}) };
  }
  return { options, storage, call, binding, query, send };
}
function canceled(input: A2ACancelAdmission): CancelTaskObservation {
  return { target: input.target, current: { kind: "known", state: "TASK_STATE_CANCELED" },
    lastConfirmation: { remote: input.target.remote, state: "TASK_STATE_CANCELED", source: "cancel_response", observedAt } };
}
function unknown(input: A2ACancelAdmission): CancelTaskObservation {
  return { target: input.target, current: { kind: "unknown", failure: { reason: "not_cancelable", rpcCode: -32002 } },
    ...(input.previousConfirmation ? { lastConfirmation: input.previousConfirmation } : {}) };
}

test("query unknown without confirmation admits an explicit cancel and cold facts never mint live", async t => {
  const f = await fixture(t); const input = await f.query(); let creates = 0;
  const prepared = await prepareLiveA2ACancel(f.storage.transcript, input, () => { creates++; return {}; });
  const observed = await appendA2ACancelObservation(f.storage.transcript, { admission: prepared.admission.fact, call: input.call, observation: canceled(input) });
  await f.storage.dispose(); const before = await readFile(f.storage.transcriptPath, "utf8");
  const entries = (await readAgentProjectSessionPersistence(f.options)).entries;
  const refs = { binding: input.target.binding, admission: prepared.admission.fact, observation: observed.fact };
  const facts = readA2ACancelFacts(entries, refs);
  assert.equal(facts.provenance, "local_cancel_observation"); assert.equal("live" in facts, false); assert.equal("execute" in facts, false);
  assert.equal(facts.admitted.previousConfirmation, undefined); assert.equal(facts.admitted.target.originSend.operationId, "origin-query");
  assert.throws(() => readA2ACancelFacts(entries.slice(2), refs));
  assert.throws(() => readA2ACancelFacts([...entries, entries[0]], refs));
  assert.throws(() => readA2ACancelFacts(entries, { ...refs, binding: { ...f.binding, generation: 2 } }));
  assert.equal(await readFile(f.storage.transcriptPath, "utf8"), before);
  const cold = createAgentProjectSessionStorage(f.options); t.after(() => cold.dispose());
  await assert.rejects(prepareLiveA2ACancel(cold.transcript, input, () => { creates++; return {}; }), /not fresh/);
  assert.equal(creates, 1);
});

test("query learned context, old confirmation and send task preserve exact source identities", async t => {
  const f = await fixture(t);
  const records: { input: A2ACancelAdmission; prepared: { admission: A2AConfirmedFact }; observed: A2AConfirmedFact }[] = [];
  for (const input of [await f.query("known"), await f.query("old", "old-query"), await f.send("task")]) {
    const prepared = await prepareLiveA2ACancel(f.storage.transcript, input, () => ({}));
    const observation = unknown(input);
    const observed = await appendA2ACancelObservation(f.storage.transcript, { admission: prepared.admission.fact, call: input.call, observation });
    records.push({ input, prepared, observed });
  }
  const entries = (await readAgentProjectSessionPersistence(f.options)).entries;
  for (const r of records) {
    const facts = readA2ACancelFacts(entries, { binding: f.binding, admission: r.prepared.admission.fact, observation: r.observed.fact });
    assert.deepEqual(facts.observation.lastConfirmation, r.input.previousConfirmation);
    assert.deepEqual(facts.admitted.target.remote, r.input.previousConfirmation!.remote);
  }
  assert.equal(records[0].input.target.remote.contextId, "learned");
  assert.throws(() => readA2ACancelFacts(entries, { binding: f.binding, admission: records[0].prepared.admission.fact, observation: records[1].observed.fact }));
});

test("source validation rejects forged refs, wrong binding, task, origin, request and fabricated or missing confirmation", async t => {
  const f = await fixture(t); const input = await f.query("known"); let creates = 0;
  const { previousConfirmation: _previous, ...missing } = input;
  const variants = [missing,
    { ...input, targetSource: { ...input.targetSource, admission: { ...input.targetSource.admission, receiptId: "forged" } } },
    { ...input, target: { ...input.target, binding: { ...f.binding, generation: 2 } } },
    { ...input, target: { ...input.target, remote: { taskId: "other" } } },
    { ...input, target: { ...input.target, originSend: { ...input.target.originSend, operationId: "other" } } },
    { ...input, request: { id: "other" } },
    { ...input, request: { id: input.request.id, tenant: "other" } },
    { ...input, previousConfirmation: { ...input.previousConfirmation!, source: "cancel_response" } },
    { ...input, targetSource: { ...input.targetSource, kind: "cancel" } },
  ];
  for (const value of variants) await assert.rejects(prepareLiveA2ACancel(f.storage.transcript, value as A2ACancelAdmission, () => { creates++; return {}; }));
  for (const kind of ["message", "unknown"] as const) await assert.rejects(prepareLiveA2ACancel(f.storage.transcript, await f.send(kind), () => { creates++; return {}; }));
  const noConfirmation = await f.query("unknown", "no-confirmation");
  await assert.rejects(prepareLiveA2ACancel(f.storage.transcript, { ...noConfirmation, previousConfirmation: input.previousConfirmation }, () => { creates++; return {}; }));
  assert.equal(creates, 0);
});

test("native cancel save gate admits one concurrent fresh creator and creator throw cannot reconstruct", async t => {
  const f = await fixture(t); const input = await f.query(); const entered = gate(); const release = gate(); let creates = 0;
  const record = f.storage.transcript.recordSessionEvent.bind(f.storage.transcript);
  f.storage.transcript.recordSessionEvent = async (...args) => { entered.resolve(); await release.promise; await record(...args); };
  const create = () => { creates++; return {}; };
  const one = prepareLiveA2ACancel(f.storage.transcript, input, create); const two = prepareLiveA2ACancel(f.storage.transcript, input, create);
  const both = Promise.allSettled([one, two]); await entered.promise; assert.equal(creates, 0); release.resolve();
  assert.equal((await both).filter(result => result.status === "fulfilled").length, 1); assert.equal(creates, 1);
  f.storage.transcript.recordSessionEvent = record;
  const failed = { ...input, call: f.call("creator-fails") };
  await assert.rejects(prepareLiveA2ACancel(f.storage.transcript, failed, () => { throw new Error("creator failed"); }), /creator failed/);
  await assert.rejects(prepareLiveA2ACancel(f.storage.transcript, failed, create), /not fresh/); assert.equal(creates, 1);
  await assert.rejects(prepareLiveA2ACancel(f.storage.transcript, { ...input, call: input.targetSource.admission.call }, create));
});

test("ack loss or void admission never mint and lost observation ack only recovers the original fact", async t => {
  const f = await fixture(t); const input = await f.query("old"); let creates = 0; let writes = 0;
  const record = f.storage.transcript.recordSessionEvent.bind(f.storage.transcript);
  f.storage.transcript.recordSessionEvent = async (...args) => { writes++; await record(...args); throw new Error("ack lost"); };
  await assert.rejects(prepareLiveA2ACancel(f.storage.transcript, input, () => { creates++; return {}; }), error => (error as { outcome?: string }).outcome === "result_unknown");
  await assert.rejects(prepareLiveA2ACancel(f.storage.transcript, input, () => { creates++; return {}; }), /not fresh/);
  assert.equal(creates, 0); assert.equal(writes, 1);
  f.storage.transcript.recordSessionEvent = async () => {};
  await assert.rejects(prepareLiveA2ACancel(f.storage.transcript, { ...input, call: f.call("void") }, () => { creates++; return {}; }));
  assert.equal(creates, 0); f.storage.transcript.recordSessionEvent = record;
  const next = { ...input, call: f.call("append-lost") };
  const prepared = await prepareLiveA2ACancel(f.storage.transcript, next, () => ({})); writes = 0;
  f.storage.transcript.recordSessionEvent = async (...args) => { writes++; await record(...args); throw new Error("observed ack lost"); };
  const value = { admission: prepared.admission.fact, call: next.call, observation: unknown(next) };
  await assert.rejects(appendA2ACancelObservation(f.storage.transcript, value));
  const observed = await appendA2ACancelObservation(f.storage.transcript, value);
  assert.equal(writes, 1);
  const restored = readA2ACancelFacts((await readAgentProjectSessionPersistence(f.options)).entries,
    { binding: f.binding, admission: prepared.admission.fact, observation: observed.fact });
  assert.deepEqual(restored.observation, value.observation);
});

test("append requires exact cancel refs and keeps unknown confirmation separate from cancel_response", async t => {
  const f = await fixture(t); const input = await f.query("known");
  const prepared = await prepareLiveA2ACancel(f.storage.transcript, input, () => ({}));
  const observation = unknown(input); const original = { admission: prepared.admission.fact, call: input.call, observation };
  const { lastConfirmation: _last, ...withoutPrevious } = observation;
  for (const value of [
    { ...original, admission: { ...original.admission, entryId: "forged" } },
    { ...original, observation: withoutPrevious },
    { ...original, observation: { ...observation, lastConfirmation: { ...observation.lastConfirmation!, source: "cancel_response" } } },
    { ...original, observation: { ...canceled(input), lastConfirmation: input.previousConfirmation } },
    { ...original, observation: { ...canceled(input), lastConfirmation: { ...canceled(input).lastConfirmation!, remote: { taskId: input.request.id, contextId: "wrong" } } } },
  ]) await assert.rejects(appendA2ACancelObservation(f.storage.transcript, value as Parameters<typeof appendA2ACancelObservation>[1]));
  const saved = await appendA2ACancelObservation(f.storage.transcript, original);
  assert.deepEqual(await appendA2ACancelObservation(f.storage.transcript, original), saved);
});

test("cancel input snapshots before source reads and failed post-save confirmation cannot mint", async t => {
  const f = await fixture(t); const input = await f.query(); const mutable = { ...input, target: { ...input.target, remote: { ...input.target.remote } } };
  const starting = prepareLiveA2ACancel(f.storage.transcript, mutable, () => ({})); mutable.target.remote.taskId = "changed";
  const prepared = await starting; const entries = (await readAgentProjectSessionPersistence(f.options)).entries;
  const entry = entries.find(value => value.entryId === prepared.admission.fact.entryId);
  assert.ok(entry?.type === "a2a_call_admitted" && entry.action === "cancel"); assert.equal(entry.cancel.target.remote.taskId, input.request.id);
  const query = f.storage.transcript.queryCommitEntries!.bind(f.storage.transcript); const next = { ...input, call: f.call("post-save") }; let ownReads = 0; let creates = 0;
  const operationId = JSON.stringify(["a2a", next.call.projectKey, next.call.sessionId, next.call.turnId, next.call.operationId, "admitted"]);
  f.storage.transcript.queryCommitEntries = async id => { if (id === operationId && ++ownReads === 2) throw new Error("post-save read failed"); return query(id); };
  await assert.rejects(prepareLiveA2ACancel(f.storage.transcript, next, () => { creates++; return {}; }), error => (error as { outcome?: string }).outcome === "result_unknown");
  f.storage.transcript.queryCommitEntries = query;
  await assert.rejects(prepareLiveA2ACancel(f.storage.transcript, next, () => { creates++; return {}; }), /not fresh/); assert.equal(creates, 0);
});
