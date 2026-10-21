import assert from "node:assert/strict";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test, { type TestContext } from "node:test";
import { A2AClientAdapter, type CancelTaskConfirmation, type FrozenBinding, type LocalIdentity, type RemoteTarget, type TaskState } from "../../../src/adapters/a2a/A2AClientAdapter.js";
import { admitA2ACall, appendA2AObservation, prepareLiveA2ASend, appendA2ASendObservation, readA2ACancelFacts,
  type A2ACancelTargetSource } from "../../../src/session/events/A2AObservation.js";
import { createAgentProjectSessionStorage, readAgentProjectSessionPersistence } from "../../../src/session/storage/ProjectSessionStorage.js";

function gate() { let resolve!: () => void; const promise = new Promise<void>(done => { resolve = done; }); return { promise, resolve }; }
function respond(res: ServerResponse, id: string, state: string = "TASK_STATE_CANCELED", remote = { id: "task", contextId: "context" }) {
  res.writeHead(200, { "content-type": "application/json" }); res.end(JSON.stringify({ jsonrpc: "2.0", id, result: { ...remote, status: { state } } }));
}
async function fixture(t: TestContext, handler: (req: IncomingMessage, res: ServerResponse, body: any) => void = (_req, res, body) => respond(res, body.id)) {
  const directory = await mkdtemp(join(tmpdir(), "e-a2a-cancel-"));
  const options = { projectRoot: join(directory, "project"), pilotHome: join(directory, "home"), sessionId: "session" };
  const storage = createAgentProjectSessionStorage(options); const requests: any[] = [];
  const server = createServer(async (req, res) => { let value = ""; for await (const chunk of req) value += chunk;
    const body = JSON.parse(value); requests.push({ body, url: req.url, headers: req.headers }); handler(req, res, body); });
  await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
  t.after(async () => { server.closeAllConnections(); await new Promise<void>(resolve => server.close(() => resolve())); await storage.dispose(); await rm(directory, { recursive: true, force: true }); });
  const address = server.address(); assert.ok(address && typeof address !== "string");
  const binding: FrozenBinding = { bindingId: "host", generation: 1, projectKey: options.projectRoot, sessionId: options.sessionId,
    endpoint: `http://127.0.0.1:${address.port}/rpc`, cardUrl: `http://127.0.0.1:${address.port}/card`, protocolVersion: "1.0", protocolBinding: "JSONRPC" };
  const originSend: LocalIdentity = { projectKey: options.projectRoot, sessionId: options.sessionId, turnId: "old-turn", operationId: "old-send" };
  async function source(confirmed = true, learnedContext = false) {
    const call = { ...originSend, turnId: "query-turn", operationId: `query-${confirmed}-${learnedContext}` };
    const target: RemoteTarget = { originSend, binding, remote: { taskId: "task", ...(learnedContext ? {} : { contextId: "context" }) } };
    const previous: CancelTaskConfirmation = { remote: { taskId: "task", contextId: "context" }, state: "TASK_STATE_WORKING", source: "task_query", observedAt: "2026-10-21T00:00:00.000Z" };
    const admission = await admitA2ACall(storage.transcript, { call, target, request: { method: "GetTask", params: { id: "task", historyLength: 0 } } });
    const observed = await appendA2AObservation(storage.transcript, { admission: admission.fact, call, observation: { target,
      current: confirmed ? { kind: "known", state: "TASK_STATE_WORKING" } : { kind: "unknown", failure: { reason: "transport" } },
      ...(confirmed ? { lastConfirmation: { ...previous, source: "task_query" as const } } : {}) } });
    return { target: confirmed && learnedContext ? { ...target, remote: previous.remote } : target,
      targetSource: { kind: "query", admission: admission.fact, observation: observed.fact } as A2ACancelTargetSource,
      ...(confirmed ? { previousConfirmation: previous } : {}) };
  }
  const make = (operationId = "cancel", operations: ("cancel" | "query")[] = ["cancel"], fetchImpl?: typeof fetch) => {
    const call = { ...originSend, turnId: "cancel-turn", operationId };
    const client = new A2AClientAdapter({ binding, scope: { call, operations }, credentials: { kind: "anonymous" }, ...(fetchImpl ? { fetchImpl } : {}) });
    t.after(() => client.dispose());
    return { client, call, input: { call, writer: storage.transcript, operationDeadline: new Date(Date.now() + 5000).toISOString() } };
  };
  return { storage, options, binding, originSend, source, make, requests };
}

