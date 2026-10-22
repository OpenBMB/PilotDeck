import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { createLocalGateway } from "../../src/cli/createLocalGateway.js";
import { startGatewayServer } from "../../src/gateway/server/GatewayServer.js";
import { GatewayTransport } from "../../packages/sdk/src/transport.js";
import { experimentalEntities } from "../../packages/sdk/src/entities.js";
import { networkFetchJson } from "../../src/network/fetch.js";
import { LspService } from "../../src/lsp/runtime/LspService.js";
import { createNodeStdioLspProvider } from "../../src/lsp/provider/NodeStdioLspProvider.js";
import { DEFAULT_MODEL_CAPABILITIES } from "../../src/model/protocol/capabilities.js";
import type { ModelRuntime } from "../../src/model/ModelRuntime.js";
import type { CanonicalModelEvent, CanonicalModelRequest } from "../../src/model/protocol/canonical.js";

test("D-X01/X08/X09/X10/X11 actual Gateway turn consumes producers through WebSocket SDK query without duplicate effects", async t => {
  const root = await mkdtemp(join(tmpdir(), "pd-D-gateway-query-"));
  const http = createServer((_request, response) => { httpCalls++; response.end('{"local":true}'); });
  let httpCalls = 0;
  let closeGateway = async () => {};
  let closeServer = async () => {};
  await new Promise<void>(resolve => http.listen(0, "127.0.0.1", resolve));
  t.after(async () => { await closeServer(); await closeGateway(); http.closeAllConnections(); await new Promise<void>(resolve => http.close(() => resolve())); await rm(root, { recursive: true, force: true }); });
  const endpoint = `http://127.0.0.1:${(http.address() as { port: number }).port}`;
  await writeFile(join(root, "pilotdeck.yaml"), `schemaVersion: 1
agent:
  model: test/test
router:
  enabled: false
extension:
  builtinPluginsEnabled:
    funasr: false
model:
  providers:
    test:
      protocol: openai
      url: http://127.0.0.1:1
      apiKey: test-only
      models:
        test:
          capabilities:
            supportsToolUse: true
`);
  await mkdir(join(root, ".pilotdeck"));
  await writeFile(join(root, "source.ts"), "const value = 1;\n");
  await writeFile(join(root, ".pilotdeck", "mcp.json"), JSON.stringify({ mcpServers: { real: {
    command: process.execPath, args: ["--import", import.meta.resolve("tsx"),
      fileURLToPath(new URL("./D-mcp-server.ts", import.meta.url)), join(root, "effects"), join(root, "mcp.pid")], env: { NODE_OPTIONS: "" },
  } } }));
  const calls = [
    { id: "D-gateway-write", name: "write_file", input: { file_path: "effect.txt", content: "one actual write" } },
    { id: "D-gateway-network", name: "D_local_http", input: {} },
    { id: "D-gateway-mcp", name: "mcp__real__marker", input: {} },
    { id: "D-gateway-lsp", name: "lsp", input: { operation: "hover", file_path: "source.ts", line: 1, character: 7 } },
  ];
  let stages = 0;
  const model: ModelRuntime = {
    async *stream(_request: CanonicalModelRequest): AsyncIterable<CanonicalModelEvent> {
      yield { type: "request_started", provider: "test", model: "test" };
      yield { type: "message_start", role: "assistant" };
      const call = calls[stages++];
      if (call) {
        yield { type: "tool_call_start", id: call.id, name: call.name };
        yield { type: "tool_call_end", toolCall: call };
        yield { type: "message_end", finishReason: "tool_call" };
      } else { yield { type: "text_delta", text: "done" }; yield { type: "message_end", finishReason: "stop" }; }
    },
    async complete() { return { role: "assistant", content: [], finishReason: "stop" }; },
    getCapabilities() { return { ...DEFAULT_MODEL_CAPABILITIES, supportsToolUse: true, maxContextTokens: 128000, maxOutputTokens: 8192 }; },
    getMultimodal() { return { input: ["text"] }; },
    getProviderProtocol() { return "openai"; },
    getProviderBaseUrl() { return "http://127.0.0.1:1"; },
  };
  const local = createLocalGateway({ projectRoot: root, pilotHome: root, env: { PILOT_HOME: root }, permissionMode: "bypassPermissions",
    sessionTitleProviderFactory: () => ({ providerId: "none", generate: async () => null }),
    lspServiceFactory: () => {
      const service = new LspService();
      service.registerProvider(createNodeStdioLspProvider({ id: "D-real-lsp", command: process.execPath,
        args: [fileURLToPath(new URL("./D-lsp-server.mjs", import.meta.url)), join(root, "lsp.pids"), "normal"],
        extensionToLanguage: { ".ts": "typescript" }, shutdownTimeoutMs: 100 }));
      return service;
    },
    __testModelFactory: () => model, extraTools: [{ name: "D_local_http", description: "local HTTP acceptance", kind: "custom",
      inputSchema: { type: "object" }, isReadOnly: () => true, isConcurrencySafe: () => true,
      async execute() { const result = await networkFetchJson(endpoint); return { content: [{ type: "text", text: result.text }] }; } }] });
  closeGateway = async () => { await local.dispose(); };
  const events = [];
  for await (const event of local.gateway.submitTurn({ sessionKey: "D-gateway-session", projectKey: root, channelKey: "test",
    runId: "D-gateway-turn", message: "Execute registered acceptance calls" })) events.push(event);
  for (const call of calls) {
    const finished = events.find(event => event.type === "tool_call_finished" && event.toolCallId === call.id);
    assert.ok(finished?.type === "tool_call_finished" && finished.ok, JSON.stringify(events.filter(event => event.type === "tool_call_finished")));
  }
  assert.equal(await readFile(join(root, "effect.txt"), "utf8"), "one actual write");
  assert.equal(httpCalls, 1);
  const server = await startGatewayServer({ gateway: local.gateway, port: 0, token: "D-local-query-token" });
  const transport = new GatewayTransport({ url: server.wsUrl, token: server.token });
  closeServer = async () => { transport.close(); await server.close(); };
  const api = experimentalEntities(transport);
  const input = { projectId: root, sessionId: "D-gateway-session" };
  for (const entityType of ["tool.execution", "mcp.call", "network.request", "lsp.query"]) {
    const page = await api.query({ ...input, entityType });
    assert.ok(page.records.length >= 2, `${entityType}: ${JSON.stringify(page)}`);
    assert.ok(page.records.some(record => record.data.entityChange.phase === "confirmed"), entityType);
    assert.equal(page.completeness, "process_local");
    assert.equal(page.durability, "memory");
    const repeated = await api.query({ ...input, entityType });
    assert.deepEqual(repeated.records.map(row => row.eventId), page.records.map(row => row.eventId));
    assert.equal((await api.query({ ...input, sessionId: "foreign", entityType })).records.length, 0);
  }
  await assert.rejects(api.query({ ...input, projectId: join(root, "foreign"), entityType: "tool.execution" }));
  assert.equal(httpCalls, 1);
  const lspPids = (await readFile(join(root, "lsp.pids"), "utf8")).trim().split("\n").map(Number);
  assert.equal(lspPids.length, 1);
  for (const pid of lspPids) assert.throws(() => process.kill(pid, 0), { code: "ESRCH" });
  t.diagnostic(JSON.stringify({ entry: "createLocalGateway -> actual AgentLoop -> ToolRuntime -> original sink -> GatewayWsConnection -> SDK",
    provider: "deterministic test driver; no external calls", httpEffects: httpCalls, lspPids,
    sources: ["tool.execution", "mcp.call", "network.request", "lsp.query"] }));
});
