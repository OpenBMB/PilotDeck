import assert from "node:assert/strict";
import test from "node:test";
import { mcpPortAssemblyRecords, assertMcpRuntimePort } from "../../src/mcp/runtime/McpRuntime.js";
import { assembleModules, validateModuleAssembly, type ModuleAssemblyRecord, type ModuleAssemblyInstance } from "../../src/composition/moduleAssembly.js";
import { LspService } from "../../src/lsp/runtime/LspService.js";
import { validateSessionExecutionModule } from "../../src/sandbox/SessionExecutionModule.js";

function record(id: string): ModuleAssemblyRecord {
  return { ...mcpPortAssemblyRecords({ kind: "session", id: "fixture" }, "fixture")[0], instanceId: id,
    provides: [{ port: "runtime", version: "1", methods: ["query"], capabilities: ["read"] }] };
}

test("W3 local MAN rejects version method capability and cycle before factories", async () => {
  const provider = record("provider"), consumer = record("consumer");
  let factories = 0;
  const reject = async (records: ModuleAssemblyRecord[], expected: RegExp) => {
    await assert.rejects(assembleModules(records.map(record => ({ record, create: () => { factories++; throw new Error("must not start"); } }))), expected);
    assert.equal(factories, 0);
  };
  for (const dependency of [
    { providerId: "provider", port: "runtime", version: "2", methods: ["query"] },
    { providerId: "provider", port: "runtime", version: "1", methods: ["write"] },
  ]) await reject([provider, { ...consumer, requires: [dependency] }], /Unsatisfied module dependency/);
  for (const key of ["requiredCapabilities", "safetyCapabilities"] as const) {
    await reject([provider, { ...consumer, [key]: [{ providerId: "provider", port: "runtime", capability: "write" }] }], /Missing required or safety capability/);
  }
  const edge = (providerId: string) => [{ providerId, port: "runtime", version: "1", methods: ["query"] }];
  await reject([{ ...provider, requires: edge("consumer") }, { ...consumer, requires: edge("provider") }], /Cyclic module dependency/);
  const optional = { ...consumer, optionalCapabilities: [{ providerId: "missing", port: "runtime", capability: "extra", defaultBehavior: "query remains available without enhancement" }] };
  assert.equal(validateModuleAssembly([optional]).length, 1);
});

test("W3 local MAN rollback stops and drains dependents before dependency release and preserves both failures", async () => {
  const events: string[] = [], main = new Error("not ready"), cleanup = new Error("rollback failed");
  const instance = (id: string): ModuleAssemblyInstance<string> => ({ value: id,
    activate: () => { events.push(`activate:${id}`); }, ready: () => { events.push(`ready:${id}`); if (id === "consumer") throw main; },
    stopAccepting: () => { events.push(`stop:${id}`); }, drain: () => { events.push(`drain:${id}`); },
    dispose: () => { events.push(`dispose:${id}`); if (id === "provider") throw cleanup; } });
  await assert.rejects(assembleModules([
    { record: record("provider"), create: () => instance("provider") },
    { record: { ...record("consumer"), requires: [{ providerId: "provider", port: "runtime", version: "1", methods: ["query"] }] }, create: dependencies => {
      assert.equal(dependencies.get("provider"), "provider"); return instance("consumer");
    } },
  ]), error => {
    assert.ok(error instanceof AggregateError); assert.equal(error.cause, main); assert.equal(error.errors[0], main);
    assert.ok(error.errors[1] instanceof AggregateError); assert.deepEqual(error.errors[1].errors, [cleanup]); return true;
  });
  assert.deepEqual(events, ["activate:provider", "ready:provider", "activate:consumer", "ready:consumer", "stop:consumer", "stop:provider", "drain:consumer", "dispose:consumer", "drain:provider", "dispose:provider"]);
});

test("W3 local validators reject malformed MCP and session runtime methods without dispatch", () => {
  const runtime = { start() {}, stop() {}, listAllTools() {}, getServerInfo() {}, callTool() {} };
  for (const method of Object.keys(runtime)) assert.throws(() => assertMcpRuntimePort({ ...runtime, [method]: undefined } as never), new RegExp(method));
  assert.throws(() => assertMcpRuntimePort({ ...runtime, discoverTools: true } as never), /discoverTools/);
  const provider = { id: "fixture", contractVersion: 1, probe() {}, createSession() {}, dispose() {} };
  for (const method of ["probe", "createSession", "dispose"]) assert.throws(() => validateSessionExecutionModule({ ...provider, [method]: false } as never), new RegExp(method));
  assert.throws(() => validateSessionExecutionModule({ ...provider, contractVersion: 2 } as never), /version/);
  assert.throws(() => validateSessionExecutionModule({ ...provider, id: " " } as never), /identity/);
});

test("W3 local LSP registration and query validators publish no partial conflicting binding or invalid call", async () => {
  const service = new LspService(); let queries = 0;
  const provider = { id: "original", extensionToLanguage: { ".ts": "typescript" }, query: async () => { queries++; return { kind: "locations" as const, locations: [], resolvedWorkspaceUri: "file:///workspace" }; } };
  const release = service.registerProvider(provider);
  try {
    assert.throws(() => service.registerProvider({ ...provider, id: "conflict", extensionToLanguage: { ".ts": "typescript", ".js": "javascript" } }), /conflicts/);
    const request = { operation: "goToDefinition" as const, workspaceRoot: "/workspace", filePath: "file.ts", position: { line: 0, character: 0 } };
    await assert.rejects(service.query({ ...request, filePath: "file.js" }), /No LSP provider/);
    await assert.rejects(service.query({ ...request, position: { line: -1, character: 0 } }), /coordinates/);
    await assert.rejects(service.query({ ...request, filePath: "../foreign.ts" }), /outside/);
    assert.equal(queries, 0);
    await service.query(request); assert.equal(queries, 1);
  } finally { await release(); await service.dispose(); }
});
