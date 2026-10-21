import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test, { type TestContext } from "node:test";
import { createAgentProjectSessionStorage } from "../../src/session/storage/ProjectSessionStorage.js";
import { admitServerTask, appendServerTaskEvent, readServerTask, admitA2ACall, appendA2AObservation,
  loadA2AObservationFacts, readA2ATaskContent, type A2AServerTaskBinding } from "../../src/session/events/A2AObservation.js";
import { mapA2ATaskArtifacts } from "../../src/adapters/a2a/A2AContentMapper.js";

async function fixture(t: TestContext) {
  const root = await mkdtemp(join(tmpdir(), "a-server-facts-"));
  const options = { projectRoot: root, pilotHome: root, sessionId: "task" };
  const storage = createAgentProjectSessionStorage(options);
  t.after(async () => { await storage.dispose(); await rm(root, { recursive: true, force: true }); });
  const binding: A2AServerTaskBinding = { projectKey: root, sessionId: "task", taskId: "task", contextId: "context", runId: "initial" };
  const message = { messageId: "input", role: "ROLE_USER", taskId: "task", contextId: "context", parts: [{ data: null }, { raw: "AAEC/w==" }, { url: "https://reference.invalid" }] };
  await admitServerTask(storage, { binding, eventId: "admit", message });
  return { storage, binding, options };
}

test("server facts cold read preserves parts, ordered history, status source and artifact deltas", async t => {
  const { storage, binding, options } = await fixture(t);
  const message = { messageId: "answer", role: "ROLE_AGENT", taskId: "task", contextId: "context", parts: [{ text: "answer" }] };
  await appendServerTaskEvent(storage, { binding, eventId: "message", event: { kind: "message", message } });
  const beforeConflict = (await storage.persistence.load()).entries.length;
  await assert.rejects(appendServerTaskEvent(storage, { binding, eventId: "conflict", event: { kind: "message",
    message: { ...message, parts: [{ text: "changed under same message id" }] } } }));
  assert.equal((await storage.persistence.load()).entries.length, beforeConflict);
  await appendServerTaskEvent(storage, { binding, eventId: "status", event: { kind: "status", status: { state: "TASK_STATE_WORKING", message } } });
  for (const [eventId, append, text] of [["a", false, "first"], ["b", true, "second"], ["c", false, "replace"], ["d", true, "tail"]] as const) {
    await appendServerTaskEvent(storage, { binding, eventId, event: { kind: "artifact", append, lastChunk: eventId === "d",
      artifact: { artifactId: "output", parts: [{ text }] } } });
  }
  const terminal = { binding, eventId: "terminal", event: { kind: "status" as const, status: { state: "TASK_STATE_COMPLETED" } } };
  const first = await appendServerTaskEvent(storage, terminal);
  const again = await appendServerTaskEvent(storage, terminal);
  assert.equal(first.receiptId, again.receiptId);
  const entries = (await storage.persistence.load()).entries;
  const warm = readServerTask(entries, binding)!;
  assert.equal((warm.task.history as unknown[]).length, 2);
  assert.deepEqual((warm.task.artifacts as { parts: unknown[] }[])[0]!.parts, [{ text: "replace" }, { text: "tail" }]);
  assert.equal(readServerTask(entries, binding, 0)!.task.history, undefined);
  assert.deepEqual(readServerTask(entries, binding, 1)!.task.history, [message]);
  for (const limit of [-1, 0.5, Infinity, NaN]) assert.throws(() => readServerTask(entries, binding, limit));
  await assert.rejects(appendServerTaskEvent(storage, { ...terminal, eventId: "new-terminal" }));
  await assert.rejects(appendServerTaskEvent(storage, { ...terminal, event: { kind: "status", status: { state: "TASK_STATE_FAILED" } } }));
  await storage.dispose();
  const cold = createAgentProjectSessionStorage(options);
  try { assert.deepEqual(readServerTask((await cold.persistence.load()).entries, binding), warm); }
  finally { await cold.dispose(); }
});

