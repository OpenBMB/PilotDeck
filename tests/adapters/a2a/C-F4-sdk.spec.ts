import assert from "node:assert/strict";
import { createServer, type Server } from "node:http";
import test, { type TestContext } from "node:test";
import { createA2AClient, A2ARequestError, type A2ASendRequest, type A2AStreamEvent } from "../../../packages/sdk/src/a2a.js";
import { officialModule } from "../../gap-acceptance/E-official-tools.js";

async function listen(t: TestContext, server: Server): Promise<string> {
  await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
  t.after(async () => {
    server.closeAllConnections();
    await new Promise<void>(resolve => server.close(() => resolve()));
  });
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  return `http://127.0.0.1:${address.port}/rpc`;
}

function user(messageId = "user-c") {
  return { messageId, role: "ROLE_USER" as const, parts: [{ text: messageId }] };
}

test("C F4 public SDK calls real frozen server including followup, history and stream", { timeout: 15000 }, async t => {
  const sdk = await officialModule("@a2a-js/sdk");
  const serverSdk = await officialModule("@a2a-js/sdk/server");
  const store = new serverSdk.InMemoryTaskStore();
  const calls: string[] = [];
  const card = sdk.AgentCard.fromJSON({ name: "C SDK peer", description: "deterministic reference", version: "1",
    capabilities: { streaming: true }, skills: [], defaultInputModes: ["text/plain"], defaultOutputModes: ["text/plain"], supportedInterfaces: [] });
  let executed = 0;
  let latestTaskId = "";
  let dropNextSendResponse = false;
  const held = new Map<string, { bus: { publish(event: unknown): void }; release(): void }>();
  const executor = {
    async execute(context: { taskId: string; task?: unknown; userMessage: { messageId: string } }, bus: { publish(event: unknown): void }) {
      executed++;
      latestTaskId = context.taskId;
      const state = context.userMessage.messageId === "wait" ? "TASK_STATE_INPUT_REQUIRED" : "TASK_STATE_COMPLETED";
      bus.publish(serverSdk.AgentEvent.task(sdk.Task.fromJSON({ id: context.taskId, contextId: "shared-context",
        status: { state: "TASK_STATE_WORKING" } })));
      if (context.userMessage.messageId === "hold") {
        await new Promise<void>(resolve => held.set(context.taskId, { bus, release: resolve }));
        return;
      }
      bus.publish(serverSdk.AgentEvent.artifactUpdate(sdk.TaskArtifactUpdateEvent.fromJSON({ taskId: context.taskId,
        contextId: "shared-context", artifact: { artifactId: "a", parts: [{ data: { ok: true } }, { raw: "AAEC/w==" }] }, lastChunk: true })));
      bus.publish(serverSdk.AgentEvent.statusUpdate(sdk.TaskStatusUpdateEvent.fromJSON({ taskId: context.taskId,
        contextId: "shared-context", status: { state, message: { messageId: `reply-${executed}`, role: "ROLE_AGENT",
          taskId: context.taskId, contextId: "shared-context", parts: [{ text: "reply" }] } } })));
    },
    async cancelTask(taskId: string) {
      const running = held.get(taskId);
      assert.ok(running);
      running.bus.publish(serverSdk.AgentEvent.statusUpdate(sdk.TaskStatusUpdateEvent.fromJSON({ taskId,
        contextId: "shared-context", status: { state: "TASK_STATE_CANCELED" } })));
      running.release();
      held.delete(taskId);
    },
  };
  const handler = new serverSdk.DefaultRequestHandler(card, store, executor);
  const rpc = new serverSdk.JsonRpcTransportHandler(handler);
  const server = createServer(async (request, response) => {
    try {
      if (request.method === "GET") {
        response.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify(sdk.AgentCard.toJSON(card)));
        return;
      }
      let raw = "";
      for await (const chunk of request) raw += chunk;
      const body = JSON.parse(raw);
      calls.push(body.method);
      const result = await rpc.handle(body, new serverSdk.ServerCallContext({ requestedVersion: "1.0" }));
      if (dropNextSendResponse && body.method === "SendMessage") {
        dropNextSendResponse = false;
        response.destroy();
        return;
      }
      if (result[Symbol.asyncIterator]) {
        response.writeHead(200, { "content-type": "text/event-stream" });
        for await (const event of result) response.write(`data: ${JSON.stringify(event)}\n\n`);
        response.end();
      } else response.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify(result));
    } catch (error) {
      if (!response.headersSent) response.writeHead(500);
      response.end(JSON.stringify({ error: String(error) }));
    }
  });
  const endpoint = await listen(t, server);
  card.supportedInterfaces = [{ url: endpoint, protocolBinding: "JSONRPC", protocolVersion: "1.0", tenant: "" }];
  const client = createA2AClient({ endpoint });
  t.after(() => client.dispose());
  assert.equal((await client.getCard()).capabilities.streaming, true);
  const sent = await client.sendMessage({ message: user("complete") });
  assert.ok(sent.task);
  if (!sent.task) return;
  assert.equal(sent.task.status.state, "TASK_STATE_COMPLETED");
  assert.deepEqual(sent.task.artifacts?.[0].parts, [{ data: { ok: true } }, { raw: "AAEC/w==" }]);
  assert.equal((await client.getTask({ id: sent.task.id, historyLength: 0 })).history, undefined);
  assert.equal((await client.getTask({ id: sent.task.id, historyLength: 1 })).history?.at(-1)?.role, "ROLE_AGENT");
  assert.equal((await client.getTask({ id: sent.task.id })).history?.length, 2);
  const events: A2AStreamEvent[] = [];
  for await (const event of client.sendStreamingMessage({ message: user("stream") })) events.push(event);
  assert.deepEqual(events.map(event => Object.keys(event)[0]), ["task", "artifactUpdate", "statusUpdate"]);
  const waiting = await client.sendMessage({ message: user("wait") });
  assert.ok(waiting.task);
  if (!waiting.task) return;
  assert.equal(waiting.task.status.state, "TASK_STATE_INPUT_REQUIRED");
  const followed = await client.sendMessage({ message: { ...user("followup"), taskId: waiting.task.id, contextId: waiting.task.contextId } });
  assert.equal(followed.task?.id, waiting.task.id);
  assert.equal(followed.task?.status.state, "TASK_STATE_COMPLETED");
  assert.notEqual(sent.task.id, waiting.task.id);
  assert.equal(sent.task.contextId, waiting.task.contextId);
  const before = executed;
  await assert.rejects(client.cancelTask({ id: sent.task.id }), error => error instanceof A2ARequestError && error.result === "rejected");
  assert.equal(executed, before);
  assert.equal(calls.filter(method => method === "SendMessage").length, 3);
  assert.equal(calls.filter(method => method === "SendStreamingMessage").length, 1);
  const heldTask = await client.sendMessage({ message: user("hold"), configuration: { returnImmediately: true } });
  assert.ok(heldTask.task);
  if (!heldTask.task) return;
  const subscription = client.subscribeToTask({ id: heldTask.task.id })[Symbol.asyncIterator]();
  const initial = await subscription.next();
  assert.equal((initial.value as { task: { id: string } }).task.id, heldTask.task.id);
  const countBeforeCancel = executed;
  const cancelled = await client.cancelTask({ id: heldTask.task.id });
  assert.equal(cancelled.status.state, "TASK_STATE_CANCELED");
  const subscriptionEvents: A2AStreamEvent[] = [];
  while (true) {
    const next = await subscription.next();
    if (next.done) break;
    subscriptionEvents.push(next.value);
  }
  assert.ok(subscriptionEvents.some(event => "statusUpdate" in event && event.statusUpdate.status.state === "TASK_STATE_CANCELED"));
  assert.equal(executed, countBeforeCancel, "subscribe/cancel must not execute another send");
  assert.equal(calls.filter(method => method === "SubscribeToTask").length, 1);
  dropNextSendResponse = true;
  const countBeforeLoss = executed;
  const sendsBeforeLoss = calls.filter(method => method === "SendMessage").length;
  await assert.rejects(client.sendMessage({ message: user("lost-response") }), error =>
    error instanceof A2ARequestError && error.dispatch === "attempted" && error.result === "unknown");
  assert.equal(executed, countBeforeLoss + 1);
  assert.equal(calls.filter(method => method === "SendMessage").length, sendsBeforeLoss + 1);
  const recovered = await client.getTask({ id: latestTaskId });
  assert.equal(recovered.status.state, "TASK_STATE_COMPLETED");
  assert.equal(executed, countBeforeLoss + 1, "query must not replay a lost send");
});

