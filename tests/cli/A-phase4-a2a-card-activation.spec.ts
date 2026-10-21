import assert from "node:assert/strict";
import { createServer } from "node:http";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test, { type TestContext } from "node:test";
import { ProjectRuntimeRegistry } from "../../src/cli/ProjectRuntimeRegistry.js";
import { GatewaySubagentRuntimeBundle } from "../../src/cli/GatewaySubagentRuntimeBundle.js";
import type { ProjectSessionFactory, ProjectSessionHandle } from "../../src/cli/ProjectSessionFactory.js";
import type { ProjectSessionRuntime } from "../../src/cli/ProjectSessionRuntimeBundle.js";
import type { CreateAgentSessionOptions } from "../../src/agent/session/createAgentSession.js";
import { createAgentProjectSessionStorage } from "../../src/session/storage/ProjectSessionStorage.js";
import { getPilotProjectChatDir } from "../../src/pilot/index.js";
import { createTelemetryCollector } from "../../src/telemetry/index.js";
import { A2AClientAdapter } from "../../src/adapters/a2a/A2AClientAdapter.js";

function gate() { let resolve!: () => void; const promise = new Promise<void>(done => { resolve = done; }); return { promise, resolve }; }
const tick = () => new Promise<void>(resolve => setImmediate(resolve));

async function fixture(t: TestContext, enabled = true, listenerError?: Error) {
  const root = await mkdtemp(join(tmpdir(), "a-card-activation-"));
  await writeFile(join(root, "pilotdeck.yaml"), `schemaVersion: 1
agent: { model: test/test }
router: { enabled: false }
model:
  providers:
    test:
      protocol: openai
      url: http://127.0.0.1:1
      apiKey: test-only
      models: { test: {} }
`);
  let gets = 0; let posts = 0; let hold = false; let status = 200;
  let change: (card: Record<string, unknown>) => Record<string, unknown> = card => card;
  const entered = gate(); const release = gate();
  let endpoint = "";
  const card = () => ({ name: "peer", description: "peer", version: "1", capabilities: {}, skills: [],
    defaultInputModes: ["text/plain"], defaultOutputModes: ["text/plain"],
    supportedInterfaces: [{ url: endpoint, protocolBinding: "JSONRPC", protocolVersion: "1.0" }] });
  const server = createServer(async (req, res) => {
    if (req.method === "GET") {
      gets++; res.writeHead(status, { "content-type": "application/json" });
      if (hold) { res.flushHeaders(); entered.resolve(); await release.promise; }
      res.end(JSON.stringify(change(card()))); return;
    }
    posts++; let text = ""; for await (const chunk of req) text += chunk;
    const request = JSON.parse(text);
    res.writeHead(200, { "content-type": "application/json" });
    res.end(JSON.stringify({ jsonrpc: "2.0", id: request.id, result: { task: { id: "task", status: { state: "TASK_STATE_WORKING" } } } }));
  });
  await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
  const address = server.address(); assert.ok(address && typeof address !== "string"); endpoint = `http://127.0.0.1:${address.port}/rpc`;
  const subagents = new GatewaySubagentRuntimeBundle(); const telemetry = createTelemetryCollector({ enabled: false, pilotHome: root, env: {} });
  const storages: ReturnType<typeof createAgentProjectSessionStorage>[] = [];
  const registry = new ProjectRuntimeRegistry({ fallbackProjectRoot: root, pilotHome: root, env: { PILOT_HOME: root }, permissionMode: "bypassPermissions",
    permissionTimeoutMs: 1000, elicitationTimeoutMs: 1000, now: () => new Date(), telemetry, sessionCatalog: { list: async () => [] },
    continuations: subagents.continuations, builtinPlugins: [], buildBrowserUseArgs: args => args,
    a2aHostSelection: () => enabled ? { bindingId: "trusted", endpoint, cardUrl: endpoint.replace("/rpc", "/card"),
      protocolVersion: "1.0", protocolBinding: "JSONRPC", credentials: { kind: "anonymous" }, operations: ["send", "query", "cancel", "followup"] } : undefined,
    testAgentLoopFactory: () => ({ snapshotFileState: () => ({}), async *run() { throw new Error("model must not run"); } }),
    nativeSessionStorage: { getProjectChatDir: input => getPilotProjectChatDir(input.projectRoot, input.pilotHome),
      createSessionStorage: input => { const storage = createAgentProjectSessionStorage(input); storages.push(storage); return storage; } },
  });
  const factory = (registry as unknown as { sessionFactory: ProjectSessionFactory<ProjectSessionRuntime> }).sessionFactory;
  const owner = factory as unknown as { prepare(...args: unknown[]): Promise<{ configureContinuableSubagents: NonNullable<CreateAgentSessionOptions["__configure"]> }> };
  const prepare = owner.prepare.bind(factory); const handles: ProjectSessionHandle[] = []; let closes = 0; let releases = 0;
  owner.prepare = async (...args) => {
    const prepared = await prepare(...args); const configure = prepared.configureContinuableSubagents;
    prepared.configureContinuableSubagents = input => {
      handles.push(input.handle); const close = input.storage!.transcript.close!.bind(input.storage!.transcript);
      input.storage!.transcript.close = async () => { closes++; await close(); };
      const configured = configure(input);
      if (listenerError) input.handle.addDisposeStartListener = () => { throw listenerError; };
      return async () => { releases++; await configured?.(); };
    };
    return prepared;
  };
  t.after(async () => { release.resolve(); for (const handle of handles) await handle.dispose().catch(() => undefined);
    await registry.stopBackgroundSubagents(); await registry.disposeSessionMcpRuntimes(); await registry.disposeProjectRuntimes(); await subagents.dispose(); await telemetry.flush();
    server.closeAllConnections(); await new Promise<void>(resolve => server.close(() => resolve())); await rm(root, { recursive: true, force: true }); });
  const context = { sessionKey: "session", projectKey: root, channelKey: "test" };
  return { root, registry, factory, context, handles, storages, card, endpoint, entered, release,
    create: () => registry.createSession(context), counts: () => ({ gets, posts, closes, releases }),
    hold: () => { hold = true; }, status: (value: number) => { status = value; }, mutate: (value: typeof change) => { change = value; } };
}

