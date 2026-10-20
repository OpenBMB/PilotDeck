import assert from "node:assert/strict";
import test from "node:test";
import { parseModelConfig } from "../../../src/model/config/parseModelConfig.js";
import { complete, streamModel, type ModelRuntimeOptions } from "../../../src/model/streaming/streamModel.js";
import type { CanonicalModelEvent, CanonicalModelRequest } from "../../../src/model/protocol/canonical.js";
import type { InvocationLogRecord } from "../../../src/storage/invocationStorage.js";

const request: CanonicalModelRequest = { provider: "test", model: "model",
  messages: [{ role: "user", content: [{ type: "text", text: "hello" }] }] };
function config(protocol: "openai" | "google" = "openai", retries = 2, url = "https://example.test/v1") {
  return parseModelConfig({ providers: { test: { protocol, url, apiKey: "test-key",
    retry: { requestMaxRetries: retries, streamMaxRetries: retries, baseDelayMs: 0, jitter: 0 }, models: { model: {} } } } });
}
function audit() {
  const staged: InvocationLogRecord[] = [], terminal: InvocationLogRecord[] = [];
  return { staged, terminal, invocation: { context: { workspaceId: "w", sessionId: "s", turnId: "t",
    runId: "r", logicalCallId: "logical", caller: "agent" as const }, sink: {
    stage(record: InvocationLogRecord) { staged.push(record); },
    async append(record: InvocationLogRecord) { terminal.push(record); },
  } } };
}
async function collect(options: ModelRuntimeOptions, modelConfig = config()) {
  const events: CanonicalModelEvent[] = [];
  for await (const event of streamModel(request, modelConfig, options)) events.push(event);
  return events;
}
function success(stream: boolean) {
  return stream ? new Response('data: {"choices":[{"delta":{"content":"ok"},"finish_reason":"stop"}],"usage":{"prompt_tokens":2,"completion_tokens":1}}\n\ndata: [DONE]\n\n',
    { headers: { "content-type": "text/event-stream" } })
    : new Response(JSON.stringify({ choices: [{ message: { role: "assistant", content: "ok" }, finish_reason: "stop" }],
      usage: { prompt_tokens: 2, completion_tokens: 1 } }));
}
for (const stream of [false, true]) {
  for (const exhausted of [false, true]) {
    test(`${stream ? "stream" : "complete"} preconnect failures obey original budget and retain each raw attempt (${exhausted})`, async () => {
      const log = audit();
      let sends = 0;
      const options: ModelRuntimeOptions = { invocation: log.invocation, fetch: async () => {
        sends++;
        if (exhausted || sends < 3) throw Object.assign(new Error("connection refused"), { code: "ECONNREFUSED" });
        return success(stream);
      } };
      if (exhausted) {
        await assert.rejects(stream ? collect(options) : complete(request, config(), options), error =>
          (error as { error?: { code?: string; retryable?: boolean } }).error?.code === "connection_refused"
          && (error as { error: { retryable: boolean } }).error.retryable === false);
      } else if (stream) {
        assert.equal((await collect(options)).filter(e => e.type === "usage").length, 1);
      } else await complete(request, config(), options);
      assert.equal(sends, 3);
      assert.equal(log.staged.length, sends);
      assert.equal(log.terminal.length, sends);
      assert.deepEqual(log.staged.map(r => r.attempt), [1, 2, 3]);
      assert.equal(new Set(log.staged.map(r => r.requestLogId)).size, sends);
      assert.ok(log.terminal.every((r, i) => r.requestLogId === log.staged[i]?.requestLogId && r.logicalCallId === "logical"));
    });
  }
  for (const failure of [Object.assign(new Error("socket reset"), { code: "ECONNRESET" }),
    new Error("ECONNREFUSED in message only"), new Error("request timeout")]) {
    test(`${stream ? "stream" : "complete"} ambiguous ${failure.message} sends once and preserves unknown`, async () => {
      let sends = 0;
      const log = audit();
      const options = { invocation: log.invocation, fetch: async () => { sends++; throw failure; } };
      await assert.rejects(stream ? collect(options) : complete(request, config(), options), error =>
        (error as { error?: { code?: string } }).error?.code === "RESULT_UNKNOWN");
      assert.equal(sends, 1);
      assert.equal(log.terminal.length, 1);
    });
  }
}

test("partial text and reported usage survive an incomplete stream with no continuation send", async () => {
  const log = audit();
  let sends = 0;
  const events = await collect({ invocation: log.invocation, fetch: async () => {
    sends++;
    return new Response('data: {"choices":[{"delta":{"content":"partial"}}],"usage":{"prompt_tokens":5,"completion_tokens":2}}\n\n',
      { headers: { "content-type": "text/event-stream" } });
  } });
  assert.equal(sends, 1);
  assert.equal(events.find(e => e.type === "text_delta")?.text, "partial");
  assert.equal(events.find(e => e.type === "usage")?.usage.inputTokens, 5);
  assert.equal(events.find(e => e.type === "error")?.error.code, "RESULT_UNKNOWN");
  assert.equal(log.terminal[0]?.outcome, "incomplete");
});

