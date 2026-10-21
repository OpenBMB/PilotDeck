import assert from "node:assert/strict";
import { createServer } from "node:http";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test, { type TestContext } from "node:test";
import { ProjectRuntimeRegistry } from "../../src/cli/ProjectRuntimeRegistry.js";
import { GatewaySubagentRuntimeBundle } from "../../src/cli/GatewaySubagentRuntimeBundle.js";
import type { ProjectSessionHandle } from "../../src/cli/ProjectSessionFactory.js";
import type { A2AHostSelection } from "../../src/cli/SessionA2AOperation.js";
import { createAgentProjectSessionStorage } from "../../src/session/storage/ProjectSessionStorage.js";
import { getPilotProjectChatDir } from "../../src/pilot/index.js";
import { createTelemetryCollector } from "../../src/telemetry/index.js";
import type { ProjectSessionFactory } from "../../src/cli/ProjectSessionFactory.js";
import type { ProjectSessionRuntime } from "../../src/cli/ProjectSessionRuntimeBundle.js";
import type { CreateAgentSessionOptions } from "../../src/agent/session/createAgentSession.js";
import type { AgentLoopRunner } from "../../src/agent/turn/TurnRunner.js";

function gate() { let resolve!: () => void; const promise = new Promise<void>(done => { resolve = done; }); return { promise, resolve }; }
const tick = () => new Promise<void>(resolve => setImmediate(resolve));

async function fixture(t: TestContext, runner?: AgentLoopRunner) {
  const root = await mkdtemp(join(tmpdir(), "a-host-lifecycle-"));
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
  let received = 0;
  const httpEntered = gate(); const httpRelease = gate(); let holdHttp = false;
  const server = createServer(async (req, res) => {
    if (req.method === "GET") {
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify({ name: "peer", description: "peer", version: "1", capabilities: {}, skills: [],
        defaultInputModes: ["text/plain"], defaultOutputModes: ["text/plain"],
        supportedInterfaces: [{ url: selection.endpoint, protocolBinding: "JSONRPC", protocolVersion: "1.0" }] }));
      return;
    }
    let text = ""; for await (const chunk of req) text += chunk;
    received += 1; const body = JSON.parse(text); httpEntered.resolve();
    if (holdHttp) { res.writeHead(200, { "content-type": "application/json" }); res.flushHeaders(); await httpRelease.promise; }
    const task = { id: "task", contextId: "context", status: { state: "TASK_STATE_COMPLETED" } };
    if (!res.headersSent) res.writeHead(200, { "content-type": "application/json" });
    res.end(JSON.stringify({ jsonrpc: "2.0", id: body.id, result: body.method === "SendMessage" ? { task } : task }));
  });
  await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
  const address = server.address(); assert.ok(address && typeof address !== "string");
  const selection: A2AHostSelection = { bindingId: "trusted", endpoint: `http://127.0.0.1:${address.port}/rpc`,
    cardUrl: `http://127.0.0.1:${address.port}/card`, protocolVersion: "1.0", protocolBinding: "JSONRPC",
    credentials: { kind: "anonymous" }, operations: ["send", "query", "cancel", "followup"] };
  const subagents = new GatewaySubagentRuntimeBundle(); const telemetry = createTelemetryCollector({ enabled: false, pilotHome: root, env: {} });
  let sessionStorage: ReturnType<typeof createAgentProjectSessionStorage> | undefined;
  const storages: ReturnType<typeof createAgentProjectSessionStorage>[] = [];
  const registry = new ProjectRuntimeRegistry({ fallbackProjectRoot: root, pilotHome: root, env: { PILOT_HOME: root }, permissionMode: "bypassPermissions",
    permissionTimeoutMs: 1000, elicitationTimeoutMs: 1000, now: () => new Date(), telemetry, sessionCatalog: { list: async () => [] },
    continuations: subagents.continuations, builtinPlugins: [], buildBrowserUseArgs: args => args, a2aHostSelection: () => selection,
    testAgentLoopFactory: () => runner ?? ({ snapshotFileState: () => ({}), async *run() { throw new Error("loop must not run"); } }),
    nativeSessionStorage: { getProjectChatDir: input => getPilotProjectChatDir(input.projectRoot, input.pilotHome),
      createSessionStorage: input => { sessionStorage = createAgentProjectSessionStorage(input); storages.push(sessionStorage); return sessionStorage; } }, });
  const handles: ProjectSessionHandle[] = [];
  t.after(async () => { httpRelease.resolve(); for (const handle of handles) await handle.dispose().catch(() => undefined); await registry.stopBackgroundSubagents(); await registry.disposeSessionMcpRuntimes(); await registry.disposeProjectRuntimes(); await subagents.dispose(); await telemetry.flush(); server.closeAllConnections(); await new Promise<void>(resolve => server.close(() => resolve())); await rm(root, { recursive: true, force: true }); });
  const handle = await registry.createSession({ sessionKey: "session", projectKey: root, channelKey: "test" }) as ProjectSessionHandle;
  handles.push(handle); assert.ok(handle.a2a);
  assert.ok(sessionStorage);
  const factory = (registry as unknown as { sessionFactory: ProjectSessionFactory<ProjectSessionRuntime> }).sessionFactory;
  const operation = (name = "send") => ({ call: { projectKey: root, sessionId: "session", turnId: "turn", operationId: name },
    operationDeadline: new Date(Date.now() + 5000).toISOString(), consumer: { kind: "one-shot-subagent" as const, sessionId: "session", turnId: "parent", subagentId: "child", subagentSessionId: "child-session", definitionId: "explore" },
    action: "send" as const, request: { message: { messageId: name, role: "ROLE_USER" as const, parts: [{ text: "hello" }] }, configuration: { acceptedOutputModes: ["text/plain"] as readonly ["text/plain"], historyLength: 0 as const, returnImmediately: true as const } } });
  return { handle, handles, root, registry, factory, storages, storage: sessionStorage, operation, received: () => received,
    holdHttp() { holdHttp = true; }, httpEntered, httpRelease };
}

