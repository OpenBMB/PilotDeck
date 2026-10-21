import assert from "node:assert/strict";
import { mkdtemp, realpath, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { startA2AServer } from "../../../src/adapters/a2a/A2AServer.js";
import { createA2AClient, A2ARequestError } from "../../../packages/sdk/src/a2a.js";
import { createA2AServerScope } from "../../../src/permission/A2AServerScope.js";
import { admitServerTask, appendServerTaskEvent, readServerTask } from "../../../src/session/events/A2AObservation.js";
import { createAgentProjectSessionStorage, type AgentProjectSessionStorage } from "../../../src/session/storage/ProjectSessionStorage.js";
import type { Gateway, GatewaySubmitTurnInput } from "../../../src/gateway/protocol/types.js";
import { officialModule } from "../../gap-acceptance/E-official-tools.js";
import { completeParts } from "./C-F4-fixtures.js";

test("C F4 actual HTTP server interoperates with official client and durable cold query", { timeout: 15000 }, async t => {
  const root = await realpath(await mkdtemp(join(tmpdir(), "C-F4-server-")));
  const storages = new Map<string, AgentProjectSessionStorage>();
  const storage = (sessionId: string) => {
    let value = storages.get(sessionId);
    if (!value) {
      value = createAgentProjectSessionStorage({ projectRoot: root, pilotHome: root, sessionId });
      storages.set(sessionId, value);
    }
    return value;
  };
  t.after(async () => {
    for (const value of storages.values()) await value.dispose();
    await rm(root, { recursive: true, force: true });
  });
  let allocated = 0;
  const submitted: GatewaySubmitTurnInput[] = [];
  const gateway = {
    async newSession() { return { sessionKey: `task-${++allocated}` }; },
    async closeSession() {},
    async reconnectInteraction(input: { nextBinding: unknown }) { return { outcome: "connected", binding: input.nextBinding, requests: [] }; },
    async disconnectInteraction() {},
    async listPermissions() { return { requests: [] }; },
    async permissionDecide() { return { delivered: true }; },
    async *submitTurn(input: GatewaySubmitTurnInput) {
      submitted.push(input);
      yield { type: "assistant_text_delta", runId: input.runId, blockId: "answer", text: "first" };
      yield { type: "assistant_text_delta", runId: input.runId, blockId: "answer", text: " second" };
      yield { type: "assistant_block", runId: input.runId, blockId: "answer", kind: "text", text: "first second" };
      yield { type: "turn_completed", runId: input.runId, resultType: "success", finishReason: "completed" };
    },
  } as unknown as Gateway;
  const scope = await createA2AServerScope({ projectRoot: root, token: "C-local-test", skills: ["local"] });
  const options = { gateway, scope, prepare: async (sessionId: string) => { storage(sessionId); }, facts: {
    async read(bound: { sessionId: string; taskId: string; projectKey: string; contextId?: string }, historyLength?: number) {
      return readServerTask((await storage(bound.sessionId).persistence.load()).entries, bound, historyLength);
    },
    admit: (input: Parameters<typeof admitServerTask>[1]) => admitServerTask(storage(input.binding.sessionId), input),
    append: (fact: Parameters<typeof appendServerTaskEvent>[1]) => appendServerTaskEvent(storage(fact.binding.sessionId), fact),
  } };
  let server = await startA2AServer(options);
  t.after(() => server.dispose());
  const sdk = await officialModule("@a2a-js/sdk");
  const reference = await officialModule("@a2a-js/sdk/client");
  const authorizedFetch: typeof fetch = (url, init) => {
    const headers = new Headers(init?.headers);
    headers.set("Authorization", "Bearer C-local-test");
    return fetch(url, { ...init, headers });
  };
  const cardResponse = await authorizedFetch(server.cardUrl);
  assert.equal(cardResponse.status, 200);
  const card = sdk.AgentCard.fromJSON(await cardResponse.json());
  const factory = new reference.ClientFactory({ transports: [new reference.JsonRpcTransportFactory({ fetchImpl: authorizedFetch })] });
  const client = await factory.createFromAgentCard(card);
  const sent = await client.sendMessage(sdk.SendMessageRequest.fromJSON({ message: {
    messageId: "official-send", role: "ROLE_USER", contextId: "same-context", parts: completeParts.filter(part => !("data" in part) || part.data !== null),
  } }));
  assert.equal(sent.status.state, sdk.TaskState.TASK_STATE_COMPLETED);
  const taskId = sent.id;
  const task = sdk.Task.toJSON(await client.getTask(sdk.GetTaskRequest.fromJSON({ id: taskId })));
  assert.equal(task.contextId, "same-context");
  assert.equal(task.history[0].parts.length, completeParts.length - 1);
  assert.equal(task.status.message.parts[0].text, "first second");
  assert.deepEqual(task.artifacts[0].parts, [{ text: "first" }, { text: " second" }]);
  assert.equal(sdk.Task.toJSON(await client.getTask(sdk.GetTaskRequest.fromJSON({ id: taskId, historyLength: 0 }))).history, undefined);
  const events: Record<string, unknown>[] = [];
  for await (const event of client.sendMessageStream(sdk.SendMessageRequest.fromJSON({ message: {
    messageId: "official-stream", role: "ROLE_USER", contextId: "same-context", parts: [{ text: "stream" }],
  } }))) events.push(sdk.StreamResponse.toJSON(event));
  assert.equal(Object.keys(events[0])[0], "task");
  const streamTask = events[0].task as { id: string; contextId: string };
  assert.notEqual(streamTask.id, taskId);
  assert.equal(streamTask.contextId, task.contextId);
  assert.ok(events.some(event => "statusUpdate" in event && (event.statusUpdate as { status: { state: string } }).status.state === "TASK_STATE_COMPLETED")
    || (events.at(-1)?.task as { status?: { state: string } })?.status?.state === "TASK_STATE_COMPLETED");
  const publicClient = createA2AClient({ endpoint: server.endpoint, headers: { Authorization: "Bearer C-local-test" } });
  t.after(() => publicClient.dispose());
  const nullSent = await publicClient.sendMessage({ message: { messageId: "public-null", role: "ROLE_USER", parts: [{ data: null }] } });
  assert.deepEqual(nullSent.task?.history?.[0].parts, [{ data: null }]);
  assert.equal((await publicClient.getTask({ id: taskId, historyLength: 1 })).history?.length, 1);
  await assert.rejects(publicClient.sendMessage({ message: { messageId: "wrong-scope", role: "ROLE_USER", parts: [{ text: "no" }] },
    metadata: { projectRoot: "/" } }), error => error instanceof A2ARequestError && error.result === "rejected");
  const unauthorized = await fetch(server.cardUrl);
  assert.equal(unauthorized.status, 401);
  const beforeRestart = submitted.length;
  await server.dispose();
  for (const value of storages.values()) await value.dispose();
  storages.clear();
  server = await startA2AServer(options);
  const cold = createA2AClient({ endpoint: server.endpoint, headers: { Authorization: "Bearer C-local-test" } });
  t.after(() => cold.dispose());
  const coldTask = await cold.getTask({ id: taskId });
  assert.deepEqual(coldTask, task);
  assert.equal(submitted.length, beforeRestart);
});
