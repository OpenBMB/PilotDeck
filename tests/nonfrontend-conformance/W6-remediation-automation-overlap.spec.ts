import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, rm, rmdir } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import test from 'node:test';
import { ProjectAutomationBundle } from '../../src/cli/ProjectAutomationBundle.js';
import { defaultCronConfig } from '../../src/cron/config/parseCronConfig.js';
import { createCronManager, type CronManager } from '../../src/cron/runtime/CronManager.js';
import { createNativeCronProjectStorageProvider } from '../../src/cron/runtime/CronProjectStorageProvider.js';
import { resolveCronPaths } from '../../src/cron/storage/CronPaths.js';

const deferred = () => { let release!: () => void; const promise = new Promise<void>(resolve => { release = resolve; }); return { promise, release }; };
for (const mode of ['success', 'candidate-failure', 'restoration-failure']) test(`W6 2830 native replacement and stop drain (${mode})`, async t => {
  const failCandidate = mode !== 'success';
  const root = resolve('.w6-automation-overlap'); await mkdir(root, { recursive: true });
  const home = await mkdtemp(join(root, 'owned-')); const projectKey = join(home, 'project'); await mkdir(projectKey);
  const entered = deferred(), release = deferred(); const native = createNativeCronProjectStorageProvider();
  const primary = new Error('original migration failure'), restoreError = new Error('original restoration migration failure'); let migrations = 0;
  const managers: CronManager[] = []; const updates: any[] = [];
  const bundle = new ProjectAutomationBundle({ pilotHome: home, config: { cron: defaultCronConfig() },
    cronLogger: { info() {}, warn() {} }, cronStorageProvider: { ...native, async migrateLegacy(input) {
      migrations++; if (migrations === 2) { entered.release(); await release.promise; if (failCandidate) throw primary; }
      if (migrations === 3 && mode === 'restoration-failure') throw restoreError;
      return native.migrateLegacy(input);
    } }, createCronManager(options) { const manager = createCronManager(options); managers.push(manager); return manager; } });
  bundle.attach({ updateSubsystems: update => updates.push(update), agentGateway: {
    async *submitTurn() { assert.fail('future task cannot dispatch'); }, async abortTurn() { assert.fail('no active task'); }, async closeSession() {},
  } });
  t.after(async () => { release.release(); await bundle.stop().catch(() => {}); await Promise.all(managers.map(x => x.stop().catch(() => {}))); await rm(home, { recursive: true, force: true }); await rmdir(root).catch(error => { if (error.code !== 'ENOTEMPTY') throw error; }); });
  await bundle.start();
  const { task } = await updates.at(-1).cron.createTask({ projectKey, message: 'original task', schedule: { type: 'once', runAt: new Date(Date.now() + 86400000).toISOString() } });
  const paths = resolveCronPaths({ pilotHome: home, projectKey }); const before = await readFile(paths.tasksFile);
  const reload = bundle.reload({ config: { cron: { ...defaultCronConfig(), maxConcurrentRuns: 2 } }, cronChanged: true, alwaysOnChanged: false }).then(value => ({ value }), error => ({ error }));
  await entered.promise; let returned = false;
  const stop = bundle.stop().then(() => { returned = true; }); const sameStop = bundle.stop();
  await new Promise(resolve => setImmediate(resolve)); assert.equal(returned, false);
  await assert.rejects(bundle.reload({ config: {}, cronChanged: true, alwaysOnChanged: true }), /stopping/);
  release.release(); const outcome = await reload; await Promise.all([stop, sameStop]);
  assert.equal(updates.at(-1).cron, undefined);
  const count = updates.length; await new Promise(resolve => setImmediate(resolve)); assert.equal(updates.length, count);
  assert.deepEqual(JSON.parse(await readFile(paths.tasksFile, 'utf8')), JSON.parse(before.toString()));
  assert.ok(JSON.parse(before.toString()).tasks?.some((row: any) => row.taskId === task.taskId) ?? before.toString().includes(task.taskId));
  for (const manager of managers) await assert.rejects(manager.listTasks({ projectKey }), /draining/);
  if (failCandidate) {
    assert.ok('error' in outcome);
    if (mode === 'restoration-failure') {
      assert.equal(outcome.error.cause, primary); assert.deepEqual(Array.from(outcome.error.errors), [primary, restoreError]);
    }
  } else assert.ok('value' in outcome);
  assert.equal(managers.length, failCandidate ? 3 : 2);
});

test('W6 initial admitted start is drained by shared stop and explicit restart remains available', async () => {
  const entered = deferred(), release = deferred(); let starts = 0, stops = 0; const updates: any[] = [];
  const provider = { getTools: () => [], bindAgentGateway() {}, async start() { starts++; entered.release(); await release.promise; }, async stop() { stops++; } };
  const bundle = new ProjectAutomationBundle({ config: { cron: defaultCronConfig() }, pilotHome: resolve('.w6-automation-controlled'),
    createCronManager: () => provider as any, createStandaloneAlwaysOnControl: () => ({} as any) });
  bundle.attach({ agentGateway: {} as any, updateSubsystems: update => updates.push(update) });
  const start = bundle.start(); await entered.promise; let settled = false;
  const stop = bundle.stop(); assert.equal(bundle.stop(), stop); void stop.then(() => { settled = true; });
  await new Promise(resolve => setImmediate(resolve)); assert.equal(settled, false);
  release.release(); await start; await stop;
  assert.equal(stops, 1); assert.equal(updates.at(-1).cron, undefined);
  await bundle.start(); assert.equal(starts, 2); await bundle.stop(); assert.equal(stops, 2);
});
