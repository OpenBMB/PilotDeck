import assert from "node:assert/strict";
import { mkdtemp, realpath, rm } from "node:fs/promises";
import test from "node:test";
import { startA2AServer } from "../../../src/adapters/a2a/A2AServer.js";
import { createA2AServerScope } from "../../../src/permission/A2AServerScope.js";
import { createAgentProjectSessionStorage } from "../../../src/session/storage/ProjectSessionStorage.js";
import { admitServerTask, appendServerTaskEvent, readServerTask } from "../../../src/session/events/A2AObservation.js";
import type { Gateway } from "../../../src/gateway/protocol/types.js";

test("invalid permission followup changes no native task facts or waiting state", { timeout: 10000 }, async t => {
  const root = await mkdtemp("/tmp/E-phase5-permission-");
  const storage = createAgentProjectSessionStorage({ projectRoot: root, pilotHome: root, sessionId: "task" });
  const scope = await createA2AServerScope({ projectRoot: root, token: "fixture", skills: [] });
  let release!: () => void; const stopped = new Promise<void>(resolve => { release = resolve; });
  let delivered = 0;
  let pending = true;
  let entered!: () => void; const deciding = new Promise<void>(resolve => { entered = resolve; });
  let allowDecision!: () => void; const decisionGate = new Promise<void>(resolve => { allowDecision = resolve; });
  const gateway = {
    async newSession() { return { sessionKey: "task" }; },
    async closeSession() {},
    async reconnectInteraction(input: { nextBinding: unknown }) { return { outcome: "connected", binding: input.nextBinding, requests: [] }; },
    async disconnectInteraction() {},
    async listPermissions() { return { requests: pending ? [{ requestId: "real-request" }] : [] }; },
    async permissionDecide() { entered(); await decisionGate; delivered++; pending = false; release(); return { delivered: true }; },
    async abortTurnWithConfirmation(input: { sessionKey: string; runId: string }) {
      release(); return { ...input, request: "requested", cleanup: "normal_path_completed" };
    },
    async *submitTurn(input: { runId: string }) {
      yield { type: "permission_request", runId: input.runId, requestId: "real-request", toolName: "write_file" };
      await stopped;
      yield { type: "turn_completed", runId: input.runId, resultType: "success", finishReason: "completed" };
    },
  } as unknown as Gateway;
  const server = await startA2AServer({ gateway, scope, prepare: async () => {}, facts: {
    read: async (bound, history) => readServerTask((await storage.persistence.load()).entries, bound, history),
    admit: input => admitServerTask(storage, input), append: fact => appendServerTaskEvent(storage, fact),
  } });
  t.after(async () => { allowDecision(); release(); await server.dispose(); await storage.dispose(); await rm(root, { recursive: true, force: true }); });
  const rpc = async (method: string, params: unknown) => (await fetch(server.endpoint, { method: "POST",
    headers: { authorization: "Bearer fixture", "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: method, method, params }), signal: AbortSignal.timeout(5000),
  })).json();
  const message = (messageId: string, taskId?: string) => ({ messageId, role: "ROLE_USER", parts: [{ text: "approval" }], ...(taskId ? { taskId } : {}) });
  const sent = await rpc("SendMessage", { message: message("first") });
  assert.equal(sent.result.task.status.state, "TASK_STATE_INPUT_REQUIRED");
  const before = (await storage.persistence.load()).entries;
  for (const decision of [{ requestId: "real-request", decision: "invalid" }, { requestId: "expired", decision: "allow" }]) {
    const rejected = await rpc("SendMessage", { message: message("invalid-followup", "task"), metadata: { permissionDecision: decision } });
    assert.ok(rejected.error);
    assert.equal(delivered, 0);
    assert.deepEqual((await storage.persistence.load()).entries, before);
    assert.equal((await rpc("GetTask", { id: "task" })).result.status.state, "TASK_STATE_INPUT_REQUIRED");
  }
  const following = rpc("SendMessage", { message: message("valid-followup", "task"),
    metadata: { permissionDecision: { requestId: "real-request", decision: "deny" } } });
  await deciding;
  const concurrent = await rpc("SendMessage", { message: message("concurrent-followup", "task"),
    metadata: { permissionDecision: { requestId: "real-request", decision: "allow" } } });
  assert.ok(concurrent.error);
  assert.deepEqual((await storage.persistence.load()).entries, before);
  allowDecision();
  const followed = await following;
  assert.equal(followed.result.task.status.state, "TASK_STATE_COMPLETED");
  assert.equal(delivered, 1);
});

for (const failedFact of ["message", "status"] as const) {
  test(`delivered permission with failed ${failedFact} commit remains unknown through cleanup failure`, { timeout: 10000 }, async t => {
    const root = await mkdtemp("/tmp/E-phase5-permission-commit-");
    const storage = createAgentProjectSessionStorage({ projectRoot: root, pilotHome: root, sessionId: "task" });
    const scope = await createA2AServerScope({ projectRoot: root, token: "fixture", skills: [] });
    let release!: () => void; const stopped = new Promise<void>(resolve => { release = resolve; });
    let delivered = 0; let disconnected = 0; let closed = 0; let pending = true;
    const gateway = {
      async newSession() { return { sessionKey: "task" }; },
      async closeSession() { closed++; throw new Error("fixture cleanup failed"); },
      async reconnectInteraction(input: { nextBinding: unknown }) { return { outcome: "connected", binding: input.nextBinding, requests: [] }; },
      async disconnectInteraction() { disconnected++; },
      async listPermissions() { return { requests: pending ? [{ requestId: "real-request" }] : [] }; },
      async permissionDecide() { delivered++; pending = false; release(); return { delivered: true }; },
      async abortTurnWithConfirmation(input: { sessionKey: string; runId: string }) {
        release(); return { ...input, request: "requested", cleanup: "normal_path_completed" };
      },
      async *submitTurn(input: { runId: string }) {
        yield { type: "permission_request", runId: input.runId, requestId: "real-request", toolName: "write_file" };
        await stopped;
        yield { type: "turn_completed", runId: input.runId, resultType: "success", finishReason: "completed" };
      },
    } as unknown as Gateway;
    const server = await startA2AServer({ gateway, scope, prepare: async () => {}, facts: {
      read: async (bound, history) => readServerTask((await storage.persistence.load()).entries, bound, history),
      admit: input => admitServerTask(storage, input), append: fact => {
        if (delivered && fact.event.kind === failedFact) throw new Error("fixture followup commit failed");
        return appendServerTaskEvent(storage, fact);
      },
    } });
    t.after(async () => {
      release();
      await assert.rejects(server.dispose(), AggregateError);
      await storage.dispose(); await rm(root, { recursive: true, force: true });
    });
    const rpc = async (method: string, params: unknown) => (await fetch(server.endpoint, { method: "POST",
      headers: { authorization: "Bearer fixture", "content-type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: method, method, params }), signal: AbortSignal.timeout(5000),
    })).json();
    const sent = await rpc("SendMessage", { message: { messageId: "first", role: "ROLE_USER", parts: [{ text: "approval" }] } });
    assert.equal(sent.result.task.status.state, "TASK_STATE_INPUT_REQUIRED");
    const failed = await rpc("SendMessage", { message: { messageId: "followup", role: "ROLE_USER", taskId: "task", parts: [{ text: "deny" }] },
      metadata: { permissionDecision: { requestId: "real-request", decision: "deny" } } });
    assert.deepEqual(failed.error.data, { taskId: "task", execution: "result_unknown" });
    assert.equal(delivered, 1); assert.equal(closed, 1); assert.equal(disconnected, 1);
    const query = await rpc("GetTask", { id: "task" });
    assert.equal(query.result.metadata.pilotdeck.execution, "result_unknown");
    assert.notEqual(query.result.status.state, "TASK_STATE_COMPLETED");
    const retry = await rpc("SendMessage", { message: { messageId: "retry", role: "ROLE_USER", taskId: "task", parts: [{ text: "retry" }] } });
    assert.ok(retry.error); assert.equal(delivered, 1);
  });
}

for (const state of ["TASK_STATE_SUBMITTED", "TASK_STATE_WORKING", "TASK_STATE_INPUT_REQUIRED", "TASK_STATE_AUTH_REQUIRED"]) {
  test(`cold ${state} facts do not grant a new turn`, { timeout: 10000 }, async t => {
    const root = await realpath(await mkdtemp("/tmp/E-phase5-cold-pending-"));
    const storage = createAgentProjectSessionStorage({ projectRoot: root, pilotHome: root, sessionId: "task" });
    const scope = await createA2AServerScope({ projectRoot: root, token: "fixture", skills: [] });
    const binding = { projectKey: root, sessionId: "task", taskId: "task", contextId: "context", runId: "prior-run" };
    await admitServerTask(storage, { binding, eventId: "admitted", message: {
      messageId: "prior", role: "ROLE_USER", taskId: "task", contextId: "context", parts: [{ text: "prior work" }],
    } });
    await appendServerTaskEvent(storage, { binding, eventId: "status", event: { kind: "status", status: { state } } });
    let prepared = 0; let submitted = 0;
    const gateway = {
      async closeSession() {},
      async reconnectInteraction(input: { nextBinding: unknown }) { return { outcome: "connected", binding: input.nextBinding, requests: [] }; },
      async disconnectInteraction() {},
      async listPermissions() { return { requests: [] }; },
      async permissionDecide() { return { delivered: false }; },
      async *submitTurn(input: { runId: string }) {
        submitted++;
        yield { type: "turn_completed", runId: input.runId, resultType: "success", finishReason: "completed" };
      },
    } as unknown as Gateway;
    const server = await startA2AServer({ scope, gateway, prepare: async () => { prepared++; }, facts: {
      read: async (bound, history) => readServerTask((await storage.persistence.load()).entries, bound, history),
      admit: input => admitServerTask(storage, input), append: fact => appendServerTaskEvent(storage, fact),
    } });
    t.after(async () => { await server.dispose(); await storage.dispose(); await rm(root, { recursive: true, force: true }); });
    const rpc = async (method: string, params: unknown) => (await fetch(server.endpoint, { method: "POST",
      headers: { authorization: "Bearer fixture", "content-type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: method, method, params }), signal: AbortSignal.timeout(5000),
    })).json();
    const before = (await storage.persistence.load()).entries;
    const result = await rpc("SendMessage", { message: { messageId: "next", role: "ROLE_USER", taskId: "task", parts: [{ text: "continue" }] } });
    assert.ok(result.error);
    assert.equal(prepared, 0); assert.equal(submitted, 0);
    assert.deepEqual((await storage.persistence.load()).entries, before);
    assert.equal((await rpc("GetTask", { id: "task" })).result.status.state, state);
  });
}
