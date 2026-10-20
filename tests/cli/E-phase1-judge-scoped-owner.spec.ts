import assert from "node:assert/strict";
import test from "node:test";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { createPreparedJudgeInvoker } from "../../src/cli/ProjectModelRuntimeBundle.js";
import { createSessionJudgeAccountingBinding } from "../../src/agent/session/SessionJudgeAccountingBinding.js";
import { AgentSessionEventRecorder } from "../../src/agent/session/AgentSessionEventRecorder.js";
import { JsonlTranscriptWriter } from "../../src/session/transcript/JsonlTranscriptWriter.js";
import { DEFAULT_MODEL_CAPABILITIES } from "../../src/model/protocol/capabilities.js";
import type { ModelRuntime } from "../../src/model/ModelRuntime.js";
import type { ModelExecutionContext } from "../../src/agent/modules/protocol.js";
import type { ModelAttemptAccounting } from "../../src/model/protocol/accounting.js";

function gate() {
  let open!: () => void;
  const promise = new Promise<void>(resolve => { open = resolve; });
  return { promise, open };
}
const request = { provider: "fixture", model: "local", messages: [] };
const child = (sessionId: string) => ({ sessionId, turnId: "turn", runId: "run", operationId: "operation", invocationId: "child" });
const attempt: ModelAttemptAccounting = { attemptId: "original-transport-attempt", provider: "fixture", model: "local", status: "completed",
  usage: { inputTokens: 4, outputTokens: 2 }, usageSource: "provider", costUsd: 0.25, costSource: "provider_reported" };

function modelFixture(send: () => void, drain?: ReturnType<typeof gate>, duplicate = false): ModelRuntime {
  return {
    async *stream(_request, options) {
      send();
      try { yield { type: "text_delta", text: "simple" }; }
      finally {
        if (drain) await drain.promise;
        options?.onTransportAccounting?.([attempt]);
        if (duplicate) options?.onTransportAccounting?.([structuredClone(attempt)]);
      }
    },
    async complete() { return { role: "assistant", content: [], finishReason: "stop" }; },
    getCapabilities: () => DEFAULT_MODEL_CAPABILITIES,
    getMultimodal: () => ({ input: ["text"] }),
    getProviderProtocol: () => "openai", getProviderBaseUrl: () => undefined,
  };
}

