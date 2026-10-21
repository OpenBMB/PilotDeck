import assert from "node:assert/strict";
import test from "node:test";
import { AgentLoop } from "../../../src/agent/loop/AgentLoop.js";
import { AgentLoopModelState } from "../../../src/agent/loop/model/AgentLoopModelState.js";
import type { LoopPlugin } from "../../../src/agent/loop/plugins/protocol.js";
import type { AgentRuntimeConfig } from "../../../src/agent/runtime/AgentRuntimeConfig.js";
import { createSidecarAgentTurnCapabilities } from "../../../src/agent/runtime/createSidecarAgentTurnCapabilities.js";
import { RuntimeObservation, type RuntimeRecord } from "../../../src/agent/runtime/observation/RuntimeObservation.js";
import type { CanonicalModelRequest } from "../../../src/model/index.js";
import { createDefaultPermissionContext } from "../../../src/permission/index.js";

test("explicit output cap bounds selected, fallback and restored recovery requests", () => {
  const config = { provider: "p", model: "parent", isSubagent: true,
    maxOutputTokens: 50, requestMaxOutputTokens: 120,
    subagentModel: { provider: "p", model: "child", maxOutputTokens: 900 } };
  const metadata = { getModelTokenLimits: (_provider: string, model: string) => ({ maxContextTokens: 10000, maxOutputTokens: model === "small" ? 60 : 1000 }) };
  const state = new AgentLoopModelState(config, metadata);
  assert.equal(state.currentMaxOutputTokens("p", "child"), 120);
  assert.equal(state.currentMaxOutputTokens("other", "fallback"), 120);
  assert.equal(state.currentMaxOutputTokens("other", "small"), 60);
  for (const [provider, model] of [["p", "child"], ["other", "fallback"]] as const) {
    state.updateTokenCaps(provider, model, { attemptMaxOutputTokens: 800, requestedMaxOutputTokens: 700,
      sessionMaxOutputTokens: 600, hardMaxOutputTokens: 500 });
    assert.equal(state.applyTokenCapsToRequest({ provider, model, messages: [], maxOutputTokens: 900 }, provider, model).maxOutputTokens, 120);
    state.consumeAttemptOutputCap(provider, model);
    assert.equal(state.currentMaxOutputTokens(provider, model), 120);
  }
  const restored = new AgentLoopModelState(config, metadata, state.snapshotModelSessionState());
  restored.beginRun();
  assert.equal(restored.currentMaxOutputTokens("other", "fallback"), 120);
  restored.updateTokenCaps("p", "child", { hardMaxOutputTokens: 40 });
  assert.equal(restored.currentMaxOutputTokens("p", "child"), 40);
});

test("absent explicit output cap retains capacity and recovery compatibility", () => {
  const state = new AgentLoopModelState({ provider: "p", model: "parent", isSubagent: true,
    maxOutputTokens: 50, subagentModel: { provider: "p", model: "child", maxOutputTokens: 900 } }, {});
  assert.equal(state.currentMaxOutputTokens("p", "child"), 900);
  assert.equal(state.currentMaxOutputTokens("other", "fallback"), undefined);
  state.updateTokenCaps("other", "fallback", { requestedMaxOutputTokens: 800 });
  assert.equal(state.currentMaxOutputTokens("other", "fallback"), 800);
});

test("explicit request policy rejects invalid output limits before execution", () => {
  for (const requestMaxOutputTokens of [0, -1, 1.5, Infinity, Number.MAX_SAFE_INTEGER + 1]) {
    assert.throws(() => new AgentLoopModelState({ provider: "p", model: "m", requestMaxOutputTokens }, {}), /positive safe integer/);
  }
});

test("final routed output cap survives plugin enlargement or removal and matches canonical send", async t => {
  for (const mode of ["raise", "remove", "narrow", "none", "capacity", "legacy", "uncapped"] as const) {
    await t.test(mode, async () => {
      const result = await run(mode);
      const expected = mode === "narrow" ? 40 : mode === "capacity" ? 60 : mode === "uncapped" ? 800 : 120;
      assert.equal(result.sent.length, 1);
      assert.equal(result.sent[0]!.provider, "other");
      assert.equal(result.sent[0]!.model, "fallback");
      assert.equal(result.sent[0]!.maxOutputTokens, expected);
      assert.deepEqual(result.records.find(record => record.name === "request.canonical")!.data.request, result.sent[0]);
      assert.equal(result.prepares, 1);
    });
  }
});

async function run(mode: "raise" | "remove" | "narrow" | "none" | "capacity" | "legacy" | "uncapped") {
  const records: RuntimeRecord[] = [];
  const sent: CanonicalModelRequest[] = [];
  let prepares = 0;
  const plugins: LoopPlugin[] = mode === "none" || mode === "capacity" || mode === "legacy" || mode === "uncapped" ? [] : [{
    id: "output-policy-test", apiVersion: 2, create: () => ({ hooks: {
      requestRouted: view => {
        const request = structuredClone(view.request!) as CanonicalModelRequest;
        if (mode === "remove") delete request.maxOutputTokens;
        else request.maxOutputTokens = mode === "narrow" ? 40 : 900;
        return { effects: [{ type: "request", request }] };
      },
    } }),
  }];
  const config: AgentRuntimeConfig = {
    provider: "p", model: "parent", cwd: "/tmp", permissionMode: "default", isSubagent: true,
    maxOutputTokens: 50, ...(mode === "uncapped" ? {} : { requestMaxOutputTokens: 120 }),
    subagentModel: { provider: "p", model: "child", maxOutputTokens: 900 },
    agentLoop: { preset: mode === "legacy" ? "legacy" : "minimal", plugins: plugins.map(({ id }) => ({ id })) },
    permissionContext: createDefaultPermissionContext({ cwd: "/tmp", canPrompt: false }),
  };
  const loop = new AgentLoop(config, createSidecarAgentTurnCapabilities(config, {
    context: { prepareForModel: async input => ({ messages: input.messages, tools: input.tools,
      systemPromptParts: [], diagnostics: [], boundaries: [] }) },
    ports: { model: {
      prepare: async ({ request }) => {
        prepares++;
        return { request: { ...request, provider: "other", model: "fallback", maxOutputTokens: 800 },
          provider: "other", model: "fallback", maxOutputTokens: mode === "capacity" ? 60 : 1000 };
      },
      async *stream({ prepared }) {
        sent.push(structuredClone(prepared.request));
        yield { type: "text_delta", text: "done" };
        yield { type: "message_end", finishReason: "stop" };
      },
    }, toolExecution: { list: () => [], executeAll: async () => assert.fail("unexpected tool") } },
  }), plugins);
  for await (const _event of loop.run({ turn: { sessionId: "s", turnId: "t",
    messages: [{ role: "user", content: [{ type: "text", text: "hello" }] }] },
    host: { observation: new RuntimeObservation({}, { emit: record => { records.push(record); } }) },
  })) { /* drain */ }
  return { records, sent, prepares };
}
