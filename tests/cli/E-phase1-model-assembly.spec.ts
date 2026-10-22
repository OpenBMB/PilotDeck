import assert from "node:assert/strict";
import test from "node:test";
import { ProjectModelRuntimeBundle, projectModelAssemblyRecords } from "../../src/cli/ProjectModelRuntimeBundle.js";
import { ModelInvocationProviderRegistry, createModelRuntime, createNativeModelInvocationProvider } from "../../src/model/index.js";
import type { ModelInvocationProvider } from "../../src/model/index.js";
import type { PilotConfigSnapshot } from "../../src/pilot/index.js";
import { DEFAULT_MODEL_CAPABILITIES } from "../../src/model/protocol/capabilities.js";

function snapshot(): PilotConfigSnapshot {
  return {
    version: 1, schemaVersion: 1, loadedAt: new Date(), contentHash: "fixture", sources: [], diagnostics: [],
    config: {
      agent: { model: { id: "test/test", provider: "test", model: "test" } },
      extension: { builtinPluginsEnabled: {}, includeHookEvents: false },
      model: {
        providers: {
          test: {
            id: "test", protocol: "openai", url: "http://127.0.0.1:1", apiKey: "fixture", headers: {},
            models: { test: { id: "test", capabilities: { ...DEFAULT_MODEL_CAPABILITIES, supportsToolUse: true }, multimodal: { input: ["text"] } } },
          },
        },
      },
    },
  };
}

function provider(id = "test", dispose?: () => void | Promise<void>): ModelInvocationProvider {
  const config = snapshot().config.model.providers.test!;
  return { ...createNativeModelInvocationProvider({ ...config, id }), ...(dispose ? { dispose } : {}) };
}

test("model assembly describes all three selected branches with the host contract version", () => {
  const config = snapshot();
  let calls = 0;
  for (const options of [
    { snapshot: config },
    { snapshot: config, modelFactory: () => { calls++; return createModelRuntime(config.config.model); } },
    { snapshot: config, modelInvocationProviderFactory: () => { calls++; return [provider()]; } },
  ]) {
    const records = projectModelAssemblyRecords(options, "project-generation");
    assert.equal(calls, 0);
    assert.equal(records.length, 2);
    assert.deepEqual(records[0]!.scope, { kind: "project", id: "project-generation" });
    assert.equal(records[0]!.contractVersion, "1");
    assert.equal(records[0]!.provides[0]!.version, "1");
    assert.equal(records[0]!.observation.tracking, "incomplete");
    assert.equal(records[0]!.observation.producer, "RouterUsageObserver");
    assert.equal(records[0]!.safetyCapabilities.length, 0);
    assert.equal(Object.isFrozen(records[0]!.lifecycle), true);
    assert.equal(records[0]!.contract, "ModelInvocationProviderRegistry");
    assert.equal(records[0]!.state[0]!.kind, "authority");
    assert.equal(records[0]!.state[0]!.entity, "model.provider-registry");
    assert.equal(records.some(record => record.state.some(state => ["Context", "Transcript", "stats"].includes(state.entity))), false);
  }
});

test("model assembly marks the existing RouterUsageObserver projection when a shared sink is supplied", () => {
  const records = projectModelAssemblyRecords({ snapshot: snapshot(), entityObservationSink: { emit() {} },
    entityObservationScope: { projectId: "/project/a", workspaceId: "workspace-a" } }, "project-generation");
  assert.equal(records[0]!.observation.tracking, "runtime-record");
  assert.equal(records[0]!.observation.entities[0], "model.attempt");
  assert.equal(records.some(record => record.implementationId.includes("identity undeclared")), false);
  assert.equal(records.some(record => record.provides.some(port => port.version === "unversioned")), false);
  const missingScope = projectModelAssemblyRecords({ snapshot: snapshot(), entityObservationSink: { emit() {} } }, "project-generation");
  assert.equal(missingScope[0]!.observation.tracking, "incomplete");
});

test("invalid selected factory is rejected without touching configuration or constructing routes", async () => {
  let accessed = false;
  const options = {
    get snapshot(): PilotConfigSnapshot { accessed = true; throw new Error("must not read configuration"); },
    modelInvocationProviderFactory: {} as never,
  };
  const bundle = new ProjectModelRuntimeBundle(options);
  assert.throws(() => bundle.stage(), /modelInvocationProviderFactory must be a function/);
  assert.equal(accessed, false);
  await bundle.dispose();
});

test("native duplicate routes are rejected before a registry or provider can be constructed", async t => {
  const config = snapshot();
  config.config.model.providers.alias = { ...config.config.model.providers.test! };
  let registrations = 0;
  t.mock.method(ModelInvocationProviderRegistry.prototype, "register", () => { registrations++; throw new Error("must not register"); });
  const bundle = new ProjectModelRuntimeBundle({ snapshot: config });
  assert.throws(() => bundle.stage(), /Duplicate module instance/);
  assert.equal(registrations, 0);
  await bundle.dispose();
});

test("native branch publishes only validated configured routes and owns their registry", async () => {
  const bundle = new ProjectModelRuntimeBundle({ snapshot: snapshot() });
  const resources = bundle.stage();
  assert.equal(resources.model.getProviderProtocol("test"), "openai");
  assert.equal(resources.model.getCapabilities("test", "test").supportsToolUse, true);
  assert.equal(resources.modelProviders.getProviderGeneration("test"), 1);
  assert.throws(() => bundle.stage(), /more than once/);
  await bundle.dispose();
  assert.throws(() => resources.modelProviders.acquire("test"));
});

