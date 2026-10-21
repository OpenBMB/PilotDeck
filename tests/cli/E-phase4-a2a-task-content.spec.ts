import assert from "node:assert/strict";
import { createServer } from "node:http";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test, { type TestContext } from "node:test";
import { mapA2ATaskArtifacts, type A2ATaskContent } from "../../src/adapters/a2a/A2AContentMapper.js";
import type { RemoteTarget, TaskState } from "../../src/adapters/a2a/A2AClientAdapter.js";
import { ProjectRuntimeRegistry } from "../../src/cli/ProjectRuntimeRegistry.js";
import { GatewaySubagentRuntimeBundle } from "../../src/cli/GatewaySubagentRuntimeBundle.js";
import type { ProjectSessionHandle } from "../../src/cli/ProjectSessionFactory.js";
import type { A2AFiniteOutcome } from "../../src/agent/sub/SubagentProvider.js";
import { loadA2AObservationFacts, readA2ATaskContent, type A2AObservationSource } from "../../src/session/events/A2AObservation.js";
import { createAgentProjectSessionStorage, type AgentProjectSessionStorage } from "../../src/session/storage/ProjectSessionStorage.js";
import { getPilotProjectChatDir } from "../../src/pilot/index.js";
import { createTelemetryCollector } from "../../src/telemetry/index.js";

