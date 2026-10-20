import assert from "node:assert/strict";
import test from "node:test";
import { mkdtemp, writeFile, rm } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { createLocalGateway } from "../../src/cli/createLocalGateway.js";
import { createModelRuntime } from "../../src/model/ModelRuntime.js";
import { parseModelConfig } from "../../src/model/config/parseModelConfig.js";
import { readAgentProjectSessionPersistence, createAgentProjectSessionStorage } from "../../src/session/storage/ProjectSessionStorage.js";

test("CLI native judge shares original session settlement, strict consumer and Router M13 across two sessions", async () => {
  const root = await mkdtemp(join(tmpdir(), "E-native-judge-"));
  const previousHome = process.env.PILOT_HOME;
  const previousStorage = process.env.PILOTDECK_STORAGE_ROOT;
  process.env.PILOT_HOME = root;
  process.env.PILOTDECK_STORAGE_ROOT = join(root, "storage");
  const sends: string[] = [];
  const modelConfig = parseModelConfig({ providers: { p: { protocol: "openai", url: "https://example.test/v1", apiKey: "fixture",
    models: { main: { capabilities: { supportsStreaming: true, supportsToolUse: true } }, judge: { capabilities: { supportsStreaming: false } } },
  } } });
  const model = createModelRuntime(modelConfig, { fetch: async (_url, init) => {
    const body = JSON.parse(String(init?.body));
    sends.push(body.model);
    assert.ok(sends.length <= 4, "one judge and one main send per session");
    return new Response(JSON.stringify({ choices: [{ message: { role: "assistant", content: body.model === "judge" ? "<tier>simple</tier>" : "done" }, finish_reason: "stop" }],
      usage: { prompt_tokens: 7, completion_tokens: 2, total_tokens: 9, cost: body.model === "judge" ? 0.125 : 0.25 } }), {
      headers: { "content-type": "application/json" },
    });
  } });
  await writeFile(join(root, "pilotdeck.yaml"), [
    "schemaVersion: 1", "agent:", "  model: p/main", "  maxContextTokens: 8192", "  maxOutputTokens: 1024",
    "model:", "  providers:", "    p:", "      protocol: openai", "      url: https://example.test/v1", "      apiKey: fixture",
    "      models:", "        main:", "          capabilities:", "            supportsToolUse: true", "        judge:", "          capabilities:", "            supportsStreaming: false",
    "router:", "  enabled: true", "  tokenSaver:", "    enabled: true", "    judge: p/judge", "    defaultTier: simple",
    "    tiers:", "      simple:", "        model: p/main", "    judgeTimeoutMs: 5000",
    "  autoOrchestrate:", "    enabled: false", "  zeroUsageRetry:", "    enabled: false", "  stats:", "    enabled: true", "",
  ].join("\n"));
  const local = createLocalGateway({ projectRoot: root, pilotHome: root, env: { PILOT_HOME: root, PILOTDECK_STORAGE_ROOT: join(root, "storage") }, permissionMode: "bypassPermissions",
    __testModelFactory: () => model, sessionTitleProviderFactory: () => ({ providerId: "none", generate: async () => null }) });
  try {
    const runtime = local.registry.resolve();
    for (const session of ["one", "two"]) {
      const events = [];
      for await (const event of local.gateway.submitTurn({ sessionKey: session, projectKey: root, channelKey: "test", runId: `run-${session}`,
        message: "Reply done.", timeoutMs: 10_000 })) events.push(event);
      assert.equal(events.some(event => event.type === "error"), false, JSON.stringify(events));
      assert.equal(events.filter(event => event.type === "turn_completed").length, 1, JSON.stringify(events));
      const history = await readAgentProjectSessionPersistence({ projectRoot: root, pilotHome: root, sessionId: session });
      const settlements = history.entries.filter(entry => entry.type === "model_invocation_settled");
      assert.equal(settlements.length, 2);
      const judge = settlements.find(entry => entry.accounting.attempts[0]?.model === "judge");
      const main = settlements.find(entry => entry.accounting.attempts[0]?.model === "main");
      assert.ok(judge); assert.ok(main);
      assert.equal(judge.sessionId, session); assert.equal(judge.turnId, main.turnId);
      assert.equal(judge.runId, main.runId); assert.equal(judge.operationId, main.operationId);
      assert.notEqual(judge.invocationId, main.invocationId);
      assert.equal(judge.accounting.coverage, "attempts"); assert.equal(judge.accounting.knownCostUsd, 0.125);
      const rows = runtime.router.stats.sessionSnapshot!(session)!.requestLog;
      assert.equal(rows.length, 2);
      const judgeRows = rows.filter(row => row.model === "judge");
      assert.equal(judgeRows.length, 1);
      assert.equal(judgeRows[0]!.attemptId, judge.accounting.attempts[0]!.attemptId);
      assert.equal(judgeRows[0]!.invocationId, judge.invocationId);
      assert.equal(judgeRows[0]!.cost?.total, 0.125);
      assert.deepEqual(sends, session === "one" ? ["judge", "main"] : ["judge", "main", "judge", "main"]);
    }
    await local.dispose();
    for (const sessionId of ["one", "two"]) {
      const cold = createAgentProjectSessionStorage({ projectRoot: root, pilotHome: root, sessionId });
      try {
        const restored = await cold.restore();
        for (const entry of restored.entries.filter(entry => entry.type === "model_invocation_settled")) {
          const identity = { sessionId, turnId: entry.turnId, runId: entry.runId, operationId: entry.operationId, invocationId: entry.invocationId };
          assert.deepEqual(await cold.transcript.queryInvocationAccounting!(identity), { state: "settled", accounting: entry.accounting });
        }
      } finally { await cold.dispose(); }
    }
    assert.equal(sends.length, 4);
  } finally {
    await local.dispose();
    if (previousHome === undefined) delete process.env.PILOT_HOME; else process.env.PILOT_HOME = previousHome;
    if (previousStorage === undefined) delete process.env.PILOTDECK_STORAGE_ROOT; else process.env.PILOTDECK_STORAGE_ROOT = previousStorage;
    await rm(root, { recursive: true, force: true });
  }
});
