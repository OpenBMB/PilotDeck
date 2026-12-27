import assert from "node:assert/strict";
import test from "node:test";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createLocalGateway } from "../../src/cli/createLocalGateway.js";
import { createModelRuntime, type CanonicalModelEvent } from "../../src/model/index.js";
import type { GatewayEvent } from "../../src/gateway/protocol/types.js";
import { parseToolsConfig } from "../../src/pilot/config/parseToolsConfig.js";
import type { PilotConfigDiagnostic } from "../../src/pilot/config/types.js";

test("snapshot policy configuration accepts only the three supported modes", () => {
  for (const policy of ["off", "warn", "strict"] as const) {
    const diagnostics: PilotConfigDiagnostic[] = [];
    assert.equal(parseToolsConfig({ writeSnapshotPolicy: policy }, diagnostics)?.writeSnapshotPolicy, policy);
    assert.deepEqual(diagnostics, []);
  }
  for (const policy of [null, true, 1, "disabled"]) {
    const diagnostics: PilotConfigDiagnostic[] = [];
    parseToolsConfig({ writeSnapshotPolicy: policy }, diagnostics);
    assert.ok(diagnostics.some(d => d.path === "tools.writeSnapshotPolicy" && d.severity === "fatal"));
  }
});

for (const policy of [undefined, "off", "warn", "strict"] as const) {
  test(`Gateway -> real bash/Python -> file tools: ${policy ?? "default off"}`, { timeout: 30000 }, async t => {
    const home = await mkdtemp(join(tmpdir(), "pilotdeck-snapshot-policy-"));
    const configPath = join(home, "pilotdeck.yaml");
    await writeFile(configPath, `schemaVersion: 1
agent: { model: test/model }
runtime: { python: { enabled: false } }
model:
  providers:
    test:
      protocol: openai
      url: https://example.test/v1
      apiKey: fixture
      models: { model: {} }
extension:
  builtinPluginsEnabled: { windows-skills: false, browser-use: false, funasr: false }
${policy ? `tools: { writeSnapshotPolicy: ${policy} }` : ""}
`);
    await writeFile(join(home, "target.txt"), "initial\n");
    await writeFile(join(home, "book.ipynb"), JSON.stringify({
      nbformat: 4, nbformat_minor: 5, metadata: {},
      cells: [{ id: "cell", cell_type: "code", source: ["print(1)"], metadata: {}, outputs: [], execution_count: null }],
    }));
    const calls = [
      { name: "write_file", input: { file_path: "target.txt", content: "unread overwrite\n" } },
      { name: "read_file", input: { file_path: "target.txt" } },
      { name: "bash", input: { command: (process.platform === "win32" ? "python" : "python3") + " -c \"from pathlib import Path; Path('target.txt').write_text('from-python')\"" } },
      { name: "edit_file", input: { file_path: "target.txt", old_string: "from-python", new_string: "edited" } },
      { name: "write_file", input: { file_path: "target.txt", content: "final\n" } },
      { name: "edit_notebook", input: { notebook_path: "book.ipynb", cell_id: "cell", new_source: "print(2)" } },
      { name: "read_file", input: { file_path: "target.txt" } },
      { name: "edit_file", input: { file_path: "target.txt", old_string: policy === "strict" ? "from-python" : "final", new_string: "refreshed" } },
    ];
    let step = 0;
    const local = createLocalGateway({
      pilotHome: home, projectRoot: home, builtinSkillsRoot: join(home, "skills"),
      permissionMode: "bypassPermissions",
      env: { PATH: process.env.PATH, PILOT_HOME: home, PILOTDECK_CONFIG_PATH: configPath },
      __testModelFactory(snapshot) {
        return {
          ...createModelRuntime(snapshot.config.model),
          async *stream(): AsyncIterable<CanonicalModelEvent> {
            yield { type: "message_start", role: "assistant" };
            const next = calls[step++];
            if (next) {
              const call = { ...next, id: `step-${step}` };
              yield { type: "tool_call_start", id: call.id, name: call.name };
              yield { type: "tool_call_end", toolCall: call };
              yield { type: "message_end", finishReason: "tool_call" };
            } else {
              yield { type: "text_delta", text: "Done" };
              yield { type: "message_end", finishReason: "stop" };
            }
          },
          async complete() {
            return { role: "assistant" as const, content: [{ type: "text" as const, text: '{"title":"Snapshot test"}' }], finishReason: "stop" as const };
          },
        };
      },
    });
    t.after(async () => { local.dispose(); await rm(home, { recursive: true, force: true, maxRetries: 5 }); });
    const results: Extract<GatewayEvent, { type: "tool_call_finished" }>[] = [];
    for await (const event of local.gateway.submitTurn({
      projectKey: home, sessionKey: "web:snapshot", channelKey: "web", message: "Run the synthetic file workflow.",
    })) {
      assert.notEqual(event.type, "error", JSON.stringify(event));
      if (event.type === "tool_call_finished") results.push(event);
    }
    assert.equal(results.length, calls.length);
    for (let index = 0; index < results.length; index++) {
      const rejected = policy === "strict" && [0, 3, 4, 5].includes(index);
      assert.equal(results[index]!.ok, !rejected, JSON.stringify(results[index]));
      if (rejected) assert.match(JSON.stringify(results[index]), /not been read|changed since the last read/);
    }
    assert.match(JSON.stringify(results[2]), /exitCode":0/, "Python really exited successfully");
    assert.equal(JSON.stringify(results[3]).includes("Warning: write snapshot"), policy === "warn");
    assert.equal(JSON.stringify(results[5]).includes("Warning: write snapshot"), policy === "warn");
    assert.doesNotMatch(JSON.stringify(results[7]), /Warning: write snapshot/, "fresh reads never warn");
    assert.equal(await readFile(join(home, "target.txt"), "utf8"), policy === "strict" ? "refreshed" : "refreshed\n");
    const notebook = JSON.parse(await readFile(join(home, "book.ipynb"), "utf8"));
    assert.equal([notebook.cells[0].source].flat().join(""), policy === "strict" ? "print(1)" : "print(2)");
  });
}
