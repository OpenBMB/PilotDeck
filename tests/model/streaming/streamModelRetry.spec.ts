import assert from "node:assert/strict";
import test from "node:test";

import { parseModelConfig } from "../../../src/model/config/parseModelConfig.js";
import type { CanonicalModelEvent, CanonicalModelRequest, ProviderConfig } from "../../../src/model/protocol/canonical.js";
import type { GoogleClientFactory } from "../../../src/model/providers/google/client.js";
import { complete, resolveStreamIdleTimeout, streamModel, type ModelStreamRetryProgress } from "../../../src/model/streaming/streamModel.js";
import { ModelProviderError } from "../../../src/model/protocol/errors.js";

function createConfig(input: { timeoutMs?: number; streamMaxRetries?: number; streamIdleTimeoutMs?: number } = {}) {
  return parseModelConfig({
    providers: {
      test: {
        protocol: "openai",
        url: "https://example.test/v1",
        apiKey: "test-key",
        timeoutMs: input.timeoutMs,
        retry: {
          streamMaxRetries: input.streamMaxRetries ?? 1,
          streamIdleTimeoutMs: input.streamIdleTimeoutMs,
          baseDelayMs: 1,
        },
        models: { "test-model": {} },
      },
    },
  });
}

function createRequest(): CanonicalModelRequest {
  return {
    provider: "test",
    model: "test-model",
    messages: [{ role: "user", content: [{ type: "text", text: "hello" }] }],
  };
}

function createGoogleConfig(input: { timeoutMs?: number; streamMaxRetries?: number; streamIdleTimeoutMs?: number } = {}) {
  return parseModelConfig({
    providers: {
      test: {
        protocol: "google",
        url: "https://generativelanguage.googleapis.com/v1beta",
        apiKey: "test-key",
        timeoutMs: input.timeoutMs,
        retry: {
          streamMaxRetries: input.streamMaxRetries ?? 0,
          streamIdleTimeoutMs: input.streamIdleTimeoutMs,
          baseDelayMs: 1,
        },
        models: { "test-model": {} },
      },
    },
  });
}

function sse(data: string): Response {
  return new Response(data, { headers: { "content-type": "text/event-stream" } });
}