test("native query facts grant one fresh explicit cancel, one shared execution and cold observations only", async t => {
  const entered = gate(); const release = gate();
  const f = await fixture(t, (_req, res, body) => { entered.resolve(); void release.promise.then(() => respond(res, body.id)); });
  const source = await f.source(); const unit = f.make(); const input = { ...unit.input, ...source };
  const choices = await Promise.allSettled([unit.client.prepareCancelTask(input), unit.client.prepareCancelTask(input)]);
  assert.equal(choices.filter(value => value.status === "fulfilled").length, 1);
  const choice = choices.find(value => value.status === "fulfilled"); assert.ok(choice?.status === "fulfilled");
  const ready = choice.value; assert.equal(f.requests.length, 0);
  const pending = ready.execute(); assert.equal(ready.execute(), pending); await entered.promise; release.resolve();
  const outcome = await pending; assert.equal(ready.execute(), pending);
  assert.equal(outcome.result.kind, "canceled"); assert.equal(outcome.observation.lastConfirmation?.source, "cancel_response");
  assert.equal(outcome.dispatch, "attempted"); assert.equal(outcome.observationPersistence.kind, "confirmed");
  assert.equal(f.requests.length, 1); assert.equal(f.requests[0].body.method, "CancelTask");
  assert.deepEqual(f.requests[0].body.params, { id: "task" }); assert.equal(f.requests[0].headers["a2a-version"], "1.0");
  await assert.rejects(unit.client.prepareCancelTask(input));
  await f.storage.dispose(); const before = await readFile(f.storage.transcriptPath, "utf8");
  const fresh = await readAgentProjectSessionPersistence(f.options); assert.ok(outcome.observationPersistence.kind === "confirmed");
  const facts = readA2ACancelFacts(fresh.entries, { binding: f.binding, admission: ready.admission.fact, observation: outcome.observationPersistence.fact });
  assert.deepEqual(facts.observation, outcome.observation); assert.equal("execute" in facts, false);
  assert.equal(await readFile(f.storage.transcriptPath, "utf8"), before);
});

test("query unknown without confirmation remains a valid host target with explicit cancel scope", async t => {
  const f = await fixture(t); const source = await f.source(false); const unit = f.make();
  const result = await (await unit.client.prepareCancelTask({ ...unit.input, ...source })).execute();
  assert.equal(result.result.kind, "canceled"); assert.equal(f.requests.length, 1);
  const learned = await f.source(true, true); const other = f.make("learned");
  const ready = await other.client.prepareCancelTask({ ...other.input, ...learned }); assert.equal((await ready.execute()).result.kind, "canceled");
  assert.equal(learned.target.remote.contextId, "context");
});

