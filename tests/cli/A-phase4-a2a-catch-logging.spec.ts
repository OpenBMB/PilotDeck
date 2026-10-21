import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test, { type TestContext } from "node:test";
import { RuntimeObservation, type RuntimeRecord } from "../../src/agent/runtime/observation/RuntimeObservation.js";
import { CommitResultUnknownError } from "../../src/agent/runtime/context/CommitReceipt.js";
import { admitA2ACall, appendA2AObservation, prepareLiveA2ASend, consumeA2ATerminal } from "../../src/session/events/A2AObservation.js";
import { createAgentProjectSessionStorage } from "../../src/session/storage/ProjectSessionStorage.js";
import { ProjectSessionFactory, type ProjectSessionHandle } from "../../src/cli/ProjectSessionFactory.js";
import type { ProjectSessionRuntime } from "../../src/cli/ProjectSessionRuntimeBundle.js";
import type { CreateAgentSessionOptions } from "../../src/agent/session/createAgentSession.js";
import { A2AClientAdapter } from "../../src/adapters/a2a/A2AClientAdapter.js";
import { ProjectRuntimeRegistry } from "../../src/cli/ProjectRuntimeRegistry.js";
import { GatewaySubagentRuntimeBundle } from "../../src/cli/GatewaySubagentRuntimeBundle.js";
import { createTelemetryCollector } from "../../src/telemetry/index.js";
import { writeFile } from "node:fs/promises";
import { createServer } from "node:http";

const call = { projectKey: "/project", sessionId: "session", turnId: "turn", operationId: "operation" };
const binding = { bindingId: "binding", generation: 1, projectKey: call.projectKey, sessionId: call.sessionId,
  endpoint: "http://127.0.0.1:1/rpc", cardUrl: "http://127.0.0.1:1/card", protocolVersion: "1.0" as const, protocolBinding: "JSONRPC" as const };
const consumer = { kind: "one-shot-subagent" as const, sessionId: "session", turnId: "parent", subagentId: "child", subagentSessionId: "child-session", definitionId: "definition" };
const request = { message: { messageId: "message", role: "ROLE_USER" as const, parts: [{ text: "private-payload" }] },
  configuration: { acceptedOutputModes: ["text/plain"] as readonly ["text/plain"], historyLength: 0 as const, returnImmediately: true as const } };
function diagnostics() {
  const records: RuntimeRecord[] = [];
  const observation = new RuntimeObservation({}, { emit(record) { records.push(record); } });
  return { records, observation, named: (name: string) => records.filter(record => record.name === name),
    fields: (record: RuntimeRecord) => record.data.fields as Record<string, unknown> };
}
async function storage(t: TestContext) {
  const directory = await mkdtemp(join(tmpdir(), "a-catch-log-"));
  const value = createAgentProjectSessionStorage({ projectRoot: directory, pilotHome: directory, sessionId: "session" });
  t.after(async () => { await value.dispose(); await rm(directory, { recursive: true, force: true }); });
  return value;
}

test("post-save fact and live confirmation logs keep original unknown cause and identity", async t => {
  for (const live of [false, true]) {
    const s = await storage(t); const log = diagnostics(); const failure = new Error("private-payload");
    const read = s.transcript.queryCommitEntries!.bind(s.transcript); let saved = false;
    const record = s.transcript.recordSessionEvent.bind(s.transcript);
    s.transcript.recordSessionEvent = async (...args) => { await record(...args); saved = true; };
    s.transcript.queryCommitEntries = async id => { if (saved) throw failure; return read(id); };
    const target = { originSend: call, binding, remote: { taskId: "task" } };
    let creators = 0;
    const run = () => live ? prepareLiveA2ASend(s.transcript, { call, originSend: call, binding, request }, () => { creators++; return {}; })
      : admitA2ACall(s.transcript, { call, target, request: { method: "GetTask", params: { id: "task", historyLength: 0 } } });
    await log.observation.run(async () => {
      await assert.rejects(run(), error => error instanceof CommitResultUnknownError && error.cause === failure && error.receipt.confirmation === "unknown");
    });
    assert.equal(creators, 0);
    const records = log.named(live ? "a2a.live.confirmation_unconfirmed" : "a2a.fact.confirmation_unconfirmed");
    assert.equal(records.length, 1); assert.equal(records[0].data.level, "warn");
    assert.deepEqual(log.fields(records[0]), { sessionId: "session", turnId: "turn", operationId: "operation", error: { name: "Error" } });
    assert.equal(JSON.stringify(records).includes("private-payload"), false);
  }
});

