import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test, { type TestContext } from "node:test";
import { createAgentProjectSessionStorage, initializeAgentProjectSessionScope,
  validateAgentProjectSessionLoad } from "../../src/session/storage/ProjectSessionStorage.js";
import { admitServerTask, appendServerTaskEvent, consumeServerTaskWait, publishServerTaskWait, readServerTask,
  releaseServerTaskWait,
  type A2AServerTaskBinding, type A2AServerWait } from "../../src/session/events/A2AObservation.js";
import { SessionAgentLoopOperationLedger } from "../../src/agent/modules/transport/sessionOperationLedger.js";

async function fixture(t: TestContext, kind: A2AServerWait["kind"] = "input") {
  const root = await mkdtemp(join(tmpdir(), "A-remediation-wait-"));
  const options = { projectRoot: root, pilotHome: root, sessionId: "task" };
  const storage = createAgentProjectSessionStorage(options);
  t.after(async () => { await storage.dispose(); await rm(root, { recursive: true, force: true }); });
  const binding: A2AServerTaskBinding = { projectKey: root, sessionId: "task", taskId: "task", contextId: "context", runId: "origin" };
  await admitServerTask(storage, { binding, eventId: "admit", message: {
    messageId: "source", role: "ROLE_USER", parts: [{ text: "start" }],
  } });
  const now = Date.now();
  const wait: A2AServerWait = { waitId: "wait", kind, requestId: "request", sourceMessageId: "source", sourceRunId: "origin",
    createdAt: new Date(now - 1000).toISOString(), expiresAt: new Date(now + 60000).toISOString(),
    request: { profile: "host_admission", prompt: "Continue?" } };
  const publish = () => publishServerTaskWait(storage, { binding, eventId: "wait-event", wait, release: { kind: "not_started" } });
  const input = { binding, waitId: wait.waitId, resumeRunId: "resume", message: {
    messageId: "continuation", role: "ROLE_USER", taskId: "task", contextId: "context", parts: [{ text: "continue" }],
  } };
  return { storage, options, binding, wait, publish, input };
}

for (const kind of ["input", "permission", "auth"] as const) {
  test(`${kind} wait uses the original commit and only one fresh consumption`, async t => {
    const f = await fixture(t, kind);
    const receipt = await f.publish();
    assert.deepEqual(await f.publish(), receipt);
    const pending = readServerTask((await f.storage.persistence.load()).entries, f.binding)!;
    assert.equal(pending.wait?.release.kind, "not_started");
    assert.equal((pending.task.status as { state: string }).state, kind === "auth" ? "TASK_STATE_AUTH_REQUIRED" : "TASK_STATE_INPUT_REQUIRED");
    const consumed = await consumeServerTaskWait(f.storage, f.input);
    assert.equal(consumed.kind, "consumed");
    const repeated = await consumeServerTaskWait(f.storage, { ...f.input, resumeRunId: "ignored-new-run" });
    assert.equal(repeated.kind, "already_consumed");
    assert.equal(repeated.runId, "resume");
    assert.deepEqual(repeated.receipt, consumed.receipt);
    await assert.rejects(consumeServerTaskWait(f.storage, { ...f.input, message: { ...f.input.message, parts: [{ text: "conflict" }] } }));
    const entries = (await f.storage.persistence.load()).entries;
    assert.equal(entries.length, 3);
    assert.equal(readServerTask(entries, f.binding)?.wait?.consumed?.resumeRunId, "resume");
  });
}

