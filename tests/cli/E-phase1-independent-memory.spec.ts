import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { createLocalGateway } from "../../src/cli/createLocalGateway.js";
import { ProjectMemoryMaintenanceController } from "../../src/cli/ProjectMemoryMaintenanceController.js";
import { DEFAULT_MODEL_CAPABILITIES } from "../../src/model/protocol/capabilities.js";
import type { CanonicalModelEvent, CanonicalModelRequest, CanonicalModelResponse, ModelRuntime } from "../../src/model/index.js";
import type { IndependentMemoryScope } from "../../src/context/memory/MemoryResolver.js";
import type { ProjectRuntime } from "../../src/cli/ProjectRuntimeRegistry.js";
import { EdgeClawMemoryService } from "edgeclaw-memory-core";
import { createAgentProjectSessionStorage, type AgentProjectSessionStorage } from "../../src/session/storage/ProjectSessionStorage.js";
import { getPilotProjectChatDir } from "../../src/pilot/index.js";
import { JsonlRuntimeTraceSink } from "../../src/agent/runtime/observation/TraceStore.js";

function gate() {
  let open!: () => void;
  return { promise: new Promise<void>(resolve => { open = resolve; }), open: () => open() };
}
async function tick() { await new Promise<void>(resolve => setImmediate(resolve)); }
class LocalModel implements ModelRuntime {
  requests: CanonicalModelRequest[] = [];
  closed = false;
  cleanup?: ReturnType<typeof gate>;
  entered = gate();
  answer?: (request: CanonicalModelRequest) => string;
  async *stream(request: CanonicalModelRequest, options?: { signal?: AbortSignal; abortSignal?: AbortSignal }): AsyncIterable<CanonicalModelEvent> {
    this.requests.push(request);
    yield { type: "request_started", provider: request.provider, model: request.model };
    yield { type: "text_delta", text: this.answer?.(request) ?? "memory result" };
    if (this.cleanup) {
      this.entered.open();
      await this.cleanup.promise;
      (options?.abortSignal ?? options?.signal)?.throwIfAborted();
    }
    yield { type: "message_end", finishReason: "stop" };
  }
  async complete(): Promise<CanonicalModelResponse> { return { role: "assistant", content: [], finishReason: "stop" }; }
  getCapabilities() { return { ...DEFAULT_MODEL_CAPABILITIES, maxContextTokens: 128000, maxOutputTokens: 1024 }; }
  getMultimodal() { return { input: ["text" as const] }; }
  getProviderProtocol() { return "openai" as const; }
  getProviderBaseUrl() { return undefined; }
  dispose() { this.closed = true; }
}
async function fixture(t: { after(fn: () => void | Promise<unknown>): void }, memory = false,
  wrapStorage?: (storage: AgentProjectSessionStorage) => AgentProjectSessionStorage) {
  const root = await mkdtemp(join(tmpdir(), "E-independent-memory-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  await writeFile(join(root, "pilotdeck.yaml"), [
    "schemaVersion: 1", "agent:", "  model: test/test", "router:", "  enabled: false",
    "memory:", `  enabled: ${memory}`, "  provider: edgeclaw", `  rootDir: ${join(root, "memory")}`,
    "  schedule:", "    autoIndexIntervalMinutes: 1", "    autoDreamIntervalMinutes: 1",
    "model:", "  providers:", "    test:", "      protocol: openai",
    "      url: http://127.0.0.1:1", "      apiKey: test-only", "      models:", "        test: {}", "",
  ].join("\n"));
  const models: LocalModel[] = [];
  const local = createLocalGateway({ projectRoot: root, pilotHome: root, env: { PILOT_HOME: root },
    ...(wrapStorage ? { nativeSessionStorage: {
      getProjectChatDir: input => getPilotProjectChatDir(input.projectRoot, input.pilotHome),
      createSessionStorage: input => wrapStorage(createAgentProjectSessionStorage(input)),
    } } : {}),
    __testModelFactory: () => { const model = new LocalModel(); models.push(model); return model; } });
  t.after(() => local.dispose());
  return { root, local, models };
}
function call(scope: IndependentMemoryScope) {
  return scope.modelCall({ provider: "test", model: "test", systemPrompt: "memory", userPrompt: "maintain", execution: scope.execution });
}

