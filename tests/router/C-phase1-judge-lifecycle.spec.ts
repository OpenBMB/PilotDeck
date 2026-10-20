import assert from "node:assert/strict";
import test from "node:test";

import { classifyAndRoute } from "../../src/router/tokenSaver/classifyAndRoute.js";
import type { ModelExecutionContext, ModelInvokerPort } from "../../src/agent/modules/protocol.js";
import type { CanonicalModelEvent, CanonicalModelRequest } from "../../src/model/index.js";
import { invocationAccounting } from "../../src/model/protocol/accounting.js";
import { createRouterRuntime } from "../../src/router/RouterRuntime.js";

const config = {
  enabled: true,
  judgeTimeoutMs: 5_000,
  judge: { id: "judge/model", provider: "judge", model: "model" },
  defaultTier: "simple",
  tiers: {
    simple: { model: { id: "primary/model", provider: "primary", model: "model" } },
  },
} as const;

const messages = [{ role: "user" as const, content: [{ type: "text" as const, text: "classify this" }] }];
const request: CanonicalModelRequest = { provider: "primary", model: "model", messages };
const parent: ModelExecutionContext = {
  sessionId: "session", turnId: "turn", runId: "run", operationId: "operation", invocationId: "parent",
};

function judgePort(events: CanonicalModelEvent[], onPrepare?: (context: ModelExecutionContext) => void): ModelInvokerPort {
  let prepared: { invocationId: string } | undefined;
  let sends = 0;
  let settlements = 0;
  return {
    async prepare({ context }) {
      onPrepare?.(context);
      prepared = { invocationId: context.invocationId! };
      return { request, provider: "judge", model: "model", opaque: prepared };
    },
    async *stream() {
      sends += 1;
      for (const event of events) yield event;
    },
    async settleInvocation({ context }) {
      settlements += 1;
      assert.equal(context.invocationId, prepared?.invocationId);
      return invocationAccounting(context.invocationId!, [{
        attemptId: `${context.invocationId}:attempt`, provider: "judge", model: "model", status: "completed",
        usage: { inputTokens: 1, outputTokens: 1 }, usageSource: "provider", costUsd: 0, costSource: "provider_reported",
      }]);
    },
    get sends() { return sends; },
    get settlements() { return settlements; },
  } as ModelInvokerPort & { sends: number; settlements: number };
}

test("direct judge sends once and settles once without recursive routing", async () => {
  let prepareCount = 0;
  const port = judgePort([
    { type: "message_start", role: "assistant" },
    { type: "text_delta", text: "<tier>simple</tier>" },
    { type: "message_end", finishReason: "stop" },
  ], context => {
    prepareCount += 1;
    assert.equal(context.sessionId, parent.sessionId);
    assert.equal(context.operationId, parent.operationId);
    assert.notEqual(context.invocationId, parent.invocationId);
  });
  const decision = await classifyAndRoute({ config, messages, judgeRuntime: port, sessionId: parent.sessionId, execution: parent });
  assert.equal(decision?.tier, "simple");
  assert.equal(prepareCount, 1);
  assert.equal((port as ModelInvokerPort & { sends: number }).sends, 1);
  assert.equal((port as ModelInvokerPort & { settlements: number }).settlements, 1);
});

test("direct judge drains cancellation before settlement and preserves the cancellation", async () => {
  const controller = new AbortController();
  const drained = new Promise<void>(resolve => {
    let settled = false;
    let closed = false;
    let invocationId = "";
    const port: ModelInvokerPort = {
      async prepare({ context }) { invocationId = context.invocationId!; return { request, provider: "judge", model: "model", opaque: context }; },
      stream() {
        return {
          [Symbol.asyncIterator]() {
            return {
              async next() {
                if (!closed) {
                  await new Promise<void>((_resolve, reject) => controller.signal.addEventListener("abort", () => reject(controller.signal.reason), { once: true }));
                }
                return { done: true as const, value: undefined };
              },
              async return() { closed = true; resolve(); return { done: true as const, value: undefined }; },
            };
          },
        };
      },
      async settleInvocation() { assert.equal(closed, true); settled = true; return invocationAccounting(invocationId, []); },
    };
    void classifyAndRoute({ config, messages, judgeRuntime: port, sessionId: parent.sessionId, execution: { ...parent, abortSignal: controller.signal } })
      .catch(error => { assert.equal(error, controller.signal.reason); assert.equal(settled, true); });
  });
  controller.abort(new Error("judge cancelled"));
  await drained;
});

