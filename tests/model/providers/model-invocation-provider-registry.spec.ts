import assert from "node:assert/strict";
import test from "node:test";
import { GenerateContentResponse } from "@google/genai";

import {
  ModelInvocationProviderRegistry,
  createNativeModelInvocationProvider,
  parseModelConfig,
  type CanonicalModelEvent,
  type CanonicalModelRequest,
  type CanonicalModelResponse,
  type ModelInvocationProvider,
} from "../../../src/model/index.js";

const request: CanonicalModelRequest = {
  provider: "primary",
  model: "model",
  messages: [{ role: "user", content: [{ type: "text", text: "hello" }] }],
};

function provider(
  name: string,
  options: {
    stream?: (request: CanonicalModelRequest) => AsyncIterable<CanonicalModelEvent>;
    complete?: (request: CanonicalModelRequest) => Promise<CanonicalModelResponse>;
    onDispose?: () => void | Promise<void>;
  } = {},
): ModelInvocationProvider {
  return {
    providerId: "primary",
    stream: options.stream ?? (async function* () {
      yield { type: "text_delta", text: name };
    }),
    complete: options.complete ?? (async () => ({
      role: "assistant",
      content: [{ type: "text", text: name }],
      finishReason: "stop",
    })),
    getCapabilities() {
      return {
        supportsToolUse: true,
        supportsStreaming: true,
        supportsParallelToolCalls: false,
        supportsThinking: false,
        supportsJsonSchema: false,
        supportsSystemPrompt: true,
        supportsPromptCache: false,
        maxContextTokens: 8192,
        maxOutputTokens: 1024,
      };
    },
    getMultimodal() {
      return { input: ["text"] };
    },
    getProviderProtocol() {
      return "openai";
    },
    getProviderBaseUrl() {
      return `https://${name}.invalid`;
    },
    dispose: options.onDispose,
  };
}

for (const closing of ["return", "abort"] as const) {
  test(`native Google ${closing} holds its retired registry lease through actual SDK cleanup`, async () => {
    const registry = new ModelInvocationProviderRegistry();
    const controller = new AbortController();
    const cancellation = new Error("native Google cancelled");
    const cleanupFailure = new Error("native Google cleanup failed");
    let enter!: () => void;
    const entered = new Promise<void>(resolve => { enter = resolve; });
    let release!: () => void;
    const gate = new Promise<void>(resolve => { release = resolve; });
    let drained = false;
    let disposed = 0;
    const stream = (async function* (): AsyncGenerator<GenerateContentResponse> {
      try {
        yield Object.assign(new GenerateContentResponse(), {
          candidates: [{ content: { parts: [{ text: "hello" }] } }],
        });
        yield new GenerateContentResponse();
      } finally {
        enter();
        await gate;
        yield new GenerateContentResponse();
        drained = true;
        if (closing === "abort") throw cleanupFailure;
      }
    })();
    const config = parseModelConfig({ providers: { primary: {
      protocol: "google", url: "https://example.test", apiKey: "test-key", models: { model: {} },
      retry: { requestMaxRetries: 0, streamMaxRetries: 0 },
    } } });
    const native = createNativeModelInvocationProvider(config.providers.primary!, {
      googleClientFactory: () => ({ models: {
        async generateContent() { throw new Error("unexpected complete"); },
        async generateContentStream() { return stream; },
      } }),
    });
    registry.register({ ...native, dispose() { assert.equal(drained, true); disposed += 1; } });
    const iterator = registry.stream(request, { signal: controller.signal })[Symbol.asyncIterator]();
    while (true) {
      const next = await iterator.next();
      assert.equal(next.done, false);
      if (next.value.type === "text_delta") break;
    }
    const replacement = registry.replace(provider("new"));
    let retired = false;
    const retirement = replacement.retired!.then(() => { retired = true; });
    let stopped = false;
    const shutdown = registry.dispose().then(() => { stopped = true; });
    if (closing === "abort") controller.abort(cancellation);
    let settled = false;
    const closingPromise = (closing === "return" ? iterator.return!() : (async () => {
      while (!(await iterator.next()).done) {}
    })()).then(() => { settled = true; return undefined; }, error => { settled = true; return error; });
    try {
      await entered;
      await new Promise<void>(resolve => setImmediate(resolve));
      assert.equal(settled, false);
      assert.equal(retired, false);
      assert.equal(stopped, false);
      assert.equal(disposed, 0);
    } finally {
      release();
      await closingPromise;
      await retirement;
      await shutdown;
    }
    const failure = await closingPromise;
    if (closing === "abort") {
      assert.ok(failure instanceof AggregateError);
      assert.deepEqual(failure.errors, [cancellation, cleanupFailure]);
    } else assert.equal(failure, undefined);
    assert.equal(drained, true);
    assert.equal(disposed, 1);
    assert.equal((await iterator.next()).done, true);
  });
}

