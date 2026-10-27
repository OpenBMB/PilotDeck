import assert from "node:assert/strict";
import test from "node:test";
import { AgentLoop } from "../../src/agent/loop/AgentLoop.js";
import { createSidecarAgentTurnCapabilities } from "../../src/agent/runtime/createSidecarAgentTurnCapabilities.js";
import { RuntimeObservation, type RuntimeRecord } from "../../src/agent/runtime/observation/RuntimeObservation.js";
import { createDefaultPermissionContext } from "../../src/permission/index.js";
import type { CanonicalModelRequest } from "../../src/model/index.js";
import type { LoopPlugin } from "../../src/agent/loop/plugins/protocol.js";

const mutableRequest = (request: unknown): CanonicalModelRequest => structuredClone(request) as CanonicalModelRequest;

for (const opaqueIdentity of [false, true]) {
  test(`W4 complete request boundaries retain actual ordered snapshots and opaque gaps (identity=${opaqueIdentity})`, async () => {
    const records: RuntimeRecord[] = [];
    const sent: CanonicalModelRequest[] = [];
    const config = { provider: "p", model: "m", cwd: "/tmp", permissionMode: "default" as const,
      maxOutputTokens: 100, requestMaxOutputTokens: 30, systemPrompt: "configured", appendSystemPrompt: "append",
      metadata: { configured: true }, agentLoop: { preset: "minimal" as const, plugins: [{ id: "opaque" }] },
      permissionContext: createDefaultPermissionContext({ cwd: "/tmp", canPrompt: false }) };
    const plugins: LoopPlugin[] = [{ id: "opaque", apiVersion: 2, create: () => ({ hooks: {
      requestBuilt: view => ({ effects: [{ type: "request", request: { ...mutableRequest(view.request!), metadata: { built: true } } }] }),
      requestRouted: view => ({ effects: [{ type: "request", request: opaqueIdentity ? mutableRequest(view.request!) : { ...mutableRequest(view.request!), maxOutputTokens: 70, metadata: { routed: true } } }] }),
    } }) }];
    const loop = new AgentLoop(config, createSidecarAgentTurnCapabilities(config, {
      requestPolicy: {
        async prepare(input) {
          input.tools = [{ name: "selected", description: "original tool", inputSchema: { type: "object" } }];
          input.appendSystemPrompt = "policy append";
          return input;
        },
        finalize(prepared) { prepared.systemPrompt = "final policy"; prepared.metadata = { finalized: true }; return prepared; },
      },
      context: { async prepareForModel(input) {
        return { messages: input.messages, tools: input.tools, systemPrompt: "context system",
          systemPromptParts: ["part"], diagnostics: [{ code: "context-note", severity: "info", message: "retained" }],
          boundaries: [{ type: "snip", retainedMessages: input.messages.length }], metadata: { context: true }, cacheBreakpoints: [0],
          materialization: { stepId: 7, promptGeneration: 2, runtimeContexts: [{ name: "facts", text: "materialized" }],
            instructionLayers: [{ scope: "project", path: "/tmp/AGENTS.md", content: "instructions" }] },
          cachePlan: { provider: "p", model: "m", system: true, tools: true, messages: [0], fingerprint: "context-key", generation: 2 } };
      } },
      ports: { model: {
        async prepare({ request }) { return { provider: "routed-p", model: "routed-m", maxOutputTokens: 60,
          request: { ...request, maxOutputTokens: 80, metadata: { prepared: true } } }; },
        async *stream({ prepared }) { sent.push(structuredClone(prepared.request)); yield { type: "text_delta", text: "done" }; yield { type: "message_end", finishReason: "stop" }; },
      }, toolExecution: { list: () => [], executeAll: async () => assert.fail("no tool effects") } },
    }), plugins);
    const observation = new RuntimeObservation({}, { emit(record) { records.push(record); } });
    for await (const _event of loop.run({ turn: { sessionId: "s", turnId: "t", messages: [{ role: "user", content: [{ type: "text", text: "original" }] }] },
      execution: { abortSignal: new AbortController().signal, identity: { runId: "r" } }, host: { observation } })) {}
    const chain = records.filter(record => record.name === "request.transformed");
    assert.deepEqual(chain.map(record => record.data.transformation), ["normalize-assistant", "prepare-input", "request-policy-prepare",
      "context-preparation", "request-policy-finalize", "request-policy-and-media", "request-built-plugins", "model-preparation", "request-routed-plugins", "output-cap-adjustment"]);
    const boundary = (index: number) => chain[index].data.request as { input: Record<string, unknown>; output: Record<string, unknown> };
    for (let index = 1; index < chain.length; index++) assert.deepEqual(boundary(index).input, boundary(index - 1).output, String(chain[index].data.transformation));
    assert.equal(boundary(1).output.appendSystemPrompt, "append");
    assert.equal(boundary(2).output.appendSystemPrompt, "policy append");
    assert.deepEqual(boundary(2).output.tools, [{ name: "selected", description: "original tool", inputSchema: { type: "object" } }]);
    assert.equal(Object.hasOwn(boundary(3).input, "abortSignal"), false);
    assert.deepEqual(chain[3].data.excludedLocalFields, ["abortSignal"]);
    assert.equal(boundary(3).output.systemPrompt, "context system");
    assert.deepEqual(boundary(3).output.systemPromptParts, ["part"]);
    assert.deepEqual(boundary(3).output.metadata, { context: true });
    assert.deepEqual(boundary(3).output.cacheBreakpoints, [0]);
    assert.deepEqual(boundary(3).output.materialization, { stepId: 7, promptGeneration: 2,
      runtimeContexts: [{ name: "facts", text: "materialized" }],
      instructionLayers: [{ scope: "project", path: "/tmp/AGENTS.md", content: "instructions" }] });
    assert.deepEqual(boundary(3).output.cachePlan, { provider: "p", model: "m", system: true, tools: true, messages: [0], fingerprint: "context-key", generation: 2 });
    assert.deepEqual(boundary(3).output.diagnostics, [{ code: "context-note", severity: "info", message: "retained" }]);
    assert.deepEqual(boundary(3).output.boundaries, [{ type: "snip", retainedMessages: 1 }]);
    assert.equal(boundary(4).output.systemPrompt, "final policy");
    assert.equal(boundary(5).output.systemPrompt, "final policy");
    assert.equal(boundary(7).output.provider, "routed-p");
    assert.equal(boundary(8).output.maxOutputTokens, opaqueIdentity ? 80 : 70);
    assert.equal(boundary(9).output.maxOutputTokens, 30);
    const canonical = records.find(record => record.name === "request.canonical")!;
    assert.deepEqual(boundary(9).output, canonical.data.request);
    assert.deepEqual(canonical.data.request, sent[0]);
    assert.equal(sent.length, 1);
    assert.equal((canonical.data.sourceMapping as { status: string }).status, "unavailable");
    for (const record of chain.slice(1)) {
      assert.equal(record.data.mapping, "unavailable");
      assert.equal(record.correlation.logicalCallId, canonical.data.logicalCallId);
      assert.equal(record.correlation.contextId, canonical.data.contextId);
      assert.equal(record.correlation.contextRevision, canonical.data.revision);
    }
  });
}