async function collect(stream: AsyncIterable<CanonicalModelEvent>): Promise<CanonicalModelEvent[]> {
  const events: CanonicalModelEvent[] = [];
  for await (const event of stream) events.push(event);
  return events;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

test("stream idle timeout defaults independently from provider request timeout", () => {
  const config = createConfig({ timeoutMs: 1 });
  const provider = config.providers.test!;

  assert.equal(resolveStreamIdleTimeout(provider), 600_000);
  assert.equal(resolveStreamIdleTimeout(provider, { streamTimeoutMs: 1234 }), 1234);
  assert.equal(resolveStreamIdleTimeout({ ...provider, retry: { streamIdleTimeoutMs: 5678 } }), 5678);
});

for (const [name, protocol, frame, expected] of [
  ["Responses top-level error", "openai-responses", { type: "error", code: "server_error", message: "Unavailable" }, 2],
  ["Responses nested failure", "openai-responses", { type: "response.failed", response: { error: { code: "rate_limit_exceeded", message: "Slow down" } } }, 2],
  ["Chat quota error", "openai", { error: { type: "invalid_request_error", code: "insufficient_quota", message: "Unavailable" } }, 1],
] as const) {
  test(`${name} applies the retry policy from the provider error code`, async () => {
    const config = createConfig();
    config.providers.test!.protocol = protocol;
    let requests = 0;
    const events = await collect(streamModel(createRequest(), config, { fetch: async () => {
      requests++;
      return sse("data: " + JSON.stringify(frame) + "\n\n");
    } }));
    assert.equal(requests, expected);
    const error = events.find(event => event.type === "error")?.error;
    assert.equal(error?.message, name === "Responses nested failure" ? "Slow down" : "Unavailable");
    if (expected === 1) assert.equal(error?.code, "billing");
  });
}

test("an incomplete optional usage frame at EOF does not replay finished Chat Completions output", async () => {
  let requests = 0;
  const events = await collect(streamModel(createRequest(), createConfig(), { fetch: async () => {
    requests++;
    return sse('data: {"choices":[{"delta":{"content":"Complete."},"finish_reason":"stop"}]}\n\n'
      + 'data: {"choices":[],"usage":{"prompt_tokens":');
  } }));
  assert.equal(requests, 1);
  assert.deepEqual(events.filter(e => e.type === "text_delta").map(e => e.text), ["Complete."]);
  assert.ok(events.some(e => e.type === "message_end" && e.finishReason === "stop"));
  assert.ok(events.every(e => e.type !== "error" && e.type !== "usage"));
});

test("a completed Responses stream still reports unrecoverable tool JSON", async () => {
  const config = createConfig();
  config.providers.test!.protocol = "openai-responses";
  const events = await collect(streamModel(createRequest(), config, { fetch: async () => sse([
    { type: "response.output_item.added", item: { id: "item-1", type: "function_call", name: "write_file" } },
    { type: "response.function_call_arguments.done", item_id: "item-1", arguments: "}" },
    { type: "response.completed", response: {} },
  ].map(frame => `data: ${JSON.stringify(frame)}\n\n`).join("")) }));
  assert.equal(events.find(e => e.type === "error")?.error.code, "invalid_tool_arguments");
  assert.ok(events.every(e => e.type !== "tool_call_end"));
});

test("a Responses content filter stops an unfinished tool without retry", async () => {
  const config = createConfig();
  config.providers.test!.protocol = "openai-responses";
  let requests = 0;
  const events = await collect(streamModel(createRequest(), config, { fetch: async () => {
    requests++;
    return sse([
      { type: "response.output_item.added", item: { type: "function_call", id: "call-1", name: "write_file" } },
      { type: "response.incomplete", response: { incomplete_details: { reason: "content_filter" } } },
    ].map(frame => "data: " + JSON.stringify(frame) + "\r\n\r\n").join(""));
  } }));
  assert.equal(requests, 1);
  assert.equal(events.find(event => event.type === "message_end")?.finishReason, "content_filter");
  assert.equal(events.some(event => event.type === "tool_call_end" || event.type === "error"), false);
});

test("reads multiline SSE data and legacy packed JSON events", async () => {
  const wire = [
    'data: {"choices": [',
    'data: {"delta": {"content":"one"}}]}',
    '',
    'data: {"choices":[{"delta":{"content":" two"}}]}',
    'data: {"choices":[{"delta":{},"finish_reason":"stop"}]}',
    'data: [DONE]',
    '', '',
  ].join("\r\n");
  const events = await collect(streamModel(createRequest(), createConfig({ streamMaxRetries: 0 }), {
    fetch: async () => sse(wire),
  }));
  assert.equal(events.filter(event => event.type === "text_delta").map(e => e.text).join(""), "one two");
  assert.ok(events.some(event => event.type === "message_end" && event.finishReason === "stop"));
  assert.ok(events.every(event => event.type !== "error"));
});

test("default retry budget survives five transient failures with bounded exponential backoff", async () => {
  const config = createConfig();
  config.providers.test!.retry = { baseDelayMs: 1, maxDelayMs: 8, jitter: 0 };
  let requests = 0;
  const progress: ModelStreamRetryProgress[] = [];
  const events = await collect(streamModel(createRequest(), config, {
    onRetryProgress: item => progress.push(item),
    fetch: async () => {
      if (++requests <= 5) throw new TypeError("Connection lost", { cause: { code: "ECONNRESET" } });
      return sse('data: {"choices":[{"delta":{"content":"recovered"},"finish_reason":"stop"}]}\n\n');
    },
  }));
  assert.equal(requests, 6);
  assert.deepEqual(progress.map(item => item.delayMs), [1, 2, 4, 8, 8]);
  assert.deepEqual(progress.map(item => [item.attempt, item.maxAttempts]), [[1, 5], [2, 5], [3, 5], [4, 5], [5, 5]]);
  assert.equal(events.filter(event => event.type === "text_delta").length, 1);
  assert.equal(events.some(event => event.type === "error"), false);
});

test("retries a first-token timeout and reports retry progress before recovering", async () => {
  const progress: ModelStreamRetryProgress[] = [];
  let requests = 0;
  const events = await collect(streamModel(createRequest(), createConfig(), {
    streamTimeoutMs: 10,
    onRetryProgress: item => progress.push(item),
    fetch: async (_input, init) => {
      if (++requests > 1) return sse("data: [DONE]\n\n");
      return new Promise<Response>((_resolve, reject) => {
        init!.signal!.addEventListener("abort", () => reject(init!.signal!.reason), { once: true });
      });
    },
  }));
  assert.equal(requests, 2);
  assert.equal(progress.length, 1);
  assert.equal(events.some(event => event.type === "error"), false);
});

test("retries Undici body termination before output and continues partial text without duplication", async () => {
  for (const partial of ["", "prefix"]) {
    let requests = 0;
    const events = await collect(streamModel(createRequest(), createConfig(), {
      fetch: async () => {
        if (++requests > 1) return sse('data: {"choices":[{"delta":{"content":"suffix"},"finish_reason":"stop"}]}\n\n');
        let sent = false;
        return new Response(new ReadableStream({
          pull(controller) {
            if (!sent && partial) {
              sent = true;
              controller.enqueue(new TextEncoder().encode(`data: ${JSON.stringify({ choices: [{ delta: { content: partial } }] })}\n\n`));
            } else controller.error(new TypeError("terminated", { cause: { code: "UND_ERR_SOCKET" } }));
          },
        }));
      },
    }));
    assert.equal(requests, 2);
    assert.equal(events.filter(event => event.type === "text_delta").map(event => event.text).join(""), partial + "suffix");
    assert.equal(events.some(event => event.type === "error"), false);
  }
});

test("cancellation interrupts backoff without another provider request", async () => {
  const abort = new AbortController();
  let requests = 0;
  await assert.rejects(collect(streamModel(createRequest(), createConfig(), {
    signal: abort.signal,
    onRetryProgress: () => abort.abort(),
    fetch: async () => { requests++; throw new Error("fetch failed"); },
  })), { name: "AbortError" });
  assert.equal(requests, 1);
});

test("completion retries HTTP transient errors and honors capped Retry-After", async () => {
  for (const status of [408, 429, 503]) {
    const config = createConfig();
    config.providers.test!.retry = { requestMaxRetries: 1, baseDelayMs: 1, maxDelayMs: 5, jitter: 0 };
    let requests = 0;
    const progress: ModelStreamRetryProgress[] = [];
    await complete(createRequest(), config, {
      onRetryProgress: item => progress.push(item),
      fetch: async () => ++requests === 1
        ? new Response(JSON.stringify({ error: { message: "temporarily unavailable" } }), { status, headers: { "retry-after": "30" } })
        : Response.json({ choices: [{ message: { role: "assistant", content: "recovered" }, finish_reason: "stop" }] }),
    });
    assert.equal(requests, 2);
    assert.equal(progress[0]?.delayMs, 5);
  }
});

test("does not retry permanent HTTP failures or ignore an explicit zero retry budget", async () => {
  for (const [status, retries] of [[401, 5], [402, 5], [400, 5], [503, 0]]) {
    const config = createConfig({ streamMaxRetries: retries });
    config.providers.test!.retry!.requestMaxRetries = retries;
    const response = () => new Response(JSON.stringify({ error: { message: "request rejected" } }), { status });
    let requests = 0;
    await assert.rejects(complete(createRequest(), config, { fetch: async () => { requests++; return response(); } }), ModelProviderError);
    assert.equal(requests, 1);
    requests = 0;
    const events = await collect(streamModel(createRequest(), config, { fetch: async () => { requests++; return response(); } }));
    assert.equal(requests, 1);
    assert.equal(events.some(event => event.type === "error"), true);
  }
});

test("stream request setup uses the stream timeout instead of provider timeout", async () => {
  const config = createConfig({ timeoutMs: 1, streamMaxRetries: 0 });
  const events = await collect(streamModel(createRequest(), config, {
    streamTimeoutMs: 30,
    fetch: async (_input, init) => {
      await new Promise<void>((resolve, reject) => {
        const timer = setTimeout(resolve, 5);
        const signal = init?.signal as AbortSignal | null;
        signal?.addEventListener("abort", () => {
          clearTimeout(timer);
          reject(signal.reason);
        }, { once: true });
      });
      return sse("data: [DONE]\n\n");
    },
  }));

  assert.equal(events.some((event) => event.type === "error"), false);
});

test("retries an interrupted stream only before the first content event", async () => {
  const config = createConfig();
  let requests = 0;
  const events = await collect(streamModel(createRequest(), config, {
    fetch: async () => {
      requests++;
      return requests === 1 ? sse("") : sse("data: [DONE]\n\n");
    },
  }));

  assert.equal(requests, 2);
  assert.equal(events.some((event) => event.type === "error"), false);
});

test("continues a pure text stream after interruption", async () => {
  const config = createConfig();
  const requestBodies: Array<Record<string, unknown>> = [];
  const events = await collect(streamModel(createRequest(), config, {
    fetch: async (_input, init) => {
      requestBodies.push(JSON.parse(String(init?.body)) as Record<string, unknown>);
      return requestBodies.length === 1
        ? sse('data: {"choices":[{"delta":{"content":"partial"}}]}\n\n')
        : sse("data: [DONE]\n\n");
    },
  }));

  assert.equal(requestBodies.length, 2);
  const messages = requestBodies[1]!.messages as Array<{ role: string; content: string }>;
  assert.equal(messages.at(-2)?.role, "assistant");
  assert.equal(messages.at(-2)?.content, "partial");
  assert.equal(events.some((event) => event.type === "error"), false);
});

test("continues literal tool examples as text across an interruption", async () => {
  const config = createConfig();
  const requestBodies: Array<Record<string, unknown>> = [];
  const prefix = '<tool_call>{"name":"write_file","arguments":{"path":"example.mjs"';
  const suffix = '}}</tool_call>';
  const events = await collect(streamModel(createRequest(), config, {
    fetch: async (_input, init) => {
      requestBodies.push(JSON.parse(String(init?.body)) as Record<string, unknown>);
      const choice = requestBodies.length === 1
        ? { delta: { content: prefix } }
        : { delta: { content: suffix }, finish_reason: "stop" };
      return sse(`data: ${JSON.stringify({ choices: [choice] })}\n\n`);
    },
  }));

  assert.equal(requestBodies.length, 2);
  const messages = requestBodies[1]!.messages as Array<{ role: string; content: string }>;
  assert.equal(messages.at(-2)?.role, "assistant");
  assert.equal(messages.at(-2)?.content, prefix);
  assert.equal(events.some((event) => event.type === "error" || event.type === "tool_call_end"), false);
  assert.equal(events.filter((event) => event.type === "text_delta").map((event) => event.text).join(""), prefix + suffix);
});

test("retains partial text if its continuation disconnects before output", async () => {
  const config = createConfig({ streamMaxRetries: 1 });
  let requests = 0;
  const events = await collect(streamModel(createRequest(), config, {
    fetch: async () => {
      requests++;
      return requests === 1
        ? sse('data: {"choices":[{"delta":{"content":"partial"}}]}\n\n')
        : sse("");
    },
  }));

  const error = events.find((event): event is Extract<CanonicalModelEvent, { type: "error" }> => event.type === "error");
  assert.equal(requests, 2);
  assert.equal(error?.error.streamInterruption?.phase, "text");
});

test("retains partial text when its continuation receives a terminal HTTP error", async () => {
  const config = createConfig({ streamMaxRetries: 1 });
  let requests = 0;
  const events = await collect(streamModel(createRequest(), config, {
    fetch: async () => {
      requests++;
      return requests === 1
        ? sse('data: {"choices":[{"delta":{"content":"partial"}}]}\n\n')
        : new Response(JSON.stringify({ error: { message: "rate limit exceeded" } }), { status: 429 });
    },
  }));

  const error = events.find((event): event is Extract<CanonicalModelEvent, { type: "error" }> => event.type === "error");
  assert.equal(requests, 2);
  assert.equal(error?.error.code, "rate_limit_error");
  assert.equal(error?.error.streamInterruption?.phase, "text");
});

test("retains partial text when continuation setup fails", async () => {
  const config = createConfig({ streamMaxRetries: 1 });
  let requests = 0;
  const events = await collect(streamModel(createRequest(), config, {
    fetch: async () => {
      requests++;
      if (requests === 1) {
        return sse('data: {"choices":[{"delta":{"content":"partial"}}]}\n\n');
      }
      throw new Error("fetch failed");
    },
  }));

  const error = events.find((event): event is Extract<CanonicalModelEvent, { type: "error" }> => event.type === "error");
  assert.equal(requests, 2);
  assert.equal(error?.error.streamInterruption?.phase, "text");
});

test("does not replay a stream after reasoning or tool-call output", async () => {
  const cases = [
    {
      name: "reasoning",
      payload: 'data: {"choices":[{"delta":{"reasoning_content":"think","content":"partial"}}]}\n\n',
      phase: "text",
    },
    {
      name: "tool call",
      payload: 'data: {"choices":[{"delta":{"tool_calls":[{"index":0,"id":"call-1","type":"function","function":{"name":"write_file","arguments":"{\\"path\\":\\"deck.mjs"}}]}}]}\n\n',
      phase: "tool_call",
    },
  ] as const;

  for (const item of cases) {
    const config = createConfig();
    let requests = 0;
    const events = await collect(streamModel(createRequest(), config, {
      fetch: async () => {
        requests++;
        return sse(item.payload);
      },
    }));

    const error = events.find((event): event is Extract<CanonicalModelEvent, { type: "error" }> => event.type === "error");
    assert.equal(requests, 1, item.name);
    assert.equal(error?.error.streamInterruption?.phase, item.phase, item.name);
  }
});

test("Google streaming uses an idle watchdog instead of an absolute SDK timeout", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  let firstWaiting!: () => void, secondWaiting!: () => void;
  let resumeFirst!: () => void, resumeSecond!: () => void;
  const firstRead = new Promise<void>(resolve => { firstWaiting = resolve; });
  const secondRead = new Promise<void>(resolve => { secondWaiting = resolve; });
  const firstGate = new Promise<void>(resolve => { resumeFirst = resolve; });
  const secondGate = new Promise<void>(resolve => { resumeSecond = resolve; });
  const config = createGoogleConfig({ timeoutMs: 1 });
  const clientTimeouts: Array<number | undefined> = [];
  const googleClientFactory: GoogleClientFactory = (provider: ProviderConfig) => {
    clientTimeouts.push(provider.timeoutMs);
    return {
      models: {
        generateContent: async () => ({} as never),
        generateContentStream: async () => (async function* () {
          yield { candidates: [{ content: { parts: [{ text: "a" }] } }] } as never;
          firstWaiting(); await firstGate;
          yield { candidates: [{ content: { parts: [{ text: "b" }] } }] } as never;
          secondWaiting(); await secondGate;
          yield { candidates: [{ finishReason: "STOP", content: { parts: [] } }] } as never;
        })(),
      },
    };
  };

  const pending = collect(streamModel(createRequest(), config, {
    streamTimeoutMs: 10,
    googleClientFactory,
  }));
  await firstRead;
  t.mock.timers.tick(8); resumeFirst();
  await secondRead;
  t.mock.timers.tick(8); resumeSecond();
  const events = await pending;

  assert.deepEqual(clientTimeouts, [undefined]);
  assert.equal(events.some((event) => event.type === "error"), false);
});