test("scope, full binding, original refs and send observations without a task cannot authorize cancellation", async t => {
  const f = await fixture(t); const source = await f.source(); const missing = f.make("missing", ["query"]);
  await assert.rejects(missing.client.prepareCancelTask({ ...missing.input, ...source }));
  const unit = f.make();
  for (const change of [ { target: { ...source.target, binding: { ...f.binding, generation: 2 } } },
    { target: { ...source.target, remote: { taskId: "wrong", contextId: "context" } } },
    { target: { ...source.target, remote: { taskId: "task", contextId: "wrong" } } },
    { targetSource: { ...source.targetSource, observation: { ...source.targetSource.observation, receiptId: "forged" } } },
    { previousConfirmation: undefined },
  ]) await assert.rejects(unit.client.prepareCancelTask({ ...unit.input, ...source, ...change }));
  for (const kind of ["message", "unknown"] as const) {
    const call = { ...f.originSend, operationId: `send-${kind}` };
    const admitted = await prepareLiveA2ASend(f.storage.transcript, { call, originSend: call, binding: f.binding,
      request: { message: { messageId: kind, role: "ROLE_USER", parts: [{ text: "hi" }] }, configuration: { acceptedOutputModes: ["text/plain"], historyLength: 0, returnImmediately: true } } }, () => ({}));
    const observed = await appendA2ASendObservation(f.storage.transcript, { admission: admitted.admission.fact, call, observation: {
      originSend: call, binding: f.binding, requestMessageId: kind, current: kind === "message"
        ? { kind: "message", remote: { messageId: "reply", contextId: "context" }, source: "send_response", observedAt: "2026-10-21T00:00:00.000Z" }
        : { kind: "unknown", failure: { reason: "transport" } } } });
    await assert.rejects(unit.client.prepareCancelTask({ ...unit.input, target: { ...source.target, originSend: call }, targetSource: { kind: "send", admission: admitted.admission.fact, observation: observed.fact } }));
  }
  assert.equal(f.requests.length, 0);
});

test("only actual CANCELED confirms cancellation; other states and RPC errors preserve exact facts", async t => {
  let state = "TASK_STATE_CANCELED"; let code: number | undefined;
  const f = await fixture(t, (_req, res, body) => { if (code !== undefined) { res.writeHead(200, { "content-type": "application/json" }); res.end(JSON.stringify({ jsonrpc: "2.0", id: body.id, error: { code, message: "peer rejected" } })); } else respond(res, body.id, state); });
  const source = await f.source();
  const states: TaskState[] = ["TASK_STATE_CANCELED", "TASK_STATE_COMPLETED", "TASK_STATE_FAILED", "TASK_STATE_REJECTED", "TASK_STATE_SUBMITTED", "TASK_STATE_WORKING", "TASK_STATE_INPUT_REQUIRED", "TASK_STATE_AUTH_REQUIRED"];
  for (state of states) {
    const unit = f.make(state); const result = await (await unit.client.prepareCancelTask({ ...unit.input, ...source })).execute();
    assert.equal(result.result.kind, state === "TASK_STATE_CANCELED" ? "canceled" : states.indexOf(state as TaskState) < 4 ? "terminal" : "nonterminal");
    assert.ok(result.observation.current.kind === "known"); assert.equal(result.observation.current.state, state);
    assert.equal(result.observation.lastConfirmation?.source, "cancel_response");
  }
  for (const [rpc, reason] of [[-32001, "task_unknown"], [-32002, "not_cancelable"], [-32601, "unavailable"], [-32004, "unavailable"], [-32603, "protocol"]] as const) {
    code = rpc; const unit = f.make(`rpc-${rpc}`); const result = await (await unit.client.prepareCancelTask({ ...unit.input, ...source })).execute();
    assert.ok(result.result.kind === "unknown"); assert.equal(result.result.failure.reason, reason); assert.equal(result.result.failure.rpcCode, rpc);
    assert.deepEqual(result.observation.lastConfirmation, source.previousConfirmation); assert.equal(result.observation.current.kind, "unknown");
  }
  assert.equal(f.requests.length, 13);
});

test("wrong response identities, unsupported state and HTTP auth never manufacture cancellation", async t => {
  let mode = 0;
  const f = await fixture(t, (_req, res, body) => {
    if (mode === 0) respond(res, body.id, "TASK_STATE_CANCELED", { id: "other", contextId: "context" });
    else if (mode === 1) respond(res, body.id, "TASK_STATE_CANCELED", { id: "task", contextId: "other" });
    else if (mode === 2) respond(res, body.id, "TASK_STATE_UNSPECIFIED");
    else { res.writeHead(403, { "content-type": "application/json" }); res.end("{}"); }
  });
  const source = await f.source();
  for (; mode < 4; mode++) { const unit = f.make(`bad-${mode}`); const result = await (await unit.client.prepareCancelTask({ ...unit.input, ...source })).execute();
    assert.ok(result.result.kind === "unknown"); assert.equal(result.result.failure.reason, mode === 3 ? "auth_required" : "protocol");
    assert.deepEqual(result.observation.lastConfirmation, source.previousConfirmation); }
});

