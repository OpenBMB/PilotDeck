import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { A2AClientAdapter, type FirstSendRequest } from "../../../src/adapters/a2a/A2AClientAdapter.js";
import { createAgentProjectSessionStorage } from "../../../src/session/storage/ProjectSessionStorage.js";
import { completeParts, taskSnapshot } from "./C-F4-fixtures.js";

test("C F4 original host commits complete Parts and sends history limits without normalization loss", async t => {
  const root = await mkdtemp(join(tmpdir(), "C-F4-host-"));
  const storage = createAgentProjectSessionStorage({ projectRoot: root, pilotHome: root, sessionId: "session-c" });
  t.after(async () => { await storage.dispose(); await rm(root, { recursive: true, force: true }); });
  const call = { projectKey: root, sessionId: "session-c", turnId: "turn-c", operationId: "operation-c" };
  const binding = { bindingId: "binding-c", generation: 1, projectKey: root, sessionId: "session-c",
    endpoint: "http://127.0.0.1:1/rpc", cardUrl: "http://127.0.0.1:1/card", protocolVersion: "1.0" as const, protocolBinding: "JSONRPC" as const };
  const requests: { method: string; params: Record<string, unknown> }[] = [];
  const client = new A2AClientAdapter({ binding, scope: { call, operations: ["send", "query"] }, credentials: { kind: "anonymous" },
    fetchImpl: async (_url, input) => {
      const body = JSON.parse(input!.body as string);
      requests.push(body);
      const task = taskSnapshot();
      if (body.method === "GetTask") task.history = task.history.slice(-body.params.historyLength);
      return new Response(JSON.stringify({ jsonrpc: "2.0", id: body.id, result: body.method === "SendMessage" ? { task } : task }),
        { headers: { "content-type": "application/json" } });
    } });
  t.after(() => client.dispose());
  const request: FirstSendRequest = { message: { messageId: "first-c", role: "ROLE_USER", parts: structuredClone(completeParts) },
    configuration: { acceptedOutputModes: ["application/json", "application/octet-stream", "text/plain"], historyLength: 2, returnImmediately: true } };
  const prepared = await client.prepareFirstSend({ call, operationDeadline: new Date(Date.now() + 5000).toISOString(), writer: storage.transcript, request });
  assert.equal(requests.length, 0, "admission itself must not send");
  const sent = await prepared.execute();
  assert.equal(sent.result.kind, "terminal");
  assert.equal(sent.observationPersistence.kind, "confirmed");
  assert.deepEqual((requests[0].params.message as { parts: unknown[] }).parts, completeParts);
  assert.equal((requests[0].params.configuration as { historyLength: number }).historyLength, 2);
  const target = { originSend: call, binding, remote: { taskId: "task-c", contextId: "context-c" } };
  const queried = await client.query({ call, operationDeadline: new Date(Date.now() + 5000).toISOString(), target, historyLength: 1 });
  assert.equal(queried.result.kind, "terminal");
  assert.equal(requests[1].params.historyLength, 1);
  const content = queried.observation.taskContent;
  assert.equal(content?.kind, "supported");
  if (content?.kind === "supported") {
    assert.equal(content.statusMessage?.source.messageId, "status-message");
    assert.equal(content.history?.length, 1);
    assert.equal(content.artifacts[0].parts[4].value, null);
  }
});