test("Google idle watchdog interrupts a stalled iterator", async () => {
  const config = createGoogleConfig();
  const googleClientFactory: GoogleClientFactory = () => ({
    models: {
      generateContent: async () => ({} as never),
      generateContentStream: async () => (async function* () {
        await sleep(15);
        yield { candidates: [{ finishReason: "STOP", content: { parts: [] } }] } as never;
      })(),
    },
  });

  const events = await collect(streamModel(createRequest(), config, {
    streamTimeoutMs: 5,
    googleClientFactory,
  }));

  const error = events.find((event): event is Extract<CanonicalModelEvent, { type: "error" }> => event.type === "error");
  assert.equal(error?.error.code, "timeout");
  assert.equal(error?.error.settingsFix?.configPath, "model.providers.<id>.retry.streamIdleTimeoutMs");
});

test("Google does not retry a TLS failure hidden behind a generic fetch message", async () => {
  let requests = 0;
  const events = await collect(streamModel(createRequest(), createGoogleConfig({ streamMaxRetries: 2 }), {
    googleClientFactory: () => ({ models: {
      generateContent: async () => ({} as never),
      generateContentStream: async () => {
        requests++;
        throw new TypeError('fetch failed', { cause: { code: 'CERT_HAS_EXPIRED' } });
      },
    } }),
  }));
  assert.equal(requests, 1);
  const error = events.find((event): event is Extract<CanonicalModelEvent, { type: 'error' }> => event.type === 'error');
  assert.equal(error?.error.code, 'tls_error');
});