test("not-started facts reject prior execution, unknown, wrong source, scope and bypass writes", async t => {
  for (const variant of ["started", "unknown", "source", "scope"] as const) {
    const f = await fixture(t);
    if (variant === "started") await f.storage.transcript.recordSessionEvent("task", "old", { type: "turn_started" });
    if (variant === "unknown") await appendServerTaskEvent(f.storage, { binding: f.binding, eventId: "unknown", event: { kind: "result_unknown", reason: "lost" } });
    const before = (await f.storage.persistence.load()).entries;
    await assert.rejects(publishServerTaskWait(f.storage, { binding: variant === "scope" ? { ...f.binding, projectKey: "/foreign" } : f.binding,
      eventId: "wait-event", wait: variant === "source" ? { ...f.wait, sourceMessageId: "absent" } : f.wait, release: { kind: "not_started" } }));
    assert.deepEqual((await f.storage.persistence.load()).entries, before);
  }
  const f = await fixture(t); await f.publish();
  await assert.rejects(appendServerTaskEvent(f.storage, { binding: f.binding, eventId: "bypass", event: { kind: "status", status: { state: "TASK_STATE_WORKING" } } }));
  await appendServerTaskEvent(f.storage, { binding: f.binding, eventId: "cancel", event: { kind: "status", status: { state: "TASK_STATE_CANCELED" } } });
  await assert.rejects(consumeServerTaskWait(f.storage, f.input));
});

test("expired waits and lost consume acknowledgements never grant another fresh run", async t => {
  const f = await fixture(t); await f.publish();
  const originalNow = Date.now;
  try {
    Date.now = () => originalNow() + 120000;
    await assert.rejects(consumeServerTaskWait(f.storage, f.input));
  } finally { Date.now = originalNow; }
  const query = f.storage.transcript.queryCommitEntries!.bind(f.storage.transcript);
  let calls = 0;
  f.storage.transcript.queryCommitEntries = async id => {
    const entries = await query(id);
    if (++calls === 3) throw new Error("lost post-save acknowledgement");
    return entries;
  };
  await assert.rejects(consumeServerTaskWait(f.storage, f.input));
  f.storage.transcript.queryCommitEntries = query;
  assert.equal((await consumeServerTaskWait(f.storage, f.input)).kind, "already_consumed");
  assert.equal((await f.storage.persistence.load()).entries.length, 3);
});

test("the original consumption remains queryable after terminal or unknown outcome without another grant", async t => {
  for (const outcome of ["terminal", "unknown"] as const) {
    const f = await fixture(t); await f.publish();
    const first = await consumeServerTaskWait(f.storage, f.input);
    await appendServerTaskEvent(f.storage, { binding: f.binding, eventId: outcome, event: outcome === "terminal"
      ? { kind: "status", status: { state: "TASK_STATE_COMPLETED" } }
      : { kind: "result_unknown", reason: "run acknowledgement lost" } });
    const before = (await f.storage.persistence.load()).entries;
    const repeated = await consumeServerTaskWait(f.storage, { ...f.input, resumeRunId: "another-run" });
    assert.equal(repeated.kind, "already_consumed");
    assert.equal(repeated.runId, first.runId);
    assert.deepEqual(repeated.receipt, first.receipt);
    await assert.rejects(consumeServerTaskWait(f.storage, { ...f.input, message: { ...f.input.message, messageId: "new-answer" } }));
    assert.deepEqual((await f.storage.persistence.load()).entries, before);
  }
});

test("scope initialization is shared with Factory and never backfills old history", async t => {
  const root = await mkdtemp(join(tmpdir(), "A-remediation-scope-"));
  const storage = createAgentProjectSessionStorage({ projectRoot: root, pilotHome: root, sessionId: "scope" });
  t.after(async () => { await storage.dispose(); await rm(root, { recursive: true, force: true }); });
  const scope = { sessionId: "scope", projectRoot: root, workspaceCwd: root };
  assert.equal(await initializeAgentProjectSessionScope(storage, scope), true);
  const before = (await storage.persistence.load()).entries;
  assert.equal(await initializeAgentProjectSessionScope(storage, scope), false);
  assert.deepEqual((await storage.persistence.load()).entries, before);
  assert.equal((await validateAgentProjectSessionLoad(storage, scope)).canContinue, true);
});

test("failed consumption save leaves no execution grant and cannot be blindly retried", async t => {
  const f = await fixture(t); await f.publish();
  const write = f.storage.transcript.recordSessionEvent.bind(f.storage.transcript);
  f.storage.transcript.recordSessionEvent = async () => { throw new Error("storage unavailable"); };
  await assert.rejects(consumeServerTaskWait(f.storage, f.input), error =>
    (error as { outcome?: string }).outcome === "result_unknown");
  f.storage.transcript.recordSessionEvent = write;
  await assert.rejects(consumeServerTaskWait(f.storage, f.input));
  assert.equal((await f.storage.persistence.load()).entries.length, 2);
});

