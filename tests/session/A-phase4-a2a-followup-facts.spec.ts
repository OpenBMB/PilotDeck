import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test, { type TestContext } from "node:test";
import type { FollowupObservation, QueryOutcome, TaskState } from "../../src/adapters/a2a/A2AClientAdapter.js";
import { admitA2ACall, appendA2AObservation, prepareLiveA2ASend, appendA2ASendObservation,
  prepareLiveA2AFollowup, appendA2AFollowupObservation, readA2AFollowupFacts,
  type A2AFollowupAdmission, type A2AConfirmedFact } from "../../src/session/events/A2AObservation.js";
import { createAgentProjectSessionStorage, readAgentProjectSessionPersistence } from "../../src/session/storage/ProjectSessionStorage.js";

const observedAt = "2026-10-21T00:00:00.000Z";
function gate() { let resolve!: () => void; const promise = new Promise<void>(done => { resolve = done; }); return { promise, resolve }; }
async function fixture(t: TestContext) {
  const directory = await mkdtemp(join(tmpdir(), "a-phase4-followup-"));
  const options = { projectRoot: join(directory, "project"), pilotHome: join(directory, "home"), sessionId: "session" };
  const storage = createAgentProjectSessionStorage(options);
  t.after(async () => { await storage.dispose(); await rm(directory, { recursive: true, force: true }); });
  const call = (operationId: string) => ({ projectKey: options.projectRoot, sessionId: options.sessionId, turnId: "turn", operationId });
  const binding = { bindingId: "host", generation: 1, projectKey: options.projectRoot, sessionId: options.sessionId,
    endpoint: "https://peer.example/rpc", cardUrl: "https://peer.example/card", protocolVersion: "1.0" as const, protocolBinding: "JSONRPC" as const };
  const request = (remote: { taskId: string; contextId?: string }, messageId: string): A2AFollowupAdmission["request"] => ({
    message: { messageId, role: "ROLE_USER", ...remote, parts: [{ text: "more input" }] },
    configuration: { acceptedOutputModes: ["text/plain"], historyLength: 0, returnImmediately: true } });
  async function query(name = "query", mode: "unknown" | "known" | "old" = "unknown", state: TaskState = "TASK_STATE_INPUT_REQUIRED"): Promise<A2AFollowupAdmission> {
    const target = { originSend: call(`origin-${name}`), binding, remote: { taskId: `task-${name}` } };
    const admitted = await admitA2ACall(storage.transcript, { call: call(name), target,
      request: { method: "GetTask", params: { id: target.remote.taskId, historyLength: 0 } } });
    const previous = { remote: mode === "known" ? { ...target.remote, contextId: "learned" } : target.remote,
      state, source: "task_query" as const, observedAt };
    const observation: QueryOutcome["observation"] = mode === "known"
      ? { target, current: { kind: "known", state }, lastConfirmation: previous }
      : { target, current: { kind: "unknown", failure: { reason: "transport" } }, ...(mode === "old" ? { lastConfirmation: previous } : {}) };
    const observed = await appendA2AObservation(storage.transcript, { admission: admitted.fact, call: call(name), observation });
    const remote = observation.lastConfirmation?.remote ?? target.remote;
    return { call: call(`followup-${name}`), target: { ...target, remote }, targetSource: { kind: "query", admission: admitted.fact, observation: observed.fact },
      request: request(remote, `new-${name}`), ...(observation.lastConfirmation ? { previousConfirmation: observation.lastConfirmation } : {}) };
  }
  async function send(kind: "task" | "message" | "unknown", state: TaskState = "TASK_STATE_WORKING"): Promise<A2AFollowupAdmission> {
    const origin = call(`send-${kind}-${state}`); const messageId = origin.operationId;
    const prepared = await prepareLiveA2ASend(storage.transcript, { call: origin, originSend: origin, binding,
      request: { message: { messageId, role: "ROLE_USER", parts: [{ text: "first" }] },
        configuration: { acceptedOutputModes: ["text/plain"], historyLength: 0, returnImmediately: true } } }, () => ({}));
    const remote = { taskId: origin.operationId, contextId: "context" };
    const current = kind === "task" ? { kind, remote, state, source: "send_response" as const, observedAt }
      : kind === "message" ? { kind, remote: { messageId: "reply", contextId: "context" }, source: "send_response" as const, observedAt }
        : { kind, failure: { reason: "transport" as const } };
    const observed = await appendA2ASendObservation(storage.transcript, { admission: prepared.admission.fact, call: origin,
      observation: { originSend: origin, binding, requestMessageId: messageId, current } });
    return { call: call(`followup-${origin.operationId}`), target: { originSend: origin, binding, remote },
      targetSource: { kind: "send", admission: prepared.admission.fact, observation: observed.fact }, request: request(remote, `new-${messageId}`),
      ...(current.kind === "task" ? { previousConfirmation: { remote, state, source: current.source, observedAt } } : {}) };
  }
  return { options, storage, call, binding, query, send };
}
function task(input: A2AFollowupAdmission, state: TaskState = "TASK_STATE_WORKING"): FollowupObservation {
  const current = { kind: "task" as const, remote: { ...input.target.remote, contextId: input.target.remote.contextId ?? "learned-response" },
    state, source: "send_response" as const, observedAt };
  return { target: input.target, requestMessageId: input.request.message.messageId, current,
    lastConfirmation: { remote: current.remote, state, source: current.source, observedAt } };
}
function unknown(input: A2AFollowupAdmission): FollowupObservation {
  return { target: input.target, requestMessageId: input.request.message.messageId, current: { kind: "unknown", failure: { reason: "protocol" } },
    ...(input.previousConfirmation ? { lastConfirmation: input.previousConfirmation } : {}) };
}