const working = { id: "task-c", contextId: "context-c", status: { state: "TASK_STATE_WORKING" } };
const terminal = { taskId: "task-c", contextId: "context-c", status: { state: "TASK_STATE_COMPLETED" } };
const malformedStreams = [
  { name: "status before Task", method: "send", events: [{ statusUpdate: terminal }] },
  { name: "Message after Task", method: "send", events: [{ task: working }, { message: { messageId: "m", contextId: "context-c", role: "ROLE_AGENT", parts: [{ text: "reply" }] } }] },
  { name: "other task on subscribe", method: "subscribe", events: [{ task: { ...working, id: "task-other", status: { state: "TASK_STATE_COMPLETED" } } }] },
  { name: "artifact lastChunk without task terminal", method: "send", events: [{ task: working }, { artifactUpdate: { taskId: "task-c", contextId: "context-c", artifact: { artifactId: "a", parts: [{ text: "last" }] }, lastChunk: true } }] },
  { name: "EOF while working", method: "send", events: [{ task: working }] },
];

for (const scenario of malformedStreams) {
  test(`C F4 public SDK keeps ${scenario.name} unknown without resend`, async t => {
    let posts = 0;
    const endpoint = await listen(t, createServer(async (request, response) => {
      let raw = "";
      for await (const chunk of request) raw += chunk;
      const body = JSON.parse(raw);
      posts++;
      response.writeHead(200, { "content-type": "text/event-stream" });
      for (const event of scenario.events) response.write(`data: ${JSON.stringify({ jsonrpc: "2.0", id: body.id, result: event })}\n\n`);
      response.end();
    }));
    const client = createA2AClient({ endpoint });
    t.after(() => client.dispose());
    await assert.rejects(async () => {
      const stream = scenario.method === "subscribe" ? client.subscribeToTask({ id: "task-c" }) : client.sendStreamingMessage({ message: user() });
      for await (const _event of stream) { /* Consume the public stream to its actual settlement. */ }
    }, error => error instanceof A2ARequestError && error.dispatch === "attempted" && error.result === "unknown");
    assert.equal(posts, 1);
  });
}

