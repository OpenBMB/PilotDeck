import assert from "node:assert/strict";
import test from "node:test";
import type { AuxiliaryModelOwnerFactory, AuxiliaryModelPort } from "../../../src/agent/loop/AgentTurnCapabilities.js";
import type { AgentLoopInput } from "../../../src/agent/loop/AgentLoopInput.js";
import type { ModelExecutionContext, ModuleCallRequest } from "../../../src/agent/modules/protocol.js";
import { createSidecarModuleComposition } from "../../../src/agent/modules/transport/sidecarHostModulePorts.js";
import { createSidecarDefaultModuleDispatcher } from "../../../src/agent/modules/transport/sidecarDefaultModuleDispatcher.js";
import { AgentLoopSidecarServer } from "../../../src/agent/modules/transport/agentLoopSidecarServer.js";
import { AgentLoopSidecarTcpServer } from "../../../src/agent/modules/transport/tcpAgentLoopSidecarServer.js";
import { createTcpAgentLoopSidecarConnectionFactory } from "../../../src/agent/modules/transport/tcpAgentLoopSidecarConnection.js";
import { createAgentLoopSidecarRuntimeFactory } from "../../../src/agent/modules/transport/agentLoopSidecarClient.js";
import { HostSteerCommit } from "../../../src/agent/modules/steer/HostSteerCommit.js";
import { HostToolCheckpoint } from "../../../src/agent/modules/checkpoint/hostToolCheckpoint.js";
import { createDefaultPermissionContext } from "../../../src/permission/index.js";
import { RuntimeObservation } from "../../../src/agent/runtime/observation/RuntimeObservation.js";

const request = { provider: "p", model: "m", messages: [] };
const config = { provider: "p", model: "m", cwd: "/workspace", permissionMode: "default" as const,
  permissionContext: createDefaultPermissionContext({ cwd: "/workspace", canPrompt: false }) };
const model = { prepare: async () => ({ request, provider: "p", model: "m" }), async *stream() {} };
const forged = { sessionId: "foreign", turnId: "foreign", runId: "foreign", operationId: "foreign",
  invocationId: "foreign", operationDeadline: "1900-01-01T00:00:00Z", model: { stream: "remote" },
  runtimeCorrelation: { traceId: "foreign", spanId: "foreign" } };

function call(operation: "execute" | "execute_batch"): ModuleCallRequest {
  return { kind: "request", messageId: "call", method: "module_call", module: "capability",
    runId: "foreign", operationId: "foreign", requestId: "request", idempotencyKey: "foreign",
    payload: { operation, context: forged, ...(operation === "execute_batch"
      ? { calls: [{ toolCallId: "tool", name: "helper", arguments: {} }] }
      : { toolCallId: "tool", name: "helper", arguments: {} }) } };
}

test("tool dispatcher binds single and batch auxiliary models only to their host parent execution", async () => {
  const parents: ModelExecutionContext[] = [];
  let legacy = 0, sends = 0;
  const auxiliary: AuxiliaryModelPort = {
    stream() { throw new Error("unbound native stream"); },
    forTurn() { legacy++; throw new Error("must not downgrade to forTurn"); },
    forExecution(parent) {
      parents.push(parent);
      return { async *stream() { sends++; yield { type: "message_end", finishReason: "stop" }; } };
    },
  };
  for (const key of ["one", "two"]) {
    const controller = new AbortController();
    const sink = {} as NonNullable<AgentLoopInput["host"]>["invocationLogSink"];
    const observation = new RuntimeObservation({ traceId: key, spanId: key });
    const input: AgentLoopInput = { turn: { sessionId: key, turnId: `${key}-turn`, messages: [] },
      execution: { identity: { runId: `${key}-run`, operationId: `${key}-operation`, idempotencyKey: `${key}-key`,
        operationDeadline: "2099-01-01T00:00:00Z" }, abortSignal: controller.signal, workspaceId: key, storageConfigVersion: key },
      host: { invocationLogSink: sink, observation } };
    const modules = createSidecarModuleComposition({ model, auxiliaryModel: auxiliary,
      toolExecution: { list: () => [], async executeAll(calls, context, execution) {
        assert.equal(context.sessionId, key);
        assert.equal(context.turnId, `${key}-turn`);
        assert.equal(context.abortSignal, controller.signal);
        assert.equal(parents.at(-1), execution);
        for await (const _event of context.model!.stream(request)) {}
        return calls.map(tool => ({ type: "success" as const, toolCallId: tool.id, toolName: tool.name,
          content: [], startedAt: "now", completedAt: "now" }));
      } } });
    const dispatcher = createSidecarDefaultModuleDispatcher({ config, input, modules, checkpoint: new HostToolCheckpoint({}),
      steerCommit: new HostSteerCommit(undefined, value => value), capabilityResultObserver: { onCapabilityResults: async () => {} },
      planTodoHandler: async () => ({}) });
    try {
      assert.equal(parents.length, key === "one" ? 0 : 2, "composition does not bind auxiliary models");
      await dispatcher.handlers.capability!(call("execute"));
      await dispatcher.handlers.capability!(call("execute_batch"));
      for (const parent of parents.slice(-2)) {
        assert.deepEqual([parent.sessionId, parent.turnId, parent.runId, parent.operationId],
          [key, `${key}-turn`, `${key}-run`, `${key}-operation`]);
        assert.equal(parent.abortSignal, controller.signal);
        assert.equal(parent.operationDeadline, input.execution!.identity!.operationDeadline);
        assert.equal(parent.idempotencyKey, `${key}-key`);
        assert.equal(parent.workspaceId, key);
        assert.equal(parent.storageConfigVersion, key);
        assert.equal(parent.invocationLogSink, sink);
        assert.equal(parent.runtimeCorrelation, observation.correlation);
        assert.equal(parent.invocationId, undefined);
      }
    } finally { await dispatcher.dispose(); }
  }
  assert.equal(sends, 4); assert.equal(legacy, 0);
});