test("a Google SDK authentication failure with timeout wording is permanent", async () => {
  let attempts = 0;
  const events = await collect(streamModel(createRequest(), createGoogleConfig({ streamMaxRetries: 2 }), {
    googleClientFactory: () => ({ models: {
      generateContent: async () => ({} as never),
      generateContentStream: async () => {
        attempts++;
        throw Object.assign(new Error("Unauthorized: timeout validating token"), { status: 401 });
      },
    } }),
  }));
  assert.equal(attempts, 1);
  const failure = events.find(event => event.type === "error");
  assert.equal(failure?.error.code, "auth_error");
  assert.equal(failure.error.retryable, false);
});

test("Google recovers a stream ending without a finish event", async () => {
  const config = createGoogleConfig();
  const googleClientFactory: GoogleClientFactory = () => ({
    models: {
      generateContent: async () => ({} as never),
      generateContentStream: async () => (async function* () {
        yield { candidates: [{ content: { parts: [{ text: "partial" }] } }] } as never;
      })(),
    },
  });

  const events = await collect(streamModel(createRequest(), config, { googleClientFactory }));

  const error = events.find((event): event is Extract<CanonicalModelEvent, { type: "error" }> => event.type === "error");
  assert.equal(error?.error.streamInterruption?.phase, "text");
  assert.equal(events.some((event) => event.type === "message_end"), false);
});

