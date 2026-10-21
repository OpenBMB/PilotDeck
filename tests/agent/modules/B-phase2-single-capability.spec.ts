import assert from "node:assert/strict";
import test from "node:test";
import { createHostCapabilityToolPort } from "../../../src/agent/modules/capability/hostToolPort.js";
import { HostToolCheckpoint } from "../../../src/agent/modules/checkpoint/hostToolCheckpoint.js";
import { HostSteerCommit } from "../../../src/agent/modules/steer/HostSteerCommit.js";
import { createSidecarDefaultModuleDispatcher } from "../../../src/agent/modules/transport/sidecarDefaultModuleDispatcher.js";
import { createSidecarModuleComposition } from "../../../src/agent/modules/transport/sidecarHostModulePorts.js";
import { createDefaultPermissionContext } from "../../../src/permission/index.js";
import type { ModuleCallRequest, ModuleResponse } from "../../../src/agent/modules/protocol.js";
import type { PilotDeckToolResult } from "../../../src/tool/index.js";

for (const mode of ["success", "cancelled", "pre-aborted", "unknown-response", "unknown-throw"] as const) {
  test(`single fallback through the default dispatcher preserves ${mode}`, async t => {
    const controller = new AbortController();
    const config = { provider: "p", model: "m", cwd: "/execution", permissionMode: "default" as const,
      permissionContext: createDefaultPermissionContext({ cwd: "/execution", canPrompt: false }) };
    const execution = { sessionId: "session", turnId: "turn", runId: "run", operationId: "operation",
      idempotencyKey: "key", abortSignal: controller.signal };
    const call = { id: "original-call", name: "tool", input: { value: 7 } };
    const result: PilotDeckToolResult = { type: "success", toolCallId: call.id, toolName: call.name,
      content: [{ type: "text", text: "original result" }], startedAt: "start", completedAt: "end" };
    const unknown = Object.assign(new Error("Original execution outcome unknown"), { code: "RESULT_UNKNOWN" });
    let executions = 0, moduleCalls = 0;
    const observed: Array<readonly PilotDeckToolResult[]> = [];
    const aborts: string[] = [];
    const dispatcher = createSidecarDefaultModuleDispatcher({ config,
      input: { turn: { sessionId: execution.sessionId, turnId: execution.turnId, messages: [] },
        execution: { identity: execution, abortSignal: controller.signal } },
      modules: createSidecarModuleComposition({
        model: { async prepare({ request }) { return { request, provider: "p", model: "m" }; }, async *stream() {} },
        toolExecution: { list: () => [], async executeAll(calls, context, parent) {
          executions++;
          assert.deepEqual(calls, [call]);
          assert.equal(context.cwd, config.cwd);
          assert.equal(parent.runId, execution.runId);
          assert.equal(parent.operationId, execution.operationId);
          assert.equal(parent.idempotencyKey, execution.idempotencyKey);
          assert.equal(parent.abortSignal, controller.signal);
          if (mode === "unknown-throw") throw unknown;
          if (mode === "cancelled") controller.abort("original cancellation");
          return [result];
        } },
      }),
      checkpoint: new HostToolCheckpoint({}), steerCommit: new HostSteerCommit(undefined, value => value),
      capabilityResultObserver: { async onCapabilityResults(results) { observed.push(results); } },
      planTodoHandler: async () => ({}),
    });
    t.after(() => dispatcher.dispose());
    const port = createHostCapabilityToolPort(async request => {
      moduleCalls++;
      assert.equal(request.payload.operation, "execute");
      const wire: ModuleCallRequest = { ...request, kind: "request", method: "module_call", messageId: "module-call" };
      const payload = await dispatcher.handlers.capability!(wire);
      const response: ModuleResponse = { kind: "response", messageId: "response", inReplyTo: wire.messageId,
        ok: true, payload };
      return mode === "unknown-response" ? { ...response, ok: false, outcome: "result_unknown",
        error: { message: "Transport lost execution confirmation" } } : response;
    }, { methods: ["execute"], uuid: () => "request", onAbort: reason => aborts.push(reason) });
    if (mode === "pre-aborted") controller.abort("already cancelled");
    const pending = port.executeAll([call], { sessionId: execution.sessionId, turnId: execution.turnId,
      cwd: config.cwd, permissionMode: config.permissionMode, permissionContext: config.permissionContext }, execution);
    if (mode === "success") assert.deepEqual(await pending, [result]);
    else if (mode === "cancelled" || mode === "pre-aborted") {
      await assert.rejects(pending, { message: "Tool execution cancelled." });
    } else {
      await assert.rejects(pending, error => error instanceof Error
        && (error as Error & { code: string }).code === "RESULT_UNKNOWN"
        && (mode !== "unknown-throw" || error.cause === unknown));
    }
    const expected = mode === "pre-aborted" ? 0 : 1;
    assert.equal(moduleCalls, expected);
    assert.equal(executions, expected, "single fallback must not retry execution");
    assert.deepEqual(observed, mode === "pre-aborted" || mode === "unknown-throw" ? [] : [[result]]);
    assert.deepEqual(aborts, []);
  });
}