for (const stage of ["before-writer", "admission", "observation", "consumption"] as const) {
  test(`${stage} full operation blocks transcript close and rejects new host work`, async t => {
    const f = await fixture(t); const host = f.handle.a2a!; const writer = f.storage.transcript;
    const entered = gate(); const release = gate(); t.after(() => release.resolve());
    const close = writer.close!.bind(writer); let closes = 0;
    writer.close = async () => { closes++; await close(); };
    const record = writer.recordSessionEvent.bind(writer);
    const read = writer.queryCommitEntries!.bind(writer); let held = false;
    if (stage === "before-writer") writer.queryCommitEntries = async id => {
      if (!held && id.endsWith('"admitted"]')) { held = true; entered.resolve(); await release.promise; }
      return read(id);
    };
    else writer.recordSessionEvent = async (...args) => {
      if (!held && args[2].type === (stage === "admission" ? "a2a_call_admitted" : stage === "observation" ? "a2a_call_observed" : "a2a_terminal_consumed")) {
        held = true; entered.resolve(); await release.promise;
      }
      await record(...args);
    };
    const outcome = host.execute(f.operation()); const settled = Promise.allSettled([outcome]);
    await entered.promise;
    const maintenanceEntered = gate(); let canceled = false;
    const maintenance = f.handle.runMaintenance(signal => { maintenanceEntered.resolve(); return new Promise<void>(resolve => { signal.addEventListener("abort", () => { canceled = true; resolve(); }, { once: true }); }); });
    await maintenanceEntered.promise;
    const disposing = f.handle.dispose(); const disposed = Promise.allSettled([disposing]);
    assert.throws(() => host.execute(f.operation("after-close")), /not accepting/);
    await tick(); assert.equal(canceled, true); assert.equal(closes, 0);
    let done = false; void disposing.then(() => { done = true; }, () => { done = true; }); await tick(); assert.equal(done, false);
    release.resolve(); const [result] = await settled; await maintenance; const [closed] = await disposed;
    assert.equal(result.status, "fulfilled"); assert.equal(closed.status, "fulfilled"); assert.ok(closes >= 1);
    assert.equal(f.received(), stage === "before-writer" || stage === "admission" ? 0 : 1);
  });
}

test("HTTP body cancellation completes append and finite before close without waiting for maintenance", async t => {
  const f = await fixture(t); f.holdHttp(); const writer = f.storage.transcript;
  const close = writer.close!.bind(writer); let closes = 0; writer.close = async () => { closes++; await close(); };
  const outcome = f.handle.a2a!.execute(f.operation()); const settled = Promise.allSettled([outcome]);
  await f.httpEntered.promise;
  await f.handle.dispose(); const [result] = await settled;
  assert.equal(result.status, "fulfilled"); if (result.status === "fulfilled") assert.equal(result.value.finite.kind, "unknown");
  assert.ok(closes >= 1); assert.equal(f.received(), 1); f.httpRelease.resolve();
});

