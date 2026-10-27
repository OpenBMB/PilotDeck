import assert from "node:assert/strict";
import test from "node:test";
import { mcpPortAssemblyRecords, mcpRuntimeAssemblyRecords, assertMcpRuntimePort } from "../../src/mcp/runtime/McpRuntime.js";
import { lspServiceAssemblyRecords, lspProviderAssemblyRecords } from "../../src/lsp/runtime/LspService.js";
import { validateModuleAssembly, assembleModules } from "../../src/composition/moduleAssembly.js";

test("W3 actual MCP and LSP declaration records preserve contract/scope/owner and exclude fake readiness", () => {
  const scope = { kind: "session" as const, id: "session-a" };
  const records = [
    ...mcpPortAssemblyRecords(scope, "fixture-runtime"),
    ...mcpRuntimeAssemblyRecords([{ id: "local", transport: "stdio", command: "fixture", args: [] }], scope),
    ...lspServiceAssemblyRecords("project-a", "fixture-service"),
    ...lspProviderAssemblyRecords({ id: "fixture-lsp", extensionToLanguage: { ".ts": "typescript" } }, scope),
  ];
  const accepted = validateModuleAssembly(records);
  assert.equal(accepted.length, 4);
  assert.equal(accepted[0].contract, "host.mcp-runtime-port");
  assert.equal(accepted[0].contractVersion, "1");
  assert.equal(accepted[0].scope.id, "session-a");
  assert.equal(accepted[0].observation.tracking, "incomplete");
  assert.match(accepted[0].observation.gaps, /injected implementations/);
  assert.match(accepted[3].lifecycle.rollback, /no binding/);
  assert.ok(Object.isFrozen(accepted[0]));
  assert.throws(() => assertMcpRuntimePort({ start() {} } as never), /stop/);
});

test("W3 declaration validation refuses missing dependency and duplicate authority before any factory", async () => {
  const record = mcpPortAssemblyRecords({ kind: "project", id: "p" }, "fixture")[0];
  let factories = 0;
  const definition = { record: { ...record, requires: [{ providerId: "missing", port: "port", version: "1", methods: [] }] },
    create: () => { factories++; throw new Error("not admitted"); } };
  await assert.rejects(assembleModules([definition]), /missing|Missing/);
  assert.equal(factories, 0);
  const state = { entity: "fixture", field: "binding", kind: "authority" as const, source: "fixture", revision: "registration", persistenceOwner: "none" };
  assert.throws(() => validateModuleAssembly([
    { ...record, instanceId: "first", instancePolicy: "parallel", state: [state] },
    { ...record, instanceId: "second", instancePolicy: "parallel", state: [state] },
  ]), /Duplicate state owner/);
});
