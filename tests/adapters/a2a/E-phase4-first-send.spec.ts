import assert from "node:assert/strict";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test, { type TestContext } from "node:test";
import { A2AClientAdapter, type FirstSendRequest, type FrozenBinding, type LocalIdentity, type TaskState } from "../../../src/adapters/a2a/A2AClientAdapter.js";
import { readA2ASendFacts } from "../../../src/session/events/A2AObservation.js";
import { createAgentProjectSessionStorage, readAgentProjectSessionPersistence } from "../../../src/session/storage/ProjectSessionStorage.js";

function gate() { let resolve!: () => void; const promise = new Promise<void>(done => { resolve = done; }); return { promise, resolve }; }
function request(messageId = "message-1"): FirstSendRequest {
  return { message: { messageId, role: "ROLE_USER", parts: [{ text: "hello" }] },
    configuration: { acceptedOutputModes: ["text/plain"], historyLength: 0, returnImmediately: true } };
}
function respond(response: ServerResponse, id: string, result: unknown) {
  response.writeHead(200, { "content-type": "application/json" }); response.end(JSON.stringify({ jsonrpc: "2.0", id, result }));
}
function task(state: TaskState = "TASK_STATE_COMPLETED") { return { task: { id: "remote-task", contextId: "remote-context", status: { state } } }; }
async function fixture(t: TestContext, handle: (req: IncomingMessage, res: ServerResponse, body: any) => void = (_req, res, body) => respond(res, body.id, task())) {
  const directory = await mkdtemp(join(tmpdir(), "e-a2a-send-"));
  const options = { projectRoot: join(directory, "project"), pilotHome: join(directory, "home"), sessionId: "session" };
  const storage = createAgentProjectSessionStorage(options);
  const requests: { body: any; headers: IncomingMessage["headers"]; url: string }[] = [];
  const server = createServer(async (req, res) => {
    let text = ""; for await (const chunk of req) text += chunk;
    const body = JSON.parse(text); requests.push({ body, headers: req.headers, url: req.url! }); handle(req, res, body);
  });
  await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
  t.after(async () => { server.closeAllConnections(); await new Promise<void>(resolve => server.close(() => resolve())); await storage.dispose(); await rm(directory, { recursive: true, force: true }); });
  const address = server.address(); assert.ok(address && typeof address !== "string");
  const base = `http://127.0.0.1:${address.port}`;
  const binding: FrozenBinding = { bindingId: "host", generation: 1, projectKey: options.projectRoot, sessionId: options.sessionId,
    endpoint: `${base}/rpc`, cardUrl: `${base}/card`, protocolVersion: "1.0", protocolBinding: "JSONRPC" };
  const make = (operationId = "send-1", overrides: Partial<ConstructorParameters<typeof A2AClientAdapter>[0]> = {}) => {
    const call: LocalIdentity = { projectKey: options.projectRoot, sessionId: options.sessionId, turnId: "turn", operationId };
    const client = new A2AClientAdapter({ binding, scope: { call, operations: ["send"] }, credentials: { kind: "anonymous" }, ...overrides });
    t.after(() => client.dispose());
    return { client, call, input: { call, writer: storage.transcript, request: request(operationId), operationDeadline: new Date(Date.now() + 5000).toISOString() } };
  };
  return { storage, options, binding, make, requests };
}

