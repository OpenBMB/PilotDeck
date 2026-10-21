import assert from "node:assert/strict";
import test from "node:test";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { AgentRuntimeConfig } from "../../src/agent/runtime/AgentRuntimeConfig.js";
import type { AgentRuntimeDependencies } from "../../src/agent/runtime/AgentRuntimeDependencies.js";
import { SUBAGENT_DEFINITIONS } from "../../src/agent/sub/builtinSubagentTypes.js";
import { createLocalGateway } from "../../src/cli/createLocalGateway.js";

test("native CLI child factory returns independent contexts without optional binding parameters", { timeout: 45_000 }, async t => {
  const root = await mkdtemp(join(tmpdir(), "E-child-context-factory-"));
  await writeFile(join(root, "pilotdeck.yaml"), "schemaVersion: 1\nagent: { model: p/m }\nmodel:\n  providers:\n    p:\n      protocol: openai\n      url: http://127.0.0.1:1\n      apiKey: fixture\n      models:\n        m:\n          capabilities: { supportsToolUse: true }\n");
  let parent: { config: AgentRuntimeConfig; dependencies: AgentRuntimeDependencies } | undefined;
  const local = createLocalGateway({ projectRoot: root, pilotHome: root, permissionMode: "bypassPermissions",
    sessionTitleProviderFactory: () => ({ providerId: "fixture", generate: async () => null }),
    __testAgentLoopFactory: input => {
      parent = input;
      return { snapshotFileState: () => ({}), async *run(input) {
        const result = { type: "success" as const, sessionId: input.turn.sessionId, turnId: input.turn.turnId,
          finalMessage: { role: "assistant" as const, content: [{ type: "text" as const, text: "ready" }] },
          stopReason: "completed" as const, usage: {}, permissionDenials: [], turns: 1,
          startedAt: new Date().toISOString(), completedAt: new Date().toISOString() };
        yield { type: "turn_completed" as const, sessionId: input.turn.sessionId, turnId: input.turn.turnId, result };
        return { result, messages: input.turn.messages };
      } };
    } });
  t.after(async () => { await local.dispose(); await rm(root, { recursive: true, force: true }); });
  for await (const event of local.gateway.submitTurn({ sessionKey: "parent", projectKey: root,
    channelKey: "test", message: "ready" })) assert.notEqual(event.type, "error", JSON.stringify(event));
  assert.ok(parent);
  const factory = parent.dependencies.subagentComposition?.createContext;
  assert.ok(factory);
  const definition = SUBAGENT_DEFINITIONS["general-purpose"];
  const first = factory(definition);
  const second = factory(definition);
  try {
    assert.ok(first);
    assert.ok(second);
    assert.notEqual(first, second);
    assert.notEqual(first, parent.dependencies.context);
    assert.notEqual(second, parent.dependencies.context);
  } finally { await first?.dispose?.(); await second?.dispose?.(); }
});
