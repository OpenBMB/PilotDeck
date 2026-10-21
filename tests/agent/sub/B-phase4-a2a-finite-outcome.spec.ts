import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test, { type TestContext } from "node:test";
import { createOneShotSubagentPort } from "../../../src/agent/sub/OneShotSubagentPort.js";
import type { A2AFiniteInput } from "../../../src/agent/sub/SubagentProvider.js";
import type { AgentRuntimeConfig } from "../../../src/agent/runtime/AgentRuntimeConfig.js";
import type { AgentRuntimeDependencies } from "../../../src/agent/runtime/AgentRuntimeDependencies.js";
import type { TaskState } from "../../../src/adapters/a2a/A2AClientAdapter.js";
import { admitA2ACall, appendA2AObservation, prepareLiveA2ASend, appendA2ASendObservation,
  prepareLiveA2ACancel, appendA2ACancelObservation, prepareLiveA2AFollowup, appendA2AFollowupObservation,
  type A2AObservationSource, type A2ATerminalConsumer } from "../../../src/session/events/A2AObservation.js";
import { createAgentProjectSessionStorage, readAgentProjectSessionPersistence } from "../../../src/session/storage/ProjectSessionStorage.js";
import { ToolRegistry } from "../../../src/tool/index.js";
import { RuntimeObservation } from "../../../src/agent/runtime/observation/RuntimeObservation.js";
import { mapA2ATaskArtifacts, type A2ATaskContent } from "../../../src/adapters/a2a/A2AContentMapper.js";

const observedAt = "2026-10-21T00:00:00.000Z";
const waiting: TaskState[] = ["TASK_STATE_SUBMITTED", "TASK_STATE_WORKING", "TASK_STATE_INPUT_REQUIRED", "TASK_STATE_AUTH_REQUIRED"];
const terminals: TaskState[] = ["TASK_STATE_COMPLETED", "TASK_STATE_FAILED", "TASK_STATE_CANCELED", "TASK_STATE_REJECTED"];
function gate() { let resolve!: () => void; const promise = new Promise<void>(done => { resolve = done; }); return { promise, resolve }; }
const tick = () => new Promise<void>(resolve => setImmediate(resolve));

