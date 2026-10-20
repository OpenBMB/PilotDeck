import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { createLocalGateway } from "../../src/cli/createLocalGateway.js";
import { createModelRuntime } from "../../src/model/index.js";
import { parseModelConfig } from "../../src/model/config/parseModelConfig.js";
import { TokenStatsCollector } from "../../src/router/stats/TokenStatsCollector.js";
import { createAgentProjectSessionStorage, readAgentProjectSessionPersistence } from "../../src/session/storage/ProjectSessionStorage.js";
import { getPilotProjectChatDir } from "../../src/pilot/index.js";
import { projectAgentTranscriptEntries } from "../../src/session/projection/AgentTranscriptProjections.js";
import { WEB_HISTORY_PROJECTION_NAMES, type WebTokenUsageProjectionResult } from "../../src/session/projection/WebHistoryProjections.js";

test("native billing reaches original collector, turn result, summary, web latest and cold storage once", async () => {
  const root = await mkdtemp(join(tmpdir(), "E-native-usage-projection-"));
  const previousPilotHome = process.env.PILOT_HOME;
  process.env.PILOT_HOME = root;
  const statsPath = join(root, "router", "stats.json");
  const costs = [0.25, 0.5, 0, undefined, undefined];
  let sends = 0;
  const modelConfig = parseModelConfig({ providers: { p: {
    protocol: "openai", url: "https://example.test/v1", apiKey: "fixture",
    models: { m: { capabilities: { supportsToolUse: true, supportsStreaming: true } } },
  } } });
  const model = createModelRuntime(modelConfig, { fetch: async () => {
    const cost = costs[sends++];
    assert.ok(sends <= costs.length, "No auxiliary calls or automatic resends are expected");
    const frames = [{ choices: [{ delta: { content: "done" } }] },
      { choices: [{ delta: {}, finish_reason: "stop" }],
        ...(sends <= 4 ? { usage: { prompt_tokens: 7, completion_tokens: 2, total_tokens: 9,
          ...(cost !== undefined ? { cost } : {}) } } : {}) }];
    return new Response(frames.map(frame => `data: ${JSON.stringify(frame)}\n\n`).join("") + "data: [DONE]\n\n", {
      headers: { "content-type": "text/event-stream" },
    });
  } });
  await writeFile(join(root, "pilotdeck.yaml"), [
    "schemaVersion: 1", "agent:", "  model: p/m", "  maxContextTokens: 8192", "  maxOutputTokens: 1024",
    "model:", "  providers:", "    p:", "      protocol: openai", "      url: https://example.test/v1", "      apiKey: fixture",
    "      models:", "        m:", "          capabilities:", "            supportsToolUse: true",
    "router:", "  enabled: true", "  tokenSaver:", "    enabled: false", "  autoOrchestrate:", "    enabled: false",
    "  zeroUsageRetry:", "    enabled: false", "  stats:", "    enabled: true", `    filePath: ${statsPath}`, "",
  ].join("\n"));
  const storages: ReturnType<typeof createAgentProjectSessionStorage>[] = [];
  const local = createLocalGateway({
    projectRoot: root, pilotHome: root, permissionMode: "bypassPermissions", env: { PILOT_HOME: root },
    __testModelFactory: () => model,
    sessionTitleProviderFactory: () => ({ providerId: "fixture-null", generate: async () => null }),
    nativeSessionStorage: {
      getProjectChatDir: input => getPilotProjectChatDir(input.projectRoot, input.pilotHome),
      createSessionStorage(input) {
        const storage = createAgentProjectSessionStorage(input);
        storages.push(storage);
        return storage;
      },
    },
  });
  let coldStats: TokenStatsCollector | undefined;
  try {
    const runtime = local.registry.resolve();
    let liveProjection: unknown;
    let unknownProjection: unknown;
    for (const [index, cost] of costs.entries()) {
      const noUsage = index === 4;
      const sessionId = noUsage ? "unknown-billing" : "billing";
      const count = noUsage ? 1 : index + 1;
      const events = [];
      for await (const event of local.gateway.submitTurn({ sessionKey: sessionId, projectKey: root,
        channelKey: "test", runId: `billing-${index}`, message: "Reply done.", timeoutMs: 10_000 })) events.push(event);
      assert.equal(events.some(event => event.type === "error"), false, JSON.stringify(events));
      assert.equal(events.filter(event => event.type === "turn_completed").length, 1, JSON.stringify(events));
      const candidates = storages.filter(value => value.transcriptPath.endsWith(`/${sessionId}.jsonl`) &&
        existsSync(`${value.transcriptPath}.writer.lock`));
      const storage = candidates.find(value => value.projections.snapshot().asOfSequence > 0);
      assert.ok(storage);
      const history = await readAgentProjectSessionPersistence({ projectRoot: root, pilotHome: root, sessionId });
      const results = history.entries.filter(entry => entry.type === "turn_result");
      const settlements = history.entries.filter(entry => entry.type === "model_invocation_settled");
      assert.equal(results.length, count);
      assert.equal(settlements.length, count);
      const result = results.at(-1)!;
      const settlement = settlements.at(-1)!;
      assert.equal(result.result.type, "success");
      assert.equal(result.result.usage.nativeCost, cost);
      assert.equal(settlement.runId, `billing-${index}`);
      assert.equal(settlement.turnId, result.turnId);
      assert.equal(settlement.accounting.attempts.length, 1);
      const attempt = settlement.accounting.attempts[0]!;
      if (cost !== undefined) assert.equal(attempt.costUsd, cost);
      else if (noUsage) assert.equal(attempt.costUsd, undefined);
      else {
        assert.equal(attempt.usage?.nativeCost, undefined);
        assert.equal(attempt.usage?.inputTokens, 7);
        assert.equal(attempt.costSource, "fallback_estimate");
        assert.ok(attempt.costUsd! > 0);
      }
      const row = runtime.router.stats.sessionSnapshot!(sessionId)!.requestLog.at(-1)!;
      assert.equal(row.invocationId, settlement.invocationId);
      assert.equal(row.attemptId, attempt.attemptId);
      assert.equal(row.turnId, result.turnId);
      assert.equal(row.cost?.total, attempt.costUsd);
      assert.equal(row.costSource, attempt.costSource);
      const summary = projectAgentTranscriptEntries(history.entries);
      const expected = noUsage ? undefined : index === 0 ? 0.25 : 0.75;
      assert.equal(summary.usage.nativeCost, expected);
      const web = storage.projections.stateOf<WebTokenUsageProjectionResult>(WEB_HISTORY_PROJECTION_NAMES.tokenUsage);
      assert.equal(web?.latestTurnUsage?.nativeCost, cost);
      if (noUsage) assert.equal(web?.latestTurnUsage, undefined);
      else {
        assert.equal(web?.latestTurnUsage?.inputTokens, 7);
        if (cost === undefined) assert.equal(Object.hasOwn(web!.latestTurnUsage!, "nativeCost"), false);
      }
      const usage = local.registry.usageSnapshotForSdk({ projectKey: root, sessionKey: sessionId });
      assert.ok(usage.aggregate);
      assert.equal(usage.availability, "available");
      assert.equal(usage.aggregate.totalRequests, count);
      const ownerRows = runtime.router.stats.sessionSnapshot!(sessionId)!.requestLog;
      assert.equal(usage.aggregate.totalCost, ownerRows.reduce((sum, entry) => sum + (entry.cost?.total ?? 0), 0));
      if (index < 3) assert.equal(usage.aggregate.totalCost, expected);
      assert.equal(usage.aggregate.completeness?.unknownCostCount, noUsage ? 1 : 0);
      assert.equal(sends, index + 1);
      if (noUsage) unknownProjection = JSON.parse(JSON.stringify(storage.projections.snapshot()));
      else liveProjection = JSON.parse(JSON.stringify(storage.projections.snapshot()));
    }
    const liveStats = JSON.parse(JSON.stringify(runtime.router.stats.snapshot()));
    await local.dispose();
    const cold = createAgentProjectSessionStorage({ projectRoot: root, pilotHome: root, sessionId: "billing" });
    try {
      const history = await cold.restore();
      assert.equal(projectAgentTranscriptEntries(history.entries).usage.nativeCost, 0.75);
      assert.deepEqual(JSON.parse(JSON.stringify(cold.projections.snapshot())), liveProjection);
      const web = cold.projections.stateOf<WebTokenUsageProjectionResult>(WEB_HISTORY_PROJECTION_NAMES.tokenUsage);
      assert.equal(web?.latestTurnUsage?.inputTokens, 7);
      assert.equal(web?.latestTurnUsage?.nativeCost, undefined);
      assert.equal(Object.hasOwn(web!.latestTurnUsage!, "nativeCost"), false);
      for (const fact of history.entries.filter(entry => entry.type === "model_invocation_settled")) {
        const identity = { sessionId: fact.sessionId, turnId: fact.turnId, runId: fact.runId,
          operationId: fact.operationId, invocationId: fact.invocationId };
        assert.deepEqual(await cold.transcript.queryInvocationAccounting!(identity), { state: "settled", accounting: fact.accounting });
      }
    } finally { await cold.dispose(); }
    const unknownCold = createAgentProjectSessionStorage({ projectRoot: root, pilotHome: root, sessionId: "unknown-billing" });
    try {
      const history = await unknownCold.restore();
      assert.equal(projectAgentTranscriptEntries(history.entries).usage.nativeCost, undefined);
      assert.deepEqual(JSON.parse(JSON.stringify(unknownCold.projections.snapshot())), unknownProjection);
      assert.equal(unknownCold.projections.stateOf<WebTokenUsageProjectionResult>(WEB_HISTORY_PROJECTION_NAMES.tokenUsage)?.latestTurnUsage, undefined);
      const result = history.entries.find(entry => entry.type === "turn_result");
      assert.ok(result?.type === "turn_result");
      assert.equal(Object.hasOwn(result.result.usage, "nativeCost"), false);
    } finally { await unknownCold.dispose(); }
    coldStats = new TokenStatsCollector({ enabled: true, filePath: statsPath });
    assert.deepEqual(JSON.parse(JSON.stringify(coldStats.snapshot())), liveStats);
    assert.equal(coldStats.sessionSnapshot("billing")!.aggregate.totalRequests, 4);
    assert.equal(coldStats.sessionSnapshot("unknown-billing")!.aggregate.completeness?.unknownCostCount, 1);
    assert.equal(coldStats.sessionSnapshot("unknown-billing")!.requestLog[0]!.cost, undefined);
    assert.equal(sends, 5);
  } finally {
    coldStats?.dispose();
    await local.dispose();
    if (previousPilotHome === undefined) delete process.env.PILOT_HOME;
    else process.env.PILOT_HOME = previousPilotHome;
    await rm(root, { recursive: true, force: true });
  }
});
