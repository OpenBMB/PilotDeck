import assert from "node:assert/strict";
import test from "node:test";
import { AgentLoop } from "../../../src/agent/loop/AgentLoop.js";
import { createSidecarAgentTurnCapabilities } from "../../../src/agent/runtime/createSidecarAgentTurnCapabilities.js";
import type { AgentRuntimeConfig } from "../../../src/agent/runtime/AgentRuntimeConfig.js";
import { createDefaultPermissionContext } from "../../../src/permission/index.js";
import { AgentLoopResultUnknownError } from "../../../src/agent/modules/transport/operationLedger.js";
import type { LoopPlugin } from "../../../src/agent/loop/plugins/protocol.js";
import type { ModelExecutionContext } from "../../../src/agent/modules/protocol.js";
import { invocationAccounting, type ModelInvocationAccounting } from "../../../src/model/protocol/accounting.js";

for (const cancelled of [false, true]) {
  for (const shape of ["throw", "aggregate", "event"] as const) {
    test(`model ${shape} unknown cannot admit a new recovery step (cancelled=${cancelled})`, async () => {
      const controller = new AbortController();
      const unknown = new AgentLoopResultUnknownError("original request needs owner reconciliation");
      const failure = shape === "aggregate" ? new AggregateError([unknown, new Error("cleanup failed")], "cleanup", { cause: unknown }) : unknown;
      let sends = 0;
      let hooks = 0;
      const plugin: LoopPlugin = { id: "retry-probe", apiVersion: 2, create: () => ({ hooks: {
        afterModel: () => { hooks++; return {}; },
        afterInvocation: () => { hooks++; return { decision: { type: "retry", reason: "must not bypass unknown" } }; },
        modelError: () => { hooks++; return { decision: { type: "retry", reason: "must not bypass unknown" } }; },
      } }) };
      const config = configuration([plugin]);
      const loop = new AgentLoop(config, createSidecarAgentTurnCapabilities(config, { ports: {
        model: { prepare: async ({ request }) => ({ request, provider: "p", model: "m" }), async *stream() {
          sends++;
          assert.equal(sends, 1, "unknown must not start a new invocation");
          if (cancelled && shape !== "event") controller.abort(new Error("cancel races unknown"));
          if (shape === "event") yield { type: "error", error: { code: "AGENT_LOOP_RESULT_UNKNOWN", provider: "p", protocol: "openai",
            message: "original request needs owner reconciliation", retryable: true, streamInterruption: { phase: "empty" } } };
          else throw failure;
        } }, toolExecution: { list: () => [], executeAll: async () => [] },
      } }), [plugin]);
      const events: string[] = [];
      await assert.rejects(async () => {
        for await (const event of loop.run({ turn: { sessionId: "s", turnId: "t", messages: [] },
          policy: { maxTurns: 2 }, execution: { abortSignal: controller.signal } })) {
          events.push(event.type);
          if (cancelled && shape === "event" && event.type === "model_event") controller.abort(new Error("cancel after unknown delivered"));
        }
      }, error => shape === "event" ? (error as { code?: string }).code === "AGENT_LOOP_RESULT_UNKNOWN" : error === failure);
      assert.equal(sends, 1);
      assert.equal(hooks, 0);
      assert.equal(events.includes("turn_continued"), false);
      assert.equal(events.includes("turn_completed"), false);
    });
  }
}

for (const maxTurns of [undefined, 2]) {
  test(`M06 stream recovery uses its existing bound and passes native attempt facts (maxTurns=${maxTurns})`, async () => {
    const f = recoveryFixture();
    const output = await drain(f.loop.run({ turn: { sessionId: "s", turnId: "t", messages: [] }, policy: { maxTurns } }));
    const steps = maxTurns ?? 3;
    assert.equal(f.contexts.length, steps);
    assert.equal(new Set(f.contexts.map(context => context.invocationId)).size, steps);
    assert.equal(output.result.type, "error");
    assert.equal(f.facts.length, steps);
    for (const fact of f.facts) {
      assert.equal(fact.coverage, "attempts");
      assert.deepEqual(fact.attempts.map(attempt => attempt.attemptId), [1, 2].map(attempt => `${fact.invocationId}:${attempt}`));
      assert.deepEqual(fact.attempts.map(attempt => attempt.usage?.totalTokens), [1, 2]);
    }
    assert.equal(output.result.usage.totalTokens, steps * 3);
  });
}

