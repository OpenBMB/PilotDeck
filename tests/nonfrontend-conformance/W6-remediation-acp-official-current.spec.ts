import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { mkdtemp, readFile, realpath, rm, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { PassThrough, Readable, Writable } from "node:stream";
import { pathToFileURL } from "node:url";
import test from "node:test";
import { runAcpCli } from "../../src/cli/pilotdeck-acp.js";
import { createLocalGateway } from "../../src/cli/createLocalGateway.js";
import { createModelRuntime } from "../../src/model/index.js";
import { readAgentProjectSessionPersistence } from "../../src/session/storage/ProjectSessionStorage.js";

const officialRoot = "/Users/a1/.codex/artifacts/pilotdeck-full-protocol-acceptance-20261022/E/tools";

test("W6 ACP official stable client validates current native save load and unsupported method boundaries", { timeout: 25000 }, async () => {
  const require = createRequire(join(officialRoot, "package.json"));
  const entry = require.resolve("@agentclientprotocol/sdk");
  assert.ok(entry.endsWith("/dist/v1/stable/acp.js"));
  const packageRoot = join(dirname(entry), "../../..");
  const metadata = JSON.parse(await readFile(join(packageRoot, "package.json"), "utf8")) as { name: string; version: string };
  assert.equal(metadata.name, "@agentclientprotocol/sdk"); assert.equal(metadata.version, "2.0.0");
  const acp = await import(pathToFileURL(entry).href);
  const schemas = await import(pathToFileURL(join(packageRoot, "dist/v1/schema/zod.gen.js")).href);
  const root = await realpath(await mkdtemp(join(tmpdir(), "w6-acp-official-")));
  const requests: Array<{ messages: Array<{ role: string; content: unknown }> }> = [];
  await writeFile(join(root, "pilotdeck.yaml"), `schemaVersion: 1
agent: { model: test/test }
router: { enabled: false }
telemetry: { enabled: false }
extension: { builtinPluginsEnabled: { funasr: false } }
model:
  providers:
    test:
      protocol: openai
      url: http://127.0.0.1:1
      apiKey: fixture
      models: { test: {} }
`);
  function connect() {
    const input = new PassThrough(), output = new PassThrough();
    const updates: Array<{ sessionId: string; update: { sessionUpdate: string; content?: { text: string } } }> = [];
    const schemaErrors: unknown[] = [];
    const app = new acp.ClientApp().onNotification("session/update", (context: { params: unknown }) => {
      const parsed = schemas.zSessionNotification.safeParse(context.params);
      if (!parsed.success) schemaErrors.push(parsed.error);
      else updates.push(parsed.data);
    });
    const client = app.connect(acp.ndJsonStream(Writable.toWeb(input), Readable.toWeb(output)));
    const running = runAcpCli({ cwd: root, input, output, signals: new EventEmitter(),
      createRoot: options => createLocalGateway({ ...options, pilotHome: root, env: { PILOT_HOME: root },
        sessionTitleProviderFactory: () => ({ providerId: "fixture", generate: async () => null }),
        __testModelFactory: snapshot => createModelRuntime(snapshot.config.model, { fetch: async (_url, init) => {
          assert.equal(typeof init?.body, "string");
          requests.push(JSON.parse(init?.body as string));
          return new Response(`data: ${JSON.stringify({ choices: [{ delta: { content: "OFFICIAL_NATIVE_ANSWER" }, finish_reason: "stop" }],
            usage: { prompt_tokens: 2, completion_tokens: 1 } })}\n\ndata: [DONE]\n\n`,
          { headers: { "content-type": "text/event-stream" } });
        } }),
      }),
    });
    void running.catch(() => {});
    return { updates, schemaErrors,
      async request(method: string, params: unknown, responseSchema?: string) {
        const value = await client.agent.request(method, params);
        if (responseSchema) assert.equal(schemas[responseSchema].safeParse(value).success, true, responseSchema);
        return value;
      },
      async close() {
        input.end();
        try { await running; } finally { output.end(); client.close(); await client.closed; }
        assert.deepEqual(schemaErrors, []);
      },
    };
  }
  let connection: ReturnType<typeof connect> | undefined;
  try {
    connection = connect();
    const initialize = () => connection!.request("initialize", { protocolVersion: 1, clientCapabilities: {},
      clientInfo: { name: "W6-official-client", version: "2.0.0" } }, "zInitializeResponse");
    const initialized = await initialize();
    assert.equal(initialized.protocolVersion, 1); assert.equal(initialized.agentCapabilities.loadSession, true);
    assert.deepEqual(initialized.agentCapabilities.promptCapabilities, { image: false, audio: false, embeddedContext: false });
    assert.deepEqual(initialized.agentCapabilities.mcpCapabilities, { http: false, sse: false });
    const fresh = await connection.request("session/new", { cwd: root, mcpServers: [] }, "zNewSessionResponse");
    const sessionId = fresh.sessionId as string; assert.ok(sessionId);
    assert.deepEqual(await connection.request("session/prompt", { sessionId,
      prompt: [{ type: "text", text: "OFFICIAL_FIRST_INPUT" }] }, "zPromptResponse"), { stopReason: "end_turn" });
    assert.ok(connection.updates.some(update => update.sessionId === sessionId && update.update.content?.text === "OFFICIAL_NATIVE_ANSWER"));
    await connection.close(); connection = undefined;
    assert.equal(requests.length, 1);
    const persisted = () => readAgentProjectSessionPersistence({ projectRoot: root, pilotHome: root, sessionId });
    const before = (await persisted()).entries;
    connection = connect();
    await initialize();
    assert.deepEqual(await connection.request("session/load", { sessionId, cwd: root, mcpServers: [] }, "zLoadSessionResponse"), {});
    assert.equal(requests.length, 1);
    for (const text of ["OFFICIAL_FIRST_INPUT", "OFFICIAL_NATIVE_ANSWER"]) {
      assert.ok(connection.updates.some(update => update.sessionId === sessionId && update.update.content?.text === text));
    }
    const loaded = (await persisted()).entries;
    for (const type of ["accepted_input", "turn_result"]) {
      assert.deepEqual(loaded.filter(row => row.type === type), before.filter(row => row.type === type));
    }
    const boundary = connection.updates.length;
    await assert.rejects(connection.request("session/load", { sessionId: "missing-session", cwd: root, mcpServers: [] }),
      (error: unknown) => (error as { code?: number }).code === 1000);
    for (const method of ["session/resume", "session/list", "session/close", "session/delete", "session/set_mode", "authenticate"]) {
      await assert.rejects(connection.request(method, { sessionId, cwd: root, mcpServers: [] }),
        (error: unknown) => (error as { code?: number }).code === -32601);
    }
    await assert.rejects(connection.request("session/prompt", { sessionId,
      prompt: [{ type: "image", data: "AA==", mimeType: "image/png" }] }),
    (error: unknown) => (error as { code?: number }).code === -32602);
    assert.equal(connection.updates.length, boundary); assert.equal(requests.length, 1);
    assert.deepEqual(await connection.request("session/prompt", { sessionId,
      prompt: [{ type: "text", text: "OFFICIAL_SECOND_INPUT" }] }, "zPromptResponse"), { stopReason: "end_turn" });
    assert.equal(requests.length, 2);
    const messages = requests[1].messages.filter(message => message.role !== "system");
    assert.deepEqual(messages.map(message => message.role), ["user", "assistant", "user"]);
    for (const [index, text] of ["OFFICIAL_FIRST_INPUT", "OFFICIAL_NATIVE_ANSWER", "OFFICIAL_SECOND_INPUT"].entries()) {
      assert.ok(JSON.stringify(messages[index].content).includes(text));
    }
    await connection.close(); connection = undefined;
    const cold = (await persisted()).entries;
    assert.equal(cold.filter(row => row.type === "accepted_input").length, 2);
    assert.equal(cold.filter(row => row.type === "turn_result").length, 2);
  } finally {
    await connection?.close();
    await rm(root, { recursive: true, force: true });
  }
});
