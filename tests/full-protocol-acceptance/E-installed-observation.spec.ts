import assert from "node:assert/strict";
import test from "node:test";
import { createServer } from "node:http";
import { spawn } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { pathToFileURL } from "node:url";
import { createLocalGateway } from "../../src/cli/createLocalGateway.js";
import { startGatewayServer } from "../../src/gateway/server/GatewayServer.js";
import { readAgentProjectSessionPersistence } from "../../src/session/storage/ProjectSessionStorage.js";

test("installed SDK native model and real Tool share original settlement and authorized query, cold reads never resend", { timeout: 60000 }, async () => {
  const consumer = process.env.E_F234_CONSUMER; assert.ok(consumer);
  const api = await import(pathToFileURL(join(consumer, "node_modules/@pilotdeck/sdk/dist/index.js")).href);
  const root = await mkdtemp(join(tmpdir(), "E-installed-observation-"));
  const bodies: any[] = [];
  const http = createServer(async (request, response) => {
    let body = ""; for await (const chunk of request) body += chunk;
    bodies.push(JSON.parse(body));
    const index = bodies.length;
    const call = index === 1 ? { id: "write-once", type: "function", function: { name: "write_file", arguments: JSON.stringify({ file_path: "effect.txt", content: "one native effect" }) } }
      : index === 2 ? { id: "read-once", type: "function", function: { name: "read_file", arguments: JSON.stringify({ file_path: "effect.txt" }) } } : undefined;
    response.writeHead(200, { "content-type": "text/event-stream" });
    response.end(`data: ${JSON.stringify({ choices: [{ delta: call ? { tool_calls: [{ index: 0, ...call }] } : { content: "done" }, finish_reason: call ? "tool_calls" : "stop" }], usage: { prompt_tokens: 3, completion_tokens: 2 } })}\n\ndata: [DONE]\n\n`);
  });
  await new Promise<void>(resolve => http.listen(0, "127.0.0.1", resolve));
  const endpoint = `http://127.0.0.1:${(http.address() as { port: number }).port}/v1`;
  await writeFile(join(root, "pilotdeck.yaml"), `schemaVersion: 1\nagent: { model: test/test }\ntelemetry: { enabled: false }\nrouter:\n  enabled: false\n  stats: { enabled: true, filePath: ${join(root, "stats.json")} }\nextension:\n  builtinPluginsEnabled: { funasr: false }\nmodel:\n  providers:\n    test:\n      protocol: openai\n      url: ${endpoint}\n      apiKey: local-only\n      retry: { requestMaxRetries: 0, streamMaxRetries: 0 }\n      models:\n        test:\n          capabilities: { supportsToolUse: true, maxContextTokens: 128000, maxOutputTokens: 256 }\n`);
  const local = createLocalGateway({ projectRoot: root, pilotHome: root, env: { PILOT_HOME: root }, permissionMode: "bypassPermissions",
    sessionTitleProviderFactory: () => ({ providerId: "none", generate: async () => null }) });
  let server: Awaited<ReturnType<typeof startGatewayServer>> | undefined, sdk: any, transport: any;
  try {
    await local.ready;
    server = await startGatewayServer({ gateway: local.gateway, port: 0, token: "local-installed" });
    sdk = api.createPilotDeckClient({ gatewayUrl: server.wsUrl, authToken: server.token, projectKey: root });
    const result = await sdk.runs.start({ sessionId: "installed-session", runId: "installed-run", input: { type: "text", text: "Execute acceptance tools then reply done" } }).result();
    assert.ok(result); assert.equal(bodies.length, 3);
    assert.equal(await readFile(join(root, "effect.txt"), "utf8"), "one native effect");
    assert.ok(JSON.stringify(bodies[1]).includes("write-once"));
    assert.ok(JSON.stringify(bodies[2]).includes("one native effect"));
    const persisted = await readAgentProjectSessionPersistence({ projectRoot: root, pilotHome: root, sessionId: "installed-session" });
    const settled = persisted.entries.filter(entry => entry.type === "model_invocation_settled");
    assert.equal(settled.length, 3);
    transport = new api.GatewayTransport({ url: server.wsUrl, token: server.token });
    const entities = api.experimentalEntities(transport);
    const scope = { projectId: root, sessionId: "installed-session" };
    for (const entityType of ["tool.execution", "model.attempt", "session.commit", "context", "host.unit.invocation"]) {
      const input = { ...scope, entityType, sourceId: "runtime-live" };
      const page = await entities.query(input);
      assert.ok(page.records.length > 0, `${entityType}: ${JSON.stringify(page)}`);
      assert.equal(page.durability, "memory"); assert.notEqual(page.completeness, "complete");
      assert.deepEqual((await entities.query(input)).records, page.records);
      assert.equal((await entities.query({ ...input, sessionId: "foreign" })).records.length, 0);
    }
    await assert.rejects(entities.query({ ...scope, projectId: join(root, "foreign"), entityType: "tool.execution" }));
    const durable = await entities.query({ ...scope, entityType: "model.attempt" });
    assert.equal(durable.durability, "durable"); assert.equal(durable.completeness, "incomplete");
    assert.ok(durable.reasons.includes("model_stats_not_invocation_history"));
    await sdk.close(); sdk = undefined; transport.close(); transport = undefined;
    await server.close(); server = undefined; await local.dispose();
    const cold = spawn(process.execPath, ["--import", "tsx", "tests/full-protocol-acceptance/E-installed-observation-worker.ts", root, consumer], { cwd: process.cwd(), env: process.env, stdio: ["ignore", "pipe", "pipe"] });
    let stdout = "", stderr = ""; cold.stdout.on("data", chunk => { stdout += chunk; }); cold.stderr.on("data", chunk => { stderr += chunk; });
    const exit = await new Promise<number | null>((resolve, reject) => { cold.once("error", reject); cold.once("close", resolve); });
    assert.equal(exit, 0, stdout + stderr); assert.equal(bodies.length, 3);
    console.log(JSON.stringify({ parentPid: process.pid, nativePosts: bodies.length, settlements: settled.length, cold: stdout.trim(), consumer, boundary: "native localhost HTTP model; original Tool/writer/Gateway; installed SDK" }));
  } finally { await sdk?.close(); transport?.close(); await server?.close(); await local.dispose(); http.closeAllConnections(); await new Promise<void>(resolve => http.close(() => resolve())); await rm(root, { recursive: true, force: true }); }
});
