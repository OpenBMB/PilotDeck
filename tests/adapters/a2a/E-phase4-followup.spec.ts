import assert from "node:assert/strict";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test, { type TestContext } from "node:test";
import { A2AClientAdapter, type CallScope, type FollowupConfirmation, type FollowupRequest,
  type FrozenBinding, type LocalIdentity, type RemoteTarget, type TaskState } from "../../../src/adapters/a2a/A2AClientAdapter.js";
import { admitA2ACall, appendA2AObservation, prepareLiveA2ASend, appendA2ASendObservation,
  readA2AFollowupFacts, type A2AFollowupTargetSource } from "../../../src/session/events/A2AObservation.js";
import { createAgentProjectSessionStorage, readAgentProjectSessionPersistence } from "../../../src/session/storage/ProjectSessionStorage.js";

function gate() { let resolve!: () => void; const promise = new Promise<void>(done => { resolve = done; }); return { promise, resolve }; }
function respond(res: ServerResponse, id: string, result: unknown = { task: { id: "task", contextId: "context", status: { state: "TASK_STATE_WORKING" } } }) {
  res.writeHead(200, { "content-type": "application/json" }); res.end(JSON.stringify({ jsonrpc: "2.0", id, result }));
}
async function fixture(t: TestContext, handler: (req: IncomingMessage, res: ServerResponse, body: any) => void = (_req, res, body) => respond(res, body.id)) {
  const directory = await mkdtemp(join(tmpdir(), "e-a2a-followup-"));
  const options = { projectRoot: join(directory, "project"), pilotHome: join(directory, "home"), sessionId: "session" };
  const storage = createAgentProjectSessionStorage(options); const requests: any[] = [];
  const server = createServer(async (req, res) => { let value = ""; for await (const chunk of req) value += chunk;
    const body = JSON.parse(value); requests.push(body); handler(req, res, body); });
  await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
  t.after(async () => { server.closeAllConnections(); await new Promise<void>(resolve => server.close(() => resolve())); await storage.dispose(); await rm(directory, { recursive: true, force: true }); });
  const address = server.address(); assert.ok(address && typeof address !== "string");
  const binding: FrozenBinding = { bindingId: "host", generation: 1, projectKey: options.projectRoot, sessionId: "session",
    endpoint: `http://127.0.0.1:${address.port}/rpc`, cardUrl: `http://127.0.0.1:${address.port}/card`, protocolVersion: "1.0", protocolBinding: "JSONRPC" };
  const originSend: LocalIdentity = { projectKey: options.projectRoot, sessionId: "session", turnId: "old", operationId: "origin" };
  let sequence = 0;
  async function source(state: TaskState | null = "TASK_STATE_WORKING", context = true, unknown = false) {
    const call = { ...originSend, operationId: `query-${sequence++}` };
    const target: RemoteTarget = { originSend, binding, remote: { taskId: "task", ...(context ? { contextId: "context" } : {}) } };
    const previous = state ? { remote: { taskId: "task", contextId: "context" }, state,
      source: "task_query" as const, observedAt: "2026-10-21T00:00:00.000Z" } : undefined;
    const admitted = await admitA2ACall(storage.transcript, { call, target, request: { method: "GetTask", params: { id: "task", historyLength: 0 } } });
    const observed = await appendA2AObservation(storage.transcript, { admission: admitted.fact, call,
      observation: { target, current: state && !unknown ? { kind: "known", state } : { kind: "unknown", failure: { reason: "transport" } },
        ...(previous ? { lastConfirmation: previous } : {}) } });
    return { target: previous ? { ...target, remote: previous.remote } : target,
      targetSource: { kind: "query", admission: admitted.fact, observation: observed.fact } as A2AFollowupTargetSource,
      ...(previous ? { previousConfirmation: previous } : {}) };
  }
  const request = (target: RemoteTarget, messageId = "new-input"): FollowupRequest => ({ message: { messageId, role: "ROLE_USER", ...target.remote,
    parts: [{ text: "additional input" }] }, configuration: { acceptedOutputModes: ["text/plain"], historyLength: 0, returnImmediately: true } });
  const make = (operationId = "followup", operations: CallScope["operations"] = ["followup"]) => {
    const call = { ...originSend, turnId: "new", operationId };
    const client = new A2AClientAdapter({ binding, scope: { call, operations }, credentials: { kind: "anonymous" } }); t.after(() => client.dispose());
    return { client, input: { call, writer: storage.transcript, operationDeadline: new Date(Date.now() + 5000).toISOString() } };
  };
  return { storage, options, binding, originSend, source, request, make, requests };
}

