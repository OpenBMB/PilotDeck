import assert from "node:assert/strict";
import test from "node:test";
import { GenerateContentResponse } from "@google/genai";

import { parseModelConfig } from "../../../src/model/config/parseModelConfig.js";
import type { CanonicalModelEvent, CanonicalModelRequest, ModelProtocol } from "../../../src/model/protocol/canonical.js";
import type { GoogleClientFactory } from "../../../src/model/providers/google/client.js";
import { complete, streamModel } from "../../../src/model/streaming/streamModel.js";
import { isModelCleanupFailure } from "../../../src/model/streaming/cleanupErrorSource.js";
import type { InvocationLogRecord } from "../../../src/storage/invocationStorage.js";

const request: CanonicalModelRequest = {
  provider: "test", model: "model", messages: [{ role: "user", content: [{ type: "text", text: "hello" }] }],
};

function config(protocol: ModelProtocol) {
  return parseModelConfig({ providers: { test: {
    protocol, url: "https://example.test/v1", apiKey: "test-key", models: { model: {} },
    retry: { requestMaxRetries: 0, streamMaxRetries: 0 },
  } } });
}

function audit() {
  const staged: InvocationLogRecord[] = [];
  const appended: InvocationLogRecord[] = [];
  return { staged, appended, invocation: {
    context: { workspaceId: "workspace", sessionId: "session", turnId: "turn", runId: "run",
      logicalCallId: "call", caller: "agent" as const },
    sink: { stage(record: InvocationLogRecord) { staged.push(record); },
      async append(record: InvocationLogRecord) { appended.push(record); } },
  } };
}

async function pullUntil(iterator: AsyncIterator<CanonicalModelEvent>, type: CanonicalModelEvent["type"]) {
  while (true) {
    const next = await iterator.next();
    assert.equal(next.done, false);
    if (next.value.type === type) return;
  }
}

function googleFactory(stream: AsyncGenerator<GenerateContentResponse>): GoogleClientFactory {
  return () => ({ models: {
    async generateContent() { throw new Error("unexpected complete"); },
    async generateContentStream() { return stream; },
  } });
}

function chunk(value: Partial<GenerateContentResponse> = {}): GenerateContentResponse {
  return Object.assign(new GenerateContentResponse(), value);
}

for (const method of ["complete", "stream"] as const) {
  for (const cleanupFails of [false, true]) {
    test(`${method} JSON response cancellation awaits body cleanup with failure=${cleanupFails}`, async () => {
      const log = audit();
      const controller = new AbortController();
      const cancellation = new Error("response read aborted");
      const cleanupFailure = new Error("response cleanup failed");
      let enter!: () => void;
      const entered = new Promise<void>(resolve => { enter = resolve; });
      let release!: () => void;
      const cleanup = new Promise<void>(resolve => { release = resolve; });
      let cleanupStarted = false;
      let drained = false;
      const body = new ReadableStream<Uint8Array>({
        pull() { enter(); },
        async cancel() {
          cleanupStarted = true;
          await cleanup;
          drained = true;
          if (cleanupFails) throw cleanupFailure;
        },
      });
      const options = { invocation: log.invocation, signal: controller.signal,
        fetch: async () => new Response(body, { headers: { "content-type": "application/json" } }) };
      let settled = false;
      const invocation = (async () => {
        if (method === "complete") await complete(request, config("openai"), options);
        else for await (const _event of streamModel(request, config("openai"), options)) {}
      })();
      const observed = invocation.then(() => { settled = true; return undefined; }, error => {
        settled = true;
        return error;
      });
      try {
        await entered;
        await new Promise<void>(resolve => setImmediate(resolve));
        assert.equal(body.locked, true, "the response reader must be active before cancellation");
        controller.abort(cancellation);
        await new Promise<void>(resolve => setImmediate(resolve));
        assert.equal(cleanupStarted, true);
        assert.equal(drained, false);
        assert.equal(settled, false, "model owner must await body cancellation");
        assert.equal(log.appended.length, 0);
      } finally { release(); await observed; }
      const failure = await observed;
      assert.equal(drained, true);
      if (cleanupFails) {
        assert.ok(failure instanceof AggregateError);
        assert.deepEqual(failure.errors, [cancellation, cleanupFailure]);
      } else assert.equal(failure, cancellation);
      assert.equal(log.appended.length, 1);
      assert.equal(log.appended[0]?.outcome, "aborted");
    });
  }
}

