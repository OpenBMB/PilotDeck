import assert from "node:assert/strict";
import test from "node:test";
import { GatewayToolResultArtifactStore } from "../../src/gateway/client/GatewayToolResultArtifactStore.js";
import { GatewayAgentEventProjector } from "../../src/gateway/client/GatewayAgentEventProjector.js";
import { InProcessGateway } from "../../src/gateway/client/InProcessGateway.js";
import { LocalGatewayLifecycleBundle } from "../../src/cli/LocalGatewayLifecycleBundle.js";
import { LocalGatewayBootResources } from "../../src/cli/LocalGatewayBootResources.js";

function deferred<T>() { let resolve!: (value: T) => void; const promise = new Promise<T>(done => { resolve = done; }); return { promise, resolve }; }
const flush = () => new Promise<void>(resolve => setImmediate(resolve));
const input = { sessionId: "session", turnId: "turn", toolCallId: "tool", text: "original result" };
function event(toolCallId = "tool") { return { runId: "run", event: { type: "tool_result", sessionId: "session", turnId: "turn", result: {
  type: "success", toolCallId, toolName: "bash", content: [{ type: "text", text: "original result".repeat(500) }], startedAt: "2026-10-23T00:00:00.000Z", completedAt: "2026-10-23T00:00:01.000Z",
} } } as any; }
function lifecycle(gateway: any, events: string[]) {
  return new LocalGatewayLifecycleBundle({ gateway,
    subagentManager: { async dispose() { events.push("subagents"); } }, subagentProviders: { async dispose() {} },
    router: { async shutdown() { events.push("router"); } }, registry: { async disposeSessionMcpRuntimes() {}, async disposeProjectRuntimes() {} },
    telemetry: { async dispose() { events.push("telemetry"); } }, stopConfigWatching() {}, stopExtensionWatching() {}, warn() {},
  });
}

for (const phase of ["directory", "write"]) for (const outcome of ["success", "failure", "abort"]) test(`Artifact close seals admission and drains original ${phase}, ${outcome}`, async () => {
  const gate = deferred<void>(); const entered = deferred<void>(); let directories = 0; let writes = 0;
  const operation = async () => { entered.resolve(); await gate.promise; if (outcome === "failure") throw new Error("original advisory failure"); if (outcome === "abort") throw new DOMException("original cancellation", "AbortError"); };
  const store = new GatewayToolResultArtifactStore({ rootDir: "/controlled/unopened-preview", thresholdBytes: 0,
    async createDirectory() { directories++; if (phase === "directory") await operation(); },
    async writeText() { writes++; if (phase === "write") await operation(); } });
  assert.ok(store.persist(input)); await entered.promise;
  // The compatibility branch preserves the pre-fix missing-drain observation.
  const close = () => (store as any).close?.() ?? Promise.resolve();
  const first = close(); const second = close(); let closed = false; void first.then(() => { closed = true; });
  try {
    await flush(); assert.equal(closed, false, "close must wait admitted directory/write settlement"); assert.equal(first, second);
    assert.equal(store.persist({ ...input, toolCallId: "late" }), undefined, "closed best-effort store returns no advisory path");
    gate.resolve(); await first; assert.equal(directories, 1); assert.equal(writes, phase === "directory" && outcome !== "success" ? 0 : 1);
    assert.equal((store as any).pendingWrites.size, 0);
  } finally { gate.resolve(); await first; await flush(); }
});

for (const phase of ["directory", "write"]) test(`Original local Gateway shutdown waits its default owned store ${phase}`, async () => {
  const gateway = new InProcessGateway({} as any);
  const projector = (gateway as any).agentEventProjector;
  const store = projector.toolResultArtifacts;
  const gate = deferred<void>(); const entered = deferred<void>(); const events: string[] = [];
  store.createDirectory = async () => { if (phase === "directory") { entered.resolve(); await gate.promise; } };
  store.writeText = async () => { if (phase === "write") { entered.resolve(); await gate.promise; } events.push("write:settled"); };
  const frames = projector.project(event()); assert.equal(frames[0].ok, true); assert.ok(frames[0].resultPath); await entered.promise;
  const owner = lifecycle(gateway, events); const first = owner.dispose(); const second = owner.dispose(); let disposed = false; void first.then(() => { disposed = true; });
  try {
    await flush(); assert.equal(disposed, false, "local async owner must wait its default store"); assert.equal(first, second); assert.deepEqual(events, []);
    const late = projector.project(event("late")); assert.equal(late[0].ok, true); assert.equal(late[0].resultPath, undefined);
    gate.resolve(); await first; assert.ok(events.indexOf("write:settled") < events.indexOf("router")); assert.ok(events.indexOf("router") < events.indexOf("telemetry"));
  } finally { gate.resolve(); await first; await flush(); }
});