test("admission acknowledgement loss, changed inputs and HTTP-before checks consume no extra cancellation", async t => {
  const f = await fixture(t); const source = await f.source(); const unit = f.make();
  const original = f.storage.transcript.recordSessionEvent.bind(f.storage.transcript); const entered = gate(); const release = gate();
  f.storage.transcript.recordSessionEvent = async (...args) => { entered.resolve(); await release.promise; await original(...args); throw new Error("cancel admission ack lost"); };
  const preparing = unit.client.prepareCancelTask({ ...unit.input, ...source }); await entered.promise;
  assert.equal(f.requests.length, 0); release.resolve(); await assert.rejects(preparing); f.storage.transcript.recordSessionEvent = original;
  await assert.rejects(unit.client.prepareCancelTask({ ...unit.input, ...source }));
  const captured = f.make("captured"); const aborter = new AbortController();
  const mutable = { ...captured.input, ...structuredClone(source), signal: aborter.signal };
  const ready = await captured.client.prepareCancelTask(mutable);
  (mutable.target.remote as { taskId: string }).taskId = "changed"; mutable.operationDeadline = new Date(Date.now() + 60000).toISOString();
  mutable.signal = new AbortController().signal; aborter.abort(); const blocked = await ready.execute();
  assert.equal(blocked.dispatch, "not_sent"); assert.ok(blocked.result.kind === "unknown"); assert.equal(blocked.result.failure.reason, "aborted");
  const expired = f.make("expired"); const input = { ...expired.input, ...source, operationDeadline: new Date(Date.now() + 100).toISOString() };
  const expiry = await expired.client.prepareCancelTask(input); input.operationDeadline = new Date(Date.now() + 60000).toISOString();
  await new Promise(resolve => setTimeout(resolve, 120)); assert.equal((await expiry.execute()).dispatch, "not_sent");
  const closed = f.make("closed"); const closing = await closed.client.prepareCancelTask({ ...closed.input, ...source }); await closed.client.dispose();
  assert.equal((await closing.execute()).dispatch, "not_sent"); assert.equal(f.requests.length, 0);
});

test("lost remote answer and lost observation ack share one execution and never retry or query", async t => {
  let drop = true;
  const f = await fixture(t, (req, res, body) => { if (drop) req.socket.destroy(); else respond(res, body.id); }); const source = await f.source();
  const unit = f.make(); const ready = await unit.client.prepareCancelTask({ ...unit.input, ...source });
  const execution = ready.execute(); const lost = await execution; assert.equal(ready.execute(), execution);
  assert.equal(lost.dispatch, "attempted"); assert.equal(lost.result.kind, "unknown"); assert.deepEqual(lost.observation.lastConfirmation, source.previousConfirmation);
  drop = false; const second = f.make("ack"); const other = await second.client.prepareCancelTask({ ...second.input, ...source });
  const original = f.storage.transcript.recordSessionEvent.bind(f.storage.transcript); let writes = 0;
  f.storage.transcript.recordSessionEvent = async (...args) => { writes++; await original(...args); throw new Error("cancel observation ack lost"); };
  const promise = other.execute(); const result = await promise; assert.equal(other.execute(), promise);
  assert.equal(result.result.kind, "canceled"); assert.deepEqual(result.observationPersistence, { kind: "unknown", reason: "append_unconfirmed" });
  assert.equal(writes, 1); assert.equal(f.requests.length, 2); assert.ok(f.requests.every(value => value.body.method === "CancelTask"));
});