test("direct judge rejects missing parent identity before preparing or sending", async () => {
  let prepares = 0;
  const port = judgePort([{ type: "text_delta", text: "<tier>simple</tier>" }], () => { prepares += 1; });
  await assert.rejects(classifyAndRoute({ config, messages, judgeRuntime: port, sessionId: parent.sessionId }), {
    code: "JUDGE_EXECUTION_CONTEXT_REQUIRED",
  });
  assert.equal(prepares, 0);
});

test("legacy complete-only judge remains available without a prepared port", async () => {
  let calls = 0;
  const decision = await classifyAndRoute({
    config, messages, sessionId: parent.sessionId,
    judgeRuntime: { complete: async () => {
      calls += 1;
      return { role: "assistant", content: [{ type: "text", text: "<tier>simple</tier>" }], finishReason: "stop" };
    } },
  });
  assert.equal(decision?.tier, "simple");
  assert.equal(calls, 1);
});

test("RouterRuntime uses the supplied prepared judge port without recursively routing it", async () => {
  let prepares = 0;
  let sends = 0;
  const judge: ModelInvokerPort = {
    async prepare({ context }) {
      prepares += 1;
      assert.equal(context.operationId, parent.operationId);
      return { request, provider: "judge", model: "model" };
    },
    async *stream() {
      sends += 1;
      yield { type: "text_delta", text: "<tier>simple</tier>" };
      yield { type: "message_end", finishReason: "stop" };
    },
    async settleInvocation({ context }) {
      return invocationAccounting(context.invocationId!, [{
        attemptId: `${context.invocationId}:attempt`, provider: "judge", model: "model", status: "completed",
        usage: { inputTokens: 1, outputTokens: 1 }, usageSource: "provider", costUsd: 0, costSource: "provider_reported",
      }]);
    },
  };
  const router = createRouterRuntime({
    enabled: true,
    scenarios: { default: { id: "primary/model", provider: "primary", model: "model" } },
    stats: { enabled: false },
    tokenSaver: {
      enabled: true,
      judge: { id: "judge/model", provider: "judge", model: "model" },
      defaultTier: "simple",
      judgeTimeoutMs: 5_000,
      tiers: { simple: { model: { id: "primary/model", provider: "primary", model: "model" } } },
    },
  }, {
    modelInvoker: {
      stream: async function* () { yield { type: "message_end", finishReason: "stop" }; },
      getCapabilities: () => ({ supportsToolUse: false, supportsStreaming: true, supportsParallelToolCalls: false,
        supportsThinking: false, supportsJsonSchema: false, supportsSystemPrompt: true, supportsPromptCache: false,
        maxContextTokens: 8192, maxOutputTokens: 1024 }),
      getMultimodal: () => ({ input: ["text"] }),
      getProviderProtocol: () => "openai",
      getProviderBaseUrl: () => "https://primary.invalid",
    },
    judgeInvoker: judge,
  });
  try {
    const decision = await router.decide({
      request: { ...request, messages: [...messages, { role: "assistant", content: [{ type: "text", text: "previous" }] }] },
      sessionId: parent.sessionId,
      isMainAgent: true,
      execution: parent,
    });
    assert.equal(decision.tokenSaverTier, "simple");
    assert.equal(prepares, 1);
    assert.equal(sends, 1);
  } finally {
    await router.shutdown();
  }
});

test("unknown judge settlement falls back without re-sending", async () => {
  let prepares = 0;
  let sends = 0;
  const judge: ModelInvokerPort = {
    async prepare({ request: preparedRequest }) {
      prepares += 1;
      return { request: preparedRequest, provider: "judge", model: "model" };
    },
    async *stream() {
      sends += 1;
      yield { type: "text_delta", text: "<tier>simple</tier>" };
      yield { type: "message_end", finishReason: "stop" };
    },
    async settleInvocation() { return undefined; },
  };
  const result = await classifyAndRoute({ config, messages, judgeRuntime: judge, sessionId: parent.sessionId, execution: parent });
  assert.equal(result?.resolvedFrom, "fallback");
  assert.equal(result?.failureReason, "model_error");
  assert.equal(prepares, 1);
  assert.equal(sends, 1);
});
