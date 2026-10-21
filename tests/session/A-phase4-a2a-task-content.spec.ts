import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test, { type TestContext } from "node:test";
import { admitA2ACall, appendA2AObservation, prepareLiveA2ASend, appendA2ASendObservation,
  prepareLiveA2ACancel, appendA2ACancelObservation, prepareLiveA2AFollowup, appendA2AFollowupObservation,
  loadA2AObservationFacts, readA2AObservationFacts, readA2ATaskContent, consumeA2ATerminal,
  type A2AObservationSource, type A2AObservationInput } from "../../src/session/events/A2AObservation.js";
import { createAgentProjectSessionStorage, readAgentProjectSessionPersistence } from "../../src/session/storage/ProjectSessionStorage.js";
import type { A2ATaskContent } from "../../src/adapters/a2a/A2AContentMapper.js";
import type { TaskState } from "../../src/adapters/a2a/A2AClientAdapter.js";

const observedAt = "2026-10-21T00:00:00.000Z";
function content(text = "same"): A2ATaskContent {
  return { kind: "supported", taskId: "task", contextId: "context", usage: { availability: "unavailable" }, artifacts: [
    { artifactId: "one", index: 0, canonical: { role: "assistant", content: [{ type: "text", text }, { type: "text", text }] },
      parts: [{ index: 0, content: "text", extensions: ["urn:source"] }, { index: 1, content: "text" }], metadata: { tokens: 999, cost: 77 } },
    { artifactId: "two", index: 1, canonical: { role: "assistant", content: [{ type: "text", text: "[Remote resource reference]\nURI: https://resource.invalid/file\nFilename: file\nMedia type: text/plain" }] },
      parts: [{ index: 0, content: "url", filename: "file", mediaType: "text/plain" }] },
  ] };
}
async function fixture(t: TestContext) {
  const directory = await mkdtemp(join(tmpdir(), "a-task-content-"));
  const options = { projectRoot: directory, pilotHome: directory, sessionId: "session" };
  const storage = createAgentProjectSessionStorage(options);
  t.after(async () => { await storage.dispose(); await rm(directory, { recursive: true, force: true }); });
  const call = (operationId: string) => ({ projectKey: directory, sessionId: "session", turnId: `turn-${operationId}`, operationId });
  const binding = { bindingId: "binding", generation: 1, projectKey: directory, sessionId: "session",
    endpoint: "https://peer.invalid/rpc", cardUrl: "https://peer.invalid/card", protocolVersion: "1.0" as const, protocolBinding: "JSONRPC" as const };
  const target = { originSend: call("origin"), binding, remote: { taskId: "task", contextId: "context" } };
  const consumer = { kind: "one-shot-subagent" as const, sessionId: "session", turnId: "parent", subagentId: "child", subagentSessionId: "child-session", definitionId: "definition" };
  const request = { message: { messageId: "message", role: "ROLE_USER" as const, parts: [{ text: "input" }] },
    configuration: { acceptedOutputModes: ["text/plain"] as readonly ["text/plain"], historyLength: 0 as const, returnImmediately: true as const } };
  async function queryInput(name: string, taskContent?: A2ATaskContent, state: TaskState = "TASK_STATE_COMPLETED"): Promise<A2AObservationInput> {
    const local = call(name); const admitted = await admitA2ACall(storage.transcript, { call: local, target,
      request: { method: "GetTask", params: { id: "task", historyLength: 0 } } });
    return { call: local, admission: admitted.fact, observation: { target, current: { kind: "known", state },
      lastConfirmation: { remote: target.remote, state, source: "task_query", observedAt },
      ...(taskContent === undefined ? {} : { taskContent }) } };
  }
  async function query(name: string, taskContent?: A2ATaskContent, state?: TaskState): Promise<A2AObservationSource> {
    const input = await queryInput(name, taskContent, state); const observed = await appendA2AObservation(storage.transcript, input);
    return { action: "query", admission: input.admission, observation: observed.fact };
  }
  return { storage, options, call, binding, target, consumer, request, query, queryInput };
}

