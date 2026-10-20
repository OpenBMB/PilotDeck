import assert from "node:assert/strict";
import { createServer, request } from "node:http";
import test from "node:test";
import { createActiveRuntimeModelPorts } from "../../src/composition/activeRuntimeModelPorts.js";
import { createRuntimeHostCapabilityProvider } from "../../src/composition/publicHostRuntimeAdapter.js";
import { handlePublicHostHttpRequest } from "../../src/composition/publicHostHttpTransport.js";
import { ModelInvocationProviderRegistry } from "../../src/model/providers/ModelInvocationProviderRegistry.js";
import { parseModelConfig } from "../../src/model/config/parseModelConfig.js";
import type { CanonicalModelEvent } from "../../src/model/protocol/canonical.js";
import { encodeHostCapabilityStream } from "../../src/composition/publicHostWire.js";

for (const point of ["before-response", "active-stream", "invalid-status", "invalid-content-type"] as const) {
  test(`E-24 public-host HTTP disconnect at ${point} drains the selected provider`, async () => {
    const registry = new ModelInvocationProviderRegistry();
    const config = parseModelConfig({ providers: { fixture: {
      protocol: "openai", url: "https://fixture.invalid/v1", apiKey: "fixture", models: { selected: {} },
    } } });
    let entered = 0;
    let disposed = 0;
    let signal: AbortSignal | undefined;
    const bodyReady = gate();
    const releaseResponse = gate();
    const streamReady = gate();
    const handled = gate();
    const received = gate();
    let status: number | undefined;
    let responseBody: AsyncIterable<unknown> | undefined;
    registry.register({
      providerId: "fixture",
      stream(_request, options) {
        return (async function* (): AsyncGenerator<CanonicalModelEvent> {
          entered += 1;
          streamReady.open();
          await new Promise<void>((resolve) => {
            if (options?.signal?.aborted) resolve();
            else options?.signal?.addEventListener("abort", () => resolve(), { once: true });
          });
          yield { type: "message_end", finishReason: "stop" };
        })();
      },
      async complete() { return { role: "assistant", content: [], finishReason: "stop" }; },
      getCapabilities() { return config.providers.fixture!.models.selected!.capabilities; },
      getMultimodal() { return { input: ["text"] }; },
      getProviderProtocol() { return "openai"; },
      getProviderBaseUrl() { return "https://fixture.invalid/v1"; },
      dispose() { disposed += 1; },
    });
    const ports = createActiveRuntimeModelPorts({
      config, model: registry,
      catalog: async () => ({
        router: { enabled: false, autoAvailable: false },
        items: [{ id: "fixture/selected", provider: "fixture", model: "selected", displayName: "selected", capabilities: {}, available: true }],
      }),
    });
    const provider = createRuntimeHostCapabilityProvider({
      profile: { id: "phase1" }, model: { stream: ports.stream },
      tools: {}, skills: {}, context: { forTool() { return {}; } },
    });
    const server = createServer((req, res) => {
      void handlePublicHostHttpRequest(req, res, {
        token: "fixture",
        resolve: () => ({
          operations: provider.operations,
          async call(operation, input, options) {
            signal = options.signal;
            const response = await provider.call(operation, input, options);
            responseBody = response.body as AsyncIterable<unknown>;
            assert.equal(response.status, 200);
            bodyReady.open();
            if (point === "before-response") await releaseResponse.promise;
            if (point === "invalid-status") return { ...response, status: 999 };
            if (point === "invalid-content-type") return { ...response, headers: {} };
            return response;
          },
        }),
      }).finally(() => handled.open());
    });
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const address = server.address();
    assert.ok(address && typeof address !== "string");
    const client = request(`http://127.0.0.1:${address.port}/api/module-host/call`, {
      method: "POST", headers: { authorization: "Bearer fixture", "content-type": "application/json" },
    });
    client.on("error", () => {});
    client.on("response", (response) => {
      status = response.statusCode;
      response.on("error", () => {});
      response.on("end", () => received.open());
      response.resume();
    });
    client.end(JSON.stringify({
      principal: { pilotDeckUserId: "pd", tenantId: "tenant", actorUserId: "actor", agentId: "agent" },
      operation: "model_stream",
      input: { requestId: "phase1", modelId: "fixture/selected", request: {
        provider: "fixture", model: "selected", messages: [{ role: "user", content: [{ type: "text", text: "hello" }] }],
      } },
    }));
    try {
      await bodyReady.promise;
      if (point === "invalid-status" || point === "invalid-content-type") {
        await received.promise;
        await handled.promise;
        assert.equal(status, 502);
        void registry.dispose();
        await new Promise<void>((resolve) => setImmediate(resolve));
        assert.equal(disposed, 1);
        assert.equal(entered, 0);
        return;
      }
      if (point === "active-stream") await streamReady.promise;
      const aborted = signal!.aborted ? Promise.resolve() : new Promise<void>((resolve) => signal!.addEventListener("abort", () => resolve(), { once: true }));
      const draining = registry.dispose();
      assert.equal(disposed, 0);
      client.destroy();
      await aborted;
      releaseResponse.open();
      await handled.promise;
      await draining;
      assert.equal(signal!.aborted, true);
      assert.equal(entered, point === "active-stream" ? 1 : 0);
      assert.equal(disposed, 1);
      await registry.dispose();
      assert.equal(disposed, 1);
    } finally {
      client.destroy();
      releaseResponse.open();
      await responseBody?.[Symbol.asyncIterator]().return?.();
      server.closeAllConnections();
      await new Promise<void>((resolve) => server.close(() => resolve()));
      await registry.dispose();
    }
  });
}

