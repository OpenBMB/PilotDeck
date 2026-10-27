import assert from "node:assert/strict";
import { mkdtemp, realpath, rm, writeFile } from "node:fs/promises";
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

test("W6 A2A native subscriber disconnect preserves execution and original facts behind detached projections", { timeout: 25000 }, async () => {
  const root = await realpath(await mkdtemp(join(tmpdir(), "w6-a2a-disconnect-")));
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
  const modelStarted = gate(), release = gate();
  let calls = 0;
  const create = () => createLocalGateway({ projectRoot: root, pilotHome: root, env: { PILOT_HOME: root },
    sessionTitleProviderFactory: () => ({ providerId: "fixture", generate: async () => null }),
    __testModelFactory: snapshot => createModelRuntime(snapshot.config.model, { fetch: async (_url, init) => {
      calls++; assert.ok(String(init?.body).includes("A2A_DISCONNECT_ORIGINAL_INPUT"));
      modelStarted.open(); await release.promise;
      return new Response(`data: ${JSON.stringify({ choices: [{ delta: { content: "A2A_DISCONNECT_ORIGINAL_ANSWER" }, finish_reason: "stop" }] })}\n\ndata: [DONE]\n\n`,
        { headers: { "content-type": "text/event-stream" } });
    } }),
  });
  let local = create();
  const scope = await createA2AServerScope({ projectRoot: root, token: "w6-disconnect", skills: [] });
  const start = () => startA2AServer({ gateway: local.gateway, scope,
    prepare: (sessionKey, skills) => local.prepareA2AServerSession({ sessionKey, projectKey: root, workspaceCwd: root, skills }),
    facts: { read: local.registry.readA2AServerTask.bind(local.registry),
      admit: local.registry.admitA2AServerTask.bind(local.registry),
      append: local.registry.appendA2AServerTaskEvent.bind(local.registry) },
  });
  let server = await start();
  let sequence = 0;
  const request = (method: string, params: Record<string, unknown>, signal?: AbortSignal) => fetch(server.endpoint, {
    method: "POST", headers: { authorization: "Bearer w6-disconnect", "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: ++sequence, method, params }),
    signal: signal ?? AbortSignal.timeout(15000),
  });
  const rpc = async (method: string, params: Record<string, unknown>) => {
    const response = await request(method, params); assert.equal(response.status, 200); return response.json();
  };
  const connect = async (method: string, params: Record<string, unknown>, signal: AbortSignal) => {
    const response = await request(method, params, signal);
    assert.equal(response.status, 200); assert.match(response.headers.get("content-type") ?? "", /text\/event-stream/);
    assert.ok(response.body);
    const reader = response.body.getReader();
    const first = await reader.read(); assert.equal(first.done, false);
    const text = new TextDecoder().decode(first.value);
    const frames = text.split("\n\n").filter(frame => frame.startsWith("data: ")).map(frame => JSON.parse(frame.slice(6)));
    assert.ok(frames[0]?.result.task);
    return { reader, frames, task: frames[0].result.task };
  };
  const firstAbort = new AbortController(), secondAbort = new AbortController();
  let firstReader: ReadableStreamDefaultReader<Uint8Array> | undefined;
  let secondReader: ReadableStreamDefaultReader<Uint8Array> | undefined;
  try {
    const first = await connect("SendStreamingMessage", { message: { messageId: "original-stream", role: "ROLE_USER",
      parts: [{ text: "A2A_DISCONNECT_ORIGINAL_INPUT" }] } }, firstAbort.signal);
    firstReader = first.reader;
    await modelStarted.promise; assert.equal(calls, 1);
    const pending = (await rpc("GetTask", { id: first.task.id, historyLength: 20 })).result;
    assert.equal(pending.status.state, "TASK_STATE_WORKING");
    firstAbort.abort(); await firstReader.cancel().catch(() => {}); firstReader.releaseLock(); firstReader = undefined;
    const second = await connect("SubscribeToTask", { id: first.task.id }, secondAbort.signal);
    secondReader = second.reader;
    assert.deepEqual(second.task, pending);
    release.open();
    const chunks: Uint8Array[] = [];
    for (;;) {
      const item = await secondReader.read(); if (item.done) break; chunks.push(item.value);
    }
    secondReader.releaseLock(); secondReader = undefined;
    const events = [...second.frames, ...new TextDecoder().decode(Buffer.concat(chunks)).split("\n\n")
      .filter(frame => frame.startsWith("data: ")).map(frame => JSON.parse(frame.slice(6)))];
    const completed = events.filter(frame => frame.result.statusUpdate?.status.state === "TASK_STATE_COMPLETED");
    assert.equal(completed.length, 1);
    assert.equal(completed[0].result.statusUpdate.taskId, first.task.id);
    assert.ok(JSON.stringify(events).includes("A2A_DISCONNECT_ORIGINAL_ANSWER"));
    await server.dispose();
    const saved = (await readAgentProjectSessionPersistence({ projectRoot: root, pilotHome: root, sessionId: first.task.id })).entries;
    assert.equal(saved.filter(entry => entry.type === "accepted_input").length, 1);
    assert.equal(saved.filter(entry => entry.type === "turn_result").length, 1);
    const originalResult = saved.find(entry => entry.type === "turn_result");
    assert.equal(originalResult?.result.type, "success"); assert.ok(originalResult?.runtimeCommit?.receiptId);
    assert.equal(saved.filter(entry => entry.type === "a2a_server_task_event" && entry.fact.event.kind === "result_unknown").length, 0);
    assert.equal(saved.filter(entry => entry.type === "a2a_server_task_event" && entry.fact.event.kind === "status"
      && entry.fact.event.status.state === "TASK_STATE_COMPLETED").length, 1);
    assert.equal(local.registry.resolve(root).sessionLeases, 0);
    await local.dispose(); local = create(); server = await start();
    const original = (await rpc("GetTask", { id: first.task.id, historyLength: 20 })).result;
    assert.equal(original.status.state, "TASK_STATE_COMPLETED");
    assert.ok(JSON.stringify(original.artifacts).includes("A2A_DISCONNECT_ORIGINAL_ANSWER"));
    const tampered = structuredClone(original);
    tampered.status.state = "TASK_STATE_WORKING"; tampered.artifacts = []; tampered.history = [];
    assert.equal((await rpc("UpdateTask", { task: tampered })).error.code, -32601);
    assert.equal((await rpc("SubscribeToTask", { id: original.id })).error.code, -32004);
    assert.equal((await rpc("SendMessage", { message: { messageId: "reverse-projection", role: "ROLE_USER", taskId: original.id,
      contextId: original.contextId, parts: [{ text: JSON.stringify(tampered) }] } })).error.code, -32004);
    assert.deepEqual((await rpc("GetTask", { id: original.id, historyLength: 20 })).result, original);
    assert.deepEqual((await readAgentProjectSessionPersistence({ projectRoot: root, pilotHome: root, sessionId: original.id })).entries, saved);
    assert.equal(calls, 1);
  } finally {
    release.open(); firstAbort.abort(); secondAbort.abort();
    await firstReader?.cancel().catch(() => {}); await secondReader?.cancel().catch(() => {});
    try { await server.dispose(); } finally {
      try { await local.dispose(); } finally { await rm(root, { recursive: true, force: true }); }
    }
  }
});
