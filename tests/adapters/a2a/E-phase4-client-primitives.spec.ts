import assert from "node:assert/strict";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import test, { type TestContext } from "node:test";
import { A2AClientAdapter, type FrozenBinding, type LocalIdentity, type TaskState } from "../../../src/adapters/a2a/A2AClientAdapter.js";

function gate() { let resolve!: () => void; const promise = new Promise<void>(done => { resolve = done; }); return { promise, resolve }; }
const call: LocalIdentity = { projectKey: "/project", sessionId: "s", turnId: "turn", operationId: "query" };
const originSend: LocalIdentity = { ...call, turnId: "old-turn", operationId: "send" };
const input = () => ({ call, operationDeadline: new Date(Date.now() + 5000).toISOString() });
const states: TaskState[] = ["TASK_STATE_SUBMITTED", "TASK_STATE_WORKING", "TASK_STATE_COMPLETED", "TASK_STATE_FAILED",
  "TASK_STATE_CANCELED", "TASK_STATE_INPUT_REQUIRED", "TASK_STATE_REJECTED", "TASK_STATE_AUTH_REQUIRED"];
function binding(base: string): FrozenBinding { return { bindingId: "host", generation: 1, projectKey: call.projectKey,
  sessionId: call.sessionId, endpoint: `${base}/rpc`, cardUrl: `${base}/.well-known/agent-card.json`, protocolVersion: "1.0", protocolBinding: "JSONRPC" }; }
function target(b: FrozenBinding) { return { originSend, binding: b, remote: { taskId: "task", contextId: "context" } }; }
function card(b: FrozenBinding) { return { name: "peer", description: "controlled peer", version: "1", capabilities: {}, skills: [],
  defaultInputModes: ["text/plain"], defaultOutputModes: ["text/plain"],
  supportedInterfaces: [{ url: b.endpoint, protocolBinding: "JSONRPC", protocolVersion: "1.0" }] }; }
async function peer(t: TestContext, handle: (request: IncomingMessage, response: ServerResponse, value: any) => void) {
  const requests: { url: string; method: string; body: any; headers: IncomingMessage["headers"] }[] = [];
  const server = createServer(async (request, response) => {
    let body = ""; for await (const chunk of request) body += chunk;
    const value = body ? JSON.parse(body) : undefined;
    requests.push({ url: request.url!, method: request.method!, body: value, headers: request.headers }); handle(request, response, value);
  });
  await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
  t.after(() => new Promise<void>((resolve, reject) => { server.closeAllConnections(); server.close(cause => cause ? reject(cause) : resolve()); }));
  const address = server.address(); assert.ok(address && typeof address !== "string");
  return { base: `http://127.0.0.1:${address.port}`, requests };
}
function respond(response: ServerResponse, value: unknown, status = 200) { response.writeHead(status, { "content-type": "application/json" }); response.end(JSON.stringify(value)); }
function adapter(t: TestContext, b: FrozenBinding, options: Partial<ConstructorParameters<typeof A2AClientAdapter>[0]> = {}) {
  const client = new A2AClientAdapter({ binding: b, scope: { call, operations: ["card", "query"] }, credentials: { kind: "anonymous" }, ...options });
  t.after(() => client.dispose()); return client;
}

test("host construction is IO-free, copies binding/scope/credentials and rejects invalid profiles", async t => {
  const p = await peer(t, (_request, response) => respond(response, {})); const b = binding(p.base);
  const scope = { call: { ...call }, operations: ["card", "query"] as ("card" | "query")[] };
  let fetches = 0; const headers = { Authorization: "host-secret" };
  const client = adapter(t, b, { scope, credentials: { kind: "headers", headers }, fetchImpl: async (_url, init) => {
    fetches++; assert.equal(new Headers(init?.headers).get("authorization"), "host-secret"); return Response.json(card(binding(p.base)));
  } });
  assert.equal(fetches, 0); (b as any).endpoint = "http://127.0.0.1:1/changed"; scope.call.operationId = "changed"; headers.Authorization = "changed";
  assert.equal((await client.readCard(input())).result.kind, "available"); assert.equal(fetches, 1);
  for (const change of [{ protocolVersion: "0.3" }, { protocolBinding: "HTTP+JSON" }, { endpoint: "http://example.com/rpc" }, { cardUrl: "https://other.test/card" }, { generation: -1 }]) {
    assert.throws(() => new A2AClientAdapter({ binding: { ...binding(p.base), ...change } as FrozenBinding,
      scope: { call, operations: ["query"] }, credentials: { kind: "anonymous" } }));
  }
});

