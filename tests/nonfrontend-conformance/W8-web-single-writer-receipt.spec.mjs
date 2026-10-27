import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

import { createLocalGateway } from "../../src/cli/createLocalGateway.ts";
import { createModelRuntime } from "../../src/model/index.ts";
import { readAgentProjectSessionPersistence } from "../../src/session/storage/ProjectSessionStorage.ts";

const config = (root) => `schemaVersion: 1
agent:
  model: test/test
model:
  providers:
    test:
      protocol: openai
      url: http://127.0.0.1:1/v1
      apiKey: w8-fixture
      models:
        test: {}
router:
  tokenSaver:
    enabled: false
  autoOrchestrate:
    enabled: false
  zeroUsageRetry:
    enabled: false
  stats:
    enabled: false
`;

test("W8 Web host has one durable writer and read-only entity projection", async () => {
  const root = await mkdtemp(join(tmpdir(), "pilotdeck-w8-single-writer-"));
  let local;
  try {
    await writeFile(join(root, "pilotdeck.yaml"), config(root));
    let sends = 0;
    local = createLocalGateway({
      projectRoot: root,
      pilotHome: root,
      fallbackProjectRoot: root,
      permissionMode: "bypassPermissions",
      env: { PILOT_HOME: root, PILOTDECK_TELEMETRY_DISABLED: "1" },
      sessionTitleProviderFactory: () => ({ providerId: "w8-fixture", generate: async () => null }),
      __testModelFactory: (snapshot) => createModelRuntime(snapshot.config.model, {
        fetch: async () => {
          sends += 1;
          return new Response(
            'data: {"choices":[{"delta":{"content":"ok"},"finish_reason":"stop"}],"usage":{"prompt_tokens":2,"completion_tokens":1}}\n\ndata: [DONE]\n\n',
            { headers: { "content-type": "text/event-stream" } },
          );
        },
      }),
    });

    const events = [];
    for await (const event of local.gateway.submitTurn({
      sessionKey: "w8-session",
      projectKey: root,
      channelKey: "web",
      runId: "w8-run",
      message: "Reply ok.",
      timeoutMs: 10_000,
    })) events.push(event);

    assert.equal(sends, 1);
    assert.equal(events.filter((event) => event.type === "turn_completed").length, 1);
    assert.equal(events.some((event) => event.type === "error"), false, JSON.stringify(events));

    const history = await readAgentProjectSessionPersistence({
      projectRoot: root,
      pilotHome: root,
      sessionId: "w8-session",
    });
    const accepted = history.entries.filter((entry) => entry.type === "accepted_input");
    const results = history.entries.filter((entry) => entry.type === "turn_result");
    assert.equal(accepted.length, 1);
    assert.equal(results.length, 1);

    const beforeQueries = history.entries.length;
    const query = { projectId: root, sessionId: "w8-session", entityType: "session.entry" };
    const first = await local.gateway.entitiesQuery(query);
    const second = await local.gateway.entitiesQuery(query);
    assert.equal(first.durability, "durable");
    assert.deepEqual(second.records, first.records);
    const afterQueries = (await readAgentProjectSessionPersistence({
      projectRoot: root,
      pilotHome: root,
      sessionId: "w8-session",
    })).entries;
    assert.equal(afterQueries.length, beforeQueries);
  } finally {
    await local?.dispose();
    await rm(root, { recursive: true, force: true });
  }
});