async function fixture(t: TestContext) {
  const directory = await mkdtemp(join(tmpdir(), "b-finite-a2a-"));
  const options = { projectRoot: join(directory, "project"), pilotHome: join(directory, "home"), sessionId: "session" };
  const storage = createAgentProjectSessionStorage(options);
  t.after(async () => { await storage.dispose(); await rm(directory, { recursive: true, force: true }); });
  const binding = { bindingId: "host", generation: 1, projectKey: options.projectRoot, sessionId: "session",
    endpoint: "https://peer.example/rpc", cardUrl: "https://peer.example/card", protocolVersion: "1.0" as const, protocolBinding: "JSONRPC" as const };
  const consumer: A2ATerminalConsumer = { kind: "one-shot-subagent", sessionId: "session", turnId: "parent-turn",
    subagentId: "child", subagentSessionId: "child-session", definitionId: "explore" };
  let effects = 0; let providerCalls = 0;
  const effect = () => { effects++; };
  const config: AgentRuntimeConfig = { provider: "test", model: "test", cwd: options.projectRoot, runMode: "agent",
    permissionMode: "bypassPermissions", permissionContext: { mode: "bypassPermissions", cwd: options.projectRoot,
      additionalWorkingDirectories: [], canPrompt: false, bypassAvailable: true, rules: { allow: [], deny: [], ask: [] } } };
  const dependencies: AgentRuntimeDependencies = {
    router: {} as AgentRuntimeDependencies["router"], tools: { registry: new ToolRegistry(), scheduler: {} as never },
    eventEmitter: effect, lifecycle: { dispatch: effect } as never, observerSubagents: { launch: effect } as never,
    subagentProvider: { name: "must-not-run", capabilities: { continuation: false, depthLimit: false, toolFilter: false },
      async run() { providerCalls++; throw new Error("No provider expected"); } },
    subagentTranscript: { recordSubagentStarted: async () => effect(), recordSubagentCompleted: async () => effect() },
  };
  const port = createOneShotSubagentPort({ config, dependencies });
  let sequence = 0;
  const call = (id: string) => ({ projectKey: options.projectRoot, sessionId: "session", turnId: `call-${id}`, operationId: id });
  const target = (taskId = "task", contextId: string | undefined = "context") => ({ originSend: call("origin"), binding,
    remote: { taskId, ...(contextId === undefined ? {} : { contextId }) } });
  async function query(state: TaskState = "TASK_STATE_WORKING", unknown = false, taskId = "task", contextId: string | undefined = "context", taskContent?: A2ATaskContent) {
    const identity = call(`query-${sequence++}`); const remote = target(taskId, contextId);
    const admitted = await admitA2ACall(storage.transcript, { call: identity, target: remote,
      request: { method: "GetTask", params: { id: taskId, historyLength: 0 } } });
    const confirmation = { remote: remote.remote, state, source: "task_query" as const, observedAt };
    const observed = await appendA2AObservation(storage.transcript, { admission: admitted.fact, call: identity,
      observation: { target: remote, current: unknown ? { kind: "unknown", failure: { reason: "transport" } } : { kind: "known", state },
        lastConfirmation: confirmation, ...(taskContent === undefined ? {} : { taskContent }) } });
    return { action: "query" as const, admission: admitted.fact, observation: observed.fact };
  }
  async function source(action: A2AObservationSource["action"], state: TaskState = "TASK_STATE_WORKING", mode: "task" | "message" | "unknown" = "task") {
    if (action === "query") return query(state, mode === "unknown");
    const identity = call(`${action}-${sequence++}`);
    if (action === "send") {
      const prepared = await prepareLiveA2ASend(storage.transcript, { call: identity, originSend: identity, binding,
        request: { message: { messageId: identity.operationId, role: "ROLE_USER", parts: [{ text: "hello" }] },
          configuration: { acceptedOutputModes: ["text/plain"], historyLength: 0, returnImmediately: true } } }, () => ({}));
      const current = mode === "unknown" ? { kind: mode, failure: { reason: "transport" as const } }
        : mode === "message" ? { kind: mode, remote: { messageId: "reply", contextId: "context" }, source: "send_response" as const, observedAt }
          : { kind: mode, remote: target().remote, state, source: "send_response" as const, observedAt };
      const observed = await appendA2ASendObservation(storage.transcript, { admission: prepared.admission.fact, call: identity,
        observation: { originSend: identity, binding, requestMessageId: identity.operationId, current } });
      return { action, admission: prepared.admission.fact, observation: observed.fact };
    }
    const parent = await query(); const remote = target();
    const previousConfirmation = { remote: remote.remote, state: "TASK_STATE_WORKING" as const, source: "task_query" as const, observedAt };
    const targetSource = { kind: "query" as const, admission: parent.admission, observation: parent.observation };
    if (action === "cancel") {
      const prepared = await prepareLiveA2ACancel(storage.transcript, { call: identity, target: remote, targetSource,
        request: { id: "task" }, previousConfirmation }, () => ({}));
      const observed = await appendA2ACancelObservation(storage.transcript, { admission: prepared.admission.fact, call: identity,
        observation: { target: remote, current: mode === "unknown" ? { kind: "unknown", failure: { reason: "transport" } } : { kind: "known", state },
          lastConfirmation: mode === "unknown" ? previousConfirmation : { remote: remote.remote, state, source: "cancel_response", observedAt } } });
      return { action, admission: prepared.admission.fact, observation: observed.fact };
    }
    const prepared = await prepareLiveA2AFollowup(storage.transcript, { call: identity, target: remote, targetSource, previousConfirmation,
      request: { message: { messageId: identity.operationId, role: "ROLE_USER", ...remote.remote, parts: [{ text: "more" }] },
        configuration: { acceptedOutputModes: ["text/plain"], historyLength: 0, returnImmediately: true } } }, () => ({}));
    const current = mode === "unknown" ? { kind: mode, failure: { reason: "transport" as const } }
      : mode === "message" ? { kind: mode, remote: { messageId: "reply", taskId: "task", contextId: "context" }, source: "send_response" as const, observedAt }
        : { kind: mode, remote: remote.remote, state, source: "send_response" as const, observedAt };
    const observed = await appendA2AFollowupObservation(storage.transcript, { admission: prepared.admission.fact, call: identity,
      observation: { target: remote, requestMessageId: identity.operationId, current,
        lastConfirmation: mode !== "task" ? previousConfirmation : { remote: remote.remote, state, source: "send_response", observedAt } } });
    return { action, admission: prepared.admission.fact, observation: observed.fact };
  }
  const input = (source: A2AObservationSource): A2AFiniteInput => ({ writer: storage.transcript, consumer, binding,
    localRelease: { kind: "released" }, observationPersistence: { kind: "confirmed", source } });
  const entries = async () => (await readAgentProjectSessionPersistence(options)).entries;
  const consumed = async () => (await entries()).filter(entry => entry.type === "a2a_terminal_consumed");
  t.after(() => { assert.equal(effects, 0); assert.equal(providerCalls, 0); });
  return { storage, options, port, consumer, binding, query, source, input, entries, consumed };
}

