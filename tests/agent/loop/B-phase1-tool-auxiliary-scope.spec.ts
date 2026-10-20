import assert from "node:assert/strict";
import test from "node:test";
import { ToolContextBuilder } from "../../../src/agent/tools/ToolContextBuilder.js";
import type { AuxiliaryModelPort } from "../../../src/agent/loop/AgentTurnCapabilities.js";
import type { AgentLoopInput } from "../../../src/agent/loop/AgentLoopInput.js";
import type { ModelExecutionContext } from "../../../src/agent/modules/protocol.js";
import { RuntimeObservation } from "../../../src/agent/runtime/observation/RuntimeObservation.js";
import { createDefaultPermissionContext } from "../../../src/permission/index.js";
import { createWebFetchTool } from "../../../src/tool/builtin/webFetch.js";

const config = { provider: "p", model: "m", cwd: "/workspace", permissionMode: "default" as const,
  permissionContext: createDefaultPermissionContext({ cwd: "/workspace", canPrompt: false }) };
const request = { provider: "p", model: "m", messages: [] };
const fetchTool = createWebFetchTool({ fetchUrl: async () => ({ fromCache: false, bytes: 4, code: 200,
  codeText: "OK", content: "page", contentType: "text/html" }) });
const fetchInput = { url: "https://example.com/", prompt: "summarize", mode: "llm" as const };

function parentInput(key: string, controller = new AbortController()): AgentLoopInput {
  return { turn: { sessionId: key, turnId: `${key}-turn`, messages: [] },
    execution: { identity: { runId: `${key}-run`, operationId: `${key}-operation`, idempotencyKey: `${key}-key`,
      operationDeadline: "2099-01-01T00:00:00Z" }, abortSignal: controller.signal,
      workspaceId: `${key}-workspace`, storageConfigVersion: `${key}-storage` },
    host: { observation: new RuntimeObservation({ traceId: key, spanId: key }),
      invocationLogSink: { stage() {}, async append() {} } },
  };
}

test("local ToolContextBuilder binds natural web_fetch calls to each original host parent", async () => {
  const parents: ModelExecutionContext[] = [];
  let sends = 0;
  const auxiliary: AuxiliaryModelPort = {
    stream() { assert.fail("unbound native stream"); },
    forTurn() { assert.fail("native must not fall back to legacy"); },
    forExecution(parent) {
      parents.push(parent);
      return { async *stream(_request, signal) {
        assert.equal(signal, parent.abortSignal);
        sends++;
        yield { type: "text_delta", text: parent.sessionId };
        yield { type: "message_end", finishReason: "stop" };
      } };
    },
  };
  const builder = new ToolContextBuilder(config, { auxiliary }, () => new Date(0));
  assert.equal(parents.length, 0);
  const inputs = [parentInput("one"), parentInput("two")];
  const contexts = inputs.map(input => builder.build(input));
  assert.equal(sends, 0, "building context must not send a model request");
  // Interleave calls after both contexts exist; no latest-turn lookup is valid.
  for (const index of [1, 0]) {
    const output = await fetchTool.execute(fetchInput, contexts[index]);
    assert.equal(output.data?.modelResponse, inputs[index].turn.sessionId);
  }
  for (const [index, parent] of parents.entries()) {
    const input = inputs[index];
    assert.deepEqual([parent.sessionId, parent.turnId, parent.runId, parent.operationId],
      [input.turn.sessionId, input.turn.turnId, input.execution!.identity!.runId, input.execution!.identity!.operationId]);
    assert.equal(parent.idempotencyKey, input.execution!.identity!.idempotencyKey);
    assert.equal(parent.operationDeadline, input.execution!.identity!.operationDeadline);
    assert.equal(parent.abortSignal, input.execution!.abortSignal);
    assert.equal(parent.workspaceId, input.execution!.workspaceId);
    assert.equal(parent.storageConfigVersion, input.execution!.storageConfigVersion);
    assert.equal(parent.invocationLogSink, input.host!.invocationLogSink);
    assert.equal(parent.runtimeCorrelation, input.host!.observation!.correlation);
    assert.equal(parent.invocationId, undefined);
  }
  assert.equal(sends, 2);
});