test("unknown query task-only followup saves exact new message and cold facts cannot restore live", async t => {
  const f = await fixture(t); const input = await f.query(); let creates = 0;
  const prepared = await prepareLiveA2AFollowup(f.storage.transcript, input, () => { creates++; return {}; });
  const observation = task(input); const observed = await appendA2AFollowupObservation(f.storage.transcript, { admission: prepared.admission.fact, call: input.call, observation });
  await f.storage.dispose(); const before = await readFile(f.storage.transcriptPath, "utf8");
  const entries = (await readAgentProjectSessionPersistence(f.options)).entries;
  const refs = { binding: f.binding, admission: prepared.admission.fact, observation: observed.fact };
  const facts = readA2AFollowupFacts(entries, refs);
  assert.equal(facts.provenance, "local_followup_observation"); assert.equal("live" in facts, false); assert.equal("execute" in facts, false);
  assert.equal(facts.admitted.previousConfirmation, undefined); assert.equal(facts.admitted.request.message.contextId, undefined);
  assert.equal(facts.observation.lastConfirmation?.remote.contextId, "learned-response");
  assert.throws(() => readA2AFollowupFacts(entries.slice(2), refs));
  assert.throws(() => readA2AFollowupFacts([...entries, entries[0]], refs));
  assert.throws(() => readA2AFollowupFacts(entries, { ...refs, binding: { ...f.binding, generation: 2 } }));
  assert.equal(await readFile(f.storage.transcriptPath, "utf8"), before);
  const cold = createAgentProjectSessionStorage(f.options); t.after(() => cold.dispose());
  await assert.rejects(prepareLiveA2AFollowup(cold.transcript, input, () => { creates++; return {}; }), /not fresh/); assert.equal(creates, 1);
});

test("source context and original confirmations survive associated message or unknown observations", async t => {
  const f = await fixture(t);
  const records: { input: A2AFollowupAdmission; admission: A2AConfirmedFact; observed: A2AConfirmedFact }[] = [];
  for (const input of [await f.query("known", "known"), await f.query("old", "old"), await f.send("task")]) {
    const prepared = await prepareLiveA2AFollowup(f.storage.transcript, input, () => ({}));
    const observation: FollowupObservation = input.targetSource.kind === "send" ? {
      target: input.target, requestMessageId: input.request.message.messageId,
      current: { kind: "message", remote: { messageId: "reply", taskId: input.target.remote.taskId, contextId: "context" }, source: "send_response", observedAt },
      lastConfirmation: input.previousConfirmation } : unknown(input);
    const observed = await appendA2AFollowupObservation(f.storage.transcript, { admission: prepared.admission.fact, call: input.call, observation });
    records.push({ input, admission: prepared.admission, observed });
  }
  const entries = (await readAgentProjectSessionPersistence(f.options)).entries;
  for (const r of records) assert.deepEqual(readA2AFollowupFacts(entries,
    { binding: f.binding, admission: r.admission.fact, observation: r.observed.fact }).observation.lastConfirmation, r.input.previousConfirmation);
  assert.equal(records[0].input.target.remote.contextId, "learned");
  assert.throws(() => readA2AFollowupFacts(entries, { binding: f.binding, admission: records[0].admission.fact, observation: records[1].observed.fact }));
});

