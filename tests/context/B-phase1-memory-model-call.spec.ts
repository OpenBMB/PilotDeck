import assert from "node:assert/strict";
import test from "node:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { LlmMemoryExtractor } from "../../src/context/memory/edgeclaw-memory-core/src/core/skills/llm-extraction.js";
import { EdgeClawMemoryService } from "../../src/context/memory/edgeclaw-memory-core/src/service.js";
import { EdgeClawMemoryProvider } from "../../src/context/memory/EdgeClawMemoryProvider.js";
import { MemoryAttachmentBuilder } from "../../src/context/memory/MemoryAttachmentBuilder.js";
import { createSessionMemoryModelBinding, createSessionMemoryModelCall } from "../../src/agent/session/SessionMemoryModelBinding.js";
import type { CanonicalModelEvent } from "../../src/model/index.js";

function gate() {
  let release!: () => void;
  const promise = new Promise<void>((resolve) => { release = resolve; });
  return { promise, release };
}

test("embedded retrieval delegates through the supplied native memory model call", async () => {
  const calls: Array<{ provider: string; model: string; systemPrompt: string; userPrompt: string }> = [];
  const extractor = new LlmMemoryExtractor({
    agents: { defaults: { model: { primary: "native/provider-model" } } },
    models: { providers: { native: { models: [{ id: "provider-model", api: "openai-responses" }] } } },
  }, undefined);
  const route = await extractor.decideFileMemoryRoute({
    query: "recall project context",
    modelCall: async (input) => {
      calls.push({ provider: input.provider, model: input.model, systemPrompt: input.systemPrompt, userPrompt: input.userPrompt });
      return '{"route":"project"}';
    },
    modelExecution: {
      sessionId: "session-memory",
      turnId: "turn-memory",
      runId: "run-memory",
      operationId: "operation-memory",
    },
  });
  assert.equal(route, "project");
  assert.equal(calls.length, 1);
  assert.deepEqual(calls[0] && { provider: calls[0].provider, model: calls[0].model }, {
    provider: "native",
    model: "provider-model",
  });
  assert.match(calls[0]!.systemPrompt, /long-term memory recall/);
  assert.match(calls[0]!.userPrompt, /recall project context/);
});

test("delegated memory extraction forwards the parent abort signal", async () => {
  const parent = new AbortController();
  let delegatedSignal: AbortSignal | undefined;
  let abortObserved: Promise<void> | undefined;
  const extractor = new LlmMemoryExtractor({
    agents: { defaults: { model: { primary: "native/provider-model" } } },
    models: { providers: { native: { models: [{ id: "provider-model", api: "openai-responses" }] } } },
  }, undefined);
  const resultPromise = extractor.decideFileMemoryRoute({
    query: "recall project context",
    signal: parent.signal,
    modelCall: async (input) => {
      delegatedSignal = input.signal;
      abortObserved = new Promise<void>((resolve) => {
        input.signal?.addEventListener("abort", () => resolve(), { once: true });
      });
      await abortObserved;
      throw new DOMException("cancelled", "AbortError");
    },
    modelExecution: {
      sessionId: "session-memory",
      turnId: "turn-memory",
      runId: "run-memory",
      operationId: "operation-memory",
    },
  });
  await new Promise<void>((resolve) => setImmediate(resolve));
  parent.abort();
  await assert.rejects(resultPromise, { name: "AbortError" });
  await abortObserved;
  assert.equal(delegatedSignal?.aborted, true);
});