test("empty stream is unknown and cannot be retried", async () => {
  let sends = 0;
  const events = await collect({ fetch: async () => { sends++; return new Response("", { headers: { "content-type": "text/event-stream" } }); } });
  assert.equal(sends, 1);
  assert.equal(events.find(e => e.type === "error")?.error.code, "RESULT_UNKNOWN");
});

for (const status of [429, 500, 503]) {
  test(`HTTP ${status} alone does not authorize a resend`, async () => {
    let sends = 0;
    const events = await collect({ fetch: async () => { sends++; return new Response('{"error":{"message":"retry later"}}', { status }); } });
    assert.equal(sends, 1);
    assert.equal(events.find(e => e.type === "error")?.error.retryable, false);
    if (status >= 500) assert.equal(events.find(e => e.type === "error")?.error.code, "RESULT_UNKNOWN");
  });
}

test("unversioned URL response mismatch does not probe another POST endpoint", async () => {
  let sends = 0;
  await assert.rejects(complete(request, config("openai", 2, "https://example.test"), { fetch: async () => {
    sends++; return new Response("{}");
  } }));
  assert.equal(sends, 1);
});

for (const stream of [false, true]) {
  test(`${stream ? "stream" : "complete"} cancellation during safe retry backoff prevents the next send`, async () => {
    const controller = new AbortController();
    let sends = 0;
    const options = { signal: controller.signal, retryPolicy: { decide: () => ({ maxRetries: 2, delayMs: 1000 }) },
      fetch: async () => {
        sends++;
        setImmediate(() => controller.abort(new Error("cancel retry")));
        throw Object.assign(new Error("not connected"), { code: "ECONNREFUSED" });
      } };
    await assert.rejects(stream ? collect(options) : complete(request, config(), options), /cancel retry/);
    assert.equal(sends, 1);
  });
}

for (const stream of [false, true]) {
  test(`Google ${stream ? "stream" : "complete"} unknown SDK failure sends once`, async () => {
    let sends = 0;
    const log = audit();
    const options: ModelRuntimeOptions = { invocation: log.invocation, googleClientFactory: () => ({ models: {
      async generateContent() { sends++; throw new Error("socket hang up"); },
      async generateContentStream() { sends++; throw new Error("socket hang up"); },
    } }) };
    if (stream) assert.equal((await collect(options, config("google"))).find(e => e.type === "error")?.error.code, "RESULT_UNKNOWN");
    else await assert.rejects(complete(request, config("google"), options), error =>
      (error as { error?: { code?: string } }).error?.code === "RESULT_UNKNOWN");
    assert.equal(sends, 1);
    assert.equal(log.terminal.length, 1);
  });
}

for (const protocol of ["openai", "google"] as const) {
  for (const streaming of [false, true]) {
    test(`${protocol} ${streaming ? "stream" : "complete"} cancellation in audit stage prevents send`, async () => {
      const controller = new AbortController();
      const log = audit();
      let sends = 0;
      const options: ModelRuntimeOptions = { signal: controller.signal,
        invocation: { ...log.invocation, sink: { ...log.invocation.sink, stage(record) {
          log.invocation.sink.stage(record);
          controller.abort(new Error("cancel at stage"));
        } } },
        fetch: async () => { sends++; return success(streaming); },
        googleClientFactory: () => ({ models: {
          async generateContent() { sends++; return {} as never; },
          async generateContentStream() { sends++; return (async function* () {})(); },
        } }),
      };
      await assert.rejects(streaming ? collect(options, config(protocol)) : complete(request, config(protocol), options), /cancel at stage/);
      assert.equal(sends, 0);
      assert.equal(log.staged.length, 1);
      assert.equal(log.terminal[0]?.outcome, "aborted");
    });
  }
}

for (const streaming of [false, true]) {
  test(`Google ${streaming ? "stream" : "complete"} preconnect exhaustion has three distinct attempts`, async () => {
    let sends = 0;
    const log = audit();
    const fail = () => { sends++; throw Object.assign(new Error("connect failed"), { code: "ECONNREFUSED" }); };
    const options: ModelRuntimeOptions = { invocation: log.invocation, googleClientFactory: () => ({ models: {
      async generateContent() { return fail(); }, async generateContentStream() { return fail(); },
    } }) };
    if (streaming) {
      const error = (await collect(options, config("google"))).find(e => e.type === "error")?.error;
      assert.equal(error?.code, "ECONNREFUSED");
      assert.equal(error?.retryable, false);
    }
    else await assert.rejects(complete(request, config("google"), options), error =>
      (error as { error?: { code?: string; retryable?: boolean } }).error?.code === "ECONNREFUSED"
      && (error as { error: { retryable: boolean } }).error.retryable === false);
    assert.equal(sends, 3);
    assert.deepEqual(log.terminal.map(r => r.attempt), [1, 2, 3]);
    assert.equal(new Set(log.terminal.map(r => r.requestLogId)).size, 3);
  });
}