test("cancel at the new-step boundary admits no further model send", async () => {
  const f = recoveryFixture();
  const controller = new AbortController();
  const iterator = f.loop.run({ turn: { sessionId: "s", turnId: "t", messages: [] }, execution: { abortSignal: controller.signal } });
  let output;
  while (true) {
    const next = await iterator.next();
    if (next.done) { output = next.value; break; }
    if (next.value.type === "turn_continued") controller.abort(new Error("cancel at recovery boundary"));
  }
  assert.equal(output.result.type, "aborted");
  assert.equal(f.contexts.length, 1);
  assert.equal(f.facts.length, 1);
});

test("a surfaced retryable transport error cannot trigger a generic M06 resend", async () => {
  let sends = 0;
  let facts = 0;
  const config = configuration();
  const loop = new AgentLoop(config, createSidecarAgentTurnCapabilities(config, { ports: {
    model: { prepare: async ({ request }) => ({ request, provider: "p", model: "m" }),
      async *stream() { sends++; yield { type: "error", error: { provider: "p", protocol: "openai", code: "rate_limit_error",
        message: "transport retry budget exhausted", retryable: true } }; },
      async settleInvocation({ context }) { facts++; return invocationAccounting(context.invocationId!, []); },
    }, toolExecution: { list: () => [], executeAll: async () => [] },
  } }));
  const output = await drain(loop.run({ turn: { sessionId: "s", turnId: "t", messages: [] } }));
  assert.equal(output.result.type, "error");
  assert.equal(sends, 1);
  assert.equal(facts, 1);
});

test("the original absolute deadline stops a later recovery step before sending", async t => {
  const now = Date.now();
  t.mock.timers.enable({ apis: ["Date"], now });
  const f = recoveryFixture();
  const iterator = f.loop.run({ turn: { sessionId: "s", turnId: "t", messages: [] },
    execution: { identity: { runId: "r", operationDeadline: new Date(now + 10_000).toISOString() } } });
  await assert.rejects(async () => {
    while (true) {
      const next = await iterator.next();
      if (next.done) break;
      if (next.value.type === "turn_continued") t.mock.timers.tick(10_001);
    }
  }, (error: { code?: string }) => error.code === "DEADLINE_EXCEEDED");
  assert.equal(f.contexts.length, 1);
  assert.equal(f.facts.length, 1);
});

function recoveryFixture() {
  const contexts: ModelExecutionContext[] = [];
  const facts: ModelInvocationAccounting[] = [];
  const config = configuration();
  const loop = new AgentLoop(config, createSidecarAgentTurnCapabilities(config, {
    ports: { model: {
      prepare: async ({ request }) => ({ request, provider: "p", model: "m" }),
      async *stream({ context }) {
        contexts.push({ ...context });
        yield { type: "usage", usage: { inputTokens: 1, outputTokens: 2, totalTokens: 3 } };
        yield { type: "text_delta", text: "partial" };
        yield { type: "error", error: { provider: "p", protocol: "openai", code: "connection_reset", message: "known interrupted response",
          retryable: true, streamInterruption: { phase: "text" } } };
      },
      async settleInvocation({ context }) {
        const fact = invocationAccounting(context.invocationId!, [1, 2].map(attempt => ({ attemptId: `${context.invocationId}:${attempt}`,
          provider: "p", model: "m", status: "failed", usage: { totalTokens: attempt }, usageSource: "provider", costSource: "unknown" })));
        return fact;
      },
    }, toolExecution: { list: () => [], executeAll: async () => [] } },
    lifecycle: { async dispatch(input) {
      if (input.event === "PostModelInvocation" && input.payload?.accounting) facts.push(structuredClone(input.payload.accounting) as ModelInvocationAccounting);
      return { messages: [], effects: [], events: [], blockingErrors: [], nonBlockingErrors: [] };
    } },
  }));
  return { loop, contexts, facts };
}

async function drain(iterator: ReturnType<AgentLoop["run"]>) {
  while (true) {
    const next = await iterator.next();
    if (next.done) return next.value;
  }
}

function configuration(plugins: LoopPlugin[] = []): AgentRuntimeConfig {
  return { provider: "p", model: "m", cwd: "/tmp", agentLoop: { preset: "legacy", plugins: plugins.map(({ id }) => ({ id })) },
    permissionMode: "default", permissionContext: createDefaultPermissionContext({ cwd: "/tmp", mode: "default" }) };
}