test("Google continues literal tool examples as text across an interruption", async () => {
  const config = createGoogleConfig({ streamMaxRetries: 1 });
  let requests = 0;
  const prefix = '<tool_call>{"name":"write_file","arguments":{"path":"example.mjs"';
  const suffix = '}}</tool_call>';
  const googleClientFactory: GoogleClientFactory = () => ({
    models: {
      generateContent: async () => ({} as never),
      generateContentStream: async () => {
        requests++;
        return (async function* () {
          yield {
            candidates: [{
              content: { parts: [{ text: requests === 1 ? prefix : suffix }] },
              ...(requests === 1 ? {} : { finishReason: "STOP" }),
            }],
          } as never;
        })();
      },
    },
  });

  const events = await collect(streamModel(createRequest(), config, { googleClientFactory }));

  assert.equal(requests, 2);
  assert.equal(events.some((event) => event.type === "error" || event.type === "tool_call_end"), false);
  assert.equal(events.filter((event) => event.type === "text_delta").map((event) => event.text).join(""), prefix + suffix);
});

test("Google stops reading once it emits a terminal event", async () => {
  const config = createGoogleConfig();
  let readAfterFinish = false;
  const googleClientFactory: GoogleClientFactory = () => ({
    models: {
      generateContent: async () => ({} as never),
      generateContentStream: async () => (async function* () {
        yield { candidates: [{ content: { parts: [{ text: "complete" }] } }] } as never;
        yield { candidates: [{ finishReason: "STOP", content: { parts: [] } }] } as never;
        readAfterFinish = true;
        throw new Error("stream closed after finish");
      })(),
    },
  });

  const events = await collect(streamModel(createRequest(), config, { googleClientFactory }));

  assert.equal(readAfterFinish, false);
  assert.equal(events.some((event) => event.type === "error"), false);
  assert.equal(events.filter((event) => event.type === "message_end").length, 1);
});