function artifacts(text = "same") {
  return [{ artifactId: "a", name: "first", metadata: { tokens: 900, cost: 123 }, parts: [
    { text, metadata: { origin: "first" }, extensions: ["urn:source"] }, { text },
  ] }, { artifactId: "b", parts: [{ text }, { url: "https://reference.invalid/never-read", filename: "result.txt", mediaType: "text/plain" }] }];
}
function contentOf(finite: A2AFiniteOutcome): A2ATaskContent {
  assert.equal(finite.contentView.kind, "snapshot");
  if (finite.contentView.kind !== "snapshot") throw new Error("Expected saved snapshot");
  return finite.contentView.content;
}
function sourceOf(finite: A2AFiniteOutcome): A2AObservationSource {
  assert.equal(finite.observationPersistence.kind, "confirmed");
  if (finite.observationPersistence.kind !== "confirmed") throw new Error("Expected confirmed observation");
  return finite.observationPersistence.source;
}
async function fixture(t: TestContext, multipleTasks = false) {
  const root = await mkdtemp(join(tmpdir(), "e-task-content-"));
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
  let state: TaskState = "TASK_STATE_WORKING"; let values: unknown = artifacts(); let omitted = false; let cardEndpoint = "";
  const requests: string[] = [];
  const taskRequests: { method: string; taskId: string }[] = [];
  const taskSnapshots = new Map<string, { state: TaskState; artifacts: unknown }>();
  const server = createServer(async (req, res) => {
    requests.push(req.method === "GET" ? "card" : "pending");
    res.writeHead(200, { "content-type": "application/json" });
    if (req.method === "GET") {
      res.end(JSON.stringify({ name: "peer", description: "controlled peer", version: "1", capabilities: {}, skills: [],
        defaultInputModes: ["text/plain"], defaultOutputModes: ["text/plain"],
        supportedInterfaces: [{ url: cardEndpoint, protocolBinding: "JSONRPC", protocolVersion: "1.0" }] })); return;
    }
    let text = ""; for await (const chunk of req) text += chunk;
    const body = JSON.parse(text); requests[requests.length - 1] = body.method;
    const taskId = multipleTasks ? body.method === "SendMessage" ? `task-${body.params.message.messageId}` : body.params.id : "task";
    taskRequests.push({ method: body.method, taskId });
    const selected = taskSnapshots.get(taskId);
    const task = { id: taskId, contextId: "context", status: { state: body.method === "CancelTask" ? "TASK_STATE_CANCELED" : selected?.state ?? state },
      ...(omitted ? {} : { artifacts: selected?.artifacts ?? values }), metadata: { tokens: 999, cost: 888 } };
    res.end(JSON.stringify({ jsonrpc: "2.0", id: body.id, result: body.method === "SendMessage" ? { task } : task }));
  });
  await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
  const address = server.address(); assert.ok(address && typeof address !== "string"); cardEndpoint = `http://127.0.0.1:${address.port}/rpc`;
  const storage = new Map<string, AgentProjectSessionStorage>(); const handles: ProjectSessionHandle[] = [];
  const subagents = new GatewaySubagentRuntimeBundle(); const telemetry = createTelemetryCollector({ enabled: false, pilotHome: root, env: {} });
  const registry = new ProjectRuntimeRegistry({ fallbackProjectRoot: root, pilotHome: root, env: { PILOT_HOME: root },
    permissionMode: "bypassPermissions", permissionTimeoutMs: 1000, elicitationTimeoutMs: 1000, now: () => new Date(), telemetry,
    sessionCatalog: { list: async () => [] }, continuations: subagents.continuations, buildBrowserUseArgs: args => args, builtinPlugins: [],
    a2aHostSelection: () => ({ bindingId: "peer", endpoint: cardEndpoint, cardUrl: cardEndpoint.replace("/rpc", "/card"),
      protocolBinding: "JSONRPC", protocolVersion: "1.0", credentials: { kind: "anonymous" }, operations: ["send", "query", "cancel", "followup"] }),
    nativeSessionStorage: { getProjectChatDir: input => getPilotProjectChatDir(input.projectRoot, input.pilotHome),
      createSessionStorage(input) { const value = createAgentProjectSessionStorage(input); storage.set(input.sessionId, value); return value; } },
  });
  t.after(async () => {
    for (const handle of handles) await handle.dispose();
    await registry.stopBackgroundSubagents(); await registry.disposeSessionMcpRuntimes(); await registry.disposeProjectRuntimes();
    await subagents.dispose(); await telemetry.flush(); server.closeAllConnections();
    await new Promise<void>(resolve => server.close(() => resolve())); await rm(root, { recursive: true, force: true });
  });
  const open = async () => { const handle = await registry.createSession({ sessionKey: "s", projectKey: root, channelKey: "test" });
    handles.push(handle); assert.ok(handle.a2a); return handle; };
  const operation = (operationId: string) => ({ call: { projectKey: root, sessionId: "s", turnId: "turn", operationId },
    consumer: { kind: "one-shot-subagent" as const, sessionId: "s", turnId: "parent", subagentId: "child", subagentSessionId: "child-session", definitionId: "explore" },
    operationDeadline: new Date(Date.now() + 5000).toISOString() });
  const request = (messageId = "message") => ({ message: { messageId, role: "ROLE_USER" as const, parts: [{ text: "request" }] },
    configuration: { acceptedOutputModes: ["text/plain"] as readonly ["text/plain"], historyLength: 0 as const, returnImmediately: true as const } });
  return { open, operation, request, requests, taskRequests, writer: () => storage.get("s")!.transcript,
    entries: async () => (await storage.get("s")!.restore()).entries,
    setTask(taskId: string, taskState: TaskState, text: string) { taskSnapshots.set(taskId, { state: taskState, artifacts: artifacts(text) }); },
    setArtifacts(value: unknown, omit = false) { values = value; omitted = omit; }, setState(value: TaskState) { state = value; } };
}

