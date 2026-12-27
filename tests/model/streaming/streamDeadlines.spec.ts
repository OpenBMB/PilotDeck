import assert from "node:assert/strict";
import test from "node:test";
import { getEventListeners } from "node:events";
import { parseModelConfig } from "../../../src/model/config/parseModelConfig.js";
import type { CanonicalModelEvent } from "../../../src/model/protocol/canonical.js";
import { ModelProviderError } from "../../../src/model/protocol/errors.js";
import { streamModel } from "../../../src/model/streaming/streamModel.js";

const config = parseModelConfig({
  providers: {
    fixture: {
      protocol: "openai", url: "https://example.test/v1", apiKey: "synthetic",
      models: { model: {} }, retry: { streamIdleTimeoutMs: 100, streamMaxRetries: 0 },
    },
  },
});
const request = { provider: "fixture", model: "model", messages: [] };

test("a healthy model stream can exceed the idle timeout while chunks continue arriving", async t => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  let controller!: ReadableStreamDefaultController<Uint8Array>;
  const response = new Response(new ReadableStream({ start(c) { controller = c; } }));
  const stream = streamModel(request, config, { fetch: async () => response })[Symbol.asyncIterator]();
  const nextEvent = async () => (await stream.next()).value as CanonicalModelEvent;
  const delta = Buffer.from('data: {"choices":[{"delta":{"content":"part"}}]}\n\n');

  assert.equal((await nextEvent()).type, "request_started");
  controller.enqueue(delta);
  assert.equal((await nextEvent()).type, "message_start");
  assert.equal((await nextEvent()).type, "text_delta");
  for (let chunk = 0; chunk < 4; chunk++) {
    const read = nextEvent();
    t.mock.timers.tick(60);
    controller.enqueue(delta);
    assert.equal((await read).type, "text_delta");
  }
  controller.enqueue(Buffer.from('data: {"choices":[{"delta":{},"finish_reason":"stop"}]}\n\n'));
  controller.close();
  assert.equal((await nextEvent()).type, "message_end");
  assert.equal((await stream.next()).done, true);
});

test("the first response headers still have a deadline", async t => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  let dispatch!: () => void;
  const dispatched = new Promise<void>(resolve => { dispatch = resolve; });
  const fetch: typeof globalThis.fetch = async (_url, options) => new Promise((_resolve, reject) => {
    const signal = options!.signal!;
    signal.addEventListener("abort", () => reject(signal.reason), { once: true });
    dispatch();
  });
  const consume = async () => { for await (const _ of streamModel(request, config, { fetch })) {} };
  const result = assert.rejects(consume(), (error: unknown) =>
    error instanceof ModelProviderError && error.error.code === "timeout");
  await dispatched;
  t.mock.timers.tick(101);
  await result;
});

function stalledErrorResponse(status: number) {
  let started!: () => void;
  const reading = new Promise<void>(resolve => { started = resolve; });
  const response = new Response(new ReadableStream({
    pull() { started(); return new Promise<void>(() => {}); },
  }, { highWaterMark: 0 }), { status });
  return { reading, response };
}

test("cancelling after error headers stops a stalled diagnostic body", async t => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const abort = new AbortController();
  const { reading, response } = stalledErrorResponse(503);
  let attempts = 0;
  const consume = async () => {
    for await (const _ of streamModel(request, config, {
      signal: abort.signal, fetch: async () => { attempts++; return response; },
    })) {}
  };
  const result = assert.rejects(consume(), { name: "AbortError" });
  await reading;
  // Allow the header promise to resolve before cancelling the pending body read.
  await new Promise<void>(resolve => setImmediate(resolve));
  abort.abort();
  await result;
  assert.equal(attempts, 1);
});

test("a stalled diagnostic body preserves an HTTP authentication failure", async t => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const { reading, response } = stalledErrorResponse(401);
  const stream = streamModel(request, config, { fetch: async () => response })[Symbol.asyncIterator]();
  await stream.next();
  const errorEvent = stream.next();
  await reading;
  t.mock.timers.tick(101);
  const event = (await errorEvent).value as CanonicalModelEvent;
  assert.equal(event.type, "error");
  if (event.type === "error") {
    assert.equal(event.error.code, "auth_error");
    assert.equal(event.error.retryable, false);
  }
  assert.equal((await stream.next()).done, true);
});

