import assert from "node:assert/strict";
import test from "node:test";
import { setImmediate as nextTurn } from "node:timers/promises";
import { ConcurrentToolScheduler } from "../../src/tool/scheduler/ConcurrentToolScheduler.js";
import { SequentialToolScheduler } from "../../src/tool/scheduler/SequentialToolScheduler.js";
import { ToolRegistry } from "../../src/tool/registry/ToolRegistry.js";
import { ToolRuntime } from "../../src/tool/execution/ToolRuntime.js";
import { validateSessionExecutionModule, SESSION_EXECUTION_MODULE_CONTRACT } from "../../src/sandbox/SessionExecutionModule.js";
import type { PilotDeckToolCall, PilotDeckToolRuntimeContext } from "../../src/tool/protocol/types.js";

function deferred() { let resolve!: () => void; const promise = new Promise<void>(done => { resolve = done; }); return { resolve, promise }; }
const calls = Object.freeze([
  Object.freeze({ id: "serial", name: "serial", input: Object.freeze({ value: 1 }) }),
  Object.freeze({ id: "safe-a", name: "safe-a", input: Object.freeze({ value: 2 }) }),
  Object.freeze({ id: "safe-b", name: "safe-b", input: Object.freeze({ value: 3 }) }),
]);
const context = Object.freeze({ sessionId: "scheduler", turnId: "turn" }) as PilotDeckToolRuntimeContext;
const result = (call: PilotDeckToolCall) => ({ type: "success" as const, toolCallId: call.id, toolName: call.name,
  content: [], startedAt: "now", completedAt: "now" });

test("W3 concurrent scheduler preserves call order, input ownership and waits for all safe calls before serial", async () => {
  const events: string[] = [], gate = deferred(), registry = new ToolRegistry();
  for (const call of calls) registry.register({ name: call.name, description: "fixture", kind: "custom", inputSchema: { type: "object" },
    isReadOnly: () => true, isConcurrencySafe: () => call.name !== "serial", execute: async () => ({ content: [] }) });
  const runtime = { execute: async (call: PilotDeckToolCall, received: PilotDeckToolRuntimeContext) => {
    assert.equal(received, context); events.push(`start:${call.id}`);
    if (call.id === "safe-a") await gate.promise;
    events.push(`end:${call.id}`); return result(call);
  } } as unknown as ToolRuntime;
  const pending = new ConcurrentToolScheduler(runtime, registry).executeAll(calls as unknown as PilotDeckToolCall[], context);
  await nextTurn(); assert.deepEqual(events, ["start:safe-a", "start:safe-b", "end:safe-b"]);
  gate.resolve(); const results = await pending;
  assert.deepEqual(results.map(item => item.toolCallId), calls.map(call => call.id));
  assert.deepEqual(events.slice(-3), ["end:safe-a", "start:serial", "end:serial"]);
  assert.deepEqual(calls.map(call => call.input.value), [1, 2, 3]); registry.dispose();
});

test("W3 concurrent scheduler drains an admitted sibling after rejection and never admits serial phase", async () => {
  const gate = deferred(), original = new Error("required failure"), registry = new ToolRegistry();
  for (const call of calls) registry.register({ name: call.name, description: "fixture", kind: "custom", inputSchema: { type: "object" },
    isReadOnly: () => true, isConcurrencySafe: () => call.name !== "serial", execute: async () => ({ content: [] }) });
  const events: string[] = [];
  const runtime = { execute: async (call: PilotDeckToolCall) => {
    events.push(call.id); if (call.id === "safe-a") throw original;
    await gate.promise; return result(call);
  } } as unknown as ToolRuntime;
  let settled = false;
  const pending = new ConcurrentToolScheduler(runtime, registry).executeAll(calls as unknown as PilotDeckToolCall[], context)
    .finally(() => { settled = true; });
  const rejected = assert.rejects(pending, error => error === original);
  await nextTurn(); assert.equal(settled, false); assert.deepEqual(events, ["safe-a", "safe-b"]);
  gate.resolve(); await rejected; assert.deepEqual(events, ["safe-a", "safe-b"]); registry.dispose();
});

test("W3 sequential scheduler stops admission on original rejection without replay", async () => {
  const events: string[] = [], original = new Error("serial failure");
  const runtime = { execute: async (call: PilotDeckToolCall) => {
    events.push(call.id); if (call.id === "safe-a") throw original; return result(call);
  } } as unknown as ToolRuntime;
  await assert.rejects(new SequentialToolScheduler(runtime).executeAll(calls as unknown as PilotDeckToolCall[], context), error => error === original);
  assert.deepEqual(events, ["serial", "safe-a"]);
});

test("W3 session module declaration validates identity version and callable required methods", () => {
  const provider = { id: "fixture", contractVersion: 1, probe: async () => ({ ready: true, providerId: "fixture" }),
    createSession: async () => { throw new Error("not invoked"); }, dispose: async () => {} };
  assert.doesNotThrow(() => validateSessionExecutionModule(provider as never));
  assert.throws(() => validateSessionExecutionModule({ ...provider, id: " " } as never), /identity/);
  assert.throws(() => validateSessionExecutionModule({ ...provider, contractVersion: 2 } as never), /version/);
  for (const method of SESSION_EXECUTION_MODULE_CONTRACT.requiredMethods) {
    assert.throws(() => validateSessionExecutionModule({ ...provider, [method]: undefined } as never), new RegExp(method));
  }
  assert.equal(SESSION_EXECUTION_MODULE_CONTRACT.replacement, "future-leases-only");
});