test("independent memory uses captured generation Router and native transcript; cold query never resends", async t => {
  const { root, local, models } = await fixture(t);
  const first = local.registry.resolve();
  let firstScope!: IndependentMemoryScope;
  const result = await local.registry.withIndependentMemoryOperation(first, { projectRoot: root, reason: "test" }, async scope => {
    firstScope = scope;
    assert.equal(first.sessionLeases, 1);
    assert.equal(scope.execution.turnId, scope.execution.runId);
    assert.equal(scope.execution.operationId, scope.execution.runId);
    return call(scope);
  });
  assert.equal(result, "memory result");
  assert.equal(first.sessionLeases, 0);
  assert.equal(models[0]!.requests.length, 1);
  const cold = local.registry.createPersistentSessionStorage(root, firstScope.execution.sessionId, () => new Date());
  try {
    const restored = await cold.restore();
    const settlements = restored.entries.filter(entry => entry.type === "model_invocation_settled");
    assert.equal(settlements.length, 1);
    const fact = settlements[0]! as typeof settlements[0] & { invocationId: string };
    const identity = { sessionId: fact.sessionId, turnId: fact.turnId, runId: fact.runId,
      operationId: fact.operationId, invocationId: fact.invocationId };
    assert.deepEqual(await cold.transcript.queryInvocationAccounting!(identity), { state: "settled", accounting: fact.accounting });
    assert.deepEqual(await cold.transcript.queryInvocationAccounting!(identity), { state: "settled", accounting: fact.accounting });
    assert.deepEqual(await cold.transcript.queryInvocationAccounting!({ ...identity, invocationId: "missing" }), { state: "unknown" });
    assert.equal(restored.entries.filter(entry => entry.type === "turn_started").length, 1);
    assert.equal(restored.entries.filter(entry => entry.type === "turn_result").length, 1);
  } finally { await cold.dispose(); }
  await local.registry.reload();
  const second = local.registry.resolve();
  let secondId = "";
  await local.registry.withIndependentMemoryOperation(second, { projectRoot: root, reason: "second" }, async scope => {
    secondId = scope.execution.sessionId;
    return call(scope);
  });
  assert.notEqual(second, first);
  assert.notEqual(secondId, firstScope.execution.sessionId);
  assert.equal(models[0]!.requests.length, 1);
  assert.equal(models[1]!.requests.length, 1);
});

for (const trigger of ["retire", "shutdown"] as const) {
  test(`independent memory ${trigger} aborts before lease drain and retains resources through model cleanup`, async t => {
    const { root, local, models } = await fixture(t);
    const runtime = local.registry.resolve();
    const model = models[0]!;
    let resourcesClosed = false;
    const disposeResources = runtime.resourcesBundle.dispose.bind(runtime.resourcesBundle);
    runtime.resourcesBundle.dispose = async () => { resourcesClosed = true; await disposeResources(); };
    const cleanup = gate();
    model.cleanup = cleanup;
    let signal!: AbortSignal;
    const operation = local.registry.withIndependentMemoryOperation(runtime, { projectRoot: root, reason: trigger }, async scope => {
      signal = scope.execution.abortSignal!;
      return call(scope);
    });
    const rejected = assert.rejects(operation);
    await model.entered.promise;
    let disposed = false;
    let disposal: Promise<void> | undefined;
    if (trigger === "retire") local.registry.invalidate(root);
    else {
      void local.registry.stopBackgroundSubagents();
      disposal = local.registry.disposeProjectRuntimes().then(() => { disposed = true; });
    }
    assert.equal(signal.aborted, true);
    await tick();
    assert.equal(runtime.sessionLeases, 1);
    assert.equal(resourcesClosed, false);
    assert.equal(disposed, false);
    await assert.rejects(local.registry.withIndependentMemoryOperation(runtime, { projectRoot: root, reason: "late" }, async () => assert.fail("late admission")));
    cleanup.open();
    await rejected;
    await disposal;
    assert.equal(runtime.sessionLeases, 0);
    assert.equal(runtime.runtimeState, "disposed");
    assert.equal(resourcesClosed, true);
    assert.equal(model.requests.length, 1);
  });
}

