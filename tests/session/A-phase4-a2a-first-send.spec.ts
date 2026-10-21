import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test, { type TestContext } from "node:test";
import { prepareLiveA2ASend, appendA2ASendObservation, readA2ASendFacts, admitA2ACall, readA2ATarget,
  type A2ASendAdmission, type A2AConfirmedFact } from "../../src/session/events/A2AObservation.js";
import { createAgentProjectSessionStorage, readAgentProjectSessionPersistence } from "../../src/session/storage/ProjectSessionStorage.js";
import type { FirstSendOutcome } from "../../src/adapters/a2a/A2AClientAdapter.js";

function gate() { let resolve!: () => void; const promise = new Promise<void>(done => { resolve = done; }); return { promise, resolve }; }
async function fixture(t: TestContext) {
  const directory = await mkdtemp(join(tmpdir(), "a-phase4-first-send-"));
  const options = { projectRoot: join(directory, "project"), pilotHome: join(directory, "home"), sessionId: "session" };
  const storage = createAgentProjectSessionStorage(options);
  t.after(async () => { await storage.dispose(); await rm(directory, { recursive: true, force: true }); });
  const input = (operationId = "first-send"): A2ASendAdmission => {
    const call = { projectKey: options.projectRoot, sessionId: options.sessionId, turnId: "turn", operationId };
    return { call, originSend: call, binding: { bindingId: "host", generation: 1, projectKey: options.projectRoot,
      sessionId: options.sessionId, endpoint: "https://peer.example/rpc", cardUrl: "https://peer.example/card", protocolVersion: "1.0", protocolBinding: "JSONRPC" },
    request: { message: { messageId: `message-${operationId}`, role: "ROLE_USER", parts: [{ text: "first input" }] },
      configuration: { acceptedOutputModes: ["text/plain"], historyLength: 0, returnImmediately: true } } };
  };
  return { options, storage, input };
}
function task(input: A2ASendAdmission, taskId = "task"): FirstSendOutcome["observation"] {
  return { originSend: input.originSend, binding: input.binding, requestMessageId: input.request.message.messageId,
    current: { kind: "task", remote: { taskId, contextId: `context-${taskId}` }, state: "TASK_STATE_INPUT_REQUIRED",
      source: "send_response", observedAt: "2026-10-21T00:00:00.000Z" } };
}

test("original save gate admits exactly one concurrent creator and same-call reconstruction cannot mint", async t => {
  const f = await fixture(t); const input = f.input(); const entered = gate(); const release = gate();
  const record = f.storage.transcript.recordSessionEvent.bind(f.storage.transcript); let creates = 0;
  f.storage.transcript.recordSessionEvent = async (...args) => { entered.resolve(); await release.promise; await record(...args); };
  const create = () => { creates++; return { marker: "only-live" }; };
  const first = prepareLiveA2ASend(f.storage.transcript, input, create);
  const duplicate = prepareLiveA2ASend(f.storage.transcript, input, create);
  const both = Promise.allSettled([first, duplicate]);
  await entered.promise; assert.equal(creates, 0); release.resolve();
  const results = await both;
  assert.equal(results.filter(result => result.status === "fulfilled").length, 1); assert.equal(creates, 1);
  await assert.rejects(prepareLiveA2ASend(f.storage.transcript, structuredClone(input), create), /not fresh/);
  assert.equal(creates, 1);
});

test("creator throw and admission acknowledgement loss never recreate a live capability", async t => {
  const f = await fixture(t); let creates = 0;
  const failure = new Error("creator failed");
  await assert.rejects(prepareLiveA2ASend(f.storage.transcript, f.input(), () => { creates++; throw failure; }), error => error === failure);
  await assert.rejects(prepareLiveA2ASend(f.storage.transcript, f.input(), () => { creates++; return {}; }), /not fresh/);
  const record = f.storage.transcript.recordSessionEvent.bind(f.storage.transcript); let writes = 0;
  f.storage.transcript.recordSessionEvent = async (...args) => { writes++; await record(...args); throw new Error("ack lost"); };
  await assert.rejects(prepareLiveA2ASend(f.storage.transcript, f.input("lost"), () => { creates++; return {}; }),
    error => (error as { outcome?: string }).outcome === "result_unknown");
  await assert.rejects(prepareLiveA2ASend(f.storage.transcript, f.input("lost"), () => { creates++; return {}; }), /not fresh/);
  assert.equal(creates, 1); assert.equal(writes, 1);
});