test("complete marks an un-cancelled body cancel-only failure by object identity", async () => {
  const cleanupFailure = new Error("body cancel failed");
  const reader = {
    async read() { return { done: true, value: undefined }; },
    async cancel() { throw cleanupFailure; },
    releaseLock() {},
  };
  const response = { ok: true, status: 200, body: { getReader() { return reader; } } } as unknown as Response;
  await assert.rejects(
    complete(request, config("openai"), { fetch: async () => response }),
    error => error === cleanupFailure && isModelCleanupFailure(error),
  );
  assert.equal(isModelCleanupFailure(new Error("same text")), false);
});

test("complete marks both the cleanup error and final aggregate for an un-cancelled read failure", async () => {
  const primary = new Error("body read failed");
  const cleanupFailure = new Error("body cancel failed");
  const reader = {
    async read() { throw primary; },
    async cancel() { throw cleanupFailure; },
    releaseLock() {},
  };
  const response = { ok: true, status: 200, body: { getReader() { return reader; } } } as unknown as Response;
  await assert.rejects(
    complete(request, config("openai"), { fetch: async () => response }),
    error => error instanceof AggregateError
      && error.errors[0] === primary
      && error.errors[1] === cleanupFailure
      && error.cause === primary
      && isModelCleanupFailure(error)
      && isModelCleanupFailure(cleanupFailure)
      && !isModelCleanupFailure(primary),
  );
});

test("ordinary provider errors and ordinary aggregates remain unclassified", () => {
  const ordinary = new Error("provider failed");
  const aggregate = new AggregateError([ordinary], "provider aggregate");
  assert.equal(isModelCleanupFailure(ordinary), false);
  assert.equal(isModelCleanupFailure(aggregate), false);
  assert.equal(isModelCleanupFailure(null), false);
  assert.equal(isModelCleanupFailure("cleanup failed"), false);
});

for (const closing of ["return", "abort"] as const) {
  for (const cleanupFails of [false, true]) {
    test(`SSE ${closing} awaits its original cleanup with failure=${cleanupFails}`, async () => {
      const log = audit();
      const controller = new AbortController();
      const cancellation = new Error("SSE read aborted");
      const cleanupFailure = new Error("SSE cleanup failed");
      let release!: () => void;
      const cleanup = new Promise<void>(resolve => { release = resolve; });
      let entered!: () => void;
      const cleanupEntered = new Promise<void>(resolve => { entered = resolve; });
      let cancels = 0;
      let drained = false;
      const body = new ReadableStream<Uint8Array>({
        start(stream) {
          stream.enqueue(new TextEncoder().encode('data: {"choices":[{"delta":{"content":"hello"}}]}\n\n'));
        },
        async cancel() {
          cancels += 1;
          entered();
          await cleanup;
          drained = true;
          if (cleanupFails) throw cleanupFailure;
        },
      });
      const iterator = streamModel(request, config("openai"), {
        invocation: log.invocation, signal: controller.signal, fetch: async () => new Response(body),
      })[Symbol.asyncIterator]();
      await pullUntil(iterator, "text_delta");
      if (closing === "abort") controller.abort(cancellation);
      let settled = false;
      const closingPromise = (closing === "return" ? iterator.return!() : (async () => {
        while (!(await iterator.next()).done) {}
      })()).then(() => { settled = true; return undefined; }, error => { settled = true; return error; });
      try {
        await cleanupEntered;
        await new Promise<void>(resolve => setImmediate(resolve));
        assert.equal(settled, false);
        assert.equal(drained, false);
        assert.equal(log.appended.length, 0);
      } finally { release(); await closingPromise; }
      const failure = await closingPromise;
      assert.equal(cancels, 1);
      assert.equal(drained, true);
      if (closing === "return") assert.equal(failure, cleanupFails ? cleanupFailure : undefined);
      else if (cleanupFails) {
        assert.ok(failure instanceof AggregateError);
        assert.deepEqual(failure.errors, [cancellation, cleanupFailure]);
      } else assert.equal(failure, cancellation);
      assert.equal(log.appended.length, 1);
      assert.equal(body.locked, false);
    });
  }
}

