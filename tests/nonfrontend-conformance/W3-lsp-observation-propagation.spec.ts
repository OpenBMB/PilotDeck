import assert from "node:assert/strict";
import test from "node:test";
import { RuntimeObservation, type RuntimeRecord } from "../../src/agent/runtime/observation/RuntimeObservation.js";
import { LspService } from "../../src/lsp/runtime/LspService.js";
import { createNodeStdioLspProvider } from "../../src/lsp/provider/NodeStdioLspProvider.js";
import { ToolRuntime } from "../../src/tool/execution/ToolRuntime.js";
import { ToolRegistry } from "../../src/tool/registry/ToolRegistry.js";
import { PermissionRuntime, createDefaultPermissionContext } from "../../src/permission/index.js";

const scope = { projectId: "project", workspaceId: "workspace", actorId: "actor" };
const request = { operation: "hover" as const, workspaceRoot: "/workspace", filePath: "source.ts", position: { line: 0, character: 0 } };

test("W3 LSP service propagates compatible active sink and original turn identity without crossing captured scope", async () => {
  const captured: RuntimeRecord[] = [], active: RuntimeRecord[] = [];
  const root = new RuntimeObservation({ ...scope, sessionId: "$project", operationId: "project-op" }, { emit: record => captured.push(record) });
  const current = new RuntimeObservation({ ...scope, sessionId: "session", turnId: "turn", operationId: "tool-op", logicalCallId: "call" }, { emit: record => active.push(record) });
  const service = root.run(() => {
    const service = new LspService();
    service.registerProvider({ id: "fixture", extensionToLanguage: { ".ts": "typescript" }, query: async () => {
      RuntimeObservation.current()?.record("diagnostic", "provider.entry");
      return { kind: "hover", hover: null };
    } });
    return service;
  });
  try {
    await current.run(() => service.query(request));
    assert.equal(active.length, 1); assert.equal(captured.length, 0);
    const record = active[0];
    assert.equal(record.correlation.traceId, current.correlation.traceId);
    assert.equal(record.correlation.parentOperationId, "tool-op");
    assert.equal(record.correlation.turnId, "turn"); assert.equal(record.correlation.logicalCallId, "call");
    for (const field of ["projectId", "workspaceId", "actorId"] as const) {
      const foreign: RuntimeRecord[] = [];
      const other = new RuntimeObservation({ ...current.correlation, [field]: "foreign" }, { emit: record => foreign.push(record) });
      await other.run(() => service.query(request));
      assert.equal(foreign.length, 0);
      assert.equal(captured.at(-1)?.correlation[field], scope[field]);
      assert.equal(captured.at(-1)?.correlation.sessionId, "$project");
      assert.equal(captured.at(-1)?.correlation.logicalCallId, undefined);
    }
    await service.query(request);
    assert.equal(captured.length, 4, "captured original sink remains the no-ambient fallback");
  } finally { await service.dispose(); }
});

test("W3 native ToolRuntime and LSP provider retain one active sink and paired operation IDs", async () => {
  const captured: RuntimeRecord[] = [], active: RuntimeRecord[] = [];
  const root = new RuntimeObservation({ ...scope, sessionId: "session", operationId: "session-op" }, { emit: record => captured.push(record) });
  const turn = new RuntimeObservation({ ...scope, sessionId: "session", turnId: "turn", operationId: "turn-op" }, { emit: record => active.push(record) });
  let spawns = 0;
  const provider = root.run(() => createNodeStdioLspProvider({ id: "fixture", command: "unused", extensionToLanguage: { ".ts": "typescript" },
    spawn: (() => { spawns++; throw new Error("preabort cannot spawn"); }) as never }));
  const registry = new ToolRegistry();
  registry.register({ name: "lookup", description: "lookup", kind: "custom", inputSchema: { type: "object" },
    isReadOnly: () => true, isConcurrencySafe: () => true, execute: async () => {
      const reason = new Error("original cancel");
      await assert.rejects(provider.query({ ...request, languageId: "typescript" }, AbortSignal.abort(reason)), error => error === reason);
      return { content: [{ type: "text", text: "completed" }] };
    } });
  const runtime = new ToolRuntime(registry, new PermissionRuntime(), undefined, undefined, root);
  try {
    const context = { sessionId: "session", turnId: "turn", cwd: "/workspace", permissionMode: "default" as const,
      permissionContext: createDefaultPermissionContext({ cwd: "/workspace" }) };
    const output = await turn.run(() => runtime.execute({ id: "original-call", name: "lookup", input: {} }, context));
    assert.equal(output.type, "success"); assert.equal(spawns, 0); assert.equal(captured.length, 0);
    const facts = active.filter(record => record.name === "lsp.query");
    assert.equal(facts.length, 2);
    assert.deepEqual(facts.map(record => (record.data.entityChange as { phase: string }).phase), ["started", "failed"]);
    assert.equal(facts[0].correlation.operationId, facts[1].correlation.operationId);
    assert.equal(facts[0].producerId, facts[1].producerId);
    const tool = active.find(record => record.name === "tool.execution")!;
    assert.equal(facts[0].correlation.parentOperationId, tool.correlation.operationId);
    assert.equal(tool.correlation.parentOperationId, "turn-op");
    for (const fact of facts) {
      assert.equal(fact.correlation.logicalCallId, "original-call"); assert.equal(fact.correlation.turnId, "turn");
      assert.equal(fact.correlation.projectId, scope.projectId); assert.equal(fact.correlation.workspaceId, scope.workspaceId);
      assert.equal(fact.correlation.actorId, scope.actorId);
    }
    const foreign: RuntimeRecord[] = [];
    await new RuntimeObservation({ ...turn.correlation, sessionId: "other-session" }, { emit: record => foreign.push(record) })
      .run(() => runtime.execute({ id: "fallback-call", name: "lookup", input: {} }, context));
    assert.equal(foreign.length, 0); assert.equal(captured.filter(record => record.name === "lsp.query").length, 2);
    assert.ok(captured.every(record => record.correlation.sessionId === "session"));
  } finally { await provider.dispose?.(); registry.dispose(); }
});

test("W3 legacy LSP observation cannot acquire trusted project identity from an ambient scope", async () => {
  const legacy: RuntimeRecord[] = [], ambient: RuntimeRecord[] = [];
  const root = new RuntimeObservation({}, { emit: record => legacy.push(record) });
  const service = root.run(() => {
    const service = new LspService();
    service.registerProvider({ id: "legacy", extensionToLanguage: { ".ts": "typescript" }, query: async () => {
      RuntimeObservation.current()?.record("diagnostic", "legacy.query"); return { kind: "hover", hover: null };
    } });
    return service;
  });
  try {
    await new RuntimeObservation({ ...scope, sessionId: "session" }, { emit: record => ambient.push(record) })
      .run(() => service.query(request));
    assert.equal(ambient.length, 0); assert.equal(legacy.length, 1);
    assert.equal(legacy[0].correlation.projectId, undefined);
    assert.equal(legacy[0].correlation.workspaceId, undefined);
    assert.equal(legacy[0].correlation.actorId, undefined);
  } finally { await service.dispose(); }
});
