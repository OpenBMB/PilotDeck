import assert from "node:assert/strict";
import test, { type TestContext } from "node:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createAgentProjectSessionStorage } from "../../src/session/storage/ProjectSessionStorage.js";
import { ProjectSessionWriteCoordinator } from "../../src/session/storage/ProjectSessionWriteCoordinator.js";
import { admitServerTask, appendServerTaskEvent, cancelServerTaskWait, consumeServerTaskWait,
  publishServerTaskWait, readServerTask, releaseServerTaskWait, type A2AServerTaskBinding } from "../../src/session/events/A2AObservation.js";
import { SessionAgentLoopOperationLedger } from "../../src/agent/modules/transport/sessionOperationLedger.js";

async function fixture(t: TestContext, publish = true) {
  const root = await mkdtemp(join(tmpdir(), "W1-wait-cancel-"));
  const options = { projectRoot: root, pilotHome: root, sessionId: "task" };
  const storage = createAgentProjectSessionStorage(options);
  t.after(async () => { await storage.dispose(); await rm(root, { recursive: true, force: true }); });
  const binding: A2AServerTaskBinding = { projectKey: root, sessionId: "task", taskId: "task", contextId: "context", runId: "origin" };
  await admitServerTask(storage, { binding, eventId: "admit", message: {
    messageId: "source", role: "ROLE_USER", parts: [{ text: "start" }],
  } });
  const now = Date.now();
  const wait = {
    waitId: "wait", kind: "input", requestId: "request", sourceMessageId: "source", sourceRunId: "origin",
    createdAt: new Date(now - 1000).toISOString(), expiresAt: new Date(now + 60000).toISOString(),
    request: { profile: "host_admission", prompt: "Continue?" },
  } as const;
  if (publish) await publishServerTaskWait(storage, { binding, eventId: "wait-event", release: { kind: "not_started" }, wait });
  const coordinator = new ProjectSessionWriteCoordinator();
  const write = <T>(operation: () => Promise<T>) => coordinator.run(options, operation);
  const cancel = { binding, eventId: "cancel", expectedWaitId: "wait", status: { state: "TASK_STATE_CANCELED" } };
  const consume = { binding, waitId: "wait", resumeRunId: "resume", message: {
    messageId: "answer", role: "ROLE_USER", parts: [{ text: "continue" }],
  } };
  const entries = async () => (await storage.persistence.load()).entries;
  return { storage, options, binding, write, cancel, consume, entries, wait };
}

test("W1 original consumption wins queued cancellation: no canceled receipt or terminal fact", async t => {
  const f = await fixture(t);
  let entered!: () => void, release!: () => void;
  const started = new Promise<void>(resolve => { entered = resolve; });
  const gate = new Promise<void>(resolve => { release = resolve; });
  const consumed = f.write(async () => { entered(); await gate; return consumeServerTaskWait(f.storage, f.consume); });
  await started;
  const canceled = f.write(() => cancelServerTaskWait(f.storage, f.cancel));
  const rejected = assert.rejects(canceled);
  release(); assert.equal((await consumed).kind, "consumed"); await rejected;
  const view = readServerTask(await f.entries(), f.binding)!;
  assert.equal(view.wait?.consumed?.resumeRunId, "resume");
  assert.equal((view.task.status as { state: string }).state, "TASK_STATE_WORKING");
  assert.equal(view.events.length, 2);
});

test("W1 cancellation wins: one guarded original commit, no continuation grant, cold receipt preserved", async t => {
  const f = await fixture(t);
  const canceled = f.write(() => cancelServerTaskWait(f.storage, f.cancel));
  const consumed = f.write(() => consumeServerTaskWait(f.storage, f.consume));
  const rejected = assert.rejects(consumed);
  const first = await canceled; await rejected;
  assert.equal(first.kind, "canceled"); assert.equal(first.waitId, "wait");
  assert.equal(first.receipt.confirmation, "entries"); assert.equal(first.receipt.entries.length, 1);
  assert.deepEqual(await f.write(() => cancelServerTaskWait(f.storage, f.cancel)), first);
  const before = await f.entries();
  const view = readServerTask(before, f.binding)!;
  assert.equal((view.task.status as { state: string }).state, "TASK_STATE_CANCELED");
  assert.equal(view.wait?.consumed, undefined); assert.equal(before.length, 3);
  const last = view.events.at(-1)!;
  assert.equal(last.event.kind, "status");
  if (last.event.kind === "status") assert.equal(last.event.expectedWaitId, "wait");
  await f.storage.dispose();
  const cold = createAgentProjectSessionStorage(f.options);
  try {
    assert.deepEqual(readServerTask((await cold.persistence.load()).entries, f.binding), view);
    assert.deepEqual(await cancelServerTaskWait(cold, f.cancel), first);
  } finally { await cold.dispose(); }
});

