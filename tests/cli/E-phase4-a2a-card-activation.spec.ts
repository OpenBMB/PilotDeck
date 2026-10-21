import assert from "node:assert/strict";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import test, { type TestContext } from "node:test";
import { A2AClientAdapter, type CardOutcome, type FrozenBinding, type LocalIdentity } from "../../src/adapters/a2a/A2AClientAdapter.js";
import { verifySessionA2AActivation, type A2AHostSelection } from "../../src/cli/SessionA2AOperation.js";

const call: LocalIdentity = { projectKey: "/project", sessionId: "session", turnId: "a2a-activation:generation", operationId: "activation" };
const request = (signal?: AbortSignal, timeout = 5000) => ({ call, operationDeadline: new Date(Date.now() + timeout).toISOString(), signal });
function binding(base: string): FrozenBinding {
  return { bindingId: "host", generation: 1, projectKey: call.projectKey, sessionId: call.sessionId,
    endpoint: `${base}/rpc`, cardUrl: `${base}/card`, protocolVersion: "1.0", protocolBinding: "JSONRPC" };
}
function card(b: FrozenBinding) {
  return { name: "peer", description: "controlled peer", version: "1", capabilities: {}, skills: [] as unknown[],
    defaultInputModes: ["text/plain"], defaultOutputModes: ["text/plain"],
    supportedInterfaces: [{ url: b.endpoint, protocolBinding: "JSONRPC", protocolVersion: "1.0" }] };
}
async function peer(t: TestContext, handle: (req: IncomingMessage, res: ServerResponse) => void) {
  const requests: { method: string; url: string }[] = [];
  const server = createServer((req, res) => { requests.push({ method: req.method!, url: req.url! }); handle(req, res); });
  await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
  t.after(() => new Promise<void>((resolve, reject) => {
    server.closeAllConnections(); server.close(cause => cause ? reject(cause) : resolve());
  }));
  const address = server.address(); assert.ok(address && typeof address !== "string");
  return { binding: binding(`http://127.0.0.1:${address.port}`), requests };
}
function respond(res: ServerResponse, value: unknown, status = 200) {
  res.writeHead(status, { "content-type": "application/json" }); res.end(JSON.stringify(value));
}
function client(t: TestContext, b: FrozenBinding) {
  const value = new A2AClientAdapter({ binding: b, scope: { call, operations: ["card"] }, credentials: { kind: "anonymous" } });
  t.after(() => value.dispose()); return value;
}
const operations: A2AHostSelection["operations"] = ["send", "query", "cancel", "followup"];

test("activation uses one fixed card GET and accepts absent optional capabilities without granting business scope", async t => {
  const p = await peer(t, (_req, res) => respond(res, card(p.binding))); const c = client(t, p.binding);
  const result = await verifySessionA2AActivation({ client: c, binding: p.binding, operations, call: request() });
  assert.deepEqual(result.binding, p.binding); assert.ok(Object.isFrozen(result.card));
  assert.deepEqual(p.requests, [{ method: "GET", url: "/card" }]);
  const denied = await c.query({ ...request(), target: { originSend: call, binding: p.binding, remote: { taskId: "task" } } });
  assert.equal(denied.result.kind, "unknown"); assert.equal(p.requests.length, 1);
  await c.dispose();
});

test("missing cards, incompatible interfaces and required extensions reject with zero business POST", async t => {
  let value: unknown; let status = 200;
  const p = await peer(t, (_req, res) => respond(res, value, status)); const c = client(t, p.binding);
  for (const kind of ["missing", "endpoint", "version", "extension"] as const) {
    const next = card(p.binding); status = kind === "missing" ? 404 : 200;
    if (kind === "endpoint") next.supportedInterfaces[0].url += "/other";
    if (kind === "version") next.supportedInterfaces[0].protocolVersion = "0.3";
    value = kind === "extension" ? { ...next, capabilities: { extensions: [{ uri: "unsupported", required: true }] } } : next;
    await assert.rejects(verifySessionA2AActivation({ client: c, binding: p.binding, operations, call: request() }), /unavailable/);
  }
  assert.equal(p.requests.length, 4); assert.ok(p.requests.every(item => item.method === "GET" && item.url === "/card"));
});

test("text admission follows same-skill overrides and defaults while query/cancel need no invented flags", async t => {
  let value: unknown;
  const p = await peer(t, (_req, res) => respond(res, value)); const c = client(t, p.binding);
  const verify = (allowed = operations) => verifySessionA2AActivation({ client: c, binding: p.binding, operations: allowed, call: request() });
  value = { ...card(p.binding), defaultInputModes: ["image/png"] }; await assert.rejects(verify(), /text\/plain/);
  await verify(["query", "cancel"]);
  value = { ...card(p.binding), defaultInputModes: [], defaultOutputModes: [], skills: [
    { inputModes: ["text/plain"], outputModes: ["image/png"] },
    { inputModes: ["image/png"], outputModes: ["text/plain"] },
  ] }; await assert.rejects(verify(), /text\/plain/);
  value = { ...card(p.binding), skills: [{ inputModes: ["image/png"] }] }; await assert.rejects(verify(), /text\/plain/);
  value = { ...card(p.binding), skills: [{ inputModes: [], outputModes: [] }] }; await verify();
  value = { ...card(p.binding), defaultInputModes: [], defaultOutputModes: [], skills: [
    { inputModes: ["text/plain"], outputModes: ["text/plain"] },
  ] }; await verify();
  value = { ...card(p.binding), skills: [{ inputModes: "text/plain" }] }; await assert.rejects(verify(), /modes are invalid/);
  assert.ok(p.requests.every(item => item.method === "GET"));
});

test("activation refuses unknown local release and either mismatched binding without owning disposal", async () => {
  const b = binding("http://127.0.0.1:1");
  const base: CardOutcome = { call, binding: b, localRelease: { kind: "released" },
    result: { kind: "available", snapshot: { binding: b, card: card(b) } } };
  const releaseError = new Error("release unknown");
  for (const change of ["release", "outcome", "snapshot"] as const) {
    const value = structuredClone(base);
    const result: CardOutcome = change === "release" ? { ...value, localRelease: { kind: "unknown", cause: releaseError } }
      : change === "outcome" ? { ...value, binding: { ...b, generation: 2 } }
      : { ...value, result: { kind: "available", snapshot: { binding: { ...b, generation: 2 }, card: card(b) } } };
    await assert.rejects(verifySessionA2AActivation({ client: { readCard: async () => result }, binding: b, operations, call: request() }),
      error => change === "release" ? error instanceof Error && error.cause === releaseError : error instanceof Error && /binding mismatch/.test(error.message));
  }
});

test("held card body remains pending until real abort or deadline releases IO, with no business POST", async t => {
  let started!: () => void;
  const p = await peer(t, (_req, res) => { res.writeHead(200, { "content-type": "application/json" }); res.write("{"); started(); });
  for (const mode of ["abort", "deadline"] as const) {
    const begun = new Promise<void>(resolve => { started = resolve; }); const c = client(t, p.binding);
    const controller = new AbortController(); let settled = false;
    const pending = verifySessionA2AActivation({ client: c, binding: p.binding, operations,
      call: request(controller.signal, mode === "deadline" ? 200 : 5000) });
    const rejected = assert.rejects(pending, /unavailable/).then(() => { settled = true; });
    await begun; assert.equal(settled, false);
    if (mode === "abort") controller.abort("session_closed");
    await rejected; await c.dispose();
  }
  assert.equal(p.requests.length, 2); assert.ok(p.requests.every(item => item.method === "GET"));
});
