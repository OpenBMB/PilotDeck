import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { createHostCapabilityToolPort } from "../../../src/agent/modules/capability/hostToolPort.js";
import { createDurableElicitationChannel } from "../../../src/agent/modules/interaction/durableElicitationChannel.js";
import { createHostAgentEventBridge } from "../../../src/agent/modules/events/hostAgentEventBridge.js";
import { logLoopCatch } from "../../../src/agent/loop/catchLogging.js";
import { LlmMemoryExtractor } from "../../../src/context/memory/edgeclaw-memory-core/src/core/skills/llm-extraction.js";

for (const batch of [false, true]) {
  test(`tool ${batch ? "batch" : "single"} logging survives hostile code getter and preserves unknown cause`, async t => {
    const writes: string[] = [];
    t.mock.method(process.stdout, "write", () => { assert.fail("unexpected stdout"); });
    t.mock.method(process.stderr, "write", (value: string | Uint8Array) => { writes.push(String(value)); return true; });
    const getterFailure = new Error("diagnostic getter failed");
    const original = { outcome: "result_unknown", get code() { throw getterFailure; } };
    const port = createHostCapabilityToolPort(async () => { throw original; }, {
      tools: [], methods: batch ? ["execute_batch"] : ["execute"],
    });
    await assert.rejects(port.executeAll([{ id: "tool", name: "test", input: {} }], {} as never, {
      sessionId: "session", turnId: "turn", runId: "run", operationId: "operation",
    }), error => error instanceof Error && error.cause === original && (error as Error & { code: string }).code === "RESULT_UNKNOWN");
    assert.equal(writes.length, 1);
    const entry = JSON.parse(writes[0]!);
    assert.equal(entry.level, "warn");
    assert.equal(entry.operation, batch ? "host-tool:batch-transport" : "host-tool:transport");
    assert.equal(writes[0]!.includes(getterFailure.message), false);
  });

  test(`tool ${batch ? "batch" : "single"} aborted transport keeps debug logging and cancellation`, async t => {
    const writes: string[] = [];
    t.mock.method(process.stderr, "write", (value: string | Uint8Array) => { writes.push(String(value)); return true; });
    const aborts: string[] = [];
    const port = createHostCapabilityToolPort(async () => { throw { code: "MODULE_ABORTED" }; }, {
      tools: [], methods: batch ? ["execute_batch"] : ["execute"], onAbort: reason => { aborts.push(reason); },
    });
    await assert.rejects(port.executeAll([{ id: "tool", name: "test", input: {} }], {} as never, {
      sessionId: "session", turnId: "turn", runId: "run", operationId: "operation",
    }), { message: "Tool execution cancelled." });
    assert.deepEqual(aborts, ["tool_cancelled"]);
    assert.equal(writes.length, 1);
    assert.equal(JSON.parse(writes[0]!).level, "debug");
  });

  test(`tool ${batch ? "batch" : "single"} transport failure logs once and keeps the failure result`, async t => {
    const writes: string[] = [];
    t.mock.method(process.stdout, "write", () => { assert.fail("unexpected stdout"); });
    t.mock.method(process.stderr, "write", (value: string | Uint8Array) => { writes.push(String(value)); return true; });
    const port = createHostCapabilityToolPort(async () => { throw new Error("private business error"); }, {
      tools: [], methods: batch ? ["execute_batch"] : ["execute"],
    });
    const result = await port.executeAll([{ id: "tool", name: "test", input: {} }], {} as never, {
      sessionId: "session", turnId: "turn", runId: "run", operationId: "operation",
    });
    assert.equal(result.length, 1);
    assert.equal(writes.length, 1);
    const entry = JSON.parse(writes[0]!);
    assert.equal(entry.level, "warn");
    assert.equal(entry.operation, batch ? "host-tool:batch-transport" : "host-tool:transport");
    assert.equal(entry.operationId, "operation");
    assert.equal(writes.join("").includes("private business error"), false);
  });
}