for (const trigger of ["cancel", "timeout"] as const) {
  test(`native memory ${trigger} waits for cleanup, settlement and consumer and preserves the original error`, { timeout: 5000 }, async () => {
    const root = await mkdtemp(join(tmpdir(), "memory-drain-"));
    const service = new EdgeClawMemoryService({ workspaceDir: root, rootDir: root,
      llm: { provider: "native", model: "provider-model" } });
    const binding = createSessionMemoryModelBinding();
    const started = gate();
    const cleanupStarted = gate();
    const cleanup = gate();
    const settlementStarted = gate();
    const settlement = gate();
    const consumerStarted = gate();
    const consumer = gate();
    const parent = new AbortController();
    const originalError = new Error("original native stream failure");
    let prepares = 0;
    let streams = 0;
    let calls = 0;
    let completed = false;
    const stages: string[] = [];
    binding.bind({ modelPort: {
      async prepare(input) {
        prepares += 1;
        return { request: input.request, provider: input.request.provider, model: input.request.model };
      },
      stream({ context }): AsyncIterableIterator<CanonicalModelEvent> {
        streams += 1;
        return {
          async next() {
            started.release();
            await new Promise<void>(resolve => {
              if (context.abortSignal?.aborted) resolve();
              else context.abortSignal?.addEventListener("abort", () => resolve(), { once: true });
            });
            throw originalError;
          },
          async return() {
            stages.push("cleanup");
            cleanupStarted.release();
            await cleanup.promise;
            return { done: true, value: undefined };
          },
          [Symbol.asyncIterator]() { return this; },
        };
      },
      async settleInvocation({ context }) {
        stages.push("settlement");
        settlementStarted.release();
        await settlement.promise;
        return { invocationId: context.invocationId!, attempts: [], coverage: "attempts",
          knownCostUsd: 0, completeness: { unknownUsageCount: 0, unknownCostCount: 0, legacyUnknownCount: 0 } };
      },
    }, async consumeAccounting() {
      stages.push("consumer");
      consumerStarted.release();
      await consumer.promise;
    } });
    const nativeCall = createSessionMemoryModelCall(binding);
    const pending = new MemoryAttachmentBuilder(new EdgeClawMemoryProvider({ service })).build({
      query: "recall project context", sessionId: "session-memory", projectRoot: root, recentMessages: [],
      signal: parent.signal, timeoutMs: trigger === "timeout" ? 20 : undefined,
      modelCallRequired: true,
      modelCall: input => { calls += 1; return nativeCall(input); },
      modelExecution: { sessionId: "session-memory", turnId: "turn-memory", runId: "run-memory", operationId: "operation-memory" },
    }).then(value => { completed = true; return { value, error: undefined }; }, error => {
      completed = true;
      return { value: undefined, error };
    });
    try {
      await started.promise;
      if (trigger === "cancel") parent.abort(new Error("parent cancelled"));
      await cleanupStarted.promise;
      await new Promise<void>(resolve => setImmediate(resolve));
      assert.equal(completed, false);
      assert.deepEqual(stages, ["cleanup"]);
      cleanup.release();
      await settlementStarted.promise;
      await new Promise<void>(resolve => setImmediate(resolve));
      assert.equal(completed, false);
      settlement.release();
      await consumerStarted.promise;
      await new Promise<void>(resolve => setImmediate(resolve));
      assert.equal(completed, false);
      assert.equal(calls, 1);
      assert.equal(prepares, 1);
      assert.equal(streams, 1);
      consumer.release();
      assert.equal((await pending).error, originalError);
      assert.deepEqual(stages, ["cleanup", "settlement", "consumer"]);
    } finally {
      parent.abort();
      cleanup.release(); settlement.release(); consumer.release();
      await pending;
      await binding.dispose();
      service.close();
      await rm(root, { recursive: true, force: true });
    }
  });
}

test("legacy non-cooperative resolver retains bounded timeout compatibility", async () => {
  const original = gate();
  let calls = 0;
  const pending = new MemoryAttachmentBuilder({
    async retrieve() { calls += 1; await original.promise; return { systemContext: "late", diagnostics: [] }; },
    async captureTurn() {},
  }).build({ query: "query", sessionId: "session", projectRoot: "/tmp", recentMessages: [], timeoutMs: 5 });
  try {
    const result = await pending;
    assert.deepEqual(result.attachments, []);
    assert.match(result.diagnostics[0]!.message, /timed out/);
    assert.equal(calls, 1);
  } finally { original.release(); }
});

