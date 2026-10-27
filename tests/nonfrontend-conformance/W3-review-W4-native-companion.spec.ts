import assert from "node:assert/strict";
import test from "node:test";
import { AgentLoopRequestBuilder, type AgentLoopRequestBuilderDependencies } from "../../src/agent/loop/model/AgentLoopRequestBuilder.js";
import { DefaultContextRuntime } from "../../src/context/DefaultContextRuntime.js";
import { readNativeContextPreparation } from "../../src/context/ContextRuntime.js";
import { RuntimeObservation, type RuntimeRecord } from "../../src/agent/runtime/observation/RuntimeObservation.js";
import { createDefaultPermissionContext } from "../../src/permission/index.js";
import type { ModelContext } from "../../src/context/protocol/types.js";
import type { AgentRuntimeConfig } from "../../src/agent/runtime/AgentRuntimeConfig.js";

function setup(options: { eventMutation?: boolean; cloneSecond?: boolean; throwPrepare?: Error; mismatch?: "input" | "output" } = {}) {
  const native = new DefaultContextRuntime({ now: () => new Date("2026-10-23T00:00:00Z") });
  const records: RuntimeRecord[] = [];
  let last: ModelContext | undefined, preparations = 0, finalized = 0, events = 0;
  const config = { provider: "p", model: "m", cwd: "/fixture", permissionMode: "default",
    systemPrompt: "system", permissionContext: createDefaultPermissionContext({ cwd: "/fixture", canPrompt: false }) } as AgentRuntimeConfig;
  const dependencies = {
    contextPreparation: { async prepareForModel(input: Parameters<DefaultContextRuntime["prepareForModel"]>[0]) {
      preparations++;
      if (options.throwPrepare) throw options.throwPrepare;
      last = await native.prepareForModel(options.mismatch === "input" ? { ...input, appendSystemPrompt: "changed producer input" } : input);
      if (options.mismatch === "output") last.systemPrompt = "changed producer output";
      return options.cloneSecond && preparations === 2 ? structuredClone(last) : last;
    } },
    requestPolicy: { prepare: async (input: unknown) => input, finalize: (prepared: ModelContext) => { finalized++; return prepared; } },
    events: { emit: () => { events++; if (options.eventMutation && last) last.systemPrompt = "event callback changed"; } },
    model: { metadata: {} }, modelState: { currentMaxOutputTokens: () => undefined }, lifecycle: {},
  } as unknown as AgentLoopRequestBuilderDependencies;
  const builder = new AgentLoopRequestBuilder(config, dependencies);
  const observation = new RuntimeObservation({ logicalCallId: "review-call", contextId: "review-context", contextRevision: 9 }, { emit: record => records.push(record) });
  const input = { turn: { sessionId: "s", turnId: "t", messages: [] }, execution: { abortSignal: new AbortController().signal } };
  const messages = [{ role: "user" as const, content: [{ type: "text" as const, text: "first input" }] }];
  return { native, records, builder, input, messages, observation,
    state: () => ({ last, preparations, finalized, events }) };
}

test("W3 independent W4 captures original companion before instructions event mutates the exact ModelContext", async () => {
  const f = setup({ eventMutation: true });
  try {
    const request = await f.observation.run(() => f.builder.createModelRequest(f.messages, f.input));
    const stage = f.records.find(record => record.data.transformation === "context-preparation")!;
    const boundary = stage.data.request as { input: Record<string, unknown>; output: ModelContext };
    const companion = stage.data.nativePreparation as { request: typeof boundary };
    assert.deepEqual(boundary, companion.request);
    assert.notEqual(boundary.output.systemPrompt, "event callback changed");
    assert.equal(request.systemPrompt, "event callback changed");
    assert.equal(f.state().events, 1); assert.equal(f.state().finalized, 1);
    assert.equal(Object.hasOwn(boundary.input, "abortSignal"), false);
    assert.equal(stage.data.mapping, "unavailable");
    assert.deepEqual(stage.data.nativePreparation, readNativeContextPreparation(f.state().last!));
    assert.equal(stage.correlation.logicalCallId, "review-call");
    assert.equal(JSON.stringify(request).includes("nativePreparation"), false);
  } finally { f.native.dispose(); }
});

test("W3 independent W4 second cloned Context result cannot inherit first result companion authority", async () => {
  const f = setup({ cloneSecond: true });
  try {
    await f.observation.run(() => f.builder.createModelRequest(f.messages, f.input));
    await f.observation.run(() => f.builder.createModelRequest([{ role: "user", content: [{ type: "text", text: "second input" }] }], f.input));
    const stages = f.records.filter(record => record.data.transformation === "context-preparation");
    assert.equal(stages.length, 2); assert.ok(stages[0]!.data.nativePreparation);
    assert.equal(stages[1]!.data.nativePreparation, undefined);
    assert.deepEqual(stages[1]!.data.reasons, ["context_preparation_output_mapping_unavailable"]);
    assert.notDeepEqual(stages[0]!.data.request, stages[1]!.data.request);
    assert.equal(f.state().preparations, 2); assert.equal(f.state().finalized, 2);
  } finally { f.native.dispose(); }
});

test("W3 independent W4 budget preview emits no request provenance or instruction event", async () => {
  const f = setup();
  try {
    await f.observation.run(() => f.builder.createBudgetRequest(f.input, f.messages, { reservedOutputTokens: 0 }));
    assert.equal(f.records.filter(record => record.kind === "request").length, 0);
    assert.equal(f.state().events, 0); assert.equal(f.state().preparations, 1); assert.equal(f.state().finalized, 1);
    assert.ok(readNativeContextPreparation(f.state().last!));
  } finally { f.native.dispose(); }
});

test("W3 independent W4 rejected Context preparation emits no successful context boundary or finalize", async () => {
  const failure = new Error("original preparation failure");
  const f = setup({ throwPrepare: failure });
  try {
    await assert.rejects(f.observation.run(() => f.builder.createModelRequest(f.messages, f.input)), error => error === failure);
    assert.equal(f.records.filter(record => record.data.transformation === "context-preparation").length, 0);
    assert.equal(f.state().events, 0); assert.equal(f.state().finalized, 0);
  } finally { f.native.dispose(); }
});

for (const mismatch of ["input", "output"] as const) {
  test(`W3 independent W4 ${mismatch} mismatch retains actual boundary separately from original native evidence`, async () => {
    const f = setup({ mismatch });
    try {
      const request = await f.observation.run(() => f.builder.createModelRequest(f.messages, f.input));
      const stage = f.records.find(record => record.data.transformation === "context-preparation")!;
      const actual = stage.data.request as { input: Record<string, unknown>; output: ModelContext };
      const companion = stage.data.nativePreparation as { request: typeof actual };
      assert.notDeepEqual(actual[mismatch], companion.request[mismatch]);
      assert.equal(stage.data.mapping, "unavailable");
      assert.ok((stage.data.reasons as string[]).includes("context_preparation_native_boundary_mismatch"));
      assert.deepEqual(actual.output, f.state().last);
      assert.deepEqual(request.systemPrompt, actual.output.systemPrompt);
      if (mismatch === "input") {
        assert.equal(actual.input.appendSystemPrompt, undefined);
        assert.equal(companion.request.input.appendSystemPrompt, "changed producer input");
      } else {
        assert.equal(actual.output.systemPrompt, "changed producer output");
        assert.notEqual(companion.request.output.systemPrompt, "changed producer output");
      }
      assert.equal(f.state().finalized, 1);
    } finally { f.native.dispose(); }
  });
}
