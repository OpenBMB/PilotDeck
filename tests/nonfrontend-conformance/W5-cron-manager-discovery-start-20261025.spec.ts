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
  const home = await mkdtemp(join(process.env.W5_ARTIFACT_ROOT, 'cron-manager-discovery-'));
  const projectKey = join(home, 'project'), native = createNativeCronProjectStorageProvider();
  const storage = native.create({ pilotHome: home, projectKey });
  await storage.taskStore.appendRun({ schemaVersion: 1, runId: 'original-history', taskId: 'original-task',
    sessionKey: 'original-session', projectKey, startedAt: '2026-10-25T00:00:00Z', outcome: 'completed' });
  const originalRuns = await storage.taskStore.listRuns();
  const calls: string[] = [];
  let migration: () => Promise<void> = async () => { await native.migrateLegacy({ pilotHome: home }); };
  let enumeration: () => Promise<string[]> = async () => native.listProjectKeys({ pilotHome: home });
  let effects = 0;
  const manager = createCronManager({ config: defaultCronConfig(), pilotHome: home,
    logger: { info(message) { if (message === 'cron runtime started') calls.push('runtime-started'); }, warn() {} },
    cronStorageProvider: { ...native,
      async migrateLegacy() { calls.push('migrate'); await migration(); },
      async listProjectKeys() { calls.push('enumerate'); return enumeration(); },
      create(input) { calls.push('create'); assert.equal(input.projectKey, projectKey); return storage; },
      async recordProjectKey(input) { calls.push('record'); await native.recordProjectKey(input); },
    } });
  manager.bindAgentGateway({ async *submitTurn() { effects++; }, async abortTurn() { effects++; }, async closeSession() { effects++; } });
  const snapshot = async () => ({ bytes: await readFile(storage.paths.runHistoryFile), mtime: (await stat(storage.paths.runHistoryFile)).mtimeMs });
  return { home, projectKey, native, storage, originalRuns, manager, calls, snapshot, effects: () => effects,
    setMigration(value: typeof migration) { migration = value; }, setEnumeration(value: typeof enumeration) { enumeration = value; } };
}

test('W5 Cron manager migration and enumeration refusal preserve original reason then explicit native retry discovers history', async () => {
  for (const phase of ['migration', 'enumeration'] as const) for (const reason of [new Error('original startup discovery refusal'), undefined]) {
    const f = await fixture(), before = await f.snapshot();
    if (phase === 'migration') f.setMigration(async () => { throw reason; });
    else f.setEnumeration(async () => { throw reason; });
    try {
      const [result] = await Promise.allSettled([f.manager.start()]);
      assert.equal(result.status, 'rejected');
      if (result.status === 'rejected') assert.equal(result.reason, reason);
      assert.deepEqual(f.calls, phase === 'migration' ? ['migrate'] : ['migrate', 'enumerate']);
      assert.deepEqual(await f.manager.listTasks({ includeHistory: true }), { tasks: [], recentRuns: [] });
      assert.equal(f.effects(), 0);
      if (phase === 'migration') assert.deepEqual(await f.snapshot(), before);
      f.setMigration(async () => { await f.native.migrateLegacy({ pilotHome: f.home }); });
      f.setEnumeration(async () => f.native.listProjectKeys({ pilotHome: f.home }));
      await f.manager.start();
      assert.deepEqual((await f.manager.listTasks({ includeHistory: true })).recentRuns, f.originalRuns);
      assert.equal(f.calls.filter(call => call === 'create').length, 1);
      assert.equal(f.calls.filter(call => call === 'record').length, 1);
      assert.equal(f.calls.filter(call => call === 'runtime-started').length, 1);
      assert.equal(await readFile(join(f.storage.paths.projectDir, '.cwd'), 'utf8'), f.projectKey + '\n');
      assert.equal(JSON.parse(await readFile(join(f.storage.paths.rootDir, 'store-migration-v1.json'), 'utf8')).version, 1);
    } finally { await f.manager.stop(); }
    assert.equal(f.effects(), 0);
    assert.deepEqual(await f.storage.taskStore.listRuns(), f.originalRuns);
  }
});

test('W5 Cron manager stop settles before held migration while later native completion cannot activate a project', async () => {
  for (const mode of ['success', 'error', 'undefined'] as const) {
    const f = await fixture(), before = await f.snapshot(), entered = deferred(), release = deferred();
    const refusal = mode === 'error' ? new Error('held migration refusal') : undefined;
    f.setMigration(async () => { entered.resolve(); await release.promise;
      if (mode !== 'success') throw refusal;
      await f.native.migrateLegacy({ pilotHome: f.home });
    });
    let startupSettled = false;
    const startup = f.manager.start(), observed = Promise.allSettled([startup]);
    void observed.then(() => { startupSettled = true; });
    try {
      await entered.promise;
      const stopping = f.manager.stop(); assert.equal(f.manager.stop(), stopping); await stopping;
      assert.equal(startupSettled, false); assert.deepEqual(f.calls, ['migrate']);
      assert.deepEqual(await f.snapshot(), before);
      await assert.rejects(readFile(join(f.storage.paths.rootDir, 'store-migration-v1.json')), { code: 'ENOENT' });
      await assert.rejects(f.manager.start(), /draining/);
      await assert.rejects(f.manager.listTasks({ projectKey: f.projectKey }), /draining/);
      release.resolve(); const [result] = await observed;
      assert.equal(result.status, 'rejected');
      if (result.status === 'rejected') {
        if (mode === 'success') assert.match(String(result.reason), /draining/);
        else assert.equal(result.reason, refusal);
      }
      assert.deepEqual(f.calls, mode === 'success' ? ['migrate', 'enumerate'] : ['migrate']);
      if (mode === 'success') {
        assert.equal(JSON.parse(await readFile(join(f.storage.paths.rootDir, 'store-migration-v1.json'), 'utf8')).version, 1);
      } else assert.deepEqual(await f.snapshot(), before);
      await assert.rejects(readFile(join(f.storage.paths.projectDir, '.cwd')), { code: 'ENOENT' });
      assert.equal(f.manager.stop(), stopping); assert.equal(f.effects(), 0);
      assert.deepEqual(await f.storage.taskStore.listRuns(), f.originalRuns);
    } finally { release.resolve(); await observed; await f.manager.stop(); }
  }
});