test("all action waiting states and unknown return finite outcomes with no report lifecycle", async t => {
  const f = await fixture(t);
  for (const action of ["send", "query", "cancel", "followup"] as const) {
    for (const state of waiting) {
      const outcome = await f.port.consumeA2AObservation(f.input(await f.source(action, state)));
      assert.equal(outcome.kind, "waiting"); if (outcome.kind === "waiting") assert.equal(outcome.state, state);
      assert.equal(outcome.remote.kind, "validated"); assert.deepEqual(outcome.usage, { kind: "unavailable" });
      assert.equal("markdown" in outcome, false); assert.equal("turns" in outcome, false);
    }
    const outcome = await f.port.consumeA2AObservation(f.input(await f.source(action, "TASK_STATE_COMPLETED", "unknown")));
    assert.equal(outcome.kind, "unknown"); if (outcome.kind === "unknown") assert.equal(outcome.reason, "remote_unknown");
  }
  assert.equal((await f.consumed()).length, 0);
});

test("direct and task-associated messages never consume a task terminal", async t => {
  const f = await fixture(t);
  for (const action of ["send", "followup"] as const) {
    const outcome = await f.port.consumeA2AObservation(f.input(await f.source(action, "TASK_STATE_WORKING", "message")));
    assert.equal(outcome.kind, "message"); assert.equal(outcome.remote.kind, "validated");
  }
  assert.equal((await f.consumed()).length, 0);
});

test("persistence and local release failures stay distinct from the validated remote terminal", async t => {
  const f = await fixture(t); const input = f.input(await f.query("TASK_STATE_COMPLETED"));
  const unconfirmed = await f.port.consumeA2AObservation({ ...input, observationPersistence: { kind: "unknown", reason: "append_unconfirmed" } });
  assert.equal(unconfirmed.kind, "unknown"); assert.equal(unconfirmed.remote.kind, "unavailable");
  const release = { kind: "unknown" as const, cause: new Error("local cleanup failed") };
  const outcome = await f.port.consumeA2AObservation({ ...input, localRelease: release });
  assert.equal(outcome.kind, "unknown"); if (outcome.kind === "unknown") assert.equal(outcome.reason, "local_release_unknown");
  assert.equal(outcome.remote.kind, "validated"); assert.equal(outcome.localRelease.kind, "unknown");
  assert.equal((await f.consumed()).length, 0);
});

test("four current terminal states consume once across actions and duplicate query refs", async t => {
  const f = await fixture(t); const actions = ["send", "query", "cancel", "followup"] as const;
  for (let index = 0; index < terminals.length; index++) {
    const state = terminals[index]; const consumer = { ...f.consumer, subagentId: `child-${index}` };
    const first = await f.port.consumeA2AObservation({ ...f.input(await f.source(actions[index], state)), consumer });
    assert.equal(first.kind, "terminal"); if (first.kind === "terminal") assert.equal(first.consumption.kind, "consumed");
    const next = await f.port.consumeA2AObservation({ ...f.input(await f.query(state)), consumer });
    assert.equal(next.kind, "terminal"); if (next.kind === "terminal") assert.equal(next.consumption.kind, "already_consumed");
  }
  assert.equal((await f.consumed()).length, 4);
});

