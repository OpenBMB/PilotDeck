import assert from "node:assert/strict";
import test from "node:test";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { GatewayRuntimeRefreshBundle, type GatewayRuntimeConfigEvent } from "../../src/cli/GatewayRuntimeRefreshBundle.js";
import { createLocalGateway } from "../../src/cli/createLocalGateway.js";
import { parseReloadConfigResult } from "../../src/gateway/protocol/reloadConfigResult.js";
import { ChainModel, createChainFixture, textResponse } from "../sdk/E-phase2-chain-fixture.js";

function gate() {
  let resolve!: () => void;
  const promise = new Promise<void>(done => { resolve = done; });
  return { promise, resolve };
}

test("reload waits for its own publication, dispatches once, and reports only that generation", async () => {
  const listeners = new Set<(event: GatewayRuntimeConfigEvent) => void>();
  const started = gate();
  const publish = gate();
  const event = { changedPaths: ["agent.model"], changeClasses: ["next-request"] };
  let calls = 0;
  let dirty = 0;
  const notices: unknown[] = [];
  const generations = [{ projectKey: "/project", generationId: "actually-published" }];
  const bundle = new GatewayRuntimeRefreshBundle({
    configStore: { subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener); },
      async reload() { for (const listener of listeners) listener(event); } },
    registry: { async reload() { calls++; started.resolve(); await publish.promise; return generations; }, invalidate() {} },
    projectRoot: "/project", memoryMaintenance: { schedule() {} }, memoryDiagnosticsEnabled: false,
    logMemoryDiagnostic() {}, summarizeMessages: () => ({}), log() {}, warn() {},
    getRouter: () => ({ markAllDirty() { dirty++; return 1; }, markProjectDirty: () => 0,
      cachedSessionCount: () => 0, snapshotSession: () => undefined }),
    dispatchSdkConfigChange: event => { notices.push(event); },
  });
  bundle.attach();
  let settled = false;
  const pending = bundle.reloadConfig().then(result => { settled = true; return result; });
  try {
    await started.promise;
    await Promise.resolve();
    assert.equal(settled, false);
    assert.equal(dirty, 0);
    assert.equal(notices.length, 0);
    assert.equal(calls, 1);
    publish.resolve();
    assert.deepEqual((await pending).activation, { status: "published", generations, restartRequired: false });
    assert.equal(dirty, 1);
    assert.equal(notices.length, 1);
    // ConfigStore may reuse an event object in a later dispatch.
    await bundle.reloadConfig();
    assert.equal(calls, 2);
  } finally { publish.resolve(); bundle.dispose(); await pending; }
});

test("restart-required, run policy and extension invalidation report their actual deferred boundary", async () => {
  const listeners = new Set<(event: GatewayRuntimeConfigEvent) => void>();
  let event = { changedPaths: ["modules", "agent.model"], changeClasses: ["restart-required", "next-request"] };
  let reloads = 0;
  let invalidations = 0;
  const bundle = new GatewayRuntimeRefreshBundle({
    configStore: { subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener); },
      async reload() { for (const listener of listeners) listener(event); } },
    registry: { async reload() { reloads++; return []; }, invalidate() { invalidations++; } },
    projectRoot: "/project", memoryMaintenance: { schedule() {} }, memoryDiagnosticsEnabled: false,
    logMemoryDiagnostic() {}, summarizeMessages: () => ({}), log() {}, warn() {}, getRouter: () => undefined,
  });
  bundle.attach();
  try {
    assert.deepEqual((await bundle.reloadConfig()).activation, { status: "restart-required", restartRequired: true });
    assert.equal(reloads, 0);
    event = { changedPaths: ["runPolicy.failureGuard.modelFailureLimit"], changeClasses: ["next-request"] };
    assert.deepEqual((await bundle.reloadConfig()).activation,
      { status: "deferred", restartRequired: false, deferredUntil: "next-turn" });
    assert.equal(reloads, 0);
    assert.deepEqual((await bundle.reloadExtensions()).activation,
      { status: "deferred", restartRequired: false, deferredUntil: "next-runtime" });
    assert.equal(invalidations, 1);
    event = { changedPaths: [], changeClasses: [] };
    assert.deepEqual((await bundle.reloadConfig()).activation, { status: "unchanged", restartRequired: false });
  } finally { bundle.dispose(); }
});