test("replacement publishes a new provider generation before the retired stream drains", async () => {
  const registry = new ModelInvocationProviderRegistry();
  let releaseOld!: () => void;
  let oldDisposed = 0;
  const oldStarted = new Promise<void>((resolveStarted) => {
    registry.register(provider("old", {
      stream: async function* () {
        yield { type: "text_delta", text: "old-start" };
        await new Promise<void>((resolveRelease) => {
          releaseOld = resolveRelease;
          resolveStarted();
        });
        yield { type: "text_delta", text: "old-end" };
      },
      onDispose() {
        oldDisposed += 1;
      },
    }));
  });

  const oldEvents: CanonicalModelEvent[] = [];
  const oldStream = (async () => {
    for await (const event of registry.stream(request)) {
      oldEvents.push(event);
    }
  })();
  await oldStarted;

  const replacement = registry.replace(provider("new"));
  assert.equal(replacement.registration.generation, 2);
  assert.equal(oldDisposed, 0, "the old provider remains alive for its accepted stream");

  const newEvents: CanonicalModelEvent[] = [];
  for await (const event of registry.stream(request)) {
    newEvents.push(event);
  }
  assert.deepEqual(newEvents, [{ type: "text_delta", text: "new" }]);

  releaseOld();
  await oldStream;
  await replacement.retired;
  assert.deepEqual(oldEvents, [
    { type: "text_delta", text: "old-start" },
    { type: "text_delta", text: "old-end" },
  ]);
  assert.equal(oldDisposed, 1);
  await registry.dispose();
});

test("unregister stops new invocations but drains an accepted completion", async () => {
  const registry = new ModelInvocationProviderRegistry();
  let releaseCompletion!: () => void;
  let disposed = 0;
  let started!: () => void;
  const completionStarted = new Promise<void>((resolveStarted) => {
    started = resolveStarted;
  });
  registry.register(provider("primary", {
    complete: async () => {
      started();
      await new Promise<void>((resolveRelease) => {
        releaseCompletion = resolveRelease;
      });
      return {
        role: "assistant",
        content: [{ type: "text", text: "complete" }],
        finishReason: "stop",
      };
    },
    onDispose() {
      disposed += 1;
    },
  }));

  const completion = registry.complete(request);
  await completionStarted;
  const unregistering = registry.unregister("primary");
  assert.throws(
    () => registry.getCapabilities("primary", "model"),
    /does not exist/,
    "a retired route cannot admit new work",
  );
  assert.equal(disposed, 0);

  releaseCompletion();
  assert.equal((await completion).content[0]?.type, "text");
  assert.equal(await unregistering, true);
  assert.equal(disposed, 1);
});

test("registry disposes every route even when one provider disposer fails", async () => {
  const registry = new ModelInvocationProviderRegistry();
  let healthyDisposed = 0;
  registry.register({ ...provider("broken"), providerId: "broken", dispose() { throw new Error("broken dispose"); } });
  registry.register({ ...provider("healthy"), providerId: "healthy", dispose() { healthyDisposed += 1; } });

  await assert.rejects(registry.dispose(), /broken dispose/);
  assert.equal(healthyDisposed, 1);
});

