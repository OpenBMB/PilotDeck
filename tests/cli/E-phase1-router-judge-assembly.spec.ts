import assert from "node:assert/strict";
import test from "node:test";

import { ProjectModelRuntimeBundle, createPreparedJudgeInvoker } from "../../src/cli/ProjectModelRuntimeBundle.js";
import type { ModelRuntime } from "../../src/model/index.js";
import type { PilotConfigSnapshot } from "../../src/pilot/index.js";
import { DEFAULT_MODEL_CAPABILITIES } from "../../src/model/protocol/capabilities.js";

function snapshot(): PilotConfigSnapshot {
  return {
    version: 1, schemaVersion: 1, loadedAt: new Date(0), contentHash: "judge-fixture", sources: [], diagnostics: [],
    config: {
      agent: { model: { id: "fixture/local", provider: "fixture", model: "local" } },
      extension: { builtinPluginsEnabled: {}, includeHookEvents: false },
      model: { providers: {
        fixture: { id: "fixture", protocol: "openai", url: "http://127.0.0.1:1", apiKey: "local-fixture", headers: {},
          models: { local: { id: "local", capabilities: DEFAULT_MODEL_CAPABILITIES, multimodal: { input: ["text"] } } } },
      } },
    },
  };
}

function modelFixture(calls: string[], release?: Promise<void>): ModelRuntime {
  return {
    async *stream(_request, options) {
      calls.push("send");
      if (release) await release;
      options?.signal?.throwIfAborted();
      yield { type: "text_delta", text: "<tier>simple</tier>" };
      yield { type: "message_end", finishReason: "stop" };
    },
    async complete() { return { role: "assistant", content: [], finishReason: "stop" }; },
    getCapabilities() { return DEFAULT_MODEL_CAPABILITIES; },
    getMultimodal() { return { input: ["text"] }; },
    getProviderProtocol() { return "openai"; },
    getProviderBaseUrl() { return "http://127.0.0.1:1"; },
  };
}

function context(signal?: AbortSignal) {
  return { sessionId: "session", turnId: "turn", runId: "run", operationId: "operation", invocationId: "parent", abortSignal: signal };
}

test("CLI model assembly exposes a prepared judge over the original model owner", async () => {
  const calls: string[] = [];
  const bundle = new ProjectModelRuntimeBundle({ snapshot: snapshot(), modelFactory: () => modelFixture(calls) });
  const resources = bundle.stage();
  const judge = resources.judgeInvoker;
  assert.equal(typeof judge.prepare, "function");
  assert.equal(typeof judge.stream, "function");
  assert.equal(typeof judge.settleInvocation, "function");
  const parent = context();
  const prepared = await judge.prepare!({ request: { provider: "fixture", model: "local", messages: [{ role: "user", content: [{ type: "text", text: "classify" }] }] }, context: parent });
  const events = [];
  for await (const event of judge.stream!({ prepared, context: parent })) events.push(event);
  const accounting = await judge.settleInvocation!({ prepared, context: { ...parent, invocationId: parent.invocationId } });
  assert.equal(events.length, 2);
  assert.equal(accounting?.invocationId, "parent");
  assert.deepEqual(calls, ["send"]);
  await bundle.dispose();
});

test("CLI prepared judge drains cancellation before one settlement", async () => {
  const calls: string[] = [];
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  const model = modelFixture(calls, gate);
  const judge = createPreparedJudgeInvoker(model);
  const controller = new AbortController();
  const parent = { ...context(controller.signal) };
  const prepared = await judge.prepare!({ request: { provider: "fixture", model: "local", messages: [] }, context: parent });
  const running = (async () => {
    for await (const _event of judge.stream!({ prepared, context: parent })) { /* drain */ }
  })();
  for (let attempt = 0; calls.length === 0 && attempt < 20; attempt++) await new Promise(resolve => setTimeout(resolve, 0));
  assert.deepEqual(calls, ["send"]);
  controller.abort(new Error("judge cancelled"));
  release();
  await assert.rejects(running);
  const accounting = await judge.settleInvocation!({ prepared, context: parent });
  assert.equal(accounting?.attempts[0]?.status, "cancelled");
  assert.deepEqual(calls, ["send"]);
});
