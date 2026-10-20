import assert from "node:assert/strict";
import test, { type TestContext } from "node:test";
import { ToolContextBuilder } from "../../../src/agent/tools/ToolContextBuilder.js";
import type { AgentLoopInput } from "../../../src/agent/loop/AgentLoopInput.js";
import { HookRuntime, type HookRuntimeRunInput } from "../../../src/extension/hooks/execution/HookRuntime.js";
import { LifecycleRuntime } from "../../../src/lifecycle/runtime/LifecycleRuntime.js";
import { PermissionRuntime } from "../../../src/permission/decision/PermissionRuntime.js";
import { createDefaultPermissionContext } from "../../../src/permission/index.js";
import { ToolRuntime } from "../../../src/tool/execution/ToolRuntime.js";
import { ToolRegistry } from "../../../src/tool/registry/ToolRegistry.js";
import { ConcurrentToolScheduler } from "../../../src/tool/scheduler/ConcurrentToolScheduler.js";

const config = { provider: "p", model: "m", cwd: "/tmp", permissionMode: "default" as const,
  permissionContext: createDefaultPermissionContext({ cwd: "/tmp", canPrompt: true }) };

function parent(sessionId: string): AgentLoopInput {
  return { turn: { sessionId, turnId: `${sessionId}-turn`, messages: [] },
    execution: { identity: { runId: `${sessionId}-run`, operationId: `${sessionId}-operation`,
      idempotencyKey: `${sessionId}-key`, operationDeadline: "2099-01-01T00:00:00Z" },
      abortSignal: new AbortController().signal, workspaceId: "workspace", storageConfigVersion: "storage" } };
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
    return hookInput.hookEventName === "PermissionRequest"
      ? JSON.stringify({ hookSpecificOutput: { hookEventName: "PermissionRequest", decision:
        hookInput.toolName === "denied" ? { behavior: "deny", message: "denied" } : { behavior: "allow" } } })
      : "{}";
  });
  const registry = new ToolRegistry();
  let effects = 0;
  for (const name of ["success", "failure", "denied"]) registry.register({ name, description: name, kind: "custom",
    inputSchema: { type: "object" }, isReadOnly: () => false, isConcurrencySafe: () => true,
    async execute() { effects++; if (name === "failure") throw new Error("original failure"); return { content: [] }; } });
  const lifecycle = new LifecycleRuntime(hooks);
  t.after(() => lifecycle.dispose());
  return { inputs, callbacks, effects: () => effects,
    scheduler: new ConcurrentToolScheduler(new ToolRuntime(registry, new PermissionRuntime(), lifecycle), registry) };
}

test("local builder carries each original host parent through natural tool hooks and callbacks", async t => {
  const s = setup(t);
  const builder = new ToolContextBuilder(config, {}, () => new Date(0));
  const parents = [parent("one"), parent("two")];
  const contexts = parents.map(input => builder.build(input));
  const forged = { sessionId: "payload", turnId: "payload", runId: "payload", operationId: "payload",
    requestId: "payload-request", messageId: "payload-message" };
  assert.equal(s.inputs.length, 0);
  for (const index of [1, 0]) {
    const input = parents[index];
    const context = contexts[index];
    const expected = { sessionId: input.turn.sessionId, turnId: input.turn.turnId,
      runId: input.execution!.identity!.runId, operationId: input.execution!.identity!.operationId,
      idempotencyKey: input.execution!.identity!.idempotencyKey };
    assert.deepEqual(context.execution, expected);
    assert.equal(Object.isFrozen(context.execution), true);
    const before: number = s.inputs.length;
    const results = await s.scheduler.executeAll(["success", "failure", "denied"].map(name => ({ id: name, name,
      input: { execution: forged, sessionId: "payload", operationId: "payload" } })), context);
    assert.deepEqual(results.map(result => result.type), ["success", "error", "error"]);
    assert.equal(s.inputs.length - before, 9);
    for (const hook of s.inputs.slice(before)) {
      assert.deepEqual(hook.execution, expected);
      assert.notEqual(hook.execution, context.execution);
      assert.equal(Object.isFrozen(hook.execution), true);
      assert.equal(hook.signal, input.execution!.abortSignal);
      assert.equal(Object.hasOwn(hook.hookInput, "execution"), false);
      assert.deepEqual((hook.hookInput.toolInput as { execution: unknown }).execution, forged);
      assert.equal(hook.execution!.requestId, undefined);
      assert.equal(hook.execution!.messageId, undefined);
    }
  }
  assert.equal(s.effects(), 4);
  assert.deepEqual(s.callbacks, s.inputs.map(input => input.hookInput.hookEventName));
  for (const event of ["PreToolUse", "PostToolUse", "PostToolUseFailure", "PermissionRequest", "PermissionDenied"] as const) {
    assert.ok(s.callbacks.includes(event), event);
  }
});

test("local natural hooks preserve missing legacy scope and snapshot only whitelisted host fields", async t => {
  const s = setup(t);
  const builder = new ToolContextBuilder(config, {}, () => new Date(0));
  const original = parent("original");
  const context = builder.build(original);
  original.execution!.identity!.operationId = "changed-after-build";
  assert.equal(context.execution!.operationId, "original-operation");
  assert.deepEqual(Object.keys(context.execution!).sort(), ["idempotencyKey", "operationId", "runId", "sessionId", "turnId"]);
  for (const input of [
    { ...original, execution: undefined },
    { ...original, execution: { ...original.execution, identity: undefined } },
    { ...original, execution: { identity: { runId: " ", operationId: "operation" } } },
    { ...original, execution: { identity: { runId: "run", operationId: "" } } },
  ]) {
    const legacy = builder.build(input);
    assert.equal(Object.hasOwn(legacy, "execution"), false);
    const results = await s.scheduler.executeAll([{ id: "legacy", name: "success", input: { execution: context.execution } }], legacy);
    assert.equal(results[0].type, "success");
  }
  assert.ok(s.inputs.every(input => input.execution === undefined));
  assert.equal(s.effects(), 4);
  const invalidKey = parent("invalid");
  invalidKey.execution!.identity!.idempotencyKey = " ";
  assert.throws(() => builder.build(invalidKey), /non-empty idempotencyKey/);
});
