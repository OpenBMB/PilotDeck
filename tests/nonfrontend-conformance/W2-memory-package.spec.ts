import assert from "node:assert/strict";
import test from "node:test";
import { LlmMemoryExtractor as PackageExtractor } from "edgeclaw-memory-core";
import { LlmMemoryExtractor as SourceExtractor } from "../../src/context/memory/edgeclaw-memory-core/src/core/skills/llm-extraction.js";

for (const [name, Extractor] of [["source", SourceExtractor], ["package", PackageExtractor]] as const) {
  test(`W2-MEMORY-01 ${name} entry delegates recall to the supplied host model call`, async () => {
    let calls = 0;
    const extractor = new Extractor({
      agents: { defaults: { model: { primary: "fixture/model" } } },
      models: { providers: { fixture: { models: [{ id: "model", api: "openai-responses" }] } } },
    }, undefined);
    // No URL or credentials: this case cannot dispatch an external request.
    const input = { query: "recall project context", modelCall: async () => {
      calls++;
      return '{"route":"project"}';
    }, modelExecution: { sessionId: "s", turnId: "t", runId: "r", operationId: "o" } };
    const route = await extractor.decideFileMemoryRoute(input);
    assert.deepEqual({ calls, route }, { calls: 1, route: "project" });
  });
}
