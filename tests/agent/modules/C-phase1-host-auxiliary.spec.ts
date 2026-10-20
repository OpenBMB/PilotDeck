import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { createHostModelServices } from "../../../src/agent/modules/llm/hostModelServices.js";
import { createSessionAuxiliaryModelOwner } from "../../../src/agent/session/SessionAuxiliaryModelOwner.js";
import { AgentSessionEventRecorder } from "../../../src/agent/session/AgentSessionEventRecorder.js";
import { InMemoryTranscriptWriter } from "../../../src/session/transcript/InMemoryTranscriptWriter.js";
import { JsonlTranscriptWriter } from "../../../src/session/transcript/JsonlTranscriptWriter.js";
import type { AgentTranscriptWriter } from "../../../src/session/transcript/TranscriptWriter.js";
import { modelInvocationIdentityFromContext, withInvocationAccounting } from "../../../src/agent/modules/llm/accountingModelInvokerPort.js";
import type { ModelExecutionContext, ModelInvokerPort } from "../../../src/agent/modules/protocol.js";

const request = { provider: "p", model: "m", messages: [] };
const parent = { sessionId: "s", turnId: "t", runId: "r", operationId: "o", invocationId: "parent" };
const dependencies = { router: { stream() { throw new Error("native router bypass is forbidden"); } } as never };
function gate() {
  let open!: () => void;
  const promise = new Promise<void>(resolve => { open = resolve; });
  return { open, promise };
}
function fixture(sessionId = "s", phase?: "stream" | "record" | "consumer", transcript: AgentTranscriptWriter = new InMemoryTranscriptWriter()) {
  const recorder = new AgentSessionEventRecorder(transcript);
  const entered = gate(), release = gate();
  const order: string[] = [];
  const contexts: ModelExecutionContext[] = [];
  let bindings = 0, sends = 0, consumers = 0, disposals = 0;
  const wait = async (step: typeof phase) => {
    if (phase === step) { entered.open(); await release.promise; }
  };
  const settlement = {
    async record(...args: Parameters<typeof recorder.recordModelInvocationSettlement>) {
      await wait("record");
      await recorder.recordModelInvocationSettlement(...args);
      order.push("record");
    },
    query: recorder.queryModelInvocationSettlement.bind(recorder),
  };
  const model = withInvocationAccounting({
    preparedUsageModes: ["snapshot", "delta"],
    async prepare(input) {
      contexts.push(input.context);
      assert.deepEqual(input.usageModes, ["snapshot", "delta"]);
      return { request: input.request, provider: "p", model: "m" };
    },
    async *stream() {
      sends++;
      try {
        yield { type: "text_delta" as const, text: "first" };
        await wait("stream");
      } finally {
        order.push("drain-start");
        await wait("stream");
        yield { type: "usage" as const, usage: { inputTokens: 3, outputTokens: 1 } };
        order.push("drain-end");
      }
    },
    async settleInvocation(input) {
      return { invocationId: input.context.invocationId!, coverage: "attempts" as const,
        attempts: [{ attemptId: `${input.context.invocationId}:attempt`, provider: "p", model: "m",
          status: input.context.abortSignal?.aborted ? "cancelled" as const : "completed" as const,
          usage: { inputTokens: 3, outputTokens: 1 }, usageSource: "provider" as const,
          costUsd: 0.25, costSource: "provider_reported" }], knownCostUsd: 0.25 };
    },
  }, undefined, settlement);
  const owner = createSessionAuxiliaryModelOwner({ sessionId, modelPort: model, settlementPort: settlement,
    resolveConsumer: () => async () => { await wait("consumer"); order.push("consumer"); consumers++; },
  });
  const service = createHostModelServices(dependencies, "/project", { auxiliaryModelOwnerFactory(execution) {
    bindings++;
    const bound = owner.bind(execution);
    return { modelPort: bound.modelPort, dispose() { disposals++; order.push("dispose"); bound.dispose(); } };
  } }).auxiliary!;
  return { service, owner, transcript, recorder, entered, release, contexts, order,
    counts: () => ({ bindings, sends, consumers, disposals }) };
}
async function collect(stream: AsyncIterable<unknown>) {
  const events: unknown[] = [];
  for await (const event of stream) events.push(event);
  return events;
}