test("Task projection is isolated and ordered, with explicit whole-snapshot unsupported and empty cases", () => {
  const original = { id: "task", artifacts: artifacts() }; const before = structuredClone(original);
  const mapped = mapA2ATaskArtifacts(original); assert.ok(mapped.ok); if (!mapped.ok) return;
  assert.equal(mapped.value.kind, "supported"); if (mapped.value.kind !== "supported") return;
  assert.deepEqual(original, before); original.artifacts[0].parts[0].text = "changed";
  assert.deepEqual(mapped.value.artifacts.map(item => [item.index, item.artifactId, item.parts.map(part => part.index)]), [[0, "a", [0, 1]], [1, "b", [0, 1]]]);
  assert.deepEqual(mapped.value.artifacts[0].canonical.content, [{ type: "text", text: "same" }, { type: "text", text: "same" }]);
  assert.deepEqual(mapped.value.artifacts[0].parts[0].extensions, ["urn:source"]);
  assert.ok(Object.isFrozen(mapped.value.artifacts[0].canonical.content)); assert.equal("contextId" in mapped.value, false);
  assert.equal(JSON.stringify(mapped.value).includes("lastChunk"), false); assert.equal(JSON.stringify(mapped.value).includes("append"), false);
  for (const bad of [null, [{ artifactId: "", parts: [{ text: "x" }] }], [{ artifactId: "a", parts: [] }],
    [{ artifactId: "a", parts: [{ raw: "bytes" }] }], [{ artifactId: "a", parts: [{ data: { x: 1 } }] }],
    [artifacts()[0], artifacts()[0]], [{ artifactId: "a", parts: [{ text: "x", url: "https://invalid" }] }],
    [{ artifactId: "a", parts: [{ text: "x" }], metadata: { x: Number.NaN } }]]) {
    const result = mapA2ATaskArtifacts({ id: "task", artifacts: bad }); assert.ok(result.ok);
    if (result.ok) { assert.equal(result.value.kind, "unsupported"); assert.equal("artifacts" in result.value, false); }
  }
  for (const task of [{ id: "task" }, { id: "task", artifacts: [] }]) {
    const result = mapA2ATaskArtifacts(task); assert.ok(result.ok);
    if (result.ok && result.value.kind === "supported") assert.deepEqual(result.value.artifacts, []);
  }
  assert.equal(mapA2ATaskArtifacts({ artifacts: [] }).ok, false);
});

test("actual host persists all four Task projections and cold views without repeating terminal consumption", async t => {
  const f = await fixture(t); const handle = await f.open();
  const sent = await handle.a2a!.execute({ ...f.operation("send"), action: "send", request: f.request() });
  assert.equal(sent.action, "send"); if (sent.action !== "send" || sent.remote.observation.current.kind !== "task") return;
  const target: RemoteTarget = { originSend: sent.remote.call, binding: sent.remote.observation.binding, remote: sent.remote.observation.current.remote };
  const expected = contentOf(sent.finite); assert.equal(expected.kind, "supported");
  assert.deepEqual(sent.remote.result.kind === "nonterminal" ? sent.remote.result.snapshot.content : undefined, expected);
  const query = await handle.a2a!.execute({ ...f.operation("query"), action: "query", target });
  assert.equal(query.action, "query"); if (query.action !== "query") return;
  const source = sourceOf(query.finite); const targetSource = { kind: "query" as const, admission: source.admission, observation: source.observation };
  const followup = await handle.a2a!.execute({ ...f.operation("followup"), action: "followup", target, targetSource,
    previousConfirmation: query.remote.observation.lastConfirmation,
    request: { ...f.request("more"), message: { ...f.request("more").message, ...target.remote } } });
  const cancel = await handle.a2a!.execute({ ...f.operation("cancel"), action: "cancel", target, targetSource,
    previousConfirmation: query.remote.observation.lastConfirmation });
  for (const result of [sent, query, followup, cancel]) {
    assert.deepEqual(contentOf(result.finite), expected); assert.equal(result.finite.usage.kind, "unavailable");
    const facts = await loadA2AObservationFacts(f.writer(), { binding: target.binding, source: sourceOf(result.finite) });
    assert.deepEqual(readA2ATaskContent(facts, sourceOf(result.finite)), result.finite.contentView);
  }
  const cancelSource = sourceOf(cancel.finite); f.setState("TASK_STATE_CANCELED"); f.setArtifacts(artifacts("new"));
  const changed = await handle.a2a!.execute({ ...f.operation("changed-query"), action: "query", target });
  assert.equal(changed.finite.kind, "terminal");
  if (changed.finite.kind === "terminal") assert.equal(changed.finite.consumption.kind, "already_consumed");
  assert.notDeepEqual(contentOf(changed.finite), expected);
  const same = await handle.a2a!.execute({ ...f.operation("same-query"), action: "query", target });
  assert.deepEqual(contentOf(same.finite), contentOf(changed.finite));
  const before = f.requests.length; await handle.dispose(); const cold = await f.open();
  assert.equal(f.requests.length, before + 1); assert.equal(f.requests.at(-1), "card");
  const restored = await cold.a2a!.recover({ consumer: f.operation("unused").consumer, source: cancelSource, localRelease: { kind: "released" } });
  assert.deepEqual(contentOf(restored), expected); assert.equal(f.requests.length, before + 1);
  const entries = await f.entries(); assert.equal(entries.filter(entry => entry.type === "a2a_terminal_consumed").length, 1);
  assert.equal(entries.filter(entry => entry.type === "subagent_completed").length, 0);
  assert.deepEqual(f.requests.filter(method => method !== "card"), ["SendMessage", "GetTask", "SendMessage", "CancelTask", "GetTask", "GetTask"]);
});

