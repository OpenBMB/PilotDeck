import assert from "node:assert/strict";
import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { createLocalGateway } from "../../src/cli/createLocalGateway.js";
import { createModelRuntime } from "../../src/model/index.js";
import { parseModelConfig } from "../../src/model/config/parseModelConfig.js";
import { TokenStatsCollector, type RouterStatsRecord } from "../../src/router/stats/TokenStatsCollector.js";
import { readAgentProjectSessionPersistence, readSubagentProjectSessionPersistence } from "../../src/session/storage/ProjectSessionStorage.js";

test("native parent-child-parent settles each original attempt once without billing the child report again",
  { timeout: 30_000 }, async t => {
    const root = await mkdtemp(join(tmpdir(), "C-parent-child-usage-"));
    const previousPilotHome = process.env.PILOT_HOME;
    process.env.PILOT_HOME = root;
    const sessionId = "parent";
    const observed: RouterStatsRecord[] = [];
    const observe = TokenStatsCollector.prototype.observe;
    t.mock.method(TokenStatsCollector.prototype, "observe", function(this: TokenStatsCollector, record: RouterStatsRecord) {
      observed.push(structuredClone(record));
      return observe.call(this, record);
    });
    const inputs: Record<string, unknown>[] = [];
    const amounts = [
      { prompt_tokens: 7, completion_tokens: 2, total_tokens: 9, cost: 0.25 },
      { prompt_tokens: 11, completion_tokens: 3, total_tokens: 14, cost: 0.5 },
      { prompt_tokens: 13, completion_tokens: 4, total_tokens: 17, cost: 0.125 },
    ];
    const model = createModelRuntime(parseModelConfig({ providers: { p: {
      protocol: "openai", url: "https://example.invalid/v1", apiKey: "local-fixture",
      models: { m: { capabilities: { supportsToolUse: true, supportsStreaming: true } } },
    } } }), { fetch: async (_url, init) => {
      assert.ok(inputs.length < 3, "No provider count, retry or auxiliary request is allowed");
      const index = inputs.length;
      inputs.push(JSON.parse(String(init?.body)) as Record<string, unknown>);
      const delta = index === 0 ? { role: "assistant", tool_calls: [{ index: 0, id: "delegate-child",
        type: "function", function: { name: "agent", arguments: JSON.stringify({ description: "Fixed child report",
          prompt: "Reply with the fixed child report.", subagent_type: "general-purpose" }) } }] }
        : { role: "assistant", content: index === 1 ? "Scope: fixture\nResult: child done\nKey files: none\nFiles changed: none\nIssues: none" : "Parent done." };
      return new Response(`data: ${JSON.stringify({ choices: [{ index: 0, delta,
        finish_reason: index === 0 ? "tool_calls" : "stop" }], usage: amounts[index] })}\n\ndata: [DONE]\n\n`,
      { headers: { "content-type": "text/event-stream" } });
    } });
    await writeFile(join(root, "pilotdeck.yaml"), [
      "schemaVersion: 1", "agent: { model: p/m, maxContextTokens: 32768, maxOutputTokens: 4096 }",
      "router:", "  enabled: true", "  tokenSaver: { enabled: false }", "  autoOrchestrate: { enabled: false }",
      "  zeroUsageRetry: { enabled: false }", `  stats: { enabled: true, filePath: ${JSON.stringify(join(root, "stats.json"))} }`,
      "extension:", "  builtinPluginsEnabled: { funasr: false }", "model:", "  providers:", "    p:",
      "      protocol: openai", "      url: https://example.invalid/v1", "      apiKey: local-fixture",
      "      models:", "        m:", "          capabilities: { supportsToolUse: true, supportsStreaming: true }", "",
    ].join("\n"));
    const local = createLocalGateway({ projectRoot: root, pilotHome: root, permissionMode: "bypassPermissions",
      env: { PILOT_HOME: root }, __testModelFactory: () => model,
      sessionTitleProviderFactory: () => ({ providerId: "fixture-null", generate: async () => null }),
    });
    try {
      const events = [];
      for await (const event of local.gateway.submitTurn({ sessionKey: sessionId, projectKey: root,
        channelKey: "test", runId: "parent-run", message: "Delegate the fixed child report, then reply Parent done.",
        timeoutMs: 20_000 })) events.push(event);
      assert.equal(events.some(event => event.type === "error"), false, JSON.stringify(events));
      assert.equal(events.filter(event => event.type === "turn_completed").length, 1, JSON.stringify(events));
      assert.equal(inputs.length, 3);
      const parent = await readAgentProjectSessionPersistence({ projectRoot: root, pilotHome: root, sessionId });
      const started = parent.entries.find(entry => entry.type === "subagent_started");
      assert.ok(started?.type === "subagent_started" && started.subagentSessionId);
      const child = await readSubagentProjectSessionPersistence({ projectRoot: root, pilotHome: root,
        parentSessionId: sessionId, sessionId: started.subagentSessionId, sidechainId: started.subagentId });
      const parentBills = parent.entries.filter(entry => entry.type === "model_invocation_settled");
      const childBills = child.entries.filter(entry => entry.type === "model_invocation_settled");
      assert.equal(parentBills.length, 2);
      assert.equal(childBills.length, 1);
      const parentResult = parent.entries.find(entry => entry.type === "turn_result");
      const childResult = child.entries.find(entry => entry.type === "turn_result");
      const report = parent.entries.find(entry => entry.type === "subagent_completed");
      assert.ok(parentResult?.type === "turn_result" && childResult?.type === "turn_result");
      assert.ok(report?.type === "subagent_completed");
      assert.equal(report.errored, false);
      assert.equal(parentResult.result.usage.inputTokens, 20);
      assert.equal(parentResult.result.usage.outputTokens, 6);
      assert.equal(parentResult.result.usage.nativeCost, 0.375);
      assert.equal(childResult.result.usage.inputTokens, 11);
      assert.equal(childResult.result.usage.outputTokens, 3);
      assert.equal(childResult.result.usage.nativeCost, 0.5);
      assert.equal(report.usage?.totalTokens, 14);
      assert.match(JSON.stringify(inputs[2]!.messages), /child done/);
      const router = local.registry.resolve().router;
      const rows = router.stats.readEntityJournal!().lines.filter(Boolean).map(line => JSON.parse(line) as RouterStatsRecord);
      assert.equal(observed.length, 3);
      assert.equal(rows.length, 3);
      assert.equal(new Set(rows.map(row => row.attemptId)).size, 3);
      for (const bill of [...parentBills, ...childBills]) {
        assert.equal(bill.accounting.attempts.length, 1);
        const attempt = bill.accounting.attempts[0]!;
        const matches = rows.filter(row => row.attemptId === attempt.attemptId && row.invocationId === bill.invocationId);
        assert.equal(matches.length, 1);
        assert.equal(matches[0]!.sessionId, bill.sessionId);
        assert.equal(matches[0]!.turnId, bill.turnId);
        assert.equal(matches[0]!.cost?.total, attempt.costUsd);
        assert.equal(matches[0]!.role, bill.sessionId === sessionId ? "main" : "subagent");
        assert.equal(matches[0]!.projectPath, root);
      }
      assert.equal(router.stats.sessionSnapshot!(sessionId)!.aggregate.totalRequests, 2);
      assert.equal(router.stats.sessionSnapshot!(started.subagentSessionId)!.aggregate.totalRequests, 1);
      assert.equal(router.stats.snapshot().totalRequests, 3);
      assert.equal(router.stats.snapshot().totalCost, 0.875);
      assert.equal(router.stats.snapshot().totalInputTokens, 31);
      await writeFile(join(root, "acceptance.json"), JSON.stringify({
        scope: "native default stdio one-shot with injected local fetch; no network or cumulative budget validation",
        sends: inputs.length, observes: observed.length, rows,
        parentUsage: parentResult.result.usage, childUsage: childResult.result.usage, report,
        settlements: [...parentBills, ...childBills], aggregate: router.stats.snapshot(),
      }, null, 2));
      t.diagnostic(`artifact: ${join(root, "acceptance.json")}`);
    } finally {
      await local.dispose();
      if (previousPilotHome === undefined) delete process.env.PILOT_HOME;
      else process.env.PILOT_HOME = previousPilotHome;
    }
  });
