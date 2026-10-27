import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { mkdtemp, readFile, readdir, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, dirname, join } from "node:path";
import { PassThrough } from "node:stream";
import test from "node:test";
import { runAcpCli } from "../../src/cli/pilotdeck-acp.js";
import { createLocalGateway } from "../../src/cli/createLocalGateway.js";
import { createModelRuntime } from "../../src/model/index.js";
import { JsonlSessionPersistence } from "../../src/session/persistence/JsonlSessionPersistence.js";
import { createAgentProjectSessionStorage } from "../../src/session/storage/ProjectSessionStorage.js";

test("W6 ACP native format loads supported envelopes and refuses unsupported history without rewriting facts", { timeout: 25000 }, async () => {
  const root = await realpath(await mkdtemp(join(tmpdir(), "w6-acp-format-")));
  let modelCalls = 0;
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
    const messages: Array<Record<string, unknown>> = [];
    const listeners = new EventEmitter();
    let fragment = "";
    output.on("data", chunk => {
      fragment += String(chunk);
      while (fragment.includes("\n")) {
        const index = fragment.indexOf("\n");
        messages.push(JSON.parse(fragment.slice(0, index)) as Record<string, unknown>);
        fragment = fragment.slice(index + 1);
        listeners.emit("response");
      }
    });
    const running = runAcpCli({ cwd: root, input, output, signals: new EventEmitter(),
      createRoot: options => createLocalGateway({ ...options, pilotHome: root, env: { PILOT_HOME: root },
        sessionTitleProviderFactory: () => ({ providerId: "fixture", generate: async () => null }),
        __testModelFactory: snapshot => createModelRuntime(snapshot.config.model, { fetch: async () => {
          modelCalls++;
          return new Response(`data: ${JSON.stringify({ choices: [{ delta: { content: "FORMAT_ORIGINAL_ANSWER" }, finish_reason: "stop" }],
            usage: { prompt_tokens: 2, completion_tokens: 1 } })}\n\ndata: [DONE]\n\n`,
          { headers: { "content-type": "text/event-stream" } });
        } }),
      }),
    });
    void running.catch(() => {});
    return { messages,
      async request(id: number, method: string, params: unknown) {
        input.write(JSON.stringify({ jsonrpc: "2.0", id, method, params }) + "\n");
        for (;;) {
          const message = messages.find(value => value.id === id);
          if (message) return message;
          await Promise.race([new Promise<void>(resolve => listeners.once("response", resolve)),
            running.then(() => { throw new Error("CLI stopped before response"); })]);
        }
      },
      async close() { input.end(); await running; assert.equal(fragment, ""); },
    };
  }
  let connection: ReturnType<typeof connect> | undefined;
  try {
    connection = connect();
    assert.equal((await connection.request(1, "initialize", { protocolVersion: 1 })).error, undefined);
    const created = await connection.request(2, "session/new", { cwd: root, mcpServers: [] });
    assert.equal(created.error, undefined);
    const sessionId = (created.result as { sessionId: string }).sessionId;
    assert.ok(sessionId);
    const prompt = await connection.request(3, "session/prompt", { sessionId,
      prompt: [{ type: "text", text: "FORMAT_ORIGINAL_INPUT" }] });
    assert.deepEqual(prompt.result, { stopReason: "end_turn" });
    await connection.close(); connection = undefined;
    assert.equal(modelCalls, 1);
    const storage = createAgentProjectSessionStorage({ projectRoot: root, pilotHome: root, sessionId });
    const path = storage.transcriptPath;
    await storage.dispose();
    const originalRows = (await readFile(path, "utf8")).trim().split("\n")
      .map(line => JSON.parse(line) as Record<string, unknown>);
    assert.ok(originalRows.length > 1);
    const logical = originalRows.map(row => {
      const value = { ...row }; delete value.transcriptFormatVersion; return value;
    });
    const originalCompanions = (await readdir(dirname(path))).filter(name => name.startsWith(basename(path) + "."));
    assert.equal(originalCompanions.includes(basename(path) + ".writer.lock"), false);
    assert.equal(logical.filter(row => row.type === "accepted_input").length, 1);
    assert.equal(logical.filter(row => row.type === "turn_result").length, 1);
    for (const version of [undefined, 0, 1, 2, -1, "1"]) {
      const supported = version === undefined || version === 0 || version === 1;
      const rows = logical.map((row, index) => ({ ...row,
        ...(version === undefined ? {} : { transcriptFormatVersion: supported || index === 1 ? version : 1 }),
      }));
      const bytes = rows.map(row => JSON.stringify(row)).join("\n") + "\n";
      await writeFile(path, bytes);
      const persistence = new JsonlSessionPersistence({ path });
      try {
        const history = await persistence.load();
        if (supported) {
          assert.deepEqual(history.entries, logical);
          assert.deepEqual(history.diagnostics, []);
        } else {
          assert.deepEqual(history.entries, []);
          assert.ok(history.diagnostics.some(item => item.code === "transcript_format_unsupported" && item.severity === "error"));
        }
        assert.equal(await readFile(path, "utf8"), bytes);
      } finally { await persistence.close(); }
      connection = connect();
      assert.equal((await connection.request(1, "initialize", { protocolVersion: 1 })).error, undefined);
      const loaded = await connection.request(2, "session/load", { sessionId, cwd: root, mcpServers: [] });
      const updates = connection.messages.filter(message => message.method === "session/update");
      if (supported) {
        assert.equal(loaded.error, undefined);
        assert.deepEqual(loaded.result, {});
        assert.ok(updates.some(message => JSON.stringify(message).includes("FORMAT_ORIGINAL_INPUT")));
        assert.ok(updates.some(message => JSON.stringify(message).includes("FORMAT_ORIGINAL_ANSWER")));
      } else {
        assert.ok(loaded.error);
        assert.equal(loaded.result, undefined);
        assert.deepEqual(updates, []);
      }
      assert.equal(modelCalls, 1);
      await connection.close(); connection = undefined;
      const after = await readFile(path, "utf8");
      if (supported) {
        assert.equal(after.startsWith(bytes), true);
        const reader = new JsonlSessionPersistence({ path });
        try {
          const history = await reader.load();
          assert.deepEqual(history.entries.slice(0, logical.length), logical);
          for (const type of ["accepted_input", "turn_result"]) {
            assert.deepEqual(history.entries.filter(row => row.type === type), logical.filter(row => row.type === type));
          }
        } finally { await reader.close(); }
      } else { assert.equal(after, bytes); }
      const files = (await readdir(dirname(path))).filter(name => name.startsWith(basename(path) + "."));
      assert.deepEqual(files, originalCompanions);
    }
  } finally {
    await connection?.close();
    await rm(root, { recursive: true, force: true });
  }
});
