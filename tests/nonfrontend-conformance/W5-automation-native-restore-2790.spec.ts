import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { ProjectAutomationBundle } from '../../src/cli/ProjectAutomationBundle.js';
import type { SubsystemUpdate } from '../../src/cli/createLocalGateway.js';
import { defaultCronConfig } from '../../src/cron/config/parseCronConfig.js';
import { createNativeCronProjectStorageProvider } from '../../src/cron/runtime/CronProjectStorageProvider.js';
import { resolveCronPaths } from '../../src/cron/storage/CronPaths.js';
import { defaultAlwaysOnConfig } from '../../src/always-on/config/parseAlwaysOnConfig.js';

const root = process.env.W5_ARTIFACT_ROOT; assert.ok(root);
const deferred = () => { let resolve!: () => void; const promise = new Promise<void>(done => { resolve = done; }); return { promise, resolve }; };

for (const restoreFails of [false, true]) {
  test('W5 2790 native Cron replacement startup refusal ' + (restoreFails ? 'retains ordered restore error and no Cron publication' : 'restores original native future task under original config'), async () => {
    const home: string = await mkdtemp(join(root!, 'automation-native-restore-')), projectKey = join(home, 'project'); await mkdir(projectKey);
    const native = createNativeCronProjectStorageProvider(), entered = deferred(), release = deferred();
    const startupError = new Error('original candidate migration refusal'), restoreError = new Error('original restore migration refusal');
    let migrations = 0, discoveries = 0, creates = 0;
    const provider = { ...native,
      create(input: Parameters<typeof native.create>[0]) { creates++; return native.create(input); },
      async listProjectKeys(input: Parameters<typeof native.listProjectKeys>[0]) { discoveries++; return native.listProjectKeys(input); },
      async migrateLegacy(input: Parameters<typeof native.migrateLegacy>[0]) {
        migrations++;
        if (migrations === 2) { entered.resolve(); await release.promise; throw startupError; }
        if (migrations === 3 && restoreFails) throw restoreError;
        return native.migrateLegacy(input);
      },
    };
    const cron = defaultCronConfig(), alwaysOn = { ...defaultAlwaysOnConfig(), projects: { [projectKey]: { enabled: true } } };
    const updates: SubsystemUpdate[] = [], closes: string[] = [];
    const bundle: ProjectAutomationBundle = new ProjectAutomationBundle({ pilotHome: home, config: { cron, alwaysOn }, cronStorageProvider: provider,
      cronLogger: { info() {}, warn() {} }, alwaysOnLogger: { info() {}, warn() {} } });
    bundle.attach({ updateSubsystems: update => { updates.push(update); }, agentGateway: {
      async *submitTurn() { assert.fail('Future task must not dispatch during startup restoration'); },
      async abortTurn() { assert.fail('No active turn'); }, async closeSession(input) { closes.push(input.sessionKey); },
    } });
    let observed: Promise<unknown> | undefined;
    try {
      await bundle.start(); const first = updates.at(-1)!; assert.ok(first.cron); assert.ok(first.alwaysOnControl);
      const { task } = await first.cron.createTask({ projectKey, message: 'Original future restore task',
        schedule: { type: 'once', runAt: new Date(Date.now() + 86400000).toISOString() } });
      const paths = resolveCronPaths({ pilotHome: home, projectKey }), before = await readFile(paths.tasksFile), count = updates.length;
      let settled = false;
      observed = bundle.reload({ config: { cron: { ...cron, timezone: 'Asia/Shanghai' }, alwaysOn }, cronChanged: true, alwaysOnChanged: false })
        .then(() => { settled = true; assert.fail('Candidate failure must remain visible even after restoration'); }, error => { settled = true; return error; });
      await entered.promise; await new Promise(resolve => setImmediate(resolve));
      assert.equal(settled, false); assert.equal(updates.length, count + 1);
      assert.equal(updates.at(-1)?.cron, undefined); assert.equal(updates.at(-1)?.alwaysOnControl, first.alwaysOnControl);
      await assert.rejects(first.cron.listTasks({ projectKey }), /draining/);
      assert.deepEqual(closes, [task.sessionKey]); assert.ok((await readFile(paths.tasksFile)).equals(before));
      release.resolve(); const failure: unknown = await observed; assert.ok(failure instanceof AggregateError);
      const next = updates.at(-1)!; assert.equal(next.alwaysOnControl, first.alwaysOnControl); assert.equal(migrations, 3);
      if (restoreFails) {
        assert.match(failure.message, /could not be restored/); assert.deepEqual(failure.errors, [startupError, restoreError]);
        assert.equal(next.cron, undefined); assert.equal(creates, 1); assert.equal(discoveries, 1);
      } else {
        assert.match(failure.message, /previous generation was restored/); assert.deepEqual(failure.errors, [startupError]);
        assert.ok(next.cron); assert.notEqual(next.cron, first.cron); assert.equal(creates, 2); assert.equal(discoveries, 2);
        const tasks = (await next.cron.listTasks({ projectKey })).tasks; assert.deepEqual(tasks, [{ ...task, lastRunId: undefined }]);
        assert.deepEqual(JSON.parse(await readFile(paths.tasksFile, 'utf8')), JSON.parse(before.toString('utf8')));
        const { task: newTask } = await next.cron.createTask({ projectKey, message: 'Restored config proof',
          schedule: { type: 'once', runAt: new Date(Date.now() + 86400000).toISOString() } });
        assert.equal(newTask.timezone, cron.timezone, 'Restoration must use original config, not rejected candidate timezone');
      }
      if (restoreFails) assert.ok((await readFile(paths.tasksFile)).equals(before));
      await bundle.stop(); assert.equal(updates.at(-1)?.cron, undefined); assert.equal(updates.at(-1)?.alwaysOnControl, undefined);
    } finally { release.resolve(); await observed; await bundle.stop(); }
  });
}
