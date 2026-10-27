import assert from "node:assert/strict";
import { mkdir, mkdtemp, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { startA2AServer } from "../../src/adapters/a2a/A2AServer.js";
import { createA2AServerScope } from "../../src/permission/A2AServerScope.js";
import { createLocalGateway } from "../../src/cli/createLocalGateway.js";
import { createModelRuntime } from "../../src/model/index.js";
import { readAgentProjectSessionPersistence } from "../../src/session/storage/ProjectSessionStorage.js";

function gate() {
  let open!: () => void;
  return { promise: new Promise<void>(resolve => { open = resolve; }), open: () => open() };
}

test("W6 A2A native extension retains each running task command generation across explicit refresh", { timeout: 25000 }, async () => {
  const root = await realpath(await mkdtemp(join(tmpdir(), "w6-a2a-extension-")));
  const plugin = join(root, ".pilotdeck", "plugins", "demo");
  await mkdir(join(plugin, "commands"), { recursive: true });
  await writeFile(join(plugin, "plugin.json"), JSON.stringify({ name: "demo", version: "1.0.0" }));
  const writeCommand = (body: string) => writeFile(join(plugin, "commands", "deploy.md"),
    `---\ndescription: Deploy selected service\nargument-hint: service\n---\n${body}\n`);
  await writeCommand("A2A_ORIGINAL_COMMAND_GENERATION");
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
  const requests: Array<{ messages: Array<{ role: string; content: unknown }> }> = [];
  const modelStarted = gate(), release = gate();
  const local = createLocalGateway({ projectRoot: root, pilotHome: root, env: { PILOT_HOME: root },
    sessionTitleProviderFactory: () => ({ providerId: "fixture", generate: async () => null }),
    __testModelFactory: snapshot => createModelRuntime(snapshot.config.model, { fetch: async (_url, init) => {
      assert.equal(typeof init?.body, "string");
      requests.push(JSON.parse(init?.body as string));
      if (requests.length === 1) { modelStarted.open(); await release.promise; }
      return new Response(`data: ${JSON.stringify({ choices: [{ delta: { content: "A2A_EXTENSION_ORIGINAL_ANSWER" }, finish_reason: "stop" }] })}\n\ndata: [DONE]\n\n`,
        { headers: { "content-type": "text/event-stream" } });
    } }),
  });
  const sessionIds: string[] = [];
  const scope = await createA2AServerScope({ projectRoot: root, token: "w6-extension", skills: [] });
  const server = await startA2AServer({ gateway: local.gateway, scope,
    async prepare(sessionKey, skills) {
      sessionIds.push(sessionKey);
      return local.prepareA2AServerSession({ sessionKey, projectKey: root, workspaceCwd: root, skills });
    },
    facts: { read: local.registry.readA2AServerTask.bind(local.registry),
      admit: local.registry.admitA2AServerTask.bind(local.registry),
      append: local.registry.appendA2AServerTaskEvent.bind(local.registry) },
  });
  let sequence = 0;
  const rpc = async (method: string, params: Record<string, unknown>) => {
    const response = await fetch(server.endpoint, { method: "POST", headers: {
      authorization: "Bearer w6-extension", "content-type": "application/json",
    }, body: JSON.stringify({ jsonrpc: "2.0", id: ++sequence, method, params }), signal: AbortSignal.timeout(15000) });
    assert.equal(response.status, 200);
    return response.json();
  };
  const send = (messageId: string) => rpc("SendMessage", { message: { messageId, role: "ROLE_USER",
    parts: [{ text: "/demo:deploy api" }] } });
  let oldRequest: ReturnType<typeof send> | undefined;
  try {
    oldRequest = send("old-generation");
    await Promise.race([modelStarted.promise, oldRequest.then(value => { throw new Error("Old request returned before model gate: " + JSON.stringify(value)); })]);
    assert.equal(requests.length, 1);
    await writeCommand("A2A_REPLACEMENT_COMMAND_GENERATION");
    assert.ok(local.gateway.reloadExtensions);
    await local.gateway.reloadExtensions({ projectKey: root });
    const current = await send("new-generation");
    assert.equal(current.error, undefined);
    assert.equal(current.result.task.status.state, "TASK_STATE_COMPLETED");
    assert.equal(requests.length, 2);
    release.open();
    const old = await oldRequest;
    assert.equal(old.error, undefined);
    assert.equal(old.result.task.status.state, "TASK_STATE_COMPLETED");
    assert.equal(requests.length, 2);
    assert.equal(sessionIds.length, 2); assert.notEqual(sessionIds[0], sessionIds[1]);
    for (const [index, task] of [old.result.task, current.result.task].entries()) {
      const expected = index === 0 ? "A2A_ORIGINAL_COMMAND_GENERATION" : "A2A_REPLACEMENT_COMMAND_GENERATION";
      const excluded = index === 0 ? "A2A_REPLACEMENT_COMMAND_GENERATION" : "A2A_ORIGINAL_COMMAND_GENERATION";
      const users = JSON.stringify(requests[index].messages.filter(message => message.role === "user"));
      assert.ok(users.includes(expected), JSON.stringify({ index, expected, users })); assert.equal(users.includes(excluded), false);
      assert.match(users, /<command-argument>[\s\S]*api/);
      assert.equal(task.id, sessionIds[index]);
      assert.ok(JSON.stringify(task.artifacts).includes("A2A_EXTENSION_ORIGINAL_ANSWER"));
      assert.deepEqual((await rpc("GetTask", { id: task.id, historyLength: 20 })).result, task);
      const entries = (await readAgentProjectSessionPersistence({ projectRoot: root, pilotHome: root, sessionId: task.id })).entries;
      const inputs = entries.filter(entry => entry.type === "accepted_input");
      const results = entries.filter(entry => entry.type === "turn_result");
      assert.equal(inputs.length, 1); assert.equal(results.length, 1);
      assert.ok(inputs[0].runtimeCommit?.receiptId); assert.ok(results[0].runtimeCommit?.receiptId);
      assert.equal(inputs[0].sessionId, task.id); assert.equal(results[0].sessionId, task.id);
      assert.equal(inputs[0].turnId, results[0].turnId);
      assert.equal(entries.filter(entry => entry.type === "a2a_server_task_event" && entry.fact.event.kind === "status"
        && entry.fact.event.status.state === "TASK_STATE_COMPLETED").length, 1);
    }
    assert.equal(local.registry.resolve(root).sessionLeases, 0);
    await server.dispose(); await local.dispose();
    for (const sessionId of sessionIds) {
      const entries = (await readAgentProjectSessionPersistence({ projectRoot: root, pilotHome: root, sessionId })).entries;
      assert.equal(entries.filter(entry => entry.type === "accepted_input").length, 1);
      assert.equal(entries.filter(entry => entry.type === "turn_result").length, 1);
    }
    assert.equal(requests.length, 2);
  } finally {
    release.open();
    try { await oldRequest; } finally {
      try { await server.dispose(); } finally {
        try { await local.dispose(); } finally { await rm(root, { recursive: true, force: true }); }
      }
    }
  }
});