test("scoped judge uses each original JSONL owner, observes transport once and cold query never sends", async t => {
  const root = await mkdtemp(join(tmpdir(), "E-judge-owner-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  let sends = 0;
  let observed = 0;
  let consumed = 0;
  const judge = createPreparedJudgeInvoker(modelFixture(() => sends++, undefined, true));
  for (const sessionId of ["one", "two"]) {
    const path = join(root, `${sessionId}.jsonl`);
    const writer = new JsonlTranscriptWriter({ path });
    const recorder = new AgentSessionEventRecorder(writer);
    const owner = createSessionJudgeAccountingBinding({ sessionId,
      settlementPort: { record: recorder.recordModelInvocationSettlement.bind(recorder), query: recorder.queryModelInvocationSettlement.bind(recorder) },
      resolveConsumer: () => async () => { consumed++; },
    });
    const context = child(sessionId);
    const binding = owner.bind({ ...context, invocationId: "parent" });
    const scope = { ...binding.resolve(context), observeAttempt(value: ModelAttemptAccounting, execution: ModelExecutionContext) {
      assert.deepEqual(value, attempt); assert.deepEqual(execution, context); observed++;
    } };
    const scoped = judge.forExecution!(context, scope);
    const prepared = await scoped.prepare({ request, context });
    await assert.rejects(scoped.prepare({ request, context: { ...context, sessionId: "foreign" } }), /original child capability/);
    for await (const _event of scoped.stream({ prepared, context })) {}
    const accounting = await scoped.settleInvocation({ prepared, context });
    assert.ok(accounting);
    assert.equal(accounting.coverage, "attempts");
    assert.equal(accounting.knownCostUsd, 0.25);
    assert.deepEqual(accounting.attempts, [attempt]);
    assert.equal(consumed, sessionId === "one" ? 0 : 1);
    // Classifier is the sole active consumer; E factory never invokes it.
    await scope.consumeAccounting(accounting, context);
    await scoped.settleInvocation({ prepared, context });
    await binding.dispose();
    await assert.rejects(scoped.prepare({ request, context }), /closed|already used/);
    const expired = judge.forExecution!(context, scope);
    await assert.rejects(expired.prepare({ request, context }), /finished/);
    await owner.dispose(); await writer.close();
    const entries = (await readFile(path, "utf8")).trim().split("\n").map(line => JSON.parse(line));
    assert.equal(entries.filter(entry => entry.type === "model_invocation_settled").length, 1);
    const cold = new JsonlTranscriptWriter({ path });
    const coldRecorder = new AgentSessionEventRecorder(cold);
    assert.deepEqual(await coldRecorder.queryModelInvocationSettlement(context), { state: "settled", accounting });
    assert.deepEqual(await coldRecorder.queryModelInvocationSettlement({ ...context, sessionId: "foreign" }), { state: "unknown" });
    await cold.close();
  }
  assert.equal(sends, 2); assert.equal(observed, 2); assert.equal(consumed, 2);
  assert.throws(() => judge.forExecution!(child("one"), {} as never), /original settlement/);
  assert.equal(sends, 2);
});

test("judge release waits transport drain, original record and consumer gates", async t => {
  const root = await mkdtemp(join(tmpdir(), "E-judge-gates-"));
  const writer = new JsonlTranscriptWriter({ path: join(root, "session.jsonl") });
  t.after(async () => { await writer.close(); await rm(root, { recursive: true, force: true }); });
  const recorder = new AgentSessionEventRecorder(writer);
  const drain = gate(), record = gate(), consumer = gate(), recording = gate(), consuming = gate();
  let sends = 0;
  const owner = createSessionJudgeAccountingBinding({ sessionId: "gate",
    settlementPort: { query: recorder.queryModelInvocationSettlement.bind(recorder), async record(identity, accounting) {
      recording.open(); await record.promise; await recorder.recordModelInvocationSettlement(identity, accounting);
    } }, resolveConsumer: () => async () => { consuming.open(); await consumer.promise; },
  });
  const context = child("gate");
  const judge = createPreparedJudgeInvoker(modelFixture(() => sends++, drain));
  let finished = false;
  const running = owner.run({ ...context, invocationId: "parent" }, async resolve => {
    const scope = { ...resolve(context), observeAttempt() {} };
    const scoped = judge.forExecution!(context, scope);
    const prepared = await scoped.prepare({ request, context });
    const iterator = scoped.stream({ prepared, context })[Symbol.asyncIterator]();
    await iterator.next();
    const closing = iterator.return!();
    await assert.rejects(scoped.settleInvocation({ prepared, context }), /actual transport drain/);
    await closing;
    const accounting = await scoped.settleInvocation({ prepared, context });
    assert.ok(accounting);
    await scope.consumeAccounting(accounting, context);
  }).then(() => { finished = true; });
  while (!sends) await new Promise(resolve => setTimeout(resolve, 0));
  let released = false;
  const disposal = owner.dispose().then(() => { released = true; });
  try {
    await Promise.resolve(); assert.equal(finished, false); assert.equal(released, false);
    drain.open(); await recording.promise; assert.equal(finished, false); assert.equal(released, false);
    record.open(); await consuming.promise; assert.equal(finished, false); assert.equal(released, false);
    consumer.open(); await running; await disposal;
    assert.equal(finished, true); assert.equal(released, true); assert.equal(sends, 1);
  } finally { drain.open(); record.open(); consumer.open(); await running; await disposal; }
});

test("scoped judge rejects foreign preparation before send and never confirms an unknown owner", async () => {
  let sends = 0, consumes = 0, records = 0;
  const context = child("unknown");
  const judge = createPreparedJudgeInvoker(modelFixture(() => sends++));
  const scoped = judge.forExecution!(context, {
    settlementPort: { async query() { return { state: "unknown" }; }, async record() { records++; } },
    async consumeAccounting() { consumes++; }, observeAttempt() {},
  });
  const prepared = await scoped.prepare({ request, context });
  await assert.rejects(async () => { for await (const _event of scoped.stream({ prepared: structuredClone(prepared), context })) {} }, /original child capability/);
  assert.equal(sends, 0);
  for await (const _event of scoped.stream({ prepared, context })) {}
  await assert.rejects(scoped.settleInvocation({ prepared, context }), /not confirmed/);
  assert.equal(sends, 1); assert.equal(records, 1); assert.equal(consumes, 0);
});

test("scoped judge preserves cleanup and observer errors without confirming success", async () => {
  const cleanup = new Error("original cleanup error");
  const observer = new Error("original observer error");
  const context = child("errors");
  for (const failure of [cleanup, observer]) {
    const model = modelFixture(() => {});
    if (failure === cleanup) model.stream = async function* () { try { yield { type: "text_delta", text: "x" }; } finally { throw cleanup; } };
    const scoped = createPreparedJudgeInvoker(model).forExecution!(context, {
      settlementPort: { async query() { return { state: "unknown" }; }, async record() { assert.fail("must not record without valid facts"); } },
      async consumeAccounting() { assert.fail("factory must never consume"); },
      observeAttempt() { throw observer; },
    });
    const prepared = await scoped.prepare({ request, context });
    const iterator = scoped.stream({ prepared, context })[Symbol.asyncIterator]();
    await iterator.next();
    await assert.rejects(iterator.return!(), error => error === failure);
    await assert.rejects(scoped.settleInvocation({ prepared, context }));
  }
});