test("cold send facts recover two exact observations without live fields or restored eligibility", async t => {
  const f = await fixture(t); const records = [];
  for (const name of ["one", "two"]) {
    const input = f.input(name); const prepared = await prepareLiveA2ASend(f.storage.transcript, input, () => ({}));
    const observation = name === "one" ? task(input) : { originSend: input.originSend, binding: input.binding,
      requestMessageId: input.request.message.messageId, current: { kind: "message" as const,
        remote: { messageId: "remote-message", contextId: "remote-context" }, source: "send_response" as const, observedAt: "2026-10-21T00:00:00.000Z" } };
    const observed = await appendA2ASendObservation(f.storage.transcript, { admission: prepared.admission.fact, call: input.call, observation });
    records.push({ prepared, observed, input });
  }
  await f.storage.dispose(); const before = await readFile(f.storage.transcriptPath, "utf8");
  const fresh = await readAgentProjectSessionPersistence(f.options);
  for (const record of records) {
    const restored = readA2ASendFacts(fresh.entries, { binding: record.input.binding,
      admission: record.prepared.admission.fact, observation: record.observed.fact });
    assert.equal(restored.provenance, "local_send_observation"); assert.equal("live" in restored, false); assert.equal("execute" in restored, false);
    assert.equal(restored.admitted.request.message.messageId, record.input.request.message.messageId);
    if (restored.observation.current.kind === "message") assert.equal("taskId" in restored.observation.current.remote, false);
  }
  const one = records[0]; const two = records[1];
  assert.throws(() => readA2ASendFacts(fresh.entries, { binding: one.input.binding, admission: one.prepared.admission.fact, observation: two.observed.fact }));
  assert.equal(await readFile(f.storage.transcriptPath, "utf8"), before);
  const cold = createAgentProjectSessionStorage(f.options); t.after(() => cold.dispose());
  let creates = 0;
  await assert.rejects(prepareLiveA2ASend(cold.transcript, one.input, () => { creates++; return {}; }), /not fresh/);
  assert.equal(creates, 0);
});

test("send append checks complete admission refs and exact binding, origin, message identity and source", async t => {
  const f = await fixture(t); const input = f.input(); const prepared = await prepareLiveA2ASend(f.storage.transcript, input, () => ({}));
  const original = { admission: prepared.admission.fact, call: input.call, observation: task(input) };
  for (const change of [
    { admission: { ...original.admission, receiptId: "forged" } },
    { call: { ...input.call, operationId: "other" } },
    { observation: { ...original.observation, binding: { ...input.binding, generation: 2 } } },
    { observation: { ...original.observation, requestMessageId: "other" } },
    { observation: { ...original.observation, originSend: { ...input.originSend, turnId: "other" } } },
    { observation: { ...original.observation, current: { ...original.observation.current, source: "task_query" } } },
  ]) await assert.rejects(appendA2ASendObservation(f.storage.transcript, { ...original, ...change } as Parameters<typeof appendA2ASendObservation>[1]));
  assert.equal((await readAgentProjectSessionPersistence(f.options)).entries.length, 1);
  const observed = await appendA2ASendObservation(f.storage.transcript, original);
  assert.deepEqual(await appendA2ASendObservation(f.storage.transcript, original), observed);
  const entries = (await readAgentProjectSessionPersistence(f.options)).entries;
  const refs = { binding: input.binding, admission: prepared.admission.fact, observation: observed.fact };
  assert.throws(() => readA2ASendFacts([...entries, entries[0]], refs));
  assert.throws(() => readA2ASendFacts(entries.slice(0, 1), refs));
  assert.throws(() => readA2ASendFacts(entries, { ...refs, binding: { ...input.binding, generation: 2 } }));
  assert.throws(() => readA2ATarget(entries, refs));
});

