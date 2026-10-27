import assert from 'node:assert/strict';
import { mkdtemp, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { createHostPlanTodoPort } from '../../src/agent/modules/capability/hostPlanTodoPort.js';
import { createHostPlanTodoModuleHandler } from '../../src/agent/modules/capability/hostPlanTodoModuleHandler.js';
import type { ModuleCallRequest, ModuleResponse } from '../../src/agent/modules/protocol.js';
import { createPlanTodoSnapshot } from '../../src/plan-todo/projection/PlanTodoProjection.js';
import { createNativePlanTodoRuntime } from '../../src/plan-todo/runtime/NativePlanTodoRuntime.js';
import { JsonlSessionEventStore } from '../../src/session/events/JsonlSessionEventStore.js';
import { createDefaultSessionProjectionRegistry } from '../../src/session/projection/BuiltinSessionProjections.js';
import { SessionProjectionDriver } from '../../src/session/projection/SessionProjectionDriver.js';
import { JsonlTranscriptWriter } from '../../src/session/transcript/JsonlTranscriptWriter.js';

const root = process.env.W5_ARTIFACT_ROOT; assert.ok(root);
const sessionId = 'original', turnId = 'turn';
const snapshot = (approvedPlan: string) => ({ ...createPlanTodoSnapshot(), approvedPlan, requiresInitialization: true });
const response = (value: unknown): ModuleResponse => ({ kind: 'response', messageId: 'response', inReplyTo: 'request', ok: true, payload: { snapshot: value } });
const deferred = <T>() => { let resolve!: (value: T) => void, reject!: (cause: unknown) => void;
  const promise = new Promise<T>((yes, no) => { resolve = yes; reject = no; }); return { promise, resolve, reject }; };
const options = { runId: 'run', operationId: 'operation', idempotencyKey: 'original-key', uuid: () => 'same' };

test('W5 2300 native host mutation fences held refresh while original JSONL remains sole authority', async () => {
  const home = await mkdtemp(join(root!, 'native-generation-')), path = join(home, 'session.jsonl');
  const events = new JsonlSessionEventStore({ path });
  const projections = new SessionProjectionDriver({ runtime: events, registry: createDefaultSessionProjectionRegistry() });
  const writer = new JsonlTranscriptWriter({ path, eventStore: events });
  await events.append(sessionId, turnId, { type: 'turn_started' });
  const native = createNativePlanTodoRuntime({ sessionId, transcript: writer, projections }).forSession(sessionId);
  const handler = createHostPlanTodoModuleHandler({ sessionId, turnId, resolve: () => native });
  const entered = deferred<void>(), release = deferred<void>(); let hold = false, sequence = 0;
  const requests: string[] = [];
  const port = createHostPlanTodoPort(async request => {
    requests.push(request.requestId);
    assert.equal(request.idempotencyKey, 'original-key');
    const call: ModuleCallRequest = { ...request, kind: 'request', messageId: 'wire-' + ++sequence, method: 'module_call' };
    const payload = await handler(call);
    if (hold) { hold = false; entered.resolve(); await release.promise; }
    return { kind: 'response', messageId: 'reply', inReplyTo: call.messageId, ok: true, payload };
  }, options);
  let stale: Promise<void> | undefined;
  try {
    await port.initialize(sessionId, turnId); const handle = port.forSession(sessionId);
    hold = true; stale = port.refresh(sessionId, turnId); await entered.promise;
    await handle.markPlanApproved('# New native plan', { turnId });
    const current = native.getSnapshot(); assert.deepEqual(handle.getSnapshot(), current);
    assert.match(handle.blockingMessageFor('write_file', false) ?? '', /todo_write/);
    await events.flush(); const bytes = await readFile(path);
    release.resolve(); await stale;
    assert.deepEqual(handle.getSnapshot(), current); assert.deepEqual(native.getSnapshot(), current);
    assert.ok((await readFile(path)).equals(bytes)); assert.equal(new Set(requests).size, 3);
    const todos = await handle.writeTodos([{ id: 'work', content: 'Native work', status: 'in_progress' }], { turnId });
    assert.deepEqual(todos, native.getSnapshot().todos); assert.equal(handle.blockingMessageFor('write_file', false), undefined);
  } finally { release.resolve(); await Promise.allSettled(stale ? [stale] : []); projections.dispose(); await writer.close(); await events.close(); }
});

test('W5 2300 every mutation response protects its newer validated projection from old initialize or refresh', async () => {
  for (const method of ['markPlanApproved', 'recordTodoWrite', 'writeTodos', 'markToolProgressChanged'] as const) {
    const pending = deferred<ModuleResponse>(); let calls = 0;
    const port = createHostPlanTodoPort(async () => ++calls === 1 ? pending.promise : response(snapshot(method)), options);
    const stale = method === 'markPlanApproved' ? port.initialize(sessionId, turnId) : port.refresh(sessionId, turnId);
    const handle = port.forSession(sessionId);
    if (method === 'markPlanApproved') await handle.markPlanApproved('# New plan', { turnId });
    else if (method === 'recordTodoWrite') await handle.recordTodoWrite('Todo', [], { turnId });
    else if (method === 'writeTodos') await handle.writeTodos([], { turnId });
    else await handle.markToolProgressChanged('write_file', { turnId });
    pending.resolve(response(createPlanTodoSnapshot())); await stale;
    assert.equal(handle.getSnapshot().approvedPlan, method); assert.equal(handle.getSnapshot().requiresInitialization, true);
  }
});

test('W5 2300 delayed mutation keeps caller result but cannot replace newer refresh projection', async () => {
  const pending = deferred<ModuleResponse>(); let calls = 0;
  const port = createHostPlanTodoPort(async () => ++calls === 1 ? pending.promise : response(snapshot('newer-read')), options);
  const handle = port.forSession(sessionId), writing = handle.writeTodos([], { turnId });
  await port.refresh(sessionId, turnId);
  pending.resolve(response(snapshot('old-mutation'))); assert.deepEqual(await writing, []);
  assert.equal(handle.getSnapshot().approvedPlan, 'newer-read');
});

test('W5 2300 publication generation is isolated by session and advances only after valid completion', async () => {
  const first = deferred<ModuleResponse>(), newer = deferred<ModuleResponse>(); let calls = 0;
  const port = createHostPlanTodoPort(async request => {
    if (request.payload.sessionId === 'other') return response(snapshot('other-session'));
    return ++calls === 1 ? first.promise : newer.promise;
  }, options);
  const original = port.initialize(sessionId, turnId), admittedLater = port.refresh(sessionId, turnId);
  await port.initialize('other', turnId);
  first.resolve(response(snapshot('first-completed'))); await original;
  assert.equal(port.forSession(sessionId).getSnapshot().approvedPlan, 'first-completed');
  assert.equal(port.forSession('other').getSnapshot().approvedPlan, 'other-session');
  newer.resolve(response(snapshot('newer-completed'))); await admittedLater;
  assert.equal(port.forSession(sessionId).getSnapshot().approvedPlan, 'newer-completed');
  assert.equal(port.forSession('other').getSnapshot().approvedPlan, 'other-session');
});

test('W5 2300 newer failures do not fence older valid response and stale failures retain exact semantics', async () => {
  for (const mode of ['transport-error', 'transport-undefined', 'module', 'invalid'] as const) {
    const cause = mode === 'transport-undefined' ? undefined : new Error('original transport cause');
    const pending = deferred<ModuleResponse>(); let calls = 0;
    const bad = async () => {
      if (mode === 'module') return { kind: 'response' as const, messageId: 'bad', inReplyTo: 'request', ok: false,
        code: 'HOST_REFUSED', error: { message: 'original module cause' } };
      if (mode === 'invalid') return response({});
      throw cause;
    };
    const matches = (error: unknown) => mode === 'module'
      ? error instanceof Error && error.message === 'original module cause' && (error as Error & { code?: string }).code === 'HOST_REFUSED'
      : mode === 'invalid' ? error instanceof TypeError && /checkpoint is invalid/.test(error.message) : Object.is(error, cause);
    const port = createHostPlanTodoPort(async () => ++calls === 1 ? pending.promise : bad(), options);
    const original = port.refresh(sessionId, turnId);
    await assert.rejects(port.refresh(sessionId, turnId), matches);
    pending.resolve(response(snapshot('older-valid'))); await original;
    assert.equal(port.forSession(sessionId).getSnapshot().approvedPlan, 'older-valid');

    const delayed = deferred<ModuleResponse>(); calls = 0;
    const stalePort = createHostPlanTodoPort(async () => ++calls === 1 ? delayed.promise : response(snapshot('newer-valid')), options);
    const failing = stalePort.refresh(sessionId, turnId), observed = assert.rejects(failing, matches);
    await stalePort.refresh(sessionId, turnId);
    if (mode.startsWith('transport')) delayed.reject(cause); else delayed.resolve(await bad());
    await observed; assert.equal(stalePort.forSession(sessionId).getSnapshot().approvedPlan, 'newer-valid');
  }
});
