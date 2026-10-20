import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { createModelRuntime } from "../../src/model/index.js";
import type { ModelAttemptAccounting } from "../../src/model/protocol/accounting.js";
import { parseModelConfig } from "../../src/model/config/parseModelConfig.js";
import { createRouterRuntime } from "../../src/router/RouterRuntime.js";
import { TokenStatsCollector } from "../../src/router/stats/TokenStatsCollector.js";
import { createRouterModelInvokerPort } from "../../src/agent/modules/llm/routerModelInvokerAdapter.js";
import { ProjectRuntimeRegistry } from "../../src/cli/ProjectRuntimeRegistry.js";
import { createModelMessageAssemblerState, applyModelEventToAssembler, assembleAssistantMessage } from "../../src/model/streaming/assembleModelMessage.js";

for (const usageMode of ["snapshot", "delta"] as const) {
  for (const cancel of [false, true]) {
    test(`native ${usageMode} usage reaches real collector and host live/cold cancel=${cancel}`, async () => {
      const directory = mkdtempSync(join(tmpdir(), "C-native-collector-"));
      const statsConfig = { enabled: true, filePath: join(directory, "stats.json") };
      const stats = new TokenStatsCollector(statsConfig);
      const controller = new AbortController();
      let sends = 0;
      const model = createModelRuntime(parseModelConfig({ providers: { p: {
        protocol: "openai", url: "https://example.test/v1", apiKey: "fixture", models: { m: {} },
      } } }), { fetch: async () => {
        sends++;
        const frames = [
          { choices: [], usage: { prompt_tokens: 7, completion_tokens: 0, total_tokens: 7, cost: 0.25 } },
          { choices: [], usage: usageMode === "snapshot"
            ? { completion_tokens: 2, total_tokens: 9, cost: 0.5 }
            : { completion_tokens: 2, total_tokens: 2, cost: 0.25 } },
          { choices: [{ delta: { content: "done" } }] },
          { choices: [{ delta: {}, finish_reason: "stop" }] },
        ];
        return new Response(frames.map(frame => `data: ${JSON.stringify(frame)}\n\n`).join("") + "data: [DONE]\n\n", {
          headers: { "content-type": "text/event-stream" },
        });
      } });
      const router = createRouterRuntime({ enabled: false, stats: statsConfig }, {
        modelRuntime: model,
        usageObserver: {
          stats, getSessionUsage: () => undefined, observeSessionUsage() {},
          observeRequest: record => stats.observe(record),
          async dispose() { stats.dispose(); },
        },
      });
      let cold: TokenStatsCollector | undefined;
      try {
        const port = createRouterModelInvokerPort(router, { usageMode });
        const context = { sessionId: "session", turnId: "turn", runId: "run", operationId: "operation",
          invocationId: "invocation", abortSignal: controller.signal };
        const prepared = await port.prepare({ request: { provider: "p", model: "m", messages: [] }, context });
        for await (const event of port.stream({ prepared, context })) {
          if (cancel && event.type === "text_delta") {
            controller.abort(new Error("cancel after reported usage"));
            break;
          }
        }
        const accounting = await port.settleInvocation!({ prepared, context });
        assert.equal(sends, 1);
        assert.equal(accounting?.coverage, "attempts");
        assert.equal(accounting?.attempts.length, 1);
        const attempt = accounting!.attempts[0]!;
        assert.equal(attempt.status, cancel ? "cancelled" : "completed");
        assert.equal(attempt.usage?.inputTokens, 7);
        assert.equal(attempt.usage?.outputTokens, 2);
        assert.equal(attempt.usage?.totalTokens, 9);
        assert.equal(attempt.costUsd, 0.5);
        cold = new TokenStatsCollector(statsConfig);
        const snapshots = [];
        for (const collector of [stats, cold]) {
          assert.equal(collector.sessionSnapshot("session")!.requestLog[0]!.attemptId, attempt.attemptId);
          const registry = Object.create(ProjectRuntimeRegistry.prototype) as ProjectRuntimeRegistry;
          registry.resolve = () => ({ router: { stats: collector } }) as unknown as ReturnType<ProjectRuntimeRegistry["resolve"]>;
          const usage = registry.usageSnapshotForSdk({ sessionKey: "session" });
          const models = registry.modelUsageSnapshotForSdk({ sessionKey: "session" });
          assert.equal(usage.scope, "session");
          assert.ok(usage.aggregate);
          assert.equal(usage.aggregate.totalRequests, 1);
          assert.equal(usage.aggregate.totalInputTokens, 7);
          assert.equal(usage.aggregate.totalOutputTokens, 2);
          assert.equal(usage.aggregate.totalCost, 0.5);
          assert.deepEqual(usage.aggregate.completeness, accounting!.completeness);
          assert.equal(models.models[0]!.totalCost, 0.5);
          snapshots.push(JSON.parse(JSON.stringify({ usage, models })));
        }
        assert.deepEqual(snapshots[0], snapshots[1]);
        assert.deepEqual(await port.settleInvocation!({ prepared, context }), accounting);
        assert.equal(stats.snapshot().totalRequests, 1);
      } finally {
        cold?.dispose();
        await router.shutdown();
        rmSync(directory, { recursive: true, force: true });
      }
    });
  }
}