test("all four observations persist ordered Task content under their exact original commits", async t => {
  const f = await fixture(t); const sources: A2AObservationSource[] = [await f.query("query", content(), "TASK_STATE_INPUT_REQUIRED")];
  const local = f.call("send"); const sent = await prepareLiveA2ASend(f.storage.transcript, { call: local, originSend: local, binding: f.binding, request: f.request }, () => ({}));
  const observed = await appendA2ASendObservation(f.storage.transcript, { call: local, admission: sent.admission.fact,
    observation: { originSend: local, binding: f.binding, requestMessageId: "message", taskContent: content(), current: {
      kind: "task", remote: f.target.remote, state: "TASK_STATE_COMPLETED", source: "send_response", observedAt } } });
  sources.push({ action: "send", admission: sent.admission.fact, observation: observed.fact });
  const targetSource = { kind: "query" as const, admission: sources[0].admission, observation: sources[0].observation };
  const previousConfirmation = { remote: f.target.remote, state: "TASK_STATE_INPUT_REQUIRED" as const, source: "task_query" as const, observedAt };
  for (const action of ["cancel", "followup"] as const) {
    const call = f.call(action);
    if (action === "cancel") {
      const admitted = await prepareLiveA2ACancel(f.storage.transcript, { call, target: f.target, targetSource, previousConfirmation, request: { id: "task" } }, () => ({}));
      const saved = await appendA2ACancelObservation(f.storage.transcript, { call, admission: admitted.admission.fact,
        observation: { target: f.target, current: { kind: "known", state: "TASK_STATE_COMPLETED" }, taskContent: content(),
          lastConfirmation: { remote: f.target.remote, state: "TASK_STATE_COMPLETED", source: "cancel_response", observedAt } } });
      sources.push({ action, admission: admitted.admission.fact, observation: saved.fact });
    } else {
      const admitted = await prepareLiveA2AFollowup(f.storage.transcript, { call, target: f.target, targetSource, previousConfirmation,
        request: { ...f.request, message: { ...f.request.message, taskId: "task", contextId: "context" } } }, () => ({}));
      const saved = await appendA2AFollowupObservation(f.storage.transcript, { call, admission: admitted.admission.fact,
        observation: { target: f.target, requestMessageId: "message", taskContent: content(),
          current: { kind: "task", remote: f.target.remote, state: "TASK_STATE_COMPLETED", source: "send_response", observedAt },
          lastConfirmation: { remote: f.target.remote, state: "TASK_STATE_COMPLETED", source: "send_response", observedAt } } });
      sources.push({ action, admission: admitted.admission.fact, observation: saved.fact });
    }
  }
  await f.storage.dispose(); const bytes = await readFile(f.storage.transcriptPath, "utf8");
  const cold = createAgentProjectSessionStorage(f.options); t.after(() => cold.dispose());
  for (const source of sources) {
    const facts = await loadA2AObservationFacts(cold.transcript, { binding: f.binding, source });
    const view = readA2ATaskContent(facts, source); assert.equal(view.kind, "snapshot");
    if (view.kind !== "snapshot") continue;
    assert.deepEqual(view.content, content()); assert.deepEqual(view.source, source);
    assert.ok(Object.isFrozen(view.content)); assert.ok(Object.isFrozen(view.source.observation.call));
    assert.throws(() => { (view.source.observation.call as { operationId: string }).operationId = "mutated"; });
  }
  assert.equal(await readFile(f.storage.transcriptPath, "utf8"), bytes);
});

test("legacy absent content is unavailable while explicit empty content is a saved empty snapshot", async t => {
  const f = await fixture(t); const legacy = await f.query("legacy");
  const empty = await f.query("empty", { kind: "supported", taskId: "task", contextId: "context", artifacts: [], usage: { availability: "unavailable" } });
  const read = async (source: A2AObservationSource) => readA2ATaskContent(await loadA2AObservationFacts(f.storage.transcript, { binding: f.binding, source }), source);
  assert.deepEqual(await read(legacy), { kind: "unavailable", reason: "not_recorded" });
  const view = await read(empty); assert.equal(view.kind, "snapshot");
  if (view.kind === "snapshot" && view.content.kind === "supported") assert.deepEqual(view.content.artifacts, []);
});

