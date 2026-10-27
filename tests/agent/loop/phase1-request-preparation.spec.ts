import assert from "node:assert/strict";
import test from "node:test";
import { AgentLoop, type AgentLoopRunResult } from "../../../src/agent/loop/AgentLoop.js";
import type { AgentLoopInput } from "../../../src/agent/loop/AgentLoopInput.js";
import { LoopPluginRuntime } from "../../../src/agent/loop/plugins/LoopPluginRuntime.js";
import { calculationFrame, policyHook } from "../../../src/agent/loop/plugins/builtin/policyPlugin.js";
import type { LoopPlugin } from "../../../src/agent/loop/plugins/protocol.js";
import type { PolicyFrame } from "../../../src/agent/loop/plugins/internal.js";
import { createHostModelInvokerPort, type HostModelModuleClient } from "../../../src/agent/modules/llm/hostModelInvokerPort.js";
import type { ModelExecutionContext } from "../../../src/agent/modules/protocol.js";
import type { AgentRuntimeConfig } from "../../../src/agent/runtime/AgentRuntimeConfig.js";
import { createSidecarAgentTurnCapabilities } from "../../../src/agent/runtime/createSidecarAgentTurnCapabilities.js";
import type { AgentEvent } from "../../../src/agent/protocol/events.js";
import { TokenBudgetManager } from "../../../src/context/budget/TokenBudgetManager.js";
import type { CanonicalModelRequest } from "../../../src/model/index.js";
import { createDefaultPermissionContext } from "../../../src/permission/index.js";

const request: CanonicalModelRequest = { provider: "p", model: "m", messages: [] };
const snapshot = new TokenBudgetManager().snapshotFromTokens(20, 1000);

test("built-in calculation retains the original prepared capability and execution scope", async () => {
  const controller = new AbortController();
  const execution = { abortSignal: controller.signal, identity: { runId: "r", operationDeadline: new Date(Date.now() + 60_000).toISOString() } };
  const context: ModelExecutionContext = { sessionId: "s", turnId: "t", runId: "r", abortSignal: controller.signal };
  let materializations = 0;
  const port = createHostModelInvokerPort(async call => {
    materializations++;
    assert.equal(call.abortSignal, controller.signal);
    return { kind: "response", messageId: "response", inReplyTo: call.requestId, ok: true, payload: { request } };
  }, { methods: ["materialize_prepared_request"] });
  const prepared = await port.prepare({ request, context });
  const frame: PolicyFrame = { input: { turn: { sessionId: "s", turnId: "t", messages: [] }, execution }, messages: [], prepared, request };
  const runtime = new LoopPluginRuntime({ now: () => new Date(), services: {} as never, options: [],
    emitStatus: async () => assert.fail("unexpected status"),
  }, [{ id: "builtin-test", apiVersion: 2, create: () => ({ hooks: { requestRouted: policyHook("requestRouted", async function* (candidate) {
    assert.equal(candidate.input.execution?.abortSignal, controller.signal);
    assert.equal(candidate.input.execution?.identity?.operationDeadline, execution.identity.operationDeadline);
    assert.notEqual(candidate.prepared, prepared);
    assert.notEqual(candidate.prepared?.request, prepared.request);
    await port.materializePreparedRequest!(candidate.prepared!, candidate.prepared!.request);
    return { type: "proceed", messages: candidate.messages };
  }) } }) }]);
  await runtime.initialize(frame.input);
  for await (const _event of runtime.dispatch("requestRouted", frame)) { /* drain */ }
  assert.equal(materializations, 1);
  await runtime.dispose();
});

test("default routed budget materializes through the original host port and isolates external plugins", async () => {
  let externalViews = 0;
  const run = fixture("normal", [{ id: "external", apiVersion: 2, create: () => ({ hooks: { requestRouted: async view => {
    externalViews++;
    assert.ok(Object.isFrozen(view));
    assert.ok(Object.isFrozen(view.prepared));
    assert.ok(Object.isFrozen(view.prepared!.request.messages));
    assert.equal(Object.getOwnPropertySymbols(view.prepared!).length, 0);
    assert.equal("execution" in view.input, false);
    assert.equal("host" in view.input, false);
    const copy = calculationFrame(view);
    assert.equal(copy.input.execution, undefined);
    await assert.rejects(run.port.materializePreparedRequest!(copy.prepared!, copy.prepared!.request), /original host capability/);
    return {};
  } } }) }]);
  const result = await collect(run.loop.run(run.input));
  assert.equal(result.result.type, "success");
  assert.equal(run.state.materializations, 1);
  assert.equal(run.state.routedBudgets, 1);
  assert.equal(run.state.streams, 1);
  assert.equal(externalViews, 1);
  assert.equal(result.events.filter(event => event.type === "turn_completed").length, 1);
});

