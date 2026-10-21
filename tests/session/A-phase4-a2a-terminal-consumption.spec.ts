import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test, { type TestContext } from "node:test";
import type { TaskState } from "../../src/adapters/a2a/A2AClientAdapter.js";
import { admitA2ACall, appendA2AObservation, prepareLiveA2ASend, appendA2ASendObservation,
  prepareLiveA2ACancel, appendA2ACancelObservation, prepareLiveA2AFollowup, appendA2AFollowupObservation,
  loadA2AObservationFacts, readA2AObservationFacts, consumeA2ATerminal,
  type A2AObservationSource, type A2ATerminalConsumer } from "../../src/session/events/A2AObservation.js";
import { createAgentProjectSessionStorage, readAgentProjectSessionPersistence } from "../../src/session/storage/ProjectSessionStorage.js";

const observedAt = "2026-10-21T00:00:00.000Z";
function gate() { let resolve!: () => void; const promise = new Promise<void>(done => { resolve = done; }); return { promise, resolve }; }
async function fixture(t: TestContext) {
  const directory = await mkdtemp(join(tmpdir(), "a-phase4-consume-"));
  const options = { projectRoot: join(directory, "project"), pilotHome: join(directory, "home"), sessionId: "session" };
  const storage = createAgentProjectSessionStorage(options);
  t.after(async () => { await storage.dispose(); await rm(directory, { recursive: true, force: true }); });
  const call = (operationId: string) => ({ projectKey: options.projectRoot, sessionId: options.sessionId, turnId: `turn-${operationId}`, operationId });
  const binding = { bindingId: "host", generation: 1, projectKey: options.projectRoot, sessionId: options.sessionId,
    endpoint: "https://peer.example/rpc", cardUrl: "https://peer.example/card", protocolVersion: "1.0" as const, protocolBinding: "JSONRPC" as const };
  const target = { originSend: call("original-send"), binding, remote: { taskId: "task" } };
  const consumer: A2ATerminalConsumer = { kind: "one-shot-subagent", sessionId: options.sessionId, turnId: "original-host-turn",
    subagentId: "child", subagentSessionId: "child-session", definitionId: "definition" };
  const remote = (contextId?: string) => ({ taskId: "task", ...(contextId ? { contextId } : {}) });
  async function query(name: string, state: TaskState = "TASK_STATE_COMPLETED", contextId?: string, unknown = false): Promise<A2AObservationSource> {
    const selected = { ...target, remote: remote(contextId) }; const local = call(name);
    const admitted = await admitA2ACall(storage.transcript, { call: local, target: selected, request: { method: "GetTask", params: { id: "task", historyLength: 0 } } });
    const previous = { remote: selected.remote, state, source: "task_query" as const, observedAt };
    const observed = await appendA2AObservation(storage.transcript, { admission: admitted.fact, call: local,
      observation: { target: selected, current: unknown ? { kind: "unknown", failure: { reason: "transport" } } : { kind: "known", state }, lastConfirmation: previous } });
    return { action: "query", admission: admitted.fact, observation: observed.fact };
  }
  async function send(name: string, kind: "task" | "message" = "task"): Promise<A2AObservationSource> {
    const local = call(name); const admitted = await prepareLiveA2ASend(storage.transcript, { call: local, originSend: local, binding,
      request: { message: { messageId: name, role: "ROLE_USER", parts: [{ text: "input" }] },
        configuration: { acceptedOutputModes: ["text/plain"], historyLength: 0, returnImmediately: true } } }, () => ({}));
    const observed = await appendA2ASendObservation(storage.transcript, { admission: admitted.admission.fact, call: local,
      observation: { originSend: local, binding, requestMessageId: name, current: kind === "task"
        ? { kind, remote: remote(), state: "TASK_STATE_COMPLETED", source: "send_response", observedAt }
        : { kind, remote: { messageId: "reply", contextId: "context" }, source: "send_response", observedAt } } });
    return { action: "send", admission: admitted.admission.fact, observation: observed.fact };
  }
  async function dependent(action: "cancel" | "followup"): Promise<A2AObservationSource> {
    const source = await query(`source-${action}`, "TASK_STATE_INPUT_REQUIRED");
    const previous = { remote: target.remote, state: "TASK_STATE_INPUT_REQUIRED" as const, source: "task_query" as const, observedAt };
    const local = call(action); const targetSource = { kind: "query" as const, admission: source.admission, observation: source.observation };
    if (action === "cancel") {
      const admitted = await prepareLiveA2ACancel(storage.transcript, { call: local, target, targetSource, previousConfirmation: previous, request: { id: "task" } }, () => ({}));
      const observed = await appendA2ACancelObservation(storage.transcript, { admission: admitted.admission.fact, call: local,
        observation: { target, current: { kind: "known", state: "TASK_STATE_CANCELED" },
          lastConfirmation: { remote: target.remote, state: "TASK_STATE_CANCELED", source: "cancel_response", observedAt } } });
      return { action, admission: admitted.admission.fact, observation: observed.fact };
    }
    const admitted = await prepareLiveA2AFollowup(storage.transcript, { call: local, target, targetSource, previousConfirmation: previous,
      request: { message: { messageId: "new", taskId: "task", role: "ROLE_USER", parts: [{ text: "more" }] },
        configuration: { acceptedOutputModes: ["text/plain"], historyLength: 0, returnImmediately: true } } }, () => ({}));
    const observed = await appendA2AFollowupObservation(storage.transcript, { admission: admitted.admission.fact, call: local,
      observation: { target, requestMessageId: "new", current: { kind: "task", remote: target.remote, state: "TASK_STATE_FAILED", source: "send_response", observedAt },
        lastConfirmation: { remote: target.remote, state: "TASK_STATE_FAILED", source: "send_response", observedAt } } });
    return { action, admission: admitted.admission.fact, observation: observed.fact };
  }
  return { storage, options, binding, consumer, query, send, dependent };
}