for (const state of ["TASK_STATE_INPUT_REQUIRED", "TASK_STATE_AUTH_REQUIRED", "TASK_STATE_COMPLETED"]) {
  test(`C F4 public SDK accepts a final Task snapshot in ${state}`, async t => {
    let includeStatus = false;
    const endpoint = await listen(t, createServer(async (request, response) => {
      let raw = "";
      for await (const chunk of request) raw += chunk;
      const body = JSON.parse(raw);
      response.writeHead(200, { "content-type": "text/event-stream" });
      const events = [{ task: working }, ...(includeStatus ? [{ statusUpdate: { ...terminal, status: { state } } }] : []),
        { task: { ...working, status: { state } } }];
      for (const event of events) {
        response.write(`data: ${JSON.stringify({ jsonrpc: "2.0", id: body.id, result: event })}\n\n`);
      }
      response.end();
    }));
    const client = createA2AClient({ endpoint });
    t.after(() => client.dispose());
    const events: A2AStreamEvent[] = [];
    for await (const event of client.sendStreamingMessage({ message: user() })) events.push(event);
    assert.equal(events.length, 2);
    assert.equal((events.at(-1) as { task: { status: { state: string } } }).task.status.state, state);
    includeStatus = true;
    const afterStatus: A2AStreamEvent[] = [];
    for await (const event of client.sendStreamingMessage({ message: user() })) afterStatus.push(event);
    assert.equal(afterStatus.length, 3);
    assert.equal((afterStatus.at(-1) as { task: { status: { state: string } } }).task.status.state, state);
  });
}