for (const trigger of ["cancel", "timeout"] as const) {
  test(`native ${trigger} waits for a late successful resolver and discards its context`, { timeout: 5000 }, async () => {
    const admitted = gate();
    const aborted = gate();
    const finished = gate();
    const parent = new AbortController();
    let completed = false;
    let calls = 0;
    const pending = new MemoryAttachmentBuilder({
      async retrieve(input) {
        calls += 1;
        input.signal!.addEventListener("abort", aborted.release, { once: true });
        admitted.release();
        await finished.promise;
        return { systemContext: "late native context", diagnostics: [] };
      },
      async captureTurn() {},
    }).build({ query: "recall", sessionId: "session", projectRoot: "/tmp", recentMessages: [],
      signal: parent.signal, timeoutMs: trigger === "timeout" ? 10 : undefined,
      modelCall: async () => "unused",
    }).then(result => { completed = true; return result; });
    try {
      await admitted.promise;
      if (trigger === "cancel") parent.abort();
      await aborted.promise;
      await new Promise<void>(resolve => setImmediate(resolve));
      assert.equal(completed, false);
      assert.equal(calls, 1);
      finished.release();
      const result = await pending;
      assert.deepEqual(result.attachments, []);
      if (trigger === "cancel") assert.deepEqual(result.diagnostics, []);
      else assert.match(result.diagnostics[0]!.message, /timed out/);
    } finally { finished.release(); await pending; }
  });
}

test("native project and manifest decisions preserve the original aggregate finalization error without retry", async () => {
  const extractor = new LlmMemoryExtractor({
    agents: { defaults: { model: { primary: "native/provider-model" } } },
    models: { providers: { native: { models: [{ id: "provider-model" }] } } },
  }, undefined);
  const streamError = new Error("stream");
  const finalizationError = new Error("consumer");
  const original = new AggregateError([streamError, finalizationError], "finalization", { cause: streamError });
  let calls = 0;
  const delegated = { modelCall: async () => { calls += 1; throw original; },
    modelExecution: { sessionId: "session", turnId: "turn", runId: "run", operationId: "operation" } };
  await assert.rejects(extractor.selectRecallProject({ ...delegated, query: "project", allowEmpty: true,
    shortlist: [{ projectId: "project", projectName: "Project", description: "", status: "active",
      updatedAt: "2026-10-20", score: 1, exact: 1, source: "query", matchedText: "project" }],
  }), error => error === original);
  await assert.rejects(extractor.selectFileManifestEntries({ ...delegated, query: "project", route: "project",
    manifest: [{ name: "memory", description: "", type: "project", scope: "project", updatedAt: "2026-10-20",
      file: "memory.md", relativePath: "memory.md", absolutePath: "/tmp/memory.md" }],
  }), error => error === original);
  assert.equal(calls, 2);
  assert.equal(original.cause, streamError);
  assert.deepEqual(original.errors, [streamError, finalizationError]);
});

test("required provider retrieval returns unavailable before the service when parent identity is absent", async () => {
  let serviceCalls = 0;
  const provider = new EdgeClawMemoryProvider({
    service: {
      retrieveContext: async () => {
        serviceCalls += 1;
        return { systemContext: "must not run" };
      },
      captureTurn: () => ({ captured: true, normalizedMessages: [], sessionKey: "session-memory" }),
    },
  });
  const result = await provider.retrieve({
    query: "recall project context",
    sessionId: "session-memory",
    projectRoot: "/tmp/project",
    recentMessages: [],
    modelCallRequired: true,
    modelCall: async () => '{"route":"project"}',
    modelExecution: { sessionId: "session-memory", turnId: "turn-memory", runId: "run-memory" },
  });
  assert.equal(serviceCalls, 0);
  assert.equal(result.diagnostics[0]?.code, "memory_model_unavailable");
});