test("server facts reject foreign scope, malformed data and unconfirmed commits", async t => {
  const { storage, binding } = await fixture(t);
  const entries = (await storage.persistence.load()).entries;
  assert.throws(() => readServerTask(entries, { ...binding, projectKey: "other" }));
  assert.throws(() => readServerTask(entries, { ...binding, contextId: "other" }));
  await assert.rejects(appendServerTaskEvent(storage, { binding, eventId: "bad", event: { kind: "artifact", append: false, lastChunk: false,
    artifact: { artifactId: "bad", parts: [{ raw: "not base64" }] } } }));
  const forged = structuredClone(entries); delete forged[0]!.runtimeCommit;
  assert.throws(() => readServerTask(forged, binding));
  const fail = storage.events.subscribe(() => { throw new Error("ack lost"); }, { failureMode: "propagate" });
  const fact = { binding, eventId: "ack", event: { kind: "status" as const, status: { state: "TASK_STATE_WORKING" } } };
  await assert.rejects(appendServerTaskEvent(storage, fact), /unknown or unconfirmed/);
  fail.dispose();
  const recovered = await appendServerTaskEvent(storage, fact);
  assert.equal(recovered.confirmation, "entries");
  assert.equal(readServerTask((await storage.persistence.load()).entries, binding)!.events.length, 1);
});

test("unknown execution is an internal original fact and never fabricates a task terminal", async t => {
  const { storage, binding } = await fixture(t);
  await appendServerTaskEvent(storage, { binding, eventId: "unknown", event: { kind: "result_unknown", reason: "transport disconnected" } });
  const view = readServerTask((await storage.persistence.load()).entries, binding)!;
  assert.deepEqual(view.execution, { kind: "result_unknown", reason: "transport disconnected" });
  assert.deepEqual(view.task.status, { state: "TASK_STATE_SUBMITTED" });
});

test("client query original observation persists complete mapped content and history under its own receipt", async t => {
  const { storage, binding: server } = await fixture(t);
  const call = { projectKey: server.projectKey, sessionId: server.sessionId, turnId: "query", operationId: "query" };
  const binding = { bindingId: "binding", generation: 1, projectKey: server.projectKey, sessionId: server.sessionId,
    endpoint: "https://peer.invalid/rpc", cardUrl: "https://peer.invalid/card", protocolVersion: "1.0" as const, protocolBinding: "JSONRPC" as const };
  const remote = { taskId: "remote-task", contextId: "remote-context" };
  const target = { originSend: { ...call, operationId: "original-send" }, binding, remote };
  const message = { messageId: "remote-message", role: "ROLE_AGENT", taskId: remote.taskId, contextId: remote.contextId,
    parts: [{ text: "text" }, { data: null }, { raw: "AAEC_w" }, { url: "https://reference.invalid/file" }] };
  const mapped = mapA2ATaskArtifacts({ id: remote.taskId, contextId: remote.contextId,
    status: { message }, history: [message], artifacts: [{ artifactId: "remote-artifact", parts: message.parts }] });
  assert.equal(mapped.ok, true); if (!mapped.ok) return;
  assert.equal(mapped.value.kind, "supported");
  const admission = await admitA2ACall(storage.transcript, { call, target, request: { method: "GetTask", params: { id: remote.taskId, historyLength: 3 } } });
  const observed = await appendA2AObservation(storage.transcript, { admission: admission.fact, call, observation: { target,
    current: { kind: "known", state: "TASK_STATE_COMPLETED" }, taskContent: mapped.value,
    lastConfirmation: { remote, state: "TASK_STATE_COMPLETED", source: "task_query", observedAt: new Date().toISOString() } } });
  const source = { action: "query" as const, admission: admission.fact, observation: observed.fact };
  const facts = await loadA2AObservationFacts(storage.transcript, { binding, source });
  assert.deepEqual(readA2ATaskContent(facts, source), { kind: "snapshot", source, content: mapped.value });
});
