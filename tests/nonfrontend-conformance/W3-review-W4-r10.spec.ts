import assert from "node:assert/strict";
import test from "node:test";
import { InProcessModuleAdapter } from "../../src/agent/modules/transport/moduleRuntime.js";
import { validateModuleMessage, type ModuleExecuteRequest } from "../../src/agent/modules/protocol.js";
import { ToolExecution } from "../../src/agent/loop/tools/toolExecution.js";
import { isAgentLoopResultUnknownError } from "../../src/agent/modules/transport/operationLedger.js";
import { executeToolBatch } from "../../src/agent/loop/tools/toolBatchStages.js";
import { ToolContextBuilder } from "../../src/agent/tools/ToolContextBuilder.js";
import { createDefaultPermissionContext } from "../../src/permission/index.js";

const request: ModuleExecuteRequest = { kind: "request", messageId: "m-original", method: "execute",
  runId: "run-original", operationId: "op-original", requestId: "request-original", payload: {} };

test("W3 R10 streaming invalid nonfinal envelope preserves prior valid history and original resolving identity", async () => {
  let effects = 0;
  const adapter = new InProcessModuleAdapter({ capabilities: { capabilitiesVersion: "2.0", methods: [{ name: "execute", profiles: ["streaming"] }] },
    async *execute() {
      effects++;
      yield { eventType: "progress", payload: { original: true } };
      yield { eventType: "invalid", payload: { leaked: true }, outcome: "invented" as never };
    } }, { moduleId: "fixture" });
  const messages = [];
  for await (const message of adapter.execute(request)) messages.push(message);
  assert.ok(messages.every(message => validateModuleMessage(message).ok));
  const events = messages.filter(message => message.kind === "event");
  assert.deepEqual(events.map(event => event.sequence), [0, 1]);
  assert.deepEqual(events.map(event => event.eventType), ["progress", "execute.result_unknown"]);
  assert.ok(events.every(event => event.runId === request.runId && event.operationId === request.operationId && event.requestId === request.requestId));
  assert.equal(JSON.stringify(messages).includes("leaked"), false);
  const status = adapter.status({ kind: "request", method: "status", messageId: "status", requestId: request.requestId });
  assert.equal(status.payload?.state, "resolving"); assert.equal(status.payload?.outcome, "result_unknown");
  assert.equal(status.payload?.operationId, request.operationId);
  assert.equal(status.payload?.runId, request.runId);
  const accepted = messages.find(message => message.kind === "response" && message.streamId)!;
  assert.equal(accepted.kind, "response");
  if (accepted.kind !== "response") return;
  const replay = adapter.resume({ kind: "request", method: "resume", messageId: "resume", streamId: accepted.streamId!,
    lastAppliedSequence: -1, previousBinding: { moduleInstanceId: adapter.moduleInstanceId, connectionGeneration: adapter.connectionGeneration } });
  assert.ok(Array.isArray(replay));
  assert.deepEqual(replay.filter(message => message.kind === "event"), events);
  for await (const _message of adapter.execute({ ...request, messageId: "duplicate" })) { /* drain duplicate refusal */ }
  assert.equal(effects, 1);
});

test("W3 R10 streaming rejects malformed event payload before history publication", async () => {
  let effects = 0;
  const adapter = new InProcessModuleAdapter({ capabilities: { capabilitiesVersion: "2.0", methods: [{ name: "execute", profiles: ["streaming"] }] },
    async *execute() { effects++; yield { eventType: "tool.result", payload: [] as never, final: true, outcome: "completed" }; } }, { moduleId: "fixture" });
  const messages = [];
  for await (const message of adapter.execute(request)) messages.push(message);
  const events = messages.filter(message => message.kind === "event");
  assert.equal(events.length, 1); assert.equal(events[0]?.outcome, "result_unknown");
  assert.equal(events[0]?.sequence, 0); assert.ok(messages.every(message => validateModuleMessage(message).ok));
  assert.equal(effects, 1);
});

test("W3 R10 unary late malformed outcome does not publish an earlier tentative success or repeat effect", async () => {
  let effects = 0;
  const adapter = new InProcessModuleAdapter({ capabilities: { capabilitiesVersion: "2.0", methods: [{ name: "execute", profiles: ["unary"] }] },
    async *execute() {
      effects++; yield { eventType: "result", payload: { tentative: true }, outcome: "completed" };
      yield { eventType: "result", payload: { invalid: true }, outcome: "invented" as never };
    } }, { moduleId: "fixture" });
  const messages = [];
  for await (const message of adapter.execute(request)) messages.push(message);
  assert.equal(messages.length, 1);
  assert.equal(messages[0]?.kind === "response" && messages[0].outcome, "result_unknown");
  assert.equal(JSON.stringify(messages).includes("tentative"), false);
  assert.equal(JSON.stringify(messages).includes("invented"), false);
  for await (const _message of adapter.execute(request)) { /* drain duplicate refusal */ }
  assert.equal(effects, 1);
});

test("W3 R10 native malformed outcome keeps uncertainty through original batch compensation fence", async () => {
  let effects = 0, observed = 0, completed = 0;
  const tools = new ToolExecution({ executeAll: async () => { effects++; return [{ type: "success" }, { type: "invented" }] as never; } },
    () => new Date(), undefined, { onToolResults() { observed++; } });
  const config = { provider: "local", model: "test", cwd: "/workspace", permissionMode: "default" as const,
    permissionContext: createDefaultPermissionContext({ cwd: "/workspace" }) };
  const wrapped = { executeToolsWithEventPump: (calls: never, context: never, input: never) =>
    tools.executeToolsWithEventPump(calls, context, input, () => { completed++; }) };
  const iterator = executeToolBatch({ config, now: () => new Date(), contextBuilder: new ToolContextBuilder(config, {}, () => new Date()), tools: wrapped as never },
    { turn: { sessionId: "s", turnId: "t", messages: [] } }, [{ id: "c", name: "fixture", input: {} }], { finishReason: "tool_call" },
    { sessionId: "s", turnId: "t", runId: "r" });
  await assert.rejects(iterator.next(), isAgentLoopResultUnknownError);
  assert.equal(effects, 1); assert.equal(observed, 0); assert.equal(completed, 0);
});
