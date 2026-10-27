import assert from "node:assert/strict";
import test from "node:test";
import { GatewayRuntimeRefreshBundle } from "../../src/cli/GatewayRuntimeRefreshBundle.js";
import { LocalGatewayLifecycleBundle } from "../../src/cli/LocalGatewayLifecycleBundle.js";

test("local Gateway shutdown drains admitted config refresh before dependent registry release", async () => {
  let listener: ((event: any) => void) | undefined;
  let release!: () => void; const gate = new Promise<void>(resolve => { release = resolve; });
  let entered!: () => void; const started = new Promise<void>(resolve => { entered = resolve; });
  const events: string[] = [];
  const refresh = new GatewayRuntimeRefreshBundle({
    configStore: { subscribe(callback) { listener = callback; return () => { listener = undefined; }; }, async reload() {} },
    registry: { async reload() { events.push("refresh:start"); entered(); await gate; events.push("refresh:end"); }, invalidate() {} },
    memoryMaintenance: { schedule() {} }, getRouter: () => ({ markAllDirty() { events.push("router:dirty"); return 0; },
      markProjectDirty() { return 0; }, cachedSessionCount() { return 0; }, snapshotSession() { return undefined; } }),
    projectRoot: "/project", memoryDiagnosticsEnabled: false, logMemoryDiagnostic() {}, summarizeMessages() { return {}; }, log() {},
  });
  refresh.attach();
  listener!({ changedPaths: ["agent.model"], changeClasses: ["hot-reload"] }); await started;
  const lifecycle = new LocalGatewayLifecycleBundle({ gateway: { dispose() { events.push("gateway:seal"); } },
    subagentManager: { async dispose() {} }, subagentProviders: { async dispose() {} },
    registry: { async disposeSessionMcpRuntimes() {}, async disposeProjectRuntimes() { events.push("registry:release"); } },
    telemetry: { async dispose() {} }, stopConfigWatching() {}, stopExtensionWatching() {},
    disposeRuntimeRefresh: () => refresh.dispose(), warn() {},
  });
  const stopping = lifecycle.dispose(); assert.equal(lifecycle.dispose(), stopping);
  await new Promise<void>(resolve => setImmediate(resolve));
  const releasedBeforeDrain = events.includes("registry:release");
  assert.equal(listener, undefined);
  await assert.rejects(refresh.reloadConfig(), /disposed/);
  await assert.rejects(refresh.reloadExtensions(), /disposed/);
  assert.throws(() => refresh.attach(), /disposed/);
  release(); await stopping;
  assert.equal(releasedBeforeDrain, false);
  assert.ok(events.indexOf("registry:release") > events.indexOf("refresh:end"));
});

test("failed admitted refresh keeps one rejected drain and prevents dependent release", async () => {
  let listener: ((event: any) => void) | undefined;
  let reject!: (error: Error) => void;
  const gate = new Promise<void>((_resolve, fail) => { reject = fail; });
  const original = new Error("reload failed");
  const refresh = new GatewayRuntimeRefreshBundle({
    configStore: { subscribe(callback) { listener = callback; return () => { listener = undefined; }; }, async reload() {} },
    registry: { reload: () => gate, invalidate() {} }, memoryMaintenance: { schedule() {} }, getRouter: () => undefined,
    projectRoot: "/project", memoryDiagnosticsEnabled: false, logMemoryDiagnostic() {}, summarizeMessages() { return {}; }, log() {}, warn() {},
  });
  refresh.attach(); listener!({ changedPaths: ["agent.model"], changeClasses: ["hot-reload"] });
  await new Promise<void>(resolve => setImmediate(resolve));
  let released = 0;
  const lifecycle = new LocalGatewayLifecycleBundle({ gateway: {}, subagentManager: { async dispose() {} },
    subagentProviders: { async dispose() {} }, registry: { async disposeSessionMcpRuntimes() {}, async disposeProjectRuntimes() { released++; } },
    telemetry: { async dispose() {} }, stopConfigWatching() {}, stopExtensionWatching() {},
    disposeRuntimeRefresh: () => refresh.dispose(), warn() {},
  });
  const stopping = lifecycle.dispose(); const draining = refresh.dispose(); assert.equal(refresh.dispose(), draining);
  reject(original);
  await assert.rejects(draining, (error: AggregateError) => error.errors.includes(original));
  await assert.rejects(stopping, (error: AggregateError) => error.errors.some(item => item.errors?.includes(original)));
  assert.equal(released, 0); assert.equal(lifecycle.dispose(), stopping);
});