test("query admissions and prior receipts cannot become first-send credentials", async t => {
  const f = await fixture(t); const input = f.input(); let creates = 0;
  const target = { originSend: input.call, binding: input.binding, remote: { taskId: "host-task" } };
  const query = await admitA2ACall(f.storage.transcript, { call: input.call, target,
    request: { method: "GetTask", params: { id: "host-task", historyLength: 0 } } });
  await assert.rejects(prepareLiveA2ASend(f.storage.transcript, input, () => { creates++; return {}; }));
  await assert.rejects(appendA2ASendObservation(f.storage.transcript, { admission: query.fact, call: input.call, observation: task(input) }));
  assert.equal(creates, 0); assert.equal((await readAgentProjectSessionPersistence(f.options)).entries.length, 1);
});

test("unknown send observation and lost append acknowledgement preserve original identities without another live creator", async t => {
  const f = await fixture(t); const input = f.input(); let creates = 0;
  const prepared = await prepareLiveA2ASend(f.storage.transcript, input, () => { creates++; return {}; });
  const observation: FirstSendOutcome["observation"] = { originSend: input.originSend, binding: input.binding,
    requestMessageId: input.request.message.messageId, current: { kind: "unknown", failure: { reason: "transport" } } };
  const original = f.storage.transcript.recordSessionEvent.bind(f.storage.transcript); let writes = 0;
  f.storage.transcript.recordSessionEvent = async (...args) => { writes++; await original(...args); throw new Error("observation ack lost"); };
  const value = { admission: prepared.admission.fact, call: input.call, observation };
  await assert.rejects(appendA2ASendObservation(f.storage.transcript, value), error => (error as { outcome?: string }).outcome === "result_unknown");
  const observed = await appendA2ASendObservation(f.storage.transcript, value);
  const restored = readA2ASendFacts((await readAgentProjectSessionPersistence(f.options)).entries,
    { binding: input.binding, admission: prepared.admission.fact, observation: observed.fact });
  assert.deepEqual(restored.observation, observation); assert.equal(writes, 1);
  await assert.rejects(prepareLiveA2ASend(f.storage.transcript, input, () => { creates++; return {}; }), /not fresh/);
  assert.equal(creates, 1);
});

test("preparation captures caller input and cannot mint on void or failed post-save confirmation", async t => {
  const f = await fixture(t); const input = structuredClone(f.input()); let captured: A2AConfirmedFact | undefined;
  const mutablePart: { text: string } = { text: "first input" };
  const mutableInput = { ...input, request: { ...input.request, message: { ...input.request.message, parts: [mutablePart] } } };
  const creating = prepareLiveA2ASend(f.storage.transcript, mutableInput, admission => { captured = admission; return {}; });
  mutablePart.text = "caller changed";
  const prepared = await creating; assert.equal(captured, prepared.admission);
  const entry = (await readAgentProjectSessionPersistence(f.options)).entries[0];
  assert.ok(entry.type === "a2a_call_admitted" && entry.action === "send");
  assert.equal(entry.send.request.message.parts[0].text, "first input");
  const second = f.input("void"); let creates = 0;
  const record = f.storage.transcript.recordSessionEvent.bind(f.storage.transcript);
  f.storage.transcript.recordSessionEvent = async () => {};
  await assert.rejects(prepareLiveA2ASend(f.storage.transcript, second, () => { creates++; return {}; }),
    error => (error as { outcome?: string }).outcome === "result_unknown");
  assert.equal(creates, 0);
  f.storage.transcript.recordSessionEvent = record;
  const query = f.storage.transcript.queryCommitEntries!.bind(f.storage.transcript); let reads = 0;
  f.storage.transcript.queryCommitEntries = async id => {
    if (++reads === 2) throw new Error("post-save confirmation unavailable");
    return query(id);
  };
  const third = f.input("post-save");
  await assert.rejects(prepareLiveA2ASend(f.storage.transcript, third, () => { creates++; return {}; }),
    error => (error as { outcome?: string }).outcome === "result_unknown");
  f.storage.transcript.queryCommitEntries = query;
  await assert.rejects(prepareLiveA2ASend(f.storage.transcript, third, () => { creates++; return {}; }), /not fresh/);
  assert.equal(creates, 0);
});