test("terminal append failure logs original call and preserves finite unknown", async t => {
  const s = await storage(t); const target = { originSend: call, binding, remote: { taskId: "task" } };
  const admission = await admitA2ACall(s.transcript, { call, target, request: { method: "GetTask", params: { id: "task", historyLength: 0 } } });
  const observed = await appendA2AObservation(s.transcript, { call, admission: admission.fact,
    observation: { target, current: { kind: "known", state: "TASK_STATE_COMPLETED" },
      lastConfirmation: { remote: target.remote, state: "TASK_STATE_COMPLETED", source: "task_query", observedAt: new Date().toISOString() } } });
  const failure = new Error("private-payload");
  s.transcript.recordSessionEvent = async () => { throw failure; };
  const log = diagnostics();
  const result = await log.observation.run(() => consumeA2ATerminal(s.transcript, { consumer, binding,
    source: { action: "query", admission: admission.fact, observation: observed.fact } }));
  assert.deepEqual(result, { kind: "unknown", reason: "append_unconfirmed" });
  const records = log.named("a2a.terminal_consumption_unconfirmed"); assert.equal(records.length, 1);
  assert.equal(log.fields(records[0]).operationId, "operation"); assert.equal(records[0].data.level, "warn");
});

// Exercises the original private assembly without claiming Registry/lifecycle acceptance.
async function assembled(t: TestContext, options: { configureError?: Error; releaseError?: Error; assemblyError?: Error } = {}) {
  const s = await storage(t); let listener: ((reason: string) => Promise<void>) | undefined;
  const handle = { state: "active", sessionId: "session", abort() {}, addDisposeStartListener(value: typeof listener) {
    if (options.assemblyError) throw options.assemblyError; listener = value; return () => {};
  } } as unknown as ProjectSessionHandle;
  const owner = Object.create(ProjectSessionFactory.prototype) as ProjectSessionFactory<ProjectSessionRuntime>;
  const privateOwner = owner as unknown as {
    composeDisposer(prepared: unknown, configure: NonNullable<CreateAgentSessionOptions["__configure"]>, assembly: object): NonNullable<CreateAgentSessionOptions["__configure"]>;
    publishA2A(handle: ProjectSessionHandle, assembly: object): ProjectSessionHandle;
  };
  const assembly: { host?: { verifyActivation(): Promise<void> } } = {};
  const prepared = { runtime: { projectRoot: call.projectKey, a2a: { generationId: "generation", generation: 1,
    selection: { ...binding, credentials: { kind: "anonymous" }, operations: ["send"] } } },
    resources: { async release() { if (options.releaseError) throw options.releaseError; } } };
  const configured = privateOwner.composeDisposer(prepared, () => async () => { if (options.configureError) throw options.configureError; }, assembly);
  const dispose = configured({ handle, storage: s, dependencies: { oneShotSubagentPort: { consumeA2AObservation: async () => ({
    kind: "unknown", reason: "invalid_source", remote: { kind: "unavailable" }, localRelease: { kind: "released" },
    observationPersistence: { kind: "unknown", reason: "append_unconfirmed" }, usage: { kind: "unavailable" },
  }) } } } as unknown as Parameters<typeof configured>[0]);
  if (!options.assemblyError) {
    const readCard = A2AClientAdapter.prototype.readCard;
    A2AClientAdapter.prototype.readCard = async input => ({ call: input.call, binding: { ...binding, bindingId: JSON.stringify([binding.bindingId, "generation"]) },
      localRelease: { kind: "released" }, result: { kind: "available", snapshot: {
        binding: { ...binding, bindingId: JSON.stringify([binding.bindingId, "generation"]) }, card: {
          defaultInputModes: ["text/plain"], defaultOutputModes: ["text/plain"], skills: [],
        } } } });
    try { await assembly.host!.verifyActivation(); } finally { A2AClientAdapter.prototype.readCard = readCard; }
    privateOwner.publishA2A(handle, assembly);
  }
  return { s, handle, dispose: async () => { await dispose?.(); }, stop: () => listener!("closed") };
}

test("assembly and independent configured cleanup errors log and retain their original objects", async t => {
  const log = diagnostics(); const assemblyError = new Error("assembly-private");
  await log.observation.run(() => assembled(t, { assemblyError }));
  assert.equal(log.named("a2a.host.assembly").length, 1);
  const configured = new Error("configured-private"); const prepared = new Error("prepared-private");
  const f = await assembled(t, { configureError: configured, releaseError: prepared });
  await log.observation.run(async () => {
    await assert.rejects(f.dispose!(), error => error instanceof AggregateError && error.errors[0] === configured && error.errors[1] === prepared);
  });
  for (const name of ["a2a.host.configured.release", "a2a.host.prepared.release"]) {
    const records = log.named(name); assert.equal(records.length, 1); assert.equal(log.fields(records[0]).sessionId, "session");
  }
});