test("concurrent refs and cold recovery reuse the authoritative terminal fact", async t => {
  const f = await fixture(t); const inputs = await Promise.all([f.query("TASK_STATE_COMPLETED"), f.query("TASK_STATE_COMPLETED")]);
  const outcomes = await Promise.all(inputs.map(source => f.port.consumeA2AObservation(f.input(source))));
  assert.ok(outcomes.every(outcome => outcome.kind === "terminal" || outcome.kind === "unknown" && outcome.reason === "append_unconfirmed"));
  assert.equal(outcomes.filter(outcome => outcome.kind === "terminal" && outcome.consumption.kind === "consumed").length, 1);
  assert.equal((await f.consumed()).length, 1);
  const confirmed = await f.port.consumeA2AObservation(f.input(inputs[1]));
  assert.equal(confirmed.kind, "terminal"); if (confirmed.kind === "terminal") assert.equal(confirmed.consumption.kind, "already_consumed");
  await f.storage.dispose(); const cold = createAgentProjectSessionStorage(f.options); t.after(() => cold.dispose());
  const again = await f.port.consumeA2AObservation({ ...f.input(inputs[1]), writer: cold.transcript });
  assert.equal(again.kind, "terminal"); if (again.kind === "terminal") assert.equal(again.consumption.kind, "already_consumed");
  assert.equal((await f.consumed()).length, 1);
});

test("old terminal confirmation is not current and conflicting state or context cannot consume twice", async t => {
  const f = await fixture(t);
  const stale = await f.port.consumeA2AObservation(f.input(await f.query("TASK_STATE_COMPLETED", true)));
  assert.equal(stale.kind, "unknown"); assert.equal((await f.consumed()).length, 0);
  await f.port.consumeA2AObservation(f.input(await f.query("TASK_STATE_COMPLETED")));
  for (const source of [await f.query("TASK_STATE_FAILED"), await f.query("TASK_STATE_COMPLETED", false, "task", "other")]) {
    const outcome = await f.port.consumeA2AObservation(f.input(source));
    assert.equal(outcome.kind, "unknown"); if (outcome.kind === "unknown") assert.equal(outcome.reason, "terminal_conflict");
    assert.equal(outcome.remote.kind, "validated");
  }
  assert.equal((await f.consumed()).length, 1);
});

test("invalid source and consumer identities cannot bypass authoritative reads", async t => {
  const f = await fixture(t); const source = await f.query("TASK_STATE_COMPLETED"); const input = f.input(source);
  for (const change of [ { consumer: { ...f.consumer, sessionId: "other" } }, { consumer: { ...f.consumer, turnId: "" } },
    { consumer: { ...f.consumer, operationId: "unexpected" } },
    { binding: { ...f.binding, generation: 2 } },
    { observationPersistence: { kind: "confirmed" as const, source: { ...source, observation: { ...source.observation, receiptId: "forged" } } } } ]) {
    const result = await f.port.consumeA2AObservation({ ...input, ...change }); assert.equal(result.kind, "unknown");
    if (result.kind === "unknown") assert.equal(result.reason, "invalid_source");
  }
  assert.equal((await f.consumed()).length, 0);
});

test("source read and terminal append gates are awaited without disposing the borrowed writer", async t => {
  const f = await fixture(t); const input = f.input(await f.query("TASK_STATE_COMPLETED"));
  const writer = f.storage.transcript; const read = writer.queryCommitEntries!.bind(writer); const entered = gate(); const release = gate();
  writer.queryCommitEntries = async operation => { entered.resolve(); await release.promise; return read(operation); };
  const mutable = { ...input, consumer: { ...f.consumer }, binding: { ...f.binding } };
  const running = f.port.consumeA2AObservation(mutable); let settled = false; void running.then(() => { settled = true; });
  await entered.promise; mutable.consumer.subagentId = "changed"; mutable.binding.generation = 99;
  await tick(); assert.equal(settled, false); release.resolve(); assert.equal((await running).kind, "terminal"); writer.queryCommitEntries = read;
  const save = writer.recordSessionEvent.bind(writer); const saving = gate(); const finish = gate();
  writer.recordSessionEvent = async (...args) => { if (args[2].type === "a2a_terminal_consumed") { saving.resolve(); await finish.promise; } return save(...args); };
  const next = f.port.consumeA2AObservation({ ...input, consumer: { ...f.consumer, subagentId: "second" } });
  let done = false; void next.then(() => { done = true; }); await saving.promise; await tick(); assert.equal(done, false);
  finish.resolve(); assert.equal((await next).kind, "terminal");
  assert.equal((await f.consumed()).length, 2);
  assert.equal((await f.port.consumeA2AObservation(input)).kind, "terminal");
});

