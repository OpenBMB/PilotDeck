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
import type { CanonicalModelEvent } from '../../src/model/protocol/canonical.js';
import type { InvocationLogRecord } from '../../src/storage/invocationStorage.js';
import { HookRuntime } from '../../src/extension/hooks/execution/HookRuntime.js';
import { HttpHookExecutor } from '../../src/extension/hooks/execution/HttpHookExecutor.js';
import { PromptHookExecutor } from '../../src/extension/hooks/execution/PromptHookExecutor.js';
import { AgentHookExecutor } from '../../src/extension/hooks/execution/AgentHookExecutor.js';
import type { PilotDeckHookCommand } from '../../src/extension/hooks/protocol/settings.js';
import type { PilotDeckHookExecutionEvent } from '../../src/extension/hooks/events/HookExecutionEventBus.js';

function gate() { let open!: () => void; const promise = new Promise<void>(resolve => { open = resolve; }); return { open, promise }; }

test('7d51 partial native SSE reset retains original unknown attempt, settles once, cleans reader and never resends', async () => {
  const root = await mkdtemp(join(tmpdir(), 'w2-native-reset-'));
  const reset = Object.assign(new Error('read ECONNRESET W2 partial response'), { code: 'ECONNRESET' });
  const contexts: PublicModelOperationContext[] = [], audit: InvocationLogRecord[] = [], events: CanonicalModelEvent[] = [];
  let sends = 0, reads = 0, cancels = 0, releases = 0, records = 0, deliveries = 0, closes = 0;
  const model = createModelRuntime(parseModelConfig({ providers: { selected: {
    protocol: 'openai', url: 'https://controlled.invalid/v1', apiKey: 'local-fixture', models: { m: {} },
    retry: { requestMaxRetries: 0, streamMaxRetries: 0 },
  } } }), { fetch: async () => {
    sends++;
    const response = new Response(null, { headers: { 'content-type': 'text/event-stream' } });
    Object.defineProperty(response, 'body', { value: { getReader() { return {
      async read() { reads++; if (reads === 1) return { done: false, value: new TextEncoder().encode('data: {"choices":[{"delta":{"content":"partial original"}}]}\n\n') }; throw reset; },
      async cancel() { cancels++; }, releaseLock() { releases++; },
    }; } } });
    return response;
  } });
  const operation = createPublicModelOperation({ projectRoot: root, projectKey: 'w2-project',
    createStorage(context) {
      contexts.push(context);
      const storage = createAgentProjectSessionStorage({ projectRoot: root, pilotHome: root, sessionId: context.execution.sessionId });
      const dispose = storage.dispose.bind(storage); storage.dispose = async () => { closes++; await dispose(); }; return storage;
    },
    createObservationSink() { return { emit() {}, async deliver() { deliveries++; }, async flush() {} }; },
    createModelPort(context) {
      const port = createPublicModelInvokerPort(model, { projectPath: root, purpose: 'model_stream', observeAttempt: attempt => attempt,
        consumeAccounting: context.consumeAccounting, settlementPort: { query: context.settlementPort.query,
          async record(identity, accounting) { assert.equal(cancels, 1); assert.equal(releases, 1); records++;
            assert.deepEqual(identity, modelInvocationIdentityFromContext(context.execution)); await context.settlementPort.record(identity, accounting); } } });
      const enrich = (value: Parameters<typeof port.prepare>[0]['context']) => ({ ...value, workspaceId: 'w2-workspace',
        invocationLogSink: { stage() {}, async append(record: InvocationLogRecord) { audit.push(record); } } });
      return { ...port, prepare: input => port.prepare({ ...input, context: enrich(input.context) }),
        stream: input => port.stream({ ...input, context: enrich(input.context) }),
        settleInvocation: input => port.settleInvocation!({ ...input, context: enrich(input.context) }) };
    },
  });
  await operation({ projectRoot: root, profileId: 'selected', requestId: 'original-reset', operation: 'model_stream',
    principal: { pilotDeckUserId: 'user', tenantId: 'tenant', actorUserId: 'actor' } }, async scope => {
    for await (const event of streamModelInvocation({ modelPort: scope.modelPort, context: scope.execution,
      request: { provider: 'selected', model: 'm', stream: true, messages: [{ role: 'user', content: [{ type: 'text', text: 'original' }] }] } })) events.push(event);
  });
  const errors = events.filter(event => event.type === 'error');
  assert.equal(errors.length, 1); assert.equal(errors[0].error.code, 'RESULT_UNKNOWN');
  assert.equal(errors[0].error.retryable, false);
  assert.equal((errors[0].error.raw as { raw: unknown }).raw, reset);
  assert.equal(errors[0].error.streamInterruption?.phase, 'text');
  assert.deepEqual(events.filter(event => event.type === 'text_delta').map(event => event.text), ['partial original']);
  assert.deepEqual({ sends, reads, cancels, releases, records, deliveries, closes }, { sends: 1, reads: 2, cancels: 1, releases: 1, records: 1, deliveries: 1, closes: 1 });
  assert.equal(audit.length, 1); assert.equal(audit[0].outcome, 'incomplete'); assert.equal(audit[0].responseComplete, false);
  const identity = modelInvocationIdentityFromContext(contexts[0].execution);
  const cold = createAgentProjectSessionStorage({ projectRoot: root, pilotHome: root, sessionId: identity.sessionId });
  try {
    await cold.restore(); const before = await readFile(cold.transcriptPath), entries = (await cold.persistence.load()).entries;
    const facts = entries.filter(e => e.type === 'model_invocation_settled'); assert.equal(facts.length, 1);
    assert.equal(facts[0].accounting.attempts.length, 1); const attempt = facts[0].accounting.attempts[0];
    assert.equal(attempt.status, 'failed'); assert.equal(attempt.attemptId, audit[0].requestId);
    assert.equal(entries.filter(e => e.type === 'turn_result').length, 1);
    for (let i = 0; i < 2; i++) assert.deepEqual(await cold.transcript.queryInvocationAccounting!(identity), { state: 'settled', accounting: facts[0].accounting });
    assert.deepEqual(await readFile(cold.transcriptPath), before); assert.equal(sends, 1);
    console.log(JSON.stringify({ scenario: 'W2-LOCAL-MODEL-RESET', identity, sends, reads, cancels, releases, records, deliveries, closes,
      originalResetInRaw: true, errorCode: errors[0].error.code, auditOutcome: audit[0].outcome, attempt,
      fact: { entryId: facts[0].entryId, sequence: facts[0].sequence }, coldBytesUnchanged: true }));
  } finally { await cold.dispose(); }
});