test("local dispose aborts held IO without a second CancelTask or a remote cancellation confirmation", async t => {
  const entered = gate(); const closed = gate();
  const f = await fixture(t, (_req, res) => { res.on("close", closed.resolve); res.writeHead(200, { "content-type": "application/json" }); res.write("{"); entered.resolve(); });
  const source = await f.source(); const unit = f.make(); const ready = await unit.client.prepareCancelTask({ ...unit.input, ...source });
  const pending = ready.execute(); await entered.promise; const disposing = unit.client.dispose(); assert.equal(unit.client.dispose(), disposing);
  await disposing; await closed.promise; const outcome = await pending;
  assert.equal(outcome.result.kind, "unknown"); assert.deepEqual(outcome.observation.lastConfirmation, source.previousConfirmation);
  assert.equal(f.requests.length, 1); assert.equal(ready.execute(), pending);
});

test("a saved send task and an unknown query with a real old confirmation retain their original sources", async t => {
  const f = await fixture(t); const call = f.originSend;
  const sent = await prepareLiveA2ASend(f.storage.transcript, { call, originSend: call, binding: f.binding,
    request: { message: { messageId: "input", role: "ROLE_USER", parts: [{ text: "hi" }] }, configuration: { acceptedOutputModes: ["text/plain"], historyLength: 0, returnImmediately: true } } }, () => ({}));
  const previous: CancelTaskConfirmation = { remote: { taskId: "task", contextId: "context" }, state: "TASK_STATE_WORKING", source: "send_response", observedAt: "2026-10-21T00:00:00.000Z" };
  const observed = await appendA2ASendObservation(f.storage.transcript, { admission: sent.admission.fact, call, observation: {
    originSend: call, binding: f.binding, requestMessageId: "input", current: { kind: "task", remote: previous.remote, state: previous.state, source: "send_response", observedAt: previous.observedAt } } });
  const target = { originSend: call, binding: f.binding, remote: previous.remote };
  const unit = f.make("from-send"); const ready = await unit.client.prepareCancelTask({ ...unit.input, target,
    targetSource: { kind: "send", admission: sent.admission.fact, observation: observed.fact }, previousConfirmation: previous });
  assert.equal((await ready.execute()).result.kind, "canceled");
  const queryCall = { ...call, operationId: "unknown-with-old" };
  const queryPrevious = { ...previous, source: "task_query" as const };
  const admitted = await admitA2ACall(f.storage.transcript, { call: queryCall, target, request: { method: "GetTask", params: { id: "task", historyLength: 0 } } });
  const queried = await appendA2AObservation(f.storage.transcript, { admission: admitted.fact, call: queryCall,
    observation: { target, current: { kind: "unknown", failure: { reason: "transport" } }, lastConfirmation: queryPrevious } });
  const other = f.make("from-unknown-old"); const next = await other.client.prepareCancelTask({ ...other.input, target,
    targetSource: { kind: "query", admission: admitted.fact, observation: queried.fact }, previousConfirmation: queryPrevious });
  assert.equal((await next.execute()).result.kind, "canceled"); assert.equal(f.requests.length, 2);
});

test("caller abort of an actual held response keeps the old confirmation and the consumed execution", async t => {
  const entered = gate(); const closed = gate();
  const f = await fixture(t, (_req, res) => { res.on("close", closed.resolve); res.writeHead(200, { "content-type": "application/json" }); res.write("{"); entered.resolve(); });
  const source = await f.source(); const unit = f.make(); const controller = new AbortController();
  const ready = await unit.client.prepareCancelTask({ ...unit.input, ...source, signal: controller.signal });
  const pending = ready.execute(); await entered.promise; controller.abort(); const result = await pending; await closed.promise;
  assert.equal(ready.execute(), pending); assert.ok(result.result.kind === "unknown"); assert.equal(result.result.failure.reason, "aborted");
  assert.deepEqual(result.observation.lastConfirmation, source.previousConfirmation); assert.equal(f.requests.length, 1);
});