test("C F4 public SDK rejects invalid history limits before HTTP", async () => {
  let calls = 0;
  const client = createA2AClient({ endpoint: "http://127.0.0.1:1/rpc", fetch: async () => { calls++; throw new Error("must not dispatch"); } });
  for (const value of [-1, 1.5, Number.NaN, Number.POSITIVE_INFINITY]) {
    await assert.rejects(client.getTask({ id: "task", historyLength: value }), error => error instanceof A2ARequestError && error.dispatch === "not_sent");
  }
  assert.equal(calls, 0);
  client.dispose();
});

test("C F4 public SDK rejects non-JSON data before HTTP but preserves null", async () => {
  let calls = 0;
  const client = createA2AClient({ endpoint: "http://127.0.0.1:1/rpc", fetch: async (_url, options) => {
    calls++;
    const body = JSON.parse(options!.body as string);
    assert.deepEqual(body.params.message.parts, [{ data: null }]);
    return new Response(JSON.stringify({ jsonrpc: "2.0", id: body.id, result: { message: {
      messageId: "reply", contextId: "context-c", role: "ROLE_AGENT", parts: [{ data: null }],
    } } }), { headers: { "content-type": "application/json" } });
  } });
  const cycle: Record<string, unknown> = {};
  cycle.self = cycle;
  for (const data of [new Date(0), cycle, undefined, Number.NaN]) {
    const request = { message: { ...user(), parts: [{ data }] } } as unknown as A2ASendRequest;
    await assert.rejects(client.sendMessage(request), error => error instanceof A2ARequestError && error.dispatch === "not_sent");
  }
  assert.equal(calls, 0);
  const response = await client.sendMessage({ message: { ...user(), parts: [{ data: null }] } });
  assert.deepEqual(response.message?.parts, [{ data: null }]);
  assert.equal(calls, 1);
  client.dispose();
});

test("C F4 public SDK accepts standard and URL-safe unpadded ProtoJSON bytes", async () => {
  const received: unknown[] = [];
  const client = createA2AClient({ endpoint: "http://127.0.0.1:1/rpc", fetch: async (_url, options) => {
    const body = JSON.parse(options!.body as string);
    received.push(body.params.message.parts[0].raw);
    return new Response(JSON.stringify({ jsonrpc: "2.0", id: body.id, result: { message: {
      messageId: "reply", contextId: "context-c", role: "ROLE_AGENT", parts: body.params.message.parts,
    } } }), { headers: { "content-type": "application/json" } });
  } });
  const variants = ["AAEC/w==", "AAEC_w==", "AAEC/w", "AAEC_w"];
  for (const raw of variants) {
    const result = await client.sendMessage({ message: { ...user(), parts: [{ raw }] } });
    assert.deepEqual(result.message?.parts, [{ raw }]);
  }
  assert.deepEqual(received, variants);
  client.dispose();
});

test("C F4 public SDK preserves explicit unresolved cancellation RPC data without resend", async () => {
  let calls = 0;
  const client = createA2AClient({ endpoint: "http://127.0.0.1:1/rpc", fetch: async (_url, options) => {
    calls++;
    const body = JSON.parse(options!.body as string);
    assert.equal(body.method, "CancelTask");
    return new Response(JSON.stringify({ jsonrpc: "2.0", id: body.id,
      error: { code: -32603, message: "Cancellation unconfirmed", data: { taskId: "task-c", execution: "result_unknown" } },
    }), { headers: { "content-type": "application/json" } });
  } });
  await assert.rejects(client.cancelTask({ id: "task-c" }), error => {
    assert.ok(error instanceof A2ARequestError);
    assert.equal(error.result, "unknown");
    assert.equal(error.dispatch, "attempted");
    assert.equal(error.rpcCode, -32603);
    assert.deepEqual(error.rpcData, { taskId: "task-c", execution: "result_unknown" });
    return true;
  });
  assert.equal(calls, 1);
  client.dispose();
});
