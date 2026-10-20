import assert from "node:assert/strict";
import test, { type TestContext } from "node:test";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createIndependentMemoryOperation, type IndependentMemoryOperationOptions } from "../../../src/agent/session/IndependentMemoryOperation.js";
import { createAgentProjectSessionStorage } from "../../../src/session/storage/ProjectSessionStorage.js";
import type { AgentTranscriptEntry } from "../../../src/session/transcript/TranscriptEntry.js";
import type { ModelInvocationIdentity } from "../../../src/model/protocol/accounting.js";
import type { CanonicalModelEvent } from "../../../src/model/index.js";
import { withInvocationAccounting } from "../../../src/agent/modules/llm/accountingModelInvokerPort.js";
import { CommitResultUnknownError } from "../../../src/agent/runtime/context/CommitReceipt.js";
import type { AgentTranscriptWriter } from "../../../src/session/transcript/TranscriptWriter.js";
import { JsonlRuntimeTraceSink } from "../../../src/agent/runtime/observation/TraceStore.js";

function gate() {
  let resolve!: () => void;
  const promise = new Promise<void>(yes => { resolve = yes; });
  return { promise, resolve };
}

async function fixture(t: TestContext) {
  const root = await mkdtemp(join(tmpdir(), "pilotdeck-independent-memory-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const events: string[] = [];
  let sends = 0;
  let serial = 0;
  let identity: ModelInvocationIdentity | undefined;
  let sessionId = "";
  let entries: AgentTranscriptEntry[] = [];
  let mutateStorage: (storage: ReturnType<typeof createAgentProjectSessionStorage>) => void = () => {};
  let stream: () => AsyncIterableIterator<CanonicalModelEvent> = () => (async function* () {
    sends++;
    yield { type: "text_delta", text: "answer" };
  })();
  let beforeSettle = async () => {};
  let beforeConsume = async () => {};
  const options: IndependentMemoryOperationOptions = {
    projectRoot: root,
    uuid: () => `identity-${++serial}`,
    createStorage(context) {
      sessionId = context.execution.sessionId;
      const storage = createAgentProjectSessionStorage({ projectRoot: root, pilotHome: root, sessionId });
      const record = storage.transcript.recordSessionEvent.bind(storage.transcript);
      storage.transcript.recordSessionEvent = async (...args) => { events.push(args[2].type); await record(...args); };
      const terminal = storage.transcript.recordTurnResult.bind(storage.transcript);
      storage.transcript.recordTurnResult = async (...args) => { events.push(`terminal:${args[2].type}`); await terminal(...args); };
      const dispose = storage.dispose.bind(storage);
      storage.dispose = async () => {
        events.push("storage.dispose");
        entries = (await storage.persistence.load()).entries;
        await dispose();
      };
      mutateStorage(storage);
      return storage;
    },
    createObservationSink: () => ({
      emit() {},
      async deliver() { events.push("consume.begin"); await beforeConsume(); events.push("consume.end"); },
      async flush() { events.push("observation.flush"); },
    }),
    createModelPort({ settlementPort }) {
      return withInvocationAccounting({
        async prepare({ request, context }) {
          events.push("prepare");
          identity = { sessionId: context.sessionId!, turnId: context.turnId!, runId: context.runId!, operationId: context.operationId!, invocationId: context.invocationId! };
          return { request, provider: request.provider, model: request.model };
        },
        stream: () => stream(),
        async settleInvocation({ context }) {
          events.push("settle.begin");
          await beforeSettle();
          events.push("settle.end");
          return { invocationId: context.invocationId!, attempts: [], coverage: "attempts", knownCostUsd: 0 };
        },
      }, undefined, settlementPort);
    },
  };
  return {
    root, events, options,
    get sends() { return sends; }, get identity() { return identity!; }, get entries() { return entries; },
    get sessionId() { return sessionId; },
    storage: (mutate: typeof mutateStorage) => { mutateStorage = mutate; },
    stream: (value: typeof stream) => { stream = value; },
    settle: (value: typeof beforeSettle) => { beforeSettle = value; },
    consume: (value: typeof beforeConsume) => { beforeConsume = value; },
  };
}

const callInput = { provider: "provider", model: "model", systemPrompt: "system", userPrompt: "question" };

test("independent operation admits a real native turn and cold queries its single original settlement without sending", async t => {
  const f = await fixture(t);
  let tracePath = "";
  const observationFactory = f.options.createObservationSink;
  f.options.createObservationSink = async context => {
    const observer = await observationFactory(context);
    const native = new JsonlRuntimeTraceSink({ root: f.root } as ConstructorParameters<typeof JsonlRuntimeTraceSink>[0],
      { workspaceId: "workspace", sessionId: context.execution.sessionId, turnId: context.execution.turnId });
    tracePath = native.path;
    return {
      emit: native.emit.bind(native),
      async deliver(record) { await observer.deliver(record); await native.deliver(record); },
      async flush() { await observer.flush(); await native.flush(); },
    };
  };
  let savedScope: Parameters<Parameters<ReturnType<typeof createIndependentMemoryOperation>>[1]>[0] | undefined;
  const value = await createIndependentMemoryOperation(f.options)({ projectRoot: f.root, reason: "scheduled" }, async scope => {
    savedScope = scope;
    assert.equal(scope.execution.turnId, scope.execution.runId);
    assert.equal(scope.execution.operationId, scope.execution.runId);
    return scope.modelCall({ ...callInput, execution: scope.execution });
  });
  assert.equal(value, "answer");
  assert.equal(f.sends, 1);
  assert.equal(f.events[0], "turn_started");
  assert.equal(f.entries.filter(entry => entry.type === "model_invocation_settled").length, 1);
  assert.deepEqual(f.entries.map(entry => entry.type), ["turn_started", "model_invocation_settled", "turn_result"]);
  assert.ok(f.events.indexOf("consume.end") < f.events.indexOf("terminal:success"));
  assert.ok(f.events.indexOf("terminal:success") < f.events.indexOf("observation.flush"));
  assert.ok(f.events.indexOf("observation.flush") < f.events.indexOf("storage.dispose"));
  const records = (await readFile(tracePath, "utf8")).trim().split("\n").map(line => JSON.parse(line).record);
  const delivered = records.filter(record => record?.name === "model.auxiliary.completed");
  assert.equal(delivered.length, 1);
  assert.equal(delivered[0].correlation.sessionId, f.identity.sessionId);
  assert.equal(delivered[0].data.durability, "unconfirmed");
  await assert.rejects(savedScope!.modelCall({ ...callInput, execution: savedScope!.execution }), { code: "INDEPENDENT_MEMORY_UNAVAILABLE" });
  const cold = createAgentProjectSessionStorage({ projectRoot: f.root, pilotHome: f.root, sessionId: f.sessionId });
  try {
    await cold.restore();
    const result = await cold.transcript.queryInvocationAccounting!(f.identity);
    assert.equal(result.state, "settled");
    assert.equal((await cold.transcript.queryInvocationAccounting!({ ...f.identity, invocationId: "missing" })).state, "unknown");
    assert.equal(f.sends, 1);
  } finally { await cold.dispose(); }
});

test("missing capabilities, restore failure and durable start failure send zero callbacks and model requests", async t => {
  for (const failure of ["query", "sink", "model", "restore", "start"] as const) {
    const f = await fixture(t);
    const original = new Error(failure);
    let callbacks = 0;
    f.storage(storage => {
      if (failure === "query") (storage.transcript as AgentTranscriptWriter).queryInvocationAccounting = undefined;
      if (failure === "restore") storage.restore = async () => { throw original; };
      if (failure === "start") storage.transcript.recordSessionEvent = async () => { throw original; };
    });
    if (failure === "sink") f.options.createObservationSink = () => ({ emit() {}, flush: async () => {} }) as never;
    if (failure === "model") f.options.createModelPort = () => ({ prepare() {}, stream() {} }) as never;
    const result = createIndependentMemoryOperation(f.options)({ projectRoot: f.root, reason: "scheduled" }, async () => { callbacks++; });
    await assert.rejects(result, error => {
      if (failure === "restore") assert.equal(error, original);
      if (failure === "start") { assert.ok(error instanceof CommitResultUnknownError); assert.equal(error.cause, original); }
      return true;
    });
    assert.equal(callbacks, 0);
    assert.equal(f.sends, 0);
    assert.equal(f.events.some(event => event.startsWith("terminal:")), false);
    assert.ok(f.events.includes("storage.dispose"));
  }
});

test("cancellation keeps terminal and storage behind actual cleanup, settlement and consumer gates", async t => {
  const f = await fixture(t);
  const next = gate(), cleanup = gate(), settling = gate(), consuming = gate();
  const cleanupEntered = gate(), settleEntered = gate(), consumeEntered = gate();
  const original = new Error("stream-original");
  f.stream(() => ({
    async next() { await next.promise; throw original; },
    async return() { cleanupEntered.resolve(); await cleanup.promise; return { done: true, value: undefined }; },
    [Symbol.asyncIterator]() { return this; },
  }));
  f.settle(async () => { settleEntered.resolve(); await settling.promise; });
  f.consume(async () => { consumeEntered.resolve(); await consuming.promise; });
  const cancel = new AbortController();
  const pending = createIndependentMemoryOperation(f.options)({ projectRoot: f.root, reason: "scheduled", signal: cancel.signal },
    scope => scope.modelCall({ ...callInput, execution: scope.execution }));
  const rejected = assert.rejects(pending, error => {
    assert.ok(error instanceof AggregateError);
    assert.ok(error.errors.includes(original));
    assert.ok(error.errors.includes(cancel.signal.reason));
    return true;
  });
  while (!f.events.includes("prepare")) await new Promise(resolve => setImmediate(resolve));
  cancel.abort(new Error("retired-generation"));
  next.resolve();
  await cleanupEntered.promise;
  assert.equal(f.events.includes("storage.dispose"), false);
  cleanup.resolve();
  await settleEntered.promise;
  assert.equal(f.events.includes("storage.dispose"), false);
  settling.resolve();
  await consumeEntered.promise;
  assert.equal(f.events.some(event => event.startsWith("terminal:")), false);
  consuming.resolve();
  await rejected;
  assert.ok(f.events.includes("terminal:aborted"));
  assert.equal(f.events.includes("terminal:success"), false);
});

test("swallowed model errors and detached admitted calls cannot publish a successful terminal", async t => {
  const f = await fixture(t);
  const original = Object.assign(new Error("unknown-settlement"), { code: "AGENT_LOOP_RESULT_UNKNOWN" });
  f.settle(async () => { throw original; });
  await assert.rejects(createIndependentMemoryOperation(f.options)({ projectRoot: f.root, reason: "scheduled" }, async scope => {
    await scope.modelCall({ ...callInput, execution: scope.execution }).catch(() => undefined);
    return "swallowed";
  }), error => {
    assert.ok(error instanceof AggregateError);
    assert.equal(error.cause, original);
    assert.ok(error.errors.includes(original));
    return true;
  });
  assert.ok(f.events.includes("terminal:error"));
  assert.equal(f.events.includes("terminal:success"), false);
  const second = await fixture(t);
  const entered = gate(), settlement = gate();
  second.settle(async () => { entered.resolve(); await settlement.promise; });
  const pending = createIndependentMemoryOperation(second.options)({ projectRoot: second.root, reason: "scheduled" }, async scope => {
    void scope.modelCall({ ...callInput, execution: scope.execution }).catch(() => undefined);
    await entered.promise;
  });
  await entered.promise;
  assert.equal(second.events.includes("storage.dispose"), false);
  settlement.resolve();
  await pending;
  assert.ok(second.events.indexOf("consume.end") < second.events.indexOf("terminal:success"));
});

test("captured project operations reject foreign identities and never reopen an existing session", async t => {
  const a = await fixture(t), b = await fixture(t);
  await assert.rejects(createIndependentMemoryOperation(a.options)({ projectRoot: b.root, reason: "scheduled" }, async () => {}),
    { code: "INDEPENDENT_MEMORY_UNAVAILABLE" });
  let foreign: Parameters<Parameters<ReturnType<typeof createIndependentMemoryOperation>>[1]>[0] | undefined;
  await createIndependentMemoryOperation(a.options)({ projectRoot: a.root, reason: "scheduled" }, async scope => { foreign = scope; });
  await assert.rejects(createIndependentMemoryOperation(b.options)({ projectRoot: b.root, reason: "scheduled" }, async scope => {
    await scope.modelCall({ ...callInput, execution: { ...foreign!.execution, sessionId: "foreign" } });
  }), { code: "INDEPENDENT_MEMORY_UNAVAILABLE" });
  assert.equal(b.sends, 0);
  a.options.uuid = (() => { let serial = 0; return () => `identity-${++serial}`; })();
  let callbacks = 0;
  await assert.rejects(createIndependentMemoryOperation(a.options)({ projectRoot: a.root, reason: "scheduled" }, async () => { callbacks++; }),
    { code: "INDEPENDENT_MEMORY_UNAVAILABLE" });
  assert.equal(callbacks, 0);
});

test("callback, terminal, strict flush and storage failures preserve original objects and always continue cleanup", async t => {
  const f = await fixture(t);
  const original = new Error("callback"), terminal = new Error("terminal"), flush = new Error("flush"), disposal = new Error("dispose");
  f.storage(storage => {
    storage.transcript.recordTurnResult = async () => { throw terminal; };
    const dispose = storage.dispose;
    storage.dispose = async () => { await dispose(); throw disposal; };
  });
  f.options.createObservationSink = () => ({ emit() {}, async deliver() {}, async flush() { throw flush; } });
  await assert.rejects(createIndependentMemoryOperation(f.options)({ projectRoot: f.root, reason: "scheduled" }, async () => { throw original; }), error => {
    assert.ok(error instanceof AggregateError);
    assert.equal(error.cause, original);
    assert.ok(error.errors.includes(original));
    assert.ok(error.errors.some(value => value instanceof CommitResultUnknownError && value.cause === terminal));
    assert.ok(error.errors.includes(flush));
    assert.ok(error.errors.includes(disposal));
    return true;
  });
  assert.ok(f.events.includes("storage.dispose"));
});

test("consumer failure and thrown undefined stay failed while preserving the original native settlement", async t => {
  const f = await fixture(t);
  const original = new Error("consumer-original");
  f.consume(async () => { throw original; });
  await assert.rejects(createIndependentMemoryOperation(f.options)({ projectRoot: f.root, reason: "scheduled" }, scope =>
    scope.modelCall({ ...callInput, execution: scope.execution })), error => error === original);
  assert.equal(f.entries.filter(entry => entry.type === "model_invocation_settled").length, 1);
  assert.equal(f.entries.filter(entry => entry.type === "turn_result" && entry.result.type === "success").length, 0);
  const second = await fixture(t);
  let rejected = false;
  try {
    await createIndependentMemoryOperation(second.options)({ projectRoot: second.root, reason: "scheduled" }, async () => { throw undefined; });
  } catch (error) { rejected = true; assert.equal(error, undefined); }
  assert.equal(rejected, true);
  assert.ok(second.events.includes("terminal:error"));
});

test("a lost durable start acknowledgement never publishes the callback or replays that session", async t => {
  const f = await fixture(t);
  const original = new Error("start-ack-lost");
  f.storage(storage => {
    const write = storage.transcript.recordSessionEvent.bind(storage.transcript);
    storage.transcript.recordSessionEvent = async (...args) => { await write(...args); throw original; };
  });
  let callbacks = 0;
  await assert.rejects(createIndependentMemoryOperation(f.options)({ projectRoot: f.root, reason: "scheduled" }, async () => { callbacks++; }),
    error => error instanceof CommitResultUnknownError && error.cause === original);
  assert.equal(callbacks, 0);
  assert.equal(f.sends, 0);
  assert.deepEqual(f.entries.map(entry => entry.type), ["turn_started"]);
  f.options.uuid = (() => { let serial = 0; return () => `identity-${++serial}`; })();
  await assert.rejects(createIndependentMemoryOperation(f.options)({ projectRoot: f.root, reason: "scheduled" }, async () => { callbacks++; }),
    { code: "INDEPENDENT_MEMORY_UNAVAILABLE" });
  assert.equal(callbacks, 0);
});

test("cancelled admission and ports that omit the original owner cannot silently send or consume", async t => {
  const f = await fixture(t);
  const cancel = new AbortController();
  const original = new Error("shutdown");
  cancel.abort(original);
  await assert.rejects(createIndependentMemoryOperation(f.options)({ projectRoot: f.root, reason: "scheduled", signal: cancel.signal }, async () => {}),
    error => error === original);
  assert.equal(f.sessionId, "");
  const second = await fixture(t);
  second.options.createModelPort = () => ({
    async prepare({ request }) { return { request, provider: request.provider, model: request.model }; },
    async *stream() { yield { type: "text_delta", text: "answer" }; },
    async settleInvocation({ context }) { return { invocationId: context.invocationId!, attempts: [], coverage: "attempts", knownCostUsd: 0 }; },
    async queryInvocationAccounting() { return { state: "unknown" }; },
  });
  await assert.rejects(createIndependentMemoryOperation(second.options)({ projectRoot: second.root, reason: "scheduled" }, scope =>
    scope.modelCall({ ...callInput, execution: scope.execution })), { code: "INDEPENDENT_MEMORY_UNAVAILABLE" });
  assert.equal(second.events.includes("consume.begin"), false);
  assert.equal(second.events.includes("terminal:success"), false);
});

test("per-call deadline and abort stay effective inside the admitted root identity", async t => {
  for (const kind of ["deadline", "abort"] as const) {
    const f = await fixture(t);
    const abort = new AbortController();
    const original = new Error("call-aborted");
    abort.abort(original);
    await assert.rejects(createIndependentMemoryOperation(f.options)({ projectRoot: f.root, reason: "scheduled" }, scope =>
      scope.modelCall({ ...callInput, execution: { ...scope.execution,
        ...(kind === "deadline" ? { operationDeadline: new Date(Date.now() - 1).toISOString() } : { abortSignal: abort.signal }),
      } })), error => kind === "deadline" || error === original);
    assert.equal(f.events.includes("prepare"), false);
    assert.equal(f.events.includes("terminal:success"), false);
  }
});