test("native admission, one shared execution and cold facts preserve exactly one local SendMessage attempt", async t => {
  const entered = gate(); const release = gate();
  const f = await fixture(t, (_req, res, body) => { entered.resolve(); void release.promise.then(() => respond(res, body.id, task())); });
  const { client, input } = f.make();
  const preparations = await Promise.allSettled([client.prepareFirstSend(input), client.prepareFirstSend(input)]);
  assert.equal(preparations.filter(result => result.status === "fulfilled").length, 1);
  const ready = preparations.find(result => result.status === "fulfilled"); assert.ok(ready?.status === "fulfilled");
  assert.equal(f.requests.length, 0);
  const first = ready.value.execute(); assert.equal(ready.value.execute(), first);
  await entered.promise; assert.equal(ready.value.execute(), first); release.resolve();
  const result = await first;
  assert.equal(result.result.kind, "terminal"); assert.equal(result.dispatch, "attempted"); assert.equal(result.localRelease.kind, "released");
  assert.equal(result.observation.current.kind, "task"); assert.equal(result.observationPersistence.kind, "confirmed");
  assert.equal(f.requests.length, 1); assert.equal(f.requests[0].url, "/rpc");
  assert.deepEqual(f.requests[0].body.params, input.request); assert.equal(f.requests[0].body.method, "SendMessage");
  assert.equal(f.requests[0].headers["a2a-version"], "1.0"); assert.equal(f.requests[0].headers["content-type"], "application/json");
  assert.equal(ready.value.execute(), first); await assert.rejects(client.prepareFirstSend(input));
  await f.storage.dispose(); const before = await readFile(f.storage.transcriptPath, "utf8");
  const fresh = await readAgentProjectSessionPersistence(f.options);
  assert.equal(fresh.entries.length, 2);
  assert.ok(result.observationPersistence.kind === "confirmed");
  const facts = readA2ASendFacts(fresh.entries, { binding: f.binding, admission: ready.value.admission.fact, observation: result.observationPersistence.fact });
  assert.equal(facts.provenance, "local_send_observation"); assert.deepEqual(facts.observation, result.observation);
  assert.equal("execute" in facts, false); assert.equal(await readFile(f.storage.transcriptPath, "utf8"), before);
});

test("all eight task states and direct agent messages keep send_response identities without inventing a task", async t => {
  let payload: unknown;
  const f = await fixture(t, (_req, res, body) => respond(res, body.id, payload));
  const states: TaskState[] = ["TASK_STATE_SUBMITTED", "TASK_STATE_WORKING", "TASK_STATE_COMPLETED", "TASK_STATE_FAILED", "TASK_STATE_CANCELED", "TASK_STATE_INPUT_REQUIRED", "TASK_STATE_REJECTED", "TASK_STATE_AUTH_REQUIRED"];
  for (const state of states) {
    payload = task(state); const unit = f.make(state); const result = await (await unit.client.prepareFirstSend(unit.input)).execute();
    assert.equal(result.result.kind, ["TASK_STATE_COMPLETED", "TASK_STATE_FAILED", "TASK_STATE_CANCELED", "TASK_STATE_REJECTED"].includes(state) ? "terminal" : "nonterminal");
    assert.ok(result.observation.current.kind === "task"); assert.equal(result.observation.current.state, state);
    assert.equal(result.observation.current.source, "send_response"); assert.equal(result.observationPersistence.kind, "confirmed");
    assert.ok(Object.isFrozen(result.observation.binding));
  }
  payload = { message: { messageId: "agent-message", contextId: "agent-context", role: "ROLE_AGENT", parts: [{ text: "reply" }, { url: "https://reference.invalid/object" }] } };
  const unit = f.make("direct"); const result = await (await unit.client.prepareFirstSend(unit.input)).execute();
  assert.equal(result.result.kind, "message"); assert.ok(result.observation.current.kind === "message");
  assert.deepEqual(result.observation.current.remote, { messageId: "agent-message", contextId: "agent-context" });
  assert.equal("taskId" in result.observation.current.remote, false); assert.equal(f.requests.length, 9);
});

test("malformed task-message envelopes and HTTP auth become unknown without fallback, redirect or retry", async t => {
  let mode = 0;
  const f = await fixture(t, (_req, res, body) => {
    if (mode === 0) { res.writeHead(401, { "content-type": "application/json" }); res.end("{}"); }
    else if (mode === 1) { res.writeHead(302, { location: "/redirect" }); res.end(); }
    else if (mode === 2) respond(res, body.id, { ...task(), message: { messageId: "other" } });
    else if (mode === 3) respond(res, body.id, { task: { id: "task", status: { state: "TASK_STATE_UNSPECIFIED" } } });
    else if (mode === 4) respond(res, body.id, { message: { messageId: "m", role: "ROLE_AGENT", parts: [{ text: "no context" }] } });
    else if (mode === 5) respond(res, body.id, { message: { messageId: "m", contextId: "c", taskId: "t", role: "ROLE_AGENT", parts: [{ text: "not direct" }] } });
    else if (mode === 6) respond(res, "wrong-rpc-id", task());
    else respond(res, body.id, { message: { messageId: "m", contextId: "c", role: "ROLE_AGENT", parts: [{ raw: "AA==" }] } });
  });
  for (; mode < 8; mode++) {
    const unit = f.make(`bad-${mode}`); const result = await (await unit.client.prepareFirstSend(unit.input)).execute();
    assert.ok(result.result.kind === "unknown"); assert.equal(result.observation.current.kind, "unknown");
    assert.equal(result.result.failure.reason, mode === 0 ? "auth_required" : mode === 1 ? "http" : "protocol");
    assert.equal(result.dispatch, "attempted"); assert.equal(result.observationPersistence.kind, "confirmed");
  }
  assert.equal(f.requests.length, 8); assert.ok(f.requests.every(item => item.url === "/rpc" && item.body.method === "SendMessage"));
});

