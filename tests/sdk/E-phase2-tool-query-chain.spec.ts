import assert from "node:assert/strict";
import { once } from "node:events";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { WebSocketServer } from "ws";
import { createLocalGateway } from "../../src/cli/createLocalGateway.js";
import { GatewayWsConnection } from "../../src/gateway/server/GatewayWsConnection.js";
import type { ModelRuntime } from "../../src/model/ModelRuntime.js";
import type { CanonicalModelEvent, CanonicalModelRequest, CanonicalModelResponse } from "../../src/model/protocol/canonical.js";
import { DEFAULT_MODEL_CAPABILITIES } from "../../src/model/protocol/capabilities.js";
import type { SessionExecutionProvider } from "../../src/sandbox/SessionExecutionProvider.js";
import { createExecutionWorldBundleWithOwner, createNodeExecutionWorldBundle } from "../../src/tool/execution-world/ExecutionWorldBundle.js";
import { createPilotDeckClient, experimentalEntities, type PilotDeckMessage } from "../../packages/sdk/src/index.js";
import { GatewayTransport } from "../../packages/sdk/src/transport.js";
import { createProjectId } from "../../src/pilot/paths.js";

const cases = [
  { scenario: 2, name: "read-only", tool: "read_file", input: { file_path: "input.txt" }, decision: "allow" },
  { scenario: 3, name: "write-allow", tool: "write_file", input: { file_path: "output.txt", content: "E fixed output\n" }, decision: "allow" },
  { scenario: 4, name: "write-deny", tool: "write_file", input: { file_path: "output.txt", content: "E fixed output\n" }, decision: "deny" },
] as const;

const config = `schemaVersion: 1
agent: { model: test/test, maxContextTokens: 32768, maxOutputTokens: 4096 }
router:
  enabled: true
  tokenSaver: { enabled: false }
  stats: { enabled: true }
extension:
  builtinPluginsEnabled: { funasr: false }
model:
  providers:
    test:
      protocol: openai
      url: http://127.0.0.1:1
      apiKey: local-fixture-only
      models:
        test:
          capabilities: { supportsToolUse: true, maxContextTokens: 32768, maxOutputTokens: 4096 }
`;

class LocalToolModel implements ModelRuntime {
  readonly requests: CanonicalModelRequest[] = [];
  totalStreams = 0;
  constructor(private readonly selected: typeof cases[number]) {}
  async *stream(request: CanonicalModelRequest): AsyncIterable<CanonicalModelEvent> {
    this.totalStreams++;
    yield { type: "request_started", provider: "test", model: "test" };
    yield { type: "message_start", role: "assistant" };
    if (!request.tools?.some(tool => tool.name === this.selected.tool)) {
      yield { type: "text_delta", text: '{"title":"Fixed local SDK chain"}' };
      yield { type: "message_end", finishReason: "stop" };
      return;
    }
    this.requests.push(structuredClone(request));
    if (this.requests.length === 1) {
      const toolCall = { id: "fixed-tool-call", name: this.selected.tool, input: this.selected.input };
      yield { type: "tool_call_start", id: toolCall.id, name: toolCall.name };
      yield { type: "tool_call_end", toolCall };
      yield { type: "message_end", finishReason: "tool_call" };
    } else {
      yield { type: "text_delta", text: "Local fixture settled." };
      yield { type: "message_end", finishReason: "stop" };
    }
  }
  async complete(): Promise<CanonicalModelResponse> {
    return { role: "assistant", content: [{ type: "text", text: "Local fixture title" }], finishReason: "stop" };
  }
  getCapabilities() { return DEFAULT_MODEL_CAPABILITIES; }
  getMultimodal() { return { input: ["text" as const] }; }
  getProviderProtocol() { return "openai" as const; }
  getProviderBaseUrl() { return undefined; }
}

