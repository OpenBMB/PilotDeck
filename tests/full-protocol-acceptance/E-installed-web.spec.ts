import assert from "node:assert/strict";
import test from "node:test";
import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { pathToFileURL } from "node:url";
import { createLocalGateway } from "../../src/cli/createLocalGateway.js";
import { startGatewayServer } from "../../src/gateway/server/GatewayServer.js";
import { SopExecutionClient } from "../../src/sop/execution/SopExecutionClient.js";
import { RuntimeEntityStore } from "../../src/agent/runtime/observation/EntityTracking.js";
import type { CanonicalModelRequest } from "../../src/model/index.js";

test("E-X03 installed SDK drives original Gateway SOP root with real runtime and same public entity sink", { timeout: 60000 }, async () => {
  const consumer = process.env.E_F234_CONSUMER; assert.ok(consumer);
  const sdkModule = await import(pathToFileURL(join(consumer, "node_modules/@pilotdeck/sdk/dist/index.js")).href);
  const root = await mkdtemp(join(tmpdir(), "E-sop-installed-"));
  const listener = createServer(); await new Promise<void>(resolve => listener.listen(0, "127.0.0.1", resolve));
  const port = (listener.address() as { port: number }).port; await new Promise<void>(resolve => listener.close(() => resolve()));
  const endpoint = `http://127.0.0.1:${port}`, token = "local-only-sop";
  const child = spawn("/Users/a1/Desktop/claw/openbmb/StaffDeck-final-accepted/backend/.venv/bin/python", ["-m", "uvicorn", "staffdeck_sop_runtime.execution_api_v4:app_factory", "--factory", "--host", "127.0.0.1", "--port", String(port)], {
    cwd: root, env: { ...process.env, PYTHONPATH: join(process.cwd(), "packages/sop-runtime/src"), SOP_V4_DB: join(root, "runtime.sqlite"), SOP_V4_HOST_TOKEN: token }, stdio: ["ignore", "ignore", "pipe"],
  });
  let stderr = ""; child.stderr.on("data", value => { stderr += value; });
  const exited = new Promise<void>((resolve, reject) => { child.once("error", reject); child.once("close", () => resolve()); });
  let local: ReturnType<typeof createLocalGateway> | undefined, server: Awaited<ReturnType<typeof startGatewayServer>> | undefined, sdk: any, transport: any;
  const store = new RuntimeEntityStore(); let calls = 0;
  let lastRequest: unknown;
  try {
    const runtime = new SopExecutionClient(endpoint, token);
    let ready = false;
    for (let i = 0; i < 100; i++) { try { await runtime.preflight(); ready = true; break; } catch { await new Promise(resolve => setTimeout(resolve, 30)); } }
    assert.equal(ready, true, stderr);
    await writeFile(join(root, "pilotdeck.yaml"), "schemaVersion: 1\nagent: { model: test/test, interactionProfile: headless }\nrouter: { enabled: false }\ntelemetry: { enabled: false }\nextension: { builtinPluginsEnabled: { funasr: false } }\nmodel:\n  providers:\n    test:\n      protocol: openai\n      url: http://127.0.0.1:1\n      apiKey: local-unused\n      models:\n        test:\n          capabilities: { supportsToolUse: true, maxContextTokens: 16384, maxOutputTokens: 256 }\n");
    await runtime.request("/v4/definitions", undefined, { schema: "sop.definition/v4", skill_id: "leaf", version: "1", start_node_id: "work", terminal_node_ids: ["work"], nodes: [{ node_id: "work", instruction: "Return structured output completed" }], edges: [] });
    const model = { providerId: "test", getCapabilities: () => ({ supportsToolUse: true, maxContextTokens: 16384, maxOutputTokens: 256 }), getMultimodal: () => ({}), getProviderProtocol: () => "openai", getProviderBaseUrl: () => "http://127.0.0.1:1", complete: async () => { throw new Error("unexpected complete"); },
      async *stream(request: CanonicalModelRequest) { calls++; lastRequest = { tools: request.tools, messages: request.messages.slice(-3) }; const toolCall = { id: `call-${calls}`, name: "structured_output", input: { value: { status: "completed", reply: "completed", output: { marker: "original-node" } } } };
        yield { type: "message_start", role: "assistant" }; yield { type: "tool_call_start", id: toolCall.id, name: toolCall.name }; yield { type: "tool_call_end", toolCall }; yield { type: "message_end", finishReason: "tool_call" }; } };
    local = createLocalGateway({ projectRoot: root, pilotHome: root, fallbackProjectRoot: root, entityStore: store, permissionMode: "bypassPermissions",
      env: { ...process.env, PILOT_HOME: root, PILOTDECK_CONFIG_PATH: join(root, "pilotdeck.yaml"), PILOTDECK_SOP_V4_ENDPOINT: endpoint, SOP_V4_HOST_TOKEN: token },
      __testModelInvocationProviderFactory: () => [model] as never });
    await local.ready;
    server = await startGatewayServer({ gateway: local.gateway, port: 0, token: "local-sdk" });
    sdk = sdkModule.createPilotDeckClient({ gatewayUrl: server.wsUrl, authToken: server.token, projectKey: root });
    const launched = await sdk.sop.call("run_sop", { requestId: "once", sopId: "leaf", version: "1" });
    let status: any;
    for (let i = 0; i < 600; i++) { status = await sdk.sop.call("sop_status", { runId: launched.runId }); if (status.status !== "running") break; await new Promise(resolve => setTimeout(resolve, 50)); }
    if (status.status !== "completed") console.log(JSON.stringify({ root, calls, status, lastRequest, stderr }));
    assert.equal(status.status, "completed", JSON.stringify(status)); assert.equal(calls, 1);
    const result = await sdk.sop.call("sop_result", { runId: launched.runId }); assert.deepEqual(result.items[0].output, { marker: "original-node" });
    const call = status.calls[0]; const sessionId = `sop-v4:${launched.runId}:${call.id}:${call.attempt}`;
    transport = new sdkModule.GatewayTransport({ url: server.wsUrl, token: server.token });
    const entities = sdkModule.experimentalEntities(transport);
    const page = await entities.query({ projectId: root, sessionId, entityType: "sop.call", sourceId: "runtime-live" });
    assert.deepEqual(page.records.map((record: any) => record.data.entityChange.action), ["claimed", "submitted"]);
    assert.equal(page.records[1].correlation.operationId, call.id);
    assert.equal((await entities.query({ projectId: root, sessionId: "other", entityType: "sop.call", sourceId: "runtime-live" })).records.length, 0);
    const before = calls; assert.equal((await sdk.sop.call("run_sop", { requestId: "once", sopId: "leaf", version: "1" })).runId, launched.runId); assert.equal(calls, before);
    await sdk.close(); sdk = undefined; transport.close(); transport = undefined; await server.close(); server = undefined; await local.dispose(); local = undefined;
    console.log(JSON.stringify({ candidate: process.cwd(), installedConsumer: consumer, runtimePid: child.pid, runId: launched.runId, calls, sameRootQuery: true, noResend: true, boundary: "real original SOP runtime and Gateway; installed SDK; deterministic model Port" }));
  } finally { await sdk?.close(); transport?.close(); await server?.close(); await local?.dispose(); if (child.exitCode === null) child.kill("SIGTERM"); await exited; console.log(JSON.stringify({ preservedSopRoot: root, calls, lastRequest, stderr })); }
});
