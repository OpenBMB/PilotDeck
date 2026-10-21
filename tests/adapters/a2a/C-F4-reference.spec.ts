import assert from "node:assert/strict";
import { createServer } from "node:http";
import test from "node:test";
import { officialModule } from "../../gap-acceptance/E-official-tools.js";
import { completeParts } from "./C-F4-fixtures.js";

test("C F4 frozen native codecs cover four Parts and expose the null limitation", async () => {
  const sdk = await officialModule("@a2a-js/sdk");
  for (const part of completeParts.filter(part => !("data" in part) || part.data !== null)) {
    assert.deepEqual(sdk.Part.toJSON(sdk.Part.fromJSON(part)), part);
  }
  assert.deepEqual(sdk.Part.toJSON(sdk.Part.fromJSON({ data: null })), {}, "Known SDK1.3.0 null decode limitation must remain visible");
  assert.deepEqual(sdk.Part.toJSON({ content: { $case: "data", value: null }, filename: "", mediaType: "" }), { data: null });
  const event = sdk.TaskStatusUpdateEvent.toJSON(sdk.TaskStatusUpdateEvent.fromJSON({ taskId: "t", contextId: "c",
    status: { state: "TASK_STATE_COMPLETED" }, final: true }));
  assert.equal(Object.hasOwn(event, "final"), false, "v1 native status has no final field");
});

test("C F4 reference HTTP client/server preserves stream updates and bounded history", { timeout: 15000 }, async t => {
  const sdk = await officialModule("@a2a-js/sdk");
  const serverSdk = await officialModule("@a2a-js/sdk/server");
  const clientSdk = await officialModule("@a2a-js/sdk/client");
  const store = new serverSdk.InMemoryTaskStore();
  const calls: string[] = [];
  const card = sdk.AgentCard.fromJSON({ name: "C frozen peer", description: "local deterministic peer", version: "1",
    capabilities: { streaming: true }, skills: [], defaultInputModes: ["text/plain"], defaultOutputModes: ["text/plain"], supportedInterfaces: [] });
  const message = (taskId: string, messageId: string, text: string) => sdk.Message.fromJSON({ messageId, taskId,
    contextId: "context-c", role: "ROLE_AGENT", parts: [{ text }] });
  const executor = {
    async execute(context: { taskId: string }, bus: { publish(event: unknown): void }) {
      const taskId = context.taskId;
      bus.publish(serverSdk.AgentEvent.task(sdk.Task.fromJSON({ id: taskId, contextId: "context-c", status: { state: "TASK_STATE_WORKING" } })));
      for (const [text, append, lastChunk] of [["old", false, false], ["append", true, false], ["replace", false, false], ["last", true, true]] as const) {
        bus.publish(serverSdk.AgentEvent.artifactUpdate(sdk.TaskArtifactUpdateEvent.fromJSON({ taskId, contextId: "context-c", append, lastChunk,
          artifact: { artifactId: "a", parts: [{ text }] } })));
      }
      bus.publish(serverSdk.AgentEvent.statusUpdate(sdk.TaskStatusUpdateEvent.fromJSON({ taskId, contextId: "context-c",
        status: { state: "TASK_STATE_WORKING", message: sdk.Message.toJSON(message(taskId, "progress", "progress")) } })));
      bus.publish(serverSdk.AgentEvent.statusUpdate(sdk.TaskStatusUpdateEvent.fromJSON({ taskId, contextId: "context-c",
        status: { state: "TASK_STATE_COMPLETED", message: sdk.Message.toJSON(message(taskId, "finished", "finished")) } })));
    },
    async cancelTask() { throw new Error("Not used in this reference scenario"); },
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
  await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
  t.after(async () => {
    server.closeAllConnections();
    await new Promise<void>(resolve => server.close(() => resolve()));
  });
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  card.supportedInterfaces = [{ url: `http://127.0.0.1:${address.port}/rpc`, protocolBinding: "JSONRPC", protocolVersion: "1.0", tenant: "" }];
  const client = await new clientSdk.ClientFactory().createFromAgentCard(card);
  const request = sdk.SendMessageRequest.fromJSON({ message: { messageId: "user-c", role: "ROLE_USER", parts: [{ text: "start" }] } });
  const events: Record<string, unknown>[] = [];
  for await (const event of client.sendMessageStream(request)) events.push(sdk.StreamResponse.toJSON(event));
  assert.deepEqual(events.map(event => Object.keys(event)[0]), ["task", "artifactUpdate", "artifactUpdate", "artifactUpdate", "artifactUpdate", "statusUpdate", "statusUpdate"]);
  const firstTask = events[0].task as { id: string };
  const deltas = events.filter(event => event.artifactUpdate).map(event => event.artifactUpdate as { append?: boolean; lastChunk?: boolean });
  assert.deepEqual(deltas.map(delta => delta.append === true), [false, true, false, true]);
  assert.equal(deltas.at(-1)!.lastChunk, true);
  const get = async (historyLength?: number) => sdk.Task.toJSON(await client.getTask(sdk.GetTaskRequest.fromJSON({ id: firstTask.id,
    ...(historyLength === undefined ? {} : { historyLength }) })));
  const full = await get();
  assert.deepEqual(full.artifacts[0].parts, [{ text: "replace" }, { text: "last" }]);
  assert.equal(full.status.state, "TASK_STATE_COMPLETED");
  assert.deepEqual(full.history.map((entry: { messageId: string }) => entry.messageId), ["user-c", "progress", "finished"]);
  assert.equal((await get(0)).history, undefined);
  assert.deepEqual((await get(1)).history.map((entry: { messageId: string }) => entry.messageId), ["finished"]);
  assert.equal((await get()).history.length, 3, "query limits must not mutate stored history");
  const negativeLimit = await handler.getTask({ id: firstTask.id, historyLength: -1 }, new serverSdk.ServerCallContext({ requestedVersion: "1.0" }));
  assert.deepEqual(negativeLimit.history, [], "Known reference implementation treats negative limits as zero instead of validating");
  await assert.rejects(async () => {
    for await (const _event of handler.resubscribe({ id: firstTask.id }, new serverSdk.ServerCallContext({ requestedVersion: "1.0" }))) {
      assert.fail("reference terminal subscribe must reject");
    }
  });
  assert.equal(calls.filter(method => method === "SendStreamingMessage").length, 1);
  assert.equal(calls.filter(method => method === "SendMessage").length, 0);
});
