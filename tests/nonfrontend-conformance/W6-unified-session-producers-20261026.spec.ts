import assert from "node:assert/strict";
import { mkdtemp, readFile, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import test from "node:test";
import { MockAgent, getGlobalDispatcher, setGlobalDispatcher } from "undici";
import { createLocalGateway } from "../../src/cli/createLocalGateway.js";
import { readModuleAssemblyAssociation, validateModuleAssemblyAssociation, type ModuleAssemblyAssociation } from "../../src/cli/ModuleAssemblyAssociation.js";
import { createAgentProjectSessionStorage, type AgentProjectSessionStorage } from "../../src/session/storage/ProjectSessionStorage.js";
import { getPilotProjectChatDir } from "../../src/pilot/index.js";
import { McpRuntime } from "../../src/mcp/runtime/McpRuntime.js";

async function project() {
  const root = await mkdtemp(join(process.env.W6_ARTIFACT_ROOT!, "unified-"));
  await writeFile(join(root, "pilotdeck.yaml"), JSON.stringify({ schemaVersion: 1, agent: { model: "fixture/none" },
    router: { enabled: false, stats: { enabled: false } }, extension: { builtinPluginsEnabled: { funasr: false } },
    model: { providers: { fixture: { protocol: "openai", url: "http://127.0.0.1:1", apiKey: "fixture", models: { none: {} } } } } }));
  return root;
}

function assertOriginals(graph: ModuleAssemblyAssociation, producer: ModuleAssemblyAssociation) {
  for (const binding of producer.bindings) {
    const found = graph.bindings.filter(item => item.value === binding.value && item.record === binding.record);
    assert.equal(found.length, 1, binding.record.moduleId);
    assert.equal(found[0]!.record, binding.record);
    assert.equal(graph.ownership!.filter(relation => relation.member === binding.record).length, 1);
  }
}

for (const perSession of [true, false]) test(`unified Gateway retains original ${perSession ? "session" : "shared"} MCP, Handle, Session and storage producers`, async () => {
  const root = await project(), marker = join(root, "mcp.pid");
  const dispatcher = getGlobalDispatcher(), refusing = new MockAgent(); refusing.disableNetConnect(); setGlobalDispatcher(refusing);
  let storage: AgentProjectSessionStorage | undefined, mcp: McpRuntime | undefined, toolCalls = 0;
  let handle: Awaited<ReturnType<ReturnType<typeof createLocalGateway>["registry"]["createSession"]>> | undefined;
  const local = createLocalGateway({ projectRoot: root, fallbackProjectRoot: root, pilotHome: root,
    builtinPlugins: [{ name: "unified", path: root, source: "builtin", manifest: { name: "unified" },
      mcpServers: { unified: { command: process.execPath, perSession,
        args: ["--import", "tsx", resolve("tests/fixtures/D-feature-mcp-server.ts"), marker], cwd: process.cwd() } } }],
    mcpRuntimeFactory: specs => {
      mcp = new McpRuntime(specs);
      const call = mcp.callTool.bind(mcp);
      mcp.callTool = (...args) => { toolCalls++; return call(...args); };
      return mcp;
    }, env: { PILOT_HOME: root, PILOTDECK_TELEMETRY_DISABLED: "1" }, nativeSessionStorage: {
      getProjectChatDir: input => getPilotProjectChatDir(input.projectRoot, input.pilotHome),
      createSessionStorage(input) { storage = createAgentProjectSessionStorage(input); return storage; },
    } });
  try {
    await local.ready;
    handle = await local.registry.createSession({ sessionKey: "unified", projectKey: root, channelKey: "test" });
    assert.ok(storage); assert.ok(mcp);
    const before = local.getModuleAssemblySnapshot();
    const storageProducer = storage.getModuleAssemblySnapshot!();
    const handleProducer = readModuleAssemblyAssociation(handle)!;
    const sessionProducer = readModuleAssemblyAssociation(handle.session)!;
    const mcpProducer = readModuleAssemblyAssociation(mcp)!;
    for (const value of [storage, storage.persistence, storage.events, storage.transcript, storage.projectionRegistry,
      storage.projections, storage.projectionCheckpointStore, storage.projectionCheckpointBinding, storage.persistenceBinding]) {
      assert.equal(storageProducer.bindings.filter(binding => binding.value === value).length, 1);
    }
    for (const producer of [storageProducer, handleProducer, sessionProducer, mcpProducer]) assertOriginals(before, producer);
    for (const value of [handle, handle.session, storage, mcp]) assert.equal(before.bindings.filter(binding => binding.value === value).length, 1);
    assert.ok(mcpProducer.bindings.some(binding => binding.record.moduleId === "mcp-client"));
    const definitions = mcpProducer.bindings.filter(binding => binding.record.moduleId === "mcp-tool-definition");
    assert.equal(definitions.length, 1);
    assert.equal(typeof (definitions[0]!.value as { execute?: unknown }).execute, "function");
    const storageRecord = storageProducer.bindings.find(binding => binding.value === storage)!.record;
    const owner = before.ownership!.find(relation => relation.member === storageRecord)!.owner;
    assert.throws(() => validateModuleAssemblyAssociation({ ...before, ownership: [
      ...before.ownership!.filter(relation => relation.member !== owner), { owner: storageRecord, member: owner }] }), /Cyclic/);
    assert.ok(Number(await readFile(marker, "utf8")) > 0);
    const historicalHandle = handle, historicalMcp = mcp;
    await handle.dispose("unified_complete"); handle = undefined;
    assert.ok(!local.getModuleAssemblySnapshot().bindings.some(binding => binding.value === historicalHandle || binding.value === storage));
    await local.dispose();
    assert.ok(!local.getModuleAssemblySnapshot().bindings.some(binding => binding.value === historicalMcp));
    assertOriginals(before, storageProducer);
    assert.equal(toolCalls, 0);
    await writeFile(join(root, "observations.json"), JSON.stringify({ perSession, storageBindings: storageProducer.bindings.length,
      handleBindings: handleProducer.bindings.length, sessionBindings: sessionProducer.bindings.length,
      mcpBindings: mcpProducer.bindings.map(binding => binding.record.moduleId), originalRecordAndObjectIdentity: true,
      mixedCycleRefused: true, historyRetained: true, successfulDrainRetires: true, toolCalls, modelRequests: 0,
      descriptorDisposition: "Fresh discovery descriptors are metadata; assertion targets original executable bridge definition instead." }, null, 2));
  } finally {
    try { await handle?.dispose("unified_finally"); await local.dispose(); }
    finally { setGlobalDispatcher(dispatcher); await refusing.close(); }
  }
});

test("malformed original MCP association refuses before runtime start or session storage writes", async () => {
  const root = await project();
  let starts = 0, stops = 0, storageCreates = 0, toolCalls = 0;
  const local = createLocalGateway({ projectRoot: root, fallbackProjectRoot: root, pilotHome: root,
    builtinPlugins: [{ name: "invalid", path: root, source: "builtin", manifest: { name: "invalid" },
      mcpServers: { invalid: { command: process.execPath, perSession: true } } }],
    mcpRuntimeFactory: specs => {
      const runtime = new McpRuntime(specs);
      Object.defineProperty(runtime, "getModuleAssemblySnapshot", { value: () => ({ records: [], bindings: [] }) });
      runtime.start = async () => { starts++; return []; };
      const stop = runtime.stop.bind(runtime);
      runtime.stop = async () => { stops++; await stop(); };
      const call = runtime.callTool.bind(runtime);
      runtime.callTool = (...args) => { toolCalls++; return call(...args); };
      return runtime;
    }, env: { PILOT_HOME: root, PILOTDECK_TELEMETRY_DISABLED: "1" }, nativeSessionStorage: {
      getProjectChatDir: input => getPilotProjectChatDir(input.projectRoot, input.pilotHome),
      createSessionStorage(input) { storageCreates++; return createAgentProjectSessionStorage(input); },
    } });
  try {
    await local.ready;
    await assert.rejects(local.registry.createSession({ sessionKey: "invalid", projectKey: root, channelKey: "test" }), /original selected runtime binding/);
    assert.deepEqual({ starts, stops, storageCreates, toolCalls }, { starts: 0, stops: 1, storageCreates: 0, toolCalls: 0 });
    await writeFile(join(root, "observations.json"), JSON.stringify({ starts, stops, storageCreates, toolCalls, modelRequests: 0 }));
  } finally { await local.dispose(); }
});

for (const fails of [false, true]) test(`original native MCP ${fails ? "failed" : "held"} close retains exact Gateway producer associations`, async () => {
  const root = await project(), marker = join(root, "mcp.pid");
  let mcp: McpRuntime | undefined;
  let handle: Awaited<ReturnType<ReturnType<typeof createLocalGateway>["registry"]["createSession"]>> | undefined;
  let entered!: () => void, release!: () => void, closes = 0;
  const enteredPromise = new Promise<void>(done => { entered = done; });
  const released = new Promise<void>(done => { release = done; });
  const originalError = new Error("original native client close refused");
  const local = createLocalGateway({ projectRoot: root, fallbackProjectRoot: root, pilotHome: root,
    builtinPlugins: [{ name: "close", path: root, source: "builtin", manifest: { name: "close" },
      mcpServers: { close: { command: process.execPath, perSession: true,
        args: ["--import", "tsx", resolve("tests/fixtures/D-feature-mcp-server.ts"), marker], cwd: process.cwd() } } }],
    mcpRuntimeFactory: specs => { mcp = new McpRuntime(specs); return mcp; },
    env: { PILOT_HOME: root, PILOTDECK_TELEMETRY_DISABLED: "1" } });
  try {
    await local.ready;
    handle = await local.registry.createSession({ sessionKey: "close", projectKey: root, channelKey: "test" });
    assert.ok(mcp);
    const producer = mcp.getModuleAssemblySnapshot(), before = local.getModuleAssemblySnapshot();
    assertOriginals(before, producer);
    const client = producer.bindings.find(binding => binding.record.moduleId === "mcp-client")!.value as { close(): Promise<void> };
    const close = client.close.bind(client);
    client.close = async () => { closes++; entered(); await released; await close(); if (fails) throw originalError; };
    const disposal = handle.dispose("mcp_close");
    const observed = disposal.then(() => ({ ok: true }), error => ({ error }));
    await enteredPromise;
    local.registry.invalidate(root);
    assertOriginals(local.getModuleAssemblySnapshot(), producer);
    release();
    const result = await observed;
    if (fails) {
      assert.ok("error" in result); assert.equal(handle.state, "dispose_failed");
      assert.equal(handle.dispose("cached"), disposal);
      assertOriginals(local.getModuleAssemblySnapshot(), producer);
      await assert.rejects(disposal);
    } else {
      assert.ok("ok" in result);
      assert.ok(!local.getModuleAssemblySnapshot().bindings.some(binding => binding.value === mcp));
    }
    assert.equal(closes, 1);
    assertOriginals(before, producer);
    await writeFile(join(root, "observations.json"), JSON.stringify({ fails, closes, heldIdentity: true,
      failedIdentity: fails, cachedDisposal: true, projectInvalidated: true, businessToolCalls: 0, modelRequests: 0 }));
  } finally {
    release();
    try { await handle?.dispose("mcp_finally"); } catch (error) { if (!fails) throw error; }
    try { await local.dispose(); } catch (error) { if (!fails) throw error; }
  }
});