test("admission gate and lost acknowledgement never grant a live send or allow later reconstruction", async t => {
  const f = await fixture(t); const unit = f.make(); const entered = gate(); const release = gate();
  const writer = f.storage.transcript; const original = writer.recordSessionEvent.bind(writer);
  writer.recordSessionEvent = async (...args) => { entered.resolve(); await release.promise; await original(...args); throw new Error("admission ack lost"); };
  const preparing = unit.client.prepareFirstSend(unit.input); await entered.promise;
  assert.equal(f.requests.length, 0); release.resolve(); await assert.rejects(preparing);
  writer.recordSessionEvent = original; await assert.rejects(unit.client.prepareFirstSend(unit.input));
  const another = f.make(); await assert.rejects(another.client.prepareFirstSend(another.input));
  assert.equal(f.requests.length, 0); assert.equal((await readAgentProjectSessionPersistence(f.options)).entries.length, 1);
});

test("prepare captures request, identity, deadline and original signal before its first await", async t => {
  const f = await fixture(t); const unit = f.make(); const entered = gate(); const release = gate();
  const original = f.storage.transcript.recordSessionEvent.bind(f.storage.transcript);
  f.storage.transcript.recordSessionEvent = async (...args) => { entered.resolve(); await release.promise; return original(...args); };
  const controller = new AbortController(); const input = { ...unit.input, call: { ...unit.call }, request: structuredClone(unit.input.request), signal: controller.signal };
  const preparing = unit.client.prepareFirstSend(input); await entered.promise;
  (input.request.message.parts[0] as { text: string }).text = "changed"; input.call.operationId = "changed";
  input.operationDeadline = new Date(0).toISOString(); input.signal = AbortSignal.abort();
  release.resolve(); const ready = await preparing; const result = await ready.execute();
  assert.equal(result.dispatch, "attempted"); assert.deepEqual(f.requests[0].body.params, unit.input.request);
  assert.equal(result.call.operationId, unit.call.operationId);
  const second = f.make("original-signal"); const aborter = new AbortController();
  const secondInput = { ...second.input, signal: aborter.signal }; const secondReady = await second.client.prepareFirstSend(secondInput);
  secondInput.signal = new AbortController().signal; aborter.abort();
  const blocked = await secondReady.execute(); assert.equal(blocked.dispatch, "not_sent");
  assert.ok(blocked.result.kind === "unknown"); assert.equal(blocked.result.failure.reason, "aborted"); assert.equal(f.requests.length, 1);
});

test("send scope, malformed input and post-admission expiry or dispose prevent HTTP", async t => {
  const f = await fixture(t); const missing = f.make("missing", { scope: { call: { projectKey: f.binding.projectKey, sessionId: "session", turnId: "turn", operationId: "missing" }, operations: ["query"] } });
  await assert.rejects(missing.client.prepareFirstSend(missing.input));
  const invalid = f.make("invalid");
  for (const payload of [ { ...request(), tenant: "other" }, { ...request(), message: { ...request().message, taskId: "old" } },
    { ...request(), message: { ...request().message, parts: [{ url: "https://example.test" }] } },
    { ...request(), message: { ...request().message, parts: [{ text: "x".repeat(1024 * 1024) }] } } ]) {
    await assert.rejects(invalid.client.prepareFirstSend({ ...invalid.input, request: payload as FirstSendRequest }));
  }
  const expired = f.make("expired"); const expiry = { ...expired.input, operationDeadline: new Date(Date.now() + 100).toISOString() };
  const ready = await expired.client.prepareFirstSend(expiry); expiry.operationDeadline = new Date(Date.now() + 60000).toISOString();
  await new Promise(resolve => setTimeout(resolve, 120)); const result = await ready.execute();
  assert.equal(result.dispatch, "not_sent"); assert.ok(result.result.kind === "unknown"); assert.equal(result.result.failure.reason, "deadline");
  const closed = f.make("closed"); const closeReady = await closed.client.prepareFirstSend(closed.input); await closed.client.dispose();
  assert.equal((await closeReady.execute()).dispatch, "not_sent"); assert.equal(f.requests.length, 0);
});