for (const canceled of [false, true]) {
  test(`work rejection logs once at ${canceled ? "debug" : "warn"} without changing its identity`, async t => {
    const f = await assembled(t); const controller = new AbortController(); const error = new Error("private-payload");
    const prepare = A2AClientAdapter.prototype.prepareFirstSend;
    A2AClientAdapter.prototype.prepareFirstSend = async () => { if (canceled) controller.abort(error); throw error; };
    t.after(() => { A2AClientAdapter.prototype.prepareFirstSend = prepare; });
    const log = diagnostics();
    await log.observation.run(async () => {
      await assert.rejects(f.handle.a2a!.execute({ call, consumer, action: "send", request, signal: controller.signal,
        operationDeadline: new Date(Date.now() + 5000).toISOString() }), value => value === error);
    });
    const records = log.named("a2a.host.operation"); assert.equal(records.length, 1);
    assert.equal(records[0].data.level, canceled ? "debug" : "warn");
    assert.equal(log.fields(records[0]).operationId, "operation");
    assert.equal(log.named("a2a.host.operation.finished").length, 0);
    await f.dispose!();
  });
}

test("IO and work failures retain aggregation while stop and allSettled avoid duplicate diagnostics", async t => {
  const f = await assembled(t); const work = new Error("private-work"); const cleanup = new Error("private-cleanup");
  let entered!: () => void; let release!: () => void;
  const waiting = new Promise<void>(done => { entered = done; }); const gate = new Promise<void>(done => { release = done; });
  const prepare = A2AClientAdapter.prototype.prepareFirstSend;
  A2AClientAdapter.prototype.prepareFirstSend = async () => { entered(); await gate; throw work; };
  const original = A2AClientAdapter.prototype.dispose;
  A2AClientAdapter.prototype.dispose = async () => { throw cleanup; };
  t.after(() => { A2AClientAdapter.prototype.dispose = original; A2AClientAdapter.prototype.prepareFirstSend = prepare; release(); });
  const log = diagnostics();
  await log.observation.run(async () => {
    const result = f.handle.a2a!.execute({ call, consumer, action: "send", request, operationDeadline: new Date(Date.now() + 5000).toISOString() });
    const settled = Promise.allSettled([result]); await waiting;
    const stopped = f.stop(); const stopping = Promise.allSettled([stopped]);
    let drained = false; void stopping.then(() => { drained = true; }); await new Promise<void>(resolve => setImmediate(resolve));
    assert.equal(drained, false); release();
    const [outcome] = await settled; assert.equal(outcome.status, "rejected");
    if (outcome.status === "rejected") assert.deepEqual(outcome.reason.errors, [work, cleanup]);
    const [closed] = await stopping; assert.equal(closed.status, "rejected");
    await assert.rejects(f.dispose!());
  });
  assert.equal(log.named("a2a.host.operation").length, 1);
  assert.equal(log.named("a2a.host.io_release").length, 1);
  assert.equal(log.named("a2a.host.operation.io_release").length, 0);
  assert.equal(log.named("a2a.host.operation.finished").length, 0); assert.equal(log.named("a2a.host.drain").length, 0);
  assert.equal(log.named("a2a.host.configured.drain").length, 1);
});

test("diagnostic sink failure and unavailable stderr cannot replace the work error", async t => {
  const f = await assembled(t); const error = new Error("original");
  const prepare = A2AClientAdapter.prototype.prepareFirstSend;
  A2AClientAdapter.prototype.prepareFirstSend = async () => { throw error; };
  t.after(() => { A2AClientAdapter.prototype.prepareFirstSend = prepare; });
  const observation = new RuntimeObservation(); observation.logger = () => { throw new Error("logger failed"); };
  const write = process.stderr.write; process.stderr.write = (() => { throw new Error("stderr failed"); }) as typeof write;
  try {
    await observation.run(async () => {
      await assert.rejects(f.handle.a2a!.execute({ call, consumer, action: "send", request,
        operationDeadline: new Date(Date.now() + 5000).toISOString() }), value => value === error);
    });
  } finally { process.stderr.write = write; }
  await f.dispose!();
});

