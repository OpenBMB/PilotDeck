import assert from "node:assert/strict";
import { createServer } from "node:http";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test, { type TestContext } from "node:test";
import { ProjectRuntimeRegistry } from "../../src/cli/ProjectRuntimeRegistry.js";
import { GatewaySubagentRuntimeBundle } from "../../src/cli/GatewaySubagentRuntimeBundle.js";
import type { ProjectSessionHandle } from "../../src/cli/ProjectSessionFactory.js";
import type { A2AHostSelection, A2AHostSelectionFactory } from "../../src/cli/SessionA2AOperation.js";
import type { FirstSendRequest, RemoteTarget, TaskState } from "../../src/adapters/a2a/A2AClientAdapter.js";
import type { A2AObservationSource, A2ATerminalConsumer } from "../../src/session/events/A2AObservation.js";
import { createAgentProjectSessionStorage, type AgentProjectSessionStorage } from "../../src/session/storage/ProjectSessionStorage.js";
import { getPilotProjectChatDir } from "../../src/pilot/index.js";
import { createTelemetryCollector } from "../../src/telemetry/index.js";

async function fixture(t: TestContext, options: { configured?: boolean; invalidBinding?: boolean; noncanonicalUrls?: boolean; operations?: A2AHostSelection["operations"] } = {}) {
  const root = await mkdtemp(join(tmpdir(), "e-host-a2a-"));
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
  const requests: { method: string; params: unknown; authorization?: string; url?: string }[] = [];
  const cardRequests: string[] = [];
  let cardEndpoint = "";
  let state: TaskState = "TASK_STATE_WORKING";
  const server = createServer(async (req, res) => {
    if (req.method === "GET" && req.url === "/card") {
      cardRequests.push(req.url);
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify({ name: "peer", description: "controlled peer", version: "1", capabilities: {}, skills: [],
        defaultInputModes: ["text/plain"], defaultOutputModes: ["text/plain"],
        supportedInterfaces: [{ url: cardEndpoint, protocolBinding: "JSONRPC", protocolVersion: "1.0" }] }));
      return;
    }
    let text = "";
    for await (const chunk of req) text += chunk;
    const body = JSON.parse(text);
    requests.push({ method: body.method, params: body.params, authorization: req.headers.authorization, url: req.url });
    const task = { id: "task", contextId: "context", status: { state: body.method === "CancelTask" ? "TASK_STATE_CANCELED" : state } };
    res.writeHead(200, { "content-type": "application/json" });
    res.end(JSON.stringify({ jsonrpc: "2.0", id: body.id, result: body.method === "SendMessage" ? { task } : task }));
  });
  await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
  const address = server.address(); assert.ok(address && typeof address !== "string");
  cardEndpoint = `http://127.0.0.1:${address.port}/rpc`;
  const selection = { bindingId: options.invalidBinding ? " " : "trusted-peer", endpoint: `http://127.0.0.1:${address.port}/${options.noncanonicalUrls ? "unused/../" : ""}rpc`,
    cardUrl: `http://127.0.0.1:${address.port}/card`, protocolVersion: "1.0" as const, protocolBinding: "JSONRPC" as const,
    credentials: { kind: "headers" as const, headers: { authorization: "Bearer test-only" } },
    operations: options.operations ?? ["send", "query", "cancel", "followup"] as A2AHostSelection["operations"] };
  const selections: Parameters<A2AHostSelectionFactory>[0][] = [];
  const storage = new Map<string, AgentProjectSessionStorage>();
  const handles: ProjectSessionHandle[] = [];
  const subagents = new GatewaySubagentRuntimeBundle();
  const telemetry = createTelemetryCollector({ enabled: false, pilotHome: root, env: {} });
  const registry = new ProjectRuntimeRegistry({ fallbackProjectRoot: root, pilotHome: root, env: { PILOT_HOME: root },
    permissionMode: "bypassPermissions", permissionTimeoutMs: 1000, elicitationTimeoutMs: 1000, now: () => new Date(),
    telemetry, sessionCatalog: { list: async () => [] }, continuations: subagents.continuations,
    buildBrowserUseArgs: args => args, builtinPlugins: [],
    a2aHostSelection: options.configured === false ? undefined : input => { selections.push(input); return selection; },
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
  const open = async (sessionKey = "session") => {
    const handle = await registry.createSession({ sessionKey, projectKey: join(root, "."), channelKey: "test" });
    handles.push(handle); return handle;
  };
  const consumer = (sessionId = "session"): A2ATerminalConsumer => ({ kind: "one-shot-subagent", sessionId,
    turnId: "parent-turn", subagentId: "child", subagentSessionId: "child-session", definitionId: "explore" });
  const call = (operationId: string, sessionId = "session") => ({ projectKey: root, sessionId, turnId: "call-turn", operationId });
  const request = (messageId = "first"): FirstSendRequest => ({ message: { messageId, role: "ROLE_USER", parts: [{ text: "hello" }] },
    configuration: { acceptedOutputModes: ["text/plain"], historyLength: 0, returnImmediately: true } });
  const operation = (operationId: string, sessionId = "session") => ({ call: call(operationId, sessionId), consumer: consumer(sessionId),
    operationDeadline: new Date(Date.now() + 5000).toISOString() });
  const entries = async (sessionId = "session") => (await storage.get(sessionId)!.restore()).entries;
  return { root, registry, selection, selections, requests, cardRequests, storage, open, consumer, request, operation, entries,
    setState(value: TaskState) { state = value; } };
}

function sourceOf(persistence: { kind: string; source?: A2AObservationSource }): A2AObservationSource {
  assert.equal(persistence.kind, "confirmed");
  assert.ok(persistence.source); return persistence.source;
}

test("actual Registry selection reaches Factory handle with immutable generation and credentials", async t => {
  const f = await fixture(t, { noncanonicalUrls: true }); const runtime = f.registry.resolve(f.root);
  assert.equal(f.selections.length, 1);
  assert.equal(f.selections[0].projectRoot, f.root);
  assert.equal(f.selections[0].generationId, runtime.generationId);
  assert.equal(f.selections[0].generation, runtime.a2a?.generation);
  assert.ok(Number.isSafeInteger(runtime.a2a?.generation));
  assert.ok(Object.isFrozen(runtime.a2a?.selection.credentials));
  f.selection.endpoint = "http://127.0.0.1:1/changed";
  f.selection.credentials.headers.authorization = "changed";
  f.selection.operations = [];
  const handle = await f.open(); assert.ok(handle.a2a);
  assert.deepEqual(f.cardRequests, ["/card"]);
  assert.equal(Object.getOwnPropertyDescriptor(handle, "a2a")?.writable, false);
  const sent = await handle.a2a.execute({ ...f.operation("send"), action: "send", request: f.request() });
  assert.equal(sent.action, "send"); assert.equal(sent.remote.result.kind, "nonterminal"); assert.equal(sent.finite.kind, "waiting");
  assert.equal(f.requests.length, 1); assert.equal(f.requests[0].authorization, "Bearer test-only"); assert.equal(f.requests[0].url, "/rpc");
  const facts = JSON.stringify(await f.entries());
  assert.equal(facts.includes("Bearer test-only"), false); assert.equal(facts.includes('"credentials"'), false);
  assert.equal(facts.includes('"operations"'), false);
  if (sent.action === "send") assert.equal(sent.remote.observation.binding.bindingId, JSON.stringify(["trusted-peer", runtime.generationId]));
});

test("send query followup cancel use original facts and recover consumes the terminal once without HTTP", async t => {
  const f = await fixture(t); const handle = await f.open(); assert.ok(handle.a2a);
  const sent = await handle.a2a.execute({ ...f.operation("send"), action: "send", request: f.request() });
  assert.equal(sent.action, "send"); if (sent.action !== "send") return;
  const current = sent.remote.observation.current; assert.equal(current.kind, "task"); if (current.kind !== "task") return;
  const target: RemoteTarget = { originSend: sent.remote.observation.originSend, binding: sent.remote.observation.binding, remote: current.remote };
  const query = await handle.a2a.execute({ ...f.operation("query"), action: "query", target });
  assert.equal(query.action, "query"); if (query.action !== "query") return;
  const querySource = sourceOf(query.finite.observationPersistence); assert.equal(querySource.action, "query");
  const targetSource = { kind: "query" as const, admission: querySource.admission, observation: querySource.observation };
  const followup = await handle.a2a.execute({ ...f.operation("followup"), action: "followup", target, targetSource,
    previousConfirmation: query.remote.observation.lastConfirmation,
    request: { ...f.request("additional"), message: { ...f.request("additional").message, ...target.remote } } });
  assert.equal(followup.action, "followup"); assert.equal(followup.remote.result.kind, "nonterminal"); assert.equal(followup.finite.kind, "waiting");
  const canceled = await handle.a2a.execute({ ...f.operation("cancel"), action: "cancel", target, targetSource,
    previousConfirmation: query.remote.observation.lastConfirmation });
  assert.equal(canceled.action, "cancel"); assert.equal(canceled.remote.result.kind, "canceled"); assert.equal(canceled.finite.kind, "terminal");
  const source = sourceOf(canceled.finite.observationPersistence);
  await handle.dispose();
  const cold = await f.open(); assert.ok(cold.a2a);
  const recovered = await cold.a2a.recover({ consumer: f.consumer(), source, localRelease: canceled.remote.localRelease });
  assert.equal(recovered.kind, "terminal"); if (recovered.kind === "terminal") assert.equal(recovered.consumption.kind, "already_consumed");
  const unknown = await cold.a2a.recover({ consumer: f.consumer(), source, localRelease: { kind: "unknown", cause: "no trusted release evidence" } });
  assert.equal(unknown.kind, "unknown"); if (unknown.kind === "unknown") assert.equal(unknown.reason, "local_release_unknown");
  assert.deepEqual(f.requests.map(value => value.method), ["SendMessage", "GetTask", "SendMessage", "CancelTask"]);
  assert.equal((await f.entries()).filter(entry => entry.type === "a2a_terminal_consumed").length, 1);
});

test("query admission failure blocks HTTP and append uncertainty preserves the original remote terminal", async t => {
  const f = await fixture(t); const handle = await f.open(); assert.ok(handle.a2a);
  const sent = await handle.a2a.execute({ ...f.operation("send"), action: "send", request: f.request() });
  assert.equal(sent.action, "send"); if (sent.action !== "send" || sent.remote.observation.current.kind !== "task") return;
  const target: RemoteTarget = { originSend: sent.remote.call, binding: sent.remote.observation.binding, remote: sent.remote.observation.current.remote };
  const writer = f.storage.get("session")!.transcript; const original = writer.recordSessionEvent.bind(writer);
  writer.recordSessionEvent = async (...args) => { await original(...args); throw new Error("admission acknowledgement lost"); };
  await assert.rejects(handle.a2a.execute({ ...f.operation("query-admission"), action: "query", target }));
  assert.equal(f.requests.length, 1);
  writer.recordSessionEvent = async (...args) => { await original(...args); if (args[2].type === "a2a_call_observed") throw new Error("observation acknowledgement lost"); };
  f.setState("TASK_STATE_COMPLETED");
  const queried = await handle.a2a.execute({ ...f.operation("query-observation"), action: "query", target });
  writer.recordSessionEvent = original;
  assert.equal(queried.action, "query"); assert.equal(queried.remote.result.kind, "terminal"); assert.equal(queried.finite.kind, "unknown");
  if (queried.finite.kind === "unknown") assert.equal(queried.finite.reason, "observation_unconfirmed");
  assert.equal(f.requests.length, 2); assert.equal((await f.entries()).filter(entry => entry.type === "a2a_terminal_consumed").length, 0);
});

test("session and generation binding prevent reuse of an old target", async t => {
  const f = await fixture(t); const first = await f.open(); assert.ok(first.a2a);
  const sent = await first.a2a.execute({ ...f.operation("send"), action: "send", request: f.request() });
  if (sent.action !== "send" || sent.remote.observation.current.kind !== "task") throw new Error("Expected send task");
  const target: RemoteTarget = { originSend: sent.remote.call, binding: sent.remote.observation.binding, remote: sent.remote.observation.current.remote };
  const second = await f.open("other-session"); assert.ok(second.a2a);
  await assert.rejects(second.a2a.execute({ ...f.operation("isolated", "other-session"), action: "query", target }));
  assert.equal(f.requests.length, 1);
  await first.dispose(); await second.dispose();
  const before = f.registry.resolve(f.root).a2a!;
  f.registry.invalidate(f.root);
  const after = f.registry.resolve(f.root).a2a!;
  assert.ok(after.generation > before.generation); assert.notEqual(after.generationId, before.generationId);
  const next = await f.open(); assert.ok(next.a2a);
  const old = await next.a2a.execute({ ...f.operation("old-generation"), action: "query", target });
  assert.equal(old.remote.result.kind, "unknown"); assert.equal(f.requests.length, 1);
});

test("unconfigured sessions have no host port and invalid trusted binding fails before IO", async t => {
  const absent = await fixture(t, { configured: false });
  assert.equal((await absent.open()).a2a, undefined); assert.equal(absent.requests.length, 0);
  const invalid = await fixture(t, { invalidBinding: true });
  assert.throws(() => invalid.registry.resolve(invalid.root), /binding ID/); assert.equal(invalid.requests.length, 0);
});

test("trusted action allowlist rejects an unselected action before network and persistence", async t => {
  const f = await fixture(t, { operations: ["query"] }); const handle = await f.open(); assert.ok(handle.a2a);
  const before = await f.entries();
  assert.throws(() => handle.a2a!.execute({ ...f.operation("denied-send"), action: "send", request: f.request() }), /fixed host scope/);
  assert.equal(f.requests.length, 0); assert.deepEqual(await f.entries(), before);
});

test("INPUT and AUTH remain waiting until explicit queries consume one terminal across new refs", async t => {
  const f = await fixture(t); const handle = await f.open(); assert.ok(handle.a2a);
  f.setState("TASK_STATE_INPUT_REQUIRED");
  const sent = await handle.a2a.execute({ ...f.operation("send-input"), action: "send", request: f.request() });
  if (sent.action !== "send" || sent.remote.observation.current.kind !== "task") throw new Error("Expected send task");
  assert.equal(sent.finite.kind, "waiting");
  const target: RemoteTarget = { originSend: sent.remote.call, binding: sent.remote.observation.binding, remote: sent.remote.observation.current.remote };
  f.setState("TASK_STATE_AUTH_REQUIRED");
  const waiting = await handle.a2a.execute({ ...f.operation("query-auth"), action: "query", target });
  assert.equal(waiting.finite.kind, "waiting");
  assert.equal((await f.entries()).filter(entry => entry.type === "a2a_terminal_consumed").length, 0);
  f.setState("TASK_STATE_COMPLETED");
  const terminal = await handle.a2a.execute({ ...f.operation("query-terminal"), action: "query", target });
  const duplicate = await handle.a2a.execute({ ...f.operation("query-new-refs"), action: "query", target });
  assert.equal(terminal.finite.kind, "terminal"); assert.equal(duplicate.finite.kind, "terminal");
  if (terminal.finite.kind === "terminal") assert.equal(terminal.finite.consumption.kind, "consumed");
  if (duplicate.finite.kind === "terminal") assert.equal(duplicate.finite.consumption.kind, "already_consumed");
  const entries = await f.entries();
  assert.equal(entries.filter(entry => entry.type === "a2a_terminal_consumed").length, 1);
  assert.equal(entries.filter(entry => entry.type === "subagent_completed").length, 0);
  assert.deepEqual(f.requests.map(value => value.method), ["SendMessage", "GetTask", "GetTask", "GetTask"]);
});