test("new query refs expose changed snapshots after one terminal consumption without rewriting old content", async t => {
  const f = await fixture(t); const first = await f.query("first", content());
  const same = await f.query("same", content()); const changed = await f.query("changed", content("changed"));
  const input = { consumer: f.consumer, binding: f.binding, source: first };
  assert.equal((await consumeA2ATerminal(f.storage.transcript, input)).kind, "consumed");
  for (const source of [same, changed]) assert.equal((await consumeA2ATerminal(f.storage.transcript, { ...input, source })).kind, "already_consumed");
  for (const [source, expected] of [[first, content()], [same, content()], [changed, content("changed")]] as const) {
    const view = readA2ATaskContent(await loadA2AObservationFacts(f.storage.transcript, { binding: f.binding, source }), source);
    assert.equal(view.kind, "snapshot"); if (view.kind === "snapshot") assert.deepEqual(view.content, expected);
  }
  const entries = (await readAgentProjectSessionPersistence(f.options)).entries;
  assert.equal(entries.filter(entry => entry.type === "a2a_terminal_consumed").length, 1);
  assert.equal(entries.filter(entry => entry.type === "subagent_completed").length, 0);
});

test("unsupported content remains saved beside the real terminal state and is not partial success", async t => {
  const f = await fixture(t); const unsupported: A2ATaskContent = { kind: "unsupported", taskId: "task", contextId: "context",
    issue: { path: "task.artifacts[1].parts[0]", reason: "raw unsupported" } };
  const source = await f.query("unsupported", unsupported); const facts = await loadA2AObservationFacts(f.storage.transcript, { binding: f.binding, source });
  assert.equal(facts.facts.observation.current.kind, "known");
  assert.deepEqual(readA2ATaskContent(facts, source), { kind: "snapshot", source, content: unsupported });
  assert.equal((await consumeA2ATerminal(f.storage.transcript, { consumer: f.consumer, binding: f.binding, source })).kind, "consumed");
});

test("invalid content identity shape ordering and non-Task provenance never enter an observation", async t => {
  const f = await fixture(t); const changes: ((value: Record<string, any>) => void)[] = [
    value => { value.taskId = "other"; }, value => { value.contextId = "other"; },
    value => { value.artifacts[1].artifactId = "one"; }, value => { value.artifacts[0].index = 1; },
    value => { value.artifacts[0].parts[0].index = 1; }, value => { value.artifacts[0].canonical.content[0].type = "image"; },
    value => { value.usage.availability = "available"; }, value => { value.artifacts[0].append = true; },
    value => { value.artifacts[0].parts[0].metadata = "bad"; },
    value => { value.artifacts[0].parts[0].extensions = [123]; },
  ];
  for (const [index, change] of changes.entries()) {
    const bad = structuredClone(content()); change(bad);
    await assert.rejects(appendA2AObservation(f.storage.transcript, await f.queryInput(`invalid-${index}`, bad)));
  }
  const unknown = await f.queryInput("unknown", content());
  (unknown.observation as any).current = { kind: "unknown", failure: { reason: "transport" } };
  await assert.rejects(appendA2AObservation(f.storage.transcript, unknown));
  const local = f.call("message"); const sent = await prepareLiveA2ASend(f.storage.transcript,
    { call: local, originSend: local, binding: f.binding, request: f.request }, () => ({}));
  await assert.rejects(appendA2ASendObservation(f.storage.transcript, { call: local, admission: sent.admission.fact,
    observation: { originSend: local, binding: f.binding, requestMessageId: "message", taskContent: content(),
      current: { kind: "message", remote: { messageId: "response", contextId: "context" }, source: "send_response", observedAt } } }));
  const source = await f.query("valid", content()); const entries = (await readAgentProjectSessionPersistence(f.options)).entries;
  const facts = readA2AObservationFacts(entries, { binding: f.binding, source });
  assert.equal(facts.action, "query"); if (facts.action !== "query") return;
  assert.throws(() => readA2ATaskContent(facts, { ...source, action: "send" }));
  assert.throws(() => readA2ATaskContent(facts, { ...source, observation: { ...source.observation, call: f.call("other") } }));
  await assert.rejects(appendA2AObservation(f.storage.transcript, { call: source.admission.call, admission: source.admission,
    observation: { ...facts.facts.observation, taskContent: content("conflict") } }));
  const changed = structuredClone(entries); const observed = changed.find(entry => entry.entryId === source.observation.entryId);
  assert.ok(observed && observed.type === "a2a_call_observed" && observed.action === "query");
  if (observed.type !== "a2a_call_observed" || observed.action !== "query") return;
  (observed.query.observation.taskContent as any).artifacts[0].canonical.content[0].text = "forged";
  assert.throws(() => readA2AObservationFacts(changed, { binding: f.binding, source }));
});