test("lost terminal append acknowledgement preserves remote facts and never runs report effects", async t => {
  const f = await fixture(t); const input = f.input(await f.query("TASK_STATE_COMPLETED"));
  const writer = f.storage.transcript; const save = writer.recordSessionEvent.bind(writer);
  writer.recordSessionEvent = async (...args) => { await save(...args); if (args[2].type === "a2a_terminal_consumed") throw new Error("ack lost"); };
  const result = await f.port.consumeA2AObservation(input); assert.equal(result.kind, "unknown");
  if (result.kind === "unknown") assert.equal(result.reason, "append_unconfirmed"); assert.equal(result.remote.kind, "validated");
  writer.recordSessionEvent = save;
  const recovered = await f.port.consumeA2AObservation(input); assert.equal(recovered.kind, "terminal");
  if (recovered.kind === "terminal") assert.equal(recovered.consumption.kind, "already_consumed");
  assert.equal((await f.consumed()).length, 1);
});

test("finite catch diagnostics retain original cause and validated identity with unchanged fallbacks", async t => {
  const f = await fixture(t); const input = f.input(await f.query("TASK_STATE_COMPLETED"));
  const writer = f.storage.transcript; const read = writer.queryCommitEntries!.bind(writer);
  const cause = Object.assign(new TypeError("private finite failure"), { code: "FINITE_READ_FAILED" });
  const writes: string[] = [];
  t.mock.method(RuntimeObservation, "current", () => undefined);
  const sink = t.mock.method(process.stderr, "write", (chunk: unknown) => { writes.push(String(chunk)); return true; });
  try {
    for (const phase of ["source", "consume"] as const) {
      let reads = 0;
      writer.queryCommitEntries = async operation => {
        if (++reads === (phase === "source" ? 1 : 3)) throw cause;
        return read(operation);
      };
      const result = await f.port.consumeA2AObservation(input);
      assert.equal(result.kind, "unknown");
      if (result.kind === "unknown") assert.equal(result.reason, phase === "source" ? "invalid_source" : "append_unconfirmed");
      assert.equal(result.remote.kind, phase === "source" ? "unavailable" : "validated");
      assert.deepEqual(JSON.parse(writes.at(-1)!), {
        operation: `one-shot-subagent:a2a-${phase}`, level: "warn",
        sessionId: f.consumer.sessionId, turnId: f.consumer.turnId,
        error: { name: "TypeError", code: "FINITE_READ_FAILED", thrownType: "object" },
      });
    }
    const invalid = await f.port.consumeA2AObservation({ ...input, consumer: { ...f.consumer, sessionId: "unvalidated" } });
    assert.equal(invalid.kind, "unknown");
    const row = JSON.parse(writes.at(-1)!);
    assert.equal(row.operation, "one-shot-subagent:a2a-source");
    assert.equal("sessionId" in row, false); assert.equal("turnId" in row, false);
    assert.ok(writes.every(value => !value.includes("private finite failure")));
  } finally { writer.queryCommitEntries = read; sink.mock.restore(); }
  assert.equal((await f.consumed()).length, 0);
});

test("finite catch fallbacks survive logger failure and unavailable stderr without recursion", async t => {
  const f = await fixture(t); const input = f.input(await f.query("TASK_STATE_COMPLETED"));
  const writer = f.storage.transcript; const read = writer.queryCommitEntries!.bind(writer);
  const cause = new Error("original read failure"); const observation = new RuntimeObservation();
  let loggerCalls = 0;
  t.mock.method(observation, "logger", () => { loggerCalls++; throw new Error("logger unavailable"); });
  for (const stderrFails of [false, true]) {
    const writes: string[] = [];
    const sink = t.mock.method(process.stderr, "write", (chunk: unknown) => {
      writes.push(String(chunk)); if (stderrFails) throw new Error("stderr unavailable"); return true;
    });
    try {
      for (const phase of ["source", "consume"] as const) {
        let reads = 0; const before = loggerCalls;
        writer.queryCommitEntries = async operation => {
          if (++reads === (phase === "source" ? 1 : 3)) throw cause;
          return read(operation);
        };
        const result = await observation.run(() => f.port.consumeA2AObservation(input));
        assert.equal(result.kind, "unknown");
        if (result.kind === "unknown") assert.equal(result.reason, phase === "source" ? "invalid_source" : "append_unconfirmed");
        assert.equal(result.remote.kind, phase === "source" ? "unavailable" : "validated");
        assert.equal(loggerCalls, before + 1);
      }
      assert.deepEqual(writes, ["pilotdeck.loop logging failed\n", "pilotdeck.loop logging failed\n"]);
    } finally { writer.queryCommitEntries = read; sink.mock.restore(); }
  }
  assert.equal((await f.consumed()).length, 0);
});