for (const selected of cases) test(`SDK scenario ${selected.scenario}+8 ${selected.name}: WS to original tool/permission, persistence and entity queries`,
  { timeout: 45_000 }, async t => {
  const root = await mkdtemp(join(tmpdir(), `E-sdk-${selected.name}-`));
  const pilotHome = join(root, "pilot-home");
  await mkdir(pilotHome);
  const registration = join(pilotHome, "projects", createProjectId(root));
  await mkdir(registration, { recursive: true });
  await writeFile(join(registration, ".cwd"), root);
  const model = new LocalToolModel(selected);
  const effects = { creates: 0, reads: 0, writes: 0, stops: 0, disposals: 0 };
  let workspace = "";
  const provider: SessionExecutionProvider = {
    id: "E-node-world-fixture", contractVersion: 1,
    async probe() { return { ready: true, providerId: this.id }; },
    async createSession(binding) {
      effects.creates++;
      workspace = binding.storage.workspace;
      await mkdir(workspace, { recursive: true });
      await writeFile(join(workspace, "input.txt"), "E fixed input\n");
      const native = createNodeExecutionWorldBundle({ projectRoot: workspace, sandboxMode: "danger-full-access" });
      const world = createExecutionWorldBundleWithOwner({ ...native, fs: { ...native.fs,
        async readFile(...args) {
          if (args[0].endsWith("input.txt")) effects.reads++;
          return native.fs.readFile(...args);
        },
        async readFileInRange(...args) {
          if (args[0].endsWith("input.txt")) effects.reads++;
          return native.fs.readFileInRange(...args);
        },
        async writeText(...args) { effects.writes++; return native.fs.writeText(...args); },
      } }, () => native.dispose());
      return { sandboxKey: binding.sandboxKey, generation: binding.generation, guestCwd: "/workspace",
        hostWorkspaceRoot: workspace, world,
        async stop() { effects.stops++; await world.dispose(); },
        async dispose() { effects.disposals++; await world.dispose(); },
      };
    },
    async dispose() {},
  };
  const isolatedConfig = config.replace("stats: { enabled: true }", `stats: { enabled: true, filePath: ${JSON.stringify(join(root, "router", "stats.json"))} }`);
  await writeFile(join(root, "pilotdeck.yaml"), isolatedConfig);
  await writeFile(join(pilotHome, "pilotdeck.yaml"), isolatedConfig);
  const local = createLocalGateway({ projectRoot: root, pilotHome, fallbackProjectRoot: root,
    permissionTimeoutMs: 10_000, permissionMode: "default", sessionExecutionProvider: provider,
    sessionExecutionStorageRoot: join(root, "execution"), __testModelFactory: () => model,
    env: { ...process.env, PILOTDECK_TELEMETRY_DISABLED: "1" },
  });
  const server = new WebSocketServer({ host: "127.0.0.1", port: 0 });
  server.on("connection", socket => new GatewayWsConnection({
    onMessage: handler => socket.on("message", data => handler(data.toString())),
    onClose: handler => socket.on("close", handler), sendText: message => socket.send(message),
    close: (code, reason) => socket.close(code, reason),
  }, { token: "local-fixture", serverVersion: "local-source", gateway: local.gateway }));
  await once(server, "listening");
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  const url = `ws://127.0.0.1:${address.port}`;
  const client = createPilotDeckClient({ gatewayUrl: url, authToken: "local-fixture", projectKey: root, cwd: root });
  const entityTransport = new GatewayTransport({ url, token: "local-fixture" });
  t.after(async () => {
    await client.close(); entityTransport.close();
    for (const socket of server.clients) socket.terminate();
    await new Promise<void>(done => server.close(() => done()));
    await local.dispose(); await rm(root, { recursive: true, force: true });
  });
  const session = await client.sessions.create({ projectKey: root });
  const permissions: unknown[] = [];
  const query = client.query("Execute the fixed tool exactly once and report its result.", {
    sessionId: session.id, permissionMode: "default", tools: [selected.tool], maxTurns: 3,
    canUseTool: (name, input, context) => {
      permissions.push({ name, input, requestId: context.requestId, sessionId: context.sessionId, runId: context.runId });
      assert.equal(name, selected.tool);
      assert.equal(effects.writes, 0);
      assert.equal(existsSync(join(workspace, "output.txt")), false);
      return { behavior: selected.decision, message: "fixed local decision" };
    },
    hooks: { PreModelRequest: [{ hooks: [input => {
      assert.equal(input.cwd, workspace);
      return {};
    }] }] },
  });
  const events: PilotDeckMessage[] = [];
  for await (const event of query) events.push(event);
  const result = await query.result();
  const toolFinished = events.filter(event => event.type === "tool.completed" || event.type === "tool.failed");
  t.diagnostic(JSON.stringify({ case: selected.name, result, effects, permissions, toolFinished }));
  assert.equal(events.filter(event => event.type === "result").length, 1);
  assert.equal(events.filter(event => event.type === "tool.started").length, 1);
  assert.equal(toolFinished.length, 1);
  assert.equal(toolFinished[0].toolCallId, "fixed-tool-call");
  assert.equal(toolFinished[0].sessionId, session.id);
  assert.equal(toolFinished[0].runId, events.find(event => event.type === "result")!.runId);
  assert.equal(toolFinished[0].type, selected.decision === "deny" ? "tool.failed" : "tool.completed");
  assert.equal(permissions.length, selected.scenario === 2 ? 0 : 1);
  assert.equal(effects.creates, 1);
  assert.equal(effects.writes, selected.scenario === 3 ? 1 : 0);
  assert.equal(effects.reads, selected.scenario === 2 ? 1 : 0);
  assert.equal(model.requests.length, 2);
  const projectedToolResults = model.requests[1].messages.flatMap(message => message.content)
    .filter(block => block.type === "tool_result");
  assert.equal(projectedToolResults.length, 1);
  assert.equal(projectedToolResults[0].isError === true, selected.decision === "deny");
  if (selected.scenario === 2) assert.match(toolFinished[0].resultPreview as string, /E fixed input/);
  if (selected.decision === "deny") assert.equal(toolFinished[0].errorCode, "permission_denied");
  if (selected.scenario === 3) assert.equal(await readFile(join(workspace, "output.txt"), "utf8"), "E fixed output\n");
  else assert.equal(existsSync(join(workspace, "output.txt")), false);
  const messages = await client.sessions.messages(session.id, { projectKey: root });
  const usage = await query.usage();
  const modelUsage = await query.modelUsage();
  const entities = experimentalEntities(entityTransport);
  const sessionPage = await entities.query({ projectId: root, sessionId: session.id, entityType: "session.entry", limit: 1000 });
  const modelPage = await entities.query({ projectId: root, sessionId: session.id, entityType: "model.attempt", sourceId: "model.attempt" });
  const liveModelPage = await entities.query({ projectId: root, sessionId: session.id, entityType: "model.attempt",
    sourceId: "host.unit.invocation+model.attempt+model.stats.producer+model.stats.source+session.commit+session.execution" });
  const executionPage = await entities.query({ projectId: root, sessionId: session.id, entityType: "session.execution" });
  assert.ok(messages.length > 0);
  assert.equal(sessionPage.durability, "durable");
  assert.ok(sessionPage.records.some(record => record.data.entityChange.action === "tool_result"));
  assert.ok(sessionPage.records.every(record => record.correlation.sessionId === session.id.replaceAll(root, "[project]")));
  t.diagnostic(JSON.stringify({ modelUsage, usage, modelRecords: modelPage.records.length,
    executionRecords: executionPage.records.length, artifacts: messages.filter(message => message.kind === "file_artifacts") }));
  assert.ok(modelUsage.models.some(row => row.totalRequests === model.totalStreams));
  assert.equal(liveModelPage.records.length, model.totalStreams);
  assert.equal(liveModelPage.completeness, "incomplete");
  assert.ok(liveModelPage.reasons.includes("model_stats_not_invocation_history"));
  assert.ok(modelPage.reasons.includes("model_stats_not_invocation_history"));
  assert.ok(executionPage.records.length > 0);
  const beforeQueries = { ...effects };
  const again = await entities.query({ projectId: root, sessionId: session.id, entityType: "session.entry", limit: 1000 });
  assert.deepEqual(again.records, sessionPage.records);
  assert.deepEqual(effects, beforeQueries);
  assert.equal(model.requests.length, 2);
  const historyArtifacts = messages.filter(message => message.kind === "file_artifacts").flatMap(message => message.artifacts as unknown[] ?? []);
  const liveArtifacts = events.filter(event => event.type === "pilotdeck.file_artifacts").flatMap(event => event.artifacts as unknown[] ?? []);
  assert.deepEqual(historyArtifacts, liveArtifacts);
  assert.equal(historyArtifacts.length, selected.scenario === 3 ? 1 : 0);
  if (selected.scenario === 3) assert.equal((historyArtifacts[0] as { path: string }).path, "output.txt");
  await query.close();
  await client.sessions.close(session.id);
  assert.equal(effects.disposals, 1);
  const rawModelJournal = local.registry.resolve(root).router.stats.readEntityJournal?.().lines.flatMap(line => {
    if (!line) return [];
    const row = JSON.parse(line) as { sessionId?: string; projectPath?: string; role?: string;
      invocationId?: string; attemptId?: string };
    return row.sessionId === session.id ? [row] : [];
  });
  const artifactDir = process.env.PILOTDECK_E_SDK_CHAIN_ARTIFACT_DIR;
  if (artifactDir) {
    await mkdir(artifactDir, { recursive: true });
    await writeFile(join(artifactDir, `${selected.name}.json`), JSON.stringify({
      scenario: [selected.scenario, 8], model: "local in-process fixture, no remote provider",
      execution: "original Node execution world via fixture SessionExecutionProvider; no OS isolation claim",
      selected, session, effects, permissions, events, result, messages, usage, modelUsage,
      projectedToolResults, sessionPage, modelPage, liveModelPage, executionPage,
      rawModelJournal,
    }, null, 2));
  }
  assert.ok(modelPage.records.length > 0, JSON.stringify(modelPage));
  assert.equal(rawModelJournal?.length, model.totalStreams);
  assert.ok(rawModelJournal.every(row => row.projectPath === root));
  assert.ok(rawModelJournal.every(row => row.role === "main"));
  assert.equal(new Set(rawModelJournal.map(row => JSON.stringify([row.invocationId, row.attemptId]))).size, model.totalStreams);
});
