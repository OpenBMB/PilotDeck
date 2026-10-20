import assert from "node:assert/strict";
import test from "node:test";
import { createModelRuntime, type CanonicalModelEvent, type CanonicalModelRequest } from "../../src/model/index.js";
import { parseModelConfig } from "../../src/model/config/parseModelConfig.js";
import type { ModelAttemptAccounting } from "../../src/model/protocol/accounting.js";
import { createRouterRuntime } from "../../src/router/RouterRuntime.js";

const request: CanonicalModelRequest = {
  provider: "p", model: "m", messages: [{ role: "user", content: [{ type: "text", text: "hello" }] }],
};
const usage = { inputTokens: 3, outputTokens: 1, totalTokens: 4, nativeCost: 0.04,
  cacheReadTokens: undefined, cacheWriteTokens: undefined };

for (const enabled of [false, true]) {
  for (const scenario of ["below", "equal", "over", "main"] as const) {
    test(`explicit subagent budget enabled=${enabled} scenario=${scenario}`, async () => {
      let sends = 0;
      const metered: Readonly<CanonicalModelRequest["messages"]>[] = [];
      const facts: ModelAttemptAccounting[] = [];
      const estimated = scenario === "below" ? 4 : scenario === "equal" ? 5 : 6;
      const model = createModelRuntime(parseModelConfig({ providers: { p: {
        protocol: "openai", url: "https://example.test/v1", apiKey: "test", models: { m: {} },
      } } }), { fetch: async () => {
        sends++;
        return new Response(`data: ${JSON.stringify({ choices: [{ delta: { content: "ok" }, finish_reason: "stop" }],
          usage: { prompt_tokens: 3, completion_tokens: 1, total_tokens: 4, cost: 0.04 } })}\n\ndata: [DONE]\n\n`,
        { headers: { "content-type": "text/event-stream" } });
      } });
      const router = createRouterRuntime({
        enabled, scenarios: { default: { id: "p/m", provider: "p", model: "m" } },
        autoOrchestrate: { enabled: true, triggerTiers: [], slimSystemPrompt: false, subagentMaxTokens: 5 },
        stats: { enabled: false },
      }, { modelRuntime: model, tokenMeter: {
        estimateInput(messages) { metered.push(structuredClone(messages)); return estimated; },
        estimateOutput() { return 1; },
      } });
      try {
        const isMainAgent = scenario === "main";
        const decision = await router.decide({ request, sessionId: "s", isMainAgent });
        const events: CanonicalModelEvent[] = [];
        for await (const event of router.execute(decision, request, {
          sessionId: "s", turnId: "t", onAttemptAccounting(fact) { facts.push(fact); },
        })) events.push(event);
        assert.equal(decision.isSubagent, !isMainAgent);
        assert.equal(sends, scenario === "over" ? 0 : 1);
        if (scenario === "over") {
          assert.deepEqual(events.map(event => event.type), ["error"]);
          const error = events[0];
          assert.equal(error?.type, "error");
          if (error?.type !== "error") assert.fail("budget error required");
          assert.equal(error.error.code, "subagent_budget_exceeded");
          assert.equal(error.error.retryable, false);
          assert.equal(error.error.message, "Sub-agent budget exceeded (6 estimated tokens > 5 limit).");
          assert.deepEqual(facts, []);
        } else {
          assert.deepEqual(events.filter(event => event.type === "usage").map(event => event.usage), [usage]);
          assert.equal(facts.length, 1);
          assert.deepEqual(facts[0]?.usage, usage);
          assert.equal(facts[0]?.usageSource, "provider");
          assert.equal(facts[0]?.costUsd, 0.04);
          assert.equal(facts[0]?.status, "completed");
        }
        assert.deepEqual(metered, isMainAgent ? [] : [request.messages]);
        assert.equal(router.stats.snapshot().totalRequests, 0);
      } finally { await router.shutdown(); }
    });
  }
}

test("disabled router with a session fallback still checks the explicit subagent budget", async () => {
  let sends = 0;
  const model = createModelRuntime(parseModelConfig({ providers: { p: {
    protocol: "openai", url: "https://example.test/v1", apiKey: "test", models: { m: {}, fallback: {} },
  } } }), { fetch: async () => { sends++; throw new Error("unexpected send"); } });
  const router = createRouterRuntime({ enabled: false, stats: { enabled: false },
    autoOrchestrate: { enabled: true, triggerTiers: [], slimSystemPrompt: false, subagentMaxTokens: 5 },
  }, { modelRuntime: model, tokenMeter: { estimateInput() { return 6; }, estimateOutput() { return 0; } } });
  try {
    const decision = await router.decide({ request, sessionId: "s", isMainAgent: false });
    const events: CanonicalModelEvent[] = [];
    for await (const event of router.execute(decision, request, {
      sessionId: "s", turnId: "t", fallbackModels: [{ provider: "p", model: "fallback" }],
    })) events.push(event);
    assert.equal(sends, 0);
    assert.equal(events.length, 1);
    const event = events[0];
    assert.equal(event?.type, "error");
    if (event?.type === "error") assert.equal(event.error.code, "subagent_budget_exceeded");
  } finally { await router.shutdown(); }
});