test("eight complete operations share capacity and captured requests survive caller mutation", async t => {
  const f = await fixture(t); f.holdHttp();
  const mutable = f.operation("first"); const first = f.handle.a2a!.execute(mutable); mutable.call.projectKey = "changed"; mutable.request.message.parts[0].text = "changed";
  const tasks = [first, ...Array.from({ length: 7 }, (_, i) => f.handle.a2a!.execute(f.operation(`more-${i}`)))];
  const settled = Promise.allSettled(tasks);
  assert.throws(() => f.handle.a2a!.execute(f.operation("ninth")), /capacity/);
  f.httpRelease.resolve(); const results = await settled; assert.ok(results.every(value => value.status === "fulfilled"));
  const original = results[0]; assert.equal(original.status, "fulfilled");
  if (original.status === "fulfilled") assert.equal(original.value.remote.call.projectKey, f.root);
});

function configureNext(factory: ProjectSessionFactory<ProjectSessionRuntime>, change: (configure: NonNullable<CreateAgentSessionOptions["__configure"]>) => NonNullable<CreateAgentSessionOptions["__configure"]>) {
  const owner = factory as unknown as { prepare: (...args: unknown[]) => Promise<{ configureContinuableSubagents: NonNullable<CreateAgentSessionOptions["__configure"]> }> };
  const original = owner.prepare.bind(factory);
  owner.prepare = async (...args) => { const prepared = await original(...args); prepared.configureContinuableSubagents = change(prepared.configureContinuableSubagents); return prepared; };
}

for (const failure of ["configure", "assembly", "listener", "publication"] as const) {
  test(`${failure} failure never publishes active work and preserves the original configured release`, async t => {
    const f = await fixture(t); let configuredReleases = 0; let closes = 0; let captured: ProjectSessionHandle | undefined;
    configureNext(f.factory, configure => input => {
      captured = input.handle;
      assert.equal(captured.a2a, undefined);
      const writer = input.storage!.transcript; const close = writer.close!.bind(writer);
      writer.close = async () => { closes++; await close(); };
      if (failure === "configure") throw new Error("controlled configure failure");
      const configured = configure(input);
      if (failure === "assembly") input.dependencies.oneShotSubagentPort = undefined;
      if (failure === "listener") input.handle.addDisposeStartListener = () => { throw new Error("controlled listener registration failure"); };
      if (failure === "publication") Object.preventExtensions(input.handle);
      return async () => { configuredReleases++; await configured?.(); };
    });
    await assert.rejects(f.registry.createSession({ sessionKey: `failure-${failure}`, projectKey: f.root, channelKey: "test" }));
    assert.ok(closes > 0); assert.equal(f.received(), 0); assert.ok(captured); assert.equal(captured.a2a, undefined);
    assert.equal(configuredReleases, failure === "configure" ? 0 : 1);
    if (failure !== "configure") assert.equal(captured.state, "disposed");
  });
}

for (const failReplacement of [false, true]) {
  test(`recreate waits for old observation and close before new storage${failReplacement ? " and rolls back new configure failure" : ""}`, async t => {
    const f = await fixture(t); const writer = f.storage.transcript; const record = writer.recordSessionEvent.bind(writer);
    const entered = gate(); const release = gate(); t.after(() => release.resolve());
    writer.recordSessionEvent = async (...args) => { if (args[2].type === "a2a_call_observed") { entered.resolve(); await release.promise; } await record(...args); };
    const operation = f.handle.a2a!.execute(f.operation()); const pending = Promise.allSettled([operation]); await entered.promise;
    if (failReplacement) configureNext(f.factory, () => () => { throw new Error("replacement configure failed"); });
    const replacing = f.factory.recreateSession({ sessionKey: "session", projectKey: f.root, channelKey: "test" }, f.handle.session, () => f.handle.dispose());
    const result = Promise.allSettled([replacing]); await tick(); assert.equal(f.storages.length, 1);
    assert.equal(f.handle.state, "draining"); release.resolve(); await pending;
    const [replacement] = await result; assert.equal(f.storages.length, 2); assert.equal(f.handle.state, "disposed");
    if (failReplacement) assert.equal(replacement.status, "rejected");
    else { assert.equal(replacement.status, "fulfilled"); if (replacement.status === "fulfilled") { f.handles.push(replacement.value); assert.ok(replacement.value.a2a); assert.notEqual(f.storages[0].transcript, f.storages[1].transcript); } }
    assert.equal(f.received(), 1);
  });
}

