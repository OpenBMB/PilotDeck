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
const context = { sessionId: "session", turnId: "turn", cwd: "/workspace", permissionMode: "default" as const,
  permissionContext: createDefaultPermissionContext({ cwd: "/workspace" }) };

function observation(correlation: ConstructorParameters<typeof RuntimeObservation>[0], records: RuntimeRecord[]) {
  return new RuntimeObservation(correlation, { emit: record => records.push(record) });
}

test("W2 independent LSP scope matrix refuses foreign or missing trusted fields in both directions", async () => {
  for (const field of ["projectId", "workspaceId", "actorId"] as const) {
    for (const [capturedValue, ambientValue] of [[scope[field], "foreign"], [scope[field], undefined], [undefined, scope[field]]] as const) {
      const captured: RuntimeRecord[] = [], active: RuntimeRecord[] = [];
      const root = observation({ ...scope, [field]: capturedValue, sessionId: "$project", operationId: "captured" }, captured);
      const current = observation({ ...scope, [field]: ambientValue, sessionId: "session", turnId: "turn", operationId: "ambient" }, active);
      let spawns = 0;
      const service = root.run(() => {
        const service = new LspService();
        service.registerProvider(createNodeStdioLspProvider({ id: "original", command: "unused", extensionToLanguage: { ".ts": "typescript" },
          spawn: (() => { spawns++; assert.fail("preabort cannot spawn"); }) as never }));
        return service;
      });
      const reason = new Error("original cancelled");
      try {
        await assert.rejects(current.run(() => service.query(request, AbortSignal.abort(reason))), error => error === reason);
        assert.equal(active.length, 0);
        assert.equal(captured.length, 2);
        assert.equal(spawns, 0);
        for (const fact of captured) {
          assert.equal(fact.correlation[field], capturedValue);
          assert.equal(fact.correlation.sessionId, "$project");
          assert.equal(fact.correlation.turnId, undefined);
          assert.equal(fact.correlation.logicalCallId, undefined);
        }
        assert.deepEqual(captured.map(fact => (fact.data.entityChange as { phase: string }).phase), ["started", "failed"]);
        assert.equal(captured[0].correlation.operationId, captured[1].correlation.operationId);
        assert.equal(captured[0].producerId, captured[1].producerId);
      } finally { await service.dispose(); }
    }
  }
});

test("W2 independent ToolRuntime scope selection keeps the original sink and operation parent", async () => {
  const cases = [{ captured: {}, ambient: {}, compatible: true },
    { captured: {}, ambient: { sessionId: "foreign" }, compatible: false },
    ...(["projectId", "workspaceId", "actorId"] as const).flatMap(field => [
      { captured: {}, ambient: { [field]: "foreign" }, compatible: false },
      { captured: {}, ambient: { [field]: undefined }, compatible: false },
      { captured: { [field]: undefined }, ambient: {}, compatible: false },
    ])];
  for (const scenario of cases) {
    const captured: RuntimeRecord[] = [], active: RuntimeRecord[] = [];
    const root = observation({ ...scope, sessionId: "session", operationId: "captured-op", ...scenario.captured }, captured);
    const current = observation({ ...scope, sessionId: "session", turnId: "turn", runId: "run", operationId: "turn-op", ...scenario.ambient }, active);
    const registry = new ToolRegistry();
    let executions = 0;
    registry.register({ name: "lookup", kind: "custom", description: "lookup", inputSchema: { type: "object" },
      isReadOnly: () => true, isConcurrencySafe: () => true, execute: async () => {
        executions++;
        RuntimeObservation.current()?.record("diagnostic", "original.tool.body");
        return { content: [] };
      } });
    const runtime = new ToolRuntime(registry, new PermissionRuntime(), undefined, undefined, root);
    try {
      const result = await current.run(() => runtime.execute({ id: "original-call", name: "lookup", input: {} }, context));
      assert.equal(result.type, "success");
      assert.equal(executions, 1);
      const compatible = scenario.compatible;
      const chosen = compatible ? active : captured;
      assert.equal((compatible ? captured : active).length, 0);
      const facts = chosen.filter(record => record.name === "tool.execution");
      assert.equal(facts.length, 2);
      assert.equal(facts[0].correlation.operationId, facts[1].correlation.operationId);
      assert.equal(facts[0].correlation.parentOperationId, compatible ? "turn-op" : "captured-op");
      assert.equal(facts[0].correlation.logicalCallId, "original-call");
      assert.equal(facts[0].producerId, facts[1].producerId);
      for (const record of chosen) {
        for (const field of ["projectId", "workspaceId", "actorId"] as const) {
          assert.equal(record.correlation[field], { ...scope, ...scenario.captured }[field]);
        }
      }
    } finally { registry.dispose(); }
  }
});

