import assert from 'node:assert/strict';
import { mkdtemp, readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { defaultCronConfig } from '../../src/cron/config/parseCronConfig.js';
import { createCronManager } from '../../src/cron/runtime/CronManager.js';
import { createNativeCronProjectStorageProvider } from '../../src/cron/runtime/CronProjectStorageProvider.js';

function deferred() { let resolve!: () => void; const promise = new Promise<void>(done => { resolve = done; }); return { promise, resolve }; }

async function fixture() {
  assert.ok(process.env.W5_ARTIFACT_ROOT);
  const home = await mkdtemp(join(process.env.W5_ARTIFACT_ROOT, 'cron-registration-'));
  const projectKey = join(home, 'project'), native = createNativeCronProjectStorageProvider();
  const storage = native.create({ pilotHome: home, projectKey });
  await storage.taskStore.appendRun({ schemaVersion: 1, runId: 'retained-run', taskId: 'retained-task',
    sessionKey: 'retained-session', projectKey, startedAt: '2026-10-25T00:00:00Z', outcome: 'completed' });
  const calls: string[] = [];
  let record: () => Promise<void> = async () => {};
  let effects = 0;
  const manager = createCronManager({ config: defaultCronConfig(), pilotHome: home,
    cronStorageProvider: { ...native,
      create(input) { assert.equal(input.projectKey, projectKey); calls.push('create'); return storage; },
      async recordProjectKey(input) { assert.equal(input.projectKey, projectKey); calls.push('record'); await record(); },
    } });
  manager.bindAgentGateway({ async *submitTurn() { effects++; }, async abortTurn() { effects++; }, async closeSession() { effects++; } });
  const original = storage.taskStore.listTasks.bind(storage.taskStore);
  storage.taskStore.listTasks = async () => { calls.push('list'); return original(); };
  const snapshot = async () => ({ bytes: await readFile(storage.paths.runHistoryFile), mtime: (await stat(storage.paths.runHistoryFile)).mtimeMs });
  return { manager, projectKey, calls, snapshot, effects: () => effects,
    setRecord(value: typeof record) { record = value; } };
}

test('W5 Cron concurrent scoped queries share failed project registration and explicit retry reuses original runtime', async () => {
  for (const reason of [new Error('project registration refused'), undefined]) {
    const f = await fixture(), before = await f.snapshot(), entered = deferred(), release = deferred();
    f.setRecord(async () => { entered.resolve(); await release.promise; throw reason; });
    const query = () => f.manager.listTasks({ projectKey: f.projectKey, includeHistory: true });
    const first = query(), second = query(), observed = Promise.allSettled([first, second]);
    try {
      await entered.promise; assert.deepEqual(f.calls, ['create', 'record']);
      release.resolve();
      for (const result of await observed) {
        assert.equal(result.status, 'rejected');
        if (result.status === 'rejected') assert.equal(result.reason, reason);
      }
      assert.deepEqual(f.calls, ['create', 'record']); assert.equal(f.effects(), 0);
      f.setRecord(async () => {});
      const retry = await query();
      assert.deepEqual(retry.recentRuns?.map(run => run.runId), ['retained-run']);
      assert.deepEqual(f.calls, ['create', 'record', 'record', 'list']);
      assert.deepEqual(await f.snapshot(), before);
    } finally { release.resolve(); await observed; await f.manager.stop(); }
    assert.equal(f.effects(), 0); assert.deepEqual(await f.snapshot(), before);
  }
});

test('W5 Cron manager stop joins admitted registration but preserves original refusal for waiting query', async () => {
  for (const reason of [new Error('held registration refused during stop'), undefined]) {
    const f = await fixture(), before = await f.snapshot(), entered = deferred(), release = deferred();
    f.setRecord(async () => { entered.resolve(); await release.promise; throw reason; });
    const query = f.manager.listTasks({ projectKey: f.projectKey, includeHistory: true });
    const observed = Promise.allSettled([query]);
    let settled = false;
    try {
      await entered.promise;
      const stopping = f.manager.stop(); assert.equal(f.manager.stop(), stopping);
      void stopping.then(() => { settled = true; });
      await new Promise(resolve => setImmediate(resolve)); assert.equal(settled, false);
      await assert.rejects(f.manager.listTasks({ projectKey: f.projectKey }), /draining|stopped/);
      release.resolve(); await stopping;
      const [result] = await observed; assert.equal(result.status, 'rejected');
      if (result.status === 'rejected') assert.equal(result.reason, reason);
      assert.deepEqual(f.calls, ['create', 'record', 'list']);
      assert.deepEqual(await f.snapshot(), before); assert.equal(f.effects(), 0);
    } finally { release.resolve(); await observed; await f.manager.stop(); }
  }
});