for (const [protocol, frames] of [
  ["openai", [
    '{"choices":[{"delta":{"content":"ok"},"finish_reason":"stop"}]}',
    '{"choices":[],"usage":{"prompt_tokens":1,"completion_tokens":1,"total_tokens":2}}',
    '[DONE]',
  ]],
  ["anthropic", [
    '{"type":"message_delta","delta":{"stop_reason":"end_turn"},"usage":{"output_tokens":1}}',
    '{"type":"message_stop"}',
  ]],
  ["openai-responses", ['{"type":"response.completed","response":{"usage":{"output_tokens":1}}}']],
] as const) {
  test(`${protocol} finishes at its terminal frame even when the connection stays open`, async t => {
    t.mock.timers.enable({ apis: ["setTimeout"] });
    const currentConfig = parseModelConfig({
      providers: { fixture: { ...config.providers.fixture, protocol } },
    });
    let cancelled = false;
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(Buffer.from(frames.map(frame => `data: ${frame}\n\n`).join("")));
      },
      cancel() { cancelled = true; },
    });
    const events: CanonicalModelEvent[] = [];
    const consume = async () => {
      for await (const event of streamModel(request, currentConfig, { fetch: async () => new Response(body) })) {
        events.push(event);
      }
    };
    const result = consume();
    await new Promise<void>(resolve => setImmediate(resolve));
    assert.equal(cancelled, true);
    await result;
    assert.ok(events.some(event => event.type === "message_end"));
    assert.ok(events.some(event => event.type === "usage"));
    assert.ok(events.every(event => event.type !== "error"));
  });
}

test("a timed out stream can finish recovery before source cleanup settles", async t => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const abort = new AbortController();
  let release!: () => void;
  const cleanup = new Promise<void>(resolve => { release = resolve; });
  t.after(release);
  let cancelled = false;
  const response = new Response(new ReadableStream({
    cancel() { cancelled = true; return cleanup; },
  }));
  const stream = streamModel(request, config, { signal: abort.signal, fetch: async () => response });
  let errorCode: string | undefined;
  const consume = async () => {
    for await (const event of stream) {
      if (event.type === "error") errorCode = event.error.code;
    }
  };
  const result = consume();
  await new Promise<void>(resolve => setImmediate(resolve));
  t.mock.timers.tick(101);
  await new Promise<void>(resolve => setImmediate(resolve));
  assert.equal(cancelled, true);
  assert.ok(errorCode);
  assert.equal(getEventListeners(abort.signal, "abort").length, 0);
  await result;
});

test("a cancellation between events discards the rest of the buffered model frame", async () => {
  const abort = new AbortController();
  const stream = streamModel(request, config, {
    signal: abort.signal,
    fetch: async () => new Response('data: {"choices":[{"delta":{"content":"buffered"}}]}\n\ndata: [DONE]\n\n'),
  })[Symbol.asyncIterator]();
  assert.equal((await stream.next()).value?.type, "request_started");
  assert.equal((await stream.next()).value?.type, "message_start");
  abort.abort();
  await assert.rejects(stream.next(), { name: "AbortError" });
});

test("SSE accepts CR delimiters and a CRLF divided across network reads", async () => {
  const wire = [
    'data: {"choices":[\r',
    '\ndata: {"delta":{"content":"hello"}}]}\r\r',
    'data: {"choices":[{"delta":{},"finish_reason":"stop"}]}\r\ndata: [DONE]\r\n\r',
    '\n',
  ];
  const response = new Response(new ReadableStream({
    start(controller) {
      for (const chunk of wire) controller.enqueue(Buffer.from(chunk));
      controller.close();
    },
  }));
  const events: CanonicalModelEvent[] = [];
  for await (const event of streamModel(request, config, { fetch: async () => response })) events.push(event);
  assert.deepEqual(events.filter(event => event.type === "text_delta").map(event => event.text), ["hello"]);
  assert.ok(events.some(event => event.type === "message_end"));
  assert.ok(events.every(event => event.type !== "error"));
});

test("losing an optional usage trailer does not replay a finished assistant response", async t => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  let controller!: ReadableStreamDefaultController<Uint8Array>;
  const body = new ReadableStream<Uint8Array>({
    start(c) {
      controller = c;
      c.enqueue(Buffer.from('data: {"choices":[{"delta":{"content":"complete"},"finish_reason":"stop"}]}\n\n'));
    },
  });
  const stream = streamModel(request, config, { fetch: async () => new Response(body) })[Symbol.asyncIterator]();
  for (const type of ["request_started", "message_start", "text_delta", "message_end"]) {
    assert.equal((await stream.next()).value?.type, type);
  }
  controller.error(new Error("socket hang up"));
  assert.equal((await stream.next()).done, true);
});