test("controller clears retired pending requests and passes the exact admitted scope", async () => {
  const abort = new AbortController();
  const blocked = gate();
  let calls = 0;
  const execution = { sessionId: "s", turnId: "t", runId: "t", operationId: "t" };
  const scope: IndependentMemoryScope = { execution, modelCall: async () => "" };
  const runtime = {
    projectRoot: "/project", memoryMaintenanceSignal: abort.signal,
    withIndependentMemoryOperation: (async (_input, run) => run(scope)) as NonNullable<ProjectRuntime["withIndependentMemoryOperation"]>,
    memoryService: { async runDueScheduledMaintenance(_reason?: string, received?: IndependentMemoryScope) {
      assert.equal(received, scope); calls++; await blocked.promise; return undefined as never;
    } },
  };
  const controller = new ProjectMemoryMaintenanceController({ resolveRuntime: () => runtime,
    telemetry: { trackFeatureLoopStage() {}, trackError() {} } });
  controller.schedule();
  controller.schedule();
  abort.abort();
  blocked.open();
  await tick();
  controller.schedule();
  await tick();
  assert.equal(calls, 1);
});

test("failed admission preserves the original error with zero callback and model sends", async t => {
  const { root, local, models } = await fixture(t);
  const runtime = local.registry.resolve();
  const original = new Error("cancel admission");
  const abort = new AbortController();
  abort.abort(original);
  await assert.rejects(local.registry.withIndependentMemoryOperation(runtime,
    { projectRoot: root, reason: "cancel", signal: abort.signal }, async () => assert.fail("callback admitted")), error => error === original);
  assert.equal(runtime.sessionLeases, 0);
  assert.equal(models[0]!.requests.length, 0);
});

test("native service scheduled heartbeat and dream use the admitted generation model and settlement owner", async t => {
  const { root, local, models } = await fixture(t, true);
  const runtime = local.registry.resolve();
  assert.ok(runtime.memoryService instanceof EdgeClawMemoryService,
    "The native factory and test must consume the same selected memory package");
  assert.ok(runtime.withIndependentMemoryOperation);
  const service: Omit<EdgeClawMemoryService, "runDueScheduledMaintenance"> & {
    runDueScheduledMaintenance(reason?: string, scope?: IndependentMemoryScope):
      ReturnType<EdgeClawMemoryService["runDueScheduledMaintenance"]>;
  } = runtime.memoryService;
  const prompts: string[] = [];
  models[0]!.answer = request => {
    const prompt = JSON.stringify(request);
    prompts.push(prompt);
    if (prompt.includes("classify one focus user turn")) return JSON.stringify({
      should_store: true, labels: [
        { type: "user", reason: "profession", evidence: "I am an engineer" },
        { type: "project", reason: "architecture", evidence: "PilotDeck uses native transcript" },
      ],
    });
    if (prompt.includes("create one append-only user memory note")) return JSON.stringify({
      skip: false, name: "Profession", description: "User profession", markdown: "The user is an engineer.",
    });
    if (prompt.includes("create one append-only project memory note")) return JSON.stringify({
      skip: false, name: "PilotDeck native transcript", description: "PilotDeck storage architecture", markdown: "PilotDeck uses native transcript storage.",
    });
    if (prompt.includes("identity_background_markdown")) return JSON.stringify({
      identity_background_markdown: "The user is an engineer.",
    });
    return "{}";
  };
  const earlier = new Date(Date.now() - 120000).toISOString();
  service.captureTurn([{ role: "user", content: "Remember this: I am an engineer. PilotDeck uses native transcript storage." }], { sessionKey: "source-user", timestamp: earlier });
  let admitted!: IndependentMemoryScope;
  let result!: Awaited<ReturnType<typeof service.runDueScheduledMaintenance>>;
  const scheduled = service.runDueScheduledMaintenance.bind(service);
  service.runDueScheduledMaintenance = async (reason, scope) => {
    assert.ok(scope);
    admitted = scope;
    result = await scheduled(reason, scope);
    return result;
  };
  let completed!: () => void;
  let failed!: (error: unknown) => void;
  const completion = new Promise<void>((resolve, reject) => { completed = resolve; failed = reject; });
  const controller = new ProjectMemoryMaintenanceController({ resolveRuntime: key => local.registry.resolve(key),
    telemetry: { trackFeatureLoopStage: () => completed(), trackError: error => failed(error) } });
  controller.schedule(root);
  await completion;
  assert.equal(result.indexRan, true);
  const heartbeatScope = admitted;
  service.repository.setPipelineState("autoDreamAnchorAt", earlier);
  const dreamCompletion = new Promise<void>((resolve, reject) => { completed = resolve; failed = reject; });
  controller.schedule(root);
  await dreamCompletion;
  const dreamScope = admitted;
  service.runDueScheduledMaintenance = scheduled;
  assert.equal(result.dreamRan, true);
  assert.notEqual(dreamScope.execution.runId, heartbeatScope.execution.runId);
  assert.ok(prompts.some(prompt => prompt.includes("classify one focus user turn")));
  assert.ok(prompts.some(prompt => prompt.includes("identity_background_markdown")));
  const cold = local.registry.createPersistentSessionStorage(root, heartbeatScope.execution.sessionId, () => new Date());
  try {
    const restored = await cold.restore();
    const settlements = restored.entries.filter(entry => entry.type === "model_invocation_settled");
    assert.equal(settlements.length, 3);
    assert.ok(models[0]!.requests.length >= 4);
    assert.ok(settlements.every(entry => entry.runId === heartbeatScope.execution.runId));
    assert.ok(restored.entries.some(entry => entry.type === "turn_result" && entry.result.type === "success"));
  } finally { await cold.dispose(); }
  const dreamCold = local.registry.createPersistentSessionStorage(root, dreamScope.execution.sessionId, () => new Date());
  try {
    const restored = await dreamCold.restore();
    const settlements = restored.entries.filter(entry => entry.type === "model_invocation_settled");
    assert.equal(settlements.length + 3, models[0]!.requests.length);
    assert.ok(settlements.every(entry => entry.runId === dreamScope.execution.runId));
    assert.ok(restored.entries.some(entry => entry.type === "turn_result" && entry.result.type === "success"));
  } finally { await dreamCold.dispose(); }
});

