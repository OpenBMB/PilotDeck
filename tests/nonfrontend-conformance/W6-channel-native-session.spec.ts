import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import type { Server } from "node:http";
import { join } from "node:path";
import test from "node:test";
import { ApiServerChannel } from "../../src/adapters/channel/api-server/ApiServerChannel.js";
import { createLocalGateway } from "../../src/cli/createLocalGateway.js";
import { DEFAULT_MODEL_CAPABILITIES } from "../../src/model/protocol/capabilities.js";
import type { CanonicalModelRequest, CanonicalModelEvent, CanonicalModelResponse } from "../../src/model/protocol/canonical.js";
import { createProjectId } from "../../src/pilot/paths.js";
import { readAgentProjectSessionPersistence } from "../../src/session/storage/ProjectSessionStorage.js";

test("W6 API channel native input reuses original Session transcript context and model requests", { timeout: 30000 }, async () => {
  const requestsReceived: CanonicalModelRequest[] = [];
  const model = {
    async *stream(request: CanonicalModelRequest): AsyncIterable<CanonicalModelEvent> {
      if (request.tools?.length) requestsReceived.push(structuredClone(request));
      yield { type: "request_started", provider: "test", model: "test" };
      yield { type: "message_start", role: "assistant" };
      yield { type: "text_delta", text: request.tools?.length ? `native channel answer ${requestsReceived.length}` : '{"title":"Local channel"}' };
      yield { type: "message_end", finishReason: "stop" };
    },
    async complete(): Promise<CanonicalModelResponse> {
      return { role: "assistant", content: [{ type: "text", text: "Local title" }], finishReason: "stop" };
    },
    getCapabilities: () => DEFAULT_MODEL_CAPABILITIES,
    getMultimodal: () => ({ input: ["text" as const] }),
    getProviderProtocol: () => "openai" as const,
    getProviderBaseUrl: () => undefined,
    requests: requestsReceived,
  };
  const root = await mkdtemp(join(process.env.W6_ARTIFACT_ROOT!, "channel-native-"));
  const pilotHome = join(root, "pilot-home");
  await mkdir(pilotHome);
  const registration = join(pilotHome, "projects", createProjectId(root));
  await mkdir(registration, { recursive: true });
  await writeFile(join(registration, ".cwd"), root);
  const config = "schemaVersion: 1\nagent: { model: test/test }\nrouter: { enabled: false, stats: { enabled: false } }\nextension: { builtinPluginsEnabled: { funasr: false } }\nmodel:\n  providers:\n    test:\n      protocol: openai\n      url: http://127.0.0.1:1\n      apiKey: local-fixture\n      models: { test: {} }\n";
  await writeFile(join(root, "pilotdeck.yaml"), config);
  await writeFile(join(pilotHome, "pilotdeck.yaml"), config);
  const local = createLocalGateway({ projectRoot: root, pilotHome, fallbackProjectRoot: root,
    __testModelFactory: () => model, env: { ...process.env, PILOTDECK_TELEMETRY_DISABLED: "1" } });
  const fixture = { root, pilotHome, local };
  const requestText = (request: CanonicalModelRequest) => request.messages.flatMap(message => message.content)
    .flatMap(block => block.type === "text" ? [block.text] : []);
  const channel = new ApiServerChannel({ host: "127.0.0.1", port: 0, apiKey: "local-channel-fixture" });
  const handle = await channel.start({ gateway: fixture.local.gateway, logger: { info() {}, warn() {}, error() {} } });
  const server = (channel as unknown as { server: Server }).server;
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  const sessionKey = "api_server:chat=native-session:general";
  const inputs = ["native channel first input", "native channel second input"];
  try {
    const replies = [];
    for (const message of inputs) {
      const response: Response = await fetch(`http://127.0.0.1:${address.port}/v1/chat/completions`, {
        method: "POST", signal: AbortSignal.timeout(15000),
        headers: { authorization: "Bearer local-channel-fixture", "content-type": "application/json", "x-hermes-session-id": "native-session" },
        body: JSON.stringify({ messages: [{ role: "user", content: message }] }),
      });
      const body = await response.json();
      assert.equal(response.status, 200, JSON.stringify(body));
      assert.equal(response.headers.get("x-hermes-session-id"), "native-session");
      replies.push(body.choices[0].message.content);
    }
    assert.deepEqual(replies, ["native channel answer 1", "native channel answer 2"]);
    assert.equal(model.requests.length, 2);
    assert.equal(requestText(model.requests[0]).filter(text => text === inputs[0]).length, 1);
    assert.equal(requestText(model.requests[1]).filter(text => text === inputs[0]).length, 1);
    assert.equal(requestText(model.requests[1]).filter(text => text === inputs[1]).length, 1);
    assert.ok(requestText(model.requests[1]).includes(replies[0]));

    const persisted = await readAgentProjectSessionPersistence({
      projectRoot: fixture.root, pilotHome: fixture.pilotHome, sessionId: sessionKey,
    });
    const accepted = persisted.entries.filter(entry => entry.type === "accepted_input");
    const contexts = persisted.entries.filter(entry => entry.type === "context_snapshot");
    const requests = persisted.entries.filter(entry => entry.type === "model_request");
    const results = persisted.entries.filter(entry => entry.type === "turn_result");
    assert.equal(accepted.length, 2);
    assert.equal(contexts.length, 2);
    assert.equal(requests.length, 2);
    assert.equal(results.length, 2);
    assert.ok(persisted.entries.every(entry => entry.sessionId === sessionKey));
    assert.equal(new Set(accepted.map(entry => entry.turnId)).size, 2);
    for (const [index, input] of accepted.entries()) {
      const request = requests.find(entry => entry.turnId === input.turnId)!;
      const context = contexts.find(entry => entry.turnId === input.turnId)!;
      const result = results.find(entry => entry.turnId === input.turnId)!;
      assert.ok(request && context && result);
      assert.ok(input.sequence < context.sequence && context.sequence < request.sequence && request.sequence < result.sequence);
      // Transcript JSON omits undefined optional fields from the host request.
      assert.deepEqual(request.request, JSON.parse(JSON.stringify(model.requests[index])));
      assert.ok(JSON.stringify(input.messages).includes(inputs[index]));
    }
    const before = JSON.stringify(persisted.entries);
    const again = await readAgentProjectSessionPersistence({
      projectRoot: fixture.root, pilotHome: fixture.pilotHome, sessionId: sessionKey,
    });
    assert.equal(JSON.stringify(again.entries), before);
    assert.equal(model.requests.length, 2);
    await writeFile(join(process.env.W6_ARTIFACT_ROOT!, "channel-native-session-evidence.json"), JSON.stringify({
      sessionKey, replies, requests: model.requests,
      entries: persisted.entries.filter(entry => ["accepted_input", "context_snapshot", "model_request", "turn_result"].includes(entry.type)),
      boundary: "Actual local API channel to default Gateway/Session; controlled native model, no platform provider or platform receipt. No cross-process, OS-crash or complete Context revision contract claim.",
    }, null, 2));
  } finally {
    await handle.stop();
    await local.dispose();
    await rm(root, { recursive: true, force: true });
  }
});
