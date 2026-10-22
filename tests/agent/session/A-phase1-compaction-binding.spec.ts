import assert from "node:assert/strict";
import test from "node:test";
import {
  COMPACTION_ACCOUNTING_CONSUMER_REQUIRED,
  COMPACTION_MODEL_DISPOSED,
  COMPACTION_MODEL_NOT_BOUND,
  createSessionCompactionModelBinding,
} from "../../../src/agent/session/SessionCompactionModelBinding.js";
import { createDurableModelInvokerPort } from "../../../src/agent/modules/llm/durableModelInvokerPort.js";
import type { ModelExecutionContext, ModelInvokerPort } from "../../../src/agent/modules/protocol.js";
import { InMemoryTranscriptWriter } from "../../../src/session/transcript/InMemoryTranscriptWriter.js";
import { AgentSessionEventRecorder } from "../../../src/agent/session/AgentSessionEventRecorder.js";

const context: ModelExecutionContext = {
  sessionId: "session",
  turnId: "turn",
  runId: "run",
  operationId: "operation",
};

function port(consumer?: ModelInvokerPort["consumeAccounting"]): ModelInvokerPort {
  return {
    ...(consumer ? { consumeAccounting: consumer } : {}),
    async prepare({ request }) { return { request, provider: "provider", model: "model" }; },
    async *stream() {},
  };
}

test("session compaction binding is single assignment and rejects before model use when consumer is absent", async () => {
  const binding = createSessionCompactionModelBinding();
  assert.throws(() => binding.resolveModelPort(), { code: COMPACTION_MODEL_NOT_BOUND });
  binding.bind({ modelPort: port() });
  assert.throws(() => binding.resolveModelPort(), { code: COMPACTION_ACCOUNTING_CONSUMER_REQUIRED });
  assert.throws(() => binding.bind({ modelPort: port() }), /already bound/);
  await assert.rejects(
    async () => binding.consumeAccounting({ invocationId: "i", coverage: "attempts", attempts: [], knownCostUsd: 0 }, context),
    { code: COMPACTION_ACCOUNTING_CONSUMER_REQUIRED },
  );
});

test("binding preserves the selected plain port, awaits its real consumer, and rejects after dispose", async () => {
  const binding = createSessionCompactionModelBinding();
  const calls: string[] = [];
  const selected = port(async (accounting, execution) => {
    calls.push(`${accounting.invocationId}:${execution.operationId}`);
  });
  binding.bind({ modelPort: selected, consumeAccounting: selected.consumeAccounting });
  assert.equal(binding.resolveModelPort(), selected);
  await binding.consumeAccounting({ invocationId: "child", coverage: "attempts", attempts: [], knownCostUsd: 0 }, context);
  assert.deepEqual(calls, ["child:operation"]);
  binding.dispose();
  assert.throws(() => binding.resolveModelPort(), { code: COMPACTION_MODEL_DISPOSED });
  await assert.rejects(
    async () => binding.consumeAccounting({ invocationId: "child", coverage: "attempts", attempts: [], knownCostUsd: 0 }, context),
    { code: COMPACTION_MODEL_DISPOSED },
  );
  assert.throws(() => binding.bind({ modelPort: selected }), { code: COMPACTION_MODEL_DISPOSED });
});

test("main-step durable model wrapper does not expose auxiliary accounting consumer", () => {
  const recorder = new AgentSessionEventRecorder(new InMemoryTranscriptWriter(), { uuid: () => "entry" });
  const selected = port(() => undefined);
  const durable = createDurableModelInvokerPort(selected, recorder);
  assert.equal(durable.consumeAccounting, undefined);
  assert.equal(durable.prepare !== selected.prepare, true);
  assert.equal(durable.settleInvocation, undefined);
});
