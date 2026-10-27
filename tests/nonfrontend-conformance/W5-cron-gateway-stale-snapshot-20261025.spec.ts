import assert from 'node:assert/strict';
import { fork } from 'node:child_process';
import { once } from 'node:events';
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
import test from 'node:test';
import { createLocalGateway } from '../../src/cli/createLocalGateway.js';
import { ProjectAutomationBundle } from '../../src/cli/ProjectAutomationBundle.js';
import { defaultCronConfig } from '../../src/cron/config/parseCronConfig.js';
import { createCronManager, type CronManager } from '../../src/cron/runtime/CronManager.js';
import { createNativeCronProjectStorageProvider } from '../../src/cron/runtime/CronProjectStorageProvider.js';
import { resolveCronPaths } from '../../src/cron/storage/CronPaths.js';
import { CronTaskStore } from '../../src/cron/storage/CronTaskStore.js';

const originalSchedule = { type: 'once' as const, runAt: '2099-01-01T00:00:00Z' };
const revisionOnly = process.env.W5_GATEWAY_STALE_REVISION_ONLY === '1';
const revisedSchedule = revisionOnly ? originalSchedule : { type: 'once' as const, runAt: '2200-01-01T00:00:00Z' };
const mode = process.env.W5_GATEWAY_STALE_MODE;
if (mode) {
  const home = process.env.W5_GATEWAY_STALE_HOME!, projectKey = join(home, 'project');
  let clock = new Date('2026-10-25T00:00:00Z'), armed = false, submits = 0, aborts = 0, closes = 0;
  let manager!: CronManager, completed!: () => void;
  const executionFinished = new Promise<void>(resolve => { completed = resolve; });
  const native = createNativeCronProjectStorageProvider();
  const bundle = new ProjectAutomationBundle({ pilotHome: home, config: { cron: defaultCronConfig() },
    cronLogger: { info() {}, warn() {} },
    createCronManager: options => (manager = createCronManager({ ...options, now: () => clock, uuid: () => 'stale-run' })),
    cronStorageProvider: { ...native, create(input) {
      const storage = native.create(input), list = storage.taskStore.listTasks.bind(storage.taskStore);
      storage.taskStore.listTasks = async () => {
        const tasks = await list();
        if (armed) {
          armed = false;
          const release = once(process, 'message'); process.send!({ phase: 'snapshot', task: tasks[0] }); await release;
        }
        return tasks;
      };
      const lock = storage.taskStore.withTaskExecutionLock!.bind(storage.taskStore);
      storage.taskStore.withTaskExecutionLock = async (taskId, operation) => {
        let entered = false;
        const result = await lock(taskId, async () => { entered = true; return operation(); });
        assert.equal(entered, true, 'No competing execution owner: stale revision must refuse inside Fire');
        if (clock.getUTCFullYear() === 2100) completed();
        return result;
      };
      return storage;
    } } });
  const local = createLocalGateway({ projectRoot: projectKey, fallbackProjectRoot: projectKey, pilotHome: home,
    ...bundle.getInitialGatewayOptions(), permissionMode: 'bypassPermissions',
    env: { ...process.env, PILOT_HOME: home, PILOTDECK_CONFIG_PATH: join(home, 'pilotdeck.yaml'), PILOTDECK_TELEMETRY_ENABLED: '0' },
    sessionTitleProviderFactory: () => ({ providerId: 'local', async generate() { return null; } }) });
  bundle.attach({ updateSubsystems: local.updateSubsystems, agentGateway: {
    async *submitTurn() { submits++; assert.fail('Superseded snapshot must not submit a turn'); },
    async abortTurn() { aborts++; }, async closeSession() { closes++; },
  } });
  try {
    await local.ready; await bundle.start();
    const before = await local.gateway.cronList({ projectKey, includeHistory: true });
    assert.equal(before.tasks[0].revision, 0); assert.equal(before.tasks[0].status, 'scheduled');
    const startupCloses = closes;
    const go = once(process, 'message'); process.send!({ phase: 'ready', pid: process.pid }); await go;
    if (mode === 'editor') {
      const result = await local.gateway.cronUpdate({ projectKey, taskId: 'original', expectedRevision: 0,
        message: 'revised future message', schedule: revisedSchedule });
      assert.equal(result.updated, true);
      assert.deepEqual(await local.gateway.cronUpdate({ projectKey, taskId: 'original', expectedRevision: 0,
        message: 'stale overwrite', schedule: originalSchedule }), { updated: false, reason: 'conflict' });
    } else {
      clock = new Date('2100-01-01T00:00:00Z'); armed = true;
      await manager.runTickOnce(projectKey); await executionFinished;
    }
    const after = await local.gateway.cronList({ projectKey, includeHistory: true });
    assert.equal(after.tasks[0].revision, 1); assert.equal(after.tasks[0].message, 'revised future message');
    assert.deepEqual(after.tasks[0].schedule, revisedSchedule); assert.equal(after.tasks[0].status, 'scheduled');
    assert.deepEqual(after.recentRuns, []);
    await bundle.stop(); await local.dispose();
    process.send!({ phase: 'done', after, submits, aborts, closes: closes - startupCloses, startupCloses });
  } finally { await bundle.stop(); await local.dispose(); process.disconnect!(); }
} else {
  test(revisionOnly
    ? 'W5 public Gateway revision alone fences an independently read native scheduler snapshot with unchanged schedule'
    : 'W5 public Gateway edit fences an independently read native scheduler snapshot before execution claim', async t => {
    assert.ok(process.env.W5_ARTIFACT_ROOT);
    const home = await mkdtemp(join(process.env.W5_ARTIFACT_ROOT, 'gateway-stale-snapshot-'));
    const projectKey = join(home, 'project'); await mkdir(projectKey);
    await mkdir(join(home, 'projects', 'original'), { recursive: true });
    await writeFile(join(home, 'projects', 'original', '.cwd'), projectKey);
    await writeFile(join(home, 'pilotdeck.yaml'), JSON.stringify({ schemaVersion: 1,
      agent: { model: 'test/test', interactionProfile: 'headless' }, modules: { skills: { enabled: false } },
      extension: { builtinPluginsEnabled: { funasr: false } },
      model: { providers: { test: { protocol: 'openai', url: 'http://127.0.0.1:1', apiKey: 'fixture', models: { test: {} } } } } }));
    const initial = createCronManager({ pilotHome: home, config: defaultCronConfig(), uuid: () => 'original',
      now: () => new Date('2026-10-25T00:00:00Z'), logger: { info() {}, warn() {} } });
    try { await initial.createTask({ projectKey, message: 'superseded original message', schedule: originalSchedule }); }
    finally { await initial.stop(); }
    const store = new CronTaskStore(resolveCronPaths({ pilotHome: home, projectKey }));
    function launch(worker: string) {
      const env: NodeJS.ProcessEnv = { ...process.env, W5_GATEWAY_STALE_MODE: worker, W5_GATEWAY_STALE_HOME: home, TSX_DISABLE_CACHE: '1' };
      delete env.NODE_TEST_CONTEXT; delete env.NODE_OPTIONS;
      const child = fork(fileURLToPath(import.meta.url), [], { execArgv: ['--import', 'tsx'], env, stdio: ['ignore', 'pipe', 'pipe', 'ipc'] });
      const messages: any[] = []; let output = '';
      child.stdout!.on('data', data => { output += data; }); child.stderr!.on('data', data => { output += data; });
      child.on('message', message => messages.push(message)); const exited = once(child, 'exit');
      return { child, messages, async phase(name: string) {
        for (let i = 0; i < 1000; i++) {
          const found = messages.find(message => message.phase === name); if (found) return found;
          if (child.exitCode !== null || child.signalCode !== null) throw new Error('Worker exited: ' + output);
          await delay(10);
        }
        throw new Error('Worker phase timeout: ' + name + '\n' + output);
      }, async finish() { assert.deepEqual(await exited, [0, null], output); }, async cleanup() {
        if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL');
        await exited; await writeFile(join(home, worker + '.log'), output);
      } };
    }
    const scheduler = launch('scheduler'), editor = launch('editor');
    try {
      const ready = await Promise.all([scheduler.phase('ready'), editor.phase('ready')]);
      assert.notEqual(ready[0].pid, ready[1].pid);
      scheduler.child.send('go'); const snapshot = await scheduler.phase('snapshot');
      assert.equal(snapshot.task.revision, 0); assert.equal(snapshot.task.message, 'superseded original message');
      editor.child.send('go'); const edited = await editor.phase('done'); await editor.finish();
      assert.equal((await store.getTask('original'))?.revision, 1);
      if (revisionOnly) {
        const committed = edited.after.tasks[0];
        assert.equal(committed.status, snapshot.task.status);
        assert.equal(committed.nextRunAt, snapshot.task.nextRunAt);
        assert.equal(committed.lastRunId, snapshot.task.lastRunId);
        assert.deepEqual(committed.schedule, snapshot.task.schedule);
        assert.notEqual(committed.revision, snapshot.task.revision);
      }
      assert.equal(scheduler.messages.some(value => value.phase === 'done'), false);
      scheduler.child.send('release-snapshot'); const stale = await scheduler.phase('done'); await scheduler.finish();
      for (const value of [edited, stale]) { assert.equal(value.submits, 0); assert.equal(value.aborts, 0); }
      const cold = await store.getTask('original');
      assert.equal(cold?.revision, 1); assert.equal(cold?.message, 'revised future message');
      assert.equal(cold?.nextRunAt, new Date(revisedSchedule.runAt).toISOString()); assert.equal(cold?.lastRunId, undefined);
      assert.deepEqual(await store.listRuns(), []);
      t.diagnostic(JSON.stringify({ pids: ready.map(value => value.pid), snapshotRevision: 0, committedRevision: 1,
        staleUpdate: 'conflict', nativeExecutionLockEntered: true, submits: 0, coldRuns: 0, workersExited: 2,
        revisionOnly, unchangedSchedule: revisionOnly, unchangedSnapshotFenceFieldsExceptRevision: revisionOnly }));
    } finally { await scheduler.cleanup(); await editor.cleanup(); }
  });
}
