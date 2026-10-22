import assert from "node:assert/strict";
import test from "node:test";
import { createServer, type Server } from "node:http";
import { spawnSync } from "node:child_process";
import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { assembleModules, type ModuleAssemblyRecord } from "../../src/composition/moduleAssembly.js";
import { HttpModuleClient } from "../../src/composition/HttpModuleClient.js";
import { createEntityQuery } from "../../src/composition/entityQuery.js";
import { RuntimeEntityStore } from "../../src/agent/runtime/observation/EntityTracking.js";
import { RuntimeObservation } from "../../src/agent/runtime/observation/RuntimeObservation.js";
import { ChannelStatePersistence } from "../../src/adapters/channel/protocol/ChannelStatePersistence.js";

const tick = () => new Promise<void>(resolve => setImmediate(resolve));
const scope = { projectId: "project", sessionId: "session" };
const manifest = { protocolVersion: "2.0", implementationId: "acceptance", contract: "acceptance/v1", transport: "module-http-v2", methods: ["write"] };
const binding = (endpoint: string) => ({ enabled: true, endpoint, manifestPath: "/manifest", callPath: "/call", implementationId: "acceptance", contract: "acceptance/v1", transport: "module-http-v2", methods: ["write"], timeoutMs: 2000 } as const);
async function listen(server: Server) { await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve)); const address = server.address(); assert.ok(address && typeof address !== "string"); return `http://127.0.0.1:${address.port}`; }
async function close(server: Server) { server.closeAllConnections(); await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve())); }
function record(id: string, requires: ModuleAssemblyRecord["requires"] = []): ModuleAssemblyRecord {
  return { moduleId: id, instanceId: id, contract: "acceptance/v1", contractVersion: "1", implementationId: "acceptance", scope: { kind: "session", id: "session" }, instancePolicy: "single", owner: id,
    provides: [{ port: "work", version: "1", methods: ["execute"], capabilities: [] }], requires, requiredCapabilities: [], optionalCapabilities: [], safetyCapabilities: [], alternatives: [], state: [],
    lifecycle: { activate: "activate", ready: "ready", stopAccepting: "seal", drain: "drain", dispose: "release", rollback: "reverse" },
    observation: { tracking: "incomplete", producer: "acceptance", entities: [], queryScope: "session", gaps: "no producer" } };
}

test("E-M01 assembly guards reject missing safety/version before any acquisition", async () => {
  let acquired = 0;
  const provider = record("provider");
  for (const consumer of [
    { ...record("consumer"), safetyCapabilities: [{ providerId: "provider", port: "work", capability: "isolation" }] },
    record("consumer", [{ providerId: "provider", port: "work", version: "old", methods: ["execute"] }]),
  ]) await assert.rejects(assembleModules([provider, consumer].map(item => ({ record: item, create() { acquired++; throw new Error("must not acquire"); } }))), /capability|dependency/);
  assert.equal(acquired, 0);
});

test("E-M02 assembly drain seals all before waiting and retains transitive providers on release failure", async () => {
  const events: string[] = []; let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  const chain = [record("base"), record("provider", [{ providerId: "base", port: "work", version: "1", methods: ["execute"] }]),
    record("consumer", [{ providerId: "provider", port: "work", version: "1", methods: ["execute"] }]), record("independent")];
  const original = new Error("unreleased child");
  const assembly = await assembleModules(chain.map(item => ({ record: item, create: () => ({ value: item.instanceId, activate() {}, ready() {},
    stopAccepting() { events.push(`seal:${item.instanceId}`); },
    async drain() { events.push(`drain:${item.instanceId}`); if (item.instanceId === "consumer") await gate; },
    dispose() { events.push(`release:${item.instanceId}`); if (item.instanceId === "consumer") throw original; } }) })));
  const pending = assembly.dispose(); let done = false; void pending.then(() => { done = true; }, () => { done = true; });
  await tick(); assert.equal(done, false);
  assert.equal(events.filter(event => event.startsWith("seal:")).length, 4);
  assert.ok(events.indexOf("drain:consumer") > events.lastIndexOf("seal:base"));
  release(); await assert.rejects(pending, (error: AggregateError) => error.errors.includes(original));
  assert.deepEqual([...assembly.instances.keys()], ["base", "provider", "consumer"]);
  assert.equal(events.includes("release:provider"), false); assert.equal(events.includes("release:base"), false);
  await assert.rejects(assembly.dispose()); assert.equal(events.filter(event => event === "release:consumer").length, 1);
});

test("E-H01/H02 real HTTP abort and postwrite disconnect never resend a mutation", async t => {
  let gets = 0; let writes = 0;
  const server = createServer(async (request, response) => {
    if (request.method === "GET") { gets++; response.end(JSON.stringify(manifest)); return; }
    for await (const _chunk of request) { /* Read accepted request before simulating lost response. */ }
    writes++; request.socket.destroy();
  });
  const endpoint = await listen(server); t.after(() => close(server));
  const client = new HttpModuleClient(binding(endpoint));
  const controller = new AbortController(); controller.abort();
  await assert.rejects(client.call({ requestId: "pre", abortSignal: controller.signal } as never), (error: any) => error.code === "MODULE_ABORTED" && error.outcome === undefined);
  assert.equal(gets, 0); assert.equal(writes, 0);
  await assert.rejects(client.call({ requestId: "mutation" } as never), (error: any) => error.outcome === "result_unknown");
  await tick(); assert.equal(writes, 1); assert.equal(gets, 1);
  await assert.rejects(client.call({ requestId: "query", readOnly: true } as never), (error: any) => error.outcome === undefined);
  assert.equal(writes, 2); assert.equal(gets, 1);
});

