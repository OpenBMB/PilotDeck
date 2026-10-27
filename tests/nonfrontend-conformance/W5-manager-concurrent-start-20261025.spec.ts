import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { defaultCronConfig } from '../../src/cron/config/parseCronConfig.js';
import { createCronManager } from '../../src/cron/runtime/CronManager.js';
import { createNativeCronProjectStorageProvider } from '../../src/cron/runtime/CronProjectStorageProvider.js';
import { defaultAlwaysOnConfig } from '../../src/always-on/config/parseAlwaysOnConfig.js';
import { createAlwaysOnManager } from '../../src/always-on/runtime/AlwaysOnManager.js';
import { createNativeAlwaysOnProjectStorageProvider } from '../../src/always-on/runtime/AlwaysOnProjectStorageProvider.js';
import { defaultDiscoveryState, DiscoveryStateStore } from '../../src/always-on/storage/DiscoveryStateStore.js';

function deferred() { let resolve!: () => void; const promise = new Promise<void>(done => { resolve = done; }); return { promise, resolve }; }
async function snapshot(file: string) { return { bytes: await readFile(file), mtime: (await stat(file)).mtimeMs }; }
function outcomes(results: PromiseSettledResult<void>[], mode: string, reason: unknown) {
  assert.equal(results.length, 2);
  for (const result of results) {
    assert.equal(result.status, mode === 'success' ? 'fulfilled' : 'rejected');
    if (result.status === 'rejected') assert.equal(result.reason, reason);
  }
}

test('W5 Cron concurrent manager starts repeat discovery but share project activation and retain native history through refusal retry', async () => {
  for (const mode of ['success', 'error', 'undefined']) {
    assert.ok(process.env.W5_ARTIFACT_ROOT);
    const home = await mkdtemp(join(process.env.W5_ARTIFACT_ROOT, 'cron-concurrent-manager-'));
    const projectKey = join(home, 'project'), native = createNativeCronProjectStorageProvider();
    const storage = native.create({ pilotHome: home, projectKey });
    await storage.taskStore.appendRun({ schemaVersion: 1, runId: 'retained-run', taskId: 'retained-task',
      sessionKey: 'retained-session', projectKey, startedAt: '2026-10-25T00:00:00Z', outcome: 'completed' });
    await native.migrateLegacy({ pilotHome: home });
    const before = await snapshot(storage.paths.runHistoryFile), entered = deferred(), release = deferred();
    const reason = mode === 'error' ? new Error('shared Cron activation refusal') : undefined;
    let migrations = 0, enumerations = 0, creates = 0, registrations = 0, reads = 0, started = 0, effects = 0;
    const originalRead = storage.taskStore.listTasks.bind(storage.taskStore);
    let held = true;
    storage.taskStore.listTasks = async () => {
      reads++;
      if (held) { entered.resolve(); await release.promise; if (mode !== 'success') throw reason; }
      return originalRead();
    };
    const config = defaultCronConfig();
    const manager = createCronManager({ config, pilotHome: home,
      logger: { info(message) { if (message === 'cron runtime started') started++; }, warn() {} },
      cronStorageProvider: { ...native,
        async migrateLegacy() { migrations++; },
        async listProjectKeys() { enumerations++; return native.listProjectKeys({ pilotHome: home }); },
        create(input) { creates++; assert.equal(input.projectKey, projectKey); return storage; },
        async recordProjectKey(input) { registrations++; await native.recordProjectKey(input); },
      } });
    manager.bindAgentGateway({ async *submitTurn() { effects++; }, async abortTurn() { effects++; }, async closeSession() { effects++; } });
    const observed = Promise.allSettled([manager.start(), manager.start()]);
    try {
      await entered.promise;
      await new Promise(resolve => setImmediate(resolve));
      assert.deepEqual({ migrations, enumerations, creates, registrations, reads, started },
        { migrations: 2, enumerations: 2, creates: 1, registrations: 1, reads: 1, started: 0 });
      assert.deepEqual(await snapshot(storage.paths.runHistoryFile), before);
      release.resolve(); outcomes(await observed, mode, reason); held = false;
      assert.equal(started, mode === 'success' ? 1 : 0);
      await manager.start();
      assert.equal(started, 1); assert.equal(creates, 1); assert.equal(registrations, 1);
      const activatedReads = reads;
      await manager.start(); assert.equal(reads, activatedReads); assert.equal(started, 1);
      assert.deepEqual((await manager.listTasks({ includeHistory: true })).recentRuns?.map(run => run.runId), ['retained-run']);
      assert.equal(await readFile(join(storage.paths.projectDir, '.cwd'), 'utf8'), projectKey + '\n');
      assert.deepEqual(await snapshot(storage.paths.runHistoryFile), before); assert.equal(effects, 0);
    } finally { held = false; release.resolve(); await observed; storage.taskStore.listTasks = originalRead; await manager.stop(); }
    assert.deepEqual(await snapshot(storage.paths.runHistoryFile), before); assert.equal(effects, 0);
  }
});

