import assert from "node:assert/strict";
import test from "node:test";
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
