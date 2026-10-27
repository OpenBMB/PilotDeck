import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import test from "node:test";
import { createLocalGateway } from "../../src/cli/createLocalGateway.js";
import { DEFAULT_MODEL_CAPABILITIES } from "../../src/model/protocol/capabilities.js";
import { nodeProjectSessionStorageProvider } from "../../src/session/storage/ProjectSessionStorageProvider.js";

for (const autoCompact of [false, true]) test(`native Gateway loop with auto-compact ${autoCompact} preserves selected policy and unbound provider ownership`, async () => {
  const root = await mkdtemp(join(process.env.W6_ARTIFACT_ROOT!, "context-loop-"));
  await writeFile(join(root, "pilotdeck.yaml"), `schemaVersion: 1\nagent: { model: local/test }\nagentLoop: { preset: minimal, plugins: ${autoCompact ? "[{ id: pilotdeck.auto-compact }]" : "[]"} }\nrouter: { enabled: false }\nmodel:\n  providers:\n    local:\n      protocol: openai\n      url: http://127.0.0.1:1\n      apiKey: local-only\n      models: { test: {} }\n`);
  let unbound = 0; let disposed = 0; let main = 0; let selected = 0;
  const transcriptPaths = new Set<string>();
  const native = nodeProjectSessionStorageProvider;
  const local = createLocalGateway({ projectRoot: root, pilotHome: root,
    env: { PILOT_HOME: root, PILOTDECK_TELEMETRY_ENABLED: "0" },
    storageProvider: { create(input) { transcriptPaths.add(input.transcriptPath); return native.create(input); } },
    compactionProviderFactory() {
      selected++;
      return { autoCompact: async () => { unbound++; assert.fail("unbound project model must never execute"); },
        buildPostCompactMessages: () => [], truncateHeadPreservingCheckpoint: messages => messages,
        dispose() { disposed++; } };
    },
    __testModelFactory: () => ({
      async *stream(request) {
        if (request.metadata?.purpose !== "session_title_generation") main++;
        yield { type: "request_started", provider: "local", model: "test" };
        yield { type: "message_start", role: "assistant" };
        yield { type: "text_delta", text: request.metadata?.purpose === "session_title_generation" ? '{"title":"Local"}' : "original answer" };
        yield { type: "message_end", finishReason: "stop" };
      },
      async complete() { return { role: "assistant", content: [], finishReason: "stop" }; },
      getCapabilities: () => ({ ...DEFAULT_MODEL_CAPABILITIES, maxContextTokens: 128000, maxOutputTokens: 8192 }),
      getMultimodal: () => ({ input: ["text"] }), getProviderProtocol: () => "openai", getProviderBaseUrl() {},
    }),
  });
  try {
    const events = [];
    for await (const event of local.gateway.submitTurn({ sessionKey: "original-session", projectKey: root, channelKey: "test", message: "answer once" })) events.push(event);
    assert.equal(unbound, 0); assert.equal(main, 1); assert.equal(selected, 1);
    assert.ok(events.some(event => event.type === "turn_completed" && event.resultType === "success"));
    const rows = (await Promise.all([...transcriptPaths].map(async path => (await readFile(path, "utf8")).trim().split("\n").filter(Boolean).map(JSON.parse)))).flat();
    const failures = rows.filter(row => row.type === "compaction_failed");
    assert.equal(failures.length, autoCompact ? 1 : 0, "only selected auto-compact policy records the original failed attempt");
    assert.ok(failures.every(row => JSON.stringify(row).includes("session-bound provider")));
    assert.equal(rows.some(row => row.type === "compaction_completed" && row.status === "compacted"), false);
    await writeFile(join(process.env.W6_ARTIFACT_ROOT!, `context-loop-${autoCompact}-${process.pid}.json`), JSON.stringify({ main, unbound, selected, failures, events }, null, 2));
  } finally { await local.dispose(); await rm(root, { recursive: true, force: true }); }
  assert.equal(disposed, 1, "only project owner disposes selected provider");
});
