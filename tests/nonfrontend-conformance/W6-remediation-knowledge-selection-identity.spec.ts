import assert from "node:assert/strict";
import { createServer } from "node:http";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import test from "node:test";
import { stringify } from "yaml";
import { createLocalGateway } from "../../src/cli/createLocalGateway.js";
import { DEFAULT_MODEL_CAPABILITIES } from "../../src/model/protocol/capabilities.js";

const model = {
  async *stream(request: any) {
    yield { type: "request_started", provider: request.provider, model: request.model };
    yield { type: "message_start", role: "assistant" };
    const hasToolResult = request.messages?.some((message: any) => message.content?.some((block: any) => block.type === "tool_result"));
    if (request.tools?.some((tool: any) => tool.name === "knowledge_query") && !hasToolResult
      && request.metadata?.purpose !== "session_title_generation") {
      const toolCall = { id: "knowledge-selection-query", name: "knowledge_query", input: { query: "selection identity" } };
      yield { type: "tool_call_start", id: toolCall.id, name: toolCall.name };
      yield { type: "tool_call_end", toolCall };
      yield { type: "message_end", finishReason: "tool_call" };
      return;
    }
    yield { type: "text_delta", text: request.metadata?.purpose === "session_title_generation" ? '{"title":"Selection identity"}' : "selection identity observed" };
    yield { type: "message_end", finishReason: "stop" };
  },
  async complete() { return { role: "assistant", content: [], finishReason: "stop" }; },
  getCapabilities() { return { ...DEFAULT_MODEL_CAPABILITIES, supportsToolUse: true, maxContextTokens: 128000, maxOutputTokens: 8192 }; },
  getMultimodal() { return { input: ["text"] }; },
  getProviderProtocol() { return "openai"; },
  getProviderBaseUrl() { return "http://127.0.0.1:1"; },
};

function knowledgeBinding(endpoint: string) {
  return {
    enabled: true,
    implementationId: "knowledge-core",
    contract: "knowledge-core/v1",
    transport: "rest-http-v1",
    endpoint,
    methods: ["query"],
    agentMethods: ["query"],
    pilotDeckUserId: "owned-test-user",
  };
}

function modelConfig() {
  return { protocol: "openai", url: "http://127.0.0.1:1", apiKey: "test-only", models: { test: {} } };
}

test("W6 Knowledge session caller retains exact selected record through projection and query", async () => {
  assert.ok(process.env.W6_ARTIFACT_ROOT);
  const root = await mkdtemp(join(process.env.W6_ARTIFACT_ROOT, "knowledge-selection-identity-session-"));
  let queryCalls = 0;
  const server = createServer(async (req, res) => {
    res.setHeader("content-type", "application/json");
    if (req.url === "/api/km/config") {
      res.end(JSON.stringify({ api_protocol: "knowledge-core/v1", modules: {}, operations: {
        query: { method: "POST", path: "/api/km/v1/query" },
      } }));
      return;
    }
    if (req.url === "/api/km/v1/query") {
      queryCalls++;
      for await (const _chunk of req) { /* consume the original query body */ }
      res.end(JSON.stringify({ hits: [{ id: "selection-proof" }] }));
      return;
    }
    res.statusCode = 404; res.end(JSON.stringify({ error: "unexpected route" }));
  });
  await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
  const endpoint = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
  const observed: readonly any[][] = [];
  const config = { schemaVersion: 1, agent: { model: "test/test" }, router: { enabled: false },
    model: { providers: { test: modelConfig() } }, modules: { knowledge: knowledgeBinding(endpoint), skills: { enabled: false } } };
  await writeFile(join(root, "pilotdeck.yaml"), stringify(config));
  const selected: any[] = [];
  const local = createLocalGateway({ projectRoot: root, pilotHome: root, fallbackProjectRoot: root,
    env: { PILOT_HOME: root, PILOTDECK_TELEMETRY_ENABLED: "0" }, permissionMode: "bypassPermissions",
    __testModelFactory: () => model as any,
    __testObserveModuleAssemblyRecords: records => (observed as any).push(records),
    __testObserveSelectedModuleAssemblyRecord: record => selected.push(record),
  });
  try {
    const events: any[] = [];
    for await (const event of local.gateway.submitTurn({ sessionKey: "knowledge-selection-session", projectKey: root,
      workspaceCwd: root, channelKey: "test", message: "Use the selected Knowledge query once." })) events.push(event);
    assert.equal(queryCalls, 1, JSON.stringify(events));
    assert.equal(observed.length, 2, "session owner retains initial selection and extended native inventory");
    const inventory = observed.at(-1)!;
    assert.equal(Object.isFrozen(inventory), true);
    const knowledge = inventory.find(record => record.moduleId === "knowledge");
    assert.ok(knowledge, JSON.stringify(inventory));
    assert.deepEqual(knowledge.scope, { kind: "session", id: "knowledge-selection-session" });
    assert.equal(selected.length, 1);
    assert.equal(selected[0], knowledge, "run-dispatch inventory retains the original tools.selection.record object");
    assert.equal(inventory.find(record => record === selected[0]), selected[0], "inventory retains the exact selected record object");
    assert.equal(inventory.filter(record => record.moduleId === "knowledge").length, 1);
    const planTodo = inventory.find(record => record.moduleId === "PlanTodoPort");
    assert.equal(planTodo.scope.id, "knowledge-selection-session");
    assert.equal(planTodo.implementationId, "NativePlanTodoRuntime");
    assert.ok(planTodo.requires.every((dependency: any) => inventory.some(record => record.instanceId === dependency.providerId)));
    assert.ok(events.some(event => event.type === "tool_call_finished" && event.toolName === "knowledge_query" && event.ok));
    console.log(JSON.stringify({ sessionScope: knowledge.scope, queryCalls, inventoryRecords: inventory.length,
      sameRecordObject: selected[0] === knowledge,
      limit: "actual Gateway session owner inventory; local Knowledge query; no remote/provider acceptance" }));
  } finally {
    await local.dispose(); server.closeAllConnections();
    await new Promise<void>(resolve => server.close(() => resolve()));
    await rm(root, { recursive: true, force: true });
  }
});

