import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { createRouterModelInvokerPort } from "../../src/agent/modules/llm/routerModelInvokerAdapter.js";
import { createModelRuntime, type CanonicalModelRequest } from "../../src/model/index.js";
import { parseModelConfig } from "../../src/model/config/parseModelConfig.js";
import { createRouterRuntime } from "../../src/router/RouterRuntime.js";
import { createModelStatsEntitySource } from "../../src/router/stats/ModelStatsEntitySource.js";
import type { RouterStatsRecord } from "../../src/router/stats/TokenStatsCollector.js";

for (const isMainAgent of [true, false]) {
  test(`restricted tools preserve host role and project in original journal main=${isMainAgent}`, async () => {
    const directory = mkdtempSync(join(tmpdir(), "C-model-attribution-"));
    const projectRoot = join(directory, "host-project");
    const executionWorkspace = join(directory, "execution", "workspace");
    let sends = 0;
    const model = createModelRuntime(parseModelConfig({ providers: { p: { protocol: "openai",
      url: "https://example.invalid/v1", apiKey: "fixture", models: { m: {} } } } }), {
      fetch: async () => {
        sends++;
        return new Response(`data: ${JSON.stringify({ choices: [{ delta: { content: "ok" }, finish_reason: "stop" }],
          usage: { prompt_tokens: 3, completion_tokens: 1 } })}\n\ndata: [DONE]\n\n`,
        { headers: { "content-type": "text/event-stream" } });
      },
    });
    const router = createRouterRuntime({ enabled: true,
      scenarios: { default: { id: "p/m", provider: "p", model: "m" } },
      stats: { enabled: true, filePath: join(directory, "stats.json") } }, { modelRuntime: model });
    const request: CanonicalModelRequest = { provider: "p", model: "m", messages: [{ role: "user",
      content: [{ type: "text", text: "Read the file." }] }],
      tools: [{ name: "read_file", description: "Read", inputSchema: { type: "object" } }] };
    const context = { sessionId: "shared-session", turnId: "turn", runId: "run", invocationId: "call" };
    try {
      const port = createRouterModelInvokerPort(router, { isMainAgent, projectPath: projectRoot });
      const prepared = await port.prepare({ request, context });
      // Keep the existing routing heuristic while separating actual caller identity.
      assert.equal((prepared.opaque as { isSubagent: boolean }).isSubagent, true);
      for await (const _event of port.stream({ prepared, context })) {}
      const bill = await port.settleInvocation!({ prepared, context });
      assert.equal(sends, 1);
      assert.equal(bill?.attempts.length, 1);
      const journal = router.stats.readEntityJournal!();
      const rows = journal.lines.filter(Boolean).map(line => JSON.parse(line) as RouterStatsRecord);
      assert.equal(rows.length, 1);
      assert.equal(rows[0]!.role, isMainAgent ? "main" : "subagent");
      assert.equal(rows[0]!.projectPath, projectRoot);
      assert.equal(rows[0]!.invocationId, context.invocationId);
      assert.equal(rows[0]!.attemptId, bill!.attempts[0]!.attemptId);
      const scope = { projectId: projectRoot, sessionId: context.sessionId };
      const source = createModelStatsEntitySource({ scope, projectRoot, collector: router.stats });
      const page = await source.read({ scope, limit: 10 });
      assert.equal(page.records.length, 1);
      assert.equal(page.completeness, "incomplete");
      assert.ok(page.reasons.includes("model_stats_not_invocation_history"));
      const wrongProject = createModelStatsEntitySource({ scope, projectRoot: executionWorkspace, collector: router.stats });
      assert.deepEqual((await wrongProject.read({ scope, limit: 10 })).records, []);

      const decision = await router.decide({ request, sessionId: context.sessionId, isMainAgent });
      for await (const _event of router.execute(decision, prepared.request, {
        sessionId: context.sessionId, turnId: "legacy-turn", logicalCallId: "legacy-call", projectPath: executionWorkspace,
      })) {}
      const legacyRows = router.stats.readEntityJournal!().lines.filter(Boolean).map(line => JSON.parse(line) as RouterStatsRecord);
      assert.equal(sends, 2);
      assert.equal(legacyRows.length, 2);
      assert.equal(legacyRows[1]!.role, "subagent");
      assert.equal(legacyRows[1]!.projectPath, executionWorkspace);
      assert.equal((await source.read({ scope, limit: 10 })).records.length, 1);
    } finally {
      await router.shutdown();
      rmSync(directory, { recursive: true, force: true });
    }
  });
}