for (const failure of ["missing", "shape", "interface", "text"] as const) {
  test(`${failure} card refuses activation and never sends a business request`, async t => {
    const f = await fixture(t);
    if (failure === "missing") f.status(404);
    if (failure === "shape") f.mutate(() => ({}));
    if (failure === "interface") f.mutate(card => ({ ...card, supportedInterfaces: [] }));
    if (failure === "text") f.mutate(card => ({ ...card, defaultOutputModes: ["image/png"] }));
    await assert.rejects(f.create()); assert.equal(f.counts().gets, 1); assert.equal(f.counts().posts, 0);
    assert.equal(f.handles[0].a2a, undefined); assert.equal(f.handles[0].state, "disposed");
    assert.ok(f.counts().closes > 0); assert.equal(f.counts().releases, 1);
  });
}

test("card body and client cleanup finish before the immutable host is published", async t => {
  const f = await fixture(t); f.hold();
  const original = A2AClientAdapter.prototype.dispose; const disposalEntered = gate(); const disposalRelease = gate();
  let held = false;
  A2AClientAdapter.prototype.dispose = async function () {
    await original.call(this);
    if (!held) { held = true; disposalEntered.resolve(); await disposalRelease.promise; }
  };
  t.after(() => { A2AClientAdapter.prototype.dispose = original; disposalRelease.resolve(); });
  const creating = f.create(); const result = Promise.allSettled([creating]); await f.entered.promise;
  assert.equal(f.handles[0].a2a, undefined); assert.equal(f.counts().closes, 0); assert.equal(f.counts().posts, 0);
  f.release.resolve(); await disposalEntered.promise; assert.equal(f.handles[0].a2a, undefined);
  let published = false; void creating.then(() => { published = true; }, () => {}); await tick(); assert.equal(published, false);
  disposalRelease.resolve(); const [created] = await result; assert.equal(created.status, "fulfilled");
  if (created.status !== "fulfilled") return;
  const handle = created.value; assert.ok(handle.a2a); assert.equal(Object.getOwnPropertyDescriptor(handle, "a2a")?.writable, false);
  const operation = await handle.a2a.execute({ action: "send", call: { projectKey: f.root, sessionId: "session", turnId: "turn", operationId: "send" },
    consumer: { kind: "one-shot-subagent", sessionId: "session", turnId: "parent", subagentId: "child", subagentSessionId: "child-session", definitionId: "definition" },
    operationDeadline: new Date(Date.now() + 5000).toISOString(), request: { message: { messageId: "message", role: "ROLE_USER", parts: [{ text: "hello" }] },
      configuration: { acceptedOutputModes: ["text/plain"], historyLength: 0, returnImmediately: true } } });
  assert.equal(operation.finite.kind, "waiting"); assert.equal(f.counts().posts, 1);
  const facts = await f.storages[0].restore();
  assert.equal(facts.entries.some(entry => entry.turnId?.startsWith("a2a-activation:")), false);
});