for (const cleanupFails of [false, true]) {
  test(`E-24 HTTP pipeline serialization failure drains provider finally yields${cleanupFails ? " and retains cleanup failure" : ""}`, async () => {
    const registry = new ModelInvocationProviderRegistry();
    const cleanupStarted = gate();
    const releaseCleanup = gate();
    const handled = gate();
    const config = parseModelConfig({ providers: { fixture: {
      protocol: "openai", url: "https://fixture.invalid/v1", apiKey: "fixture", models: { selected: {} },
    } } });
    const cleanupFailure = new Error("provider cleanup failed");
    let disposed = 0;
    let finished = false;
    let transportError: unknown;
    let body: AsyncIterable<CanonicalModelEvent> | undefined;
    registry.register({
      providerId: "fixture",
      stream() {
        return (async function* (): AsyncGenerator<CanonicalModelEvent> {
          try {
            const invalid: Record<string, unknown> = { type: "text_delta" };
            invalid.self = invalid;
            yield invalid as unknown as CanonicalModelEvent;
          } finally {
            cleanupStarted.open();
            await releaseCleanup.promise;
            yield { type: "usage", usage: { inputTokens: 3 } };
            finished = true;
            if (cleanupFails) throw cleanupFailure;
          }
        })();
      },
      async complete() { return { role: "assistant", content: [], finishReason: "stop" }; },
      getCapabilities() { return config.providers.fixture!.models.selected!.capabilities; },
      getMultimodal() { return { input: ["text"] }; },
      getProviderProtocol() { return "openai"; },
      getProviderBaseUrl() { return "https://fixture.invalid/v1"; },
      dispose() { disposed += 1; },
    });
    const ports = createActiveRuntimeModelPorts({
      config, model: registry,
      catalog: async () => ({ router: { enabled: false, autoAvailable: false }, items: [{
        id: "fixture/selected", provider: "fixture", model: "selected", displayName: "selected", capabilities: {}, available: true,
      }] }),
    });
    const provider = createRuntimeHostCapabilityProvider({
      profile: { id: "phase1" }, model: { stream: ports.stream }, tools: {}, skills: {}, context: { forTool() { return {}; } },
    });
    // Retain the framing error before the HTTP boundary converts it to socket closure.
    const server = createServer((req, res) => {
      void handlePublicHostHttpRequest(req, res, { token: "fixture", resolve: () => ({
        operations: provider.operations,
        async call(operation, input, options) {
          const response = await provider.call(operation, input, options);
          body = response.body as AsyncIterable<CanonicalModelEvent>;
          return { ...response, body: (async function* () {
            try { yield* encodeHostCapabilityStream(body!, "application/x-ndjson"); }
            catch (error) { transportError = error; throw error; }
          })() };
        },
      }) }).finally(() => handled.open());
    });
    await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
    const address = server.address();
    assert.ok(address && typeof address !== "string");
    const client = request(`http://127.0.0.1:${address.port}/api/module-host/call`, {
      method: "POST", headers: { authorization: "Bearer fixture", "content-type": "application/json" },
    });
    client.on("error", () => {});
    client.on("response", response => { response.on("error", () => {}); response.resume(); });
    client.end(JSON.stringify({
      principal: { pilotDeckUserId: "pd", tenantId: "tenant", actorUserId: "actor", agentId: "agent" },
      operation: "model_stream", input: { requestId: "pipeline", modelId: "fixture/selected", request: {
        provider: "fixture", model: "selected", messages: [{ role: "user", content: [{ type: "text", text: "hello" }] }],
      } },
    }));
    let settled = false;
    void handled.promise.then(() => { settled = true; });
    try {
      await cleanupStarted.promise;
      const draining = registry.dispose();
      assert.equal(disposed, 0);
      assert.equal(settled, false);
      releaseCleanup.open();
      await handled.promise;
      assert.equal(finished, true, "HTTP completion must await the original iterator's final next");
      await draining;
      assert.equal(disposed, 1);
      if (cleanupFails) {
        assert.ok(transportError instanceof AggregateError);
        assert.equal(transportError.errors[0].code, "PILOTDECK_HOST_RESPONSE_INVALID");
        assert.equal(transportError.errors[1], cleanupFailure);
      } else {
        assert.equal((transportError as { code?: string })?.code, "PILOTDECK_HOST_RESPONSE_INVALID");
      }
    } finally {
      releaseCleanup.open();
      const iterator = body?.[Symbol.asyncIterator]();
      let next = await iterator?.return?.().catch(() => undefined);
      while (next && !next.done) next = await iterator!.next().catch(() => undefined);
      client.destroy();
      server.closeAllConnections();
      await new Promise<void>(resolve => server.close(() => resolve()));
      await registry.dispose();
    }
  });
}