test("W6 SOP preflight retains operation-scoped Knowledge record before run dispatch", async () => {
  assert.ok(process.env.W6_ARTIFACT_ROOT);
  const root = await mkdtemp(join(process.env.W6_ARTIFACT_ROOT, "knowledge-selection-identity-sop-"));
  const sopRequests: string[] = [];
  let knowledgeWrites = 0;
  let selected: any;
  let runDispatchRetainedSelection = false;
  let local: ReturnType<typeof createLocalGateway> | undefined;
  const sop = createServer(async (req, res) => {
    sopRequests.push(req.url ?? "");
    res.setHeader("content-type", "application/json");
    if (req.url === "/healthz") { res.end(JSON.stringify({ contract: "sop.lifecycle/v4", maxConcurrency: 1 })); return; }
    if (req.url === "/v4/ready") { res.end(JSON.stringify({ status: "ready" })); return; }
    if (req.url === "/v4/worker/claim") { res.end(JSON.stringify({ calls: [] })); return; }
    if (req.url === "/v4/preflight") {
      res.end(JSON.stringify({ definitions: [{ nodes: [{ type: "task", tools: ["knowledge_query"] }] }] })); return;
    }
    if (req.url === "/v4/runs") {
      runDispatchRetainedSelection = Boolean(local && selected
        && local.moduleAssemblyRecords.some(record => record === selected));
      res.end(JSON.stringify({ runId: "a".repeat(32) })); return;
    }
    res.end(JSON.stringify({ status: "completed", items: [] }));
  });
  const knowledge = createServer(async (req, res) => {
    res.setHeader("content-type", "application/json");
    if (req.url === "/api/km/config") {
      res.end(JSON.stringify({ api_protocol: "knowledge-core/v1", modules: {}, operations: {
        query: { method: "POST", path: "/api/km/v1/query" },
      } })); return;
    }
    knowledgeWrites++;
    for await (const _chunk of req) { /* no business call is expected during SOP preflight */ }
    res.end(JSON.stringify({ hits: [] }));
  });
  await new Promise<void>(resolve => sop.listen(0, "127.0.0.1", resolve));
  await new Promise<void>(resolve => knowledge.listen(0, "127.0.0.1", resolve));
  const sopEndpoint = `http://127.0.0.1:${(sop.address() as { port: number }).port}`;
  const knowledgeEndpoint = `http://127.0.0.1:${(knowledge.address() as { port: number }).port}`;
  const config = { schemaVersion: 1, agent: { model: "test/test" }, router: { enabled: false },
    model: { providers: { test: modelConfig() } }, modules: {
      knowledge: knowledgeBinding(knowledgeEndpoint),
      sop: { enabled: true, implementationId: "portable-sop", contract: "sop.lifecycle/v4", transport: "sop-http-v4",
        endpoint: sopEndpoint, credentialEnv: "W6_SOP_SELECTION_TOKEN" },
      skills: { enabled: false },
    } };
  await writeFile(join(root, "pilotdeck.yaml"), stringify(config));
  local = createLocalGateway({ projectRoot: root, pilotHome: root, fallbackProjectRoot: root,
    env: { PILOT_HOME: root, W6_SOP_SELECTION_TOKEN: "selection-token", PILOTDECK_TELEMETRY_ENABLED: "0" },
    permissionMode: "bypassPermissions", __testModelFactory: () => model as any,
    __testObserveSelectedModuleAssemblyRecord: record => { selected = record; },
  });
  try {
    await local.ready;
    const result = await local.gateway.sopExecution!({ projectKey: root, operation: "run_sop", input: {
      requestId: "selection-sop-request", sopId: "selection-sop", version: "1", input: {},
    } });
    assert.equal(result.runId, "a".repeat(32));
    assert.equal(runDispatchRetainedSelection, true, "the actual /v4/runs dispatch sees the original selected record in owner inventory");
    const knowledgeRecord = local.moduleAssemblyRecords.find(record => record.moduleId === "knowledge"
      && record.scope.kind === "operation" && record.scope.id === `sop-preflight:${root}`);
    assert.ok(knowledgeRecord, JSON.stringify(local.moduleAssemblyRecords));
    assert.equal(local.moduleAssemblyRecords.find(record => record === knowledgeRecord), knowledgeRecord);
    assert.ok(sopRequests.indexOf("/v4/preflight") >= 0);
    assert.ok(sopRequests.indexOf("/v4/runs") > sopRequests.indexOf("/v4/preflight"), JSON.stringify(sopRequests));
    assert.equal(knowledgeWrites, 0);
    console.log(JSON.stringify({ preflightScope: knowledgeRecord.scope, sopRequests, knowledgeWrites,
      sameRecordObject: local.moduleAssemblyRecords.find(record => record === knowledgeRecord) === knowledgeRecord,
      limit: "actual Gateway SOP preflight owner inventory; local HTTP fixtures; no Knowledge business write" }));
  } finally {
    await local.dispose(); sop.closeAllConnections(); knowledge.closeAllConnections();
    await new Promise<void>(resolve => sop.close(() => resolve()));
    await new Promise<void>(resolve => knowledge.close(() => resolve()));
    await rm(root, { recursive: true, force: true });
  }
});