test("effect followed by lost response or observation ack failure keeps the original result and never resends", async t => {
  let loseResponse = true;
  const f = await fixture(t, (req, res, body) => { if (loseResponse) req.socket.destroy(); else respond(res, body.id, task()); });
  const lost = f.make("lost-response"); const ready = await lost.client.prepareFirstSend(lost.input);
  const running = ready.execute(); const result = await running; assert.equal(ready.execute(), running);
  assert.equal(result.dispatch, "attempted"); assert.equal(result.result.kind, "unknown"); assert.equal(result.observationPersistence.kind, "confirmed");
  await assert.rejects(lost.client.prepareFirstSend(lost.input)); assert.equal(f.requests.length, 1);
  loseResponse = false; const unit = f.make("lost-observed-ack"); const live = await unit.client.prepareFirstSend(unit.input);
  const original = f.storage.transcript.recordSessionEvent.bind(f.storage.transcript); let observations = 0;
  f.storage.transcript.recordSessionEvent = async (...args) => { observations++; await original(...args); throw new Error("observed ack lost"); };
  const first = live.execute(); const sent = await first; assert.equal(live.execute(), first);
  assert.equal(sent.result.kind, "terminal"); assert.equal(sent.observation.current.kind, "task");
  assert.deepEqual(sent.observationPersistence, { kind: "unknown", reason: "append_unconfirmed" });
  assert.equal(observations, 1); assert.equal(f.requests.length, 2);
  const fresh = await readAgentProjectSessionPersistence(f.options);
  assert.equal(fresh.entries.filter(entry => entry.type === "a2a_call_observed").length, 2);
});

test("synchronous fetch reentry sees the same execution Promise and active dispose waits real body release", async t => {
  const f = await fixture(t); let execute!: () => ReturnType<Awaited<ReturnType<A2AClientAdapter["prepareFirstSend"]>>["execute"]>;
  let first!: ReturnType<typeof execute>; let fetches = 0;
  const unit = f.make("reentry", { fetchImpl: async (_url, init) => {
    fetches++; assert.equal(execute(), first); const body = JSON.parse(init!.body as string);
    return Response.json({ jsonrpc: "2.0", id: body.id, result: task() });
  } });
  execute = (await unit.client.prepareFirstSend(unit.input)).execute; first = execute(); await first; assert.equal(fetches, 1);
  const entered = gate(); const closed = gate();
  const native = await fixture(t, (_req, res) => { res.on("close", closed.resolve); res.writeHead(200, { "content-type": "application/json" }); res.write("{"); entered.resolve(); });
  const active = native.make("active"); const ready = await active.client.prepareFirstSend(active.input); const work = ready.execute(); await entered.promise;
  const disposing = active.client.dispose(); assert.equal(active.client.dispose(), disposing); await disposing; await closed.promise;
  assert.equal((await work).dispatch, "attempted"); assert.equal((await work).result.kind, "unknown"); assert.equal(native.requests.length, 1);
});

test("the shared execution waits observation persistence while dispose remains local IO only", async t => {
  const f = await fixture(t); const unit = f.make(); const ready = await unit.client.prepareFirstSend(unit.input);
  const entered = gate(); const release = gate(); const original = f.storage.transcript.recordSessionEvent.bind(f.storage.transcript);
  f.storage.transcript.recordSessionEvent = async (...args) => { entered.resolve(); await release.promise; return original(...args); };
  const execution = ready.execute(); let settled = false; void execution.then(() => { settled = true; });
  await entered.promise; assert.equal(ready.execute(), execution); assert.equal(settled, false);
  await unit.client.dispose(); assert.equal(settled, false); assert.equal(f.requests.length, 1);
  release.resolve(); assert.equal((await execution).observationPersistence.kind, "confirmed");
});
