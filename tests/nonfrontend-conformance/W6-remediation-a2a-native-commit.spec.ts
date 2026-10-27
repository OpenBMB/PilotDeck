import assert from "node:assert/strict";
import { mkdtemp, readFile, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { startA2AServer } from "../../src/adapters/a2a/A2AServer.js";
import { createA2AServerScope } from "../../src/permission/A2AServerScope.js";
import { createLocalGateway } from "../../src/cli/createLocalGateway.js";
import { createModelRuntime } from "../../src/model/index.js";
import { getPilotProjectChatDir } from "../../src/pilot/index.js";
import { createAgentProjectSessionStorage, readAgentProjectSessionPersistence } from "../../src/session/storage/ProjectSessionStorage.js";
import { RuntimeEntityStore } from "../../src/agent/runtime/observation/EntityTracking.js";
import type { RuntimeRecord } from "../../src/agent/runtime/observation/RuntimeObservation.js";
import type { A2AServerTaskBinding } from "../../src/session/events/A2AObservation.js";

function gate() {
  let open!: () => void;
  return { promise: new Promise<void>(resolve => { open = resolve; }), open: () => open() };
}

test("W6 A2A native completion waits original turn receipt and cold task query never replays execution", { timeout: 25000 }, async t => {
  const root = await realpath(await mkdtemp(join(tmpdir(), "w6-a2a-native-")));
  const written = gate(), release = gate();
  const records: RuntimeRecord[] = [];
  const sent: unknown[] = [];
  let binding: A2AServerTaskBinding | undefined;
  let transcriptPath = "";
  let completedFacts = 0, responseSettled = false;
  const originalEmit = RuntimeEntityStore.prototype.emit;
  t.mock.method(RuntimeEntityStore.prototype, "emit", function(this: RuntimeEntityStore, record: RuntimeRecord) {
    records.push(structuredClone(record));
    return originalEmit.call(this, record);
  });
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
      sent.push(JSON.parse(init?.body as string));
      return new Response(`data: ${JSON.stringify({ choices: [{ delta: { content: "A2A_NATIVE_ORIGINAL_ANSWER" }, finish_reason: "stop" }],
        usage: { prompt_tokens: 2, completion_tokens: 1 } })}\n\ndata: [DONE]\n\n`,
      { headers: { "content-type": "text/event-stream" } });
    } }),
    nativeSessionStorage: {
      getProjectChatDir: input => getPilotProjectChatDir(input.projectRoot, input.pilotHome),
      createSessionStorage(input) {
        const storage = createAgentProjectSessionStorage(input);
        transcriptPath = storage.transcriptPath;
        const append = storage.persistence.append.bind(storage.persistence);
        storage.persistence.append = async entry => {
          await append(entry);
          if (entry.type === "turn_result") { written.open(); await release.promise; }
        };
        return storage;
      },
    },
  });
  let local = create();
  const scope = await createA2AServerScope({ projectRoot: root, token: "w6-native", skills: [] });
  const start = () => startA2AServer({ gateway: local.gateway, scope,
    prepare: (sessionKey, skills) => local.prepareA2AServerSession({ sessionKey, projectKey: root, workspaceCwd: root, skills }),
    facts: {
      read: local.registry.readA2AServerTask.bind(local.registry),
      async admit(input) { binding = structuredClone(input.binding); return local.registry.admitA2AServerTask(input); },
      async append(fact) {
        if (fact.event.kind === "status" && fact.event.status.state === "TASK_STATE_COMPLETED") completedFacts++;
        return local.registry.appendA2AServerTaskEvent(fact);
      },
    },
  });
  let server = await start();
  let sequence = 0;
  const rpc = async (method: string, params: Record<string, unknown>, token = "w6-native") => {
    const response = await fetch(server.endpoint, { method: "POST", headers: {
      authorization: `Bearer ${token}`, "content-type": "application/json",
    }, body: JSON.stringify({ jsonrpc: "2.0", id: ++sequence, method, params }), signal: AbortSignal.timeout(15000) });
    return { status: response.status, body: await response.json() };
  };
  let running: ReturnType<typeof rpc> | undefined;
  try {
    const card = await fetch(server.cardUrl, { headers: { authorization: "Bearer w6-native" } });
    assert.equal(card.status, 200);
    const metadata = await card.json();
    assert.equal(metadata.capabilities.streaming, true);
    assert.deepEqual(metadata.skills, []);
    assert.equal(metadata.supportedInterfaces[0].protocolVersion, "1.0");
    const message = { messageId: "original-a2a-message", role: "ROLE_USER", parts: [{ text: "A2A_NATIVE_ORIGINAL_INPUT" }] };
    assert.equal((await rpc("SendMessage", { message }, "wrong")).status, 401);
    for (const params of [{ message, metadata: { projectRoot: join(root, "foreign") } },
      { message, metadata: { skillIds: ["foreign"] } }, { message: { ...message, role: "ROLE_AGENT" } }]) {
      assert.ok((await rpc("SendMessage", params)).body.error);
    }
    assert.equal(sent.length, 0); assert.equal(Boolean(binding), false);
    running = rpc("SendMessage", { message });
    void running.then(() => { responseSettled = true; });
    await Promise.race([written.promise, running.then(value => { throw new Error("A2A returned before native gate: " + JSON.stringify(value)); })]);
    assert.ok(binding);
    const held = (await readFile(transcriptPath, "utf8")).trim().split("\n").map(line => JSON.parse(line));
    const originalResult = held.find(entry => entry.type === "turn_result");
    assert.ok(originalResult?.runtimeCommit?.receiptId);
    assert.equal(held.filter(entry => entry.type === "accepted_input").length, 1);
    assert.equal(originalResult.result.type, "success");
    assert.equal(sent.length, 1); assert.equal(completedFacts, 0); assert.equal(responseSettled, false);
    const bound = { projectKey: root, sessionId: binding.sessionId, taskId: binding.taskId };
    const pending = await local.registry.readA2AServerTask(bound);
    assert.equal((pending?.task.status as { state: string }).state, "TASK_STATE_WORKING");
    release.open();
    const delivered = await running;
    assert.equal(delivered.status, 200); assert.equal(delivered.body.error, undefined);
    const task = delivered.body.result.task;
    assert.equal(task.id, binding.taskId); assert.equal(task.contextId, binding.contextId);
    assert.equal(task.status.state, "TASK_STATE_COMPLETED");
    assert.ok(JSON.stringify(task.artifacts).includes("A2A_NATIVE_ORIGINAL_ANSWER"));
    assert.equal(completedFacts, 1); assert.equal(sent.length, 1);
    assert.equal(local.registry.resolve(root).sessionLeases, 0);
    const saved = (await readAgentProjectSessionPersistence({ projectRoot: root, pilotHome: root, sessionId: binding.sessionId })).entries;
    const inputs = saved.filter(entry => entry.type === "accepted_input");
    const results = saved.filter(entry => entry.type === "turn_result");
    assert.equal(inputs.length, 1); assert.equal(results.length, 1);
    assert.equal(inputs[0].turnId, binding.runId); assert.equal(results[0].turnId, binding.runId);
    assert.equal(results[0].runtimeCommit?.receiptId, originalResult.runtimeCommit.receiptId);
    const completed = saved.filter(entry => entry.type === "a2a_server_task_event"
      && entry.fact.event.kind === "status" && entry.fact.event.status.state === "TASK_STATE_COMPLETED");
    assert.equal(completed.length, 1); assert.ok(completed[0].sequence > results[0].sequence);
    const canonical = records.filter(record => record.name === "request.canonical");
    const requests = saved.filter(entry => entry.type === "model_request");
    assert.equal(canonical.length, 1); assert.equal(requests.length, 1);
    assert.deepEqual(canonical[0].data.request, requests[0].request);
    assert.ok(JSON.stringify(canonical[0].data.request).includes("A2A_NATIVE_ORIGINAL_INPUT"));
    assert.ok(JSON.stringify(sent[0]).includes("A2A_NATIVE_ORIGINAL_INPUT"));
    assert.deepEqual((await rpc("GetTask", { id: task.id, historyLength: 20 })).body.result, task);
    assert.equal((await rpc("SendMessage", { message: { ...message, messageId: "late", taskId: task.id, contextId: task.contextId } })).body.error.code, -32004);
    assert.equal((await rpc("CancelTask", { id: task.id })).body.error.code, -32002);
    await server.dispose(); await local.dispose();
    local = create(); server = await start();
    assert.deepEqual((await rpc("GetTask", { id: task.id, historyLength: 20 })).body.result, task);
    assert.deepEqual((await readAgentProjectSessionPersistence({ projectRoot: root, pilotHome: root, sessionId: binding.sessionId })).entries, saved);
    assert.equal(sent.length, 1); assert.equal(completedFacts, 1);
  } finally {
    release.open();
    try { await running; } finally {
      try { await server.dispose(); } finally { await local.dispose(); await rm(root, { recursive: true, force: true }); }
    }
  }
});