test("elicitation logs delegate and failed receipt separately and preserves the original error", async t => {
  const writes: string[] = [];
  t.mock.method(process.stderr, "write", (value: string | Uint8Array) => { writes.push(String(value)); return true; });
  const original = new Error("private question failure");
  const channel = createDurableElicitationChannel({ async askUser() { throw original; } }, {
    async recordQuestionStarted() {},
    async recordQuestionFailed() { throw new Error("private receipt failure"); },
  } as never, { sessionId: "session", uuid: () => "operation" });
  await assert.rejects(channel.askUser({ toolCallId: "turn", toolName: "ask", questions: [] }), error => error === original);
  assert.deepEqual(writes.map(value => JSON.parse(value).operation), ["elicitation:ask-user", "elicitation:failure-receipt"]);
  assert.equal(writes.every(value => JSON.parse(value).sessionId === "session"), true);
  assert.equal(writes.join("").includes("private"), false);
});

test("event bridge logs a failed delivery and continues in order", async t => {
  const writes: string[] = [];
  t.mock.method(process.stderr, "write", (value: string | Uint8Array) => { writes.push(String(value)); return true; });
  let calls = 0;
  const bridge = createHostAgentEventBridge(async () => {
    calls += 1;
    if (calls === 1) throw new Error("private event failure");
    return { kind: "response", messageId: "response", inReplyTo: "call", ok: true };
  }, { runId: "run", operationId: "operation" });
  for (let i = 0; i < 2; i++) bridge.emitter({ type: "warning", sessionId: "session", turnId: "turn", code: "test", message: "test" });
  await bridge.flush();
  assert.equal(calls, 2);
  assert.equal(writes.length, 1);
  assert.equal(JSON.parse(writes[0]!).operation, "host-agent-event:delivery");
  assert.equal(writes[0]!.includes("private"), false);
});

test("loop helper keeps severity, filters fields and survives hostile getters and stderr failure", t => {
  const writes: string[] = [];
  t.mock.method(process.stdout, "write", () => { assert.fail("unexpected stdout"); });
  t.mock.method(process.stderr, "write", (value: string | Uint8Array) => { writes.push(String(value)); return true; });
  const hostile = { get name() { throw new Error("private"); }, code: "SAFE_CODE", message: "private" };
  logLoopCatch("test.helper", hostile, "debug", { sessionId: "session", payload: "private" });
  const entry = JSON.parse(writes[0]!);
  assert.equal(entry.level, "debug");
  assert.deepEqual(entry.error, { code: "SAFE_CODE", thrownType: "object" });
  assert.equal(entry.sessionId, "session");
  assert.equal(writes[0]!.includes("private"), false);
  t.mock.method(process.stderr, "write", () => { throw new Error("stderr failed"); });
  assert.doesNotThrow(() => logLoopCatch("test.helper", hostile));
});

test("memory helper falls back to fixed stderr when its injected logger fails without replacing the call error", async t => {
  const writes: string[] = [];
  t.mock.method(process.stdout, "write", () => { assert.fail("unexpected stdout"); });
  t.mock.method(process.stderr, "write", (value: string | Uint8Array) => { writes.push(String(value)); return true; });
  const original = new Error("private model failure");
  const extractor = new LlmMemoryExtractor({
    agents: { defaults: { model: { primary: "native/model" } } },
    models: { providers: { native: { models: [{ id: "model" }] } } },
  }, undefined, { warn() { throw new Error("private logger failure"); } });
  await assert.rejects(extractor.decideFileMemoryRoute({ query: "recall", modelCall: async () => { throw original; },
    modelExecution: { sessionId: "session", turnId: "turn", runId: "run", operationId: "operation" } }), error => error === original);
  assert.deepEqual(writes, ["edgeclaw-memory logging failed\n", "edgeclaw-memory logging failed\n"]);
});

test("UI helper filters hostile errors and its fallback never replaces the original UI outcome", () => {
  const source = readFileSync(new URL("../../../src/context/memory/edgeclaw-memory-core/ui-source/app.js", import.meta.url), "utf8");
  const helper = source.slice(source.indexOf("function logUiCatch("), source.indexOf("function normalizeSettingsUnit("));
  const calls: unknown[][] = [];
  const log = runInNewContext(`${helper}; logUiCatch`, { console: { warn(...args: unknown[]) {
    calls.push(args);
    if (calls.length === 1) throw new Error("logger failure");
  } } });
  assert.doesNotThrow(() => log("test", { get name() { throw new Error("private"); }, message: "private" }));
  assert.equal(calls.length, 2);
  assert.deepEqual(calls[1], ["edgeclaw-memory-ui logging failed"]);
  assert.equal(JSON.stringify(calls).includes("private"), false);
});