for (const phase of ["settlement", "consumer", "storage"] as const) {
  test(`retired generation waits for original ${phase} before closing resources`, async t => {
    const entered = gate(), release = gate();
    let storageClosed = false;
    const { root, local } = await fixture(t, false, storage => {
      const record = storage.transcript.recordSessionEvent.bind(storage.transcript);
      storage.transcript.recordSessionEvent = async (...args) => {
        if (phase === "settlement" && args[2].type === "model_invocation_settled") {
          entered.open(); await release.promise;
        }
        return record(...args);
      };
      const dispose = storage.dispose.bind(storage);
      storage.dispose = async () => {
        if (phase === "storage") { entered.open(); await release.promise; }
        await dispose(); storageClosed = true;
      };
      return storage;
    });
    if (phase === "consumer") {
      const deliver = JsonlRuntimeTraceSink.prototype.deliver;
      t.mock.method(JsonlRuntimeTraceSink.prototype, "deliver", async function (this: JsonlRuntimeTraceSink, record: Parameters<typeof deliver>[0]) {
        if (record.name === "model.auxiliary.completed") { entered.open(); await release.promise; }
        return deliver.call(this, record);
      });
    }
    const runtime = local.registry.resolve();
    let resourcesClosed = false;
    const disposeResources = runtime.resourcesBundle.dispose.bind(runtime.resourcesBundle);
    runtime.resourcesBundle.dispose = async () => { resourcesClosed = true; await disposeResources(); };
    const operation = local.registry.withIndependentMemoryOperation(runtime, { projectRoot: root, reason: phase }, call);
    const settled = phase === "storage" ? operation : assert.rejects(operation);
    await entered.promise;
    local.registry.invalidate(root);
    let shutdownDone = false;
    const shutdown = local.registry.disposeProjectRuntimes().then(() => { shutdownDone = true; });
    try {
      await tick();
      assert.equal(runtime.memoryMaintenanceSignal.aborted, true);
      assert.equal(runtime.sessionLeases, 1);
      assert.equal(storageClosed, false);
      assert.equal(resourcesClosed, false);
      assert.equal(shutdownDone, false);
    } finally { release.open(); }
    await settled;
    await shutdown;
    assert.equal(storageClosed, true);
    assert.equal(resourcesClosed, true);
    assert.equal(runtime.sessionLeases, 0);
  });
}
