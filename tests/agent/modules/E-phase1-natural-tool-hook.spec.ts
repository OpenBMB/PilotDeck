import assert from "node:assert/strict";
import test from "node:test";
import type { AgentLoopInput } from "../../../src/agent/loop/AgentLoopInput.js";
import { createSidecarModuleComposition } from "../../../src/agent/modules/transport/sidecarHostModulePorts.js";
import { createSidecarDefaultModuleDispatcher } from "../../../src/agent/modules/transport/sidecarDefaultModuleDispatcher.js";
import { HostSteerCommit } from "../../../src/agent/modules/steer/HostSteerCommit.js";
import { HostToolCheckpoint } from "../../../src/agent/modules/checkpoint/hostToolCheckpoint.js";
import { HookRuntime, type HookRuntimeRunInput } from "../../../src/extension/hooks/execution/HookRuntime.js";
import { LifecycleRuntime } from "../../../src/lifecycle/runtime/LifecycleRuntime.js";
import { createDefaultPermissionContext } from "../../../src/permission/index.js";
import { ToolRuntime } from "../../../src/tool/execution/ToolRuntime.js";
import { ToolRegistry } from "../../../src/tool/registry/ToolRegistry.js";

const parent = { runId: "host-run", operationId: "host-operation", idempotencyKey: "host-key" };
const config = { provider: "p", model: "m", cwd: "/workspace", permissionMode: "default" as const,
  permissionContext: createDefaultPermissionContext({ cwd: "/workspace", canPrompt: false }) };

for (const scenario of ["trusted", "forged-remote", "legacy-unbound"] as const) {
  test(`sidecar natural ToolRuntime hooks preserve host identity: ${scenario}`, async t => {
    const hooks = new HookRuntime({
      PreToolUse: [{ hooks: [{ type: "callback", name: "effect" }] }],
      PostToolUse: [{ hooks: [{ type: "callback", name: "effect" }] }],
    });
    const lifecycle = new LifecycleRuntime(hooks);
    t.after(() => lifecycle.dispose());
    const seen: HookRuntimeRunInput[] = [];
    const externalInputs: Record<string, unknown>[] = [];
    const run = hooks.run.bind(hooks);
    t.mock.method(hooks, "run", async (input: HookRuntimeRunInput) => { seen.push(input); return run(input); });
    hooks.getCallbackExecutor().register("effect", ({ hookInput }) => { externalInputs.push(hookInput); return "{}"; });
    let effects = 0;
    const registry = new ToolRegistry();
    registry.register({ name: "e_effect", description: "E natural hook fixture", kind: "custom",
      inputSchema: { type: "object" }, isReadOnly: () => true, isConcurrencySafe: () => true,
      execute: async () => { effects++; return { content: [] }; } });
    const runtime = new ToolRuntime(registry, { decide: async () => ({ type: "allow",
      reason: { type: "runtime", message: "fixture" } }) }, lifecycle);
    const input: AgentLoopInput = { turn: { sessionId: "host-session", turnId: "host-turn", messages: [] },
      ...(scenario === "legacy-unbound" ? {} : { execution: { identity: parent } }) };
    const modules = createSidecarModuleComposition({
      model: { prepare: async () => ({ request: { provider: "p", model: "m", messages: [] }, provider: "p", model: "m" }),
        async *stream() {} },
      toolExecution: { list: () => registry.list(), executeAll: (calls, context) => Promise.all(calls.map(call => runtime.execute(call, context))) },
    });
    const dispatcher = createSidecarDefaultModuleDispatcher({ config, input, modules,
      checkpoint: new HostToolCheckpoint({}), steerCommit: new HostSteerCommit(undefined, value => value),
      capabilityResultObserver: { onCapabilityResults: async () => {} }, planTodoHandler: async () => ({}) });
    t.after(() => dispatcher.dispose());
    const forged = { sessionId: "foreign", turnId: "foreign", runId: "foreign", operationId: "foreign", idempotencyKey: "foreign" };
    const remote = scenario === "trusted" ? {} : { ...forged, execution: forged };
    const response = await dispatcher.handlers.capability!({ kind: "request", method: "module_call", module: "capability",
      messageId: "wire-message", requestId: "wire-request", runId: "wire-run", operationId: "wire-operation",
      idempotencyKey: "wire-key", payload: { operation: "execute", context: remote,
        toolCallId: "tool-call", name: "e_effect", arguments: { execution: forged } } });
    assert.equal(response.type, "success");
    assert.equal(effects, 1);
    assert.deepEqual(seen.map(value => value.event), ["PreToolUse", "PostToolUse"]);
    assert.equal(externalInputs.length, 2);
    for (const value of seen) {
      assert.equal(value.hookInput.sessionId, "host-session");
      if (scenario === "legacy-unbound") assert.equal(value.execution, undefined);
      else {
        assert.deepEqual(value.execution, { sessionId: "host-session", turnId: "host-turn", ...parent });
        assert.equal(Object.isFrozen(value.execution), true);
      }
    }
    for (const value of externalInputs) assert.equal(Object.hasOwn(value, "execution"), false);
  });
}
