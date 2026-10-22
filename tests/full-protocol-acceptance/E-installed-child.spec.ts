import assert from "node:assert/strict";
import test from "node:test";
import { createServer } from "node:http";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { join, dirname, resolve } from "node:path";
import { tmpdir } from "node:os";
import { pathToFileURL } from "node:url";
import { createLocalGateway } from "../../src/cli/createLocalGateway.js";
import { startGatewayServer } from "../../src/gateway/server/GatewayServer.js";
import { createAgentProjectSessionStorage, readAgentProjectSessionPersistence } from "../../src/session/storage/ProjectSessionStorage.js";
import { readTranscript } from "../../src/session/transcript/TranscriptReader.js";

test("installed SDK original agent tool runs native child and original parent and child settlement owners", { timeout: 45000 }, async () => {
  const consumer = process.env.E_F234_CONSUMER; assert.ok(consumer);
  const api = await import(pathToFileURL(join(consumer, "node_modules/@pilotdeck/sdk/dist/index.js")).href);
  const root = await mkdtemp(join(tmpdir(), "E-installed-child-"));
  const bodies: any[] = [];
  const http = createServer(async (request, response) => {
    let raw = ""; for await (const chunk of request) raw += chunk;
    const body = JSON.parse(raw); bodies.push(body);
    const call = bodies.length === 1 ? { id: "original-child", type: "function", function: { name: "agent", arguments: JSON.stringify({ description: "Inspect child fixture", prompt: "CHILD_ACCEPTANCE reply child complete", subagent_type: "general-purpose" }) } } : undefined;
    response.writeHead(200, { "content-type": "text/event-stream" });
    response.end(`data: ${JSON.stringify({ choices: [{ delta: call ? { tool_calls: [{ index: 0, ...call }] } : { content: bodies.length === 2 ? "child complete" : "parent complete" }, finish_reason: call ? "tool_calls" : "stop" }], usage: { prompt_tokens: 4, completion_tokens: 2 } })}\n\ndata: [DONE]\n\n`);
  });
  await new Promise<void>(resolve => http.listen(0, "127.0.0.1", resolve));
  const endpoint = `http://127.0.0.1:${(http.address() as { port: number }).port}/v1`;
  await writeFile(join(root, "pilotdeck.yaml"), `schemaVersion: 1\nagent: { model: test/test }\ntelemetry: { enabled: false }\nrouter:\n  enabled: false\n  stats: { enabled: true, filePath: ${join(root, "stats.json")} }\nextension:\n  builtinPluginsEnabled: { funasr: false }\nmodel:\n  providers:\n    test:\n      protocol: openai\n      url: ${endpoint}\n      apiKey: local-only\n      retry: { requestMaxRetries: 0, streamMaxRetries: 0 }\n      models:\n        test:\n          capabilities: { supportsToolUse: true, maxContextTokens: 128000, maxOutputTokens: 256 }\n`);
  const local = createLocalGateway({ projectRoot: root, pilotHome: root, env: { PILOT_HOME: root }, permissionMode: "bypassPermissions", sessionTitleProviderFactory: () => ({ providerId: "none", generate: async () => null }) });
  let server: Awaited<ReturnType<typeof startGatewayServer>> | undefined, sdk: any, transport: any;
  try {
    await local.ready; server = await startGatewayServer({ gateway: local.gateway, port: 0, token: "native-child" });
    sdk = api.createPilotDeckClient({ gatewayUrl: server.wsUrl, authToken: server.token, projectKey: root });
    await sdk.runs.start({ sessionId: "parent", runId: "parent-run", input: { type: "text", text: "Run acceptance child" } }).result();
    assert.equal(bodies.length, 3); assert.ok(JSON.stringify(bodies[1]).includes("CHILD_ACCEPTANCE"));
    assert.ok(JSON.stringify(bodies[2]).includes("child complete"));
    const history = await readAgentProjectSessionPersistence({ projectRoot: root, pilotHome: root, sessionId: "parent" });
    const started = history.entries.find(entry => entry.type === "subagent_started"); assert.ok(started && started.type === "subagent_started");
    assert.ok(history.entries.some(entry => entry.type === "subagent_completed" && entry.subagentId === started.subagentId));
    const storage = createAgentProjectSessionStorage({ projectRoot: root, pilotHome: root, sessionId: "parent" });
    const path = resolve(dirname(storage.transcriptPath), started.transcriptRelativePath); await storage.dispose();
    const childHistory = await readTranscript(path);
    assert.equal(history.entries.filter(entry => entry.type === "model_invocation_settled").length, 2);
    assert.equal(childHistory.entries.filter(entry => entry.type === "model_invocation_settled").length, 1);
    const before = await readFile(path, "utf8");
    transport = new api.GatewayTransport({ url: server.wsUrl, token: server.token });
    const entities = api.experimentalEntities(transport);
    for (const sessionId of ["parent", started.subagentSessionId]) {
      assert.ok(sessionId); const page = await entities.query({ projectId: root, sessionId, entityType: "model.attempt", sourceId: "runtime-live" });
      assert.ok(page.records.length > 0, JSON.stringify(page)); assert.equal(page.durability, "memory");
      assert.deepEqual((await entities.query({ projectId: root, sessionId, entityType: "model.attempt", sourceId: "runtime-live" })).records, page.records);
    }
    assert.equal(await readFile(path, "utf8"), before); assert.equal(bodies.length, 3);
    console.log(JSON.stringify({ consumer, nativePosts: 3, parentSettlements: 2, childSettlements: 1, childSessionId: started.subagentSessionId, originalTool: true, sameQuery: true }));
  } finally { await sdk?.close(); transport?.close(); await server?.close(); await local.dispose(); http.closeAllConnections(); await new Promise<void>(resolve => http.close(() => resolve())); await rm(root, { recursive: true, force: true }); }
});
