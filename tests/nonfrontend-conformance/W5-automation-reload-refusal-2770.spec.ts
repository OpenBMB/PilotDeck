import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { ProjectAutomationBundle } from '../../src/cli/ProjectAutomationBundle.js';
import type { SubsystemUpdate } from '../../src/cli/createLocalGateway.js';
import { defaultCronConfig } from '../../src/cron/config/parseCronConfig.js';
import { createNativeCronProjectStorageProvider } from '../../src/cron/runtime/CronProjectStorageProvider.js';
import { CronTaskStore } from '../../src/cron/storage/CronTaskStore.js';
import { resolveCronPaths } from '../../src/cron/storage/CronPaths.js';
import { defaultAlwaysOnConfig } from '../../src/always-on/config/parseAlwaysOnConfig.js';

const root = process.env.W5_ARTIFACT_ROOT; assert.ok(root);
const deferred = () => { let resolve!: () => void; const promise = new Promise<void>(done => { resolve = done; }); return { promise, resolve }; };

test('W5 2770 native Cron reload history refusal retains exact Error or undefined inside ordered owner errors without starting replacement', async () => {
  for (const original of [new Error('original native reload history refusal'), undefined]) {
    const home: string = await mkdtemp(join(root!, 'automation-reload-refusal-')), projectKey = join(home, 'project'); await mkdir(projectKey);
    const native = createNativeCronProjectStorageProvider(), entered = deferred(), release = deferred();
    let creates = 0, migrations = 0, discoveries = 0, appends = 0, submits = 0;
    const provider = { ...native, create(input: Parameters<typeof native.create>[0]) {
      creates++; const storage = native.create(input);
      storage.taskStore.appendRun = async () => { appends++; entered.resolve(); await release.promise; throw original; };
      return storage;
    }, async migrateLegacy(input: Parameters<typeof native.migrateLegacy>[0]) { migrations++; return native.migrateLegacy(input); },
    async listProjectKeys(input: Parameters<typeof native.listProjectKeys>[0]) { discoveries++; return native.listProjectKeys(input); } };
    const cron = defaultCronConfig(), alwaysOn = { ...defaultAlwaysOnConfig(), projects: { [projectKey]: { enabled: true } } };
    const updates: SubsystemUpdate[] = [], closes: string[] = [], aborts: unknown[] = [];
    const bundle: ProjectAutomationBundle = new ProjectAutomationBundle({ pilotHome: home, config: { cron, alwaysOn }, cronStorageProvider: provider,
      cronLogger: { info() {}, warn() {} }, alwaysOnLogger: { info() {}, warn() {} } });
    bundle.attach({ updateSubsystems: update => { updates.push(update); }, agentGateway: {
      async *submitTurn() { submits++; yield { type: 'turn_completed', usage: {}, resultType: 'success', finishReason: 'completed' }; },
      async abortTurn(input) { aborts.push(input); }, async closeSession(input) { closes.push(input.sessionKey); },
    } });
    let observed: Promise<unknown> | undefined;
    try {
      await bundle.start(); const first = updates.at(-1)!; assert.ok(first.cron); assert.ok(first.alwaysOnControl);
      const { task } = await first.cron.createTask({ projectKey, message: 'terminal history refusal',
        schedule: { type: 'once', runAt: new Date(Date.now() + 50).toISOString() } });
      await entered.promise; assert.equal(submits, 1);
      const paths = resolveCronPaths({ pilotHome: home, projectKey }), before = await readFile(paths.tasksFile);
      const store = new CronTaskStore(paths), running = await store.getTask(task.taskId); assert.equal(running?.status, 'running');
      const count = updates.length; let settled = false;
      observed = bundle.reload({ config: { cron: { ...cron, maxConcurrentRuns: 2 }, alwaysOn }, cronChanged: true, alwaysOnChanged: false })
        .then(() => { settled = true; assert.fail('Original owner history refusal must reject reload'); }, error => { settled = true; return error; });
      await new Promise(resolve => setImmediate(resolve));
      assert.equal(settled, false); assert.equal(updates.length, count + 1);
      assert.equal(updates.at(-1)?.cron, undefined); assert.equal(updates.at(-1)?.alwaysOnControl, first.alwaysOnControl);
      await assert.rejects(first.cron.listTasks({ projectKey }), /draining/);
      release.resolve(); const failure: unknown = await observed;
      assert.ok(failure instanceof AggregateError); assert.match(failure.message, /no replacement was started/);
      assert.equal(failure.errors.length, 1); const manager = failure.errors[0];
      assert.ok(manager instanceof AggregateError); assert.match(manager.message, /Cron project shutdown failed/);
      assert.equal(manager.errors.length, 1); const fire = manager.errors[0];
      assert.ok(fire instanceof AggregateError); assert.match(fire.message, /Cron runs failed to settle/); assert.deepEqual(fire.errors, [original]);
      assert.equal(creates, 1, 'Staging manager must not create a project store or start runtime');
      assert.equal(migrations, 1); assert.equal(discoveries, 1); assert.equal(appends, 1);
      assert.equal(updates.length, count + 1); assert.deepEqual(closes, [task.sessionKey]);
      assert.deepEqual(aborts, [{ sessionKey: task.sessionKey, runId: running?.lastRunId, reason: 'system:cron_shutdown' }]);
      assert.ok((await readFile(paths.tasksFile)).equals(before)); assert.equal(existsSync(paths.runHistoryFile), false);
      const stopping = bundle.stop(); assert.equal(bundle.stop(), stopping);
      const stopError = await stopping.then(() => undefined, error => error); assert.equal(stopError, manager);
      assert.equal(updates.at(-1)?.cron, undefined); assert.equal(updates.at(-1)?.alwaysOnControl, undefined);
      assert.deepEqual(updates.at(-1)?.extraTools, []); assert.equal(appends, 1); assert.equal(submits, 1);
      assert.deepEqual(closes, [task.sessionKey]); assert.ok((await readFile(paths.tasksFile)).equals(before));
    } finally { release.resolve(); await observed; await bundle.stop().catch(() => undefined); }
  }
});