function taskContent(artifacts?: unknown): A2ATaskContent {
  const result = mapA2ATaskArtifacts({ id: "task", contextId: "context", status: { state: "TASK_STATE_COMPLETED" },
    ...(artifacts === undefined ? {} : { artifacts }) });
  assert.equal(result.ok, true); if (!result.ok) throw new Error("Expected task content identity");
  return result.value;
}

test("task content view retains saved order across new refs, changed snapshots and cold recovery without new consumption", async t => {
  const f = await fixture(t);
  const artifacts = [
    { artifactId: "first", parts: [{ text: "same" }, { text: "same" }], metadata: { tokens: 123, cost: 45 } },
    { artifactId: "second", parts: [{ url: "https://resource.example/file", filename: "result.txt" }] },
  ];
  const content = taskContent(artifacts); const original = structuredClone(content);
  const source = await f.query("TASK_STATE_COMPLETED", false, "task", "context", content);
  const originalPart = artifacts[0].parts[0];
  if ("text" in originalPart) originalPart.text = "caller changed";
  const first = await f.port.consumeA2AObservation(f.input(source));
  assert.equal(first.kind, "terminal"); if (first.kind === "terminal") assert.equal(first.consumption.kind, "consumed");
  assert.deepEqual(first.contentView, { kind: "snapshot", source, content: original });
  assert.ok(Object.isFrozen(first.contentView));
  if (first.contentView.kind === "snapshot") {
    assert.ok(Object.isFrozen(first.contentView.content));
    if (first.contentView.content.kind === "supported") {
      assert.equal(first.contentView.content.artifacts.length, 2);
      assert.deepEqual(first.contentView.content.artifacts[0].canonical.content, [{ type: "text", text: "same" }, { type: "text", text: "same" }]);
      assert.equal("append" in first.contentView.content.artifacts[0], false);
      assert.equal("lastChunk" in first.contentView.content.artifacts[0], false);
    }
  }
  const same = await f.port.consumeA2AObservation(f.input(await f.query("TASK_STATE_COMPLETED", false, "task", "context", original)));
  assert.equal(same.kind, "terminal"); if (same.kind === "terminal") assert.equal(same.consumption.kind, "already_consumed");
  const changed = taskContent([{ artifactId: "first", parts: [{ text: "new snapshot" }] }]);
  const changedSource = await f.query("TASK_STATE_COMPLETED", false, "task", "context", changed);
  const next = await f.port.consumeA2AObservation(f.input(changedSource));
  assert.equal(next.kind, "terminal"); if (next.kind === "terminal") assert.equal(next.consumption.kind, "already_consumed");
  assert.deepEqual(next.contentView, { kind: "snapshot", source: changedSource, content: changed });
  assert.deepEqual((await f.port.consumeA2AObservation(f.input(source))).contentView, first.contentView);
  await f.storage.dispose(); const cold = createAgentProjectSessionStorage(f.options); t.after(() => cold.dispose());
  const recovered = await f.port.consumeA2AObservation({ ...f.input(source), writer: cold.transcript });
  assert.deepEqual(recovered.contentView, first.contentView);
  assert.equal(recovered.kind, "terminal"); if (recovered.kind === "terminal") assert.equal(recovered.consumption.kind, "already_consumed");
  assert.equal((await f.consumed()).length, 1); assert.deepEqual(recovered.usage, { kind: "unavailable" });
});

