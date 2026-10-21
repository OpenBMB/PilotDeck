import assert from "node:assert/strict";
import test from "node:test";
import { createHostCapabilityToolPort } from "../../../src/agent/modules/capability/hostToolPort.js";
import { createSidecarModuleComposition } from "../../../src/agent/modules/transport/sidecarHostModulePorts.js";
import { createSidecarDefaultModuleDispatcher } from "../../../src/agent/modules/transport/sidecarDefaultModuleDispatcher.js";
import { HostToolCheckpoint } from "../../../src/agent/modules/checkpoint/hostToolCheckpoint.js";
import { HostSteerCommit } from "../../../src/agent/modules/steer/HostSteerCommit.js";
import { createDefaultPermissionContext, PermissionRuntime } from "../../../src/permission/index.js";
import { ToolRegistry } from "../../../src/tool/registry/ToolRegistry.js";
import { ToolRuntime } from "../../../src/tool/execution/ToolRuntime.js";
import type { ModuleCallRequest } from "../../../src/agent/modules/protocol.js";

test("legacy single execute consumer reaches the original dispatcher with explicit and absent method catalogs", async t => {
  const permissionContext = createDefaultPermissionContext({ cwd: "/tmp", canPrompt: false });
  const context = { sessionId: "host-session", turnId: "host-turn", cwd: "/tmp",
    permissionMode: "default" as const, permissionContext };
  const parent = { runId: "host-run", operationId: "host-operation", idempotencyKey: "host-key" };
  let effects = 0;
  const registry = new ToolRegistry();
  registry.register({ name: "legacy_read", description: "fixed local read", kind: "custom",
    inputSchema: { type: "object" }, isReadOnly: () => true, isConcurrencySafe: () => true,
    async execute(_input, actual) {
      effects++;
      assert.equal(actual.sessionId, context.sessionId);
      assert.equal(actual.turnId, context.turnId);
      return { content: [{ type: "text", text: "original result" }] };
    } });
  const runtime = new ToolRuntime(registry, new PermissionRuntime());
  let observed = 0;
  const dispatcher = createSidecarDefaultModuleDispatcher({
    config: { provider: "p", model: "m", cwd: "/tmp", permissionMode: "default", permissionContext },
    input: { turn: { sessionId: context.sessionId, turnId: context.turnId, messages: [] }, execution: { identity: parent } },
    modules: createSidecarModuleComposition({
      model: { async prepare({ request }) { return { request, provider: "p", model: "m" }; }, async *stream() {} },
      toolExecution: { list: () => registry.list(), executeAll: (calls, actual) => Promise.all(calls.map(call => runtime.execute(call, actual))) },
    }),
    checkpoint: new HostToolCheckpoint({}), steerCommit: new HostSteerCommit(undefined, value => value),
    capabilityResultObserver: { async onCapabilityResults() { observed++; } }, planTodoHandler: async () => ({}),
  });
  t.after(() => dispatcher.dispose());
  const requests: ModuleCallRequest[] = [];
  for (const methods of [["execute"] as const, undefined]) {
    const port = createHostCapabilityToolPort(async request => {
      const call: ModuleCallRequest = { ...request, kind: "request", method: "module_call", messageId: `message-${requests.length}` };
      requests.push(call);
      const payload = await dispatcher.handlers.capability!(call);
      return { kind: "response", messageId: `response-${requests.length}`, inReplyTo: call.messageId, ok: true, payload };
    }, { tools: registry.list(), ...(methods ? { methods: [...methods] } : {}) });
    const [result] = await port.executeAll([{ id: `call-${requests.length}`, name: "legacy_read", input: {} }], context,
      { sessionId: context.sessionId, turnId: context.turnId, ...parent });
    assert.equal(result.type, "success");
    assert.deepEqual(result.content, [{ type: "text", text: "original result" }]);
  }
  assert.equal(effects, 2);
  assert.equal(observed, 2);
  assert.equal(requests.length, 2);
  for (const request of requests) {
    assert.equal(request.payload.operation, "execute");
    assert.equal(request.runId, parent.runId);
    assert.equal(request.operationId, parent.operationId);
    assert.equal(request.idempotencyKey, parent.idempotencyKey);
  }
});
