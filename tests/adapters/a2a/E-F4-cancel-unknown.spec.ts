import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { join } from "node:path";
import test from "node:test";
import { startA2AServer } from "../../../src/adapters/a2a/A2AServer.js";
import { createA2AServerScope } from "../../../src/permission/A2AServerScope.js";
import { createAgentProjectSessionStorage } from "../../../src/session/storage/ProjectSessionStorage.js";
import { admitServerTask, appendServerTaskEvent, readServerTask } from "../../../src/session/events/A2AObservation.js";
import type { Gateway } from "../../../src/gateway/protocol/types.js";

test("unconfirmed cancel commits unknown before its RPC response and never claims canceled", { timeout: 10000 }, async t => {
  const root = await mkdtemp("/tmp/E-F4-cancel-unknown-");
  const storage = createAgentProjectSessionStorage({ projectRoot: root, pilotHome: root, sessionId: "task" });
  const scope = await createA2AServerScope({ projectRoot: root, token: "local-test", skills: [] });
  let release!: () => void; const stopped = new Promise<void>(resolve => { release = resolve; });
  let enter!: () => void; const entered = new Promise<void>(resolve => { enter = resolve; });
  let closed = 0;
  const gateway = {
    async newSession() { return { sessionKey: "task" }; },
    async closeSession() { closed++; },
    async reconnectInteraction(input: { nextBinding: unknown }) { return { outcome: "connected", binding: input.nextBinding, requests: [] }; },
    async disconnectInteraction() {},
    async listPermissions() { return { requests: [] }; },
    async permissionDecide() { return { delivered: true }; },
    async *submitTurn(input: { runId: string }) { enter(); await stopped;
      yield { type: "turn_completed", runId: input.runId, resultType: "aborted", finishReason: "aborted_streaming" }; },
    async abortTurnWithConfirmation(input: { sessionKey: string; runId: string }) {
      release(); return { ...input, request: "no_active_turn", cleanup: "unknown" };
    },
  } as unknown as Gateway;
  const server = await startA2AServer({ scope, gateway, prepare: async () => {}, facts: {
    read: async (bound, history) => readServerTask((await storage.persistence.load()).entries, bound, history),
    admit: input => admitServerTask(storage, input), append: fact => appendServerTaskEvent(storage, fact),
  } });
  t.after(async () => { release(); await server.dispose(); await storage.dispose(); await rm(root, { recursive: true, force: true }); });
  const rpc = async (method: string, params: unknown) => (await fetch(server.endpoint, { method: "POST",
    headers: { authorization: "Bearer local-test", "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: method, method, params }),
  })).json();
  await rpc("SendMessage", { message: { messageId: "first", role: "ROLE_USER", parts: [{ text: "hold" }] }, configuration: { returnImmediately: true } });
  await entered;
  const cancelled = await rpc("CancelTask", { id: "task" });
  assert.equal(cancelled.result, undefined);
  assert.deepEqual(cancelled.error.data, { taskId: "task", execution: "result_unknown" });
  const view = readServerTask((await storage.persistence.load()).entries,
    { projectKey: scope.projectRoot, sessionId: "task", taskId: "task" })!;
  assert.equal(view.execution.kind, "result_unknown");
  assert.equal((view.task.status as { state: string }).state, "TASK_STATE_WORKING");
  assert.equal(closed, 1);
  const query = await rpc("GetTask", { id: "task" });
  assert.equal(query.result.metadata.pilotdeck.execution, "result_unknown");
});