test("card GET stays at the host URL and rejects interface replacement, versions, tenant and required extensions", async t => {
  let value: any; const p = await peer(t, (_request, response) => respond(response, value)); const b = binding(p.base); const client = adapter(t, b);
  value = card(b); assert.equal((await client.readCard(input())).result.kind, "available");
  for (const change of [{ url: `${p.base}/other` }, { protocolVersion: "0.3" }, { tenant: "remote-tenant" }]) {
    value = card(b); Object.assign(value.supportedInterfaces[0], change);
    assert.equal((await client.readCard(input())).result.kind, "unavailable");
  }
  value = { ...card(b), capabilities: { extensions: [{ uri: "unknown", required: true }] } };
  assert.equal((await client.readCard(input())).result.kind, "unavailable");
  assert.ok(p.requests.every(item => item.method === "GET" && item.url === "/.well-known/agent-card.json" && item.headers["a2a-version"] === "1.0"));
});

test("v1 GetTask wire preserves identities, classifies all eight states and returns immutable snapshots", async t => {
  let state: string = states[0]; const p = await peer(t, (_request, response, request) => respond(response,
    { jsonrpc: "2.0", id: request.id, result: { id: "task", contextId: "context", status: { state }, metadata: { nested: { value: 1 } } } }));
  const b = binding(p.base); const client = adapter(t, b); const original = target(b); Object.freeze(original);
  for (state of states) {
    const result = await client.query({ ...input(), target: original });
    assert.equal(result.result.kind, ["TASK_STATE_COMPLETED", "TASK_STATE_FAILED", "TASK_STATE_CANCELED", "TASK_STATE_REJECTED"].includes(state) ? "terminal" : "nonterminal");
    assert.equal(result.observation.lastConfirmation?.state, state); assert.deepEqual(result.observation.target.originSend, originSend);
    assert.deepEqual(result.call, call); assert.equal(result.localRelease.kind, "released");
    assert.ok(Object.isFrozen(result)); assert.ok(Object.isFrozen(result.observation.target.binding));
  }
  assert.equal(p.requests.length, 8);
  assert.ok(p.requests.every(item => item.body.method === "GetTask" && item.body.jsonrpc === "2.0"
    && typeof item.body.id === "string" && JSON.stringify(item.body.params) === JSON.stringify({ id: "task", historyLength: 0 })
    && item.headers["content-type"] === "application/json" && item.headers["a2a-version"] === "1.0"));
});

test("scope, retired binding and unknown task reject with zero network and no send fallback", async t => {
  const p = await peer(t, (_request, response) => respond(response, {})); const b = binding(p.base); const client = adapter(t, b);
  for (const change of [{ call: { ...call, operationId: "other" } },
    { target: { ...target(b), binding: { ...b, generation: 0 } } },
    { target: { ...target(b), originSend: { ...originSend, sessionId: "other" } } },
    { target: { ...target(b), remote: { taskId: "" } } }]) {
    assert.equal((await client.query({ ...input(), target: target(b), ...change })).result.kind, "unknown");
  }
  const scoped = adapter(t, b, { scope: { call, operations: ["card"] } });
  assert.equal((await scoped.query({ ...input(), target: target(b) })).result.kind, "unknown");
  assert.equal(p.requests.length, 0);
  for (const key of ["projectKey", "sessionId", "turnId", "operationId"] as const) {
    assert.equal((await client.query({ ...input(), call: { ...call, [key]: "different" }, target: target(b) })).result.kind, "unknown");
  }
  for (const key of ["bindingId", "generation", "projectKey", "sessionId", "endpoint", "cardUrl", "protocolVersion", "protocolBinding"] as const) {
    const changed = { ...b, [key]: key === "generation" ? 2 : "different" } as FrozenBinding;
    assert.equal((await client.query({ ...input(), target: { ...target(b), binding: changed } })).result.kind, "unknown");
  }
  await client.query({ ...input(), operationDeadline: "not-ISO", target: target(b) });
  await client.query({ ...input(), operationDeadline: new Date(0).toISOString(), target: target(b) });
  assert.equal(p.requests.length, 0);
});

