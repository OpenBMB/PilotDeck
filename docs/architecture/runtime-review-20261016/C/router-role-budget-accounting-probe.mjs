import assert from "node:assert/strict";
import { createRouterRuntime } from "../../../../src/router/RouterRuntime.ts";
import { parseRouterConfig } from "../../../../src/router/config/parseRouterConfig.ts";
import { createRouterModelInvokerPort } from "../../../../src/agent/modules/llm/routerModelInvokerAdapter.ts";

const model = { id: "synthetic/fixture", provider: "synthetic", model: "fixture" };
const schema = name => ({ name, description: "Synthetic probe tool", inputSchema: { type: "object", properties: {} } });
const input = { provider: model.provider, model: model.model,
  messages: [{ role: "user", content: [{ type: "text", text: "Synthetic audit request" }] }] };
const modelConfig = { providers: { synthetic: { protocol: "openai", url: "https://provider.invalid/v1",
  apiKey: "not-used", models: { fixture: { capabilities: { supportsStreaming: true, supportsToolUse: true,
    maxContextTokens: 8192, maxOutputTokens: 1024 } } } } } };
let fetchCalls = 0;
const originalFetch = globalThis.fetch;
globalThis.fetch = async () => { fetchCalls++; throw new Error("Unexpected network call"); };
const results = [];

try {
  for (const mode of [
    { name: "main-audit-only-disabled-orchestration", tools: [schema("audit_tool")], orchestration: false, rejected: true },
    { name: "main-with-Agent-disabled-orchestration", tools: [schema("audit_tool"), schema("Agent")], orchestration: false, rejected: false },
    { name: "main-explicit-disabled-orchestration", tools: [schema("audit_tool")], orchestration: false, explicit: true, rejected: false },
    { name: "main-no-budget-disabled-orchestration", tools: [schema("audit_tool")], orchestration: false, noBudget: true, rejected: false },
    { name: "main-audit-only-enabled-orchestration", tools: [schema("audit_tool")], orchestration: true, rejected: true },
  ]) {
    const parsed = parseRouterConfig({ enabled: true, scenarios: { default: model.id },
      tokenSaver: { enabled: false }, stats: { enabled: false },
      autoOrchestrate: { enabled: mode.orchestration, triggerTiers: [], slimSystemPrompt: false,
        ...(mode.noBudget ? {} : { subagentMaxTokens: 5 }) },
      zeroUsageRetry: { enabled: false, maxAttempts: 1 },
      transientRetry: { enabled: false, maxAttempts: 1, baseDelayMs: 0, maxDelayMs: 0 },
    }, modelConfig);
    assert.ok(parsed.config);
    assert.equal(parsed.diagnostics.some(item => item.severity === "fatal"), false,
      JSON.stringify(parsed.diagnostics));
    assert.equal(parsed.config.autoOrchestrate.enabled, mode.orchestration);
    assert.equal(parsed.config.autoOrchestrate.subagentMaxTokens, mode.noBudget ? undefined : 5);
    let streamCalls = 0;
    const nativeAttempts = [];
    const router = createRouterRuntime(parsed.config, {
      tokenMeter: { estimateInput: () => 9, estimateOutput: () => 0 },
      modelInvoker: {
        async *stream() {
          streamCalls++;
          yield { type: "message_start", role: "assistant" };
          yield { type: "text_delta", text: "fixture response" };
          yield { type: "usage", usage: { inputTokens: 9, outputTokens: 1, totalTokens: 10 } };
          yield { type: "message_end", finishReason: "stop" };
        },
        getCapabilities: () => ({ supportsStreaming: true, supportsToolUse: true, maxOutputTokens: 1024 }),
        getMultimodal: () => ({ input: ["text"] }),
        getProviderProtocol: () => "openai",
        getProviderBaseUrl: () => "https://provider.invalid/v1",
      },
    });
    // Capture the production callback without replacing admission or settlement.
    const observedRouter = { ...router, execute(decision, request, context) {
      return router.execute(decision, request, { ...context, onAttemptAccounting(attempt) {
        nativeAttempts.push(structuredClone(attempt));
        context.onAttemptAccounting?.(attempt);
      } });
    } };
    try {
      const port = createRouterModelInvokerPort(observedRouter, { isMainAgent: true });
      const context = { sessionId: mode.name, turnId: `${mode.name}:turn`, runId: `${mode.name}:run`,
        invocationId: `${mode.name}:model:1`,
        ...(mode.explicit ? { metadata: { explicitProvider: model.provider, explicitModel: model.model } } : {}) };
      const prepared = await port.prepare({ request: { ...input, tools: mode.tools }, context });
      const events = [];
      for await (const event of port.stream({ prepared, context })) events.push(event);
      const accounting = await port.settleInvocation({ prepared, context });
      const repeat = await port.settleInvocation({ prepared, context });
      assert.deepEqual(repeat, accounting);
      accounting.attempts[0].usage.inputTokens = -1;
      assert.deepEqual(await port.settleInvocation({ prepared, context }), repeat);
      assert.equal(streamCalls, mode.rejected ? 0 : 1);
      assert.equal(nativeAttempts.length, mode.rejected ? 0 : 1);
      assert.equal(prepared.opaque.isSubagent, !mode.explicit && mode.tools.length === 1);
      assert.equal(prepared.opaque.orchestrating, false);
      assert.equal(router.stats.snapshot().totalRequests, 0);
      if (mode.rejected) {
        assert.equal(events.length, 1);
        assert.equal(events[0].error.code, "subagent_budget_exceeded");
        assert.equal(repeat.coverage, "single_attempt_estimate");
        assert.equal(repeat.attempts.length, 1);
        assert.equal(repeat.attempts[0].status, "failed");
        assert.equal(repeat.attempts[0].usageSource, "estimated");
        assert.ok(repeat.attempts[0].usage.inputTokens > 0);
        assert.ok(repeat.knownCostUsd > 0);
      } else {
        assert.equal(events.some(event => event.type === "error"), false);
        assert.equal(repeat.coverage, "attempts");
        assert.equal(repeat.attempts[0].status, "completed");
        assert.equal(repeat.attempts[0].usageSource, "provider");
        assert.deepEqual(repeat.attempts[0].usage, { inputTokens: 9, outputTokens: 1, totalTokens: 10 });
      }
      results.push({ name: mode.name, config: parsed.config.autoOrchestrate, diagnostics: parsed.diagnostics,
        isMainAgent: true, decision: prepared.opaque, streamCalls, nativeAttempts,
        events: events.map(event => event.type === "error" ? { type: event.type, error: event.error } : { type: event.type }),
        accounting: repeat, repeatedSettlementEqual: true, mutationIsolated: true,
        statsRequests: router.stats.snapshot().totalRequests });
    } finally { await router.shutdown(); }
  }
  assert.equal(fetchCalls, 0);
  console.log(JSON.stringify({ pid: process.pid, fetchCalls, results,
    scope: "Production parser/Router/model adapter/accounting with synthetic token meter and model events; stats disabled; no real provider, Gateway, Loop, ACP, durable writes, crash, or billed cost" }, null, 2));
} finally { globalThis.fetch = originalFetch; }
