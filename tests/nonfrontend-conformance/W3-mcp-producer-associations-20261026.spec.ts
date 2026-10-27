import assert from "node:assert/strict";
import test from "node:test";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { mkdtempSync } from "node:fs";
import * as McpRuntimeModule from "../../src/mcp/runtime/McpRuntime.js";
import { McpRuntime } from "../../src/mcp/runtime/McpRuntime.js";
import { ProjectMcpRuntimeProvider } from "../../src/mcp/runtime/ProjectMcpRuntimeProvider.js";
import { createMcpToolDefinitionsFromRuntime } from "../../src/mcp/runtime/PluginToToolBridge.js";
import { validateModuleAssemblyAssociation, type ModuleAssemblyAssociation } from "../../src/cli/ModuleAssemblyAssociation.js";
import type { McpRuntimePort } from "../../src/mcp/runtime/McpRuntimePort.js";
import type { PilotDeckMcpServerSpec } from "../../src/mcp/protocol/types.js";
import type { PilotDeckToolRuntimeContext } from "../../src/tool/protocol/types.js";

function binding(snapshot: ModuleAssemblyAssociation, value: object) {
  const matches = snapshot.bindings.filter(item => item.value === value);
  assert.equal(matches.length, 1, "Original selected MCP object must have exactly one producer binding");
  assert.ok(snapshot.records.includes(matches[0]!.record));
  return matches[0]!.record;
}
function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>(done => { resolve = done; });
  return { promise, resolve };
}
function roots() {
  const root = mkdtempSync(join(tmpdir(), "w3-mcp-association-"));
  return { projectRoot: join(root, "project"), pilotHome: join(root, "home") };
}
function fakeRuntime(servers: PilotDeckMcpServerSpec[], stop: () => Promise<void>): McpRuntimePort {
  return { async start() { return []; }, stop,
    async listAllTools() { return [{ serverId: servers[0]!.id, toolName: "marker", wireName: `mcp__${servers[0]!.id}__marker`,
      description: "Local marker", inputSchema: { type: "object", properties: {} } }]; },
    getServerInfo() { return { transport: "streamable_http" }; }, async callTool() { return { content: [] }; } };
}

test("original native shared runtime, client and selected executable definitions retain producer identity", async () => {
  const runtimes: McpRuntime[] = [];
  const provider = new ProjectMcpRuntimeProvider({ ...roots(), createRuntime(servers) {
    const runtime = new McpRuntime(servers); runtimes.push(runtime); return runtime;
  } });
  let lease: Awaited<ReturnType<typeof provider.acquireSharedRuntime>> | undefined;
  try {
    lease = await provider.acquireSharedRuntime({ marker: { command: process.execPath,
      args: [join(process.cwd(), "tests/nonfrontend-conformance/W3-mcp-association-server-20261026.mjs")] } });
    assert.equal(lease.tools.length, 1);
    const runtime = runtimes[0]!, client = runtime.getClient("marker")!;
    const read = Reflect.get(provider, "getModuleAssemblySnapshot");
    assert.equal(typeof read, "function", "Shared MCP provider must publish original producer associations");
    const snapshot: ModuleAssemblyAssociation = Reflect.apply(read, provider, []);
    const runtimeSnapshot = runtime.getModuleAssemblySnapshot();
    assert.equal(binding(snapshot, runtime), binding(runtimeSnapshot, runtime));
    assert.equal(binding(snapshot, client), binding(runtimeSnapshot, client));
    const definition = lease.tools[0]!;
    assert.equal(binding(snapshot, definition), binding(runtimeSnapshot, definition));
    const generation = snapshot.bindings.find(item => item.record.moduleId === "shared-mcp-generation")!;
    assert.ok(generation);
    assert.ok(snapshot.ownership!.some(edge => edge.owner === generation.record && edge.member === binding(snapshot, runtime)));
    const descriptors = await runtime.listAllTools();
    assert.equal(descriptors.length, 1);
    assert.ok(!snapshot.bindings.some(item => item.value === descriptors[0]));
    assert.throws(() => runtime.retainToolDefinitions(descriptors as never), /requires execute/);
    assert.equal(runtime.getModuleAssemblySnapshot(), runtimeSnapshot);
    const same = await provider.acquireSharedRuntime({ marker: { command: process.execPath,
      args: [join(process.cwd(), "tests/nonfrontend-conformance/W3-mcp-association-server-20261026.mjs")] } });
    assert.equal(same.tools[0], definition);
    assert.equal(runtimes.length, 1);
    const result = await definition.execute({}, { sessionId: "association-session", turnId: "association-turn",
      cwd: process.cwd(), permissionMode: "bypassPermissions", permissionContext: { mode: "bypassPermissions", cwd: process.cwd(),
        additionalWorkingDirectories: [], canPrompt: false, bypassAvailable: true, rules: { allow: [], deny: [], ask: [] } },
    } satisfies PilotDeckToolRuntimeContext);
    assert.deepEqual(result.content, [{ type: "text", text: "original-native-marker" }]);
    await same.release();
    assert.equal(binding(provider.getModuleAssemblySnapshot(), client), binding(snapshot, client));
    await lease.release();
    assert.ok(!provider.getModuleAssemblySnapshot().bindings.some(item => item.value === runtime || item.value === definition));
    assert.equal(runtime.getModuleAssemblySnapshot().bindings.length, 0);
    assert.equal(binding(snapshot, client), binding(runtimeSnapshot, client));
  } finally { await lease?.release(); await provider.dispose(); }
});

