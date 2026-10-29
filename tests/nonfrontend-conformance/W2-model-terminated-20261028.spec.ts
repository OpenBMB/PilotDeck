import assert from "node:assert/strict";
import test from "node:test";
import { parseModelConfig } from "../../src/model/config/parseModelConfig.js";
import type { CanonicalModelEvent, CanonicalModelRequest } from "../../src/model/protocol/canonical.js";
import { isModelCleanupFailure } from "../../src/model/streaming/cleanupErrorSource.js";
import { streamModel } from "../../src/model/streaming/streamModel.js";

const request: CanonicalModelRequest = {
  provider: "local", model: "local",
  messages: [{ role: "user", content: [{ type: "text", text: "fixture" }] }],
};
const config = parseModelConfig({ providers: { local: {
  protocol: "openai", url: "https://example.test/v1", apiKey: "local-only",
  models: { local: {} }, retry: { streamMaxRetries: 2, baseDelayMs: 1 },
} } });
const frame = new TextEncoder().encode('data: {"choices":[{"index":0,"delta":{"content":"kept"},"finish_reason":null}]}\n\n');

function termination(): TypeError {
  return new TypeError("terminated", { cause: Object.assign(new Error("other side closed"), { code: "UND_ERR_SOCKET" }) });
}

async function collect(input: { primary?: unknown; cleanup?: unknown; controller?: AbortController }) {
  let reads = 0;
  let sends = 0;
  let cancels = 0;
  let releases = 0;
  const reader = {
    async read() {
      if (reads++ === 0) return { done: false, value: frame };
      if (input.primary !== undefined) throw input.primary;
      return { done: true, value: undefined };
    },
    async cancel() { cancels++; if (input.cleanup !== undefined) throw input.cleanup; },
    releaseLock() { releases++; },
  };
  const response = {
    ok: true, status: 200, headers: new Headers({ "content-type": "text/event-stream" }),
    body: { getReader: () => reader },
  } as unknown as Response;
  const events: CanonicalModelEvent[] = [];
  let failure: unknown;
  try {
    for await (const event of streamModel(request, config, {
      signal: input.controller?.signal,
      fetch: async () => { sends++; return response; },
    })) {
      events.push(event);
      if (event.type === "text_delta" && input.controller) input.controller.abort(input.primary);
    }
  } catch (error) { failure = error; }
  assert.equal(sends, 1);
  assert.equal(cancels, 1);
  assert.equal(releases, 1);
  assert.equal(events.filter(event => event.type === "text_delta").map(event => event.text).join(""), "kept");
  assert.equal(events.some(event => event.type === "message_end"), false);
  return { events, failure };
}

test("W2 terminated socket read retains raw primary identity and never resends", async () => {
  const primary = termination();
  const { events, failure } = await collect({ primary, cleanup: primary });
  assert.equal(failure, undefined);
  const errors = events.filter(event => event.type === "error");
  assert.equal(errors.length, 1);
  const canonical = errors[0]!.error;
  assert.equal(canonical.code, "RESULT_UNKNOWN");
  assert.equal(canonical.retryable, false);
  assert.equal(canonical.streamInterruption?.phase, "text");
  assert.equal((canonical.raw as { raw: unknown }).raw, primary);
  assert.equal(primary.cause && (primary.cause as { code: string }).code, "UND_ERR_SOCKET");
  assert.equal(isModelCleanupFailure(primary), false);
});

test("W2 terminated socket read preserves separate cleanup and primary identities", async () => {
  const primary = termination();
  const cleanup = termination();
  const { events, failure } = await collect({ primary, cleanup });
  assert.ok(failure instanceof AggregateError);
  assert.deepEqual(failure.errors, [primary, cleanup]);
  assert.equal(failure.errors[0], primary);
  assert.equal(failure.errors[1], cleanup);
  assert.equal(failure.cause, primary);
  assert.equal(events.some(event => event.type === "error"), false);
});

test("W2 terminated-shaped explicit abort preserves original reason", async () => {
  const primary = termination();
  const controller = new AbortController();
  const { events, failure } = await collect({ primary, controller });
  assert.equal(failure, primary);
  assert.equal(failure, controller.signal.reason);
  assert.equal(events.some(event => event.type === "error"), false);
});

for (const primary of [new TypeError("terminated"), new TypeError("invalid local conversion")]) {
  test(`W2 unrelated TypeError preserves original identity: ${primary.message}`, async () => {
    const { events, failure } = await collect({ primary });
    assert.equal(failure, primary);
    assert.equal(events.some(event => event.type === "error"), false);
  });
}

test("W2 terminated-shaped cleanup alone remains the original cleanup failure", async () => {
  const cleanup = termination();
  const { events, failure } = await collect({ cleanup });
  assert.equal(failure, cleanup);
  assert.equal(isModelCleanupFailure(cleanup), true);
  assert.equal(events.some(event => event.type === "error"), false);
});