test("host auxiliary binds lazily, uses independent children and preserves each session owner", async () => {
  const a = fixture(), b = fixture("other");
  const execution = { ...parent, idempotencyKey: "original", workspaceId: "workspace", storageConfigVersion: "v1" };
  const bound = a.service.forExecution!(execution);
  const unused = bound.stream(request)[Symbol.asyncIterator]();
  await unused.return?.();
  assert.deepEqual(a.counts(), { bindings: 0, sends: 0, consumers: 0, disposals: 0 });
  const first = bound.stream(request);
  execution.sessionId = "mutated";
  await collect(first);
  await collect(bound.stream(request));
  await collect(b.service.forExecution!({ ...parent, sessionId: "other" }).stream(request));
  assert.deepEqual(a.counts(), { bindings: 2, sends: 2, consumers: 2, disposals: 2 });
  assert.deepEqual(b.counts(), { bindings: 1, sends: 1, consumers: 1, disposals: 1 });
  assert.notEqual(a.contexts[0]!.invocationId, a.contexts[1]!.invocationId);
  for (const context of a.contexts) {
    assert.notEqual(context.invocationId, parent.invocationId);
    assert.equal(context.workspaceId, "workspace");
    assert.equal(context.storageConfigVersion, "v1");
    assert.ok(context.idempotencyKey!.startsWith("original:"));
    const identity = modelInvocationIdentityFromContext(context);
    assert.equal((await a.recorder.queryModelInvocationSettlement(identity)).state, "settled");
    assert.equal((await b.recorder.queryModelInvocationSettlement(identity)).state, "unknown");
  }
  assert.deepEqual(a.order.slice(0, 5), ["drain-start", "drain-end", "record", "consumer", "dispose"]);
  await a.owner.dispose(); await b.owner.dispose();
});

test("external auxiliary retains precedence and native missing owner or parent sends nothing", async () => {
  const external = { async *stream() { yield { type: "text_delta" as const, text: "external" }; } };
  const selected = createHostModelServices({ ...dependencies, ports: { auxiliaryModel: external } }, "/project", {
    auxiliaryModelOwnerFactory() { throw new Error("must not bind external"); },
  }).auxiliary;
  assert.equal(selected, external);
  let bypass = 0;
  const native = createHostModelServices({ router: { stream() { bypass++; throw new Error("bypass"); } } as never }, "/project").auxiliary!;
  for (const port of [native, native.forTurn!({ sessionId: "s", turnId: "t" }), native.forExecution!(parent)]) {
    await assert.rejects(collect(port.stream(request)), { code: "AUXILIARY_MODEL_OWNER_UNAVAILABLE" });
  }
  const f = fixture();
  await assert.rejects(collect(f.service.forExecution!({ ...parent, operationId: undefined }).stream(request)),
    { code: "AUXILIARY_MODEL_OWNER_UNAVAILABLE" });
  assert.equal(bypass, 0);
  assert.deepEqual(f.counts(), { bindings: 0, sends: 0, consumers: 0, disposals: 0 });
  await f.owner.dispose();
});

test("original auxiliary JSONL accounting survives owner release and cold query without sending", async () => {
  const root = await mkdtemp(join(tmpdir(), "pilotdeck-host-auxiliary-"));
  try {
    for (const sessionId of ["one", "two"]) {
      const path = join(root, `${sessionId}.jsonl`);
      const writer = new JsonlTranscriptWriter({ path });
      const f = fixture(sessionId, undefined, writer);
      await collect(f.service.forExecution!({ ...parent, sessionId }).stream(request));
      const identity = modelInvocationIdentityFromContext(f.contexts[0]!);
      const original = await f.recorder.queryModelInvocationSettlement(identity);
      assert.equal(original.state, "settled");
      if (original.state === "settled") assert.equal(original.accounting.knownCostUsd, 0.25);
      await f.owner.dispose();
      await writer.close();
      const cold = new JsonlTranscriptWriter({ path });
      try {
        assert.deepEqual(await cold.queryInvocationAccounting(identity), original);
        assert.deepEqual(await cold.queryInvocationAccounting({ ...identity, sessionId: "foreign" }), { state: "unknown" });
      } finally { await cold.close(); }
      assert.deepEqual(f.counts(), { bindings: 1, sends: 1, consumers: 1, disposals: 1 });
    }
  } finally { await rm(root, { recursive: true, force: true }); }
});

for (const phase of ["stream", "record", "consumer"] as const) {
  test(`early return waits for actual ${phase} and owner retirement`, async () => {
    const f = fixture("s", phase);
    const iterator = f.service.forExecution!(parent).stream(request)[Symbol.asyncIterator]();
    assert.equal((await iterator.next()).done, false);
    let returned = false, retired = false;
    const closing = iterator.return!().then(() => { returned = true; });
    await f.entered.promise;
    const retiring = f.owner.dispose().then(() => { retired = true; });
    await new Promise<void>(resolve => setImmediate(resolve));
    assert.equal(returned, false); assert.equal(retired, false);
    f.release.open();
    await closing; await retiring;
    assert.equal(returned, true); assert.equal(retired, true);
    assert.deepEqual(f.counts(), { bindings: 1, sends: 1, consumers: 1, disposals: 1 });
    assert.deepEqual(f.order, ["drain-start", "drain-end", "record", "consumer", "dispose"]);
  });
}