test("held shared stop retains original generation and replacement history without a second disposer", async () => {
  const gate = deferred(), entered = deferred();
  const runtimes: McpRuntimePort[] = [];
  let stops = 0;
  const provider = new ProjectMcpRuntimeProvider({ ...roots(), createRuntime(servers) {
    const runtime = fakeRuntime(servers, async () => { stops++; if (runtimes[0] === runtime) { entered.resolve(); await gate.promise; } });
    runtimes.push(runtime); return runtime;
  } });
  const config = { marker: { url: "http://127.0.0.1:1/old" } };
  const old = await provider.acquireSharedRuntime(config);
  const snapshot = provider.getModuleAssemblySnapshot();
  const oldRecord = binding(snapshot, runtimes[0]!);
  const release = old.release();
  assert.equal(old.release(), release);
  await entered.promise;
  assert.equal(binding(provider.getModuleAssemblySnapshot(), runtimes[0]!), oldRecord);
  const replacement = await provider.acquireSharedRuntime({ marker: { url: "http://127.0.0.1:1/new" } });
  assert.notEqual(binding(provider.getModuleAssemblySnapshot(), runtimes[1]!).instanceId, oldRecord.instanceId);
  gate.resolve(); await release;
  assert.ok(!provider.getModuleAssemblySnapshot().bindings.some(item => item.value === runtimes[0]));
  assert.equal(binding(snapshot, runtimes[0]!), oldRecord);
  const later = await provider.acquireSharedRuntime(config);
  assert.notEqual(binding(provider.getModuleAssemblySnapshot(), runtimes[2]!).instanceId, oldRecord.instanceId);
  await replacement.release(); await later.release(); await provider.dispose();
  assert.equal(stops, 3);
  assert.equal(provider.getModuleAssemblySnapshot().bindings.length, 0);
});

