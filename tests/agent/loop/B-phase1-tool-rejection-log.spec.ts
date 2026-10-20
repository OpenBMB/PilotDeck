import assert from "node:assert/strict";
import test from "node:test";
import { ToolExecution, type ToolBatchExecution } from "../../../src/agent/loop/tools/toolExecution.js";
import type { PilotDeckToolResult } from "../../../src/tool/index.js";
import type { AgentEvent } from "../../../src/agent/protocol/events.js";

const identity: ToolBatchExecution = { sessionId: "session", turnId: "turn", runId: "run" };

for (const cancelled of [false, true]) {
  test(`tool rejection logs once at ${cancelled ? "debug" : "warn"} and throws the original error`, async t => {
    const writes: string[] = [];
    t.mock.method(process.stdout, "write", () => { assert.fail("unexpected stdout"); });
    t.mock.method(process.stderr, "write", (value: string | Uint8Array) => { writes.push(String(value)); return true; });
    const failure = new Error("private tool failure");
    const controller = new AbortController();
    let completed = 0;
    const tools = new ToolExecution({ executeAll: async () => {
      if (cancelled) controller.abort(failure);
      throw failure;
    } }, () => new Date(0));
    const stream = tools.executeToolsWithEventPump([], {} as never, { ...identity, abortSignal: controller.signal }, () => { completed++; });
    await assert.rejects(stream.next(), error => error === failure);
    assert.equal(completed, 0);
    assert.equal(writes.length, 1);
    const entry = JSON.parse(writes[0]!);
    assert.equal(entry.operation, "agent-loop:tool-execution-rejected");
    assert.equal(entry.level, cancelled ? "debug" : "warn");
    assert.equal(entry.sessionId, identity.sessionId);
    assert.equal(entry.turnId, identity.turnId);
    assert.equal(entry.runId, identity.runId);
    assert.equal(writes[0]!.includes(failure.message), false);
  });
}

for (const unknown of [false, true]) {
  test(`early closure waits for late ${unknown ? "unknown" : "ordinary"} rejection and keeps the original closure outcome`, { timeout: 5000 }, async t => {
    const writes: string[] = [];
    t.mock.method(process.stderr, "write", (value: string | Uint8Array) => {
      const entry = String(value);
      if (entry.startsWith('{"operation":"agent-loop:tool-execution-rejected"')) writes.push(entry);
      return true;
    });
    const failure = Object.assign(new Error("late failure"), unknown ? { code: "RESULT_UNKNOWN" } : {});
    let reject!: (error: unknown) => void;
    const pending = new Promise<PilotDeckToolResult[]>((_resolve, fail) => { reject = fail; });
    const progress: AgentEvent = { type: "tool_progress", sessionId: "session", turnId: "turn", toolCallId: "call", toolName: "tool", message: "running", createdAt: "now" };
    let emitted = false;
    let completed = 0;
    const tools = new ToolExecution({ executeAll: () => pending }, () => new Date(0), { drain() {
      if (emitted) return [];
      emitted = true;
      return [progress];
    } });
    const stream = tools.executeToolsWithEventPump([], {} as never, identity, () => { completed++; });
    assert.equal((await stream.next()).value, progress);
    let closed = false;
    const closing = stream.return([]).then(value => { closed = true; return value; }, error => { closed = true; return error; });
    try {
      await new Promise<void>(resolve => setImmediate(resolve));
      assert.equal(closed, false);
      assert.equal(writes.length, 0);
      reject(failure);
      const result = await closing;
      if (unknown) assert.equal(result, failure);
      else assert.deepEqual(result, { done: true, value: [] });
      assert.equal(completed, 0);
      assert.equal(writes.length, 1);
      assert.equal(JSON.parse(writes[0]!).level, "warn");
    } finally { reject(failure); await closing; }
  });
}

test("hostile cancellation getter cannot replace the original tool failure during log selection", async t => {
  const writes: string[] = [];
  t.mock.method(process.stderr, "write", (value: string | Uint8Array) => { writes.push(String(value)); return true; });
  const failure = new Error("original failure");
  const input = { ...identity, get abortSignal(): AbortSignal { throw new Error("getter failure"); } };
  const tools = new ToolExecution({ executeAll: async () => { throw failure; } }, () => new Date(0));
  await assert.rejects(tools.executeToolsWithEventPump([], {} as never, input).next(), error => error === failure);
  assert.equal(writes.length, 1);
  assert.equal(JSON.parse(writes[0]!).level, "warn");
});