test("bad envelopes, mismatched identities, unknown states and RPC errors preserve the old confirmation without retry", async t => {
  let make: (id: string) => unknown = () => ({});
  const p = await peer(t, (_request, response, request) => respond(response, make(request.id))); const b = binding(p.base); const client = adapter(t, b);
  const previous = { remote: target(b).remote, state: "TASK_STATE_WORKING" as const, source: "task_query" as const, observedAt: new Date().toISOString() };
  for (const result of [null, { id: "other", contextId: "context", status: { state: states[0] } },
    { id: "task", contextId: "other", status: { state: states[0] } },
    { id: "task", contextId: "context", status: { state: "TASK_STATE_UNSPECIFIED" } }]) {
    make = id => ({ jsonrpc: "2.0", id, result });
    const outcome = await client.query({ ...input(), target: target(b), previousConfirmation: previous });
    assert.equal(outcome.result.kind, "unknown"); assert.deepEqual(outcome.observation.lastConfirmation, previous);
  }
  for (const build of [(id: string) => ({ jsonrpc: "2.0", id: `${id}-wrong`, result: {} }),
    (id: string) => ({ jsonrpc: "2.0", id, result: {}, error: { code: -1, message: "bad" } }),
    (id: string) => ({ jsonrpc: "2.0", id, error: { code: -32601, message: "missing" } })]) {
    make = build; assert.equal((await client.query({ ...input(), target: target(b) })).result.kind, "unknown");
  }
  assert.equal(p.requests.length, 7); assert.ok(p.requests.every(item => item.body.method === "GetTask"));
});

test("HTTP auth and real task AUTH_REQUIRED stay separate; redirects never contact another endpoint", async t => {
  const other = await peer(t, (_request, response) => respond(response, {})); let status = 401;
  const p = await peer(t, (_request, response) => {
    if (status === 302) { response.writeHead(302, { location: `${other.base}/takeover` }); response.end(); }
    else respond(response, { token: "not-a-credential" }, status);
  }); const b = binding(p.base); const client = adapter(t, b);
  for (status of [401, 403, 302]) {
    const outcome = await client.query({ ...input(), target: target(b) });
    assert.equal(outcome.result.kind, "unknown"); assert.equal(outcome.observation.lastConfirmation, undefined);
    if (outcome.result.kind === "unknown") assert.equal(outcome.result.failure.reason, status === 302 ? "http" : "auth_required");
  }
  assert.equal(p.requests.length, 3); assert.equal(other.requests.length, 0);
});

test("deadline covers held headers and body, pre-abort is zero IO, and dispose settles actual requests", async t => {
  for (const body of [false, true]) {
    const entered = gate(); const closed = gate();
    const p = await peer(t, (_request, response) => { response.once("close", closed.resolve);
      if (body) { response.writeHead(200, { "content-type": "application/json" }); response.write('{"jsonrpc":'); }
      entered.resolve();
    }); const b = binding(p.base); const client = adapter(t, b);
    const running = client.query({ ...input(), operationDeadline: new Date(Date.now() + 120).toISOString(), target: target(b) });
    await entered.promise; const outcome = await running; await closed.promise;
    assert.equal(outcome.result.kind, "unknown"); if (outcome.result.kind === "unknown") assert.equal(outcome.result.failure.reason, "deadline");
    assert.equal(outcome.localRelease.kind, "released");
    const cancelled = new AbortController(); cancelled.abort();
    await client.query({ ...input(), target: target(b), signal: cancelled.signal }); assert.equal(p.requests.length, 1);
    const second = client.query({ ...input(), target: target(b) }); await new Promise<void>(resolve => setImmediate(resolve));
    const stopping = client.dispose(); assert.equal(client.dispose(), stopping); await stopping;
    assert.equal((await second).result.kind, "unknown");
    const count = p.requests.length; await client.query({ ...input(), target: target(b) }); assert.equal(p.requests.length, count);
  }
});

