import assert from "node:assert/strict";
import test from "node:test";

import {
  createSubagentContinuationTool,
  type SubagentContinuationPort,
  type SubagentStartPortRequest,
} from "../../src/tool/builtin/subagentContinuation.js";
import type { PilotDeckToolRuntimeContext } from "../../src/tool/protocol/types.js";

test("continuation tool forwards the original call identity and leaves missing identities unkeyed", async () => {
  const requests: SubagentStartPortRequest[] = [];
  const port: SubagentContinuationPort = {
    async start(request) {
      requests.push(request);
      return { childSessionId: "child", itemId: "item", turnId: "child-turn" };
    },
    async followup() {
      throw new Error("unexpected followup");
    },
  };
  const tool = createSubagentContinuationTool(port);
  const input = { description: "Inspect runtime", prompt: "Inspect the runtime composition." };
  const context = {
    sessionId: "parent",
    turnId: "parent-turn",
    currentToolCallId: "original-call",
    execution: {
      sessionId: "parent",
      turnId: "parent-turn",
      runId: "parent-run",
      operationId: "parent-operation",
    },
    abortSignal: new AbortController().signal,
  } as PilotDeckToolRuntimeContext;

  await tool.execute(input, context);
  await tool.execute({ ...input }, { ...context, abortSignal: new AbortController().signal });
  await tool.execute(input, { ...context, currentToolCallId: "independent-call" });
  await tool.execute(input, { ...context, currentToolCallId: undefined });
  await tool.execute(input, { ...context, currentToolCallId: undefined });
  await tool.execute(input, { ...context, turnId: "another-turn", execution: undefined });
  await tool.execute(input, {
    ...context,
    execution: { ...context.execution!, runId: "another-run" },
  });
  await tool.execute(input, {
    ...context,
    execution: { ...context.execution!, operationId: "another-operation" },
  });

  assert.equal(requests.length, 8);
  assert.equal(requests[0]?.requestId, "original-call");
  assert.equal(requests[1]?.requestId, "original-call");
  assert.equal(requests[2]?.requestId, "independent-call");
  assert.equal(Object.hasOwn(requests[3]!, "requestId"), false);
  assert.equal(Object.hasOwn(requests[4]!, "requestId"), false);
  assert.equal(Object.hasOwn(requests[3]!, "requestScope"), false);
  assert.equal(Object.hasOwn(requests[4]!, "requestScope"), false);
  const originalScope = {
    turnId: "parent-turn",
    runId: "parent-run",
    operationId: "parent-operation",
  };
  assert.deepEqual(requests[0]?.requestScope, originalScope);
  assert.deepEqual(requests[1]?.requestScope, originalScope);
  assert.notEqual(requests[0]?.requestScope, requests[1]?.requestScope);
  assert.deepEqual(requests[5]?.requestScope, { turnId: "another-turn" });
  assert.deepEqual(requests[6]?.requestScope, { ...originalScope, runId: "another-run" });
  assert.deepEqual(requests[7]?.requestScope, { ...originalScope, operationId: "another-operation" });
  for (const request of requests.slice(5)) assert.equal(request.requestId, "original-call");
  assert.equal(requests[0]?.abortSignal, context.abortSignal);
  assert.notEqual(requests[1]?.abortSignal, context.abortSignal);
  for (const request of requests) {
    assert.equal(request.label, input.description);
    assert.equal(request.definitionId, "general-purpose");
    assert.equal(request.prompt, input.prompt);
    assert.equal(Object.hasOwn(request, "parentSessionId"), false);
  }
});