test("content uses the actual newly learned context and rejects conflicts with a known context", async t => {
  const f = await fixture(t); const target = { ...f.target, remote: { taskId: "task" } }; const call = f.call("learned");
  const admitted = await admitA2ACall(f.storage.transcript, { call, target,
    request: { method: "GetTask", params: { id: "task", historyLength: 0 } } });
  const observation = { target, current: { kind: "known" as const, state: "TASK_STATE_COMPLETED" as const }, taskContent: content(),
    lastConfirmation: { remote: f.target.remote, state: "TASK_STATE_COMPLETED" as const, source: "task_query" as const, observedAt } };
  const saved = await appendA2AObservation(f.storage.transcript, { call, admission: admitted.fact, observation });
  const source: A2AObservationSource = { action: "query", admission: admitted.fact, observation: saved.fact };
  const facts = await loadA2AObservationFacts(f.storage.transcript, { binding: f.binding, source });
  assert.deepEqual(readA2ATaskContent(facts, source), { kind: "snapshot", source, content: content() });
  const conflict = await f.queryInput("known-conflict", { ...content(), contextId: "other" });
  await assert.rejects(appendA2AObservation(f.storage.transcript, { ...conflict, observation: { ...conflict.observation,
    lastConfirmation: { ...observation.lastConfirmation, remote: { taskId: "task", contextId: "other" } } } }));
});

test("content snapshots isolate caller mutation and acknowledgement loss only recovers the original saved commit", async t => {
  const f = await fixture(t); const original = content(); const input = await f.queryInput("captured", original);
  const record = f.storage.transcript.recordSessionEvent.bind(f.storage.transcript);
  let entered!: () => void; let release!: () => void;
  const began = new Promise<void>(resolve => { entered = resolve; }); const gate = new Promise<void>(resolve => { release = resolve; });
  f.storage.transcript.recordSessionEvent = async (...args) => { entered(); await gate; await record(...args); };
  const writing = appendA2AObservation(f.storage.transcript, input); await began;
  (original as any).artifacts[0].canonical.content[0].text = "mutated"; release(); const saved = await writing;
  const source: A2AObservationSource = { action: "query", admission: input.admission, observation: saved.fact };
  const view = readA2ATaskContent(await loadA2AObservationFacts(f.storage.transcript, { binding: f.binding, source }), source);
  assert.equal(view.kind, "snapshot"); if (view.kind === "snapshot") assert.deepEqual(view.content, content());
  f.storage.transcript.recordSessionEvent = record;
  const lost = await f.queryInput("lost", content()); let writes = 0;
  f.storage.transcript.recordSessionEvent = async (...args) => { writes++; await record(...args); throw new Error("ack lost"); };
  await assert.rejects(appendA2AObservation(f.storage.transcript, lost), error => (error as { outcome?: string }).outcome === "result_unknown");
  const recovered = await appendA2AObservation(f.storage.transcript, lost); assert.equal(writes, 1);
  const recoveredSource: A2AObservationSource = { action: "query", admission: lost.admission, observation: recovered.fact };
  assert.equal(readA2ATaskContent(await loadA2AObservationFacts(f.storage.transcript, { binding: f.binding, source: recoveredSource }), recoveredSource).kind, "snapshot");
});
