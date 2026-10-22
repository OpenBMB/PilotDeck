import assert from "node:assert/strict";
import test from "node:test";
import { createServer } from "node:http";
import { once } from "node:events";
import { mkdtemp, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { AgentLoop } from "../../src/agent/loop/AgentLoop.js";
import { createSidecarAgentTurnCapabilities } from "../../src/agent/runtime/createSidecarAgentTurnCapabilities.js";
import { RuntimeObservation, type RuntimeRecord } from "../../src/agent/runtime/observation/RuntimeObservation.js";
import { DefaultContextRuntime } from "../../src/context/DefaultContextRuntime.js";
import { ToolRegistry } from "../../src/tool/registry/ToolRegistry.js";
import { createReadFileTool } from "../../src/tool/builtin/readFile.js";
import { createDefaultPermissionContext } from "../../src/permission/index.js";
import { parseModelConfig } from "../../src/model/config/parseModelConfig.js";
import { streamModel } from "../../src/model/streaming/streamModel.js";
import type { CanonicalMessage, CanonicalModelRequest } from "../../src/model/index.js";
import { assertCandidate, candidateId } from "./B-support.js";

assertCandidate();

test("real read_file and registry feed media materialization, canonical content and local HTTP bytes without mutation", async t => {
  const root = await mkdtemp(join(tmpdir(), "B-request-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const png = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jZ9kAAAAASUVORK5CYII=";
  await writeFile(join(root, "pixel.png"), Buffer.from(png, "base64"));
  const permissionContext = createDefaultPermissionContext({ cwd: root, mode: "bypassPermissions", canPrompt: false, bypassAvailable: true });
  const tool = createReadFileTool();
  const result = await tool.execute({ file_path: join(root, "pixel.png") }, {
    sessionId: "B-request", turnId: "read", cwd: root, permissionMode: "bypassPermissions", permissionContext,
    modelMultimodal: { input: ["image"] }, now: () => new Date(),
  });
  const image = result.content.find(block => block.type === "image");
  assert.ok(image && image.type === "image");
  await writeFile(join(root, "image.base64"), image.data);
  const registry = new ToolRegistry();
  registry.register(tool);
  const oldDescription = tool.description;
  const bodies: Array<Record<string, unknown>> = [];
  const requests: CanonicalModelRequest[] = [];
  const transportBodies: string[] = [];
  const records: RuntimeRecord[] = [];
  let fail = false;
  let preconnect = false;
  const server = createServer(async (req, res) => {
    let body = "";
    for await (const chunk of req) body += String(chunk);
    bodies.push(JSON.parse(body));
    assert.equal(req.method, "POST");
    assert.equal(req.url, "/v1/chat/completions");
    registry.unregister(tool.name);
    registry.register({ ...tool, description: "replacement-v2" });
    if (fail) {
      res.writeHead(503, { "content-type": "application/json" });
      res.end('{"error":{"message":"accepted by local fixture; outcome unknown"}}');
    } else {
      res.writeHead(200, { "content-type": "text/event-stream" });
      res.end('data: {"choices":[{"delta":{"content":"done"},"finish_reason":null}]}\n\ndata: {"choices":[{"delta":{},"finish_reason":"stop"}]}\n\ndata: [DONE]\n\n');
    }
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => new Promise<void>((resolve, reject) => { server.closeAllConnections(); server.close(error => error ? reject(error) : resolve()); }));
  const port = (server.address() as { port: number }).port;
  const modelConfig = parseModelConfig({ providers: { fixture: { protocol: "openai", url: `http://127.0.0.1:${port}/v1`, apiKey: "local-fixture",
    retry: { streamMaxRetries: 2, baseDelayMs: 1 }, models: { fixture: { multimodal: { input: ["text", "image"] } } } } } });
  const config = { provider: "fixture", model: "fixture", cwd: root, permissionMode: "bypassPermissions" as const,
    permissionContext, agentLoop: { preset: "minimal" as const } };
  const context = new DefaultContextRuntime();
  t.after(() => context.dispose());
  const loop = new AgentLoop(config, createSidecarAgentTurnCapabilities(config, {
    context,
    ports: { toolExecution: { list: () => registry.list(), executeAll: async () => assert.fail("unexpected tool execution") },
      model: { prepare: async ({ request }) => ({ request, provider: "fixture", model: "fixture" }),
        async *stream({ prepared, context }) {
          requests.push(structuredClone(prepared.request));
          yield* streamModel(prepared.request, modelConfig, { signal: context.abortSignal,
            fetch: async (input, init) => {
              transportBodies.push(String(init?.body));
              if (preconnect) {
                preconnect = false;
                registry.unregister(tool.name); registry.register({ ...tool, description: "replacement-v3" });
                throw Object.assign(new Error("fixture connection refused before send"), { code: "ECONNREFUSED" });
              }
              return fetch(input, init);
            },
            retryPolicy: { decide: () => ({ maxRetries: 2, delayMs: 0 }) } });
        } } },
  }));
  const input: CanonicalMessage[] = [
    { role: "user", content: [{ type: "text", text: "first ordered input" }] },
    { role: "assistant", content: [{ type: "text", text: "second ordered input" }] },
    { role: "user", content: [{ type: "media_reference", mediaType: "image", path: join(root, "image.base64"),
      mimeType: "image/png", originalBytes: Buffer.from(image.data, "base64").length, preview: "pixel", hasMore: false }] },
  ];
  const saved = structuredClone(input);
  const run = async (turnId: string) => {
    const observation = new RuntimeObservation({}, { emit: record => { records.push(record); } });
    for await (const _ of loop.run({ turn: { sessionId: "B-request", turnId, messages: input },
      execution: { identity: { runId: turnId, operationId: turnId } }, host: { observation } })) { /* consume */ }
  };
  await run("one");
  assert.equal(bodies.length, 1);
  assert.deepEqual(input, saved);
  assert.equal(requests[0].tools?.[0].description, oldDescription);
  const canonical = records.find(record => record.name === "request.canonical")!;
  assert.deepEqual(canonical.data.request, requests[0]);
  assert.equal((canonical.data.sourceMapping as { status: string }).status, "unavailable");
  assert.ok((canonical.data.sourceMapping as { reasons: string[] }).reasons.length > 0);
  const wire = bodies[0] as { messages: Array<{ role: string; content: unknown }>; tools: Array<{ function: { description: string } }> };
  const nonSystem = wire.messages.filter(message => message.role !== "system");
  assert.deepEqual(nonSystem.map(message => message.role), ["user", "assistant", "user"]);
  assert.match(JSON.stringify(nonSystem), /first ordered input.*second ordered input/);
  assert.match(JSON.stringify(nonSystem[2]), new RegExp(image.data.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
  assert.equal(wire.tools[0].function.description, oldDescription);
  assert.equal(requests[0].messages[2].content[0].type, "image");
  await run("two");
  assert.equal(bodies.length, 2);
  assert.equal(requests[1].tools?.[0].description, "replacement-v2");
  assert.deepEqual(canonical.data.request, requests[0], "replacement cannot mutate the admitted request snapshot");
  fail = true;
  await assert.rejects(run("three"), { code: "AGENT_LOOP_RESULT_UNKNOWN" });
  assert.equal(bodies.length, 3, "HTTP error after POST is not proof of unsent and must not resend");
  fail = false; preconnect = true;
  const before = transportBodies.length;
  await run("four");
  assert.equal(transportBodies.length, before + 2);
  assert.equal(transportBodies[before], transportBodies[before + 1], "proven-unsent retry retains exact admitted bytes");
  assert.equal(bodies.length, 4, "connection-refused attempt made no HTTP POST");
  assert.equal(requests[3].tools?.[0].description, "replacement-v2");
  assert.deepEqual(input, saved);
  t.diagnostic(`${candidateId}: four actual local HTTP POSTs and one proven-unsent fixture; no remote provider`);
});