test("an independent cold process reads and consumes the same original wait only once", async t => {
  const f = await fixture(t); await f.publish(); await f.storage.dispose();
  const sourceWorker = import.meta.url.endsWith(".ts");
  const worker = new URL(`./fixtures/A-remediation-wait-worker${sourceWorker ? ".ts" : ".js"}`, import.meta.url);
  const child = spawn(process.execPath, [ ...(sourceWorker ? ["--import", "tsx"] : []), worker.pathname, f.options.projectRoot ], { stdio: ["ignore", "pipe", "pipe"] });
  const exited = new Promise<number | null>((resolve, reject) => { child.once("error", reject); child.once("exit", resolve); });
  let stdout = ""; let stderr = "";
  child.stdout.on("data", chunk => { stdout += chunk; }); child.stderr.on("data", chunk => { stderr += chunk; });
  assert.equal(await exited, 0, stderr);
  assert.deepEqual(JSON.parse(stdout), { first: "consumed", repeated: "already_consumed", entries: 3, source: "source" });
  const cold = createAgentProjectSessionStorage(f.options);
  try {
    const view = readServerTask((await cold.persistence.load()).entries, f.binding);
    assert.equal(view?.wait?.consumed?.resumeRunId, "cold-run");
  } finally { await cold.dispose(); }
});

async function nativeRun(f: Awaited<ReturnType<typeof fixture>>, mode: "completed" | "aborted" | "unknown" | "open", toolName = "request_user_input") {
  const runId = f.binding.runId;
  await f.storage.transcript.recordSessionEvent("task", runId, { type: "turn_started" });
  const ledger = new SessionAgentLoopOperationLedger({ sessionId: "task", transcript: f.storage.transcript });
  const identity = { sessionId: "task", turnId: runId, runId, operationId: runId, requestId: "native-request",
    binding: { moduleInstanceId: "loop", connectionGeneration: "generation" } };
  await ledger.start(identity);
  if (mode === "open" || mode === "aborted") {
    await f.storage.transcript.recordSessionEvent("task", runId, { type: "step_started", step: 1 });
    await f.storage.transcript.recordSessionEvent("task", runId, { type: "model_request", step: 1,
      request: { provider: "fixture", model: "fixture", messages: [], tools: [] } });
    await f.storage.transcript.recordSessionEvent("task", runId, { type: "tool_call", step: 1,
      call: { id: "input-call", name: toolName, input: {} } });
  }
  const value = { type: mode === "completed" ? "success" as const : "aborted" as const, sessionId: "task", turnId: runId,
    stopReason: mode === "completed" ? "completed" as const : "aborted_streaming" as const,
    usage: {}, permissionDenials: [], turns: 1, startedAt: new Date().toISOString(), completedAt: new Date().toISOString() };
  return { ledger, identity, value, async finish() {
    if (mode === "open") return;
    if (mode === "aborted") await f.storage.transcript.recordSessionEvent("task", runId,
      { type: "step_completed", step: 1, outcome: "aborted" });
    if (mode === "unknown") await ledger.resultUnknown({ ...identity, streamId: "stream", lastAppliedSequence: 0 });
    else await ledger.terminal({ ...identity, outcome: mode === "completed" ? "completed" : "cancelled",
      result: value, messages: [], lastAppliedSequence: 0 });
    await f.storage.transcript.recordTurnResult("task", runId, value);
  } };
}