for (const consumption of ["unused-return", "normal", "early-return"] as const) {
  test(`E-24 public model ${consumption} without a signal releases its exact retired provider`, async () => {
    const registry = new ModelInvocationProviderRegistry();
    const cleanupStarted = gate();
    const releaseCleanup = gate();
    const config = parseModelConfig({ providers: { fixture: {
      protocol: "openai", url: "https://fixture.invalid/v1", apiKey: "fixture", models: { selected: {} },
    } } });
    let entered = 0;
    let finished = false;
    let disposed = 0;
    const selected = {
      providerId: "fixture",
      stream() {
        return (async function* (): AsyncGenerator<CanonicalModelEvent> {
          entered += 1;
          try { yield { type: "text_delta", text: "selected generation" }; }
          finally {
            cleanupStarted.open();
            await releaseCleanup.promise;
            yield { type: "usage", usage: { inputTokens: 2 } };
            finished = true;
          }
        })();
      },
      async complete() { return { role: "assistant" as const, content: [], finishReason: "stop" as const }; },
      getCapabilities() { return config.providers.fixture!.models.selected!.capabilities; },
      getMultimodal() { return { input: ["text" as const] }; },
      getProviderProtocol() { return "openai" as const; },
      getProviderBaseUrl() { return "https://fixture.invalid/v1"; },
      dispose() { disposed += 1; },
    };
    registry.register(selected);
    const ports = createActiveRuntimeModelPorts({
      config, model: registry,
      catalog: async () => ({ router: { enabled: false, autoAvailable: false }, items: [{
        id: "fixture/selected", provider: "fixture", model: "selected", displayName: "selected", capabilities: {}, available: true,
      }] }),
    });
    const provider = createRuntimeHostCapabilityProvider({
      profile: { id: "phase1" }, model: { stream: ports.stream }, tools: {}, skills: {}, context: { forTool() { return {}; } },
    });
    const response = await provider.call("model_stream", {
      requestId: consumption, modelId: "fixture/selected", request: {
        provider: "fixture", model: "selected", messages: [{ role: "user", content: [{ type: "text", text: "hello" }] }],
      },
    }, { principal: { pilotDeckUserId: "pd", tenantId: "tenant", actorUserId: "actor", agentId: "agent" } });
    const body = response.body as AsyncIterable<CanonicalModelEvent>;
    const replacement = registry.replace({ ...selected, dispose() {} });
    let retired = false;
    const retirement = replacement.retired!.then(() => { retired = true; });
    try {
      if (consumption === "unused-return") {
        await body[Symbol.asyncIterator]().return?.();
        await retirement;
        assert.equal(entered, 0);
      } else {
        const framing = encodeHostCapabilityStream(body, "application/x-ndjson");
        assert.match(String((await framing.next()).value), /selected generation/);
        const closing = consumption === "early-return" ? framing.return() : framing.next();
        await cleanupStarted.promise;
        assert.equal(retired, false);
        assert.equal(disposed, 0);
        releaseCleanup.open();
        await closing;
        if (consumption === "normal") assert.equal((await framing.next()).done, true);
        assert.equal(finished, true);
        await retirement;
        assert.equal(entered, 1);
      }
      assert.equal(disposed, 1);
    } finally {
      releaseCleanup.open();
      let next = await body[Symbol.asyncIterator]().return?.();
      while (next && !next.done) next = await body[Symbol.asyncIterator]().next();
      await registry.dispose();
    }
  });
}

function gate(): { promise: Promise<void>; open(): void } {
  let open!: () => void;
  const promise = new Promise<void>((resolve) => { open = resolve; });
  return { promise, open };
}
