import assert from "node:assert/strict";
import test from "node:test";
import { mkdtemp, readFile, realpath, rm, writeFile } from "node:fs/promises";
import { execFile, spawn, type ChildProcess } from "node:child_process";
import { promisify } from "node:util";
import { join } from "node:path";
import { createLocalGateway } from "../../src/cli/createLocalGateway.js";
import { JsonlRuntimeTraceSink } from "../../src/agent/runtime/observation/TraceStore.js";
import { RuntimeObservation, type RuntimeRecord } from "../../src/agent/runtime/observation/RuntimeObservation.js";
import { resolveProjectStorageId } from "../../src/pilot/paths.js";
import { startGatewayServer } from "../../src/gateway/server/GatewayServer.js";
import { experimentalEntities } from "../../packages/sdk/src/entities.js";
import { GatewayTransport } from "../../packages/sdk/src/transport.js";
import { LspService } from "../../src/lsp/runtime/LspService.js";
import { createNodeStdioLspProvider } from "../../src/lsp/provider/NodeStdioLspProvider.js";
import { createNodeFsPort } from "../../src/tool/execution-world/NodeFsPort.js";

test("production trace resolver binds authorized actor workspace and invocation config across fresh Gateway SDK queries", async () => {
  const root = await mkdtemp(join(process.env.W6_ARTIFACT_ROOT!, "trace-resolver-"));
  await writeFile(join(root, "pilotdeck.yaml"), "schemaVersion: 1\nagent: { model: local/test }\nmodel:\n  providers:\n    local:\n      protocol: openai\n      url: http://127.0.0.1:1\n      apiKey: local-only\n      models: { test: {} }\n");
  const config = { root: join(root, "invocations") };
  const workspaceId = resolveProjectStorageId(root, root);
  const scope = { projectId: root, sessionId: "original-session", actorId: "authorized-actor" };
  const records: RuntimeRecord[] = [];
  const sink = new JsonlRuntimeTraceSink(config, { workspaceId, sessionId: scope.sessionId, turnId: "original-turn" });
  const observation = new RuntimeObservation({ ...scope, workspaceId, turnId: "original-turn", operationId: "original-operation" }, {
    emit(record) { records.push(record); sink.emit(record); }, flush: () => sink.flush(),
  });
  for (const id of ["first", "second"]) observation.record("mutation", "original.change", { entityChange: {
    entity: { type: "w6.trace", id, owner: "original-owner", scope: "session" }, action: "observe", phase: "confirmed" } });
  await sink.flush();
  const foreign = new RuntimeObservation({ ...scope, actorId: "foreign-actor", workspaceId, turnId: "original-turn" }, sink);
  foreign.record("mutation", "foreign.change", { entityChange: {
    entity: { type: "w6.trace", id: "foreign", owner: "original-owner", scope: "session" }, action: "observe", phase: "confirmed" } });
  await sink.flush();
  const before = await readFile(sink.path, "utf8");
  const options = { projectRoot: root, pilotHome: root,
    env: { PILOT_HOME: root, PILOTDECK_STORAGE_ROOT: config.root, PILOTDECK_TELEMETRY_ENABLED: "0" },
    entityQueryAuthorizer: async (query: any) => {
      assert.equal(query.projectId, scope.projectId);
      if (query.sessionId !== scope.sessionId) throw Object.assign(new Error("session denied"), { code: "ENTITY_SCOPE_DENIED" });
      return scope;
    } };
  let local: ReturnType<typeof createLocalGateway> | undefined;
  let server: Awaited<ReturnType<typeof startGatewayServer>> | undefined;
  let transport: GatewayTransport | undefined;
  const query = { projectId: root, sessionId: scope.sessionId, sourceId: "runtime-trace", entityType: "w6.trace",
    operationId: "original-operation", limit: 1 };
  try {
    local = createLocalGateway(options);
    server = await startGatewayServer({ gateway: local.gateway, port: 0, token: "w6-local" });
    transport = new GatewayTransport({ url: server.wsUrl, token: server.token });
    let entities = experimentalEntities(transport);
    const first = await entities.query(query);
    assert.equal(first.sourceId, "runtime-trace");
    assert.equal(first.durability, "durable");
    assert.equal(first.completeness, "incomplete");
    assert.ok(first.reasons.includes("runtime_entity_producer_coverage_unavailable"));
    assert.ok(first.reasons.includes("trace_entity_scope_mismatch"));
    assert.equal(first.records.length, 1);
    assert.equal(first.records[0].eventId, records[0].eventId);
    assert.equal(first.records[0].correlation.operationId, "original-operation");
    assert.ok(first.nextCursor);
    const second = await entities.query({ ...query, cursor: first.nextCursor });
    assert.equal(second.records[0].eventId, records[1].eventId);
    assert.equal(second.nextCursor, undefined);
    await assert.rejects(entities.query({ ...query, sessionId: "foreign-session" }), { code: "entity_scope_denied" });
    transport.close(); transport = undefined; await server.close(); server = undefined;
    await local.dispose(); local = undefined;
    local = createLocalGateway(options);
    server = await startGatewayServer({ gateway: local.gateway, port: 0, token: "w6-local" });
    transport = new GatewayTransport({ url: server.wsUrl, token: server.token });
    entities = experimentalEntities(transport);
    await assert.rejects(entities.query({ ...query, cursor: first.nextCursor }), { code: "entity_cursor_unavailable" });
    const fresh = await entities.query(query);
    assert.equal(fresh.records[0].eventId, records[0].eventId);
    assert.equal(fresh.completeness, "incomplete");
    assert.equal(await readFile(sink.path, "utf8"), before, "queries cannot append or replay original business effects");
  } finally {
    transport?.close(); await server?.close(); await local?.dispose(); await rm(root, { recursive: true, force: true });
  }
});