test('7d51 configured HTTP prompt agent hook adapters refuse and drain cancellation without duplicate completion', async () => {
  const input = { hookEventName: 'SessionStart' as const, sessionId: 'original-hook-session', cwd: '/controlled', transcriptPath: '', source: 'startup' as const };
  const summaries: unknown[] = [];
  for (const kind of ['http', 'prompt', 'agent'] as const) for (const mode of ['refusal', 'cancel'] as const) {
    const entered = gate(), cleanupEntered = gate(), release = gate(), abort = new AbortController();
    const original = new Error(`original ${kind} ${mode}`);
    let calls = 0, cleanup = 0, completed = false, disposed = false;
    const awaitResult = async (signal?: AbortSignal) => {
      calls++; entered.open();
      if (mode === 'refusal') throw original;
      assert.equal(signal, abort.signal);
      await new Promise<void>(resolve => { if (signal!.aborted) resolve(); else signal!.addEventListener('abort', () => resolve(), { once: true }); });
      cleanupEntered.open(); await release.promise; cleanup++; throw signal!.reason;
    };
    const http = new HttpHookExecutor(async (_url, init) => {
      assert.deepEqual(JSON.parse(String(init?.body)), input);
      if (mode === 'refusal') { calls++; entered.open(); return new Response('controlled refusal', { status: 503 }); }
      await awaitResult(init?.signal ?? undefined); throw original;
    });
    const prompt = new PromptHookExecutor(async value => { assert.deepEqual(value.hookInput, input); return await awaitResult(value.signal); });
    const agent = new AgentHookExecutor(async value => { assert.deepEqual(value.hookInput, input); return await awaitResult(value.signal); });
    const hook: PilotDeckHookCommand = kind === 'http' ? { type: 'http', url: 'https://controlled.invalid/hook' }
      : { type: kind, prompt: '$ARGUMENTS' };
    const runtime = new HookRuntime({ SessionStart: [{ hooks: [hook, { type: 'callback', name: 'later' }] }] }, undefined, undefined, undefined, prompt, http, agent);
    let later = 0; runtime.getCallbackExecutor().register('later', () => { later++; });
    const bus: PilotDeckHookExecutionEvent[] = []; runtime.subscribeExecutionEvents(event => bus.push(event));
    const running = runtime.run({ event: 'SessionStart', hookInput: input, cwd: input.cwd, signal: abort.signal }).then(value => { completed = true; return value; });
    await entered.promise;
    let closing: Promise<void> | undefined;
    try {
      if (mode === 'cancel') {
        abort.abort(original); await cleanupEntered.promise;
        closing = runtime.dispose().then(() => { disposed = true; });
        await new Promise<void>(resolve => setImmediate(resolve));
        assert.equal(completed, false); assert.equal(disposed, false); assert.equal(cleanup, 0);
        assert.equal(bus.filter(event => event.type === 'response').length, 0); assert.equal(later, 0);
        release.open();
      }
      const result = await running; if (closing) await closing; else await runtime.dispose();
      assert.equal(calls, 1); assert.equal(cleanup, mode === 'cancel' ? 1 : 0);
      const responses = result.events.filter(event => event.type === 'response');
      assert.equal(responses.length, mode === 'cancel' ? 1 : 2);
      assert.equal(responses[0].outcome, 'non_blocking_error');
      assert.equal(responses[0].stderr, kind === 'http' && mode === 'refusal' ? 'HTTP hook returned 503.' : original.message);
      assert.equal(later, mode === 'cancel' ? 0 : 1); assert.equal(result.nonBlockingErrors.length, 1);
      assert.deepEqual(result.pendingAsyncHooks, []); assert.deepEqual(result.blockingErrors, []);
      assert.equal(bus.filter(event => event.type === 'response').length, responses.length);
      const before = structuredClone(bus); await new Promise<void>(resolve => setImmediate(resolve)); await runtime.dispose();
      assert.deepEqual(bus, before); assert.equal(calls, 1); assert.equal(runtime.lifecycleState, 'disposed');
      summaries.push({ kind, mode, calls, cleanup, responses: responses.length, later, pendingAsync: 0, noLateDuplicate: true });
    } finally { release.open(); await running; await runtime.dispose(); }
  }
  console.log(JSON.stringify({ scenario: 'W2-LOCAL-HOOK-ADAPTER', branches: summaries, remoteRequests: 0 }));
});