test("closing an unpublished Handle cancels card IO and holds storage until cleanup ends", async t => {
  const f = await fixture(t); f.hold(); const original = A2AClientAdapter.prototype.dispose;
  const cleanupEntered = gate(); const cleanupRelease = gate(); let held = false;
  A2AClientAdapter.prototype.dispose = async function () {
    await original.call(this);
    if (!held) { held = true; cleanupEntered.resolve(); await cleanupRelease.promise; }
  };
  t.after(() => { A2AClientAdapter.prototype.dispose = original; cleanupRelease.resolve(); });
  const creating = f.create(); const created = Promise.allSettled([creating]); await f.entered.promise;
  const disposing = f.handles[0].dispose(); const disposed = Promise.allSettled([disposing]);
  await cleanupEntered.promise; assert.equal(f.counts().closes, 0); assert.equal(f.handles[0].a2a, undefined);
  let done = false; void disposed.then(() => { done = true; }); await tick(); assert.equal(done, false);
  cleanupRelease.resolve(); await disposed; const [result] = await created; assert.equal(result.status, "rejected");
  assert.equal(f.handles[0].a2a, undefined); assert.equal(f.handles[0].state, "disposed"); assert.equal(f.counts().posts, 0);
  assert.ok(f.counts().closes > 0); f.release.resolve();
});

test("late available card cannot activate a stopped host", async t => {
  const f = await fixture(t); const original = A2AClientAdapter.prototype.readCard; const entered = gate(); const release = gate();
  A2AClientAdapter.prototype.readCard = async function (input) { const outcome = await original.call(this, input); entered.resolve(); await release.promise; return outcome; };
  t.after(() => { A2AClientAdapter.prototype.readCard = original; release.resolve(); });
  const creating = Promise.allSettled([f.create()]); await entered.promise;
  const closing = Promise.allSettled([f.handles[0].dispose()]); await tick(); assert.equal(f.counts().closes, 0);
  release.resolve(); await closing; const [result] = await creating;
  assert.equal(result.status, "rejected"); assert.equal(f.handles[0].a2a, undefined); assert.equal(f.counts().posts, 0);
});