test("executing input stays pending until original cancellation and native terminal are committed", async t => {
  const f = await fixture(t); const native = await nativeRun(f, "aborted");
  const wait = { ...f.wait, request: { profile: "executing_input", toolName: "request_user_input", toolCallId: "input-call" } };
  await publishServerTaskWait(f.storage, { binding: f.binding, eventId: "pending", wait, release: { kind: "pending" } });
  const release = { binding: f.binding, waitId: wait.waitId, sourceRunId: f.binding.runId,
    cancellation: { sessionKey: "task", runId: f.binding.runId, request: "requested" as const, cleanup: "normal_path_completed" as const } };
  await assert.rejects(consumeServerTaskWait(f.storage, f.input));
  await assert.rejects(releaseServerTaskWait(f.storage, release));
  await native.finish();
  const receipt = await releaseServerTaskWait(f.storage, release);
  assert.deepEqual(await releaseServerTaskWait(f.storage, release), receipt);
  assert.equal(readServerTask((await f.storage.persistence.load()).entries, f.binding)?.wait?.release.kind, "terminal_drained");
  await f.storage.dispose();
  const cold = createAgentProjectSessionStorage(f.options);
  try {
    await cold.restore();
    assert.equal((await consumeServerTaskWait(cold, f.input)).kind, "consumed");
    assert.equal((await consumeServerTaskWait(cold, f.input)).kind, "already_consumed");
  } finally { await cold.dispose(); }
});

test("pending release rejects unknown native operations and unconfirmed cancellation without saving eligibility", async t => {
  for (const variant of ["unknown", "cancel"] as const) {
    const f = await fixture(t); const native = await nativeRun(f, "aborted");
    const wait = { ...f.wait, request: { profile: "executing_input", toolName: "request_user_input", toolCallId: "input-call" } };
    await publishServerTaskWait(f.storage, { binding: f.binding, eventId: "pending", wait, release: { kind: "pending" } });
    await native.finish();
    if (variant === "unknown") {
      const identity = { ...native.identity, operationId: "another-operation", requestId: "other-request" };
      await native.ledger.start(identity);
      await native.ledger.resultUnknown({ ...identity, streamId: "unknown-stream", lastAppliedSequence: 0 });
    }
    const before = (await f.storage.persistence.load()).entries;
    await assert.rejects(releaseServerTaskWait(f.storage, { binding: f.binding, waitId: wait.waitId, sourceRunId: f.binding.runId,
      cancellation: { sessionKey: "task", runId: variant === "cancel" ? "wrong-run" : f.binding.runId,
        request: "requested", cleanup: "normal_path_completed" } }));
    await assert.rejects(consumeServerTaskWait(f.storage, f.input));
    assert.deepEqual((await f.storage.persistence.load()).entries, before);
  }
});

test("executing permission releases only a native denied target, never an allowed or missing result", async t => {
  for (const variant of ["denied", "allowed", "missing"] as const) {
    const f = await fixture(t, "permission"); const native = await nativeRun(f, "aborted", "write_file");
    await f.storage.transcript.recordSessionEvent("task", f.binding.runId, { type: "permission_started", step: 1,
      operationId: "input-call", toolCallId: "input-call", toolName: "write_file", mode: "default" });
    const wait = { ...f.wait, request: { profile: "executing_permission", toolName: "write_file", toolCallId: "input-call" } };
    await publishServerTaskWait(f.storage, { binding: f.binding, eventId: "permission-pending", wait, release: { kind: "pending" } });
    await f.storage.transcript.recordSessionEvent("task", f.binding.runId, { type: "permission_completed", step: 1,
      operationId: "input-call", toolCallId: "input-call", toolName: "write_file", mode: "default",
      decision: variant === "allowed" ? "allow" : "deny", reason: { type: "runtime", message: "Permission prompt cancelled." } });
    if (variant !== "missing") await f.storage.transcript.recordDurableMessage("task", f.binding.runId, {
      role: "user", content: [{ type: "tool_result", toolCallId: "input-call", isError: true, content: [],
        raw: { type: "error", toolCallId: "input-call", toolName: "write_file", error: { code: "permission_required", message: "cancelled" } } }] });
    await native.finish();
    const input = { binding: f.binding, waitId: wait.waitId, sourceRunId: f.binding.runId,
      cancellation: { sessionKey: "task", runId: f.binding.runId, request: "requested" as const, cleanup: "normal_path_completed" as const } };
    const before = (await f.storage.persistence.load()).entries;
    if (variant !== "denied") {
      await assert.rejects(releaseServerTaskWait(f.storage, input));
      assert.deepEqual((await f.storage.persistence.load()).entries, before); continue;
    }
    await releaseServerTaskWait(f.storage, input);
    assert.equal((await consumeServerTaskWait(f.storage, f.input)).kind, "consumed");
  }
});

