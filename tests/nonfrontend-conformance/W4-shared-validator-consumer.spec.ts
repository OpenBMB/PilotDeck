import assert from "node:assert/strict";
import test from "node:test";
import { ToolExecution } from "../../src/agent/loop/tools/toolExecution.js";
import { isAgentLoopResultUnknownError } from "../../src/agent/modules/transport/operationLedger.js";
import { createSidecarDefaultModuleDispatcher } from "../../src/agent/modules/transport/sidecarDefaultModuleDispatcher.js";
import { createSidecarModuleComposition } from "../../src/agent/modules/transport/sidecarHostModulePorts.js";
import { HostToolCheckpoint } from "../../src/agent/modules/checkpoint/hostToolCheckpoint.js";
import { HostSteerCommit } from "../../src/agent/modules/steer/HostSteerCommit.js";
import { createDefaultPermissionContext } from "../../src/permission/index.js";
import type { PilotDeckToolResult } from "../../src/tool/index.js";

const calls = [{ id: "call", name: "alias", input: {} }];
const valid: PilotDeckToolResult = { type: "success", toolCallId: "call", toolName: "canonical",
  content: [], startedAt: "now", completedAt: "now" };
const invalid = [
  { name: "unknown error code", results: [{ ...valid, type: "error", error: { code: "future_code", message: "invalid" } }] },
  { name: "negative image bytes", results: [{ ...valid, content: [{ type: "image", mimeType: "image/png", data: "AA==", bytes: -1 }] }] },
  { name: "mismatched call id", results: [{ ...valid, toolCallId: "other" }] },
  { name: "missing batch result", results: [] },
];
for (const entry of invalid) {
  test(`native shared validator rejects ${entry.name} before result observers`, async () => {
    let observed = 0, completed = 0, effects = 0;
    const tools = new ToolExecution({ executeAll: async () => { effects++; return entry.results as never; } }, () => new Date(), undefined,
      { onToolResults: () => { observed++; } });
    const iterator = tools.executeToolsWithEventPump(calls, {} as never, { sessionId: "s", turnId: "t", runId: "r" }, () => { completed++; });
    await assert.rejects(iterator.next(), isAgentLoopResultUnknownError);
    assert.equal(effects, 1); assert.equal(observed, 0); assert.equal(completed, 0);
  });
}

for (const operation of ["execute", "execute_batch"] as const) {
  for (const entry of invalid) test(`Module dispatcher shared validator rejects ${operation} ${entry.name} before observers`, async () => {
    let observed = 0, effects = 0;
    const permissionContext = createDefaultPermissionContext({ cwd: "/tmp", canPrompt: false });
    const dispatcher = createSidecarDefaultModuleDispatcher({
      config: { provider: "p", model: "m", cwd: "/tmp", permissionMode: "default", permissionContext },
      input: { turn: { sessionId: "s", turnId: "t", messages: [] } },
      modules: createSidecarModuleComposition({
        model: { async prepare({ request }) { return { request, provider: "p", model: "m" }; }, async *stream() {} },
        toolExecution: { list: () => [], executeAll: async () => { effects++; return entry.results as never; } },
      }), checkpoint: new HostToolCheckpoint({}), steerCommit: new HostSteerCommit(undefined, message => message),
      capabilityResultObserver: { onCapabilityResults: () => { observed++; } }, planTodoHandler: async () => ({}),
    });
    try {
      await assert.rejects(dispatcher.handlers.capability!({ kind: "request", method: "module_call", messageId: "message",
        module: "capability", runId: "r", operationId: "o", requestId: "request",
        payload: { operation, toolCallId: "call", name: "alias", arguments: {}, calls: [{ toolCallId: "call", name: "alias", arguments: {} }] } }));
      assert.equal(effects, 1); assert.equal(observed, 0);
    } finally { await dispatcher.dispose(); }
  });
}

test("native shared validator preserves canonical names and opaque payload identity", async () => {
  const opaque = { nested: [1, { future: true }] };
  const original = { ...valid, data: opaque, metadata: { extension: opaque } };
  const tools = new ToolExecution({ executeAll: async () => [original] }, () => new Date());
  const result = await tools.executeToolsWithEventPump(calls, {} as never, { sessionId: "s", turnId: "t", runId: "r" }).next();
  assert.equal(result.done, true);
  assert.equal((result.value as PilotDeckToolResult[])[0], original);
  assert.equal(original.data, opaque);
  assert.equal(original.toolName, "canonical");
});