test("native config RPC preserves old usable binding on staging failure and returns the next published instance", async t => {
  const root = await mkdtemp(join(tmpdir(), "E-runtime-activation-"));
  const config = `schemaVersion: 1
agent: { model: test/test, maxContextTokens: 8192, maxOutputTokens: 1024 }
extension: { builtinPluginsEnabled: { funasr: false } }
model:
  providers:
    test:
      protocol: openai
      url: http://127.0.0.1:1
      apiKey: local-only
      models:
        test:
          capabilities: { supportsToolUse: true, maxContextTokens: 8192, maxOutputTokens: 1024 }
`;
  await writeFile(join(root, "pilotdeck.yaml"), config);
  const failure = new Error("candidate construction failed");
  let fail = false;
  const model = new ChainModel(async function* () { yield* textResponse("old binding works"); });
  const local = createLocalGateway({ projectRoot: root, pilotHome: root,
    __testModelFactory: () => { if (fail) throw failure; return model; } });
  t.after(async () => { await local.dispose(); await rm(root, { recursive: true, force: true }); });
  const original = local.registry.resolve(root);
  const id = original.generationId;
  let release!: () => void;
  let entered!: () => void;
  const holding = new Promise<void>(resolve => { entered = resolve; });
  const barrier = new Promise<void>(resolve => { release = resolve; });
  const modelRequest = { provider: "test", model: "test", messages: [], tools: [] };
  const lease = local.registry.withPublicModelRuntime(original, undefined, async () => {
    entered(); await barrier;
    return await original.model.complete(modelRequest);
  });
  await holding;
  try {
    fail = true;
    await writeFile(join(root, "pilotdeck.yaml"), config.replace("maxOutputTokens: 1024", "maxOutputTokens: 1025"));
    await assert.rejects(local.gateway.reloadConfig!(), error => error === failure);
    assert.equal(local.registry.resolve(root), original);
    assert.equal(original.runtimeState, "active");
    assert.equal(original.generationId, id);
    assert.equal((await original.model.complete(modelRequest)).role, "assistant");
    fail = false;
    await writeFile(join(root, "pilotdeck.yaml"), config.replace("maxOutputTokens: 1024", "maxOutputTokens: 1026"));
    const result = await local.gateway.reloadConfig!();
    const next = local.registry.resolve(root);
    assert.notEqual(next, original);
    assert.notEqual(next.generationId, id);
    assert.deepEqual(result.activation, { status: "published", restartRequired: false,
      generations: [{ projectKey: root, generationId: next.generationId }] });
    assert.equal(original.runtimeState, "retired");
    assert.equal(original.sessionLeases, 1);
  } finally { release(); await lease; }
});

test("reload response parser preserves activation and leaves older responses unknown", () => {
  assert.deepEqual(parseReloadConfigResult({ reloaded: true }), { reloaded: true });
  const result = { reloaded: true, activation: { status: "published" as const, restartRequired: false,
    generations: [{ projectKey: "/project", generationId: "instance" }] } };
  assert.deepEqual(parseReloadConfigResult(result), result);
  for (const activation of [{ status: "published" }, { status: "invented", restartRequired: false },
    { status: "deferred", restartRequired: false, deferredUntil: "now" },
    { status: "published", restartRequired: false, generations: [{}] }]) {
    assert.throws(() => parseReloadConfigResult({ reloaded: true, activation }), /Invalid reload_config/);
  }
});

test("public SDK over localhost WS receives the actual published generation and deferred extensions", async t => {
  const model = new ChainModel(async function* () { assert.fail("reload must not invoke a model"); });
  const f = await createChainFixture("phase3-activation-ws", model);
  t.after(() => f.dispose());
  const client = f.client();
  const original = f.local.registry.resolve(f.root);
  const path = join(f.pilotHome, "pilotdeck.yaml");
  await writeFile(path, (await readFile(path, "utf8")).replace("maxOutputTokens: 4096", "maxOutputTokens: 4095"));
  const result = await client.config.reload();
  const next = f.local.registry.resolve(f.root);
  assert.notEqual(next.generationId, original.generationId);
  assert.deepEqual(result.activation, { status: "published", restartRequired: false,
    generations: [{ projectKey: f.root, generationId: next.generationId }] });
  const deferred = await client.extensions.reload({ projectKey: f.root });
  assert.deepEqual(deferred.activation, { status: "deferred", restartRequired: false, deferredUntil: "next-runtime" });
  assert.equal(model.requests.length, 0);
});