test("all confirmed terminal states reject including unknown carrying an old terminal", async t => {
  const f = await fixture(t); let creates = 0;
  for (const state of ["TASK_STATE_COMPLETED", "TASK_STATE_FAILED", "TASK_STATE_CANCELED", "TASK_STATE_REJECTED"] as const) {
    for (const mode of ["known", "old"] as const) await assert.rejects(prepareLiveA2AFollowup(f.storage.transcript,
      await f.query(`${mode}-${state}`, mode, state), () => { creates++; return {}; }));
    await assert.rejects(prepareLiveA2AFollowup(f.storage.transcript, await f.send("task", state), () => { creates++; return {}; }));
  }
  assert.equal(creates, 0);
});

test("followup rejects source forgeries, missing old confirmation, wrong task/context and reused send message", async t => {
  const f = await fixture(t); const input = await f.send("task"); let creates = 0;
  const { previousConfirmation: _previous, ...missing } = input;
  for (const value of [missing,
    { ...input, targetSource: { ...input.targetSource, observation: { ...input.targetSource.observation, receiptId: "forged" } } },
    { ...input, target: { ...input.target, binding: { ...f.binding, generation: 2 } } },
    { ...input, request: { ...input.request, message: { ...input.request.message, messageId: input.target.originSend.operationId } } },
    { ...input, request: { ...input.request, message: { ...input.request.message, taskId: "other" } } },
    { ...input, request: { ...input.request, message: { ...input.request.message, contextId: "other" } } },
    { ...input, request: { ...input.request, tenant: "other" } },
    { ...input, previousConfirmation: { ...input.previousConfirmation!, source: "cancel_response" } },
  ]) await assert.rejects(prepareLiveA2AFollowup(f.storage.transcript, value as A2AFollowupAdmission, () => { creates++; return {}; }));
  for (const kind of ["message", "unknown"] as const) await assert.rejects(prepareLiveA2AFollowup(f.storage.transcript, await f.send(kind), () => { creates++; return {}; }));
  const host = await f.query();
  await assert.rejects(prepareLiveA2AFollowup(f.storage.transcript, { ...host, request: { ...host.request, message: { ...host.request.message, contextId: "invented" } } }, () => { creates++; return {}; }));
  assert.equal(creates, 0);
});

test("followup original save grants only its fresh creator and failure cannot restore capability", async t => {
  const f = await fixture(t); const input = await f.query(); const entered = gate(); const release = gate(); let creates = 0;
  const record = f.storage.transcript.recordSessionEvent.bind(f.storage.transcript);
  f.storage.transcript.recordSessionEvent = async (...args) => { entered.resolve(); await release.promise; await record(...args); };
  const create = () => { creates++; return {}; };
  const both = Promise.allSettled([prepareLiveA2AFollowup(f.storage.transcript, input, create), prepareLiveA2AFollowup(f.storage.transcript, input, create)]);
  await entered.promise; assert.equal(creates, 0); release.resolve(); assert.equal((await both).filter(r => r.status === "fulfilled").length, 1);
  f.storage.transcript.recordSessionEvent = record; assert.equal(creates, 1);
  await assert.rejects(prepareLiveA2AFollowup(f.storage.transcript, input, create), /not fresh/);
  const failed = { ...input, call: f.call("creator-failed") };
  await assert.rejects(prepareLiveA2AFollowup(f.storage.transcript, failed, () => { throw new Error("creator failed"); }), /creator failed/);
  await assert.rejects(prepareLiveA2AFollowup(f.storage.transcript, failed, create), /not fresh/);
  await assert.rejects(prepareLiveA2AFollowup(f.storage.transcript, { ...input, call: input.targetSource.admission.call }, create)); assert.equal(creates, 1);
});