test("Standalone projector owns only its default store and preserves tool completion after close", async () => {
  const projector = new GatewayAgentEventProjector(); const store = (projector as any).toolResultArtifacts;
  store.createDirectory = async () => {}; store.writeText = async () => {};
  const closing = (projector as any).close(); assert.equal(store.persist({ ...input, text: input.text.repeat(500) }), undefined); await closing;
  const frames = projector.project(event()); assert.equal((frames[0] as any).ok, true); assert.equal((frames[0] as any).resultPath, undefined);
});

test("Two Gateways borrow one store: closing one drains its snapshot without sealing the other", async () => {
  const gates = [deferred<void>(), deferred<void>()]; const entered = [deferred<void>(), deferred<void>()]; let writes = 0;
  const store = new GatewayToolResultArtifactStore({ thresholdBytes: 0, async createDirectory() {}, async writeText() { const index = writes++; entered[index].resolve(); await gates[index].promise; } });
  const first = new InProcessGateway({} as any, { toolResultArtifacts: store }); const second = new InProcessGateway({} as any, { toolResultArtifacts: store });
  const originalClose = store.close.bind(store); let closes = 0; (store as any).close = () => { closes++; return originalClose(); };
  (first as any).agentEventProjector.project(event()); await entered[0].promise;
  const closing = first.disposeAsync(); assert.equal(closing, first.disposeAsync()); let closed = false; void closing.then(() => { closed = true; });
  try {
    await flush(); assert.equal(closed, false); assert.equal(closes, 0);
    const frames = (second as any).agentEventProjector.project(event("second")); assert.ok(frames[0].resultPath); await entered[1].promise;
    gates[0].resolve(); await closing; assert.equal(closed, true); assert.equal(closes, 0, "borrowed store must not be sealed/disposed");
    assert.equal((first as any).agentEventProjector.project(event("late"))[0].resultPath, undefined);
    gates[1].resolve(); await second.disposeAsync(); assert.equal(closes, 0);
  } finally { gates.forEach(gate => gate.resolve()); await closing; await second.disposeAsync(); await store.close(); }
});

test("Persist-only injected store remains compatible and borrowed with explicitly unavailable drain", async () => {
  let calls = 0; const store = { persist() { calls++; return "/controlled/advisory"; } };
  const gateway = new InProcessGateway({} as any, { toolResultArtifacts: store }); const projector = (gateway as any).agentEventProjector;
  assert.equal(projector.project(event())[0].resultPath, "/controlled/advisory");
  assert.equal(gateway.dispose(), undefined, "legacy API remains synchronous void"); await gateway.disposeAsync();
  assert.equal(projector.project(event("late"))[0].resultPath, undefined); assert.equal(calls, 1);
  assert.equal(store.persist(), "/controlled/advisory", "another consumer retains borrowed store admission");
});

for (const fail of [false, true]) test(`Injected projector is borrowed and async owner waits only optional drain, fail=${fail}`, async () => {
  const gate = deferred<void>(); let drains = 0; let closes = 0; const original = new Error("original projector drain failure");
  const projector = { project() { return []; }, async drain() { drains++; await gate.promise; if (fail) throw original; }, async close() { closes++; } };
  const gateway = new InProcessGateway({} as any, { agentEventProjector: projector });
  assert.equal(gateway.dispose(), undefined); const first = gateway.disposeAsync(); const second = gateway.disposeAsync();
  const observed = first.then(() => undefined, error => error); let settled = false; void observed.then(() => { settled = true; });
  try {
    await flush(); assert.equal(settled, false); assert.equal(first, second); assert.equal(drains, 1); assert.equal(closes, 0);
    gate.resolve(); assert.equal(await observed, fail ? original : undefined); assert.equal(await second.then(() => undefined, error => error), fail ? original : undefined);
  } finally { gate.resolve(); await observed; }
});

test("Store non-sealing drain captures admitted operations and permits later consumers", async () => {
  const gates = [deferred<void>(), deferred<void>()]; const entered = [deferred<void>(), deferred<void>()]; let writes = 0;
  const store = new GatewayToolResultArtifactStore({ thresholdBytes: 0, async createDirectory() {}, async writeText() { const index = writes++; entered[index].resolve(); await gates[index].promise; } });
  store.persist(input); await entered[0].promise; const draining = store.drain();
  assert.ok(store.persist({ ...input, toolCallId: "second" })); await entered[1].promise;
  try { gates[0].resolve(); await draining; assert.equal((store as any).pendingWrites.size, 1); }
  finally { gates.forEach(gate => gate.resolve()); await store.close(); }
});