test('W5 AO concurrent manager starts share each original scheduler restore and preserve all native states through refusal retry', async () => {
  for (const mode of ['success', 'error', 'undefined']) {
    assert.ok(process.env.W5_ARTIFACT_ROOT);
    const home = await mkdtemp(join(process.env.W5_ARTIFACT_ROOT, 'ao-concurrent-manager-'));
    const projects = ['one', 'two'].map(name => join(home, name));
    const native = createNativeAlwaysOnProjectStorageProvider(), now = new Date('2026-10-25T00:00:00Z');
    const stores = projects.map(projectKey => native.create({ pilotHome: home, projectKey }));
    for (let i = 0; i < projects.length; i++) {
      await mkdir(projects[i]);
      await new DiscoveryStateStore(stores[i].paths).write({ ...defaultDiscoveryState(now), lastRunId: 'retained-' + i });
    }
    const snapshots = () => Promise.all(stores.map(store => snapshot(store.paths.stateFile)));
    const before = await snapshots(), entered = deferred(), release = deferred();
    const reason = mode === 'error' ? new Error('shared AO restore refusal') : undefined;
    const reads = [0, 0], started: string[] = [], stopped: string[] = [];
    let creates = 0, effects = 0, held = true;
    const originals = stores.map(store => store.stateStore.read.bind(store.stateStore));
    stores.forEach((store, i) => { store.stateStore.read = async at => {
      reads[i]++;
      if (i === 0 && held) { entered.resolve(); await release.promise; if (mode !== 'success') throw reason; }
      return originals[i](at);
    }; });
    const config = defaultAlwaysOnConfig(); config.trigger.tickIntervalMinutes = 60;
    config.projects = Object.fromEntries(projects.map(project => [project, { enabled: true }]));
    const manager = createAlwaysOnManager({ config, pilotHome: home, now: () => now,
      alwaysOnStorageProvider: { create(input) { creates++; const i = projects.indexOf(input.projectKey); assert.ok(i >= 0); return stores[i]; } },
      logger: { info(message, data) {
        if (message === 'always-on runtime started') started.push(data?.projectKey as string);
        if (message === 'always-on runtime stopped') stopped.push(data?.projectKey as string);
      }, warn() {} } });
    manager.bindAgentGateway({ async *submitTurn() { effects++; }, async abortTurn() { effects++; }, async closeSession() { effects++; } });
    const observed = Promise.allSettled([manager.start(), manager.start()]);
    try {
      await entered.promise; await new Promise(resolve => setImmediate(resolve));
      assert.deepEqual(reads, [1, 0]); assert.deepEqual(started, []); assert.equal(creates, 2);
      release.resolve(); outcomes(await observed, mode, reason); held = false;
      assert.deepEqual(reads, mode === 'success' ? [1, 1] : [1, 0]);
      assert.deepEqual(started, mode === 'success' ? [projects[0], projects[0], projects[1], projects[1]] : []);
      await manager.start();
      assert.deepEqual(reads, mode === 'success' ? [1, 1] : [2, 1]);
      const readyReads = [...reads]; await manager.start(); assert.deepEqual(reads, readyReads);
      assert.equal(creates, 2); assert.deepEqual(await snapshots(), before); assert.equal(effects, 0);
    } finally { held = false; release.resolve(); await observed; await manager.stop(); }
    assert.deepEqual([...stopped].sort(), [...projects].sort());
    assert.deepEqual(await snapshots(), before); assert.equal(effects, 0);
  }
});