test("unsupported Task artifacts preserve real terminal state and supported empty query snapshots", async t => {
  const f = await fixture(t); const handle = await f.open();
  const sent = await handle.a2a!.execute({ ...f.operation("send"), action: "send", request: f.request() });
  if (sent.action !== "send" || sent.remote.observation.current.kind !== "task") throw new Error("Expected task");
  const target: RemoteTarget = { originSend: sent.remote.call, binding: sent.remote.observation.binding, remote: sent.remote.observation.current.remote };
  f.setState("TASK_STATE_COMPLETED");
  for (const [index, value] of [[{ artifactId: "bad", parts: [{ raw: "bytes" }] }], [{ artifactId: "bad", parts: [{ data: {} }] }],
    [{ artifactId: "", parts: [{ text: "ignored" }] }], [{ artifactId: "bad", parts: [] }]].entries()) {
    f.setArtifacts(value); const result = await handle.a2a!.execute({ ...f.operation(`bad-${index}`), action: "query", target });
    assert.equal(result.remote.result.kind, "terminal"); assert.equal(result.finite.kind, "terminal");
    assert.equal(contentOf(result.finite).kind, "unsupported");
    assert.equal("artifacts" in contentOf(result.finite), false);
    assert.equal(result.finite.usage.kind, "unavailable");
  }
  for (const omitted of [false, true]) {
    f.setArtifacts([], omitted); const result = await handle.a2a!.execute({ ...f.operation(`empty-${omitted}`), action: "query", target });
    const view = contentOf(result.finite); assert.equal(view.kind, "supported");
    if (view.kind === "supported") assert.deepEqual(view.artifacts, []);
  }
  assert.equal((await f.entries()).filter(entry => entry.type === "a2a_terminal_consumed").length, 1);
  assert.equal(f.requests.filter(method => method !== "card").length, 7);
});

