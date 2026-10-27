import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { ProjectAutomationBundle } from '../../src/cli/ProjectAutomationBundle.js';
import type { SubsystemUpdate } from '../../src/cli/createLocalGateway.js';
import { defaultCronConfig } from '../../src/cron/config/parseCronConfig.js';
import { createCronManager, type CronManager } from '../../src/cron/runtime/CronManager.js';
import { createNativeCronProjectStorageProvider } from '../../src/cron/runtime/CronProjectStorageProvider.js';
import { resolveCronPaths } from '../../src/cron/storage/CronPaths.js';
import { CronTaskStore } from '../../src/cron/storage/CronTaskStore.js';

const root = process.env.W5_ARTIFACT_ROOT; assert.ok(root);
const deferred = () => { let resolve!: () => void; const promise = new Promise<void>(done => { resolve = done; }); return { promise, resolve }; };

test('W5 2830 native automation stop joins held replacement startup and never republishes Cron after stop returns', async t => {
  const home: string = await mkdtemp(join(root!, 'automation-stop-overlap-')), projectKey = join(home, 'project'); await mkdir(projectKey);
  const native = createNativeCronProjectStorageProvider(), entered = deferred(), release = deferred();
  let migrations = 0; const managers: CronManager[] = [], updates: SubsystemUpdate[] = [];
  const provider = { ...native, async migrateLegacy(input: Parameters<typeof native.migrateLegacy>[0]) {
    migrations++; if (migrations === 2) { entered.resolve(); await release.promise; } return native.migrateLegacy(input);
  } };
  const cron = defaultCronConfig();
  const bundle: ProjectAutomationBundle = new ProjectAutomationBundle({ pilotHome: home, config: { cron }, cronStorageProvider: provider,
    cronLogger: { info() {}, warn() {} }, createCronManager: options => { const manager = createCronManager(options); managers.push(manager); return manager; } });
  bundle.attach({ updateSubsystems: update => { updates.push(update); }, agentGateway: {
    async *submitTurn() { assert.fail('Future task must never dispatch'); }, async abortTurn() { assert.fail('No active task'); }, async closeSession() {},
  } });
  let reloading: Promise<unknown> | undefined;
  try {
    await bundle.start(); const first = updates.at(-1)!; assert.ok(first.cron);
    const { task } = await first.cron.createTask({ projectKey, message: 'Original overlap task',
      schedule: { type: 'once', runAt: new Date(Date.now() + 86400000).toISOString() } });
    const paths = resolveCronPaths({ pilotHome: home, projectKey }), before = JSON.parse(await readFile(paths.tasksFile, 'utf8'));
    reloading = bundle.reload({ config: { cron: { ...cron, maxConcurrentRuns: 2 } }, cronChanged: true, alwaysOnChanged: false })
      .then(value => ({ value }), error => ({ error }));
    await entered.promise; assert.equal(managers.length, 2); assert.equal(updates.at(-1)?.cron, undefined);
    let stopSettled = false; const stopping = bundle.stop().then(() => { stopSettled = true; });
    await new Promise(resolve => setImmediate(resolve)); const returnedBeforeRelease = stopSettled;
    release.resolve(); const reloadResult = await reloading; await stopping;
    const publishedAfterStop = updates.at(-1)?.cron;
    t.diagnostic(JSON.stringify({ stopReturnedWhileReplacementHeld: returnedBeforeRelease, cronPublishedAfterStop: !!publishedAfterStop,
      replacementPublished: publishedAfterStop === managers[1], reloadResult, managers: managers.length }));
    assert.deepEqual(JSON.parse(await readFile(paths.tasksFile, 'utf8')), before);
    assert.equal((await new CronTaskStore(paths).listTasks())[0]?.taskId, task.taskId);
    assert.equal(returnedBeforeRelease, false, 'Bundle stop must wait its admitted replacement startup');
    assert.equal(publishedAfterStop, undefined, 'A completed stop must not be followed by late Cron publication');
    for (const manager of managers) await assert.rejects(manager.listTasks({ projectKey }), /draining/);
  } finally {
    release.resolve(); await reloading; await bundle.stop().catch(() => undefined);
    await Promise.all(managers.map(manager => manager.stop().catch(() => undefined)));
    t.diagnostic('Every exact original/candidate native manager explicitly stopped in finally; no timer remains owned by fixture.');
  }
});