test("E-H01 one deadline includes actual HTTP discovery and unfinished response body", async t => {
  let posts = 0; let bodyStarted!: () => void;
  const started = new Promise<void>(resolve => { bodyStarted = resolve; });
  const server = createServer((request, response) => {
    if (request.method === "GET") { response.end(JSON.stringify(manifest)); return; }
    posts++; response.writeHead(200, { "content-type": "application/json" }); response.write('{"unfinished":'); bodyStarted();
  });
  const endpoint = await listen(server); t.after(() => close(server));
  const client = new HttpModuleClient({ ...binding(endpoint), timeoutMs: 500 });
  const begun = Date.now(); const pending = assert.rejects(client.call({ requestId: "body" } as never), (error: any) => error.code === "MODULE_TIMEOUT" && error.outcome === "result_unknown");
  await started; await pending; assert.equal(posts, 1); assert.ok(Date.now() - begun < 2000);
});

test("E-H03 real old-version or missing-method manifest rejects without POST", async t => {
  let current: unknown = { ...manifest, protocolVersion: "1.0" }; let posts = 0;
  const server = createServer((request, response) => { if (request.method === "POST") posts++; response.end(JSON.stringify(current)); });
  const endpoint = await listen(server); t.after(() => close(server));
  const client = new HttpModuleClient(binding(endpoint));
  await assert.rejects(client.call({ requestId: "old" } as never), (error: any) => error.code === "MODULE_PROTOCOL_INCOMPATIBLE" && error.outcome === undefined);
  current = { ...manifest, methods: [] };
  await assert.rejects(client.call({ requestId: "missing" } as never), /required method/);
  assert.equal(posts, 0);
});

function emit(store: RuntimeEntityStore, type: string, id: string, operationId = id) {
  new RuntimeObservation({ ...scope, operationId }, store).record("mutation", "acceptance.changed", { entityChange: { entity: { type, id, owner: "original", scope: "session" }, action: "write", phase: "confirmed" } });
}
function queryFor(store: RuntimeEntityStore, authorized = () => {}) { return createEntityQuery({ authorize: async input => { authorized(); return { projectId: input.projectId!, sessionId: input.sessionId }; }, resolve: async bound => [store.source(bound)] }); }

test("E-Q01/Q02 same shared sink isolates scope, authorizes each page, binds cursor and rejects after process replacement", async () => {
  const store = new RuntimeEntityStore(); emit(store, "first.entity", "first"); emit(store, "second.entity", "second");
  let authorizations = 0; const query = queryFor(store, () => { authorizations++; });
  const first = await query({ ...scope, limit: 1 }); assert.equal(first.records.length, 1); assert.ok(first.nextCursor);
  const second = await query({ ...scope, limit: 1, cursor: first.nextCursor }); assert.equal(second.records.length, 1); assert.equal(authorizations, 2);
  assert.notEqual(first.records[0]!.eventId, second.records[0]!.eventId);
  assert.equal((await query({ ...scope, sessionId: "other", limit: 1 })).records.length, 0);
  await assert.rejects(query({ ...scope, entityType: "first.entity", limit: 1, cursor: first.nextCursor }), (error: any) => error.code === "ENTITY_CURSOR_UNAVAILABLE");
  const replacement = queryFor(store);
  await assert.rejects(replacement({ ...scope, limit: 1, cursor: first.nextCursor }), (error: any) => error.code === "ENTITY_CURSOR_UNAVAILABLE");
  for (const record of [...first.records, ...second.records]) { assert.equal(record.correlation.projectId, undefined); assert.equal(record.correlation.sessionId, scope.sessionId); }
});

test("E-Q03 retention and a fresh process declare missing memory history rather than complete", async () => {
  const store = new RuntimeEntityStore(2); emit(store, "entity", "one"); emit(store, "entity", "two"); emit(store, "entity", "three");
  const page = await queryFor(store)({ ...scope }); assert.equal(page.completeness, "incomplete"); assert.ok(page.reasons.length);
  const fresh = spawnSync(process.execPath, ["--import", "tsx", "--input-type=module", "-e", `import { RuntimeEntityStore } from './src/agent/runtime/observation/EntityTracking.ts'; const store = new RuntimeEntityStore(); console.log(JSON.stringify(await store.source(${JSON.stringify(scope)}).read({scope:${JSON.stringify(scope)},limit:100})));`], { cwd: process.cwd(), encoding: "utf8", env: { ...process.env, NODE_OPTIONS: "" } });
  assert.equal(fresh.status, 0, fresh.stderr); const restored = JSON.parse(fresh.stdout); assert.equal(restored.records.length, 0); assert.notEqual(restored.completeness, "complete");
});

test("E-C02 channel failed persistence retains latest state and real new process reads it", async () => {
  const root = await mkdtemp(join(tmpdir(), "E-channel-restart-")); const directory = join(root, "state");
  const state = new ChannelStatePersistence({ stateDir: directory, debounceMs: 60000 });
  try {
    await writeFile(directory, "blocked"); state.save("webhook", { revision: 1 }); await assert.rejects(state.flush());
    state.save("webhook", { revision: 2 }); await rm(directory); await mkdir(directory); await state.flush();
    const child = spawnSync(process.execPath, ["--import", "tsx", "--input-type=module", "-e", `import { ChannelStatePersistence } from './src/adapters/channel/protocol/ChannelStatePersistence.ts'; const state = new ChannelStatePersistence({stateDir:${JSON.stringify(directory)}}); console.log(JSON.stringify(await state.load('webhook')));`], { cwd: process.cwd(), encoding: "utf8", env: { ...process.env, NODE_OPTIONS: "" } });
    assert.equal(child.status, 0, child.stderr); assert.deepEqual(JSON.parse(child.stdout), { revision: 2 });
  } finally { await rm(root, { recursive: true, force: true }); }
});
