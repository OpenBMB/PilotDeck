import assert from 'node:assert/strict';
import test from 'node:test';
import { BackgroundTaskRuntime } from '../../src/task/runtime/BackgroundTaskRuntime.js';
import { createNativeGoalRuntime } from '../../src/goal/runtime/NativeGoalRuntime.js';
import { InMemorySessionEventStore } from '../../src/session/events/InMemorySessionEventStore.js';
import { InMemoryTranscriptWriter } from '../../src/session/transcript/InMemoryTranscriptWriter.js';
import { SessionProjectionDriver } from '../../src/session/projection/SessionProjectionDriver.js';
import { createDefaultSessionProjectionRegistry } from '../../src/session/projection/BuiltinSessionProjections.js';

test('W5 1830 native task structural manifest binds original project provider and refuses consumed methods before effects', async () => {
  let effects = 0;
  const shell = { async start(): Promise<never> { effects++; throw Error('No start'); } };
  const runtime = new BackgroundTaskRuntime({ projectId: '/original-project', shell });
  try {
    const records = runtime.moduleAssembly, owner = records.find(record => record.moduleId === 'BackgroundTaskPort')!;
    assert.equal(owner.implementationId, 'BackgroundTaskRuntime'); assert.equal(owner.contractVersion, 'host-structural-1');
    assert.deepEqual(owner.scope, { kind: 'project', id: '/original-project' });
    assert.deepEqual(owner.provides[0]?.methods, ['start', 'list', 'get', 'getOutput', 'wait', 'stop']);
    assert.deepEqual(owner.provides[0]?.capabilities, []); assert.equal(owner.instancePolicy, 'single');
    const provider = records.find(record => record.moduleId === 'DetachedShellPort')!;
    assert.equal(owner.requires[0]?.providerId, provider.instanceId);
    assert.deepEqual(owner.requires[0]?.methods, ['start']);
    assert.match(provider.owner, /borrowed/); assert.equal(provider.contractVersion, 'host-structural-1');
    assert.ok(Object.isFrozen(owner)); assert.ok(Object.isFrozen(owner.requires));
    assert.throws(() => new BackgroundTaskRuntime({ projectId: '/original-project', shell: {} as never }), /DetachedShellPort requires method start/);
    for (const missing of ['load', 'write', 'flush']) {
      const store: Record<string, unknown> = { load() { effects++; return []; }, async write() { effects++; }, async flush() { effects++; } };
      delete store[missing];
      assert.throws(() => new BackgroundTaskRuntime({ shell, snapshotStore: store as never, diskSpillDir: '/never-used' }),
        new RegExp('BackgroundTaskSnapshotStore requires method ' + missing));
    }
    assert.equal(effects, 0);
  } finally { await runtime.dispose(); }
  assert.equal(effects, 0);
});

test('W5 1830 native goal structural manifest binds borrowed session storage and refuses missing consumed methods before append', async () => {
  const events = new InMemorySessionEventStore();
  const projections = new SessionProjectionDriver({ runtime: events, registry: createDefaultSessionProjectionRegistry() });
  const transcript = new InMemoryTranscriptWriter({ eventStore: events });
  const options = { sessionId: 'original-session', transcript, projections };
  try {
    const runtime = createNativeGoalRuntime(options), owner = runtime.moduleAssembly.find(record => record.moduleId === 'GoalPort')!;
    assert.equal(owner.implementationId, 'NativeGoalRuntime'); assert.equal(owner.contractVersion, 'host-structural-1');
    assert.deepEqual(owner.scope, { kind: 'session', id: 'original-session' });
    assert.deepEqual(owner.provides[0]?.methods, ['forSession']);
    assert.deepEqual(owner.requires.map(record => [record.port, record.version, record.methods]), [
      ['AgentTranscriptWriter', 'host-structural-1', ['recordSessionEvent']],
      ['SessionProjectionDriver', 'host-structural-1', ['snapshot']],
    ]);
    assert.ok(runtime.moduleAssembly.filter(record => record !== owner).every(record => /borrowed/.test(record.owner)));
    assert.equal(owner.state[0]?.persistenceOwner, 'shared session transcript');
    assert.equal(owner.state[0]?.kind, 'projection');
    assert.equal(runtime.forSession('original-session'), runtime.forSession('original-session'));
    assert.throws(() => createNativeGoalRuntime({ ...options, transcript: {} as never }), /AgentTranscriptWriter requires method recordSessionEvent/);
    assert.throws(() => createNativeGoalRuntime({ ...options, projections: {} as never }), /SessionProjectionDriver requires method snapshot/);
    assert.deepEqual((await events.read()).entries, []);
    await transcript.recordSessionEvent('original-session', 'original-turn', { type: 'turn_started' });
    assert.deepEqual((await events.read()).entries.map(entry => entry.type), ['turn_started']);
    assert.equal(runtime.forSession('original-session').getSnapshot().goal, null);
  } finally { projections.dispose(); }
});