test("W2 independent concurrent LSP queries never replace captured observation or cross turn sinks", async () => {
  const captured: RuntimeRecord[] = [], first: RuntimeRecord[] = [], second: RuntimeRecord[] = [];
  const root = observation({ ...scope, sessionId: "$project", operationId: "captured" }, captured);
  const entered: Array<() => void> = [];
  const service = root.run(() => {
    const service = new LspService();
    service.registerProvider({ id: "gated", extensionToLanguage: { ".ts": "typescript" }, query: async () => {
      RuntimeObservation.current()?.record("diagnostic", "original.started");
      await new Promise<void>(resolve => entered.push(resolve));
      RuntimeObservation.current()?.record("diagnostic", "original.finished");
      return { kind: "hover", hover: null };
    } });
    return service;
  });
  const firstRoot = observation({ ...scope, sessionId: "one", turnId: "turn-one", operationId: "parent-one" }, first);
  const secondRoot = observation({ ...scope, sessionId: "two", turnId: "turn-two", operationId: "parent-two" }, second);
  try {
    const one = firstRoot.run(() => service.query(request));
    const two = secondRoot.run(() => service.query(request));
    assert.equal(entered.length, 2);
    entered[1](); await two;
    entered[0](); await one;
    assert.equal(captured.length, 0);
    for (const [records, sessionId, turnId, parent] of [[first, "one", "turn-one", "parent-one"], [second, "two", "turn-two", "parent-two"]] as const) {
      assert.equal(records.length, 2);
      assert.equal(records[0].correlation.operationId, records[1].correlation.operationId);
      for (const record of records) {
        assert.equal(record.correlation.sessionId, sessionId);
        assert.equal(record.correlation.turnId, turnId);
        assert.equal(record.correlation.parentOperationId, parent);
      }
    }
    assert.notEqual(first[0].correlation.operationId, second[0].correlation.operationId);
    const fallback = service.query(request); entered[2](); await fallback;
    assert.equal(captured.length, 2);
    assert.ok(captured.every(record => record.correlation.sessionId === "$project" && record.correlation.turnId === undefined));
  } finally { entered.forEach(resolve => resolve()); await service.dispose(); }
});

test("W2 independent failing active observation sink cannot replace a successful original tool result", async () => {
  let emitted = 0, executions = 0;
  const root = new RuntimeObservation({ ...scope, sessionId: "$project" }, { emit: () => assert.fail("compatible current sink owns delivery") });
  const active = new RuntimeObservation({ ...scope, sessionId: "session", operationId: "turn" }, {
    emit: () => { emitted++; throw new Error("observation unavailable"); },
  });
  const registry = new ToolRegistry();
  registry.register({ name: "lookup", kind: "custom", description: "lookup", inputSchema: { type: "object" },
    isReadOnly: () => true, isConcurrencySafe: () => true, execute: async () => { executions++; return { content: [{ type: "text", text: "original" }] }; } });
  try {
    const runtime = new ToolRuntime(registry, new PermissionRuntime(), undefined, undefined, root);
    const result = await active.run(() => runtime.execute({ id: "original-call", name: "lookup", input: {} }, context));
    assert.equal(result.type, "success");
    assert.deepEqual(result.content, [{ type: "text", text: "original" }]);
    assert.equal(executions, 1);
    assert.equal(emitted, 2);
    assert.equal(active.droppedRecords, 2);
  } finally { registry.dispose(); }
});
