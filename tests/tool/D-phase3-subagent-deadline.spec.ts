import assert from "node:assert/strict";
import test from "node:test";

import { createAgentTool } from "../../src/tool/builtin/agent.js";
import {
  createSendMessageTool,
  createSubagentContinuationTool,
  type SubagentContinuationPort,
  type SubagentFollowupPortRequest,
  type SubagentStartPortRequest,
} from "../../src/tool/builtin/subagentContinuation.js";
import type { PilotDeckSubagentForkApi, PilotDeckToolRuntimeContext } from "../../src/tool/protocol/types.js";
import { DEFAULT_SUBAGENT_TIMEOUT_MS } from "../../src/tool/protocol/subagentTimeout.js";

const deadline = "2026-10-22T00:00:00.000Z";
const input = { description: "Inspect runtime", prompt: "Inspect the runtime." };

test("continuation start and followup copy the parent deadline and configured timeout without inventing either", async () => {
  const starts: SubagentStartPortRequest[] = [];
  const followups: SubagentFollowupPortRequest[] = [];
  const admission = { childSessionId: "child", itemId: "item", turnId: "child-turn" };
  const port: SubagentContinuationPort = {
    async start(request) { starts.push(request); return admission; },
    async followup(request) { followups.push(request); return admission; },
  };
  const context = {
    sessionId: "parent", turnId: "parent-turn", operationDeadline: deadline,
    subagentTimeoutMs: 125, abortSignal: new AbortController().signal,
  } as PilotDeckToolRuntimeContext;
  const start = createSubagentContinuationTool(port);
  const followup = createSendMessageTool(port);
  const message = { subagent_id: "child", message: "Continue." };
  await start.execute(input, context);
  await followup.execute(message, context);
  const absent = { ...context, operationDeadline: undefined, subagentTimeoutMs: undefined };
  await start.execute(input, absent);
  await followup.execute(message, absent);
  const timeoutOnly = { ...context, operationDeadline: undefined };
  await start.execute(input, timeoutOnly);
  await followup.execute(message, timeoutOnly);

  for (const requests of [starts, followups]) {
    assert.equal(requests[0]?.operationDeadline, deadline);
    assert.equal(requests[0]?.timeoutMs, 125);
    assert.equal(requests[0]?.abortSignal, context.abortSignal);
    assert.equal(Object.hasOwn(requests[1]!, "operationDeadline"), false);
    assert.equal(Object.hasOwn(requests[1]!, "timeoutMs"), false);
    assert.equal(Object.hasOwn(requests[2]!, "operationDeadline"), false);
    assert.equal(requests[2]?.timeoutMs, 125);
  }
});

test("agent full and background forks retain the parent absolute deadline alongside the existing relative timeout", async () => {
  const forks: Parameters<PilotDeckSubagentForkApi["fork"]>[0][] = [];
  const launches: Parameters<NonNullable<PilotDeckSubagentForkApi["launchBackground"]>>[0][] = [];
  const api: PilotDeckSubagentForkApi = {
    depth: 0, maxSubagentDepth: 2,
    listDefinitions: () => [{ id: "general-purpose", description: "Inspect" }],
    isAllowedDefinition: () => true,
    isBackgroundDefinition: (id) => id === "background",
    async fork(request) {
      forks.push(request);
      return { markdown: "done", usage: { inputTokens: 0, outputTokens: 0 }, turns: 1, durationMs: 0 };
    },
    async launchBackground(request) { launches.push(request); return { taskId: "task" }; },
  };
  const context = {
    sessionId: "parent", turnId: "parent-turn", subagent: api,
    operationDeadline: deadline, subagentTimeoutMs: 125,
    abortSignal: new AbortController().signal,
  } as PilotDeckToolRuntimeContext;
  const tool = createAgentTool({ uuid: () => "child" });
  await tool.execute(input, context);
  await tool.execute({ ...input, subagent_type: "background" }, context);
  const absent = { ...context, operationDeadline: undefined, subagentTimeoutMs: undefined };
  await tool.execute(input, absent);
  await tool.execute({ ...input, subagent_type: "background" }, absent);

  for (const requests of [forks, launches]) {
    assert.equal(requests[0]?.operationDeadline, deadline);
    assert.equal(requests[0]?.timeoutMs, 125);
    assert.equal(Object.hasOwn(requests[1]!, "operationDeadline"), false);
    assert.equal(requests[1]?.timeoutMs, DEFAULT_SUBAGENT_TIMEOUT_MS);
  }
  assert.equal(forks[0]?.abortSignal, context.abortSignal);
});
