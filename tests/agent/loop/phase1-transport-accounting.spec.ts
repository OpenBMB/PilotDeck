import assert from "node:assert/strict";
import test from "node:test";
import { AgentLoop } from "../../../src/agent/loop/AgentLoop.js";
import { createSidecarAgentTurnCapabilities } from "../../../src/agent/runtime/createSidecarAgentTurnCapabilities.js";
import type { AgentRuntimeConfig } from "../../../src/agent/runtime/AgentRuntimeConfig.js";
import type { ModelExecutionContext, ModelInvokerPort, PreparedModelInvocation } from "../../../src/agent/modules/protocol.js";
import { createRouterModelInvokerPort } from "../../../src/agent/modules/llm/routerModelInvokerAdapter.js";
import { createModelRuntime } from "../../../src/model/index.js";
import { parseModelConfig } from "../../../src/model/config/parseModelConfig.js";
import type { ModelAttemptAccounting, ModelInvocationAccounting } from "../../../src/model/protocol/accounting.js";
import { createRouterRuntime } from "../../../src/router/RouterRuntime.js";
import { createDefaultPermissionContext } from "../../../src/permission/index.js";
import type { ModelInvocationLogSink } from "../../../src/storage/invocationStorage.js";

for (const enabled of [false, true]) {
  for (const scenario of ["native", "legacy", "duplicate", "zero", "partial", "cancel"] as const) {
    test(`B consumes transport accounting: ${scenario}, Router enabled=${enabled}`, async () => {
      const controller = new AbortController();
      let sends = 0;
      const raw: Array<{ requestId: string; logicalCallId?: string }> = [];
      const model = createModelRuntime(parseModelConfig({ providers: { p: {
        protocol: "openai", url: "https://example.test/v1", apiKey: "fixture",
        retry: { requestMaxRetries: 2, streamMaxRetries: 2, baseDelayMs: 0, jitter: 0 }, models: { m: {} },
      } } }), { fetch: async () => {
        sends++;
        if (scenario === "native" && sends === 1) throw Object.assign(new Error("preconnect failure"), { code: "ECONNREFUSED" });
        return new Response(`data: ${JSON.stringify({ choices: [{ delta: { content: "hello" },
          ...(scenario === "partial" ? {} : { finish_reason: "stop" }) }],
          usage: { prompt_tokens: 5, completion_tokens: 2, cost: 0.04 } })}\n\n${scenario === "partial" ? "" : "data: [DONE]\n\n"}`,
        { headers: { "content-type": "text/event-stream" } });
      } });
      const custom: ModelAttemptAccounting = { attemptId: "custom-send", provider: "p", model: "m", status: "completed",
        usage: { inputTokens: 5, outputTokens: 2, totalTokens: 7, nativeCost: 0.04 }, usageSource: "provider",
        costUsd: 0.04, costSource: "provider_reported" };
      if (scenario === "legacy" || scenario === "duplicate") {
        model.stream = async function* (_request, options) {
          sends++;
          try {
            yield { type: "text_delta", text: "hello" };
            yield { type: "usage", usage: custom.usage! };
            yield { type: "message_end", finishReason: "stop" };
          } finally {
            if (scenario === "duplicate") {
              options?.onTransportAccounting?.([custom, structuredClone(custom)]);
              options?.onTransportAccounting?.([structuredClone(custom), structuredClone(custom)]);
            }
          }
        };
      }
      const router = createRouterRuntime({ enabled, scenarios: { default: { id: "p/m", provider: "p", model: "m" } },
        stats: { enabled: false } }, { modelRuntime: model });
      const port = createRouterModelInvokerPort(router);
      const settlements: ModelInvocationAccounting[] = [];
      const hooks: ModelInvocationAccounting[] = [];
      let original: { prepared: PreparedModelInvocation; context: ModelExecutionContext } | undefined;
      const consumer: ModelInvokerPort = { ...port,
        stream(input) { original = input; return port.stream(input); },
        async settleInvocation(input) {
          const fact = await port.settleInvocation!(input);
          assert.ok(fact);
          settlements.push(structuredClone(fact));
          return fact;
        },
      };
      const config: AgentRuntimeConfig = { provider: "p", model: "m", cwd: "/tmp", agentLoop: { preset: "legacy" },
        permissionMode: "default", permissionContext: createDefaultPermissionContext({ cwd: "/tmp", mode: "default" }) };
      const loop = new AgentLoop(config, createSidecarAgentTurnCapabilities(config, { ports: {
        model: consumer, toolExecution: { list: () => [], executeAll: async () => [] },
      }, lifecycle: { async dispatch(input) {
        if (input.event === "PostModelInvocation") hooks.push(structuredClone(input.payload!.accounting) as ModelInvocationAccounting);
        return { messages: [], effects: [], events: [], blockingErrors: [], nonBlockingErrors: [] };
      } } }));
      const sink: ModelInvocationLogSink = {
        stage(record) {
          raw.push({ requestId: record.requestId, logicalCallId: record.logicalCallId });
          if (scenario === "zero") controller.abort(new Error("cancel before native send"));
        }, async append() {},
      };
      const events: string[] = [];
      const execute = async () => {
        const iterator = loop.run({ turn: { sessionId: "s", turnId: "t", messages: [{ role: "user", content: [{ type: "text", text: "hello" }] }] },
          policy: { maxTurns: 2 }, execution: { identity: { runId: "r" }, workspaceId: "w", abortSignal: controller.signal },
          host: { invocationLogSink: sink } });
        while (true) {
          const next = await iterator.next();
          if (next.done) return next.value;
          events.push(next.value.type);
          if (scenario === "cancel" && next.value.type === "model_event" && next.value.event.type === "usage") controller.abort(new Error("cancel after reported usage"));
        }
      };
      try {
        if (scenario === "partial") await assert.rejects(execute, (error: { code?: string }) => error.code === "AGENT_LOOP_RESULT_UNKNOWN");
        else {
          const output = await execute();
          assert.equal(output.result.type, scenario === "zero" || scenario === "cancel" ? "aborted" : "success");
          if (scenario === "cancel") assert.equal(output.result.usage.nativeCost, 0.04);
        }
        assert.equal(settlements.length, 1);
        const fact = settlements[0]!;
        assert.equal(fact.invocationId, "r:model:1");
        assert.equal(fact.coverage, scenario === "legacy" ? "single_attempt_estimate" : "attempts");
        assert.equal(sends, scenario === "zero" ? 0 : scenario === "native" ? 2 : 1);
        assert.equal(fact.attempts.length, sends);
        assert.equal(fact.knownCostUsd, scenario === "zero" ? 0 : 0.04);
        if (scenario !== "legacy" && scenario !== "duplicate") {
          assert.deepEqual(fact.attempts.map(attempt => attempt.attemptId), scenario === "zero" ? [] : raw.map(record => record.requestId));
          assert.ok(raw.every(record => record.logicalCallId === fact.invocationId));
        }
        if (scenario === "native") {
          assert.equal(fact.attempts[0]?.usageSource, "unknown");
          assert.equal(fact.attempts[0]?.costUsd, undefined);
        }
        if (scenario !== "zero") {
          assert.equal(fact.attempts.at(-1)?.usage?.inputTokens, 5);
          assert.equal(fact.attempts.at(-1)?.status, scenario === "partial" ? "failed" : scenario === "cancel" ? "cancelled" : "completed");
        }
        assert.deepEqual(await port.settleInvocation!(original!), fact, "repeated settlement reads the original snapshot");
        if (scenario === "zero" || scenario === "partial" || scenario === "cancel") {
          assert.deepEqual(hooks, []);
          assert.equal(events.includes("turn_continued"), false);
        } else assert.deepEqual(hooks, [fact], "B forwards the complete accounting snapshot without reducing coverage or charging again");
      } finally { await router.shutdown(); }
    });
  }
}