test("closing an SSE stream records one incomplete terminal after transport cleanup", async () => {
  const log = audit();
  let cancelled = 0;
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(new TextEncoder().encode('data: {"choices":[{"delta":{"content":"hello"}}]}\n\n'));
    },
    cancel() { cancelled += 1; },
  });
  const iterator = streamModel(request, config("openai"), {
    invocation: log.invocation, fetch: async () => new Response(body),
  })[Symbol.asyncIterator]();
  await pullUntil(iterator, "text_delta");
  await iterator.return?.();
  await iterator.return?.();
  assert.equal(cancelled, 1);
  assert.equal(log.staged.length, 1);
  assert.equal(log.appended.length, 1);
  assert.equal(log.appended[0]?.requestLogId, log.staged[0]?.requestLogId);
  assert.equal(log.appended[0]?.outcome, "incomplete");
  assert.equal(log.appended[0]?.responseComplete, false);
});

test("Google early return waits for cleanup including values yielded in finally", async () => {
  const log = audit();
  let startCleanup!: () => void;
  const cleanupStarted = new Promise<void>(resolve => { startCleanup = resolve; });
  let finishCleanup!: () => void;
  const cleanupGate = new Promise<void>(resolve => { finishCleanup = resolve; });
  let drained = false;
  const stream = (async function* (): AsyncGenerator<GenerateContentResponse> {
    try { yield chunk({ candidates: [{ content: { parts: [{ text: "hello" }] } }] }); }
    finally {
      startCleanup();
      await cleanupGate;
      yield chunk();
      drained = true;
    }
  })();
  const iterator = streamModel(request, config("google"), {
    invocation: log.invocation, googleClientFactory: googleFactory(stream),
  })[Symbol.asyncIterator]();
  await pullUntil(iterator, "text_delta");
  let closed = false;
  const closing = iterator.return!().then(() => { closed = true; });
  await cleanupStarted;
  assert.equal(closed, false);
  assert.equal(log.appended.length, 0);
  finishCleanup();
  await closing;
  assert.equal(drained, true);
  assert.equal(log.appended.length, 1);
  assert.equal(log.appended[0]?.outcome, "incomplete");
});

test("Google cleanup rejection is observable and still produces one audit terminal", async () => {
  const log = audit();
  const stream = (async function* (): AsyncGenerator<GenerateContentResponse> {
    try { yield chunk({ candidates: [{ content: { parts: [{ text: "hello" }] } }] }); }
    finally { throw new Error("SDK cleanup failed"); }
  })();
  const iterator = streamModel(request, config("google"), {
    invocation: log.invocation, googleClientFactory: googleFactory(stream),
  })[Symbol.asyncIterator]();
  await pullUntil(iterator, "text_delta");
  await assert.rejects(iterator.return!(), /SDK cleanup failed/);
  assert.equal(log.appended.length, 1);
  assert.equal(log.appended[0]?.outcome, "incomplete");
});

