import assert from "node:assert/strict";
import test from "node:test";
import { AgentHandle } from "../../src/agent/scope/AgentHandle.js";
import { AgentSession } from "../../src/agent/session/AgentSession.js";
import { TurnRunner } from "../../src/agent/turn/TurnRunner.js";
import { InMemoryTranscriptWriter } from "../../src/session/transcript/InMemoryTranscriptWriter.js";
import { AgentLoopExtensionRegistry } from "../../src/agent/modules/transport/agentLoopExtensions.js";
import { withInvocationAccounting } from "../../src/agent/modules/llm/accountingModelInvokerPort.js";
import { createHostModelInvokerPort } from "../../src/agent/modules/llm/hostModelInvokerPort.js";

for (const code of ["AGENT_LOOP_RESULT_UNKNOWN", "RESULT_UNKNOWN"]) {
  test(`W4 original input durability ${code} remains fenced through canonical error wrapping`, async () => {
    const original = Object.assign(new Error("uncertain original append"), { code });
    const writer = new InMemoryTranscriptWriter();
    writer.recordAcceptedInput = () => { throw original; };
    let calls = 0;
    const handle = new AgentHandle(new AgentSession({ sessionId: "w4-diagnostic", turnRunner: new TurnRunner({
      snapshotFileState: () => ({}), async *run() { calls++; throw new Error("Must not execute"); },
    }, writer) }));
    const events: string[] = [];
    try {
      await assert.rejects(async () => {
        for await (const event of handle.submit({ type: "text", text: "input" }, { turnId: "turn" })) events.push(event.type);
      }, (error: unknown) => {
        assert.equal((error as { code?: string }).code, "AGENT_LOOP_RESULT_UNKNOWN");
        assert.equal((error as Error).cause, original);
        return true;
      });
      assert.equal(calls, 0);
      assert.equal(events.includes("turn_completed"), false);
      assert.equal(writer.entries.some(entry => entry.type === "turn_result"), false);
      assert.equal(handle.inFlight, 0);
      assert.equal(handle.snapshot().currentTurnId, undefined);
    } finally { await handle.dispose(); }
  });
}

for (const primary of [false, true]) {
  test(`W4 model finalization retains original failures and settles once (primary=${primary})`, async () => {
    const main = new Error("primary");
    const cleanup = new Error("cleanup");
    const settlement = new Error("settlement");
    let settlements = 0;
    const port = withInvocationAccounting({
      prepare: async ({ request }) => ({ request, provider: "p", model: "m" }),
      stream: () => ({ [Symbol.asyncIterator]: () => ({
        async next() { if (primary) throw main; return { done: false, value: { type: "text_delta" as const, text: "partial" } }; },
        async return() { throw cleanup; },
      }) }),
      async settleInvocation() { settlements++; throw settlement; },
    });
    const context = { sessionId: "s", turnId: "t", runId: "r", invocationId: "i" };
    const prepared = await port.prepare({ request: { provider: "p", model: "m", messages: [] }, context });
    await assert.rejects(async () => { for await (const _ of port.stream({ prepared, context })) break; }, error => {
      assert.ok(error instanceof AggregateError);
      assert.deepEqual(error.errors, primary ? [main, cleanup, settlement] : [cleanup, settlement]);
      assert.equal(error.cause, primary ? main : cleanup);
      return true;
    });
    assert.equal(settlements, 1);
  });
}

test("W4 materialization rejects a foreign or cloned capability without dispatch", async () => {
  let dispatches = 0;
  const request = { provider: "p", model: "m", messages: [] };
  const client = async () => {
    dispatches++;
    return { kind: "response" as const, messageId: "response", inReplyTo: "request", ok: true, payload: { request } };
  };
  const port = createHostModelInvokerPort(client, { methods: ["materialize_prepared_request"] });
  const other = createHostModelInvokerPort(client, { methods: ["materialize_prepared_request"] });
  const prepared = await port.prepare({ request, context: { sessionId: "s", turnId: "t", runId: "r" } });
  await port.materializePreparedRequest!({ ...prepared }, request);
  assert.equal(dispatches, 1);
  await assert.rejects(other.materializePreparedRequest!({ ...prepared }, request), /original host capability/);
  await assert.rejects(port.materializePreparedRequest!(structuredClone(prepared), request), /not bound|original host capability/);
  assert.equal(dispatches, 1);
});

test("W4 every extension disposal caller waits for original cleanup", async () => {
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  let cleaning = false;
  const registry = new AgentLoopExtensionRegistry([{
    key: "w4", parseInput: value => value,
    bindTurn: (_value, context) => ({ modules: context.modules, async dispose() { cleaning = true; await gate; } }),
  }]);
  const binding = await registry.bindTurn({ turn: { sessionId: "s", turnId: "t", messages: [] }, extensions: { w4: {} } }, {
    turn: { sessionId: "s", turnId: "t", runId: "r", operationId: "o" }, modules: {} as never,
  });
  const first = Promise.resolve(binding.dispose!());
  let secondSettled = false;
  const second = Promise.resolve(binding.dispose!()).then(() => { secondSettled = true; });
  try {
    await Promise.resolve();
    await Promise.resolve();
    assert.equal(cleaning, true);
    assert.equal(secondSettled, false, "A repeated dispose cannot report release before original cleanup");
  } finally { release(); await Promise.all([first, second]); }
});