test("native auxiliary without host execution rejects before binding while explicit legacy external remains usable", async () => {
  for (const external of [false, true]) {
    let bindings = 0, sends = 0;
    const stream: AuxiliaryModelPort["stream"] = async function* () { sends++; };
    const auxiliary: AuxiliaryModelPort = external ? { stream, forTurn: () => ({ stream }) } : {
      stream, forExecution: () => { bindings++; return { stream }; }, forTurn: () => ({ stream }),
    };
    const modules = createSidecarModuleComposition({ model, auxiliaryModel: auxiliary,
      toolExecution: { list: () => [], async executeAll(_calls, context) {
        if (external) for await (const _event of context.model!.stream(request)) {}
        else await assert.rejects(async () => { for await (const _event of context.model!.stream(request)) {} }, /trusted execution binding/);
        return [];
      } } });
    const dispatcher = createSidecarDefaultModuleDispatcher({ config, modules,
      input: { turn: { sessionId: "s", turnId: "t", messages: [] } }, checkpoint: new HostToolCheckpoint({}),
      steerCommit: new HostSteerCommit(undefined, value => value), capabilityResultObserver: { onCapabilityResults: async () => {} },
      planTodoHandler: async () => ({}) });
    try { await dispatcher.handlers.capability!({ ...call("execute_batch"), payload: { operation: "execute_batch", context: forged, calls: [] } }); }
    finally { await dispatcher.dispose(); }
    assert.equal(bindings, 0); assert.equal(sends, external ? 1 : 0);
  }
});

test("real TCP tool callback receives the admitted host operation and live cancellation signal", { timeout: 10_000 }, async () => {
  let bound: ModelExecutionContext | undefined;
  const controller = new AbortController();
  const original = new Error("original parent cancellation");
  const server = new AgentLoopSidecarTcpServer(new AgentLoopSidecarServer(({ request: execution, callModule }) => ({
    input: {} as never, loop: { async *run() {
      const response = await callModule({ module: "capability", runId: execution.runId, operationId: execution.operationId,
        requestId: "tool", payload: { operation: "execute_batch", context: forged,
          calls: [{ toolCallId: "tool", name: "helper", arguments: {} }] } });
      assert.equal(response.ok, true);
      return { result: { type: "success", sessionId: "tcp", turnId: "turn", stopReason: "completed", usage: {},
        permissionDenials: [], turns: 1, startedAt: "now", completedAt: "now" }, messages: [] };
    } } as never,
  })));
  try {
    const runtime = createAgentLoopSidecarRuntimeFactory({ connect: createTcpAgentLoopSidecarConnectionFactory(await server.listen({ port: 0 })) });
    const modules = createSidecarModuleComposition({ model, auxiliaryModel: {
      stream() { throw new Error("unbound native stream"); },
      forExecution(parent) { bound = parent; return { async *stream() {
        controller.abort(original);
        assert.equal(parent.abortSignal?.reason, original);
      } }; },
    }, toolExecution: { list: () => [], async executeAll(calls, context) {
      for await (const _event of context.model!.stream(request)) {}
      return calls.map(tool => ({ type: "success" as const, toolCallId: tool.id, toolName: tool.name,
        content: [], startedAt: "now", completedAt: "now" }));
    } } });
    const runner = runtime({ config, sidecarModules: modules } as never);
    for await (const _event of runner.run({ turn: { sessionId: "tcp", turnId: "turn", messages: [] },
      execution: { identity: { runId: "host-run", operationId: "host-operation" }, abortSignal: controller.signal } })) {}
    assert.deepEqual([bound?.sessionId, bound?.turnId, bound?.runId, bound?.operationId], ["tcp", "turn", "host-run", "host-operation"]);
    assert.equal(bound?.abortSignal, controller.signal);
  } finally { await server.close(); }
});

// Verify the published owner contract accepts the A-owned structural binding.
const factory: AuxiliaryModelOwnerFactory = _parent => ({ modelPort: model, dispose() {} });
void factory;