test("successful work followed by failed IO release is diagnosed by the terminal handler", async t => {
  const f = await assembled(t); const cleanup = new Error("private-cleanup");
  const original = A2AClientAdapter.prototype.dispose;
  A2AClientAdapter.prototype.dispose = async () => { throw cleanup; };
  t.after(() => { A2AClientAdapter.prototype.dispose = original; });
  const log = diagnostics();
  await log.observation.run(async () => {
    await assert.rejects(f.handle.a2a!.execute({ call, consumer, action: "send", request,
      operationDeadline: new Date(Date.now() + 5000).toISOString() }), value => value === cleanup);
  });
  assert.equal(log.named("a2a.host.operation").length, 0);
  const records = log.named("a2a.host.operation.finished"); assert.equal(records.length, 1);
  assert.equal(records[0].data.level, "warn"); assert.equal(log.fields(records[0]).operationId, "operation");
  await f.dispose();
});

test("create and recreate publication cleanup log the independent original rollback error", async t => {
  const root = await mkdtemp(join(tmpdir(), "a-publication-log-"));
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
  const subagents = new GatewaySubagentRuntimeBundle();
  const telemetry = createTelemetryCollector({ enabled: false, pilotHome: root, env: {} });
  let endpoint = "";
  const server = createServer((_req, res) => {
    res.writeHead(200, { "content-type": "application/json" });
    res.end(JSON.stringify({ name: "peer", description: "peer", version: "1", capabilities: {}, skills: [],
      defaultInputModes: ["text/plain"], defaultOutputModes: ["text/plain"],
      supportedInterfaces: [{ url: endpoint, protocolBinding: "JSONRPC", protocolVersion: "1.0" }] }));
  });
  await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
  const address = server.address(); assert.ok(address && typeof address !== "string"); endpoint = `http://127.0.0.1:${address.port}/rpc`;
  const registry = new ProjectRuntimeRegistry({ fallbackProjectRoot: root, pilotHome: root, env: { PILOT_HOME: root },
    permissionMode: "bypassPermissions", permissionTimeoutMs: 1000, elicitationTimeoutMs: 1000, now: () => new Date(),
    telemetry, sessionCatalog: { list: async () => [] }, continuations: subagents.continuations, builtinPlugins: [],
    buildBrowserUseArgs: args => args, a2aHostSelection: () => ({ ...binding, endpoint, cardUrl: endpoint.replace("/rpc", "/card"), credentials: { kind: "anonymous" }, operations: ["send"] }),
    testAgentLoopFactory: () => ({ snapshotFileState: () => ({}), async *run() { throw new Error("must not run"); } }),
  });
  t.after(async () => { await registry.stopBackgroundSubagents(); await registry.disposeSessionMcpRuntimes(); await registry.disposeProjectRuntimes(); await subagents.dispose(); await telemetry.flush(); server.closeAllConnections(); await new Promise<void>(resolve => server.close(() => resolve())); await rm(root, { recursive: true, force: true }); });
  const context = { sessionKey: "previous", projectKey: root, channelKey: "test" };
  const previous = await registry.createSession(context);
  const factory = (registry as unknown as { sessionFactory: ProjectSessionFactory<ProjectSessionRuntime> }).sessionFactory;
  const owner = factory as unknown as { prepare(...args: unknown[]): Promise<{ configureContinuableSubagents: NonNullable<CreateAgentSessionOptions["__configure"]> }> };
  const prepare = owner.prepare.bind(factory); const cleanup = new Error("private-publication-cleanup");
  owner.prepare = async (...args) => {
    const value = await prepare(...args); const configure = value.configureContinuableSubagents;
    value.configureContinuableSubagents = input => {
      const release = configure(input); const dispose = input.handle.dispose.bind(input.handle);
      input.handle.dispose = async reason => { await dispose(reason); throw cleanup; };
      Object.preventExtensions(input.handle); return release;
    };
    return value;
  };
  const log = diagnostics();
  await log.observation.run(async () => {
    for (const recreate of [false, true]) {
      await assert.rejects(recreate
        ? factory.recreateSession(context, previous.session, () => previous.dispose())
        : registry.createSession({ ...context, sessionKey: "create-failure" }),
      value => value instanceof AggregateError && value.errors.includes(cleanup));
    }
  });
  for (const method of ["create", "recreate"]) {
    const records = log.named(`a2a.host.${method}.publication_cleanup`); assert.equal(records.length, 1);
    assert.equal(records[0].data.level, "warn"); assert.equal(log.fields(records[0]).sessionId, method === "create" ? "create-failure" : "previous");
  }
  assert.equal(JSON.stringify(log.records).includes("private-publication-cleanup"), false);
});
