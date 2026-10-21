import assert from "node:assert/strict";
import test from "node:test";
import { TurnRunner, type AgentLoopRunner } from "../../../src/agent/turn/TurnRunner.js";
import { AgentSession } from "../../../src/agent/session/AgentSession.js";
import { InMemoryTranscriptWriter } from "../../../src/session/transcript/InMemoryTranscriptWriter.js";
import { SessionMetadataStore } from "../../../src/session/metadata/SessionMetadataStore.js";
import type { SessionTitlePort } from "../../../src/session/title/SessionTitlePort.js";
import { createNativeSessionTitleProvider } from "../../../src/session/title/SessionTitleGenerator.js";
import { createModelRuntime } from "../../../src/model/ModelRuntime.js";
import { parseModelConfig } from "../../../src/model/config/parseModelConfig.js";
import { createPromptSuggestionGenerator } from "../../../src/session/prompt/PromptSuggestionGenerator.js";
import type { ModelInvokerPort } from "../../../src/agent/modules/protocol.js";
import type { CanonicalModelEvent } from "../../../src/model/index.js";

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<T>((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}

const tick = () => new Promise<void>(resolve => setImmediate(resolve));

function harness(provider: SessionTitlePort, closeError?: Error) {
  const order: string[] = [];
  const transcript = Object.assign(new InMemoryTranscriptWriter(), {
    close: async () => { order.push("transcript"); if (closeError) throw closeError; },
  });
  const metadataStore = new SessionMetadataStore({ transcript, sessionId: "s" });
  const loop: AgentLoopRunner = {
    snapshotFileState: () => ({}),
    dispose: async () => { order.push("loop"); },
    async *run(input) {
      return { messages: input.turn.messages, result: {
        type: "success", sessionId: "s", turnId: input.turn.turnId, stopReason: "completed",
        usage: {}, permissionDenials: [], turns: 1,
        startedAt: new Date().toISOString(), completedAt: new Date().toISOString(),
      } };
    },
  };
  const runner = new TurnRunner(loop, transcript, undefined, undefined, undefined,
    { cwd: process.cwd(), transcriptPath: "", collectFileArtifacts: false },
    { metadataStore, sessionTitleProvider: provider, autoGenerateSessionTitle: true });
  const session = new AgentSession({ sessionId: "s", turnRunner: runner });
  return { runner, transcript, metadataStore, order, async submit() {
    for await (const _event of session.submit({ type: "text", text: "First request" })) { /* drain */ }
  } };
}

function contains(error: unknown, expected: unknown): boolean {
  return error === expected || (error instanceof AggregateError && error.errors.some(item => contains(item, expected)));
}

for (const fails of [false, true]) {
  test(`title close awaits a noncooperative call and preserves failures=${fails}`, async () => {
    const call = deferred<string | null>();
    const providerError = new Error("original title failure");
    const closeError = new Error("original transcript close failure");
    let signal: AbortSignal | undefined;
    let providerDisposals = 0;
    const h = harness({ providerId: "shared", generate(input) { signal = input.signal; return call.promise; },
      dispose() { providerDisposals++; } }, fails ? closeError : undefined);
    await h.submit();
    let settled = false;
    const closing = h.runner.dispose();
    const observed = closing.then(() => { settled = true; return undefined; }, error => { settled = true; return error; });
    assert.equal(h.runner.dispose(), closing);
    try {
      assert.equal(signal?.aborted, true);
      await tick();
      assert.equal(settled, false);
      assert.deepEqual(h.order, []);
      await assert.rejects(h.metadataStore.saveTitle("late"), /closed/);
      if (fails) call.reject(providerError);
      else call.resolve("obsolete");
      const error = await observed;
      assert.equal(contains(error, providerError), fails);
      assert.equal(contains(error, closeError), fails);
      if (!fails) assert.equal(error, undefined);
      assert.deepEqual(h.order, ["transcript", "loop"]);
      assert.equal(h.metadataStore.getSnapshot().aiTitle, undefined);
      assert.equal(providerDisposals, 0, "the project retains ownership of the shared provider");
    } finally { call.resolve(null); await observed; }
  });
}

for (const cleanupFails of [false, true]) {
test(`native title cancellation awaits model body cleanup with failure=${cleanupFails}`, async () => {
  const entered = deferred<void>();
  const cleanup = deferred<void>();
  const cleanupError = new Error("native body cleanup failed");
  let cleanupStarted = false;
  let cleanupDone = false;
  const body = new ReadableStream<Uint8Array>({
    pull() { entered.resolve(); },
    async cancel() {
      cleanupStarted = true;
      await cleanup.promise;
      cleanupDone = true;
      if (cleanupFails) throw cleanupError;
    },
  });
  const modelRuntime = createModelRuntime(parseModelConfig({ providers: { test: {
    protocol: "openai", url: "https://example.test/v1", apiKey: "fixture", models: { model: {} },
  } } }), { fetch: async () => new Response(body) });
  const h = harness(createNativeSessionTitleProvider({ modelRuntime,
    agentModel: { id: "test", provider: "test", model: "model" } }));
  await h.submit();
  await entered.promise;
  await tick();
  assert.equal(body.locked, true);
  let settled = false;
  const closing = h.runner.dispose().then(() => { settled = true; return undefined; }, error => {
    settled = true;
    return error;
  });
  try {
    await tick();
    assert.equal(cleanupStarted, true);
    assert.equal(cleanupDone, false);
    assert.equal(settled, false);
    assert.deepEqual(h.order, []);
    cleanup.resolve();
    const error = await closing;
    if (cleanupFails) assert.ok(error instanceof AggregateError);
    else assert.equal(error, undefined);
    assert.equal(contains(error, cleanupError), cleanupFails);
    assert.equal(cleanupDone, true);
    assert.equal(body.locked, false);
    assert.deepEqual(h.order, ["transcript", "loop"]);
  } finally { cleanup.resolve(); await closing; }
});
}

test("synchronous title errors survive later successful title attempts until close", async () => {
  const original = new Error("synchronous provider failure");
  let calls = 0;
  const h = harness({ providerId: "sync", generate() {
    if (++calls === 1) throw original;
    return Promise.resolve("second attempt");
  } });
  await h.submit();
  await tick();
  await h.submit();
  await tick();
  assert.equal(calls, 2);
  assert.equal(h.metadataStore.getSnapshot().aiTitle, "second attempt");
  await assert.rejects(h.runner.dispose(), error => contains(error, original));
  assert.deepEqual(h.order, ["transcript", "loop"]);
});

test("title metadata persistence failure is retained through close", async () => {
  const original = new Error("title persistence failed");
  const h = harness({ providerId: "metadata", generate: async () => "generated" });
  const save = h.transcript.recordSessionMetadata.bind(h.transcript);
  h.transcript.recordSessionMetadata = async (...args) => {
    if (args[2].aiTitle) throw original;
    await save(...args);
  };
  await h.submit();
  await tick();
  await assert.rejects(h.runner.dispose(), error => contains(error, original));
  assert.equal(h.metadataStore.getSnapshot().aiTitle, undefined);
  assert.deepEqual(h.order, ["transcript", "loop"]);
});

test("native auxiliary title and suggestion use the selected plain model and settle after drain", async () => {
  const calls: string[] = [];
  const contexts: Array<{ runId?: string; operationId?: string; invocationId?: string; provider?: string; model?: string }> = [];
  const modelPort: Pick<ModelInvokerPort, "prepare" | "stream" | "settleInvocation"> = {
    async prepare({ request, context }: any) {
      calls.push("prepare");
      contexts.push({ runId: context.runId, operationId: context.operationId, invocationId: context.invocationId, provider: request.provider, model: request.model });
      return { request, provider: request.provider, model: request.model };
    },
    async *stream({ prepared }: any): AsyncGenerator<CanonicalModelEvent> {
      calls.push("stream-start");
      yield { type: "request_started", provider: prepared.provider, model: prepared.model };
      yield { type: "text_delta", text: prepared.request.metadata?.purpose === "session_title_generation" ? '{"title":"Selected title"}' : "Review the implementation" };
      yield { type: "message_end", finishReason: "stop" };
      calls.push("stream-drained");
    },
    async settleInvocation() {
      calls.push("settle");
      return undefined;
    },
  };
  const titleProvider = createNativeSessionTitleProvider({
    modelRuntime: { complete: async () => { throw new Error("legacy runtime must not be used"); } },
    modelPort,
    agentModel: { id: "default", provider: "old", model: "old-model" },
  });
  const title = await titleProvider.generate({
    text: "Build the selected model path", sessionId: "s", turnId: "t", signal: new AbortController().signal,
    model: { provider: "selected", model: "selected-model" },
    execution: { runId: "run-1", operationId: "op-1" },
  });
  const suggestion = await createPromptSuggestionGenerator({
    modelRuntime: { complete: async () => { throw new Error("legacy runtime must not be used"); } },
    modelPort,
    agentModel: { id: "default", provider: "old", model: "old-model" },
  })({
    userPrompt: "Build the selected model path", assistantResponse: "Implemented the path.", sessionId: "s", turnId: "t",
    signal: new AbortController().signal, model: { provider: "selected", model: "selected-model" },
    execution: { runId: "run-1", operationId: "op-1" },
  });
  assert.equal(title, "Selected title");
  assert.equal(suggestion, "Review the implementation");
  assert.deepEqual(calls, ["prepare", "stream-start", "stream-drained", "settle", "prepare", "stream-start", "stream-drained", "settle"]);
  assert.equal(contexts.length, 2);
  assert.deepEqual(contexts.map(({ runId, operationId }) => ({ runId, operationId })), [
    { runId: "run-1", operationId: "op-1" }, { runId: "run-1", operationId: "op-1" },
  ]);
  assert.deepEqual(contexts.map(({ provider, model }) => ({ provider, model })), [
    { provider: "selected", model: "selected-model" }, { provider: "selected", model: "selected-model" },
  ]);

  let sends = 0;
  const noIdentity = createNativeSessionTitleProvider({
    modelRuntime: { complete: async () => { throw new Error("legacy runtime must not be used"); } },
    modelPort: { ...modelPort, async prepare() { sends++; throw new Error("must not prepare"); } } as Pick<ModelInvokerPort, "prepare" | "stream" | "settleInvocation">,
    agentModel: { id: "default", provider: "old", model: "old-model" },
  });
  assert.equal(await noIdentity.generate({ text: "No identity", sessionId: "s", turnId: "t", signal: new AbortController().signal }), null);
  assert.equal(sends, 0);
});

for (const readFails of [false, true]) {
  test(`uncancelled native cleanup failure preserves original error through host close with read failure=${readFails}`, async () => {
    const readError = new Error("original response read failure");
    const cleanupError = new Error("original response cleanup failure");
    const cleanupEntered = deferred<void>();
    const cleanupGate = deferred<void>();
    const modelSettled = deferred<void>();
    let released = false;
    let modelError: unknown;
    let signal: AbortSignal | undefined;
    const response = { ok: true, status: 200, body: { getReader() { return {
      async read() { if (readFails) throw readError; return { done: true, value: undefined }; },
      async cancel() { cleanupEntered.resolve(); await cleanupGate.promise; throw cleanupError; },
      releaseLock() { released = true; },
    }; } } } as unknown as Response;
    const native = createModelRuntime(parseModelConfig({ providers: { test: {
      protocol: "openai", url: "https://example.test/v1", apiKey: "fixture", models: { model: {} },
    } } }), { fetch: async () => response });
    const modelRuntime = { async complete(...args: Parameters<typeof native.complete>) {
      signal = args[1]?.signal;
      try { return await native.complete(...args); }
      catch (error) { modelError = error; throw error; }
      finally { modelSettled.resolve(); }
    } };
    const h = harness(createNativeSessionTitleProvider({ modelRuntime,
      agentModel: { id: "test", provider: "test", model: "model" } }));
    try {
      await h.submit();
      await cleanupEntered.promise;
      assert.equal(signal?.aborted, false);
      assert.equal(released, false);
      cleanupGate.resolve();
      await modelSettled.promise;
      await tick();
      assert.equal(signal?.aborted, false, "cleanup must be classified without cancellation");
      assert.equal(released, true);
      if (readFails) {
        assert.ok(modelError instanceof AggregateError);
        assert.equal(modelError.errors[0], readError);
        assert.equal(modelError.errors[1], cleanupError);
        assert.equal(modelError.cause, readError);
      } else assert.equal(modelError, cleanupError);
      await assert.rejects(h.runner.dispose(), error => contains(error, modelError));
      assert.deepEqual(h.order, ["transcript", "loop"]);
    } finally { cleanupGate.resolve(); await modelSettled.promise; await h.runner.dispose().catch(() => undefined); }
  });
}
