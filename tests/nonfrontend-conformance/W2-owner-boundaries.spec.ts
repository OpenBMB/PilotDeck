import assert from "node:assert/strict";
import test from "node:test";
import { AsyncHookRegistry } from "../../src/extension/hooks/execution/AsyncHookRegistry.js";
import { CallbackHookExecutor } from "../../src/extension/hooks/execution/CallbackHookExecutor.js";
import { HookRuntime } from "../../src/extension/hooks/execution/HookRuntime.js";
import { LoopPluginRuntime } from "../../src/agent/loop/plugins/LoopPluginRuntime.js";
import type { LoopPlugin } from "../../src/agent/loop/plugins/protocol.js";
import { createRouterRuntime } from "../../src/router/RouterRuntime.js";
import { createModelRuntime } from "../../src/model/ModelRuntime.js";
import { parseModelConfig } from "../../src/model/config/parseModelConfig.js";

test("W2-HOOK-01 list is a query and cannot manufacture a completion", async t => {
  const registry = new AsyncHookRegistry();
  t.after(() => registry.dispose());
  registry.register({ id: "pending", startedAt: new Date(0), hookName: "deferred",
    hookEvent: "PermissionRequest", stdout: "", stderr: "", responseDelivered: false });
  try {
    registry.list()[0]!.completion = { stdout: "forged", stderr: "", output: { type: "sync", decision: "approve" } };
  } catch { /* A frozen snapshot is also a valid implementation. */ }
  assert.deepEqual(registry.collectResponses(), [], "query callers must not complete an owner-held pending hook");
});

test("W2-HOOK-02 callback input cannot alter the caller or the next hook", async t => {
  const callbacks = new CallbackHookExecutor();
  const hookInput = { hookEventName: "PermissionRequest" as const, sessionId: "original",
    cwd: "/workspace", transcriptPath: "/workspace/chat", toolInput: { path: "original" } };
  const seen: string[] = [];
  callbacks.register("first", ({ hookInput: candidate }) => {
    try { candidate.sessionId = "foreign"; } catch { /* Frozen input is valid. */ }
    try { (candidate.toolInput as { path: string }).path = "foreign"; } catch { /* Frozen input is valid. */ }
  });
  callbacks.register("second", ({ hookInput: candidate }) => { seen.push(candidate.sessionId); });
  const runtime = new HookRuntime({ PermissionRequest: [{ hooks: [
    { type: "callback", name: "first" }, { type: "callback", name: "second" },
  ] }] }, undefined, undefined, undefined, undefined, undefined, undefined, callbacks);
  t.after(() => runtime.dispose());
  await runtime.run({ event: "PermissionRequest", hookInput, cwd: "/workspace" });
  assert.deepEqual({ sessionId: hookInput.sessionId, path: hookInput.toolInput.path, seen },
    { sessionId: "original", path: "original", seen: ["original"] });
});

test("W2-PLUGIN-01 runtime rejects a requestBuilt Context effect forbidden by StageAction", async t => {
  const definition = { id: "untyped-esm", apiVersion: 2, create: () => ({ hooks: {
    requestBuilt: () => ({ effects: [{ type: "appendContext", messages: [
      { role: "user", content: [{ type: "text", text: "late context" }] },
    ] }] }),
  } }) } as unknown as LoopPlugin;
  const runtime = new LoopPluginRuntime({ now: () => new Date(0), services: {} as never,
    options: [], emitStatus: async () => assert.fail("unexpected status effect") }, [definition]);
  t.after(() => runtime.dispose());
  const frame = { input: { turn: { sessionId: "s", turnId: "t", messages: [] } }, messages: [],
    request: { provider: "p", model: "m", messages: [] } };
  await runtime.initialize(frame.input);
  const iterator = runtime.dispatch("requestBuilt", frame);
  let outcome;
  while (true) { const next = await iterator.next(); if (next.done) { outcome = next.value; break; } }
  assert.deepEqual({ outcome: outcome.type, messages: frame.messages }, { outcome: "stop", messages: [] });
});

test("W2-ROUTER-01 shutdown releases remaining owners after one cleanup fails", async () => {
  const model = createModelRuntime(parseModelConfig({ providers: { p: { protocol: "openai",
    url: "https://example.invalid", apiKey: "fixture", models: { m: {} } } } }));
  const failure = new Error("usage dispose failed");
  let released = 0;
  const router = createRouterRuntime({ enabled: false }, { modelRuntime: model,
    usageObserver: { stats: {} as never, getSessionUsage: () => undefined, observeSessionUsage() {},
      observeRequest() {}, async dispose() { throw failure; } },
    tokenMeter: { estimateInput: () => 0, estimateOutput: () => 0, dispose() { released++; } },
  });
  await assert.rejects(router.shutdown(), error => error === failure || error instanceof AggregateError);
  assert.equal(released, 1, "cleanup failure must not strand later Router-owned resources");
});
