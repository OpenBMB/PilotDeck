import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { mkdir, mkdtemp, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PassThrough } from "node:stream";
import test from "node:test";
import { runAcpCli } from "../../src/cli/pilotdeck-acp.js";
import { createLocalGateway } from "../../src/cli/createLocalGateway.js";
import { createModelRuntime } from "../../src/model/index.js";
import { readAgentProjectSessionPersistence } from "../../src/session/storage/ProjectSessionStorage.js";

test("W6 ACP native extension input keeps each bound session command generation through refresh", { timeout: 25000 }, async () => {
  const root = await realpath(await mkdtemp(join(tmpdir(), "w6-acp-extension-")));
  const plugin = join(root, ".pilotdeck", "plugins", "demo");
  const requests: Array<{ messages: Array<{ role: string; content: unknown }> }> = [];
  await mkdir(join(plugin, "commands"), { recursive: true });
  await writeFile(join(plugin, "plugin.json"), JSON.stringify({ name: "demo", version: "1.0.0" }));
  const writeCommand = (body: string) => writeFile(join(plugin, "commands", "deploy.md"),
    `---\ndescription: Deploy selected service\nargument-hint: service\n---\n${body}\n`);
  await writeCommand("ORIGINAL_GENERATION_INSTRUCTION");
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
  const input = new PassThrough(), output = new PassThrough();
  const messages: Array<Record<string, unknown>> = [];
  const listeners = new EventEmitter();
  let fragment = "";
  output.on("data", chunk => {
    fragment += String(chunk);
    while (fragment.includes("\n")) {
      const index = fragment.indexOf("\n");
      messages.push(JSON.parse(fragment.slice(0, index)) as Record<string, unknown>);
      fragment = fragment.slice(index + 1); listeners.emit("response");
    }
  });
  let local: ReturnType<typeof createLocalGateway> | undefined;
  const running = runAcpCli({ cwd: root, input, output, signals: new EventEmitter(), createRoot: options => {
    local = createLocalGateway({ ...options, pilotHome: root, env: { PILOT_HOME: root },
      sessionTitleProviderFactory: () => ({ providerId: "fixture", generate: async () => null }),
      __testModelFactory: snapshot => createModelRuntime(snapshot.config.model, { fetch: async (_url, init) => {
        assert.equal(typeof init?.body, "string"); requests.push(JSON.parse(init?.body as string));
        return new Response(`data: ${JSON.stringify({ choices: [{ delta: { content: "EXTENSION_NATIVE_ANSWER" }, finish_reason: "stop" }],
          usage: { prompt_tokens: 2, completion_tokens: 1 } })}\n\ndata: [DONE]\n\n`,
        { headers: { "content-type": "text/event-stream" } });
      } }),
    });
    return local;
  } });
  void running.catch(() => {});
  async function request(id: number, method: string, params: unknown) {
    input.write(JSON.stringify({ jsonrpc: "2.0", id, method, params }) + "\n");
    for (;;) {
      const message = messages.find(value => value.id === id);
      if (message) { assert.equal(message.error, undefined); return message.result; }
      await Promise.race([new Promise<void>(resolve => listeners.once("response", resolve)),
        running.then(() => { throw new Error("CLI stopped before response"); })]);
    }
  }
  try {
    await request(1, "initialize", { protocolVersion: 1 });
    const oldSession = (await request(2, "session/new", { cwd: root, mcpServers: [] }) as { sessionId: string }).sessionId;
    assert.ok(oldSession); assert.ok(local);
    await writeCommand("REPLACEMENT_GENERATION_INSTRUCTION");
    local.registry.invalidate(root);
    const newSession = (await request(3, "session/new", { cwd: root, mcpServers: [] }) as { sessionId: string }).sessionId;
    assert.ok(newSession); assert.notEqual(newSession, oldSession); assert.equal(requests.length, 0);
    for (const [index, sessionId] of [oldSession, newSession].entries()) {
      assert.deepEqual(await request(4 + index, "session/prompt", { sessionId,
        prompt: [{ type: "text", text: "/demo:deploy api" }] }), { stopReason: "end_turn" });
      assert.equal(requests.length, index + 1);
      const user = requests[index].messages.filter(message => message.role === "user");
      const text = JSON.stringify(user);
      const expected = index === 0 ? "ORIGINAL_GENERATION_INSTRUCTION" : "REPLACEMENT_GENERATION_INSTRUCTION";
      const excluded = index === 0 ? "REPLACEMENT_GENERATION_INSTRUCTION" : "ORIGINAL_GENERATION_INSTRUCTION";
      assert.ok(text.includes(expected)); assert.equal(text.includes(excluded), false);
      assert.match(text, /<command-argument>[\s\S]*api/);
      const history = (await readAgentProjectSessionPersistence({ projectRoot: root, pilotHome: root, sessionId })).entries;
      const inputs = history.filter(entry => entry.type === "accepted_input");
      const results = history.filter(entry => entry.type === "turn_result");
      assert.equal(inputs.length, 1); assert.equal(results.length, 1);
      assert.ok(inputs[0].runtimeCommit?.receiptId);
      assert.equal(inputs[0].sessionId, sessionId); assert.equal(results[0].sessionId, sessionId);
      assert.equal(inputs[0].turnId, results[0].turnId);
      assert.ok(messages.some(message => message.method === "session/update"
        && (message.params as { sessionId: string }).sessionId === sessionId
        && JSON.stringify(message).includes("EXTENSION_NATIVE_ANSWER")));
    }
    input.end(); await running; assert.equal(fragment, "");
    for (const sessionId of [oldSession, newSession]) {
      const cold = (await readAgentProjectSessionPersistence({ projectRoot: root, pilotHome: root, sessionId })).entries;
      assert.equal(cold.filter(entry => entry.type === "accepted_input").length, 1);
      assert.equal(cold.filter(entry => entry.type === "turn_result").length, 1);
    }
  } finally {
    input.end();
    try { await running; } finally { await rm(root, { recursive: true, force: true }); }
  }
});
