import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parseEnv } from "node:util";
import { parse } from "yaml";
import { createNativeModelInvocationProvider, ModelInvocationProviderRegistry, parseModelConfig } from "../../src/model/index.js";
import { createRouterRuntime } from "../../src/router/RouterRuntime.js";
import { createRegistryRouterModelInvocationPort } from "../../src/router/provider/RouterModelInvocationPort.js";
import { TokenStatsCollector } from "../../src/router/stats/TokenStatsCollector.js";
import type { ModelAttemptAccounting } from "../../src/model/protocol/accounting.js";
import type { InvocationLogRecord } from "../../src/storage/invocationStorage.js";

test("authorized real provider completes and cancels with original attempt usage and cold stats", async () => {
  const env = parseEnv(readFileSync("/Users/a1/Desktop/.env_test", "utf8"));
  const raw = parse(readFileSync("/Users/a1/.pilotdeck/pilotdeck.yaml", "utf8"));
  const route = raw.model.providers.provider2;
  assert.ok(env.PILOTDECK_MODEL_API_KEY, "Required process-only credential absent");
  assert.ok(route.apiKey === env.PILOTDECK_MODEL_API_KEY, "Configured route requires re-inventory");
  assert.ok(route.protocol === "anthropic" && route.models["claude-sonnet-5"], "Approved route unavailable");
  const original = parseModelConfig({ providers: { provider2: {
    protocol: route.protocol, url: route.url, models: route.models, apiKey: env.PILOTDECK_MODEL_API_KEY,
    timeoutMs: 45000, retry: { requestMaxRetries: 0, streamMaxRetries: 0 },
  } } }).providers.provider2!;
  const evidence: { maxSends: number; totalSends: number; remoteComputationStopped: string; runs: object[] } = {
    maxSends: 2, totalSends: 0, remoteComputationStopped: "unverified", runs: [],
  };
  const save = () => writeFileSync(join(process.env.TMPDIR!, "provider-summary.json"), JSON.stringify(evidence, null, 2));
  save();
  for (const kind of ["complete", "cancel"] as const) {
    let sends = 0, content = 0, cancelledOnContent = false;
    const registry = new ModelInvocationProviderRegistry();
    registry.register(createNativeModelInvocationProvider(original, { fetch: async (input, init) => {
      if (sends >= 1 || evidence.totalSends >= 2) throw new Error("W2 send limit");
      sends++; evidence.totalSends++; save();
      return fetch(input, init);
    } }));
    const stats = { enabled: true, filePath: join(process.env.TMPDIR!, `${kind}-stats.json`) };
    const router = createRouterRuntime({ enabled: false, stats }, { modelInvoker: createRegistryRouterModelInvocationPort(registry) });
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(new Error("W2 deadline")), 45000);
    const facts: ModelAttemptAccounting[] = [];
    const audits: InvocationLogRecord[] = [];
    const sessionId = `W2-real-${kind}`, logicalCallId = `W2-real-${kind}-invocation`;
    let failed = false, passed = false;
    try {
      try {
        for await (const event of router.execute({ provider: "provider2", model: "claude-sonnet-5", scenarioType: "explicit",
          isSubagent: false, orchestrating: false, resolvedFrom: "explicit", mutations: {} }, {
          provider: "provider2", model: "claude-sonnet-5", stream: true, maxOutputTokens: kind === "complete" ? 128 : 256,
          messages: [{ role: "user", content: [{ type: "text", text: kind === "complete" ? "Reply with exactly OK."
            : "Count from 1 to 100, spelling each number in English on a separate line." }] }],
        }, { sessionId, turnId: "W2-environment", logicalCallId, workspaceId: "W2-isolated", usageMode: "snapshot",
          abortSignal: controller.signal, onAttemptAccounting: fact => facts.push(structuredClone(fact)),
          invocationLogSink: { stage() {}, async append(record) { audits.push(record); } },
        })) {
          if (event.type === "error") failed = true;
          if (event.type === "text_delta" || event.type === "thinking_delta") {
            content++;
            if (kind === "cancel" && !cancelledOnContent) { cancelledOnContent = true; controller.abort(new Error("W2 cancel after content")); }
          }
        }
      } catch { failed = true; }
      clearTimeout(timer);
      assert.equal(sends, 1);
      assert.equal(facts.length, 1);
      const fact = facts[0]!;
      assert.equal(fact.status, kind === "complete" ? "completed" : "cancelled");
      assert.ok(content > 0);
      assert.equal(cancelledOnContent, kind === "cancel");
      if (kind === "complete") { assert.equal(failed, false); assert.equal(fact.usageSource, "provider"); assert.ok(fact.usage); }
      assert.equal(audits.length, 1);
      assert.equal(audits[0]!.requestId, fact.attemptId);
      assert.equal(audits[0]!.logicalCallId, logicalCallId);
      assert.equal(audits[0]!.outcome, kind === "complete" ? "success" : "aborted");
      const live = router.stats.sessionSnapshot!(sessionId)!;
      assert.equal(live.requestLog.length, 1);
      assert.equal(live.requestLog[0]!.attemptId, fact.attemptId);
      assert.equal(live.requestLog[0]!.status, fact.status);
      assert.deepEqual(JSON.parse(JSON.stringify(live.requestLog[0]!.usage)), JSON.parse(JSON.stringify(fact.usage ?? {})));
      await router.stats.flush();
      const cold = new TokenStatsCollector(stats);
      try { assert.deepEqual(JSON.parse(JSON.stringify(cold.sessionSnapshot(sessionId))), JSON.parse(JSON.stringify(live))); }
      finally { cold.dispose(); }
      passed = true;
    } finally {
      clearTimeout(timer);
      await router.shutdown();
      await registry.dispose();
      // Persist derived facts only; requests, responses, configuration and errors stay in memory.
      evidence.runs.push({ kind, passed, sends, contentEvents: content, cancelledOnContent, settled: true,
        statuses: facts.map(fact => fact.status), usageSources: facts.map(fact => fact.usageSource),
        usagePresent: facts.map(fact => !!fact.usage), auditCount: audits.length, cleanupCompleted: true });
      save();
    }
  }
});
