import assert from "node:assert/strict";
import { createServer } from "node:http";
import { mkdir, mkdtemp, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { stringify } from "yaml";
import { createLocalGateway } from "../../src/cli/createLocalGateway.js";
import { readAgentProjectSessionPersistence } from "../../src/session/storage/ProjectSessionStorage.js";
import type { GatewayEvent } from "../../src/gateway/protocol/types.js";

test("W6 HTTP native extension input preserves each bound session command generation after explicit refresh", { timeout: 25000 }, async () => {
  const root = await realpath(await mkdtemp(join(tmpdir(), "w6-http-extension-")));
  const plugin = join(root, ".pilotdeck", "plugins", "demo");
  await mkdir(join(plugin, "commands"), { recursive: true });
  await writeFile(join(plugin, "plugin.json"), JSON.stringify({ name: "demo", version: "1.0.0" }));
  const writeCommand = (body: string) => writeFile(join(plugin, "commands", "deploy.md"),
    `---\ndescription: Deploy selected service\nargument-hint: service\n---\n${body}\n`);
  await writeCommand("HTTP_ORIGINAL_COMMAND_GENERATION");
  const calls: string[] = [];
  const requests: Array<{ messages: Array<{ role: string; content: unknown }> }> = [];
  const server = createServer(async (req, res) => {
    try {
      assert.equal(req.url, "/model");
      res.setHeader("content-type", "application/json");
      if (req.method === "GET") {
        res.end(JSON.stringify({ protocolVersion: "2.0", implementationId: "model",
          contract: "pilotdeck.model/v1", transport: "module-http-v2", methods: ["prepare", "stream"] }));
        return;
      }
      const chunks: Buffer[] = [];
      for await (const chunk of req) chunks.push(Buffer.from(chunk));
      const body = JSON.parse(Buffer.concat(chunks).toString("utf8"));
      const operation = body.payload.operation as string;
      assert.ok(operation === "prepare" || operation === "stream");
      calls.push(operation);
      if (operation === "stream") requests.push(body.payload.request);
      const payload = operation === "prepare"
        ? { prepared: { request: body.payload.request, provider: "remote", model: "m" } }
        : { events: [{ type: "request_started", provider: "remote", model: "m" },
          { type: "message_start", role: "assistant" }, { type: "text_delta", text: "HTTP_EXTENSION_ORIGINAL_ANSWER" },
          { type: "message_end", finishReason: "stop" }] };
      res.end(JSON.stringify({ kind: "response", messageId: `response-${body.messageId}`,
        inReplyTo: body.messageId, requestId: body.requestId, ok: true, payload }));
    } catch (error) { res.destroy(error as Error); }
  });
  await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  await writeFile(join(root, "pilotdeck.yaml"), stringify({ schemaVersion: 1, agent: { model: "remote/m" },
    router: { enabled: false }, telemetry: { enabled: false }, extension: { builtinPluginsEnabled: { funasr: false } },
    model: { providers: { remote: { protocol: "openai", url: "http://127.0.0.1:1", apiKey: "fixture", models: { m: {} } } } },
    modules: { modelProvider: { enabled: true, implementationId: "model", contract: "pilotdeck.model/v1",
      transport: "module-http-v2", endpoint: `http://127.0.0.1:${address.port}`, manifestPath: "/model", callPath: "/model",
      methods: ["prepare", "stream"] }, skills: { enabled: false }, knowledge: { enabled: false } },
  }));
  const local = createLocalGateway({ projectRoot: root, pilotHome: root, env: { PILOT_HOME: root },
    sessionTitleProviderFactory: () => ({ providerId: "fixture", generate: async () => null }) });
  try {
    assert.ok(local.gateway.prepareSession);
    await local.gateway.prepareSession({ sessionKey: "old", projectKey: root, channelKey: "test" });
    await writeCommand("HTTP_REPLACEMENT_COMMAND_GENERATION");
    local.registry.invalidate(root);
    await local.gateway.prepareSession({ sessionKey: "new", projectKey: root, channelKey: "test" });
    assert.equal(requests.length, 0);
    assert.equal(calls.length, 0);
    for (const [index, sessionId] of ["old", "new"].entries()) {
      const events: GatewayEvent[] = [];
      for await (const event of local.gateway.submitTurn({ sessionKey: sessionId, projectKey: root,
        runId: `extension-${sessionId}`, channelKey: "test", message: "/demo:deploy api" })) events.push(event);
      assert.equal(events.filter(event => event.type === "turn_completed" && event.resultType === "success").length, 1);
      assert.ok(JSON.stringify(events).includes("HTTP_EXTENSION_ORIGINAL_ANSWER"));
      assert.equal(requests.length, index + 1);
      const text = JSON.stringify(requests[index].messages.filter(message => message.role === "user"));
      const expected = index === 0 ? "HTTP_ORIGINAL_COMMAND_GENERATION" : "HTTP_REPLACEMENT_COMMAND_GENERATION";
      const excluded = index === 0 ? "HTTP_REPLACEMENT_COMMAND_GENERATION" : "HTTP_ORIGINAL_COMMAND_GENERATION";
      assert.ok(text.includes(expected));
      assert.equal(text.includes(excluded), false);
      assert.match(text, /<command-argument>[\s\S]*api/);
      const history = (await readAgentProjectSessionPersistence({ projectRoot: root, pilotHome: root, sessionId })).entries;
      const inputs = history.filter(entry => entry.type === "accepted_input");
      const results = history.filter(entry => entry.type === "turn_result");
      assert.equal(inputs.length, 1); assert.equal(results.length, 1);
      assert.ok(inputs[0].runtimeCommit?.receiptId);
      assert.equal(inputs[0].sessionId, sessionId); assert.equal(results[0].sessionId, sessionId);
      assert.equal(inputs[0].turnId, results[0].turnId);
    }
    assert.deepEqual(calls, ["prepare", "stream", "prepare", "stream"]);
    await local.dispose();
    for (const sessionId of ["old", "new"]) {
      const history = (await readAgentProjectSessionPersistence({ projectRoot: root, pilotHome: root, sessionId })).entries;
      assert.equal(history.filter(entry => entry.type === "accepted_input").length, 1);
      assert.equal(history.filter(entry => entry.type === "turn_result").length, 1);
    }
    assert.equal(requests.length, 2);
  } finally {
    try { await local.dispose(); } finally {
      server.closeAllConnections();
      await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
      await rm(root, { recursive: true, force: true });
    }
  }
});