test("Reentrant projector and Gateway close observe the same published completion", async () => {
  const gate = deferred<void>(); let reentrantProjector: Promise<void> | undefined; let reentrantGateway: Promise<void> | undefined; let drains = 0;
  let projector!: GatewayAgentEventProjector; let gateway!: InProcessGateway;
  const store = { persist() { return undefined; }, drain() {
    drains++; reentrantProjector = projector.close(); reentrantGateway = gateway.disposeAsync(); return gate.promise;
  } };
  projector = new GatewayAgentEventProjector({ toolResultArtifacts: store });
  gateway = new InProcessGateway({} as any, { agentEventProjector: { project: input => projector.project(input), drain: () => projector.close() } });
  const closing = gateway.disposeAsync();
  try { assert.equal(reentrantGateway, closing); assert.equal(reentrantProjector, projector.close()); assert.equal(drains, 1); gate.resolve(); await closing; }
  finally { gate.resolve(); await closing; }
});

for (const syncFirst of [false, true]) test(`Async Gateway close retains original synchronous and drain failures, legacyFirst=${syncFirst}`, async () => {
  const primary = new Error("original synchronous dispose failure"); const secondary = new Error("original borrowed drain failure");
  let disposals = 0; let drains = 0;
  const gateway = new InProcessGateway({} as any, { turnReplacementCoordinator: { dispose() { disposals++; throw primary; } } as any,
    agentEventProjector: { project() { return []; }, async drain() { drains++; throw secondary; } } });
  if (syncFirst) assert.throws(() => gateway.dispose(), error => error === primary);
  const first = gateway.disposeAsync(); assert.equal(first, gateway.disposeAsync());
  await assert.rejects(first, error => error instanceof AggregateError && error.cause === primary && error.errors[0] === primary && error.errors[1] === secondary);
  assert.equal(disposals, 1); assert.equal(drains, 1);
});

test("Local Gateway async drain failure is shared and retains dependent resources", async () => {
  const gate = deferred<void>(); const original = new Error("original injected drain failure"); const events: string[] = [];
  const gateway = new InProcessGateway({} as any, { agentEventProjector: { project() { return []; }, async drain() { await gate.promise; throw original; } } });
  const owner = lifecycle(gateway, events); const first = owner.dispose(); const observed = first.then(() => undefined, error => error);
  assert.equal(first, owner.dispose()); gate.resolve(); const failure = await observed;
  assert.ok(failure instanceof AggregateError); assert.equal(failure.errors[0], original); assert.deepEqual(events, []);
});

test("Boot inventory commit transfers the actual Gateway async close into its original owner", async () => {
  const resources = new LocalGatewayBootResources({ warn() {} }); const events: string[] = [];
  resources.ownTelemetry({ async dispose() { events.push("telemetry"); } });
  resources.ownSubagentRuntime({ async dispose() {}, manager: { async dispose() { events.push("manager"); } }, providers: { async dispose() {} } });
  resources.ownRegistry({ async disposeSessionMcpRuntimes() {}, async disposeProjectRuntimes() {} });
  resources.ownConfigWatcher(() => {}); resources.ownExtensionWatcher(() => {}); resources.ownRuntimeRefresh({ dispose() {} });
  resources.ownRouter({ async shutdown() { events.push("router"); } });
  const gateway = new InProcessGateway({} as any); const projector = (gateway as any).agentEventProjector; const store = projector.toolResultArtifacts;
  const gate = deferred<void>(); const entered = deferred<void>();
  store.createDirectory = async () => {}; store.writeText = async () => { entered.resolve(); await gate.promise; events.push("write"); };
  projector.project(event()); await entered.promise; const owner = resources.commit({ gateway }); const closing = owner.dispose();
  try { await flush(); assert.deepEqual(events, []); gate.resolve(); await closing; assert.deepEqual(events, ["write", "manager", "router", "telemetry"]); await resources.rollback(); }
  finally { gate.resolve(); await closing; }
});

test("Owned Gateway shutdown keeps original tool success when advisory write rejects", async () => {
  const gateway = new InProcessGateway({} as any); const projector = (gateway as any).agentEventProjector; const store = projector.toolResultArtifacts;
  const gate = deferred<void>(); const entered = deferred<void>(); const events: string[] = [];
  store.createDirectory = async () => {}; store.writeText = async () => { entered.resolve(); await gate.promise; throw new Error("original advisory failure"); };
  const frames = projector.project(event()); assert.equal(frames[0].ok, true); await entered.promise;
  const closing = lifecycle(gateway, events).dispose();
  try { await flush(); assert.deepEqual(events, []); gate.resolve(); await closing; assert.deepEqual(events, ["subagents", "router", "telemetry"]); assert.equal(frames[0].ok, true); }
  finally { gate.resolve(); await closing; }
});
