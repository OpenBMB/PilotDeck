import assert from 'node:assert/strict';
import test from 'node:test';
import { AgentHandle } from '../../src/agent/scope/AgentHandle.js';
import { AgentRegistry } from '../../src/agent/scope/AgentRegistry.js';
import { AgentSession } from '../../src/agent/session/AgentSession.js';
import { TurnRunner, type AgentLoopRunner } from '../../src/agent/turn/TurnRunner.js';
import { InMemoryTranscriptWriter } from '../../src/session/transcript/InMemoryTranscriptWriter.js';
import { combineSessionModuleAssemblySnapshots, readSessionModuleAssemblySnapshot, type SessionModuleAssemblySnapshot } from '../../src/session/storage/SessionModuleAssembly.js';

function session(id = 'same-session') {
  const loop: AgentLoopRunner = { snapshotFileState: () => ({}), async *run() { assert.fail('No model turn'); } };
  return new AgentSession({ sessionId: id, turnRunner: new TurnRunner(loop, new InMemoryTranscriptWriter()) });
}
function gate() {
  let release!: () => void;
  const promise = new Promise<void>(resolve => { release = resolve; });
  return { promise, release };
}
const tick = () => new Promise<void>(resolve => setImmediate(resolve));

test('original registry-selected handle and session must have exact stable producer object associations', async () => {
  const registry = new AgentRegistry();
  const selected = session();
  const handle = registry.register('selected', selected);
  try {
    const own = readSessionModuleAssemblySnapshot(selected);
    const snapshot = readSessionModuleAssemblySnapshot(handle);
    assert.ok(own, 'Actual selected AgentSession is missing its producer association');
    assert.ok(snapshot, 'Actual selected AgentHandle is missing its producer association');
    assert.equal(handle.getModuleAssemblySnapshot(), handle.getModuleAssemblySnapshot());
    assert.equal(selected.getModuleAssemblySnapshot(), selected.getModuleAssemblySnapshot());
    assert.equal(registry.get('selected'), handle);
    assert.equal(handle.session, selected);
    for (const value of [handle, selected]) {
      const bindings: SessionModuleAssemblySnapshot['bindings'] = snapshot.bindings.filter(binding => binding.value === value);
      assert.equal(bindings.length, 1);
      const records = value.moduleAssemblyRecords;
      assert.equal(bindings[0]!.record, records[0]);
      assert.equal(snapshot.records.filter(record => record === records[0]).length, 1);
    }
    assert.ok(snapshot.records.includes(own.records[0]!));
    assert.equal(Object.isFrozen(snapshot.records), true);
    assert.equal(Object.isFrozen(snapshot.bindings), true);
  } finally { await registry.dispose(); }
});

test('held original cleanup keeps old generation identity while replacement is unique and late admission refuses', async () => {
  const registry = new AgentRegistry();
  const held = gate(), entered = gate();
  let cleanup = 0;
  const first = registry.register('selected', session(), { onDispose: async () => { cleanup++; entered.release(); await held.promise; } });
  const previous = first.getModuleAssemblySnapshot();
  const serialized = JSON.stringify(previous.records);
  const second = new AgentHandle(session());
  const replacement = registry.replace('selected', second);
  try {
    await entered.promise;
    assert.equal(registry.get('selected'), second);
    assert.equal(first.state, 'draining');
    assert.equal(first.getModuleAssemblySnapshot(), previous);
    const combined = combineSessionModuleAssemblySnapshots([previous, second.getModuleAssemblySnapshot()]);
    assert.equal(combined.records.length, 4);
    assert.equal(new Set(combined.records.map(record => record.instanceId)).size, 4);
    for (const value of [first, first.session, second, second.session]) assert.equal(combined.bindings.filter(binding => binding.value === value).length, 1);
    let disposed = false;
    void replacement.previousDisposed.then(() => { disposed = true; });
    await tick();
    assert.equal(disposed, false);
    await assert.rejects(first.followup({ type: 'text', text: 'late' }), /draining/);
    await assert.rejects(first.submit({ type: 'text', text: 'late' }).next(), /draining/);
    assert.equal(first.dispose(), first.dispose());
    held.release();
    await replacement.previousDisposed;
    assert.equal(first.state, 'disposed');
    assert.equal(cleanup, 1);
    assert.equal(JSON.stringify(previous.records), serialized);
    assert.equal(first.getModuleAssemblySnapshot(), previous, 'Producer history is retained; publication owner retires membership');
    assert.equal(second.state, 'active');
  } finally { held.release(); await Promise.allSettled([replacement.previousDisposed, registry.dispose()]); }
});

test('failed original cleanup retains exact records and one cached rejected disposal with original error', async () => {
  const failure = new Error('W4 original resource cleanup rejected');
  const held = gate(), entered = gate();
  let cleanup = 0;
  const handle = new AgentHandle(session(), { onDispose: async () => { cleanup++; entered.release(); await held.promise; throw failure; } });
  const original = handle.getModuleAssemblySnapshot();
  const serialized = JSON.stringify(original.records);
  const closing = handle.dispose();
  const rejected = assert.rejects(closing, error => error instanceof AggregateError && error.errors.length === 1 && error.errors[0] === failure);
  await entered.promise;
  assert.equal(handle.state, 'draining');
  assert.equal(handle.getModuleAssemblySnapshot(), original);
  held.release();
  await rejected;
  assert.equal(handle.state, 'dispose_failed');
  assert.equal(handle.dispose(), closing);
  await assert.rejects(handle.dispose(), error => error instanceof AggregateError && error.errors[0] === failure);
  await assert.rejects(handle.followup({ type: 'text', text: 'late' }), /dispose_failed/);
  assert.equal(cleanup, 1);
  assert.equal(handle.getModuleAssemblySnapshot(), original);
  assert.equal(JSON.stringify(original.records), serialized);
  assert.ok(original.bindings.some(binding => binding.value === handle.session && binding.record === handle.session.moduleAssemblyRecords[0]));
});

test('shared session retains one original producer and malformed advertised associations refuse without cleanup effects', async () => {
  const selected = session();
  const first = new AgentHandle(selected), second = new AgentHandle(selected);
  try {
    const combined = combineSessionModuleAssemblySnapshots([first.getModuleAssemblySnapshot(), second.getModuleAssemblySnapshot()]);
    assert.equal(combined.records.length, 3);
    assert.equal(combined.bindings.filter(binding => binding.value === selected).length, 1);
    const own = selected.getModuleAssemblySnapshot(), record = own.records[0]!;
    let cleanup = 0;
    const invalid = [
      { ...selected, sessionId: 'invalid', getModuleAssemblySnapshot: true },
      { ...selected, sessionId: 'invalid', getModuleAssemblySnapshot: () => ({ records: [record], bindings: [{ value: selected, record: { ...record } }] }) },
      { ...selected, sessionId: 'invalid', getModuleAssemblySnapshot: () => ({ records: [record], bindings: [{ value: selected, record }, { value: {}, record }] }) },
    ];
    for (const value of invalid) {
      assert.throws(() => new AgentHandle(value as unknown as AgentSession, { onDispose: () => { cleanup++; } }));
      assert.equal(cleanup, 0);
    }
  } finally { await first.dispose(); await second.dispose(); }
});
