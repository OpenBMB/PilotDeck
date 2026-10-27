import assert from "node:assert/strict";
import { createServer } from "node:http";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test, { type TestContext } from "node:test";
import { ProjectRuntimeRegistry } from "../../src/cli/ProjectRuntimeRegistry.js";
import { GatewaySubagentRuntimeBundle } from "../../src/cli/GatewaySubagentRuntimeBundle.js";
import type { ProjectSessionHandle } from "../../src/cli/ProjectSessionFactory.js";
import type { FirstSendRequest, RemoteTarget, TaskState } from "../../src/adapters/a2a/A2AClientAdapter.js";
import { createAgentProjectSessionStorage, type AgentProjectSessionStorage } from "../../src/session/storage/ProjectSessionStorage.js";
import { getPilotProjectChatDir } from "../../src/pilot/index.js";
import { createTelemetryCollector } from "../../src/telemetry/index.js";

async function fixture(t: TestContext) {
  const root = await mkdtemp(join(tmpdir(), "w6-a2a-http-ack-"));
  await writeFile(join(root, "pilotdeck.yaml"), `schemaVersion: 1
agent: { model: test/test }
router: { enabled: false }
model:
  providers:
    test:
      protocol: openai
      url: http://127.0.0.1:1
      apiKey: test-only
      models: { test: {} }
`);
  const requests: { method: string; params: Record<string, unknown> }[] = [];
  let endpoint = "";
  let dropNext = false;
  let state: TaskState = "TASK_STATE_WORKING";
  let sends = 0, cancels = 0;
  const server = createServer(async (req, res) => {
    if (req.method === "GET" && req.url === "/card") {
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify({ name: "peer", description: "controlled peer", version: "1", capabilities: {}, skills: [],
        defaultInputModes: ["text/plain"], defaultOutputModes: ["text/plain"],
        supportedInterfaces: [{ url: endpoint, protocolBinding: "JSONRPC", protocolVersion: "1.0" }] }));
      return;
    }
    let text = "";
    for await (const chunk of req) text += chunk;
    const body = JSON.parse(text);
    requests.push({ method: body.method, params: body.params });
    if (body.method === "SendMessage") {
      sends++;
      if (sends > 1) state = "TASK_STATE_COMPLETED";
    } else if (body.method === "CancelTask") {
      cancels++;
      state = "TASK_STATE_CANCELED";
    }
    // The remote effect has committed before its acknowledgement is discarded.
    if (dropNext) { dropNext = false; res.destroy(); return; }
    const task = { id: "task", contextId: "context", status: { state } };
    res.writeHead(200, { "content-type": "application/json" });
    res.end(JSON.stringify({ jsonrpc: "2.0", id: body.id, result: body.method === "SendMessage" ? { task } : task }));
  });
  await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
  const address = server.address(); assert.ok(address && typeof address !== "string");
  endpoint = `http://127.0.0.1:${address.port}/rpc`;
  const storage = new Map<string, AgentProjectSessionStorage>();
  const handles: ProjectSessionHandle[] = [];
  const subagents = new GatewaySubagentRuntimeBundle();
  const telemetry = createTelemetryCollector({ enabled: false, pilotHome: root, env: {} });
  const registry = new ProjectRuntimeRegistry({ fallbackProjectRoot: root, pilotHome: root, env: { PILOT_HOME: root },
    permissionMode: "bypassPermissions", permissionTimeoutMs: 1000, elicitationTimeoutMs: 1000, now: () => new Date(),
    telemetry, sessionCatalog: { list: async () => [] }, continuations: subagents.continuations,
    buildBrowserUseArgs: args => args, builtinPlugins: [],
    a2aHostSelection: () => ({ bindingId: "trusted-peer", endpoint,
      cardUrl: `http://127.0.0.1:${address.port}/card`, protocolVersion: "1.0", protocolBinding: "JSONRPC",
      credentials: { kind: "anonymous" }, operations: ["send", "query", "cancel", "followup"] }),
    nativeSessionStorage: {
      getProjectChatDir: input => getPilotProjectChatDir(input.projectRoot, input.pilotHome),
      createSessionStorage(input) { const value = createAgentProjectSessionStorage(input); storage.set(input.sessionId, value); return value; },
    },
  });
  t.after(async () => {
    for (const handle of handles) await handle.dispose();
    await registry.stopBackgroundSubagents();
    await registry.disposeSessionMcpRuntimes();
    await registry.disposeProjectRuntimes();
    await subagents.dispose();
    await telemetry.flush();
    server.closeAllConnections();
    await new Promise<void>(resolve => server.close(() => resolve()));
    await rm(root, { recursive: true, force: true });
  });
  const open = async () => {
    const handle = await registry.createSession({ sessionKey: "session", projectKey: root, channelKey: "test" });
    handles.push(handle); assert.ok(handle.a2a); return handle;
  };
  const consumer = { kind: "one-shot-subagent" as const, sessionId: "session", turnId: "parent-turn",
    subagentId: "child", subagentSessionId: "child-session", definitionId: "explore" };
  const operation = (operationId: string) => ({ call: { projectKey: root, sessionId: "session", turnId: "call-turn", operationId },
    consumer, operationDeadline: new Date(Date.now() + 5000).toISOString() });
  const request = (messageId: string): FirstSendRequest => ({ message: { messageId, role: "ROLE_USER", parts: [{ text: "hello" }] },
    configuration: { acceptedOutputModes: ["text/plain"], historyLength: 0, returnImmediately: true } });
  return { open, operation, request, consumer, requests,
    dropAcknowledgement() { dropNext = true; }, effects: () => ({ sends, cancels }),
    entries: async () => (await storage.get("session")!.restore()).entries };
}

