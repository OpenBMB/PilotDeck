import assert from 'node:assert/strict';
import test from 'node:test';
import { createNativePlanTodoRuntime } from '../../src/plan-todo/runtime/NativePlanTodoRuntime.js';
import { InMemorySessionEventStore } from '../../src/session/events/InMemorySessionEventStore.js';
import { InMemoryTranscriptWriter } from '../../src/session/transcript/InMemoryTranscriptWriter.js';
import { SessionProjectionDriver } from '../../src/session/projection/SessionProjectionDriver.js';
import { createDefaultSessionProjectionRegistry } from '../../src/session/projection/BuiltinSessionProjections.js';
import { WorkflowRun } from '../../src/workflow/runtime/WorkflowRun.js';
import { InMemoryWorkflowEventStore } from '../../src/workflow/storage/InMemoryWorkflowEventStore.js';

test('W5 1930 native plan todo manifest binds borrowed session authority and refuses missing consumed methods before append', async () => {
  const events = new InMemorySessionEventStore();
  const projections = new SessionProjectionDriver({ runtime: events, registry: createDefaultSessionProjectionRegistry() });
  const transcript = new InMemoryTranscriptWriter({ eventStore: events });
  const options = { sessionId: 'original-session', transcript, projections };
  try {
    const runtime = createNativePlanTodoRuntime(options), records = runtime.moduleAssembly;
    const owner = records.find(record => record.moduleId === 'PlanTodoPort')!;
    assert.equal(owner.implementationId, 'NativePlanTodoRuntime'); assert.equal(owner.contractVersion, 'host-structural-1');
    assert.deepEqual(owner.scope, { kind: 'session', id: 'original-session' }); assert.equal(owner.instancePolicy, 'single');
    assert.deepEqual(owner.provides[0]?.methods, ['forSession']);
    assert.deepEqual(owner.requires.map(record => [record.port, record.version, record.methods]), [
      ['AgentTranscriptWriter', 'host-structural-1', ['recordSessionEvent']], ['SessionProjectionDriver', 'host-structural-1', ['snapshot']],
    ]);
    for (const dependency of owner.requires) assert.match(records.find(record => record.instanceId === dependency.providerId)!.owner, /borrowed/);
    assert.equal(owner.state[0]?.persistenceOwner, 'shared session transcript'); assert.equal(owner.state[0]?.kind, 'projection');
    assert.ok(Object.isFrozen(owner)); assert.ok(Object.isFrozen(owner.requires));
    assert.match(owner.lifecycle.dispose, /transcript borrowed/);
    assert.equal(runtime.forSession('original-session'), runtime.forSession('original-session'));
    assert.throws(() => runtime.forSession('foreign-session'), /belongs to/);
    assert.throws(() => createNativePlanTodoRuntime({ ...options, transcript: {} as never }), /AgentTranscriptWriter requires method recordSessionEvent/);
    assert.throws(() => createNativePlanTodoRuntime({ ...options, projections: {} as never }), /SessionProjectionDriver requires method snapshot/);
    assert.deepEqual((await events.read()).entries, []);
    await transcript.recordSessionEvent('original-session', 'original-turn', { type: 'turn_started' });
    assert.deepEqual((await events.read()).entries.map(entry => entry.type), ['turn_started']);
    assert.deepEqual(runtime.forSession('original-session').getSnapshot().todos, []);
  } finally { projections.dispose(); }
});

test('W5 1930 native workflow manifest binds caller run and refuses missing store or adapter methods before creation', async () => {
  const store = new InMemoryWorkflowEventStore(); let effects = 0;
  const adapter = { async execute() { effects++; return { outcome: 'completed' as const }; } };
  const options = { runId: 'original-run', ownerId: 'original-owner', definition: { id: 'original-definition', version: 'package-version', steps: [{ id: 'original-step' }] },
    input: null, eventStore: store, adapter };
  for (const missing of ['create', 'append', 'read']) {
    const provider: Record<string, unknown> = { async create() { effects++; }, async append() { effects++; }, async read() { effects++; return []; } };
    delete provider[missing];
    await assert.rejects(WorkflowRun.create({ ...options, eventStore: provider as never }), new RegExp('WorkflowEventStore requires method ' + missing));
  }
  await assert.rejects(WorkflowRun.create({ ...options, adapter: {} as never }), /WorkflowExecutionAdapter requires method execute/);
  assert.equal(effects, 0); assert.deepEqual(await store.read('original-run'), []);
  const run = await WorkflowRun.create(options);
  try {
    const records = run.moduleAssembly, owner = records.find(record => record.moduleId === 'WorkflowRunHandle')!;
    assert.equal(owner.implementationId, 'WorkflowRun'); assert.equal(owner.contractVersion, 'host-structural-1');
    assert.deepEqual(owner.scope, { kind: 'operation', id: 'original-run' }); assert.equal(owner.instancePolicy, 'single');
    assert.deepEqual(owner.provides[0]?.methods, ['start', 'getSnapshot', 'cancel', 'dispose']);
    assert.deepEqual(owner.requires.map(record => [record.port, record.methods]), [
      ['WorkflowEventStore', ['create', 'append', 'read']], ['WorkflowExecutionAdapter', ['execute']],
    ]);
    for (const dependency of owner.requires) assert.match(records.find(record => record.instanceId === dependency.providerId)!.owner, /borrowed/);
    assert.equal(owner.state[0]?.persistenceOwner, 'injected event store'); assert.equal(owner.state[0]?.kind, 'projection');
    assert.ok(Object.isFrozen(owner)); assert.ok(Object.isFrozen(owner.requires));
    assert.equal(run.getSnapshot().definitionVersion, 'package-version'); assert.equal(effects, 0);
    assert.deepEqual((await store.read('original-run')).map(event => event.type), ['run_created']);
  } finally { await run.dispose(); }
  assert.equal(effects, 0); assert.equal((await store.read('original-run'))[0]?.ownerId, 'original-owner');
});