test("an unstarted stream releases its original generation on return", async () => {
  const registry = new ModelInvocationProviderRegistry();
  let streams = 0;
  let disposed = 0;
  registry.register(provider("old", {
    stream: async function* () { streams += 1; },
    onDispose() { disposed += 1; },
  }));
  const iterator = registry.stream(request)[Symbol.asyncIterator]();
  const replacement = registry.replace(provider("new"));
  assert.equal(disposed, 0);
  await iterator.return?.();
  await iterator.return?.();
  await replacement.retired;
  assert.equal(streams, 0);
  assert.equal(disposed, 1);
  await registry.dispose();
});

test("aborting an unstarted stream releases the lease without admitting provider work", async () => {
  const registry = new ModelInvocationProviderRegistry();
  const controller = new AbortController();
  let streams = 0;
  registry.register(provider("old", { stream: async function* () { streams += 1; } }));
  const iterator = registry.stream(request, { signal: controller.signal })[Symbol.asyncIterator]();
  const replacement = registry.replace(provider("new"));
  controller.abort(new Error("cancel before first pull"));
  await replacement.retired;
  await assert.rejects(iterator.next(), /cancel before first pull/);
  assert.equal(streams, 0);
  await registry.dispose();
});

test("shutdown waits for a retired generation and shares repeated disposal", async () => {
  const registry = new ModelInvocationProviderRegistry();
  let disposed = 0;
  registry.register(provider("old", { onDispose() { disposed += 1; } }));
  const iterator = registry.stream(request)[Symbol.asyncIterator]();
  await iterator.next();
  const replacement = registry.replace(provider("new"));
  let finished = false;
  const shutdown = registry.dispose();
  assert.equal(registry.dispose(), shutdown);
  void shutdown.then(() => { finished = true; });
  await Promise.resolve();
  assert.equal(finished, false);
  assert.equal(disposed, 0);
  await iterator.return?.();
  await replacement.retired;
  await shutdown;
  assert.equal(disposed, 1);
});

test("shutdown preserves a retired provider disposal failure", async () => {
  const registry = new ModelInvocationProviderRegistry();
  registry.register(provider("old", { onDispose() { throw new Error("retired disposal failed"); } }));
  const replacement = registry.replace(provider("new"));
  await assert.rejects(replacement.retired!, /retired disposal failed/);
  await assert.rejects(registry.dispose(), /retired disposal failed/);
});

test("a provider that yields during return keeps its generation until cleanup drains", async () => {
  const registry = new ModelInvocationProviderRegistry();
  let disposed = 0;
  registry.register(provider("old", {
    stream: async function* () {
      try {
        yield { type: "text_delta", text: "content" };
      } finally {
        yield { type: "usage", usage: { inputTokens: 3 } };
      }
    },
    onDispose() { disposed += 1; },
  }));
  const iterator = registry.stream(request)[Symbol.asyncIterator]();
  await iterator.next();
  const replacement = registry.replace(provider("new"));
  assert.equal((await iterator.return?.())?.done, false);
  await Promise.resolve();
  assert.equal(disposed, 0);
  assert.equal((await iterator.next()).done, true);
  await replacement.retired;
  assert.equal(disposed, 1);
  await registry.dispose();
});

test("throwing into an unstarted stream releases its lease without provider work", async () => {
  const registry = new ModelInvocationProviderRegistry();
  let streams = 0;
  registry.register(provider("old", { stream: async function* () { streams += 1; } }));
  const iterator = registry.stream(request)[Symbol.asyncIterator]();
  const replacement = registry.replace(provider("new"));
  await assert.rejects(iterator.throw!(new Error("close unused")), /close unused/);
  await replacement.retired;
  assert.equal(streams, 0);
  await registry.dispose();
});