test("native fresh followup shares one full execution and cold read grants no live capability", async t => {
  const entered = gate(); const release = gate();
  const f = await fixture(t, (_req, res, body) => { entered.resolve(); void release.promise.then(() => respond(res, body.id)); });
  const source = await f.source(); const unit = f.make(); const request = f.request(source.target);
  const input = { ...unit.input, ...source, request };
  const choices = await Promise.allSettled([unit.client.prepareFollowup(input), unit.client.prepareFollowup(input)]);
  assert.equal(choices.filter(value => value.status === "fulfilled").length, 1);
  const choice = choices.find(value => value.status === "fulfilled"); assert.ok(choice?.status === "fulfilled");
  const ready = choice.value; assert.equal(f.requests.length, 0);
  const pending = ready.execute(); assert.equal(ready.execute(), pending); await entered.promise; release.resolve(); const outcome = await pending;
  assert.equal(outcome.result.kind, "nonterminal"); assert.equal(outcome.observation.lastConfirmation?.source, "send_response");
  assert.equal(ready.execute(), pending); assert.equal(f.requests.length, 1);
  assert.equal(f.requests[0].method, "SendMessage"); assert.deepEqual(f.requests[0].params, request);
  await assert.rejects(unit.client.prepareFollowup(input)); assert.ok(outcome.observationPersistence.kind === "confirmed");
  await f.storage.dispose(); const before = await readFile(f.storage.transcriptPath, "utf8");
  const restored = await readAgentProjectSessionPersistence(f.options);
  const facts = readA2AFollowupFacts(restored.entries, { binding: f.binding, admission: ready.admission.fact, observation: outcome.observationPersistence.fact });
  assert.deepEqual(facts.observation, outcome.observation); assert.equal("execute" in facts, false);
  assert.equal(await readFile(f.storage.transcriptPath, "utf8"), before);
});

test("wide unknown query target and learned context remain explicit host attempts", async t => {
  const f = await fixture(t); const source = await f.source(null, false); const unit = f.make();
  const outcome = await (await unit.client.prepareFollowup({ ...unit.input, ...source, request: f.request(source.target) })).execute();
  assert.equal(outcome.result.kind, "nonterminal"); assert.equal(f.requests[0].params.message.contextId, undefined);
  assert.equal(outcome.observation.target.remote.contextId, undefined); assert.equal(outcome.observation.lastConfirmation?.remote.contextId, "context");
  const learned = await f.source("TASK_STATE_WORKING", false); const next = f.make("learned");
  assert.equal((await (await next.client.prepareFollowup({ ...next.input, ...learned, request: f.request(learned.target) })).execute()).result.kind, "nonterminal");
  assert.equal(f.requests[1].params.message.contextId, "context");
});

test("scope, binding, original refs, exact task request and known terminal gates reject before HTTP", async t => {
  const f = await fixture(t); const source = await f.source(); const request = f.request(source.target);
  const denied = f.make("denied", ["send", "query", "cancel"]);
  await assert.rejects(denied.client.prepareFollowup({ ...denied.input, ...source, request })); const unit = f.make();
  for (const change of [
    { target: { ...source.target, binding: { ...f.binding, generation: 2 } } },
    { targetSource: { ...source.targetSource, observation: { ...source.targetSource.observation, receiptId: "forged" } } },
    { previousConfirmation: undefined },
    { request: { ...request, message: { ...request.message, taskId: "other" } } },
    { request: { ...request, message: { ...request.message, contextId: "other" } } },
    { request: { ...request, message: { ...request.message, metadata: {} } } },
  ]) await assert.rejects(unit.client.prepareFollowup({ ...unit.input, ...source, request, ...change }));
  for (const state of ["TASK_STATE_COMPLETED", "TASK_STATE_FAILED", "TASK_STATE_CANCELED", "TASK_STATE_REJECTED"] as const) {
    const terminal = await f.source(state, true, true); const next = f.make(state);
    await assert.rejects(next.client.prepareFollowup({ ...next.input, ...terminal, request: f.request(terminal.target) }));
    await assert.rejects(next.client.prepareFollowup({ ...next.input, ...terminal, previousConfirmation: undefined, request: f.request(terminal.target) }));
  }
  assert.equal(f.requests.length, 0);
});