test("W1 wrong wait, foreign generation, unknown execution and conflicting retry reject without new facts", async t => {
  const f = await fixture(t);
  const before = await f.entries();
  for (const input of [
    { ...f.cancel, expectedWaitId: "older-wait" },
    { ...f.cancel, binding: { ...f.binding, runId: "foreign-generation" } },
    { ...f.cancel, status: { state: "TASK_STATE_COMPLETED" } },
  ]) await assert.rejects(f.write(() => cancelServerTaskWait(f.storage, input)));
  assert.deepEqual(await f.entries(), before);
  await f.write(() => appendServerTaskEvent(f.storage, { binding: f.binding, eventId: "unknown",
    event: { kind: "result_unknown", reason: "original result unavailable" } }));
  const unknown = await f.entries();
  await assert.rejects(f.write(() => cancelServerTaskWait(f.storage, f.cancel)));
  assert.deepEqual(await f.entries(), unknown);
  const other = await fixture(t);
  await other.write(() => cancelServerTaskWait(other.storage, other.cancel));
  const terminal = await other.entries();
  await assert.rejects(other.write(() => cancelServerTaskWait(other.storage, { ...other.cancel, expectedWaitId: "changed" })));
  assert.deepEqual(await other.entries(), terminal);
});

test("W1 guarded append rejects consumed wait at original write point", async t => {
  const f = await fixture(t);
  await f.write(() => consumeServerTaskWait(f.storage, f.consume));
  const before = await f.entries();
  await assert.rejects(f.write(() => appendServerTaskEvent(f.storage, { binding: f.binding, eventId: "cancel",
    event: { kind: "status", expectedWaitId: "wait", status: f.cancel.status } })));
  assert.deepEqual(await f.entries(), before);
});

test("W1 live pending wait refuses cancellation until original terminal drain is committed", async t => {
  const f = await fixture(t, false);
  const runId = f.binding.runId;
  await f.storage.transcript.recordSessionEvent("task", runId, { type: "turn_started" });
  const ledger = new SessionAgentLoopOperationLedger({ sessionId: "task", transcript: f.storage.transcript });
  const identity = { sessionId: "task", turnId: runId, runId, operationId: runId, requestId: "native",
    binding: { moduleInstanceId: "loop", connectionGeneration: "generation" } };
  await ledger.start(identity);
  await f.storage.transcript.recordSessionEvent("task", runId, { type: "step_started", step: 1 });
  await f.storage.transcript.recordSessionEvent("task", runId, { type: "model_request", step: 1,
    request: { provider: "fixture", model: "fixture", messages: [], tools: [] } });
  await f.storage.transcript.recordSessionEvent("task", runId, { type: "tool_call", step: 1,
    call: { id: "input-call", name: "request_user_input", input: {} } });
  await publishServerTaskWait(f.storage, { binding: f.binding, eventId: "pending", release: { kind: "pending" },
    wait: { ...f.wait, request: { profile: "executing_input", toolName: "request_user_input", toolCallId: "input-call" } } });
  const before = await f.entries();
  await assert.rejects(f.write(() => cancelServerTaskWait(f.storage, f.cancel)));
  assert.deepEqual(await f.entries(), before);
  const result = { type: "aborted" as const, sessionId: "task", turnId: runId, stopReason: "aborted_streaming" as const,
    usage: {}, permissionDenials: [], turns: 1, startedAt: new Date().toISOString(), completedAt: new Date().toISOString() };
  await f.storage.transcript.recordSessionEvent("task", runId, { type: "step_completed", step: 1, outcome: "aborted" });
  await ledger.terminal({ ...identity, outcome: "cancelled", result, messages: [], lastAppliedSequence: 0 });
  await f.storage.transcript.recordTurnResult("task", runId, result);
  await releaseServerTaskWait(f.storage, { binding: f.binding, waitId: "wait", sourceRunId: runId,
    cancellation: { sessionKey: "task", runId, request: "requested", cleanup: "normal_path_completed" } });
  assert.equal((await f.write(() => cancelServerTaskWait(f.storage, f.cancel))).kind, "canceled");
  assert.equal((readServerTask(await f.entries(), f.binding)!.task.status as { state: string }).state, "TASK_STATE_CANCELED");
});

test("W1 pending cancellation owns input before await and lost acknowledgement stays unknown until recovery", async t => {
  const f = await fixture(t);
  const query = f.storage.transcript.queryCommitEntries!.bind(f.storage.transcript);
  let entered!: () => void, release!: () => void;
  const started = new Promise<void>(resolve => { entered = resolve; });
  const gate = new Promise<void>(resolve => { release = resolve; });
  let calls = 0;
  f.storage.transcript.queryCommitEntries = async id => {
    if (++calls === 1) { entered(); await gate; }
    return query(id);
  };
  const input = structuredClone(f.cancel);
  const pending = cancelServerTaskWait(f.storage, input); await started;
  input.expectedWaitId = "changed"; input.status.state = "TASK_STATE_FAILED";
  release(); await pending;
  f.storage.transcript.queryCommitEntries = query;
  assert.equal((await cancelServerTaskWait(f.storage, f.cancel)).waitId, "wait");
  const other = await fixture(t);
  const fail = other.storage.events.subscribe(() => { throw new Error("ack lost"); }, { failureMode: "propagate" });
  await assert.rejects(other.write(() => cancelServerTaskWait(other.storage, other.cancel)), /unknown or unconfirmed/);
  fail.dispose();
  const recovered = await other.write(() => cancelServerTaskWait(other.storage, other.cancel));
  assert.equal(recovered.receipt.confirmation, "entries"); assert.equal((await other.entries()).length, 3);
});
