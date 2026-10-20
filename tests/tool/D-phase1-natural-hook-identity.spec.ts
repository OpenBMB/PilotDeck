import assert from "node:assert/strict";
import test, { type TestContext } from "node:test";
import { HookRuntime, type HookRuntimeRunInput } from "../../src/extension/hooks/execution/HookRuntime.js";
import type { HookExecutionIdentity } from "../../src/extension/hooks/protocol/input.js";
import { LifecycleRuntime } from "../../src/lifecycle/runtime/LifecycleRuntime.js";
import { PermissionRuntime } from "../../src/permission/decision/PermissionRuntime.js";
import { ToolRuntime } from "../../src/tool/execution/ToolRuntime.js";
import { ToolRegistry } from "../../src/tool/registry/ToolRegistry.js";
import { ConcurrentToolScheduler } from "../../src/tool/scheduler/ConcurrentToolScheduler.js";
import type { PilotDeckToolDefinition, PilotDeckToolRuntimeContext } from "../../src/tool/protocol/types.js";

function context(sessionId = "session"): PilotDeckToolRuntimeContext {
  return { sessionId, turnId: `${sessionId}-turn`, cwd: "/tmp", permissionMode: "default",
    permissionContext: { mode: "default", rules: { allow: [], deny: [], ask: [] }, cwd: "/tmp",
      additionalWorkingDirectories: [], canPrompt: true, bypassAvailable: false } };
}

function identity(sessionId = "session"): HookExecutionIdentity {
  return { sessionId, turnId: `${sessionId}-turn`, runId: `${sessionId}-run`,
    operationId: `${sessionId}-operation`, idempotencyKey: `${sessionId}-key` };
}

function setup(t: TestContext) {
  const events = ["PreToolUse", "PostToolUse", "PostToolUseFailure", "PermissionRequest", "PermissionDenied"] as const;
  const hooks = new HookRuntime(Object.fromEntries(events.map(event => [event, [{ hooks: [{ type: "callback", name: "natural" }] }]])));
  const inputs: HookRuntimeRunInput[] = [];
  const callbacks: string[] = [];
  const run = hooks.run.bind(hooks);
  t.mock.method(hooks, "run", async (input: HookRuntimeRunInput) => { inputs.push(input); return run(input); });
  hooks.getCallbackExecutor().register("natural", ({ hookInput }) => {
    callbacks.push(hookInput.hookEventName);
    if (hookInput.hookEventName === "PermissionRequest") {
      const name = hookInput.toolName;
      return JSON.stringify({ hookSpecificOutput: { hookEventName: "PermissionRequest", decision:
        name === "denied" ? { behavior: "deny", message: "original denied" } : { behavior: "allow" } } });
    }
    return "{}";
  });
  const registry = new ToolRegistry();
  let effects = 0;
  for (const name of ["success", "failure", "denied"]) {
    const definition: PilotDeckToolDefinition = { name, description: name, kind: "custom",
      inputSchema: { type: "object" }, isReadOnly: () => false, isConcurrencySafe: () => true,
      async execute() { effects++; if (name === "failure") throw new Error("original tool failure"); return { content: [] }; } };
    registry.register(definition);
  }
  const lifecycle = new LifecycleRuntime(hooks);
  t.after(() => lifecycle.dispose());
  const scheduler = new ConcurrentToolScheduler(new ToolRuntime(registry, new PermissionRuntime(), lifecycle), registry);
  return { scheduler, registry, inputs, callbacks, effects: () => effects };
}

test("natural scheduler tool events retain the trusted parent across success, failure and permission", async t => {
  const s = setup(t);
  const parent = identity();
  const controller = new AbortController();
  const ctx = { ...context(), execution: parent, abortSignal: controller.signal };
  const forged = { ...identity("forged"), requestId: "payload-request", messageId: "payload-message" };
  const results = await s.scheduler.executeAll(["success", "failure", "denied"].map(name => ({
    id: name, name, input: { execution: forged, sessionId: "forged", turnId: "forged", operationId: "forged" },
  })), ctx);
  assert.deepEqual(results.map(result => result.type), ["success", "error", "error"]);
  assert.equal(s.effects(), 2);
  for (const event of ["PreToolUse", "PostToolUse", "PostToolUseFailure", "PermissionRequest", "PermissionDenied"]) {
    assert.ok(s.callbacks.includes(event), event);
  }
  assert.equal(s.inputs.length, 9);
  for (const input of s.inputs) {
    assert.deepEqual(input.execution, parent);
    assert.notEqual(input.execution, parent);
    assert.equal(Object.isFrozen(input.execution), true);
    assert.equal(input.signal, controller.signal);
    assert.equal(Object.hasOwn(input.hookInput, "execution"), false);
    assert.deepEqual((input.hookInput.toolInput as { execution: unknown }).execution, forged);
    assert.equal(input.execution!.requestId, undefined);
    assert.equal(input.execution!.messageId, undefined);
  }
});

test("natural scheduler preserves legacy absence and rejects conflicting host scope before hooks or effects", async t => {
  const s = setup(t);
  const result = await s.scheduler.executeAll([{ id: "legacy", name: "success", input: { execution: identity("forged") } }], context());
  assert.equal(result[0].type, "success");
  assert.ok(s.inputs.every(input => input.execution === undefined));
  const before = s.inputs.length;
  for (const execution of [{ ...identity(), sessionId: "other" }, { ...identity(), turnId: "other" }, { ...identity(), runId: "" }]) {
    await assert.rejects(s.scheduler.executeAll([{ id: "bad", name: "success", input: {} }], { ...context(), execution }), TypeError);
  }
  assert.equal(s.inputs.length, before);
  assert.equal(s.effects(), 1);
});

test("tool admission snapshots the host identity and nested execution cannot replace it", async t => {
  const s = setup(t);
  const parent = { ...identity() };
  s.registry.register({ name: "nested", description: "nested", kind: "custom", inputSchema: { type: "object" },
    isReadOnly: () => false, isConcurrencySafe: () => false,
    async execute(_input, ctx) {
      parent.operationId = "mutated-after-admission";
      const result = await ctx.executeTool!({ id: "inner", name: "success", input: {} }, { execution: identity("forged") });
      assert.equal(result.type, "success");
      return { content: [] };
    } });
  const results = await s.scheduler.executeAll([{ id: "outer", name: "nested", input: {} }], { ...context(), execution: parent });
  assert.equal(results[0].type, "success");
  assert.equal(s.effects(), 1);
  for (const input of s.inputs) assert.deepEqual(input.execution, identity());
});
