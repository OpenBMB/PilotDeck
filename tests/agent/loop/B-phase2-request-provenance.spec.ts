import assert from "node:assert/strict";
import test from "node:test";
import { AgentLoop } from "../../../src/agent/loop/AgentLoop.js";
import { createSidecarAgentTurnCapabilities } from "../../../src/agent/runtime/createSidecarAgentTurnCapabilities.js";
import { RuntimeObservation, type RuntimeRecord } from "../../../src/agent/runtime/observation/RuntimeObservation.js";
import { createDefaultPermissionContext } from "../../../src/permission/index.js";
import type { CanonicalMessage, CanonicalModelRequest } from "../../../src/model/index.js";
import type { LoopPlugin } from "../../../src/agent/loop/plugins/protocol.js";

const message = (text: string): CanonicalMessage => ({ role: "user", content: [{ type: "text", text }] });

async function run(options: { context?: (messages: CanonicalMessage[]) => CanonicalMessage[];
  route?: (request: CanonicalModelRequest) => CanonicalModelRequest; plugins?: LoopPlugin[]; failingSink?: boolean;
  initial?: CanonicalMessage[] } = {}) {
  const records: RuntimeRecord[] = [];
  const sent: CanonicalModelRequest[] = [];
  const original = options.initial ?? [message("original"), message("second")];
  const config = { provider: "p", model: "m", cwd: "/tmp", permissionMode: "default" as const,
    agentLoop: { preset: "minimal" as const, plugins: options.plugins?.map(({ id }) => ({ id })) ?? [] },
    permissionContext: createDefaultPermissionContext({ cwd: "/tmp", canPrompt: false }) };
  const loop = new AgentLoop(config, createSidecarAgentTurnCapabilities(config, {
    context: { prepareForModel: async input => ({ messages: options.context?.(input.messages) ?? input.messages,
      tools: input.tools, systemPromptParts: [], diagnostics: [], boundaries: [] }) },
    ports: { model: {
      prepare: async ({ request }) => ({ request: options.route?.(request) ?? request, provider: "p", model: "m" }),
      async *stream({ prepared }) { sent.push(structuredClone(prepared.request));
        yield { type: "text_delta", text: "done" }; yield { type: "message_end", finishReason: "stop" }; },
    }, toolExecution: { list: () => [], executeAll: async () => assert.fail("unexpected tool") } },
  }), options.plugins);
  const observation = new RuntimeObservation({}, { emit(record) {
    if (options.failingSink) throw new Error("observer unavailable"); records.push(record);
  } });
  const events = [];
  for await (const event of loop.run({ turn: { sessionId: "s", turnId: "t", messages: original },
    execution: { identity: { runId: "run", operationId: "operation" } }, host: { observation } })) events.push(event);
  return { records, sent, original, events };
}

test("opaque context replace, insert, remove and reorder preserve content snapshots and explicit provenance gaps", async () => {
  for (const context of [
    () => [message("replacement")],
    (messages: CanonicalMessage[]) => [message("injected"), ...messages],
    (messages: CanonicalMessage[]) => messages.slice(1),
    (messages: CanonicalMessage[]) => [...messages].reverse(),
  ]) {
    const f = await run({ context });
    const canonical = f.records.find(record => record.name === "request.canonical")!;
    const transformed = f.records.filter(record => record.name === "request.transformed");
    assert.equal(Object.hasOwn(canonical.data, "sources"), false);
    assert.equal((canonical.data.contextSources as unknown[]).length, 2);
    assert.equal((canonical.data.sourceMapping as { status: string }).status, "unavailable");
    assert.ok((canonical.data.sourceMapping as { reasons: string[] }).reasons.includes("context_preparation_output_mapping_unavailable"));
    assert.deepEqual(canonical.data.request, f.sent[0]);
    const prepared = transformed.find(record => record.data.transformation === "context-preparation")!;
    assert.deepEqual((prepared.data.request as { input: { messages: CanonicalMessage[] } }).input.messages, f.original);
    assert.deepEqual((prepared.data.request as { output: { messages: CanonicalMessage[] } }).output.messages, context(structuredClone(f.original)));
    for (const record of transformed) {
      assert.equal(record.correlation.logicalCallId, canonical.data.logicalCallId);
      assert.equal(record.correlation.contextId, canonical.data.contextId);
      assert.equal(record.correlation.contextRevision, 0);
    }
    const initialized = f.records.find(record => record.name === "context.initialized")!;
    assert.deepEqual((initialized.data.snapshot as { messages: Array<{ value: CanonicalMessage }> }).messages.map(item => item.value), f.original);
  }
});

test("deterministic assistant normalization records exact ordered source groups without inventing later mappings", async () => {
  const f = await run({ initial: [message("input"), { role: "assistant", content: [] },
    { role: "assistant", content: [{ type: "text", text: "one" }] },
    { role: "assistant", content: [{ type: "text", text: "two" }] }] });
  const normalized = f.records.find(record => record.data.transformation === "normalize-assistant")!;
  assert.equal(normalized.data.mapping, "complete");
  assert.deepEqual((normalized.data.sources as Array<{ sources: unknown[] }>).map(item => item.sources.length), [1, 2]);
  assert.equal((normalized.data.request as { output: CanonicalMessage[] }).output.length, 2);
  assert.equal((f.records.find(record => record.name === "request.canonical")!.data.sourceMapping as { status: string }).status, "unavailable");
});

test("routed and plugin replacements retain their own input/output and original invocation identity", async () => {
  const plugins: LoopPlugin[] = [{ id: "opaque", apiVersion: 2, create: () => ({ hooks: {
    requestBuilt: view => ({ effects: [{ type: "request", request: { ...structuredClone(view.request!) as CanonicalModelRequest, messages: [message("built")] } }] }),
    requestRouted: view => ({ effects: [{ type: "request", request: { ...structuredClone(view.request!) as CanonicalModelRequest, messages: [message("routed-plugin")] } }] }),
  } }) }];
  const f = await run({ plugins, route: request => ({ ...request, messages: [message("routed-provider")] }) });
  const byStage = (stage: string) => f.records.find(record => record.data.transformation === stage)!.data.request as {
    input: CanonicalModelRequest; output: CanonicalModelRequest };
  assert.deepEqual(byStage("request-built-plugins").output.messages, [message("built")]);
  assert.deepEqual(byStage("model-preparation").input.messages, [message("built")]);
  assert.deepEqual(byStage("model-preparation").output.messages, [message("routed-provider")]);
  assert.deepEqual(byStage("request-routed-plugins").input.messages, [message("routed-provider")]);
  assert.deepEqual(byStage("request-routed-plugins").output, f.sent[0]);
  assert.deepEqual(f.sent[0].messages, [message("routed-plugin")]);
});

test("optional observation failure does not change the model send or successful turn", async () => {
  const f = await run({ failingSink: true, context: () => [message("opaque")] });
  assert.equal(f.sent.length, 1);
  assert.deepEqual(f.sent[0].messages, [message("opaque")]);
  assert.equal(f.events.find(event => event.type === "turn_completed")?.result.type, "success");
});