test("recover source read is part of the early drain and sends no additional network request", async t => {
  const f = await fixture(t); const sent = await f.handle.a2a!.execute(f.operation());
  const persistence = sent.finite.observationPersistence; assert.equal(persistence.kind, "confirmed"); if (persistence.kind !== "confirmed") return;
  const writer = f.storage.transcript; const read = writer.queryCommitEntries!.bind(writer); const close = writer.close!.bind(writer);
  const entered = gate(); const release = gate(); t.after(() => release.resolve()); let held = false; let closes = 0;
  writer.close = async () => { closes++; await close(); };
  writer.queryCommitEntries = async id => { if (!held) { held = true; entered.resolve(); await release.promise; } return read(id); };
  const recover = f.handle.a2a!.recover({ consumer: f.operation().consumer, source: persistence.source, localRelease: sent.remote.localRelease });
  const pending = Promise.allSettled([recover]); await entered.promise;
  const disposing = f.handle.dispose(); const closing = Promise.allSettled([disposing]); await tick(); assert.equal(closes, 0);
  release.resolve(); const [recovered] = await pending; await closing;
  assert.equal(recovered.status, "fulfilled"); if (recovered.status === "fulfilled") assert.equal(recovered.value.kind, "terminal");
  assert.ok(closes > 0); assert.equal(f.received(), 1);
});

test("early listener cancels an active session before awaiting the independently held A2A operation", async t => {
  const running = gate(); let canceled = false;
  const f = await fixture(t, { snapshotFileState: () => ({}), async *run(input) {
    running.resolve(); await new Promise<void>(resolve => input.execution!.abortSignal!.addEventListener("abort", () => { canceled = true; resolve(); }, { once: true }));
    throw new Error("controlled canceled turn");
  } });
  const turn = (async () => { for await (const _event of f.handle.submit({ type: "text", text: "start" })) { /* Drain the real active Handle. */ } })();
  const turnResult = Promise.allSettled([turn]); await running.promise;
  const writer = f.storage.transcript; const record = writer.recordSessionEvent.bind(writer); const entered = gate(); const release = gate(); t.after(() => release.resolve());
  writer.recordSessionEvent = async (...args) => { if (args[2].type === "a2a_call_admitted") { entered.resolve(); await release.promise; } await record(...args); };
  const operation = f.handle.a2a!.execute(f.operation()); const operations = Promise.allSettled([operation]); await entered.promise;
  const disposing = f.handle.dispose(); const disposed = Promise.allSettled([disposing]); await tick(); assert.equal(canceled, true);
  release.resolve(); await operations; await turnResult; const [result] = await disposed; assert.equal(result.status, "fulfilled");
});

test("one rejected operation cannot short circuit drain of another admitted writer operation", async t => {
  const f = await fixture(t); const writer = f.storage.transcript; const record = writer.recordSessionEvent.bind(writer);
  const entered = gate(); const fail = gate(); const release = gate(); t.after(() => { fail.resolve(); release.resolve(); });
  let admissions = 0; let closes = 0; const close = writer.close!.bind(writer); writer.close = async () => { closes++; await close(); };
  writer.recordSessionEvent = async (...args) => {
    if (args[2].type === "a2a_call_admitted") {
      const index = admissions++; if (admissions === 2) entered.resolve();
      if (index === 0) { await fail.promise; throw new Error("controlled admission failure"); }
      await release.promise;
    }
    await record(...args);
  };
  const operations = Promise.allSettled([f.handle.a2a!.execute(f.operation("fails")), f.handle.a2a!.execute(f.operation("waits"))]);
  await entered.promise; const disposing = f.handle.dispose(); const disposed = Promise.allSettled([disposing]);
  fail.resolve(); await tick(); await tick(); assert.equal(closes, 0);
  release.resolve(); const results = await operations; const [result] = await disposed;
  assert.equal(results[0].status, "rejected"); assert.equal(results[1].status, "fulfilled");
  assert.equal(result.status, "rejected"); assert.ok(closes > 0); assert.equal(f.handle.state, "disposed");
});
