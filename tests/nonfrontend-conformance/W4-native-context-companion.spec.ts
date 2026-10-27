import assert from 'node:assert/strict';
import test from 'node:test';
import { AgentLoop } from '../../src/agent/loop/AgentLoop.js';
import { createSidecarAgentTurnCapabilities } from '../../src/agent/runtime/createSidecarAgentTurnCapabilities.js';
import { RuntimeObservation, type RuntimeRecord } from '../../src/agent/runtime/observation/RuntimeObservation.js';
import { createDefaultPermissionContext } from '../../src/permission/index.js';
import { DefaultContextRuntime } from '../../src/context/DefaultContextRuntime.js';
import { readNativeContextPreparation, type AgentContextRuntime } from '../../src/context/ContextRuntime.js';
import { createDurableContextRuntime } from '../../src/agent/modules/context/durableContextRuntime.js';
import { PromptContributionRegistry } from '../../src/context/prompt/PromptContributionRegistry.js';
import type { CanonicalModelRequest } from '../../src/model/index.js';
import type { ModelContext } from '../../src/context/protocol/types.js';

async function run(profile: 'native' | 'durable' | 'clone' | 'plain' | 'changed-output' | 'changed-input' | 'contribution', failingSink = false) {
  const records: RuntimeRecord[] = [], sent: CanonicalModelRequest[] = [];
  const contributions = new PromptContributionRegistry();
  if (profile === 'contribution') contributions.registerSection({ name: 'opaque', order: 1, text: 'opaque fact' });
  const native = new DefaultContextRuntime({ now: () => new Date('2026-10-23T00:00:00Z'),
    ...(profile === 'contribution' ? { promptContributions: contributions } : {}) });
  const durable = createDurableContextRuntime(native, { peekAdmissionStep: () => 17,
    recordContextMaterialization: async () => undefined } as never);
  let original: ModelContext | undefined;
  let finalizedOriginal = false;
  const context: AgentContextRuntime = { async prepareForModel(input) {
    original = await (profile === 'durable' ? durable : native).prepareForModel(input);
    if (profile === 'changed-output') original.systemPrompt = 'opaque post-native change';
    if (profile === 'changed-input') {
      const changed = { ...input, appendSystemPrompt: 'different admitted input' };
      original = await native.prepareForModel(changed);
    }
    if (profile === 'clone') return structuredClone(original);
    if (profile === 'plain') return { ...structuredClone(original), provenance: { mapping: 'complete' } };
    return original;
  } };
  const config = { provider: 'p', model: 'm', cwd: '/fixture', permissionMode: 'default' as const,
    systemPrompt: 'original system', agentLoop: { preset: 'minimal' as const },
    permissionContext: createDefaultPermissionContext({ cwd: '/fixture', canPrompt: false }) };
  const loop = new AgentLoop(config, createSidecarAgentTurnCapabilities(config, {
    context, requestPolicy: { async prepare(input) { return input; }, finalize(prepared) {
      finalizedOriginal = prepared === original;
      prepared.systemPrompt = 'policy changed';
      prepared.metadata = { policy: true };
      return prepared;
    } },
    ports: { model: { async prepare({ request }) { return { request, provider: 'p', model: 'm' }; },
      async *stream({ prepared }) { sent.push(structuredClone(prepared.request));
        yield { type: 'text_delta', text: 'done' }; yield { type: 'message_end', finishReason: 'stop' }; } },
    toolExecution: { list: () => [], executeAll: async () => assert.fail('unexpected tool effect') } },
  }));
  const observation = new RuntimeObservation({}, { emit(record) {
    if (failingSink) throw new Error('optional sink failure');
    records.push(record);
  } });
  const events = [];
  try {
    for await (const event of loop.run({ turn: { sessionId: 's', turnId: 't', messages: [
      { role: 'user', content: [{ type: 'text', text: 'task' }] }] }, execution: { identity: { runId: 'r' } }, host: { observation } })) events.push(event);
    return { records, sent, finalizedOriginal, events, originalEvidence: original && readNativeContextPreparation(original) };
  } finally { native.dispose(); }
}