test("abort drains, confirms and consumes before rethrowing the original reason", async () => {
  const f = fixture();
  const controller = new AbortController();
  const reason = new Error("original abort");
  const iterator = f.service.forExecution!({ ...parent, abortSignal: controller.signal }).stream(request)[Symbol.asyncIterator]();
  await iterator.next();
  controller.abort(reason);
  await assert.rejects(iterator.next(), error => error === reason);
  assert.deepEqual(f.counts(), { bindings: 1, sends: 1, consumers: 1, disposals: 1 });
  assert.deepEqual(f.order, ["drain-start", "drain-end", "record", "consumer", "dispose"]);
  await f.owner.dispose();
});

test("accounting rejects unknown or conflicting original queries and always disposes", async () => {
  for (const state of ["unknown", "conflict"] as const) {
    let consumed = 0, disposed = 0;
    const port: ModelInvokerPort = {
      async prepare({ request }) { return { request, provider: "p", model: "m" }; },
      async *stream() {},
      async settleInvocation({ context }) { return { invocationId: context.invocationId!, coverage: "attempts", attempts: [], knownCostUsd: 0 }; },
      async queryInvocationAccounting(identity) { return state === "unknown" ? { state } : {
        state: "settled", accounting: { invocationId: identity.invocationId, coverage: "attempts", attempts: [], knownCostUsd: 1 },
      }; },
      async consumeAccounting() { consumed++; },
    };
    const service = createHostModelServices(dependencies, "/project", { auxiliaryModelOwnerFactory() {
      return { modelPort: port, dispose() { disposed++; } };
    } }).auxiliary!;
    await assert.rejects(collect(service.forExecution!(parent).stream(request)), { code: "AUXILIARY_MODEL_ACCOUNTING_UNCONFIRMED" });
    assert.equal(consumed, 0); assert.equal(disposed, 1);
  }
});

test("missing accounting capability and pre-aborted execution reject before prepare", async () => {
  let prepared = 0, disposed = 0, bindings = 0;
  const service = createHostModelServices(dependencies, "/project", { auxiliaryModelOwnerFactory() {
    bindings++;
    return { modelPort: {
      async prepare({ request }) { prepared++; return { request, provider: "p", model: "m" }; },
      async *stream() {},
    }, dispose() { disposed++; } };
  } }).auxiliary!;
  await assert.rejects(collect(service.forExecution!(parent).stream(request)), { code: "AUXILIARY_MODEL_OWNER_UNAVAILABLE" });
  assert.equal(prepared, 0); assert.equal(disposed, 1);
  const controller = new AbortController();
  const reason = new Error("cancel before iteration");
  controller.abort(reason);
  await assert.rejects(collect(service.forExecution!({ ...parent, abortSignal: controller.signal }).stream(request)), error => error === reason);
  assert.equal(prepared, 0); assert.equal(bindings, 1); assert.equal(disposed, 1);
});

test("stream, consumer and disposal failures are logged and preserve original objects", async () => {
  const streamError = new Error("original stream");
  const consumerError = new Error("original consumer");
  const disposalError = new Error("original disposal");
  const seen: string[] = [];
  const service = createHostModelServices(dependencies, "/project", { auxiliaryModelOwnerFactory() {
    let accounting: Awaited<ReturnType<NonNullable<ModelInvokerPort["settleInvocation"]>>>;
    return { modelPort: {
      async prepare({ request }) { return { request, provider: "p", model: "m" }; },
      async *stream() { throw streamError; },
      async settleInvocation({ context }) {
        seen.push("settle");
        accounting = { invocationId: context.invocationId!, coverage: "attempts", attempts: [], knownCostUsd: 0 };
        return accounting;
      },
      async queryInvocationAccounting() { seen.push("query"); return { state: "settled", accounting: accounting! }; },
      async consumeAccounting() { seen.push("consumer"); throw consumerError; },
    }, dispose() { seen.push("dispose"); throw disposalError; } };
  } }).auxiliary!;
  const writes: string[] = [];
  const write = process.stderr.write;
  process.stderr.write = ((chunk: string) => { writes.push(chunk); return true; }) as typeof process.stderr.write;
  try {
    await assert.rejects(collect(service.forExecution!(parent).stream(request)), error => {
      assert.ok(error instanceof AggregateError);
      assert.deepEqual(error.errors, [streamError, consumerError, disposalError]);
      assert.equal(error.cause, streamError);
      return true;
    });
  } finally { process.stderr.write = write; }
  assert.deepEqual(seen, ["settle", "query", "consumer", "dispose"]);
  assert.equal(writes.length, 3);
  for (const line of writes) {
    const row = JSON.parse(line);
    assert.equal(row.sessionId, parent.sessionId);
    assert.equal(row.runId, parent.runId);
    assert.equal(row.operationId, parent.operationId);
    assert.notEqual(row.invocationId, parent.invocationId);
  }
});
