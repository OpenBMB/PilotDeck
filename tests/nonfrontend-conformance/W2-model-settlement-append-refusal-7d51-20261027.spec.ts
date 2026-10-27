import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtemp, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createModelRuntime, parseModelConfig } from '../../src/model/index.js';
import { createPublicModelOperation, type PublicModelOperationContext } from '../../src/agent/session/PublicModelOperation.js';
import { createPublicModelInvokerPort } from '../../src/agent/modules/llm/publicModelInvokerAdapter.js';
import { modelInvocationIdentityFromContext } from '../../src/agent/modules/llm/accountingModelInvokerPort.js';
import { createAgentProjectSessionStorage } from '../../src/session/storage/ProjectSessionStorage.js';
import type { ModelInvocationAccounting } from '../../src/model/protocol/accounting.js';
import type { InvocationLogRecord } from '../../src/storage/invocationStorage.js';

test('7d51 original settlement append refusal after native drain never retries append, delivers unconfirmed accounting or resends', async () => {
  const root = await mkdtemp(join(tmpdir(), 'w2-settlement-refusal-'));
  const refusal = new Error('W2 original settlement append refused before write');
  const contexts: PublicModelOperationContext[] = [], audit: InvocationLogRecord[] = [];
  let sends = 0, bodyCancels = 0, bodyEnds = 0, appendAttempts = 0, deliveries = 0, closes = 0, consumerRefusals = 0;
  let refusedAccounting!: ModelInvocationAccounting;
  const model = createModelRuntime(parseModelConfig({ providers: { selected: {
    protocol: 'openai', url: 'https://controlled.invalid/v1', apiKey: 'local-fixture', models: { m: {} },
    retry: { requestMaxRetries: 0, streamMaxRetries: 0 },
  } } }), { fetch: async () => {
    sends++;
    return new Response(new ReadableStream<Uint8Array>({
      start(stream) { stream.enqueue(new TextEncoder().encode('data: {"choices":[{"delta":{"content":"one completed request"}}]}\n\ndata: [DONE]\n\n')); },
      pull(stream) { bodyEnds++; stream.close(); },
      cancel() { bodyCancels++; },
    }), { headers: { 'content-type': 'text/event-stream' } });
  } });
  const operation = createPublicModelOperation({ projectRoot: root, projectKey: 'w2-project',
    createStorage(context) {
      contexts.push(context);
      const storage = createAgentProjectSessionStorage({ projectRoot: root, pilotHome: root, sessionId: context.execution.sessionId });
      const record = storage.transcript.recordSessionEvent.bind(storage.transcript);
      storage.transcript.recordSessionEvent = async (...args) => {
        if (args[2].type === 'model_invocation_settled') {
          assert.equal(bodyEnds, 1); assert.equal(audit.length, 1);
          assert.equal(audit[0].outcome, 'success');
          assert.deepEqual({ sessionId: args[0], turnId: args[1], runId: args[2].runId,
            operationId: args[2].operationId, invocationId: args[2].invocationId }, modelInvocationIdentityFromContext(context.execution));
          appendAttempts++; refusedAccounting = structuredClone(args[2].accounting);
          throw refusal;
        }
        await record(...args);
      };
      const dispose = storage.dispose.bind(storage);
      storage.dispose = async () => { closes++; await dispose(); };
      return storage;
    },
    createObservationSink() { return { emit() {}, async deliver() { deliveries++; }, async flush() {} }; },
    createModelPort(context) {
      const port = createPublicModelInvokerPort(model, { projectPath: root, purpose: 'model_stream',
        consumeAccounting: context.consumeAccounting, observeAttempt: attempt => attempt, settlementPort: context.settlementPort });
      const enrich = (value: Parameters<typeof port.prepare>[0]['context']) => ({ ...value, workspaceId: 'w2-workspace',
        invocationLogSink: { stage() {}, async append(record: InvocationLogRecord) { audit.push(record); } } });
      return { ...port, prepare: input => port.prepare({ ...input, context: enrich(input.context) }),
        stream: input => port.stream({ ...input, context: enrich(input.context) }),
        settleInvocation: input => port.settleInvocation!({ ...input, context: enrich(input.context) }) };
    },
  });
  const outcome = await operation({ projectRoot: root, profileId: 'selected', requestId: 'original-request', operation: 'model_stream',
    principal: { pilotDeckUserId: 'user', tenantId: 'tenant', actorUserId: 'actor' } }, async scope => {
    const prepared = await scope.modelPort.prepare({ context: scope.execution,
      request: { provider: 'selected', model: 'm', stream: true, messages: [{ role: 'user', content: [{ type: 'text', text: 'original' }] }] } });
    for await (const _event of scope.modelPort.stream({ prepared, context: scope.execution })) {}
    const first = scope.modelPort.settleInvocation!({ prepared, context: scope.execution });
    await assert.rejects(first, error => error === refusal);
    const repeated = scope.modelPort.settleInvocation!({ prepared, context: scope.execution });
    assert.equal(repeated, first, 'Original host settlement retains its rejected promise');
    await assert.rejects(repeated, error => error === refusal);
    assert.deepEqual(await scope.modelPort.queryInvocationAccounting!(modelInvocationIdentityFromContext(scope.execution)), { state: 'unknown' });
    await assert.rejects(async () => scope.modelPort.consumeAccounting!(structuredClone(refusedAccounting), scope.execution), error => {
      assert.equal((error as { code?: string }).code, 'PUBLIC_MODEL_OPERATION_UNAVAILABLE'); consumerRefusals++; return true;
    });
  }).then(() => undefined, error => error);
  const failures = outcome instanceof AggregateError ? outcome.errors : [outcome];
  assert.equal(failures.filter(error => error === refusal).length, 1, 'Original append Error identity retained once');
  assert.equal(failures.length, 2, 'Only original append refusal and explicit unconfirmed consumer refusal');
  assert.deepEqual({ sends, bodyCancels, bodyEnds, appendAttempts, deliveries, closes, consumerRefusals },
    { sends: 1, bodyCancels: 0, bodyEnds: 1, appendAttempts: 1, deliveries: 0, closes: 1, consumerRefusals: 1 });
  assert.equal(refusedAccounting.attempts.length, 1); assert.equal(refusedAccounting.attempts[0].status, 'completed');
  const identity = modelInvocationIdentityFromContext(contexts[0].execution);
  const cold = createAgentProjectSessionStorage({ projectRoot: root, pilotHome: root, sessionId: identity.sessionId });
  try {
    await cold.restore();
    const before = await readFile(cold.transcriptPath), entries = (await cold.persistence.load()).entries;
    assert.equal(entries.filter(e => e.type === 'model_invocation_settled').length, 0);
    const terminals = entries.filter(e => e.type === 'turn_result');
    assert.equal(terminals.length, 1); assert.equal(terminals[0].result.type, 'error');
    for (let index = 0; index < 2; index++) assert.deepEqual(await cold.transcript.queryInvocationAccounting!(identity), { state: 'unknown' });
    assert.deepEqual(await readFile(cold.transcriptPath), before);
    assert.equal(sends, 1); assert.equal(appendAttempts, 1); assert.equal(deliveries, 0);
    console.log(JSON.stringify({ identity, sends, bodyCancels, bodyEnds, appendAttempts, deliveries, closes, consumerRefusals,
      originalAppendError: true, durableSettlements: 0, coldQuery: 'unknown', coldBytesUnchanged: true,
      attemptId: refusedAccounting.attempts[0].attemptId, attemptStatus: refusedAccounting.attempts[0].status }));
  } finally { await cold.dispose(); }
});