test("W6 Knowledge observer failure disposes an unpublished session tool registry", async () => {
  assert.ok(process.env.W6_ARTIFACT_ROOT);
  const root = await mkdtemp(join(process.env.W6_ARTIFACT_ROOT, "knowledge-selection-identity-rollback-"));
  const server = createServer(async (req, res) => {
    res.setHeader("content-type", "application/json");
    if (req.url === "/api/km/config") {
      res.end(JSON.stringify({ api_protocol: "knowledge-core/v1", modules: {}, operations: {
        query: { method: "POST", path: "/api/km/v1/query" },
      } }));
      return;
    }
    for await (const _chunk of req) { /* consume the original query body */ }
    res.end(JSON.stringify({ hits: [] }));
  });
  await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
  const endpoint = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
  await writeFile(join(root, "pilotdeck.yaml"), stringify({ schemaVersion: 1, agent: { model: "test/test" }, router: { enabled: false },
    model: { providers: { test: modelConfig() } }, modules: { knowledge: knowledgeBinding(endpoint), skills: { enabled: false } } }));
  let disposed = 0;
  const local = createLocalGateway({ projectRoot: root, pilotHome: root, fallbackProjectRoot: root,
    env: { PILOT_HOME: root, PILOTDECK_TELEMETRY_ENABLED: "0" }, permissionMode: "bypassPermissions",
    __testModelFactory: () => model as any,
    __testObserveModuleAssemblyRecords: () => { throw new Error("selection observer failed"); },
    __testOnSessionToolRegistryDispose: () => { disposed++; },
  });
  try {
    const events: any[] = [];
    for await (const event of local.gateway.submitTurn({ sessionKey: "knowledge-selection-rollback", projectKey: root,
      workspaceCwd: root, channelKey: "test", message: "trigger observer rollback" })) events.push(event);
    assert.equal(disposed, 1, JSON.stringify(events));
    console.log(JSON.stringify({ observerError: true, unpublishedSessionRegistryDisposed: disposed === 1,
      limit: "test-only observer failure after assembly, no published session" }));
  } finally {
    await local.dispose(); server.closeAllConnections();
    await new Promise<void>(resolve => server.close(() => resolve()));
    await rm(root, { recursive: true, force: true });
  }
});