for (const usageMode of ["snapshot", "delta"] as const) {
  test(`direct complete keeps its response and one original accounting fact mode=${usageMode}`, async () => {
    let sends = 0;
    let deliveries = 0;
    let facts: readonly ModelAttemptAccounting[] = [];
    const model = createModelRuntime(parseModelConfig({ providers: { p: {
      protocol: "openai", url: "https://example.test/v1", apiKey: "fixture", models: { m: {} },
    } } }), { fetch: async () => {
      sends++;
      return Response.json({ choices: [{ message: { role: "assistant", content: "done" }, finish_reason: "stop" }],
        usage: { prompt_tokens: 7, completion_tokens: 2, total_tokens: 9, cost: 0.5 } });
    } });
    const response = await model.complete({ provider: "p", model: "m", messages: [] }, {
      usageMode, onTransportAccounting(attempts) { deliveries++; facts = attempts; },
    });
    assert.equal(sends, 1);
    assert.equal(deliveries, 1);
    assert.equal(response.role, "assistant");
    assert.equal(response.usage?.nativeCost, 0.5);
    assert.equal(response.usage?.totalTokens, 9);
    assert.equal(facts.length, 1);
    assert.equal(facts[0]!.costUsd, 0.5);
  });
  for (const nonstream of [false, true]) {
    for (const reported of [false, true]) {
      test(`negotiated ${usageMode} complete response nonstream=${nonstream} usage=${reported}`, async () => {
        let sends = 0;
        const directory = mkdtempSync(join(tmpdir(), "C-complete-collector-"));
        const stats = new TokenStatsCollector({ enabled: true, filePath: join(directory, "stats.json") });
        const router = createRouterRuntime({ enabled: false, stats: { enabled: true, filePath: join(directory, "stats.json") } }, {
          usageObserver: {
            stats, getSessionUsage: () => undefined, observeSessionUsage() {},
            observeRequest: record => stats.observe(record), async dispose() { stats.dispose(); },
          },
          modelRuntime: createModelRuntime(parseModelConfig({ providers: { p: {
            protocol: "openai", url: "https://example.test/v1", apiKey: "fixture",
            models: { m: { capabilities: { supportsStreaming: !nonstream } } },
          } } }), { fetch: async (_url, init) => {
            sends++;
            assert.equal(JSON.parse(String(init?.body)).stream, !nonstream);
            return Response.json({ choices: [{ message: { role: "assistant", content: "done" }, finish_reason: "stop" }],
              ...(reported ? { usage: { prompt_tokens: 7, completion_tokens: 2, total_tokens: 9, cost: 0.5 } } : {}),
            });
          } }),
        });
        try {
          const port = createRouterModelInvokerPort(router, { usageMode });
          const context = { sessionId: "session", turnId: "turn", runId: "run", operationId: "operation", invocationId: "invocation" };
          const prepared = await port.prepare({ request: { provider: "p", model: "m", messages: [] }, context });
          const assembler = createModelMessageAssemblerState();
          let started: string | undefined;
          let usageEvents = 0;
          for await (const event of port.stream({ prepared, context })) {
            if (event.type === "request_started") started = event.attemptId;
            if (event.type === "usage") {
              usageEvents++;
              assert.equal(event.usageMode, usageMode);
              assert.equal(event.attemptId, started);
            }
            applyModelEventToAssembler(assembler, event);
          }
          const bill = (await port.settleInvocation!({ prepared, context }))!;
          assert.equal(sends, 1);
          assert.equal(bill.attempts.length, 1);
          assert.equal(bill.attempts[0]!.attemptId, started);
          assert.equal(usageEvents, reported ? 1 : 0);
          const row = router.stats.sessionSnapshot!("session")!.requestLog[0]!;
          if (reported) {
            assert.equal(bill.attempts[0]!.usage?.inputTokens, 7);
            assert.equal(bill.attempts[0]!.usage?.totalTokens, 9);
            assert.equal(bill.knownCostUsd, 0.5);
            assert.equal(assembleAssistantMessage(assembler).usage?.nativeCost, 0.5);
            assert.equal(row.cost?.total, 0.5);
          } else {
            assert.equal(bill.attempts[0]!.usage, undefined);
            assert.equal(bill.attempts[0]!.costUsd, undefined);
            assert.equal(row.usageSource, "unknown");
            assert.equal(row.cost, undefined);
            assert.equal(assembleAssistantMessage(assembler).usage, undefined);
          }
        } finally {
          await router.shutdown();
          rmSync(directory, { recursive: true, force: true });
        }
      });
    }
  }
}