test("body byte and in-flight limits bound work, and separate instances do not share task state", async t => {
  const entered = gate(); let count = 0;
  const p = await peer(t, (_request, response) => { if (++count === 8) entered.resolve(); response.writeHead(200, { "content-type": "application/json" }); response.write(" "); });
  const b = binding(p.base); const client = adapter(t, b); const runs = Array.from({ length: 8 }, () => client.query({ ...input(), target: target(b) }));
  await entered.promise;
  const ninth = await client.query({ ...input(), target: target(b) }); assert.equal(ninth.result.kind, "unknown");
  if (ninth.result.kind === "unknown") assert.equal(ninth.result.failure.reason, "capacity");
  assert.equal(p.requests.length, 8); await client.dispose(); await Promise.all(runs);
  const huge = await peer(t, (_request, response) => { response.writeHead(200, { "content-type": "application/json" }); response.end("x".repeat(1024 * 1024 + 1)); });
  const independent = adapter(t, binding(huge.base)); const result = await independent.query({ ...input(), target: target(binding(huge.base)) });
  assert.equal(result.result.kind, "unknown"); if (result.result.kind === "unknown") assert.equal(result.result.failure.reason, "capacity");
  assert.equal(huge.requests.length, 1);
});

test("release failures remain separate and fetch exception credentials never enter outcomes", async t => {
  const b = binding("http://127.0.0.1:1");
  const broken = adapter(t, b, { credentials: { kind: "headers", headers: { Authorization: "credential-secret" } },
    fetchImpl: async () => { throw new Error("credential-secret"); } });
  const outcome = await broken.query({ ...input(), target: target(b) }); assert.ok(!JSON.stringify(outcome).includes("credential-secret"));
  for (const reason of [new Error("private cleanup text"), undefined]) {
    const client = adapter(t, b, { fetchImpl: async () => new Response(new ReadableStream({ start(controller) { controller.enqueue(new TextEncoder().encode("bad")); },
      cancel() { return Promise.reject(reason); } }), { status: 500, headers: { "content-type": "application/json" } }) });
    const failed = await client.query({ ...input(), target: target(b) }); assert.equal(failed.result.kind, "unknown");
    assert.equal(failed.localRelease.kind, "unknown"); assert.ok(!JSON.stringify(failed).includes("private cleanup text"));
  }
});

test("deadline is captured before deferred IO and explicit abort/dispose await a held body cancellation", async t => {
  const b = binding("http://127.0.0.1:1"); const entered = gate(); const release = gate();
  let aborted = false;
  const client = adapter(t, b, { fetchImpl: async (_url, init) => {
    init!.signal!.addEventListener("abort", () => { aborted = true; });
    return new Response(new ReadableStream({ start() { entered.resolve(); }, async cancel() { await release.promise; } }),
      { status: 500, headers: { "content-type": "application/json" } });
  } });
  const controller = new AbortController();
  const running = client.query({ ...input(), target: target(b), signal: controller.signal });
  await entered.promise;
  await new Promise<void>(resolve => setImmediate(resolve));
  const stopping = client.dispose(); assert.equal(client.dispose(), stopping); assert.equal(aborted, true);
  let done = false; void stopping.then(() => { done = true; });
  await new Promise<void>(resolve => setImmediate(resolve)); assert.equal(done, false);
  release.resolve();
  await running; await stopping; assert.equal(done, true);
});

