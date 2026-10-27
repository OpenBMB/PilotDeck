import assert from 'node:assert/strict';
import { mkdtemp, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { BackgroundTaskRuntime, BackgroundTaskStateUnknownError } from '../../src/task/runtime/BackgroundTaskRuntime.js';
import { JsonFileBackgroundTaskSnapshotStore } from '../../src/task/storage/BackgroundTaskSnapshotStore.js';

const root = process.env.W5_ARTIFACT_ROOT; assert.ok(root);
const deferred = () => { let resolve!: () => void; const promise = new Promise<void>(done => { resolve = done; }); return { promise, resolve }; };

test('W5 2710 terminal task public stops and owner disposal share provider group drain without repeating completion', async () => {
  const home = await mkdtemp(join(root!, 'task-group-consumer-')), filePath = join(home, 'state.json');
  const store = new JsonFileBackgroundTaskSnapshotStore({ filePath }), entered = deferred(), release = deferred();
  let calls = 0, completions = 0, grace: number | undefined;
  const runtime = new BackgroundTaskRuntime({ snapshotStore: store, diskSpillDir: join(home, 'output'), onCompletion() { completions++; },
    shell: { async start() { return { pid: 999999999, exit: Promise.resolve({ exitCode: 0, exitSignal: null }),
      async dispose(options) { calls++; grace = options?.graceMs; entered.resolve(); await release.promise; },
      terminate() { assert.fail('Provider dispose owns group termination'); } }; } } });
  try {
    const task = await runtime.start({ command: 'controlled', cwd: home, sessionId: 'session', agentId: 'owner' });
    await runtime.wait(task.taskId); await store.flush();
    const before = await readFile(filePath); assert.equal(completions, 1);
    await assert.rejects(runtime.stop(task.taskId, {}, { sessionId: 'foreign' }), /Unknown taskId/);
    assert.equal(calls, 0);
    let stopped = false, disposed = false;
    const stopping = runtime.stop(task.taskId, { graceMs: 23 }).then(() => { stopped = true; });
    await entered.promise;
    const duplicate = runtime.stop(task.taskId, { graceMs: 77 });
    const disposal = runtime.dispose().then(() => { disposed = true; });
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(stopped, false); assert.equal(disposed, false); assert.equal(calls, 1); assert.equal(grace, 23);
    release.resolve(); await stopping; await duplicate; await disposal;
    assert.equal(runtime.get(task.taskId)?.status, 'completed'); assert.equal(runtime.get(task.taskId)?.interrupted, false);
    assert.equal(completions, 1); assert.equal(calls, 1); assert.ok((await readFile(filePath)).equals(before));
  } finally { release.resolve(); await runtime.dispose(); }
});

test('W5 2710 agent cleanup selects retained terminal groups and leaves unrelated owner for final disposal', async () => {
  const home = await mkdtemp(join(root!, 'task-group-agent-')), calls: string[] = [];
  const runtime = new BackgroundTaskRuntime({ shell: { async start(request) { return {
    exit: Promise.resolve({ exitCode: 0, exitSignal: null }), async dispose() { calls.push(request.command); },
    terminate() { assert.fail('No legacy terminate'); },
  }; } } });
  try {
    for (const agentId of ['one', 'two']) {
      const task = await runtime.start({ command: agentId, cwd: home, agentId }); await runtime.wait(task.taskId);
    }
    await runtime.killForAgent('one'); assert.deepEqual(calls, ['one']);
    await runtime.killForAgent('one'); assert.deepEqual(calls, ['one']);
    await runtime.dispose(); assert.deepEqual(calls, ['one', 'two']);
  } finally { await runtime.dispose(); }
});

test('W5 2710 restored terminal and unknown tasks never recreate provider ownership from persisted PID', async () => {
  const home = await mkdtemp(join(root!, 'task-group-cold-')), filePath = join(home, 'state.json');
  const store = new JsonFileBackgroundTaskSnapshotStore({ filePath });
  const first = new BackgroundTaskRuntime({ snapshotStore: store, diskSpillDir: join(home, 'output'), shell: { async start() { return {
    pid: 999999999, exit: Promise.resolve({ exitCode: 0, exitSignal: null }), terminate() { assert.fail('Legacy terminal no-op'); },
  }; } } });
  const task = await first.start({ command: 'controlled', cwd: home }); await first.wait(task.taskId); await first.dispose();
  const before = await readFile(filePath);
  const cold = new BackgroundTaskRuntime({ snapshotStore: new JsonFileBackgroundTaskSnapshotStore({ filePath }), diskSpillDir: join(home, 'output'),
    shell: { async start() { assert.fail('No process ownership may be reconstructed'); } } });
  try {
    await cold.stop(task.taskId); await cold.killAll(); assert.equal(cold.get(task.taskId)?.status, 'completed');
    await cold.dispose(); assert.ok((await readFile(filePath)).equals(before));
  } finally { await cold.dispose(); }
  const pendingStore = new JsonFileBackgroundTaskSnapshotStore({ filePath: join(home, 'pending.json') });
  const exitGate = deferred();
  const pending = new BackgroundTaskRuntime({ snapshotStore: pendingStore, diskSpillDir: join(home, 'pending-output'), shell: { async start() { return {
    pid: 999999998, exit: exitGate.promise.then(() => ({ exitCode: 0, exitSignal: null })), terminate() { exitGate.resolve(); },
  }; } } });
  const running = await pending.start({ command: 'held', cwd: home }); await pendingStore.flush();
  const unknown = new BackgroundTaskRuntime({ snapshotStore: new JsonFileBackgroundTaskSnapshotStore({ filePath: join(home, 'pending.json') }), diskSpillDir: join(home, 'pending-output'),
    shell: { async start() { assert.fail('Restored unknown cannot spawn'); } } });
  try {
    await assert.rejects(unknown.stop(running.taskId), BackgroundTaskStateUnknownError);
    assert.equal(unknown.get(running.taskId)?.status, 'unknown');
  } finally { await unknown.dispose(); exitGate.resolve(); await pending.dispose(); }
});

test('W5 2710 provider group cleanup keeps exact rejected receipt and terminal result across repeated consumers', async () => {
  for (const reason of [new Error('owned group failure'), false]) {
    const home = await mkdtemp(join(root!, 'task-group-refusal-')); let calls = 0;
    const runtime = new BackgroundTaskRuntime({ shell: { async start() { return {
      exit: Promise.resolve({ exitCode: 0, exitSignal: null }), async dispose() { calls++; throw reason; }, terminate() {},
    }; } } });
    const task = await runtime.start({ command: 'controlled', cwd: home }); await runtime.wait(task.taskId);
    for (const operation of [() => runtime.stop(task.taskId), () => runtime.stop(task.taskId), () => runtime.dispose(), () => runtime.dispose()]) {
      const observed = await operation().then(() => ({ rejected: false, reason: undefined as unknown }), error => ({ rejected: true, reason: error }));
      assert.equal(observed.rejected, true); assert.equal(observed.reason, reason);
    }
    assert.equal(calls, 1); assert.equal(runtime.get(task.taskId)?.status, 'completed');
  }
});