test("followup ack loss, void and post-save read failure never mint while append ack recovers only original fact", async t => {
  const f = await fixture(t); const input = await f.query(); let creates = 0; let writes = 0;
  const record = f.storage.transcript.recordSessionEvent.bind(f.storage.transcript);
  f.storage.transcript.recordSessionEvent = async (...args) => { writes++; await record(...args); throw new Error("ack lost"); };
  const create = () => { creates++; return {}; };
  await assert.rejects(prepareLiveA2AFollowup(f.storage.transcript, input, create));
  await assert.rejects(prepareLiveA2AFollowup(f.storage.transcript, input, create), /not fresh/); assert.equal(writes, 1);
  f.storage.transcript.recordSessionEvent = async () => {};
  await assert.rejects(prepareLiveA2AFollowup(f.storage.transcript, { ...input, call: f.call("void") }, create));
  f.storage.transcript.recordSessionEvent = record;
  const query = f.storage.transcript.queryCommitEntries!.bind(f.storage.transcript); const next = { ...input, call: f.call("post-read") }; let ownReads = 0;
  f.storage.transcript.queryCommitEntries = async id => { if (id === JSON.stringify(["a2a", next.call.projectKey, next.call.sessionId, next.call.turnId, next.call.operationId, "admitted"]) && ++ownReads === 2) throw new Error("read unavailable"); return query(id); };
  await assert.rejects(prepareLiveA2AFollowup(f.storage.transcript, next, create)); f.storage.transcript.queryCommitEntries = query;
  await assert.rejects(prepareLiveA2AFollowup(f.storage.transcript, next, create), /not fresh/); assert.equal(creates, 0);
  const appendInput = { ...input, call: f.call("append") }; const prepared = await prepareLiveA2AFollowup(f.storage.transcript, appendInput, () => ({})); writes = 0;
  f.storage.transcript.recordSessionEvent = async (...args) => { writes++; await record(...args); throw new Error("observed ack lost"); };
  const value = { admission: prepared.admission.fact, call: appendInput.call, observation: unknown(appendInput) };
  await assert.rejects(appendA2AFollowupObservation(f.storage.transcript, value)); const observed = await appendA2AFollowupObservation(f.storage.transcript, value);
  assert.equal(writes, 1); assert.deepEqual(readA2AFollowupFacts((await readAgentProjectSessionPersistence(f.options)).entries,
    { binding: f.binding, admission: prepared.admission.fact, observation: observed.fact }).observation, value.observation);
});

test("followup captures mutable request and rejects response task, context, message and confirmation changes", async t => {
  const f = await fixture(t); const input = await f.query("known", "known"); const part = { text: "more input" };
  const mutable = { ...input, request: { ...input.request, message: { ...input.request.message, parts: [part] } } };
  const starting = prepareLiveA2AFollowup(f.storage.transcript, mutable, () => ({})); part.text = "changed";
  const prepared = await starting; const original = { admission: prepared.admission.fact, call: input.call, observation: task(input) };
  for (const value of [
    { ...original, admission: { ...original.admission, entryId: "forged" } },
    { ...original, observation: { ...original.observation, requestMessageId: "other" } },
    { ...original, observation: { ...original.observation, current: { ...original.observation.current, remote: { taskId: "other", contextId: "learned" } } } },
    { ...original, observation: { ...unknown(input), lastConfirmation: undefined } },
    { ...original, observation: { ...unknown(input), lastConfirmation: { ...input.previousConfirmation!, source: "cancel_response" } } },
    { ...original, observation: { ...unknown(input), current: { kind: "message", remote: { messageId: "m", taskId: input.target.remote.taskId, contextId: "wrong" }, source: "send_response", observedAt } } },
  ]) await assert.rejects(appendA2AFollowupObservation(f.storage.transcript, value as Parameters<typeof appendA2AFollowupObservation>[1]));
  const saved = await appendA2AFollowupObservation(f.storage.transcript, original);
  assert.deepEqual(await appendA2AFollowupObservation(f.storage.transcript, original), saved);
  const facts = readA2AFollowupFacts((await readAgentProjectSessionPersistence(f.options)).entries,
    { binding: f.binding, admission: prepared.admission.fact, observation: saved.fact });
  assert.equal(facts.admitted.request.message.parts[0].text, "more input");
});