test("native saved send task requires a new message and does not relabel its confirmation", async t => {
  const f = await fixture(t); const call = f.originSend;
  const admitted = await prepareLiveA2ASend(f.storage.transcript, { call, originSend: call, binding: f.binding,
    request: { message: { messageId: "original", role: "ROLE_USER", parts: [{ text: "first" }] },
      configuration: { acceptedOutputModes: ["text/plain"], historyLength: 0, returnImmediately: true } } }, () => ({}));
  const previous: FollowupConfirmation = { remote: { taskId: "task", contextId: "context" }, state: "TASK_STATE_INPUT_REQUIRED", source: "send_response", observedAt: "2026-10-21T00:00:00.000Z" };
  const observed = await appendA2ASendObservation(f.storage.transcript, { admission: admitted.admission.fact, call,
      observation: { originSend: call, binding: f.binding, requestMessageId: "original", current: { kind: "task", ...previous, source: "send_response" } } });
  const source = { target: { originSend: call, binding: f.binding, remote: previous.remote },
    targetSource: { kind: "send" as const, admission: admitted.admission.fact, observation: observed.fact }, previousConfirmation: previous };
  const unit = f.make(); await assert.rejects(unit.client.prepareFollowup({ ...unit.input, ...source, request: f.request(source.target, "original") }));
  const result = await (await unit.client.prepareFollowup({ ...unit.input, ...source, request: f.request(source.target) })).execute();
  assert.equal(result.result.kind, "nonterminal"); assert.equal(f.requests.length, 1);
});

test("same-task eight states and associated messages retain distinct outcome meanings", async t => {
  let result: unknown;
  const f = await fixture(t, (_req, res, body) => respond(res, body.id, result)); const source = await f.source();
  const states: TaskState[] = ["TASK_STATE_COMPLETED", "TASK_STATE_FAILED", "TASK_STATE_CANCELED", "TASK_STATE_REJECTED", "TASK_STATE_SUBMITTED", "TASK_STATE_WORKING", "TASK_STATE_INPUT_REQUIRED", "TASK_STATE_AUTH_REQUIRED"];
  for (const [index, state] of states.entries()) {
    result = { task: { id: "task", contextId: "context", status: { state } } }; const unit = f.make(state);
    const outcome = await (await unit.client.prepareFollowup({ ...unit.input, ...source, request: f.request(source.target) })).execute();
    assert.equal(outcome.result.kind, index < 4 ? "terminal" : "nonterminal"); assert.equal(outcome.observation.lastConfirmation?.state, state);
  }
  result = { message: { messageId: "reply", taskId: "task", contextId: "context", role: "ROLE_AGENT", parts: [{ text: "received" }] } };
  const unit = f.make("message"); const outcome = await (await unit.client.prepareFollowup({ ...unit.input, ...source, request: f.request(source.target) })).execute();
  assert.equal(outcome.result.kind, "message"); assert.deepEqual(outcome.observation.lastConfirmation, source.previousConfirmation);
  assert.equal(f.requests.length, 9);
});