test("activation deadline is a fresh administrative call and expiry refuses before IO", async t => {
  const f = await fixture(t); const original = A2AClientAdapter.prototype.readCard;
  A2AClientAdapter.prototype.readCard = async function (input) {
    assert.equal(input.call.projectKey, f.root); assert.equal(input.call.sessionId, "session");
    assert.match(input.call.turnId, /^a2a-activation:/); assert.match(input.call.operationId, /^[0-9a-f-]{36}$/);
    assert.ok(input.signal); const deadline = Date.parse(input.operationDeadline); assert.ok(deadline - Date.now() <= 30_000); assert.ok(deadline - Date.now() > 29_000);
    const now = Date.now; Date.now = () => deadline + 1;
    try { return await original.call(this, input); } finally { Date.now = now; }
  };
  t.after(() => { A2AClientAdapter.prototype.readCard = original; });
  await assert.rejects(f.create()); assert.equal(f.counts().gets, 0); assert.equal(f.counts().posts, 0); assert.equal(f.handles[0].a2a, undefined);
});

test("card rejection and independent cleanup failure retain both original causes", async t => {
  const f = await fixture(t); f.status(404); const cleanup = new Error("controlled cleanup");
  const original = A2AClientAdapter.prototype.dispose;
  A2AClientAdapter.prototype.dispose = async function () { await original.call(this); throw cleanup; };
  t.after(() => { A2AClientAdapter.prototype.dispose = original; });
  await assert.rejects(f.create(), error => error instanceof AggregateError && error.errors[1] === cleanup);
  assert.equal(f.counts().gets, 1); assert.equal(f.counts().posts, 0); assert.equal(f.handles[0].a2a, undefined); assert.ok(f.counts().closes > 0);
});

test("no selection performs no card request", async t => {
  const f = await fixture(t, false); const handle = await f.create(); assert.equal(handle.a2a, undefined);
  assert.equal(f.counts().gets, 0); assert.equal(f.counts().posts, 0);
});

test("replacement closes the old Handle before new card IO and rolls back incompatible replacement", async t => {
  const f = await fixture(t); const old = await f.create(); f.hold(); f.mutate(card => ({ ...card, defaultInputModes: ["image/png"] }));
  let released = false;
  const replacing = f.factory.recreateSession(f.context, old.session, async () => { await old.dispose(); released = true; });
  const result = Promise.allSettled([replacing]); await f.entered.promise;
  assert.equal(released, true); assert.equal(old.state, "disposed"); assert.ok(f.counts().closes > 0); assert.equal(f.counts().gets, 2);
  assert.equal(f.handles[1].a2a, undefined); f.release.resolve(); const [outcome] = await result; assert.equal(outcome.status, "rejected");
  assert.equal(f.handles[1].state, "disposed"); assert.equal(f.counts().posts, 0); assert.equal(f.counts().releases, 2);
});

test("assembly failure preserves the original error and never begins card IO", async t => {
  const failure = new Error("original listener registration failure"); const f = await fixture(t, true, failure);
  await assert.rejects(f.create(), error => error === failure);
  assert.equal(f.counts().gets, 0); assert.equal(f.counts().posts, 0); assert.equal(f.counts().releases, 1);
  assert.equal(f.handles[0].a2a, undefined); assert.equal(f.handles[0].state, "disposed");
});

test("available card with unknown release or failed client disposal remains unpublished", async t => {
  for (const unknown of [true, false]) {
    const f = await fixture(t); const readCard = A2AClientAdapter.prototype.readCard; const dispose = A2AClientAdapter.prototype.dispose;
    const cause = new Error("controlled release failure");
    if (unknown) A2AClientAdapter.prototype.readCard = async function (input) {
      const outcome = await readCard.call(this, input);
      return { ...outcome, localRelease: { kind: "unknown", cause } };
    };
    else A2AClientAdapter.prototype.dispose = async function () { await dispose.call(this); throw cause; };
    try {
      await assert.rejects(f.create(), error => unknown ? error instanceof Error && error.cause === cause : error === cause);
      assert.equal(f.counts().gets, 1); assert.equal(f.counts().posts, 0); assert.equal(f.handles[0].a2a, undefined);
      assert.equal(f.handles[0].state, "disposed"); assert.equal(f.counts().releases, 1);
    } finally { A2AClientAdapter.prototype.readCard = readCard; A2AClientAdapter.prototype.dispose = dispose; }
  }
});