test("Google cancellation closes the SDK iterator and records an aborted terminal", async () => {
  const log = audit();
  const controller = new AbortController();
  let closed = false;
  const stream = (async function* (): AsyncGenerator<GenerateContentResponse> {
    try {
      yield chunk({ candidates: [{ content: { parts: [{ text: "hello" }] } }] });
      yield chunk();
    } finally { closed = true; }
  })();
  const iterator = streamModel(request, config("google"), {
    invocation: log.invocation, signal: controller.signal, googleClientFactory: googleFactory(stream),
  })[Symbol.asyncIterator]();
  await pullUntil(iterator, "text_delta");
  controller.abort(new Error("cancel stream"));
  await assert.rejects(async () => { while (!(await iterator.next()).done) {} }, /cancel stream/);
  assert.equal(closed, true);
  assert.equal(log.appended.length, 1);
  assert.equal(log.appended[0]?.outcome, "aborted");
});

for (const cleanupYields of [false, true]) {
  test(`Google cancellation preserves its cause when SDK cleanup fails after yield=${cleanupYields}`, async () => {
    const log = audit();
    const controller = new AbortController();
    const cancellation = new Error("Google stream cancelled");
    const cleanupFailure = new Error("Google SDK cleanup failed");
    let enter!: () => void;
    const entered = new Promise<void>(resolve => { enter = resolve; });
    let release!: () => void;
    const cleanupGate = new Promise<void>(resolve => { release = resolve; });
    const stream = (async function* (): AsyncGenerator<GenerateContentResponse> {
      try {
        yield chunk({ candidates: [{ content: { parts: [{ text: "hello" }] } }] });
        yield chunk();
      } finally {
        enter();
        await cleanupGate;
        if (cleanupYields) yield chunk();
        throw cleanupFailure;
      }
    })();
    const iterator = streamModel(request, config("google"), {
      invocation: log.invocation, signal: controller.signal, googleClientFactory: googleFactory(stream),
    })[Symbol.asyncIterator]();
    await pullUntil(iterator, "text_delta");
    controller.abort(cancellation);
    let settled = false;
    const closing = (async () => {
      while (!(await iterator.next()).done) {}
    })().then(() => { settled = true; return undefined; }, error => { settled = true; return error; });
    try {
      await entered;
      await new Promise<void>(resolve => setImmediate(resolve));
      assert.equal(settled, false);
      assert.equal(log.appended.length, 0);
    } finally { release(); await closing; }
    const failure = await closing;
    assert.ok(failure instanceof AggregateError);
    assert.deepEqual(failure.errors, [cancellation, cleanupFailure]);
    assert.equal(failure.cause, cancellation);
    assert.equal(log.appended.length, 1);
    assert.equal(log.appended[0]?.outcome, "aborted");
    assert.equal((await iterator.next()).done, true);
    assert.equal(log.appended.length, 1);
  });
}

test("Google read failure remains visible if SDK return also rejects", async () => {
  const log = audit();
  const readFailure = new Error("Google SDK read failed");
  const cleanupFailure = new Error("Google SDK return failed");
  const stream = (async function* (): AsyncGenerator<GenerateContentResponse> {})();
  stream.next = async () => { throw readFailure; };
  stream.return = async () => { throw cleanupFailure; };
  const iterator = streamModel(request, config("google"), {
    invocation: log.invocation, googleClientFactory: googleFactory(stream),
  })[Symbol.asyncIterator]();
  await pullUntil(iterator, "error");
  await assert.rejects(iterator.next(), error => {
    assert.ok(error instanceof AggregateError);
    assert.deepEqual(error.errors, [readFailure, cleanupFailure]);
    assert.equal(error.cause, readFailure);
    return true;
  });
  assert.equal(log.appended.length, 1);
  assert.equal(log.appended[0]?.outcome, "incomplete");
});

