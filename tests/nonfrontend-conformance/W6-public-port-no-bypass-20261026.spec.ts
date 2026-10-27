import assert from "node:assert/strict";
import test from "node:test";
import { createHostCapabilityToolPort } from "../../src/agent/modules/capability/hostToolPort.js";
import { createHostPlanTodoPort } from "../../src/agent/modules/capability/hostPlanTodoPort.js";
import { createPlanTodoSnapshot } from "../../src/plan-todo/projection/PlanTodoProjection.js";

test("unknown ToolPort result makes one public call without local execution or retry", async () => {
  let calls = 0, localExecutions = 0;
  const port = createHostCapabilityToolPort(async () => {
    calls++;
    return { kind: "response", messageId: "unknown", inReplyTo: "call", ok: false, final: true,
      outcome: "result_unknown", code: "RESULT_UNKNOWN", error: { code: "RESULT_UNKNOWN", message: "owner ACK lost" } };
  }, { tools: [{ name: "write", description: "write", kind: "custom", inputSchema: { type: "object" },
    isReadOnly: () => false, isConcurrencySafe: () => false,
    execute: async () => { localExecutions++; return { content: [] }; } }] });
  await assert.rejects(port.executeAll([{ id: "one", name: "write", input: {} }], {
    sessionId: "s", turnId: "t", cwd: "/tmp", permissionMode: "default",
    permissionContext: { mode: "default", rules: { allow: [], deny: [], ask: [] }, cwd: "/tmp",
      additionalWorkingDirectories: [], canPrompt: false, bypassAvailable: false },
  }, { sessionId: "s", turnId: "t", runId: "r" }), error => (error as { code?: string }).code === "RESULT_UNKNOWN");
  assert.deepEqual({ calls, localExecutions }, { calls: 1, localExecutions: 0 });
});

test("refused PlanTodo public mutation preserves owner snapshot without optimistic local transition", async () => {
  let reads = 0, writes = 0;
  const port = createHostPlanTodoPort(async request => {
    if (request.payload.method === "read") {
      reads++;
      return { kind: "response", messageId: "read", inReplyTo: request.requestId, ok: true,
        payload: { snapshot: createPlanTodoSnapshot() } };
    }
    writes++;
    return { kind: "response", messageId: "refused", inReplyTo: request.requestId, ok: false,
      code: "OWNER_REFUSED", error: { message: "original owner refused persistence" } };
  }, { runId: "r", operationId: "op" });
  await port.initialize("s", "t");
  const handle = port.forSession("s"), before = handle.getSnapshot();
  await assert.rejects(handle.writeTodos([{ content: "must not publish", status: "pending" }],
    { turnId: "t" }), /original owner refused persistence/);
  assert.deepEqual(handle.getSnapshot(), before);
  assert.deepEqual({ reads, writes }, { reads: 1, writes: 1 });
});
