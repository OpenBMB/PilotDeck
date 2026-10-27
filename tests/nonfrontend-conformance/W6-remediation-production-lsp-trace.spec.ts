import assert from "node:assert/strict";
import test from "node:test";
import { mkdtemp, realpath, rm, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { execFile, spawn, type ChildProcess } from "node:child_process";
import { promisify } from "node:util";
import { createLocalGateway } from "../../src/cli/createLocalGateway.js";
import { LspService } from "../../src/lsp/runtime/LspService.js";
import { createNodeStdioLspProvider } from "../../src/lsp/provider/NodeStdioLspProvider.js";
import { RuntimeEntityStore } from "../../src/agent/runtime/observation/EntityTracking.js";
import type { RuntimeRecord } from "../../src/agent/runtime/observation/RuntimeObservation.js";
import type { ModelRuntime, CanonicalModelEvent, CanonicalModelRequest } from "../../src/model/index.js";
import { DEFAULT_MODEL_CAPABILITIES } from "../../src/model/protocol/capabilities.js";

test("production Gateway turn retains native LSP original facts for cold SDK trace queries", async () => {
  const root = await realpath(await mkdtemp(join(process.env.W6_ARTIFACT_ROOT!, "production-lsp-trace-")));
  const storageRoot = join(root, "invocations");
  const original: RuntimeRecord[] = [];
  const children: ChildProcess[] = [];
  let local: ReturnType<typeof createLocalGateway> | undefined;
  try {
    await writeFile(join(root, "pilotdeck.yaml"), "schemaVersion: 1\nagent: { model: local/test }\nrouter: { enabled: false }\nmodel:\n  providers:\n    local:\n      protocol: openai\n      url: http://127.0.0.1:1\n      apiKey: local-only\n      models: { test: {} }\n");
    await writeFile(join(root, "source.ts"), "const value = 1;\n");
    const model = {
      async *stream(request: CanonicalModelRequest): AsyncIterable<CanonicalModelEvent> {
        yield { type: "request_started", provider: "local", model: "test" };
        yield { type: "message_start", role: "assistant" };
        if (!request.messages.some(message => message.content.some(block => block.type === "tool_result"))) {
          yield { type: "tool_call_start", id: "original-lsp-call", name: "lsp" };
          yield { type: "tool_call_end", toolCall: { id: "original-lsp-call", name: "lsp",
            input: { operation: "hover", file_path: "source.ts", line: 1, character: 1 } } };
          yield { type: "message_end", finishReason: "tool_call" };
        } else {
          yield { type: "text_delta", text: "complete" };
          yield { type: "message_end", finishReason: "stop" };
        }
      },
      async complete() { return { role: "assistant", content: [], finishReason: "stop" }; },
      getCapabilities() { return { ...DEFAULT_MODEL_CAPABILITIES, supportsToolUse: true }; },
      getMultimodal() { return { input: ["text"] }; }, getProviderProtocol() { return "openai"; }, getProviderBaseUrl() {},
    } as ModelRuntime;
    local = createLocalGateway({ projectRoot: root, pilotHome: root, permissionMode: "bypassPermissions",
      env: { PILOT_HOME: root, PILOTDECK_STORAGE_ROOT: storageRoot, PILOTDECK_TELEMETRY_ENABLED: "0" },
      entityStore: new RuntimeEntityStore(4096, { emit(record) { original.push(record); } }),
      __testModelFactory: () => model,
      lspServiceFactory() {
        const service = new LspService();
        service.registerProvider(createNodeStdioLspProvider({ id: "production-native-lsp", command: process.execPath,
          args: [resolve("tests/nonfrontend-conformance/W6-native-lsp-fixture.mjs")], extensionToLanguage: { ".ts": "typescript" },
          shutdownTimeoutMs: 100, requestTimeoutMs: 1000,
          spawn(...args) { const child = spawn(...args); children.push(child); return child; } }));
        return service;
      } });
    const events = [];
    for await (const event of local.gateway.submitTurn({ sessionKey: "original-session", projectKey: root,
      channelKey: "test", message: "Inspect the symbol once." })) events.push(event);
    assert.ok(events.some(event => event.type === "tool_call_finished" && JSON.stringify(event).includes("production LSP value")));
    await local.dispose(); local = undefined;
    assert.equal(children.length, 1);
    assert.ok(children.every(child => child.exitCode !== null || child.signalCode !== null));
    const facts = original.filter(record => (record.data.entityChange as any)?.entity.type === "lsp.query");
    assert.equal(facts.length, 2);
    assert.deepEqual(facts.map(record => (record.data.entityChange as any).phase), ["started", "confirmed"]);
    const { stdout } = await promisify(execFile)(process.execPath, ["--import", "tsx", "--import", "./tests/nonfrontend-conformance/W6-native-admission-loader.mjs", "tests/nonfrontend-conformance/W6-trace-query-worker.mjs",
      JSON.stringify({ projectRoot: root, storageRoot, scope: { projectId: root, sessionId: "original-session" } })],
      { timeout: 15000, maxBuffer: 2 * 1024 * 1024 });
    const line = stdout.split("\n").find(line => line.startsWith("W6_QUERY_RESULT:")); assert.ok(line, stdout);
    const page = JSON.parse(line.slice("W6_QUERY_RESULT:".length));
    assert.deepEqual([...(page.first.records ?? []), ...(page.second?.records ?? [])].map(record => record.eventId),
      facts.map(record => record.eventId), "cold production resolver must read the original LSP facts, not regenerate them");
    assert.equal(page.first.completeness, "incomplete");
    assert.equal(children.length, 1);
  } finally { await local?.dispose(); await rm(root, { recursive: true, force: true }); }
});
