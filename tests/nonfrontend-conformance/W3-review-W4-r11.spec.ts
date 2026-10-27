import assert from "node:assert/strict";
import test from "node:test";
import { ToolExecution } from "../../src/agent/loop/tools/toolExecution.js";
import { isAgentLoopResultUnknownError } from "../../src/agent/modules/transport/operationLedger.js";
import { createSidecarDefaultModuleDispatcher } from "../../src/agent/modules/transport/sidecarDefaultModuleDispatcher.js";
import { createSidecarModuleComposition } from "../../src/agent/modules/transport/sidecarHostModulePorts.js";
import { HostToolCheckpoint } from "../../src/agent/modules/checkpoint/hostToolCheckpoint.js";
import { HostSteerCommit } from "../../src/agent/modules/steer/HostSteerCommit.js";
import { createDefaultPermissionContext } from "../../src/permission/index.js";

const calls = [{ id: "first", name: "alias", input: {} }, { id: "second", name: "alias", input: {} }];
const result = (toolCallId: string) => ({ type: "success" as const, toolCallId, toolName: "canonical",
  content: [], startedAt: "now", completedAt: "now" });

test("W3 R11 native reversed complete batch never reaches observers or completion", async () => {
  let effects = 0, observed = 0, completed = 0;
  const tools = new ToolExecution({ executeAll: async () => { effects++; return [result("second"), result("first")]; } },
    () => new Date(), undefined, { onToolResults: () => { observed++; } });
  const iterator = tools.executeToolsWithEventPump(calls, {} as never, { sessionId: "s", turnId: "t", runId: "r" }, () => { completed++; });
  await assert.rejects(iterator.next(), isAgentLoopResultUnknownError);
  assert.equal(effects, 1); assert.equal(observed, 0); assert.equal(completed, 0);
});

test("W3 R11 native closing progress waits then preserves malformed late receipt uncertainty", async () => {
  let release!: () => void, completed = 0, emitted = false;
  const pending = new Promise<never>(resolve => { release = () => resolve([] as never); });
  const tools = new ToolExecution({ executeAll: () => pending }, () => new Date(), { drain: () => {
    if (emitted) return []; emitted = true;
    return [{ type: "tool_progress", toolCallId: "first", toolName: "alias", message: "running" } as never];
  } });
  const iterator = tools.executeToolsWithEventPump(calls, {} as never, { sessionId: "s", turnId: "t", runId: "r" }, () => { completed++; });
  assert.equal((await iterator.next()).done, false);
  let closed = false;
  const closing = iterator.return(undefined as never).finally(() => { closed = true; });
  await new Promise(resolve => setTimeout(resolve, 10));
  assert.equal(closed, false);
  release();
  await assert.rejects(closing, isAgentLoopResultUnknownError);
  assert.equal(completed, 0);
});

for (const operation of ["execute", "execute_batch"] as const) {
  test(`W3 R11 dispatcher ${operation} preserves canonical names and opaque receipt identity`, async () => {
    const opaque = { nested: [1, { future: true }] };
    const original = { ...result("first"), data: opaque, metadata: { extension: opaque } };
    let observed: unknown, effects = 0;
    const dispatcher = createSidecarDefaultModuleDispatcher({
      config: { provider: "p", model: "m", cwd: "/tmp", permissionMode: "default",
        permissionContext: createDefaultPermissionContext({ cwd: "/tmp", canPrompt: false }) },
      input: { turn: { sessionId: "s", turnId: "t", messages: [] } },
      modules: createSidecarModuleComposition({
        model: { async prepare({ request }) { return { request, provider: "p", model: "m" }; }, async *stream() {} },
        toolExecution: { list: () => [], executeAll: async () => { effects++; return [original]; } },
      }), checkpoint: new HostToolCheckpoint({}), steerCommit: new HostSteerCommit(undefined, message => message),
      capabilityResultObserver: { onCapabilityResults: results => { observed = results[0]; } }, planTodoHandler: async () => ({}),
    });
    try {
      const output = await dispatcher.handlers.capability!({ kind: "request", method: "module_call", messageId: "message",
        module: "capability", runId: "r", operationId: "o", requestId: "request",
        payload: { operation, toolCallId: "first", name: "alias", arguments: {}, calls: [{ toolCallId: "first", name: "alias", arguments: {} }] } });
      assert.equal(effects, 1); assert.equal(observed, original);
      assert.equal(operation === "execute" ? output : (output.results as unknown[])[0], original);
      assert.equal(original.data, opaque); assert.equal(original.toolName, "canonical");
    } finally { await dispatcher.dispose(); }
  });
}
