import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtemp, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createModelRuntime, parseModelConfig } from '../../src/model/index.js';
import { createPublicModelOperation, type PublicModelOperationContext } from '../../src/agent/session/PublicModelOperation.js';
import { createPublicModelInvokerPort } from '../../src/agent/modules/llm/publicModelInvokerAdapter.js';
import { modelInvocationIdentityFromContext } from '../../src/agent/modules/llm/accountingModelInvokerPort.js';
import { streamModelInvocation } from '../../src/agent/modules/llm/modelInvocationStream.js';
import { createAgentProjectSessionStorage } from '../../src/session/storage/ProjectSessionStorage.js';
import { AgentSessionEventRecorder } from '../../src/agent/session/AgentSessionEventRecorder.js';
import type { InvocationLogRecord } from '../../src/storage/invocationStorage.js';

function gate() {
  let open!: () => void;
  const promise = new Promise<void>(resolve => { open = resolve; });
  return { open, promise };
}

test('7d51 selected native provider cancellation drains before original settlement and cold duplicate query never resends or appends', async () => {
  const root = await mkdtemp(join(tmpdir(), 'w2-selected-cancel-'));
  const cleanupEntered = gate(), releaseCleanup = gate();
  const controller = new AbortController(), cancellation = new Error('W2 selected provider cancellation before settlement');
  const audit: InvocationLogRecord[] = [];
  const contexts: PublicModelOperationContext[] = [];
  const recordIdentities: ReturnType<typeof modelInvocationIdentityFromContext>[] = [];
  let sends = 0, cancels = 0, records = 0, consumes = 0, closes = 0, observed = 0, drained = false;
  const model = createModelRuntime(parseModelConfig({ providers: { selected: {
    protocol: 'openai', url: 'https://controlled.invalid/v1', apiKey: 'local-fixture', models: { m: {} },
    retry: { requestMaxRetries: 0, streamMaxRetries: 0 },
  } } }), { fetch: async () => {
    sends++;
    const body = new ReadableStream<Uint8Array>({
      start(stream) {
        stream.enqueue(new TextEncoder().encode('data: {"choices":[{"delta":{"content":"first controlled content"}}]}\n\n'));
      },
      async cancel() {
        cancels++;
        cleanupEntered.open();
        await releaseCleanup.promise;
        drained = true;
      },
    });
    return new Response(body, { headers: { 'content-type': 'text/event-stream' } });
  } });
  const operation = createPublicModelOperation({ projectRoot: root, projectKey: 'w2-project',
    createStorage(context) {
      contexts.push(context);
      const storage = createAgentProjectSessionStorage({ projectRoot: root, pilotHome: root, sessionId: context.execution.sessionId });
      const dispose = storage.dispose.bind(storage);
      storage.dispose = async () => { closes++; await dispose(); };
      return storage;
    },
    createObservationSink() { return { emit() {}, async deliver(record) {
      assert.equal(record.name, 'model.public.completed'); consumes++;
    }, async flush() {} }; },
    createModelPort(context) {
      const port = createPublicModelInvokerPort(model, {
        projectPath: root, purpose: 'model_stream', consumeAccounting: context.consumeAccounting,
        observeAttempt(attempt) { observed++; return attempt; },
        settlementPort: {
          async record(identity, accounting) {
            assert.equal(controller.signal.aborted, true);
            assert.equal(drained, true, 'Settlement must follow original body cleanup');
            assert.deepEqual(identity, modelInvocationIdentityFromContext(context.execution));
            recordIdentities.push(identity); records++;
            await context.settlementPort.record(identity, accounting);
          },
          query: context.settlementPort.query,
        },
      });
      const originalContext = (value: Parameters<typeof port.prepare>[0]['context']) => ({ ...value,
        workspaceId: 'w2-workspace', invocationLogSink: { stage() {}, async append(record: InvocationLogRecord) { audit.push(record); } } });
      return { ...port,
        prepare: input => port.prepare({ ...input, context: originalContext(input.context) }),
        stream: input => port.stream({ ...input, context: originalContext(input.context) }),
        settleInvocation: input => port.settleInvocation!({ ...input, context: originalContext(input.context) }),
      };
    },
  });
  const running = operation({ projectRoot: root, profileId: 'selected', requestId: 'original-request', operation: 'model_stream',
    principal: { pilotDeckUserId: 'user', tenantId: 'tenant', actorUserId: 'actor' }, signal: controller.signal }, async scope => {
    for await (const event of streamModelInvocation({ modelPort: scope.modelPort, context: scope.execution,
      request: { provider: 'selected', model: 'm', stream: true, messages: [{ role: 'user', content: [{ type: 'text', text: 'original' }] }] } })) {
      if (event.type === 'text_delta') {
        assert.equal(records, 0);
        controller.abort(cancellation);
      }
    }
  }).then(() => undefined, error => error);
  try {
    await cleanupEntered.promise;
    await new Promise<void>(resolve => setImmediate(resolve));
    assert.equal(sends, 1); assert.equal(cancels, 1);
    assert.equal(records, 0); assert.equal(consumes, 0); assert.equal(closes, 0);
    assert.equal(audit.length, 0);
  } finally { releaseCleanup.open(); }
  assert.equal(await running, cancellation, 'Cancellation retains the original Error object');
  assert.deepEqual({ sends, cancels, records, consumes, closes, observed }, { sends: 1, cancels: 1, records: 1, consumes: 1, closes: 1, observed: 1 });
  assert.equal(contexts.length, 1); assert.equal(audit.length, 1); assert.equal(audit[0].outcome, 'aborted');
  const identity = modelInvocationIdentityFromContext(contexts[0].execution);
  assert.deepEqual(recordIdentities, [identity]);
  const cold = createAgentProjectSessionStorage({ projectRoot: root, pilotHome: root, sessionId: identity.sessionId });
  try {
    await cold.restore();
    const before = await readFile(cold.transcriptPath);
    const entries = (await cold.persistence.load()).entries;
    const settlements = entries.filter(e => e.type === 'model_invocation_settled');
    assert.equal(settlements.length, 1);
    const fact = settlements[0];
    assert.ok(fact.entryId); assert.ok(fact.sequence > 0);
    assert.deepEqual({ sessionId: fact.sessionId, turnId: fact.turnId, runId: fact.runId, operationId: fact.operationId, invocationId: fact.invocationId }, identity);
    assert.equal(fact.accounting.attempts.length, 1);
    assert.equal(fact.accounting.attempts[0].status, 'cancelled');
    assert.ok(fact.accounting.attempts[0].attemptId);
    const terminals = entries.filter(e => e.type === 'turn_result');
    assert.equal(terminals.length, 1); assert.equal(terminals[0].result.type, 'aborted');
    const recorder = new AgentSessionEventRecorder(cold.transcript);
    const expected = { state: 'settled', accounting: fact.accounting };
    assert.deepEqual(await recorder.queryModelInvocationSettlement(identity), expected);
    await recorder.recordModelInvocationSettlement(identity, structuredClone(fact.accounting));
    await recorder.recordModelInvocationSettlement(identity, structuredClone(fact.accounting));
    assert.deepEqual(await recorder.queryModelInvocationSettlement(identity), expected);
    assert.deepEqual(await recorder.queryModelInvocationSettlement({ ...identity, invocationId: 'foreign' }), { state: 'unknown' });
    assert.deepEqual(await readFile(cold.transcriptPath), before);
    assert.equal(sends, 1); assert.equal(records, 1); assert.equal(consumes, 1);
    console.log(JSON.stringify({ sends, cancels, records, consumes, closes, originalCancellation: true, identity,
      sourceFact: { entryId: fact.entryId, sequence: fact.sequence }, attemptId: fact.accounting.attempts[0].attemptId,
      status: fact.accounting.attempts[0].status, coldQueries: 'same fact', duplicateOwnerAppend: 0, bytesUnchanged: true }));
  } finally { await cold.dispose(); }
});