test("same-context two tasks interleave host snapshots and cold recovery without crossing targets or consumption", async t => {
  const f = await fixture(t, true); const handle = await f.open();
  f.setTask("task-one", "TASK_STATE_WORKING", "one-initial");
  f.setTask("task-two", "TASK_STATE_INPUT_REQUIRED", "two-initial");
  const start = async (name: string): Promise<RemoteTarget> => {
    const result = await handle.a2a!.execute({ ...f.operation(`send-${name}`), action: "send", request: f.request(name) });
    assert.equal(result.action, "send");
    if (result.action !== "send" || result.remote.observation.current.kind !== "task") throw new Error("Expected task");
    assert.equal(result.finite.kind, "waiting");
    assert.equal(contentOf(result.finite).taskId, `task-${name}`);
    return { originSend: result.remote.call, binding: result.remote.observation.binding, remote: result.remote.observation.current.remote };
  };
  const one = await start("one"); const two = await start("two");
  assert.equal(one.remote.contextId, two.remote.contextId);
  assert.notDeepEqual(one.originSend, two.originSend); assert.notEqual(one.remote.taskId, two.remote.taskId);
  const query = async (target: RemoteTarget, operationId: string, taskState: TaskState, text: string) => {
    f.setTask(target.remote.taskId, taskState, text);
    const result = await handle.a2a!.execute({ ...f.operation(operationId), action: "query", target });
    assert.equal(result.action, "query"); if (result.action !== "query") throw new Error("Expected query");
    assert.deepEqual(result.remote.observation.target, target);
    assert.deepEqual(result.remote.observation.lastConfirmation?.remote, target.remote);
    assert.equal(result.remote.observation.lastConfirmation?.state, taskState);
    const expected = mapA2ATaskArtifacts({ id: target.remote.taskId, contextId: "context", artifacts: artifacts(text) });
    assert.ok(expected.ok); if (!expected.ok) throw new Error("Expected content");
    assert.deepEqual(contentOf(result.finite), expected.value);
    assert.equal(result.finite.usage.kind, "unavailable");
    return result;
  };
  const twoWaiting = await query(two, "two-wait", "TASK_STATE_INPUT_REQUIRED", "two-waiting");
  const oneDone = await query(one, "one-done", "TASK_STATE_COMPLETED", "one-done");
  const twoDone = await query(two, "two-done", "TASK_STATE_FAILED", "two-done");
  const oneNew = await query(one, "one-new", "TASK_STATE_COMPLETED", "one-new");
  const twoNew = await query(two, "two-new", "TASK_STATE_FAILED", "two-new");
  assert.equal(twoWaiting.finite.kind, "waiting");
  for (const result of [oneDone, twoDone]) {
    assert.equal(result.finite.kind, "terminal");
    if (result.finite.kind === "terminal") assert.equal(result.finite.consumption.kind, "consumed");
  }
  for (const result of [oneNew, twoNew]) {
    assert.equal(result.finite.kind, "terminal");
    if (result.finite.kind === "terminal") assert.equal(result.finite.consumption.kind, "already_consumed");
  }
  const saved = [twoWaiting, oneDone, twoDone, oneNew, twoNew].map(result => ({
    source: sourceOf(result.finite), view: result.finite.contentView,
  }));
  const before = f.requests.length; await handle.dispose(); const cold = await f.open();
  assert.equal(f.requests.length, before + 1); assert.equal(f.requests.at(-1), "card");
  for (const { source, view } of [saved[4], saved[1], saved[0], saved[3], saved[2]]) {
    const result = await cold.a2a!.recover({ consumer: f.operation("unused").consumer, source, localRelease: { kind: "released" } });
    assert.deepEqual(result.contentView, view);
    if (result.kind === "terminal") assert.equal(result.consumption.kind, "already_consumed");
  }
  assert.equal(f.requests.length, before + 1);
  const entries = await f.entries(); const consumed = entries.filter(entry => entry.type === "a2a_terminal_consumed");
  assert.equal(consumed.length, 2);
  assert.deepEqual(consumed.map(entry => entry.consumption.target.remote.taskId).sort(), ["task-one", "task-two"]);
  assert.deepEqual(consumed.map(entry => entry.consumption.target.originSend.operationId).sort(), ["send-one", "send-two"]);
  assert.equal(entries.filter(entry => entry.type === "subagent_completed").length, 0);
  assert.deepEqual(f.taskRequests, [
    { method: "SendMessage", taskId: "task-one" }, { method: "SendMessage", taskId: "task-two" },
    { method: "GetTask", taskId: "task-two" }, { method: "GetTask", taskId: "task-one" },
    { method: "GetTask", taskId: "task-two" }, { method: "GetTask", taskId: "task-one" }, { method: "GetTask", taskId: "task-two" },
  ]);
});