test("different-task, context, direct-message and invalid envelopes preserve unknown attempt identity", async t => {
  let result: unknown; let wrongId = false;
  const f = await fixture(t, (_req, res, body) => respond(res, wrongId ? "other-rpc" : body.id, result)); const source = await f.source();
  const values = [
    { task: { id: "other", contextId: "context", status: { state: "TASK_STATE_COMPLETED" } } },
    { task: { id: "task", contextId: "other", status: { state: "TASK_STATE_WORKING" } } },
    { task: { id: "task", contextId: "context", status: { state: "TASK_STATE_UNSPECIFIED" } } },
    { message: { messageId: "reply", contextId: "context", role: "ROLE_AGENT", parts: [{ text: "direct" }] } },
    { message: { messageId: "reply", taskId: "other", contextId: "context", role: "ROLE_AGENT", parts: [{ text: "wrong" }] } },
    { task: {}, message: {} },
  ];
  for (const [index, value] of values.entries()) { result = value; const unit = f.make(`bad-${index}`);
    const outcome = await (await unit.client.prepareFollowup({ ...unit.input, ...source, request: f.request(source.target) })).execute();
    assert.ok(outcome.result.kind === "unknown"); assert.equal(outcome.result.failure.reason, "protocol");
    assert.deepEqual(outcome.observation.target, source.target); assert.deepEqual(outcome.observation.lastConfirmation, source.previousConfirmation);
    assert.equal(outcome.observation.requestMessageId, "new-input"); assert.equal(outcome.dispatch, "attempted");
  }
  wrongId = true; const unit = f.make("wrong-rpc"); assert.equal((await (await unit.client.prepareFollowup({ ...unit.input, ...source, request: f.request(source.target) })).execute()).result.kind, "unknown");
  assert.equal(f.requests.length, 7);
});

test("admission ack loss and captured inputs block HTTP without regenerating a live send", async t => {
  const f = await fixture(t); const source = await f.source(); const unit = f.make(); const original = f.storage.transcript.recordSessionEvent.bind(f.storage.transcript);
  f.storage.transcript.recordSessionEvent = async (...args) => { await original(...args); throw new Error("admission ack lost"); };
  await assert.rejects(unit.client.prepareFollowup({ ...unit.input, ...source, request: f.request(source.target) }));
  f.storage.transcript.recordSessionEvent = original;
  await assert.rejects(unit.client.prepareFollowup({ ...unit.input, ...source, request: f.request(source.target) }));
  const next = f.make("capture"); const controller = new AbortController();
  const mutable = { ...next.input, ...structuredClone(source), request: f.request(source.target), signal: controller.signal };
  const ready = await next.client.prepareFollowup(mutable);
  (mutable.request.message.parts[0] as { text: string }).text = "changed"; mutable.signal = new AbortController().signal; controller.abort();
  const blocked = await ready.execute(); assert.ok(blocked.result.kind === "unknown"); assert.equal(blocked.result.failure.reason, "aborted");
  assert.equal(blocked.dispatch, "not_sent");
  const expired = f.make("expired"); const expiry = await expired.client.prepareFollowup({ ...expired.input, ...source,
    request: f.request(source.target), operationDeadline: new Date(Date.now() + 100).toISOString() });
  await new Promise(resolve => setTimeout(resolve, 120)); assert.equal((await expiry.execute()).dispatch, "not_sent");
  const closed = f.make("closed"); const closing = await closed.client.prepareFollowup({ ...closed.input, ...source, request: f.request(source.target) });
  await closed.client.dispose(); assert.equal((await closing.execute()).dispatch, "not_sent"); assert.equal(f.requests.length, 0);
});

test("response loss and observation ack loss never resend or query", async t => {
  let drop = true; const f = await fixture(t, (req, res, body) => { if (drop) req.socket.destroy(); else respond(res, body.id); });
  const source = await f.source(); const unit = f.make(); const ready = await unit.client.prepareFollowup({ ...unit.input, ...source, request: f.request(source.target) });
  const promise = ready.execute(); const lost = await promise; assert.equal(ready.execute(), promise); assert.equal(lost.result.kind, "unknown");
  assert.deepEqual(lost.observation.lastConfirmation, source.previousConfirmation);
  drop = false; const next = f.make("ack"); const other = await next.client.prepareFollowup({ ...next.input, ...source, request: f.request(source.target) });
  const original = f.storage.transcript.recordSessionEvent.bind(f.storage.transcript); let writes = 0;
  f.storage.transcript.recordSessionEvent = async (...args) => { writes++; await original(...args); throw new Error("observation ack lost"); };
  const pending = other.execute(); const outcome = await pending; assert.equal(other.execute(), pending);
  assert.equal(outcome.result.kind, "nonterminal"); assert.deepEqual(outcome.observationPersistence, { kind: "unknown", reason: "append_unconfirmed" });
  assert.equal(writes, 1); assert.equal(f.requests.length, 2); assert.ok(f.requests.every(body => body.method === "SendMessage"));
});