for (const stopAt of ["text_delta", "message_end"] as const) {
  test(`Google releases the SDK stream when its consumer leaves at ${stopAt}`, async () => {
    let signal: AbortSignal | undefined;
    let closed = false;
    const stream = streamModel(createRequest(), createGoogleConfig(), {
      googleClientFactory: () => ({ models: {
        generateContent: async () => ({} as never),
        generateContentStream: async params => {
          signal = params.config?.abortSignal;
          return (async function* () {
            try {
              yield { candidates: [{ finishReason: "STOP", content: { parts: [{ text: "complete" }] } }] } as never;
            } finally {
              closed = true;
            }
          })();
        },
      } }),
    });
    for await (const event of stream) if (event.type === stopAt) break;
    assert.equal(signal?.aborted, true);
    assert.equal(closed, true);
  });
}

test("Google cancellation drops remaining events from the same SDK chunk", async () => {
  const abort = new AbortController();
  const received: string[] = [];
  const stream = streamModel(createRequest(), createGoogleConfig(), {
    signal: abort.signal,
    googleClientFactory: () => ({ models: {
      generateContent: async () => ({} as never),
      generateContentStream: async () => (async function* () {
        yield { candidates: [{ finishReason: "STOP", content: { parts: [{ text: "buffered text" }] } }] } as never;
      })(),
    } }),
  });
  await assert.rejects(async () => {
    for await (const event of stream) {
      received.push(event.type);
      if (event.type === "message_start") abort.abort();
    }
  }, { name: "AbortError" });
  assert.deepEqual(received, ["request_started", "message_start"]);
});

test("first-token timeout uses stream-idle guidance", async () => {
  const config = createConfig({ streamMaxRetries: 0 });
  await assert.rejects(
    collect(streamModel(createRequest(), config, {
      streamTimeoutMs: 5,
      fetch: async (_input, init) => new Promise<Response>((_resolve, reject) => {
        const signal = init?.signal as AbortSignal;
        signal.addEventListener("abort", () => reject(signal.reason), { once: true });
      }),
    })),
    (error: unknown) => {
      const providerError = error as { error?: { settingsFix?: { configPath?: string } } };
      return providerError.error?.settingsFix?.configPath === "model.providers.<id>.retry.streamIdleTimeoutMs";
    },
  );
});