test("all four exact source loaders retain their original branch and terminal consumption is separate", async t => {
  const f = await fixture(t);
  for (const source of [await f.send("send"), await f.query("query"), await f.dependent("cancel"), await f.dependent("followup")]) {
    const facts = await loadA2AObservationFacts(f.storage.transcript, { binding: f.binding, source }); assert.equal(facts.action, source.action);
    const result = await consumeA2ATerminal(f.storage.transcript, { binding: f.binding,
      consumer: { ...f.consumer, subagentId: source.action }, source });
    assert.equal(result.kind, "consumed");
  }
  const entries = (await readAgentProjectSessionPersistence(f.options)).entries;
  assert.equal(entries.filter(entry => entry.type === "a2a_terminal_consumed").length, 4);
  assert.equal(entries.filter(entry => entry.type === "subagent_completed").length, 0);
});

test("different query calls and cold writer confirm one fixed consumer task without recovery writes", async t => {
  const f = await fixture(t); const one = await f.query("one"); const two = await f.query("two", "TASK_STATE_COMPLETED", "learned");
  const first = await consumeA2ATerminal(f.storage.transcript, { consumer: f.consumer, binding: f.binding, source: one }); assert.equal(first.kind, "consumed");
  const repeated = await consumeA2ATerminal(f.storage.transcript, { consumer: f.consumer, binding: f.binding, source: two });
  assert.equal(repeated.kind, "already_consumed"); assert.deepEqual(repeated.fact, first.fact);
  await f.storage.dispose(); const before = await readFile(f.storage.transcriptPath, "utf8");
  const fresh = createAgentProjectSessionStorage(f.options); t.after(() => fresh.dispose());
  assert.equal((await consumeA2ATerminal(fresh.transcript, { consumer: f.consumer, binding: f.binding, source: two })).kind, "already_consumed");
  assert.equal(await readFile(f.storage.transcriptPath, "utf8"), before);
});

test("same and different refs compete through the original pending commit with one persisted winner", async t => {
  const f = await fixture(t); const one = await f.query("one"); const two = await f.query("two");
  const entered = gate(); const release = gate(); const record = f.storage.transcript.recordSessionEvent.bind(f.storage.transcript); let writes = 0;
  f.storage.transcript.recordSessionEvent = async (...args) => { writes++; entered.resolve(); await release.promise; await record(...args); };
  const input = { consumer: f.consumer, binding: f.binding, source: one };
  const first = consumeA2ATerminal(f.storage.transcript, input); const same = consumeA2ATerminal(f.storage.transcript, input);
  await entered.promise;
  const other = await consumeA2ATerminal(f.storage.transcript, { ...input, source: two });
  assert.deepEqual(other, { kind: "unknown", reason: "append_unconfirmed" });
  let done = false; void first.then(() => { done = true; }); await Promise.resolve(); assert.equal(done, false);
  release.resolve(); const results = await Promise.all([first, same]);
  assert.deepEqual(results.map(result => result.kind).sort(), ["already_consumed", "consumed"]); assert.equal(writes, 1);
  assert.equal((await consumeA2ATerminal(f.storage.transcript, { ...input, source: two })).kind, "already_consumed"); assert.equal(writes, 1);
});