test("borrowed modelFactory is selected once and is never disposed by this bundle", async () => {
  let calls = 0, disposed = 0;
  const config = snapshot();
  const borrowed = { ...createModelRuntime(config.config.model), dispose() { disposed++; } };
  const bundle = new ProjectModelRuntimeBundle({ snapshot: config, modelFactory: () => { calls++; return borrowed; } });
  const result = bundle.stage();
  assert.equal(result.model, borrowed);
  assert.equal(calls, 1);
  await bundle.dispose();
  await bundle.dispose();
  assert.equal(disposed, 0);
  assert.equal(borrowed.getProviderProtocol("test"), "openai");
});

test("provider factory takes precedence and missing actual methods reject before any registration", async t => {
  let borrowedCalls = 0, registrations = 0;
  const disposed: string[] = [];
  const first = provider("first", () => { disposed.push("first"); });
  const invalid = provider("invalid", () => { disposed.push("invalid"); });
  Reflect.deleteProperty(invalid, "complete");
  t.mock.method(ModelInvocationProviderRegistry.prototype, "register", () => { registrations++; throw new Error("must not register"); });
  const bundle = new ProjectModelRuntimeBundle({ snapshot: snapshot(),
    modelFactory: () => { borrowedCalls++; throw new Error("must not borrow"); },
    modelInvocationProviderFactory: () => [first, invalid],
  });
  assert.throws(() => bundle.stage(), /missing complete/);
  assert.equal(registrations, 0);
  assert.equal(borrowedCalls, 0);
  await bundle.dispose();
  assert.deepEqual(disposed, ["invalid", "first"]);
});

test("duplicate returned routes reject before publication and dispose each returned object once", async () => {
  const disposed: string[] = [];
  const first = provider("same", () => { disposed.push("first"); });
  const second = provider("same", () => { disposed.push("second"); });
  const bundle = new ProjectModelRuntimeBundle({ snapshot: snapshot(), modelInvocationProviderFactory: () => [first, first, second] });
  assert.throws(() => bundle.stage(), /Duplicate module instance/);
  await bundle.dispose();
  await bundle.dispose();
  assert.deepEqual(disposed, ["second", "first"]);
});

test("failed returned-provider validation preserves all rollback failures and waits for cleanup", async () => {
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  const errors = [new Error("first cleanup"), new Error("second cleanup")];
  const order: string[] = [];
  const first = provider("same", () => { order.push("first"); throw errors[0]; });
  const second = provider("same", async () => { order.push("second"); await gate; throw errors[1]; });
  const bundle = new ProjectModelRuntimeBundle({ snapshot: snapshot(), modelInvocationProviderFactory: () => [first, second] });
  assert.throws(() => bundle.stage(), /Duplicate module instance/);
  const disposing = bundle.dispose();
  const rejected = assert.rejects(disposing, (error: AggregateError) => { assert.deepEqual(error.errors, [errors[1], errors[0]]); return true; });
  assert.equal(bundle.dispose(), disposing);
  assert.deepEqual(order, ["second"]);
  release();
  await rejected;
  assert.deepEqual(order, ["second", "first"]);
});

test("registered provider lifecycle stays with the original registry and waits for the exact lease", async () => {
  let disposed = 0;
  const bundle = new ProjectModelRuntimeBundle({ snapshot: snapshot(), modelInvocationProviderFactory: () => [provider("test", () => { disposed++; })] });
  const { modelProviders } = bundle.stage();
  const lease = modelProviders.acquire("test");
  let closed = false;
  const closing = bundle.dispose().then(() => { closed = true; });
  await Promise.resolve();
  assert.equal(closed, false);
  assert.equal(disposed, 0);
  assert.throws(() => modelProviders.acquire("test"));
  lease.release();
  await closing;
  assert.equal(disposed, 1);
});

test("registration failure retains unregistered ownership and the original registry releases registered providers once", async t => {
  const primary = new Error("second registration failed");
  const cleanup = [new Error("registered cleanup failed"), new Error("pending cleanup failed")];
  const disposed: string[] = [];
  const first = provider("first", () => { disposed.push("first"); throw cleanup[0]; });
  const second = provider("second", () => { disposed.push("second"); throw cleanup[1]; });
  const third = provider("third", () => { disposed.push("third"); });
  const register = ModelInvocationProviderRegistry.prototype.register;
  t.mock.method(ModelInvocationProviderRegistry.prototype, "register", function (this: ModelInvocationProviderRegistry, value: ModelInvocationProvider) {
    if (value === second) throw primary;
    return register.call(this, value);
  });
  const bundle = new ProjectModelRuntimeBundle({ snapshot: snapshot(), modelInvocationProviderFactory: () => [first, second, third] });
  assert.throws(() => bundle.stage(), error => error === primary);
  await assert.rejects(bundle.dispose(), (error: AggregateError) => {
    assert.deepEqual(error.errors, [cleanup[1], cleanup[0]]);
    return true;
  });
  assert.deepEqual(disposed, ["third", "second", "first"]);
});

test("dispose before stage prevents all factory calls and invalid borrowed runtime remains caller-owned", async () => {
  let calls = 0;
  const stopped = new ProjectModelRuntimeBundle({ snapshot: snapshot(), modelInvocationProviderFactory: () => { calls++; return []; } });
  await stopped.dispose();
  assert.throws(() => stopped.stage(), /already disposing/);
  assert.equal(calls, 0);
  let disposed = 0;
  const invalid = { dispose() { disposed++; } };
  const bundle = new ProjectModelRuntimeBundle({ snapshot: snapshot(), modelFactory: () => invalid as never });
  assert.throws(() => bundle.stage(), /ModelRuntime is missing stream/);
  await bundle.dispose();
  assert.equal(disposed, 0);
});