test("mutable input cannot extend the admitted deadline or replace its original abort signal", async t => {
  const entered = gate(); const p = await peer(t, (_request, response) => {
    response.writeHead(200, { "content-type": "application/json" }); response.write(" "); entered.resolve();
  }); const b = binding(p.base); const client = adapter(t, b);
  const deadline = { ...input(), target: target(b), operationDeadline: new Date(Date.now() + 100).toISOString() };
  const running = client.query(deadline); deadline.operationDeadline = new Date(Date.now() + 60000).toISOString();
  await entered.promise; const outcome = await running;
  assert.equal(outcome.result.kind, "unknown"); if (outcome.result.kind === "unknown") assert.equal(outcome.result.failure.reason, "deadline");
  const original = new AbortController(); const replaced = new AbortController();
  const request = { ...input(), target: target(b), signal: original.signal };
  const next = client.query(request); request.signal = replaced.signal; original.abort();
  const aborted = await next; assert.equal(aborted.result.kind, "unknown");
  if (aborted.result.kind === "unknown") assert.equal(aborted.result.failure.reason, "aborted");
});

test("deadline passing between admission and IO remains deadline with zero fetch", async t => {
  let fetches = 0; const b = binding("http://127.0.0.1:1"); const client = adapter(t, b,
    { fetchImpl: async () => { fetches++; return Response.json({}); } });
  const now = Date.now; let current = now(); Date.now = () => current;
  try {
    const running = client.query({ ...input(), target: target(b), operationDeadline: new Date(current + 10).toISOString() });
    current += 20; const result = await running; assert.equal(result.result.kind, "unknown");
    if (result.result.kind === "unknown") assert.equal(result.result.failure.reason, "deadline");
    assert.equal(fetches, 0);
  } finally { Date.now = now; }
});

test("caller abort closes its actual HTTP body while another instance remains usable", async t => {
  const entered = gate(); const closed = gate(); let held: ServerResponse | undefined;
  const p = await peer(t, (request, response, value) => {
    if (request.headers["x-connection"] === "first") {
      held = response; response.once("close", closed.resolve);
      response.writeHead(200, { "content-type": "application/json" }); response.write(" "); entered.resolve();
    } else respond(response, { jsonrpc: "2.0", id: value.id,
      result: { id: "task", contextId: "context", status: { state: "TASK_STATE_WORKING" } } });
  }); const b = binding(p.base);
  const first = adapter(t, b, { credentials: { kind: "headers", headers: { "x-connection": "first" } } });
  const second = adapter(t, { ...b, bindingId: "second" }); const controller = new AbortController();
  const running = first.query({ ...input(), target: target(b), signal: controller.signal }); await entered.promise;
  controller.abort(); const cancelled = await running; await closed.promise; assert.ok(held?.destroyed);
  assert.equal(cancelled.result.kind, "unknown"); if (cancelled.result.kind === "unknown") assert.equal(cancelled.result.failure.reason, "aborted");
  await first.dispose();
  const result = await second.query({ ...input(), target: target({ ...b, bindingId: "second" }) });
  assert.equal(result.result.kind, "nonterminal"); assert.equal(p.requests.length, 2);
});

test("malformed, declared oversized and deeply nested bodies return bounded protocol outcomes", async t => {
  let mode = "invalid";
  const p = await peer(t, (_request, response) => {
    response.writeHead(200, { "content-type": "application/json", ...(mode === "declared" ? { "content-length": "1048577" } : {}) });
    response.end(mode === "deep" ? `${'['.repeat(130)}0${']'.repeat(130)}` : "{bad}");
  }); const b = binding(p.base); const client = adapter(t, b);
  for (mode of ["invalid", "declared", "deep"]) {
    const outcome = await client.query({ ...input(), target: target(b) }); assert.equal(outcome.result.kind, "unknown");
    if (outcome.result.kind === "unknown") assert.equal(outcome.result.failure.reason, mode === "invalid" ? "protocol" : "capacity");
    assert.equal(outcome.localRelease.kind, "released");
  }
  assert.equal(p.requests.length, 3);
});