test("Google timeout retains ownership of an iterator initialized after the watchdog", async t => {
  const keepAlive = setTimeout(() => {}, 1000);
  t.after(() => clearTimeout(keepAlive));
  const log = audit();
  let releaseInitialization!: () => void;
  const initializationGate = new Promise<void>(resolve => { releaseInitialization = resolve; });
  let closed = false;
  const stream = (async function* (): AsyncGenerator<GenerateContentResponse> {})();
  const close = stream.return.bind(stream);
  stream.return = async value => { closed = true; return close(value); };
  const iterator = streamModel(request, config("google"), {
    invocation: log.invocation, streamTimeoutMs: 5,
    googleClientFactory: () => ({ models: {
      async generateContent() { throw new Error("unexpected complete"); },
      async generateContentStream() { await initializationGate; return stream; },
    } }),
  })[Symbol.asyncIterator]();
  await iterator.next();
  assert.equal((await iterator.next()).value.type, "error");
  let finished = false;
  const finishing = iterator.next().then(() => { finished = true; });
  await new Promise<void>(resolve => setImmediate(resolve));
  assert.equal(finished, false);
  releaseInitialization();
  await finishing;
  assert.equal(closed, true);
  assert.equal(log.appended.length, 1);
  assert.equal(log.appended[0]?.outcome, "timeout");
});

for (const protocol of ["openai", "google"] as const) {
  test(`${protocol} cancellation after request_started admits no provider send`, async () => {
    const log = audit();
    const controller = new AbortController();
    let sends = 0;
    const accounting: unknown[] = [];
    const iterator = streamModel(request, config(protocol), {
      invocation: log.invocation, signal: controller.signal,
      onTransportAccounting(attempts) { accounting.push(attempts); },
      fetch: async () => { sends += 1; throw new Error("unexpected send"); },
      googleClientFactory: () => ({ models: {
        async generateContent() { sends += 1; throw new Error("unexpected send"); },
        async generateContentStream() { sends += 1; throw new Error("unexpected send"); },
      } }),
    })[Symbol.asyncIterator]();
    assert.equal((await iterator.next()).value.type, "request_started");
    const cancellation = new Error("cancel before send");
    controller.abort(cancellation);
    await assert.rejects(iterator.next(), error => error === cancellation);
    assert.equal(sends, 0);
    assert.deepEqual(accounting, [[]]);
    // Both paths stage preparation before yielding; Google closes that audit in finally.
    const terminals = protocol === "google" ? 1 : 0;
    assert.equal(log.staged.length, 1);
    assert.equal(log.staged[0]?.responseComplete, false);
    assert.equal(log.appended.length, terminals);
    if (terminals) {
      assert.equal(log.staged[0]?.responseComplete, false);
      assert.equal(log.appended[0]?.outcome, "aborted");
      assert.equal(log.appended[0]?.responseComplete, false);
      assert.equal(log.appended[0]?.requestLogId, log.staged[0]?.requestLogId);
      assert.equal(log.appended[0]?.requestId, log.staged[0]?.requestId);
      assert.equal(log.appended[0]?.attempt, log.staged[0]?.attempt);
      assert.equal(log.appended[0]?.requestBody, log.staged[0]?.requestBody);
    }
    assert.equal((await iterator.next()).done, true);
    assert.equal(sends, 0);
    assert.equal(log.staged.length, 1);
    assert.equal(log.appended.length, terminals);
    assert.deepEqual(accounting, [[]]);
  });
}

for (const method of ["complete", "stream"] as const) {
  test(`${method} records one terminal if reading an HTTP error body rejects`, async () => {
    const log = audit();
    const response = new Response("error", { status: 503 });
    response.text = async () => { throw new Error("error body disconnected"); };
    const options = { invocation: log.invocation, fetch: async () => response };
    await assert.rejects(async () => {
      if (method === "complete") await complete(request, config("openai"), options);
      else for await (const _event of streamModel(request, config("openai"), options)) {}
    }, /error body disconnected/);
    assert.equal(log.staged.length, 1);
    assert.equal(log.appended.length, 1);
    assert.equal(log.appended[0]?.outcome, "transport_error");
    assert.equal(log.appended[0]?.httpStatus, 503);
    assert.equal(log.appended[0]?.responseComplete, false);
  });
}
