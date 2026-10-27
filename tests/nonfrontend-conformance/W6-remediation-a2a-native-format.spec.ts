import assert from "node:assert/strict";
import { mkdtemp, readFile, readdir, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, dirname, join } from "node:path";
import test from "node:test";
import { startA2AServer } from "../../src/adapters/a2a/A2AServer.js";
import { createA2AServerScope } from "../../src/permission/A2AServerScope.js";
import { createLocalGateway } from "../../src/cli/createLocalGateway.js";
import { createModelRuntime } from "../../src/model/index.js";
import { createAgentProjectSessionStorage, readAgentProjectSessionPersistence } from "../../src/session/storage/ProjectSessionStorage.js";
import { readTranscript } from "../../src/session/transcript/TranscriptReader.js";

test("W6 A2A native format cold query preserves supported task facts and refuses unknown envelopes without replay", { timeout: 25000 }, async () => {
  const root = await realpath(await mkdtemp(join(tmpdir(), "w6-a2a-format-")));
  const requests: unknown[] = [];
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
  const create = () => createLocalGateway({ projectRoot: root, pilotHome: root, env: { PILOT_HOME: root },
    sessionTitleProviderFactory: () => ({ providerId: "fixture", generate: async () => null }),
    __testModelFactory: snapshot => createModelRuntime(snapshot.config.model, { fetch: async (_url, init) => {
      assert.equal(typeof init?.body, "string");
      requests.push(JSON.parse(init?.body as string));
      return new Response(`data: ${JSON.stringify({ choices: [{ delta: { content: "A2A_FORMAT_ORIGINAL_ANSWER" }, finish_reason: "stop" }] })}\n\ndata: [DONE]\n\n`,
        { headers: { "content-type": "text/event-stream" } });
    } }),
  });
  const scope = await createA2AServerScope({ projectRoot: root, token: "w6-format", skills: [] });
  let local: ReturnType<typeof create> | undefined = create();
  const start = (gateway: ReturnType<typeof create>) => startA2AServer({ gateway: gateway.gateway, scope,
    prepare: (sessionKey, skills) => gateway.prepareA2AServerSession({ sessionKey, projectKey: root, workspaceCwd: root, skills }),
    facts: { read: gateway.registry.readA2AServerTask.bind(gateway.registry),
      admit: gateway.registry.admitA2AServerTask.bind(gateway.registry),
      append: gateway.registry.appendA2AServerTaskEvent.bind(gateway.registry) },
  });
  let server: Awaited<ReturnType<typeof start>> | undefined = await start(local);
  let sequence = 0;
  const rpc = async (method: string, params: Record<string, unknown>) => {
    assert.ok(server);
    const response = await fetch(server.endpoint, { method: "POST", headers: {
      authorization: "Bearer w6-format", "content-type": "application/json",
    }, body: JSON.stringify({ jsonrpc: "2.0", id: ++sequence, method, params }), signal: AbortSignal.timeout(15000) });
    assert.equal(response.status, 200);
    return response.json();
  };
  try {
    const sent = await rpc("SendMessage", { message: { messageId: "format-original", role: "ROLE_USER",
      parts: [{ text: "A2A_FORMAT_ORIGINAL_INPUT" }] } });
    assert.equal(sent.error, undefined);
    const task = sent.result.task;
    assert.equal(task.status.state, "TASK_STATE_COMPLETED");
    assert.ok(JSON.stringify(task.artifacts).includes("A2A_FORMAT_ORIGINAL_ANSWER"));
    assert.equal(requests.length, 1);
    assert.ok(JSON.stringify(requests[0]).includes("A2A_FORMAT_ORIGINAL_INPUT"));
    await server.dispose(); server = undefined;
    await local.dispose(); local = undefined;
    const storage = createAgentProjectSessionStorage({ projectRoot: root, pilotHome: root, sessionId: task.id });
    const path = storage.transcriptPath;
    await storage.dispose();
    const original = (await readFile(path, "utf8")).trim().split("\n").map(line => JSON.parse(line) as Record<string, unknown>);
    const logical = original.map(row => { const value = { ...row }; delete value.transcriptFormatVersion; return value; });
    assert.equal(logical.filter(row => row.type === "accepted_input").length, 1);
    assert.equal(logical.filter(row => row.type === "turn_result").length, 1);
    assert.ok(logical.some(row => row.type === "a2a_server_task_event"));
    const companions = async () => (await readdir(dirname(path))).filter(name => name.startsWith(basename(path) + ".")).sort();
    const originalCompanions = await companions();
    assert.equal(originalCompanions.includes(basename(path) + ".writer.lock"), false);
    for (const version of [undefined, 0, 1, 2, -1, "1"]) {
      const supported = version === undefined || version === 0 || version === 1;
      const rows = logical.map((row, index) => ({ ...row,
        ...(version === undefined ? {} : { transcriptFormatVersion: supported || index === 1 ? version : 1 }),
      }));
      const bytes = rows.map(row => JSON.stringify(row)).join("\n") + "\n";
      await writeFile(path, bytes);
      local = create(); server = await start(local);
      const result = await rpc("GetTask", { id: task.id, historyLength: 20 });
      if (supported) {
        assert.equal(result.error, undefined);
        assert.deepEqual(result.result, task);
        const entries = (await readAgentProjectSessionPersistence({ projectRoot: root, pilotHome: root, sessionId: task.id })).entries;
        assert.deepEqual(entries, logical);
        assert.deepEqual((await rpc("GetTask", { id: task.id, historyLength: 20 })).result, task);
      } else {
        assert.equal(result.result, undefined);
        assert.equal(result.error.code, -32603);
        await assert.rejects(readAgentProjectSessionPersistence({ projectRoot: root, pilotHome: root, sessionId: task.id }), /recovery refused/);
        const history = await readTranscript(path);
        assert.deepEqual(history.entries, []);
        assert.ok(history.diagnostics.some(item => item.code === "transcript_format_unsupported" && item.severity === "error"));
      }
      assert.equal(requests.length, 1);
      assert.equal(local.registry.resolve(root).sessionLeases, 0);
      await server.dispose(); server = undefined;
      await local.dispose(); local = undefined;
      assert.equal(await readFile(path, "utf8"), bytes);
      assert.deepEqual(await companions(), originalCompanions);
    }
  } finally {
    try { await server?.dispose(); } finally {
      try { await local?.dispose(); } finally { await rm(root, { recursive: true, force: true }); }
    }
  }
});
