import assert from "node:assert/strict";
import test from "node:test";
import { mkdtemp, rm } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { createNativeModelInvocationProvider, createModelRuntimeFromProviderRegistry, ModelInvocationProviderRegistry, parseModelConfig } from "../../../src/model/index.js";
import { createRouterRuntime } from "../../../src/router/RouterRuntime.js";
import { createNativeRouterUsageObserver } from "../../../src/router/usage/RouterUsageObserver.js";
import { TokenStatsCollector } from "../../../src/router/stats/TokenStatsCollector.js";
import { createRouterModelInvokerPort } from "../../../src/agent/modules/llm/routerModelInvokerAdapter.js";
import { createHostModelInvokerPort } from "../../../src/agent/modules/llm/hostModelInvokerPort.js";
import { createSidecarDefaultModuleDispatcher } from "../../../src/agent/modules/transport/sidecarDefaultModuleDispatcher.js";
import { createSidecarModuleComposition } from "../../../src/agent/modules/transport/sidecarHostModulePorts.js";
import { HostSteerCommit } from "../../../src/agent/modules/steer/HostSteerCommit.js";
import { HostToolCheckpoint } from "../../../src/agent/modules/checkpoint/hostToolCheckpoint.js";
import { createDefaultPermissionContext } from "../../../src/permission/index.js";
import type { ModuleCallRequest } from "../../../src/agent/modules/protocol.js";

for (const mode of ["snapshot", "delta", "legacy"] as const) {
  test(`native producer and host consumer preserve prepared ${mode} with original M13`, async () => {
    const root = await mkdtemp(join(tmpdir(), "C-native-usage-bridge-"));
    const config = parseModelConfig({ providers: { p: {
      protocol: "openai", url: "https://fixture.test/v1", apiKey: "fixture", models: { m: {} },
    } } });
    let sends = 0;
    const registry = new ModelInvocationProviderRegistry();
    registry.register(createNativeModelInvocationProvider(config.providers.p!, { fetch: async () => {
      sends++;
      return Response.json({ choices: [{ message: { role: "assistant", content: "done" }, finish_reason: "stop" }],
        usage: { prompt_tokens: 7, completion_tokens: 2, total_tokens: 9, cost: 0.25 } });
    } }));
    const statsConfig = { enabled: true, filePath: join(root, "stats.jsonl") };
    const router = createRouterRuntime({ enabled: false, stats: statsConfig }, {
      modelRuntime: createModelRuntimeFromProviderRegistry(registry),
      usageObserver: createNativeRouterUsageObserver({ statsConfig }),
    });
    const model = createRouterModelInvokerPort(router);
    const modules = createSidecarModuleComposition({ model, toolExecution: { list: () => [], executeAll: async () => [] } });
    const dispatcher = createSidecarDefaultModuleDispatcher({
      config: { provider: "p", model: "m", cwd: root, permissionMode: "default",
        permissionContext: createDefaultPermissionContext({ cwd: root, canPrompt: false }) }, modules,
      input: { turn: { sessionId: "session", turnId: "turn", messages: [] } },
      steerCommit: new HostSteerCommit(undefined, message => message), checkpoint: new HostToolCheckpoint({}),
      capabilityResultObserver: { onCapabilityResults: async () => undefined }, planTodoHandler: async () => ({}),
    });
    const negotiated = mode === "legacy" ? [] : [mode];
    dispatcher.bindModelUsageModes("original-connection-generation", negotiated);
    const host = createHostModelInvokerPort(async input => {
      const payload = await dispatcher.handlers.model!({ ...input, kind: "request", messageId: input.requestId, method: "module_call" } as ModuleCallRequest);
      return { kind: "response", messageId: "response", inReplyTo: input.requestId, ok: true, payload };
    }, { methods: ["prepare", "stream_next", "close_stream", "settle_invocation"], preparedUsageModes: ["snapshot", "delta"] });
    try {
      const context = { sessionId: "session", turnId: "turn", runId: "run", operationId: "operation", invocationId: "call" };
      const prepared = await host.prepare({ request: { provider: "p", model: "m", messages: [] }, context,
        usageModes: mode === "legacy" ? ["snapshot", "delta"] : [mode] });
      assert.equal(prepared.usageMode, mode === "legacy" ? undefined : mode);
      let usageEvents = 0;
      let attemptId: string | undefined;
      for await (const event of host.stream({ prepared: { ...prepared }, context })) {
        if (event.type === "request_started") attemptId = event.attemptId;
        if (event.type === "usage") {
          usageEvents++;
          assert.equal(event.usageMode, mode === "legacy" ? undefined : mode);
          if (mode !== "legacy") assert.equal(event.attemptId, attemptId);
          assert.equal(event.usage.inputTokens, 7);
        }
      }
      const bill = await host.settleInvocation!({ prepared, context });
      assert.ok(bill);
      assert.equal(sends, 1);
      assert.equal(usageEvents, 1);
      assert.equal(bill.coverage, "attempts");
      assert.equal(bill.attempts.length, 1);
      assert.equal(bill.attempts[0]!.usage?.totalTokens, 9);
      assert.equal(bill.knownCostUsd, 0.25);
      if (mode !== "legacy") assert.equal(bill.attempts[0]!.attemptId, attemptId);
      const live = router.stats.sessionSnapshot!("session")!;
      assert.equal(live.requestLog.length, 1);
      assert.equal(live.requestLog[0]!.attemptId, bill.attempts[0]!.attemptId);
      assert.equal(live.aggregate.totalCost, 0.25);
      const cold = new TokenStatsCollector(statsConfig);
      try { assert.deepEqual(cold.sessionSnapshot("session"), JSON.parse(JSON.stringify(live))); }
      finally { cold.dispose(); }
      assert.deepEqual(await host.settleInvocation!({ prepared, context }), bill);
      assert.equal(sends, 1);
    } finally {
      await dispatcher.dispose(); await router.shutdown(); await registry.dispose();
      await rm(root, { recursive: true, force: true });
    }
  });
}