test("caller abort and local dispose release held body without remotely confirming a terminal state", async t => {
  for (const mode of ["abort", "dispose"] as const) {
    const entered = gate(); const closed = gate();
    const f = await fixture(t, (_req, res) => { res.on("close", closed.resolve); res.writeHead(200, { "content-type": "application/json" }); res.write("{"); entered.resolve(); });
    const source = await f.source(); const unit = f.make(); const controller = new AbortController();
    const ready = await unit.client.prepareFollowup({ ...unit.input, ...source, request: f.request(source.target), signal: controller.signal });
    const pending = ready.execute(); await entered.promise;
    if (mode === "abort") controller.abort(); else { const disposal = unit.client.dispose(); assert.equal(unit.client.dispose(), disposal); await disposal; }
    const outcome = await pending; await closed.promise; assert.equal(ready.execute(), pending);
    assert.equal(outcome.result.kind, "unknown"); assert.deepEqual(outcome.observation.lastConfirmation, source.previousConfirmation); assert.equal(f.requests.length, 1);
  }
});

test("RPC and HTTP failures retain the exact old confirmation without a retry", async t => {
  let code = -32001; let http = false;
  const f = await fixture(t, (_req, res, body) => {
    res.writeHead(http ? 403 : 200, { "content-type": "application/json" });
    res.end(JSON.stringify({ jsonrpc: "2.0", id: body.id, error: { code, message: "peer error", data: "not retained" } }));
  });
  const source = await f.source("TASK_STATE_AUTH_REQUIRED", true, true);
  for (const [value, reason] of [[-32001, "task_unknown"], [-32601, "unavailable"], [-32004, "unavailable"], [-32603, "protocol"], [403, "auth_required"]] as const) {
    code = value; http = value === 403; const unit = f.make(`error-${value}`);
    const ready = await unit.client.prepareFollowup({ ...unit.input, ...source, request: f.request(source.target) });
    const pending = ready.execute(); const outcome = await pending; assert.equal(ready.execute(), pending);
    assert.ok(outcome.result.kind === "unknown"); assert.equal(outcome.result.failure.reason, reason);
    assert.deepEqual(outcome.observation.lastConfirmation, source.previousConfirmation);
    assert.equal(JSON.stringify(outcome).includes("not retained"), false);
  }
  assert.equal(f.requests.length, 5);
});

test("request and source are captured before the native save await", async t => {
  const f = await fixture(t); const source = await f.source(); const unit = f.make();
  const entered = gate(); const release = gate(); const original = f.storage.transcript.recordSessionEvent.bind(f.storage.transcript);
  f.storage.transcript.recordSessionEvent = async (...args) => { entered.resolve(); await release.promise; return original(...args); };
  const mutable = { ...unit.input, ...structuredClone(source), request: f.request(source.target) };
  const preparing = unit.client.prepareFollowup(mutable); await entered.promise;
  (mutable.request.message.parts[0] as { text: string }).text = "changed";
  (mutable.target.remote as { taskId: string }).taskId = "changed";
  (mutable.targetSource.observation as { receiptId: string }).receiptId = "changed";
  mutable.operationDeadline = "2000-01-01T00:00:00.000Z"; release.resolve();
  const ready = await preparing; f.storage.transcript.recordSessionEvent = original;
  const outcome = await ready.execute(); assert.equal(outcome.result.kind, "nonterminal");
  assert.equal(f.requests[0].params.message.taskId, "task"); assert.equal(f.requests[0].params.message.parts[0].text, "additional input");
  assert.deepEqual(outcome.observation.target, source.target);
});