test("task content view reports unsupported independently of confirmed terminal state and empty waiting snapshots", async t => {
  const f = await fixture(t);
  const unsupported = taskContent([{ artifactId: "a", parts: [{ text: "must not partially succeed" }, { data: { x: 1 } }] }]);
  assert.equal(unsupported.kind, "unsupported"); assert.equal("artifacts" in unsupported, false);
  const result = await f.port.consumeA2AObservation(f.input(await f.query("TASK_STATE_COMPLETED", false, "task", "context", unsupported)));
  assert.equal(result.kind, "terminal"); if (result.kind === "terminal") assert.equal(result.state, "TASK_STATE_COMPLETED");
  assert.equal(result.contentView.kind, "snapshot");
  if (result.contentView.kind === "snapshot") assert.deepEqual(result.contentView.content, unsupported);
  for (const empty of [taskContent(), taskContent([])]) {
    const waiting = await f.port.consumeA2AObservation(f.input(await f.query("TASK_STATE_INPUT_REQUIRED", false, "task", "context", empty)));
    assert.equal(waiting.kind, "waiting"); assert.equal(waiting.contentView.kind, "snapshot");
    if (waiting.contentView.kind === "snapshot") assert.deepEqual(waiting.contentView.content, empty);
  }
  assert.equal((await f.consumed()).length, 1);
});

test("task content view distinguishes old missing content, unconfirmed observations and invalid sources", async t => {
  const f = await fixture(t); const source = await f.query("TASK_STATE_COMPLETED"); const input = f.input(source);
  for (const original of [input, f.input(await f.query("TASK_STATE_COMPLETED", true)), f.input(await f.source("send", "TASK_STATE_WORKING", "message"))]) {
    assert.deepEqual((await f.port.consumeA2AObservation(original)).contentView, { kind: "unavailable", reason: "not_recorded" });
  }
  const unconfirmed = await f.port.consumeA2AObservation({ ...input, observationPersistence: { kind: "unknown", reason: "append_unconfirmed" } });
  assert.deepEqual(unconfirmed.contentView, { kind: "unavailable", reason: "observation_unconfirmed" });
  const invalid = await f.port.consumeA2AObservation({ ...input, binding: { ...f.binding, generation: 99 } });
  assert.deepEqual(invalid.contentView, { kind: "unavailable", reason: "invalid_source" });
  assert.equal((await f.consumed()).length, 1);
});

test("task content view survives local release and terminal consumption uncertainty", async t => {
  const f = await fixture(t); const content = taskContent([{ artifactId: "a", parts: [{ text: "saved body" }] }]);
  const source = await f.query("TASK_STATE_COMPLETED", false, "task", "context", content); const input = f.input(source);
  const expected = { kind: "snapshot", source, content };
  const release = await f.port.consumeA2AObservation({ ...input, localRelease: { kind: "unknown", cause: new Error("cleanup") } });
  assert.equal(release.kind, "unknown"); if (release.kind === "unknown") assert.equal(release.reason, "local_release_unknown");
  assert.deepEqual(release.contentView, expected); assert.equal((await f.consumed()).length, 0);
  const writer = f.storage.transcript; const read = writer.queryCommitEntries!.bind(writer); let reads = 0;
  writer.queryCommitEntries = async operation => { if (++reads === 3) throw new Error("consume source failed"); return read(operation); };
  try {
    const failed = await f.port.consumeA2AObservation(input);
    assert.equal(failed.kind, "unknown"); if (failed.kind === "unknown") assert.equal(failed.reason, "append_unconfirmed");
    assert.deepEqual(failed.contentView, expected);
  } finally { writer.queryCommitEntries = read; }
  const save = writer.recordSessionEvent.bind(writer);
  writer.recordSessionEvent = async (...args) => { await save(...args); if (args[2].type === "a2a_terminal_consumed") throw new Error("ack lost"); };
  try {
    const ack = await f.port.consumeA2AObservation(input);
    assert.equal(ack.kind, "unknown"); if (ack.kind === "unknown") assert.equal(ack.reason, "append_unconfirmed");
    assert.deepEqual(ack.contentView, expected);
  } finally { writer.recordSessionEvent = save; }
  const recovered = await f.port.consumeA2AObservation(input);
  assert.deepEqual(recovered.contentView, expected); assert.equal(recovered.kind, "terminal");
  if (recovered.kind === "terminal") assert.equal(recovered.consumption.kind, "already_consumed");
  assert.equal((await f.consumed()).length, 1);
});
