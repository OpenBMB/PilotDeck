import assert from "node:assert/strict";
import test from "node:test";

import {
  ModelInvocationProviderRegistry,
  type ModelInvocationProvider,
} from "../../src/model/providers/ModelInvocationProviderRegistry.js";
import type {
  CanonicalModelRequest,
  CanonicalModelResponse,
} from "../../src/model/protocol/canonical.js";

function gate() {
  let release!: () => void;
  const promise = new Promise<void>(resolve => { release = resolve; });
  return { promise, release };
}

function provider(
  complete: ModelInvocationProvider["complete"],
  dispose: NonNullable<ModelInvocationProvider["dispose"]>,
): ModelInvocationProvider {
  return {
    providerId: "selected",
    complete,
    dispose,
    async *stream() { throw new Error("Unexpected stream invocation"); },
    getCapabilities() {
      return {
        supportsToolUse: false,
        supportsStreaming: false,
        supportsParallelToolCalls: false,
        supportsThinking: false,
        supportsJsonSchema: false,
        supportsSystemPrompt: true,
        supportsPromptCache: false,
        maxContextTokens: 8192,
        maxOutputTokens: 1024,
      };
    },
    getMultimodal() { return { input: ["text"] }; },
    getProviderProtocol() { return "openai"; },
    getProviderBaseUrl() { return undefined; },
  };
}

for (const invocationFails of [false, true]) {
  for (const disposalFails of [false, true]) {
    test(`W2 replacement waits for actual provider disposal: invocationFails=${invocationFails}, disposalFails=${disposalFails}`, async () => {
      const registry = new ModelInvocationProviderRegistry();
      const invocation = gate();
      const disposal = gate();
      const disposalEntered = gate();
      const invocationFailure = new Error("Original invocation failed");
      const disposalFailure = new Error("Original resource cleanup failed");
      const oldResult: CanonicalModelResponse = {
        role: "assistant", content: [{ type: "text", text: "old" }], finishReason: "stop",
      };
      const newResult: CanonicalModelResponse = {
        role: "assistant", content: [{ type: "text", text: "new" }], finishReason: "stop",
      };
      const request: CanonicalModelRequest = {
        provider: "selected", model: "local", messages: [],
      };
      const calls = { old: 0, next: 0, oldDispose: 0, nextDispose: 0 };
      registry.register(provider(async received => {
        assert.strictEqual(received, request);
        calls.old++;
        await invocation.promise;
        if (invocationFails) throw invocationFailure;
        return oldResult;
      }, async () => {
        calls.oldDispose++;
        disposalEntered.release();
        await disposal.promise;
        if (disposalFails) throw disposalFailure;
      }));
      const oldCompletion = registry.complete(request);
      const oldAssertion = invocationFails
        ? assert.rejects(oldCompletion, error => error === invocationFailure)
        : oldCompletion.then(result => { assert.strictEqual(result, oldResult); });
      const replacement = registry.replace(provider(async received => {
        assert.strictEqual(received, request);
        calls.next++;
        return newResult;
      }, () => { calls.nextDispose++; }));
      assert.ok(replacement.retired);
      let retirementSettled = false;
      const retirement = replacement.retired.then(
        () => { retirementSettled = true; },
        error => { retirementSettled = true; throw error; },
      );
      const retirementAssertion = disposalFails
        ? assert.rejects(retirement, error => error === disposalFailure)
        : retirement;
      let shutdownAssertion: Promise<void> | undefined;
      try {
        assert.strictEqual(await registry.complete(request), newResult);
        assert.equal(calls.oldDispose, 0);
        invocation.release();
        await oldAssertion;
        await disposalEntered.promise;
        // The business lease has ended; the real provider disposer still owns a resource.
        await new Promise<void>(resolve => setImmediate(resolve));
        assert.equal(retirementSettled, false);
        assert.strictEqual(await registry.complete(request), newResult);
        const shutdown = registry.dispose();
        assert.strictEqual(registry.dispose(), shutdown);
        let shutdownSettled = false;
        const observedShutdown = shutdown.then(
          () => { shutdownSettled = true; },
          error => { shutdownSettled = true; throw error; },
        );
        shutdownAssertion = disposalFails
          ? assert.rejects(observedShutdown, error => error === disposalFailure)
          : observedShutdown;
        await new Promise<void>(resolve => setImmediate(resolve));
        assert.equal(shutdownSettled, false);
        assert.equal(retirementSettled, false);
        assert.deepEqual(calls, { old: 1, next: 2, oldDispose: 1, nextDispose: 1 });
        disposal.release();
        await retirementAssertion;
        await shutdownAssertion;
        if (disposalFails) await assert.rejects(registry.dispose(), error => error === disposalFailure);
        else await registry.dispose();
        assert.deepEqual(calls, { old: 1, next: 2, oldDispose: 1, nextDispose: 1 });
      } finally {
        invocation.release();
        disposal.release();
        await Promise.allSettled([oldAssertion, retirementAssertion, shutdownAssertion, registry.dispose()]);
      }
    });
  }
}