test("rejected native stop and provider stop retain original records and rejection without replay", async () => {
  const runtime = new McpRuntime([{ id: "marker", transport: "streamable_http", url: "http://127.0.0.1:1" }]);
  const client = runtime.getClient("marker")!;
  const nativeError = new Error("original native client close refusal");
  client.close = async () => { throw nativeError; };
  const nativeSnapshot = runtime.getModuleAssemblySnapshot();
  await assert.rejects(runtime.stop(), error => error instanceof AggregateError && error.errors[0] === nativeError);
  assert.equal(runtime.getModuleAssemblySnapshot(), nativeSnapshot);
  assert.equal(binding(nativeSnapshot, client), binding(runtime.getModuleAssemblySnapshot(), client));
  const stopError = new Error("original shared stop refusal");
  let stops = 0;
  let selected!: McpRuntimePort;
  const provider = new ProjectMcpRuntimeProvider({ ...roots(), createRuntime: servers => selected = fakeRuntime(servers, async () => { stops++; throw stopError; }) });
  const config = { marker: { url: "http://127.0.0.1:1" } };
  const lease = await provider.acquireSharedRuntime(config);
  const snapshot = provider.getModuleAssemblySnapshot();
  const release = lease.release();
  await assert.rejects(release, error => error === stopError);
  assert.equal(lease.release(), release);
  await assert.rejects(provider.acquireSharedRuntime(config), error => error === stopError);
  const disposal = provider.dispose();
  await assert.rejects(disposal, error => error === stopError);
  assert.equal(provider.dispose(), disposal);
  assert.equal(provider.state, "draining");
  assert.equal(binding(provider.getModuleAssemblySnapshot(), selected), binding(snapshot, selected));
  assert.equal(stops, 1);
});

test("malformed producer metadata and nonexecutables refuse before business calls; native per-session selection remains explicit", async () => {
  let starts = 0, stops = 0;
  const provider = new ProjectMcpRuntimeProvider({ ...roots(), createRuntime: servers => Object.assign(fakeRuntime(servers, async () => { stops++; }), {
    async start() { starts++; return []; }, getModuleAssemblySnapshot() { return { records: [], bindings: [] }; },
  }) });
  assert.deepEqual((await provider.acquireSharedRuntime({ marker: { url: "http://127.0.0.1:1" } })).tools, []);
  assert.equal(starts, 0); assert.equal(stops, 1);
  await provider.dispose();
  const originalMetadataError = new Error("original metadata reader refusal");
  const originalStopError = new Error("original malformed-runtime cleanup refusal");
  let failedRuntime!: McpRuntimePort;
  let failedStops = 0;
  const failed = new ProjectMcpRuntimeProvider({ ...roots(), createRuntime: servers => failedRuntime = Object.assign(
    fakeRuntime(servers, async () => { failedStops++; throw originalStopError; }), {
      getModuleAssemblySnapshot() { throw originalMetadataError; },
    }) });
  await assert.rejects(failed.acquireSharedRuntime({ marker: { url: "http://127.0.0.1:1" } }), error =>
    error instanceof AggregateError && error.errors[0] === originalMetadataError && error.errors[1] === originalStopError);
  const failedSnapshot = failed.getModuleAssemblySnapshot();
  binding(failedSnapshot, failedRuntime);
  await assert.rejects(failed.dispose(), error => error === originalStopError);
  assert.equal(failed.getModuleAssemblySnapshot(), failedSnapshot);
  assert.equal(failedStops, 1);
  const runtime = new McpRuntime([]);
  const snapshot = runtime.getModuleAssemblySnapshot();
  const record = binding(snapshot, runtime);
  assert.throws(() => McpRuntimeModule.retainMcpToolDefinitionAssociations(snapshot, { ...record }, []), /original producer record/);
  assert.throws(() => McpRuntimeModule.retainMcpToolDefinitionAssociations(snapshot, record, [{}] as never), /requires execute/);
  assert.equal(runtime.getModuleAssemblySnapshot(), snapshot);
  const definitions = await createMcpToolDefinitionsFromRuntime(runtime);
  runtime.retainToolDefinitions(definitions);
  assert.doesNotThrow(() => validateModuleAssemblyAssociation(runtime.getModuleAssemblySnapshot()));
  await runtime.stop();
  assert.throws(() => runtime.retainToolDefinitions([]), /successful runtime retirement/);
});