for (const action of ["followup", "cancel"] as const) {
  test(`A2A committed ${action} with lost HTTP acknowledgement queries original task without replay`, async t => {
    const f = await fixture(t); const handle = await f.open();
    const sent = await handle.a2a!.execute({ ...f.operation("send"), action: "send", request: f.request("first") });
    assert.equal(sent.action, "send");
    if (sent.action !== "send" || sent.remote.observation.current.kind !== "task") throw new Error("Expected original task");
    const target: RemoteTarget = { originSend: sent.remote.observation.originSend, binding: sent.remote.observation.binding,
      remote: sent.remote.observation.current.remote };
    const queried = await handle.a2a!.execute({ ...f.operation("before"), action: "query", target });
    assert.equal(queried.finite.observationPersistence.kind, "confirmed");
    if (queried.action !== "query" || queried.finite.observationPersistence.kind !== "confirmed") throw new Error("Expected original query source");
    const source = queried.finite.observationPersistence.source;
    assert.equal(source.action, "query");
    if (source.action !== "query") throw new Error("Expected query source");
    const targetSource = { kind: "query" as const, admission: source.admission, observation: source.observation };
    f.dropAcknowledgement();
    const uncertain = await handle.a2a!.execute(action === "cancel"
      ? { ...f.operation("lost"), action, target, targetSource, previousConfirmation: queried.remote.observation.lastConfirmation }
      : { ...f.operation("lost"), action, target, targetSource, previousConfirmation: queried.remote.observation.lastConfirmation,
        request: { ...f.request("additional"), message: { ...f.request("additional").message, ...target.remote } } });
    assert.equal(uncertain.remote.result.kind, "unknown");
    if (uncertain.remote.result.kind === "unknown") assert.equal(uncertain.remote.result.failure.reason, "transport");
    assert.equal(uncertain.remote.localRelease.kind, "released");
    assert.equal(uncertain.finite.kind, "unknown");
    if (uncertain.finite.kind === "unknown") assert.equal(uncertain.finite.reason, "remote_unknown");
    assert.equal((await f.entries()).filter(entry => entry.type === "a2a_terminal_consumed").length, 0);
    await handle.dispose();
    const cold = await f.open();
    const terminal = await cold.a2a!.execute({ ...f.operation("after"), action: "query", target });
    const duplicate = await cold.a2a!.execute({ ...f.operation("duplicate"), action: "query", target });
    assert.equal(terminal.remote.result.kind, "terminal");
    assert.equal(terminal.finite.kind, "terminal"); assert.equal(duplicate.finite.kind, "terminal");
    if (terminal.finite.kind === "terminal") assert.equal(terminal.finite.consumption.kind, "consumed");
    if (duplicate.finite.kind === "terminal") assert.equal(duplicate.finite.consumption.kind, "already_consumed");
    if (terminal.remote.result.kind === "terminal") assert.equal(terminal.remote.result.snapshot.state,
      action === "cancel" ? "TASK_STATE_CANCELED" : "TASK_STATE_COMPLETED");
    assert.deepEqual(f.effects(), { sends: action === "followup" ? 2 : 1, cancels: action === "cancel" ? 1 : 0 });
    assert.deepEqual(f.requests.map(value => value.method), ["SendMessage", "GetTask", action === "cancel" ? "CancelTask" : "SendMessage", "GetTask", "GetTask"]);
    for (const req of f.requests.filter(value => value.method === "GetTask")) assert.equal(req.params.id, target.remote.taskId);
    assert.equal((await f.entries()).filter(entry => entry.type === "a2a_terminal_consumed").length, 1);
  });
}

test("A2A first send with lost HTTP acknowledgement remains unknown without inventing a task or replay", async t => {
  const f = await fixture(t); const handle = await f.open(); f.dropAcknowledgement();
  const sent = await handle.a2a!.execute({ ...f.operation("lost-first"), action: "send", request: f.request("first") });
  assert.equal(sent.action, "send");
  if (sent.action !== "send") throw new Error("Expected send");
  assert.equal(sent.remote.result.kind, "unknown"); assert.equal(sent.remote.observation.current.kind, "unknown");
  assert.equal(sent.finite.kind, "unknown"); assert.equal(sent.remote.localRelease.kind, "released");
  assert.equal(sent.finite.observationPersistence.kind, "confirmed");
  if (sent.finite.observationPersistence.kind !== "confirmed") throw new Error("Expected durable unknown observation");
  await handle.dispose();
  const cold = await f.open();
  const recovered = await cold.a2a!.recover({ consumer: f.consumer, source: sent.finite.observationPersistence.source,
    localRelease: sent.remote.localRelease });
  assert.equal(recovered.kind, "unknown");
  if (recovered.kind === "unknown") assert.equal(recovered.reason, "remote_unknown");
  assert.deepEqual(f.effects(), { sends: 1, cancels: 0 });
  assert.deepEqual(f.requests.map(value => value.method), ["SendMessage"]);
  assert.equal((await f.entries()).filter(entry => entry.type === "a2a_terminal_consumed").length, 0);
});
