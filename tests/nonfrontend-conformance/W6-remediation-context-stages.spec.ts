import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import test from "node:test";
import { createLocalGateway } from "../../src/cli/createLocalGateway.js";
import { TokenBudgetManager, type CompactionPort } from "../../src/context/index.js";
import { DEFAULT_MODEL_CAPABILITIES } from "../../src/model/protocol/capabilities.js";
import { nodeProjectSessionStorageProvider } from "../../src/session/storage/ProjectSessionStorageProvider.js";
import type { CanonicalModelRequest } from "../../src/model/index.js";

for (const { autoCompact, recreate } of [{ autoCompact: false, recreate: false }, { autoCompact: true, recreate: false }, { autoCompact: false, recreate: true }]) test(`Selected Context stages retain instruction, title and project ownership with automatic policy ${autoCompact}${recreate ? " after reload" : ""}`, async () => {
  const root = await mkdtemp(join(process.env.W6_ARTIFACT_ROOT!, "context-stages-"));
  const sessionId = "context-stages-session";
  const requests: CanonicalModelRequest[] = [], instructionReads: string[] = [], cacheSessions: string[] = [];
  const transcriptPaths = new Set<string>();
  const budget = new TokenBudgetManager();
  let budgetCalls = 0, policyCalls = 0, selected = 0, opaqueCalls = 0, disposed = 0;
  let titleCalls = 0, titleDisposed = 0, released = 0;
  let releasedBeforeShutdown = 0;
  const compaction: CompactionPort = {
    budget: {
      evaluate(messages, maxContextTokens, options) { budgetCalls++; return budget.evaluate(messages, maxContextTokens, options); },
      estimateMessagesTokens(messages) { return budget.estimateMessagesTokens(messages); },
    },
    policy: { evaluateSnapshot(snapshot) { policyCalls++; return { type: "skip", snapshot }; } },
    async autoCompact() { opaqueCalls++; assert.fail("project closure must not replace session orchestration"); },
    buildPostCompactMessages: () => [], truncateHeadPreservingCheckpoint: messages => messages,
    dispose() { disposed++; },
  };
  await writeFile(join(root, "pilotdeck.yaml"), `schemaVersion: 1\nagent: { model: local/test }\nagentLoop: { preset: minimal, plugins: ${autoCompact ? "[{ id: pilotdeck.auto-compact }]" : "[]"} }\nrouter: { enabled: false }\nmodel:\n  providers:\n    local:\n      protocol: openai\n      url: http://127.0.0.1:1\n      apiKey: local-only\n      models: { test: {} }\n`);
  const local = createLocalGateway({ projectRoot: root, pilotHome: root,
    env: { PILOT_HOME: root, PILOTDECK_TELEMETRY_ENABLED: "0" },
    contextStorage: {
      instructionStorage: {
        async readText(path) { instructionReads.push(path); if (path === join(root, "PILOTDECK.md")) return "Selected stage instruction."; throw new Error("missing"); },
        async readDirectory() { return []; },
      },
      toolResultSpill: { async writeTextIfAbsent() { return { created: true }; }, async copyFileIfAbsent() { return { created: true }; } },
    },
    storageProvider: { create(input) { transcriptPaths.add(input.transcriptPath); return nodeProjectSessionStorageProvider.create(input); } },
    compactionProviderFactory() { selected++; return { ...compaction }; },
    promptCacheCoordinatorFactory: () => ({ createPlan(id) { cacheSessions.push(id); return undefined; }, reset() {}, release(id) { assert.equal(id, sessionId); released++; } }),
    sessionTitleProviderFactory: () => ({ providerId: "W6-selected-title", async generate(input) { titleCalls++; assert.equal(input.sessionId, sessionId); return "Selected title"; }, dispose() { titleDisposed++; } }),
    __testModelFactory: () => ({
      async *stream(request) {
        requests.push(request);
        yield { type: "request_started", provider: request.provider, model: request.model };
        yield { type: "message_start", role: "assistant" };
        yield { type: "text_delta", text: "selected stage response" };
        yield { type: "message_end", finishReason: "stop" };
      },
      async complete() { return { role: "assistant", content: [], finishReason: "stop" }; },
      getCapabilities: () => ({ ...DEFAULT_MODEL_CAPABILITIES, maxContextTokens: 128000, maxOutputTokens: 8192 }),
      getMultimodal: () => ({ input: ["text"] }), getProviderProtocol: () => "openai", getProviderBaseUrl() {},
    }),
  });
  try {
    const events = [];
    for await (const event of local.gateway.submitTurn({ sessionKey: sessionId, projectKey: root, channelKey: "test", message: "Use selected providers" })) events.push(event);
    assert.ok(events.some(event => event.type === "turn_completed" && event.resultType === "success"));
    assert.equal(requests.length, 1, "selected title provider makes no extra model request");
    assert.match(requests[0].systemPrompt ?? "", /Selected stage instruction/);
    assert.ok(instructionReads.includes(join(root, "PILOTDECK.md")));
    assert.equal(titleCalls, 1); assert.equal(selected, 1); assert.equal(opaqueCalls, 0);
    assert.ok(cacheSessions.length > 0); assert.ok(cacheSessions.every(id => id === sessionId));
    assert.equal(policyCalls > 0, autoCompact, "only selected automatic policy invokes stage provider");
    assert.equal(budgetCalls, 0, "AgentLoop request-level evaluator takes precedence over legacy project budget");
    assert.equal(disposed, 0, "borrowed session provider remains live before project shutdown");
    const rows = (await Promise.all([...transcriptPaths].map(async path => (await readFile(path, "utf8")).trim().split("\n").filter(Boolean).map(JSON.parse)))).flat();
    assert.equal(rows.some(row => row.type === "compaction_failed"), false);
    assert.equal(rows.some(row => row.type === "compaction_completed" && row.status === "compacted"), false);
    if (recreate) {
      await local.gateway.reloadExtensions!({ projectKey: root });
      const replacementEvents = [];
      for await (const event of local.gateway.submitTurn({ sessionKey: sessionId, projectKey: root, channelKey: "test", message: "Use replacement Context" })) replacementEvents.push(event);
      assert.ok(replacementEvents.some(event => event.type === "turn_completed" && event.resultType === "success"));
      assert.equal(requests.length, 2); assert.equal(selected, 2);
      releasedBeforeShutdown = released;
    }
  } finally { await local.dispose(); await rm(root, { recursive: true, force: true }); }
  assert.equal(disposed, recreate ? 2 : 1); assert.equal(titleDisposed, recreate ? 2 : 1);
  assert.equal(released - releasedBeforeShutdown, 1, "owned session Context must release selected prompt-cache session after root shutdown");
});