for (const mode of ["cancel", "deadline"] as const) {
  test(`default routed materialization retains original ${mode} and starts no model stream`, async t => {
    const keepAlive = setTimeout(() => {}, 2000);
    t.after(() => clearTimeout(keepAlive));
    const run = fixture(mode);
    const result = await collect(run.loop.run(run.input));
    assert.equal(run.state.materializations, 1);
    assert.equal(run.state.streams, 0);
    assert.equal(run.state.materializeSignal?.aborted, true);
    assert.equal(result.result.type, mode === "cancel" ? "aborted" : "error");
    if (mode === "deadline") assert.equal((run.state.materializeSignal?.reason as { code?: string }).code, "DEADLINE_EXCEEDED");
    assert.equal(result.events.filter(event => event.type === "turn_completed").length, 1);
  });
}

test("routed compaction materializes the replacement with the same prepared capability", async () => {
  const run = fixture("normal", [], true);
  const result = await collect(run.loop.run(run.input));
  assert.equal(result.result.type, "success");
  assert.equal(run.state.materializations, 2);
  assert.equal(run.state.streams, 1);
  assert.equal(run.state.streamRequest?.messages[0].content[0].type, "text");
  assert.equal(run.state.streamRequest?.messages[0].content[0].text, "summary");
});

function fixture(mode: "normal" | "cancel" | "deadline", plugins: LoopPlugin[] = [], compact = false) {
  const controller = new AbortController();
  const state = { materializations: 0, routedBudgets: 0, streams: 0, materializeSignal: undefined as AbortSignal | undefined,
    streamRequest: undefined as CanonicalModelRequest | undefined };
  const operationDeadline = new Date(Date.now() + (mode === "deadline" ? 1000 : 60_000)).toISOString();
  const client: HostModelModuleClient = async call => {
    if (call.payload.operation === "prepare") {
      const serialized = call.payload.context as ModelExecutionContext;
      assert.equal(serialized.operationDeadline, operationDeadline);
      return { kind: "response", messageId: "prepared", inReplyTo: call.requestId, ok: true, payload: {
        prepared: { request: call.payload.request, provider: "p", model: "m", maxContextTokens: 1000 },
      } };
    }
    if (call.payload.operation === "materialize_prepared_request") {
      state.materializations++;
      state.materializeSignal = call.abortSignal;
      if (mode === "cancel") controller.abort(new Error("original cancellation"));
      if (mode === "deadline") {
        await new Promise<void>(resolve => call.abortSignal!.addEventListener("abort", () => resolve(), { once: true }));
      }
      return { kind: "response", messageId: "materialized", inReplyTo: call.requestId, ok: true,
        payload: { request: call.payload.request } };
    }
    assert.equal(call.payload.operation, "stream_next");
    state.streams++;
    state.streamRequest = call.payload.request as CanonicalModelRequest;
    return { kind: "response", messageId: "streamed", inReplyTo: call.requestId, ok: true,
      payload: { events: [{ type: "text_delta", text: "done" }, { type: "message_end", finishReason: "stop" }], done: true } };
  };
  const port = createHostModelInvokerPort(client, { methods: ["prepare", "materialize_prepared_request", "stream_next"] });
  const config: AgentRuntimeConfig = {
    provider: "p", model: "m", cwd: "/workspace", maxContextTokens: 2000, permissionMode: "bypassPermissions",
    agentLoop: { preset: "legacy", plugins: plugins.map(plugin => ({ id: plugin.id })) },
    permissionContext: createDefaultPermissionContext({ cwd: "/workspace", mode: "bypassPermissions", canPrompt: false, bypassAvailable: true }),
  };
  const loop = new AgentLoop(config, createSidecarAgentTurnCapabilities(config, {
    ports: { model: port, materializePreparedRequest: port.materializePreparedRequest,
      toolExecution: { list: () => [], executeAll: async () => assert.fail("unexpected tools") } },
    context: {
      prepareForModel: async input => ({ messages: input.messages, tools: input.tools, systemPromptParts: [], diagnostics: [], boundaries: [] }),
      tryAutoCompact: async input => {
        assert.equal(input.abortSignal, controller.signal);
        if (input.budgetStage === "routed") {
          state.routedBudgets++; assert.equal(state.materializations, 1);
          if (compact) return { type: "compacted", tier: "full", snapshot,
            messages: [{ role: "user", content: [{ type: "text", text: "summary" }] }] };
        }
        return { type: "skipped", snapshot };
      },
    },
  }), plugins);
  const input: AgentLoopInput = { turn: { sessionId: "s", turnId: "t", messages: [{ role: "user", content: [{ type: "text", text: "hello" }] }] },
    execution: { abortSignal: controller.signal, identity: { runId: "r", operationDeadline } } };
  return { loop, port, state, input };
}

async function collect(iterator: AsyncGenerator<AgentEvent, AgentLoopRunResult, unknown>) {
  const events: AgentEvent[] = [];
  while (true) {
    const next = await iterator.next();
    if (next.done) return { ...next.value, events };
    events.push(next.value);
  }
}
