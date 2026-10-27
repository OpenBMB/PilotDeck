import assert from "node:assert/strict";
import test from "node:test";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { McpRuntime } from "../../src/mcp/runtime/McpRuntime.js";
import { ProjectMcpRuntimeProvider } from "../../src/mcp/runtime/ProjectMcpRuntimeProvider.js";
import { createMcpToolDefinitionsFromRuntime } from "../../src/mcp/runtime/PluginToToolBridge.js";
import type { ModuleAssemblyAssociation } from "../../src/cli/ModuleAssemblyAssociation.js";

function record(snapshot: ModuleAssemblyAssociation, value: object) {
  const matches = snapshot.bindings.filter(binding => binding.value === value);
  assert.equal(matches.length, 1);
  return matches[0]!.record;
}

test("reviewer: shared generation binding is the retained Map entry and cleanup runs once", async () => {
  const root = mkdtempSync(join(tmpdir(), "w2-rq50-"));
  let stops = 0;
  const runtime = { async start() { return []; }, async stop() { stops++; },
    async listAllTools() { return []; }, getServerInfo() { return undefined; },
    async callTool() { return { content: [] }; } };
  const provider = new ProjectMcpRuntimeProvider({ projectRoot: join(root, "project"),
    pilotHome: join(root, "home"), createRuntime: () => runtime });
  const config = { marker: { url: "http://127.0.0.1:1" } };
  const first = await provider.acquireSharedRuntime(config);
  const second = await provider.acquireSharedRuntime(config);
  const entries = Reflect.get(provider, "sharedEntries") as Map<string, object>;
  assert.equal(entries.size, 1);
  const entry = [...entries.values()][0]!;
  const snapshot = provider.getModuleAssemblySnapshot();
  const owner = record(snapshot, provider), generation = record(snapshot, entry), selected = record(snapshot, runtime);
  assert.equal(generation.moduleId, "shared-mcp-generation");
  assert.ok(snapshot.ownership!.some(edge => edge.owner === owner && edge.member === generation));
  assert.ok(snapshot.ownership!.some(edge => edge.owner === generation && edge.member === selected));
  assert.equal(record(provider.getModuleAssemblySnapshot(), entry), generation);
  await first.release();
  assert.equal(stops, 0);
  const release = second.release();
  assert.equal(second.release(), release);
  await release;
  await provider.dispose();
  assert.equal(stops, 1);
  assert.equal(entries.size, 0);
  assert.equal(provider.getModuleAssemblySnapshot().bindings.length, 0);
  assert.equal(record(snapshot, entry), generation);
});

test("reviewer: per-session nonempty bridge selection retains exact executable once without dispatch or extra disposal", async () => {
  const runtime = new McpRuntime([{ id: "marker", transport: "streamable_http", url: "http://127.0.0.1:1" }]);
  const client = runtime.getClient("marker")!;
  let closes = 0, dispatches = 0;
  client.close = async () => { closes++; };
  const descriptor = { serverId: "marker", toolName: "marker", wireName: "mcp__marker__marker",
    description: "Selected marker", inputSchema: { type: "object" as const, properties: {} } };
  runtime.listAllTools = async () => [descriptor];
  runtime.callTool = async () => { dispatches++; return { content: [] }; };
  const definitions = await createMcpToolDefinitionsFromRuntime(runtime);
  const before = runtime.getModuleAssemblySnapshot();
  assert.ok(!before.bindings.some(binding => binding.value === descriptor || binding.value === definitions[0]));
  const selected = runtime.retainToolDefinitions(definitions);
  const definitionRecord = record(selected, definitions[0]!);
  assert.equal(definitionRecord.moduleId, "mcp-tool-definition");
  assert.ok(selected.ownership!.some(edge => edge.owner === record(before, runtime) && edge.member === definitionRecord));
  assert.equal(record(selected, client), record(before, client));
  assert.equal(runtime.retainToolDefinitions([definitions[0]!, definitions[0]!]), selected);
  assert.throws(() => runtime.retainToolDefinitions([descriptor] as never), /requires execute/);
  assert.equal(runtime.getModuleAssemblySnapshot(), selected);
  assert.equal(dispatches, 0);
  await runtime.stop();
  assert.equal(closes, 1);
  assert.equal(runtime.getModuleAssemblySnapshot().bindings.length, 0);
  assert.equal(record(selected, definitions[0]!), definitionRecord);
  assert.throws(() => runtime.retainToolDefinitions(definitions), /successful runtime retirement/);
});
