import assert from "node:assert/strict";
import test from "node:test";
import { createA2AClient, A2ARequestError } from "../../../packages/sdk/src/a2a.js";

const endpoint = "http://127.0.0.1:1/rpc";
const validMessage = { messageId: "m-c5", role: "ROLE_AGENT", contextId: "ctx-c5", parts: [{ data: null }] };
const validTask = { id: "t-c5", contextId: "ctx-c5", status: { state: "TASK_STATE_COMPLETED" } };
const validCard = { name: "C5 peer", description: "deterministic", version: "1", capabilities: { streaming: true },
  supportedInterfaces: [{ url: endpoint, protocolBinding: "JSONRPC", protocolVersion: "1.0" }],
  skills: [], defaultInputModes: ["text/plain"], defaultOutputModes: ["text/plain"] };

function peer(result: unknown, streaming = false) {
  let calls = 0;
  const fetchImpl: typeof fetch = async (_url, init) => {
    calls++;
    const request: unknown = init?.body === undefined ? undefined : JSON.parse(String(init.body));
    assert.ok(request === undefined || request !== null && typeof request === "object" && "id" in request);
    const wrap = (item: unknown) => request === undefined ? item : { jsonrpc: "2.0", id: request.id, result: item };
    const body = streaming && Array.isArray(result)
      ? result.map(item => `data: ${JSON.stringify(wrap(item))}\n\n`).join("") : JSON.stringify(wrap(result));
    return new Response(body, {
      headers: { "content-type": streaming ? "text/event-stream" : "application/json" },
    });
  };
  return { client: createA2AClient({ endpoint, fetch: fetchImpl }), calls: () => calls };
}

for (const [field, value] of Object.entries({ referenceTaskIds: 7, metadata: [], extensions: [7], contextId: undefined })) {
  test(`C phase5 SDK rejects malformed Message ${field}`, async t => {
    const { client, calls } = peer({ message: { ...validMessage, [field]: value } });
    t.after(() => client.dispose());
    await assert.rejects(client.sendMessage({ message: { messageId: "u", role: "ROLE_USER", parts: [{ text: "u" }] } }),
      error => error instanceof A2ARequestError && error.result === "unknown");
    assert.equal(calls(), 1);
  });
}

const badTasks: Record<string, unknown> = {
  timestamp: { ...validTask, status: { ...validTask.status, timestamp: 7 } },
  metadata: { ...validTask, metadata: [] },
  artifactName: { ...validTask, artifacts: [{ artifactId: "a", parts: [{ text: "a" }], name: 7 }] },
  artifactDescription: { ...validTask, artifacts: [{ artifactId: "a", parts: [{ text: "a" }], description: [] }] },
  artifactMetadata: { ...validTask, artifacts: [{ artifactId: "a", parts: [{ text: "a" }], metadata: [] }] },
  artifactExtensions: { ...validTask, artifacts: [{ artifactId: "a", parts: [{ text: "a" }], extensions: [7] }] },
  messageIdentity: { ...validTask, status: { ...validTask.status, message: { ...validMessage, taskId: "other-task" } } },
};
for (const [field, value] of Object.entries(badTasks)) {
  test(`C phase5 SDK rejects malformed Task ${field}`, async t => {
    const { client, calls } = peer(value);
    t.after(() => client.dispose());
    await assert.rejects(client.getTask({ id: "t-c5" }), error => error instanceof A2ARequestError && error.result === "unknown");
    assert.equal(calls(), 1);
  });
}

const badCards: Record<string, unknown> = {
  missingFields: { name: validCard.name, capabilities: {}, supportedInterfaces: validCard.supportedInterfaces },
  streaming: { ...validCard, capabilities: { streaming: "yes" } },
  skills: { ...validCard, skills: [{ id: "s", name: "s", description: "s", tags: [7] }] },
  modes: { ...validCard, defaultInputModes: [7] },
  interface: { ...validCard, supportedInterfaces: [...validCard.supportedInterfaces, { url: 7 }] },
};
for (const [field, value] of Object.entries(badCards)) {
  test(`C phase5 SDK rejects malformed Card ${field}`, async t => {
    const { client } = peer(value);
    t.after(() => client.dispose());
    await assert.rejects(client.getCard(), error => error instanceof A2ARequestError && error.result === "rejected");
  });
}

test("C phase5 SDK rejects malformed stream event metadata", async t => {
  const { client } = peer([{ task: { ...validTask, status: { state: "TASK_STATE_WORKING" } } },
    { statusUpdate: { taskId: "t-c5", contextId: "ctx-c5", status: validTask.status, metadata: [] } }], true);
  t.after(() => client.dispose());
  await assert.rejects(async () => {
    for await (const event of client.subscribeToTask({ id: "t-c5" })) void event;
  }, error => error instanceof A2ARequestError && error.result === "unknown");
});

test("C phase5 SDK retains valid typed metadata, optional fields and opaque extensions", async t => {
  const message = { ...validMessage, taskId: "t-c5", referenceTaskIds: ["other-task"], extensions: ["urn:c5"],
    metadata: { usage: { cost: 12 }, nullable: null } };
  const task = { ...validTask, status: { ...validTask.status, timestamp: "2026-10-21T12:00:00Z", message },
    history: [message], metadata: { opaque: [null, true] },
    artifacts: [{ artifactId: "a", parts: [{ raw: "AAEC_w" }], name: "a", description: "d", extensions: ["urn:c5"], metadata: { x: null } }] };
  const taskPeer = peer(task);
  const cardPeer = peer({ ...validCard, custom: { opaque: true } });
  t.after(() => { taskPeer.client.dispose(); cardPeer.client.dispose(); });
  assert.deepEqual(await taskPeer.client.getTask({ id: task.id }), task);
  assert.deepEqual(await cardPeer.client.getCard(), { ...validCard, custom: { opaque: true } });
});