test("terminal or known context conflict returns unknown without a second consumption", async t => {
  const f = await fixture(t); const one = await f.query("one", "TASK_STATE_COMPLETED", "context-a");
  const state = await f.query("state", "TASK_STATE_FAILED", "context-a"); const context = await f.query("context", "TASK_STATE_COMPLETED", "context-b");
  await consumeA2ATerminal(f.storage.transcript, { consumer: f.consumer, binding: f.binding, source: one });
  for (const source of [state, context]) assert.deepEqual(await consumeA2ATerminal(f.storage.transcript, { consumer: f.consumer, binding: f.binding, source }), { kind: "unknown", reason: "terminal_conflict" });
  assert.equal((await readAgentProjectSessionPersistence(f.options)).entries.filter(entry => entry.type === "a2a_terminal_consumed").length, 1);
});

test("unknown old terminal, waiting, message, malformed consumer and forged source never consume", async t => {
  const f = await fixture(t); const terminal = await f.query("terminal");
  for (const source of [await f.query("unknown", "TASK_STATE_COMPLETED", undefined, true), await f.query("waiting", "TASK_STATE_AUTH_REQUIRED"), await f.send("message", "message")]) {
    await assert.rejects(consumeA2ATerminal(f.storage.transcript, { consumer: f.consumer, binding: f.binding, source }));
  }
  for (const consumer of [{ ...f.consumer, sessionId: "other" }, { ...f.consumer, subagentId: "" }, { ...f.consumer, kind: "other" }]) {
    await assert.rejects(consumeA2ATerminal(f.storage.transcript, { consumer: consumer as A2ATerminalConsumer, binding: f.binding, source: terminal }));
  }
  await assert.rejects(loadA2AObservationFacts(f.storage.transcript, { binding: { ...f.binding, generation: 2 }, source: terminal }));
  await assert.rejects(loadA2AObservationFacts(f.storage.transcript, { binding: f.binding, source: { ...terminal, observation: { ...terminal.observation, receiptId: "forged" } } }));
  const entries = (await readAgentProjectSessionPersistence(f.options)).entries;
  assert.throws(() => readA2AObservationFacts([...entries, entries[0]], { binding: f.binding, source: terminal }));
  assert.equal(entries.filter(entry => entry.type === "a2a_terminal_consumed").length, 0);
});

test("consumption acknowledgement loss stays unknown then confirms only the original saved event", async t => {
  const f = await fixture(t); const source = await f.query("one"); const record = f.storage.transcript.recordSessionEvent.bind(f.storage.transcript); let writes = 0;
  f.storage.transcript.recordSessionEvent = async (...args) => { writes++; await record(...args); throw new Error("consumption ack lost"); };
  const input = { consumer: f.consumer, binding: f.binding, source };
  assert.deepEqual(await consumeA2ATerminal(f.storage.transcript, input), { kind: "unknown", reason: "append_unconfirmed" });
  assert.equal((await consumeA2ATerminal(f.storage.transcript, input)).kind, "already_consumed"); assert.equal(writes, 1);
  f.storage.transcript.recordSessionEvent = async () => {};
  assert.deepEqual(await consumeA2ATerminal(f.storage.transcript, { ...input, consumer: { ...f.consumer, subagentId: "void" } }), { kind: "unknown", reason: "append_unconfirmed" });
});

test("full post-save confirmation is required and corrupt stored consumption cannot become already consumed", async t => {
  const f = await fixture(t); const source = await f.query("one"); const query = f.storage.transcript.queryCommitEntries!.bind(f.storage.transcript); let ownReads = 0;
  f.storage.transcript.queryCommitEntries = async id => {
    if (id.startsWith('["a2a-terminal-consume"') && ++ownReads === 3) throw new Error("post-save confirmation failed");
    return query(id);
  };
  const input = { consumer: f.consumer, binding: f.binding, source };
  assert.deepEqual(await consumeA2ATerminal(f.storage.transcript, input), { kind: "unknown", reason: "append_unconfirmed" });
  f.storage.transcript.queryCommitEntries = query;
  assert.equal((await consumeA2ATerminal(f.storage.transcript, input)).kind, "already_consumed");
  f.storage.transcript.queryCommitEntries = async id => {
    const entries = structuredClone(await query(id)); const entry = entries[0];
    if (entry?.type === "a2a_terminal_consumed") entry.consumption = { ...entry.consumption, confirmation: { ...entry.consumption.confirmation, state: "TASK_STATE_FAILED" } };
    return entries;
  };
  await assert.rejects(consumeA2ATerminal(f.storage.transcript, input));
});
