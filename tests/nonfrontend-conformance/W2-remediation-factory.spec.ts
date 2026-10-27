import assert from "node:assert/strict";
import test from "node:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createEdgeClawMemoryProviderFromConfig } from "../../src/context/memory/createEdgeClawMemoryProviderFromConfig.js";
import { parseModelConfig } from "../../src/model/config/parseModelConfig.js";

test("actual memory factory uses isolated package delegation with original host identity", async () => {
  assert.ok(process.env.W2_MEMORY_PACKAGE_ENTRY, "Run this fixture with the isolated package loader profile");
  const root = await mkdtemp(join(tmpdir(), "W2-factory-"));
  const created = createEdgeClawMemoryProviderFromConfig({ projectRoot: root, config: { enabled: true, provider: "edgeclaw", captureStrategy: "last_turn", includeAssistant: false, rootDir: join(root, "store"), model: "fixture/model" }, modelConfig: parseModelConfig({ providers: { fixture: { protocol: "openai-responses", url: "https://fixture.invalid/v1", apiKey: "local-fixture", models: { model: {} } } } }) });
  assert.ok(created);
  const calls: unknown[] = [];
  try {
    await created.provider.retrieve({ query: "recall project context", sessionId: "s", projectRoot: root, recentMessages: [], modelCallRequired: true, modelExecution: { sessionId: "s", turnId: "t", runId: "r", operationId: "o" }, modelCall: async input => { calls.push(input.execution); return '{"route":"none"}'; } });
    assert.deepEqual(calls, [{ sessionId: "s", turnId: "t", runId: "r", operationId: "o" }]);
    const controller = new AbortController();
    controller.abort(new Error("fixture cancelled"));
    await assert.rejects(created.provider.retrieve({ query: "recall another context", sessionId: "s", projectRoot: root, recentMessages: [], signal: controller.signal, modelCallRequired: true, modelExecution: { sessionId: "s", turnId: "t2", runId: "r", operationId: "o2" }, modelCall: async () => assert.fail("preabort must not invoke host") }));
    assert.equal(calls.length, 1);
  } finally { created.service.close(); await rm(root, { recursive: true, force: true }); }
});