for (const profile of ['native', 'durable'] as const) {
  test(`W4 native Context companion binds original full boundaries before policy mutation (${profile})`, async () => {
    const result = await run(profile);
    const stage = result.records.find(record => record.data.transformation === 'context-preparation')!;
    const evidence = stage.data.nativePreparation as Record<string, any>;
    assert.ok(evidence, 'builder must consume the original result companion');
    assert.equal(result.finalizedOriginal, true);
    assert.deepEqual(stage.data.request, evidence.request);
    assert.equal(evidence.inputBoundary, 'context-prepare-input');
    assert.equal(evidence.outputBoundary, 'model-context');
    assert.equal(evidence.mapping, 'complete');
    assert.equal(stage.data.mapping, 'unavailable', 'query validation remains owned by W1');
    assert.ok((stage.data.reasons as string[]).includes('context_preparation_native_evidence_requires_query_validation'));
    assert.equal(Object.hasOwn(evidence.request.input, 'abortSignal'), false);
    assert.deepEqual(evidence.localExecutionControlsExcluded, ['abortSignal']);
    assert.notEqual(evidence.request.output.systemPrompt, 'policy changed');
    assert.deepEqual(result.originalEvidence, evidence);
    if (profile === 'durable') {
      assert.equal(evidence.producer, 'createDurableContextRuntime.prepareForModel/v1');
      assert.equal(evidence.snapshots.admissionStep, 17);
      assert.equal(evidence.request.output.materialization.stepId, 17);
    } else assert.equal(evidence.producer, 'DefaultContextRuntime.prepareForModel/v1');
    const chain = result.records.filter(record => record.name === 'request.transformed');
    for (let i = 1; i < chain.length; i++) assert.deepEqual((chain[i].data.request as any).input, (chain[i - 1].data.request as any).output);
    const canonical = result.records.find(record => record.name === 'request.canonical')!;
    assert.deepEqual(canonical.data.request, result.sent[0]);
    assert.equal(JSON.stringify(result.sent[0]).includes('nativePreparation'), false);
    assert.equal(JSON.stringify(result.sent[0]).includes('localExecutionControlsExcluded'), false);
    assert.equal((canonical.data.sourceMapping as any).status, 'unavailable');
    assert.equal(stage.correlation.logicalCallId, canonical.data.logicalCallId);
    assert.equal(stage.correlation.contextRevision, canonical.data.revision);
    assert.equal(result.sent.length, 1);
  });
}

for (const profile of ['clone', 'plain'] as const) {
  test(`W4 native Context companion refuses ${profile} output authority`, async () => {
    const result = await run(profile);
    const stage = result.records.find(record => record.data.transformation === 'context-preparation')!;
    assert.equal(stage.data.nativePreparation, undefined);
    assert.equal(stage.data.mapping, 'unavailable');
    assert.ok((stage.data.reasons as string[]).includes('context_preparation_output_mapping_unavailable'));
    assert.equal(result.sent.length, 1);
  });
}

for (const profile of ['changed-output', 'changed-input'] as const) {
  test(`W4 native Context companion flags actual boundary mismatch (${profile})`, async () => {
    const result = await run(profile);
    const stage = result.records.find(record => record.data.transformation === 'context-preparation')!;
    assert.ok(stage.data.nativePreparation, 'retain the original producer evidence for diagnostics');
    assert.equal(stage.data.mapping, 'unavailable');
    assert.ok((stage.data.reasons as string[]).includes('context_preparation_native_boundary_mismatch'));
    assert.equal(result.sent.length, 1);
  });
}

test('W4 native Context companion preserves opaque producer gaps', async () => {
  const result = await run('contribution');
  const stage = result.records.find(record => record.data.transformation === 'context-preparation')!;
  const evidence = stage.data.nativePreparation as any;
  assert.ok(evidence);
  assert.equal(evidence.mapping, 'unavailable');
  assert.ok(evidence.reasons.includes('contribution_upstream_attribution_unavailable'));
  assert.ok((stage.data.reasons as string[]).includes('contribution_upstream_attribution_unavailable'));
  assert.equal(stage.data.mapping, 'unavailable');
});

test('W4 native Context companion observation failure preserves successful one-send business outcome', async () => {
  const result = await run('native', true);
  assert.equal(result.sent.length, 1);
  assert.equal(result.events.find(event => event.type === 'turn_completed')?.result.type, 'success');
});