test("actual stdio LSP facts reach SDK through independent cold Gateway processes without redispatch", async () => {
  const root = await realpath(await mkdtemp(join(process.env.W6_ARTIFACT_ROOT!, "trace-cold-lsp-")));
  const config = { root: join(root, "invocations") };
  const scope = { projectId: root, sessionId: "original-session", actorId: "authorized-actor" };
  const workspaceId = resolveProjectStorageId(root, root);
  const original: RuntimeRecord[] = [];
  const children: ChildProcess[] = [];
  const sink = new JsonlRuntimeTraceSink(config, { workspaceId, sessionId: scope.sessionId, turnId: "original-turn" });
  const observation = new RuntimeObservation({ ...scope, workspaceId, turnId: "original-turn", operationId: "original-parent" },
    { emit(record) { original.push(record); sink.emit(record); } });
  const service = new LspService();
  let bound: ReturnType<typeof service.bindSession> | undefined;
  try {
    await writeFile(join(root, "pilotdeck.yaml"), "schemaVersion: 1\nagent: { model: local/test }\nmodel:\n  providers:\n    local:\n      protocol: openai\n      url: http://127.0.0.1:1\n      apiKey: local-only\n      models: { test: {} }\n");
    await writeFile(join(root, "source.ts"), "const value = 1;\n");
    const server = String.raw`
let buffer = Buffer.alloc(0);
process.stdin.on('data', chunk => {
  buffer = Buffer.concat([buffer, chunk]);
  while (true) {
    const split = buffer.indexOf('\r\n\r\n'); if (split < 0) return;
    const size = Number(/Content-Length: (\d+)/i.exec(buffer.subarray(0, split).toString('ascii'))[1]);
    const start = split + 4; if (buffer.length < start + size) return;
    const message = JSON.parse(buffer.subarray(start, start + size).toString('utf8')); buffer = buffer.subarray(start + size);
    if (message.method === 'exit') process.exit(0); if (message.id === undefined) continue;
    const result = message.method === 'initialize' ? { capabilities: { hoverProvider: true } }
      : message.method === 'textDocument/hover' ? { contents: 'original LSP value' } : null;
    const body = Buffer.from(JSON.stringify({ jsonrpc: '2.0', id: message.id, result }));
    process.stdout.write('Content-Length: ' + body.length + '\r\n\r\n'); process.stdout.write(body);
  }
});`;
    service.registerProvider(createNodeStdioLspProvider({ id: "original-lsp", command: process.execPath, args: ["-e", server],
      extensionToLanguage: { ".ts": "typescript" }, requestTimeoutMs: 1000, shutdownTimeoutMs: 100,
      spawn(...args) { const child = spawn(...args); children.push(child); return child; } }));
    bound = observation.run(() => service.bindSession({ workspaceRoot: root,
      fs: { ...createNodeFsPort(), realpath }, prepareSubprocess: async request => request }));
    const result = await observation.run(() => bound!.query({ operation: "hover", workspaceRoot: root,
      filePath: "source.ts", position: { line: 0, character: 0 } }));
    assert.deepEqual(result, { kind: "hover", hover: { contents: "original LSP value" } });
    await bound.dispose(); bound = undefined; await service.dispose();
    observation.record("lifecycle", "producer.ended"); await sink.flush();
    assert.equal(children.length, 1);
    assert.ok(children.every(child => child.exitCode !== null || child.signalCode !== null));
    const facts = original.filter(record => (record.data.entityChange as any)?.entity.type === "lsp.query");
    assert.equal(facts.length, 2);
    assert.deepEqual(facts.map(record => (record.data.entityChange as any).phase), ["started", "confirmed"]);
    const bytes = await readFile(sink.path);
    const cold = async (previousCursor?: string) => {
      const { stdout } = await promisify(execFile)(process.execPath, ["--import", "tsx", "--import", "./tests/nonfrontend-conformance/W6-native-admission-loader.mjs",
        "tests/nonfrontend-conformance/W6-trace-query-worker.mjs", JSON.stringify({ projectRoot: root,
          storageRoot: config.root, scope, previousCursor })], { timeout: 15000, maxBuffer: 2 * 1024 * 1024 });
      const line = stdout.split("\n").find(line => line.startsWith("W6_QUERY_RESULT:"));
      assert.ok(line, stdout);
      return JSON.parse(line.slice("W6_QUERY_RESULT:".length));
    };
    const first = await cold();
    assert.ok(first.first.nextCursor);
    const second = await cold(first.first.nextCursor);
    assert.notEqual(first.pid, second.pid);
    assert.equal(second.oldCursorError, "entity_cursor_unavailable");
    for (const page of [first, second]) {
      assert.deepEqual([page.first.records[0].eventId, page.second.records[0].eventId], facts.map(record => record.eventId));
      assert.deepEqual([page.first.records[0].producerId, page.second.records[0].producerId], facts.map(record => record.producerId));
      assert.deepEqual([page.first.records[0].correlation.operationId, page.second.records[0].correlation.operationId],
        facts.map(record => record.correlation.operationId));
      assert.equal(page.first.durability, "durable"); assert.equal(page.first.completeness, "incomplete");
      assert.ok(page.first.reasons.includes("runtime_entity_producer_coverage_unavailable"));
    }
    assert.deepEqual(await readFile(sink.path), bytes);
    assert.equal(children.length, 1, "cold queries cannot redispatch the original provider operation");
  } finally { await bound?.dispose(); await service.dispose(); await sink.flush(); await rm(root, { recursive: true, force: true }); }
});