test("missing or invalid host scope cannot bind or send native auxiliary through any fallback", async () => {
  let bindings = 0, sends = 0, legacy = 0;
  const stream: AuxiliaryModelPort["stream"] = async function* () { sends++; };
  const builder = new ToolContextBuilder(config, { auxiliary: {
    stream, forTurn() { legacy++; return { stream }; },
    forExecution() { bindings++; return { stream }; },
  } }, () => new Date(0));
  const valid = parentInput("valid");
  const invalid: AgentLoopInput[] = [
    { ...valid, execution: undefined },
    { ...valid, execution: { ...valid.execution, identity: undefined } },
    { ...valid, execution: { ...valid.execution, identity: { runId: " ", operationId: "o" } } },
    { ...valid, execution: { ...valid.execution, identity: { runId: "r", operationId: "" } } },
    { ...valid, turn: { ...valid.turn, sessionId: "" } },
    { ...valid, turn: { ...valid.turn, turnId: " " } },
  ];
  for (const input of invalid) {
    const context = builder.build(input);
    await assert.rejects(async () => { for await (const _event of context.model!.stream(request)) {} }, /trusted execution binding/);
  }
  assert.equal(bindings, 0); assert.equal(sends, 0); assert.equal(legacy, 0);
});

test("local auxiliary binding retains the live original cancellation signal and reason", async () => {
  const controller = new AbortController();
  const original = new Error("original cancellation");
  const input = parentInput("cancel", controller);
  let bound: ModelExecutionContext | undefined;
  const builder = new ToolContextBuilder(config, { auxiliary: {
    stream() { assert.fail("unbound native stream"); },
    forExecution(parent) {
      bound = parent;
      return { async *stream(_request, signal) {
        assert.equal(signal, controller.signal);
        assert.equal(parent.abortSignal, controller.signal);
        controller.abort(original);
        parent.abortSignal.throwIfAborted();
      } };
    },
  } }, () => new Date(0));
  const context = builder.build(input);
  await assert.rejects(async () => {
    for await (const _event of context.model!.stream(request, context.abortSignal)) {}
  }, error => error === original);
  assert.equal(bound?.abortSignal?.reason, original);
});

test("native binding failure preserves the original error without trying legacy or direct stream", () => {
  const original = new Error("owner unavailable");
  let fallback = 0;
  const stream: AuxiliaryModelPort["stream"] = async function* () { fallback++; };
  const builder = new ToolContextBuilder(config, { auxiliary: {
    stream, forTurn() { fallback++; return { stream }; },
    forExecution() { throw original; },
  } }, () => new Date(0));
  assert.throws(() => builder.build(parentInput("failure")), error => error === original);
  assert.equal(fallback, 0);
});

test("explicit external auxiliary keeps legacy forTurn and direct stream compatibility without host scope", async () => {
  for (const turnBound of [true, false]) {
    let sends = 0, bindings = 0;
    const stream: AuxiliaryModelPort["stream"] = async function* () {
      sends++;
      yield { type: "text_delta", text: "legacy" };
    };
    const auxiliary: AuxiliaryModelPort = { stream, ...(turnBound ? { forTurn(context: {
      sessionId: string; turnId: string; projectPath?: string;
    }) {
      bindings++;
      assert.deepEqual(context, { sessionId: "legacy", turnId: "turn", projectPath: config.cwd });
      return { stream };
    } } : {}) };
    const context = new ToolContextBuilder(config, { auxiliary }, () => new Date(0))
      .build({ turn: { sessionId: "legacy", turnId: "turn", messages: [] } });
    assert.equal((await fetchTool.execute(fetchInput, context)).data?.modelResponse, "legacy");
    assert.equal(sends, 1); assert.equal(bindings, turnBound ? 1 : 0);
    if (!turnBound) assert.equal(context.model, auxiliary);
  }
});
