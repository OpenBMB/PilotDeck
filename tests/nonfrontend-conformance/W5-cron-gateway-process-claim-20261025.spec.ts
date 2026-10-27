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

const schedule = { type: 'once' as const, runAt: '2099-01-01T00:00:00Z' };
const mode = process.env.W5_GATEWAY_CLAIM_MODE;
if (mode) {
  const home = process.env.W5_GATEWAY_CLAIM_HOME!, projectKey = join(home, 'project');
  let clock = new Date('2026-10-25T00:00:00Z'), armed = false, created = 0, submits = 0, aborts = 0, closes = 0;
  let manager!: CronManager, skipped!: () => void, closed!: () => void, finished!: () => void;
  const lockSkipped = new Promise<void>(resolve => { skipped = resolve; });
  const sessionClosed = new Promise<void>(resolve => { closed = resolve; });
  const executionFinished = new Promise<void>(resolve => { finished = resolve; });
  const native = createNativeCronProjectStorageProvider();
  const bundle = new ProjectAutomationBundle({ pilotHome: home, config: { cron: defaultCronConfig() },
    cronLogger: { info() {}, warn() {} },
    createCronManager: options => (manager = createCronManager({ ...options, now: () => clock,
      uuid: () => 'run-' + mode })),
    cronStorageProvider: { ...native, create(input) {
      created++;
      const storage = native.create(input), list = storage.taskStore.listTasks.bind(storage.taskStore);
      storage.taskStore.listTasks = async () => {
        const tasks = await list();
        if (armed) {
          armed = false;
          const release = once(process, 'message');
          process.send!({ phase: 'snapshot', task: tasks[0] }); await release;
        }
        return tasks;
      };
      const lock = storage.taskStore.withTaskExecutionLock!.bind(storage.taskStore);
      storage.taskStore.withTaskExecutionLock = async (taskId, operation) => {
        let entered = false;
        const result = await lock(taskId, async () => { entered = true; return operation(); });
        if (!entered) skipped();
        else if (clock.getUTCFullYear() === 2100) finished();
        return result;
      };
      return storage;
    } } });
  const local = createLocalGateway({ projectRoot: projectKey, fallbackProjectRoot: projectKey, pilotHome: home,
    ...bundle.getInitialGatewayOptions(), permissionMode: 'bypassPermissions',
    env: { ...process.env, PILOT_HOME: home, PILOTDECK_CONFIG_PATH: join(home, 'pilotdeck.yaml'), PILOTDECK_TELEMETRY_ENABLED: '0' },
    sessionTitleProviderFactory: () => ({ providerId: 'local', async generate() { return null; } }) });
  bundle.attach({ updateSubsystems: local.updateSubsystems, agentGateway: {
    async *submitTurn(input) {
      submits++;
      const complete = once(process, 'message'); process.send!({ phase: 'submitted', input }); await complete;
      yield { type: 'turn_completed', usage: {}, resultType: 'success', finishReason: 'completed' };
    },
    async abortTurn() { aborts++; },
    async closeSession() { closes++; closed(); },
  } });
  try {
    await local.ready; await bundle.start();
    const before = await local.gateway.cronList({ projectKey, includeHistory: true });
    assert.equal(before.tasks[0].revision, 0); assert.equal(before.tasks[0].status, 'scheduled');
    const startupCloses = closes;
    const go = once(process, 'message'); process.send!({ phase: 'ready', pid: process.pid }); await go;
    clock = new Date('2100-01-01T00:00:00Z'); armed = true;
    await manager.runTickOnce(projectKey);
    if (mode === 'loser') {
      await lockSkipped;
      const during = await local.gateway.cronList({ projectKey, includeHistory: true });
      assert.equal(during.tasks[0].status, 'running'); assert.equal(during.tasks[0].lastRunId, 'run-winner');
      assert.deepEqual(during.recentRuns, []);
      await bundle.stop(); await local.dispose();
      process.send!({ phase: 'done', during, submits, aborts, closes: closes - startupCloses, startupCloses, created });
    } else {
      await sessionClosed;
      await executionFinished;
      const after = await local.gateway.cronList({ projectKey, includeHistory: true });
      assert.deepEqual(after.tasks, []); assert.equal(after.recentRuns?.length, 1);
      await bundle.stop(); await local.dispose();
      process.send!({ phase: 'done', after, submits, aborts, closes: closes - startupCloses, startupCloses, created });
    }
  } finally { await bundle.stop(); await local.dispose(); process.disconnect!(); }
} else {
  test('W5 two local Gateway schedulers claim one native snapshot and loser shutdown preserves live owner', async t => {
    assert.ok(process.env.W5_ARTIFACT_ROOT);
    const home = await mkdtemp(join(process.env.W5_ARTIFACT_ROOT, 'gateway-process-claim-'));
    const projectKey = join(home, 'project'); await mkdir(projectKey);
    await mkdir(join(home, 'projects', 'original'), { recursive: true });
    await writeFile(join(home, 'projects', 'original', '.cwd'), projectKey);
    await writeFile(join(home, 'pilotdeck.yaml'), JSON.stringify({ schemaVersion: 1,
      agent: { model: 'test/test', interactionProfile: 'headless' }, modules: { skills: { enabled: false } },
      extension: { builtinPluginsEnabled: { funasr: false } },
      model: { providers: { test: { protocol: 'openai', url: 'http://127.0.0.1:1', apiKey: 'fixture', models: { test: {} } } } } }));
    const initial = createCronManager({ pilotHome: home, config: defaultCronConfig(), uuid: () => 'original',
      now: () => new Date('2026-10-25T00:00:00Z'), logger: { info() {}, warn() {} } });
    try { await initial.createTask({ projectKey, message: 'one original turn', schedule }); }
    finally { await initial.stop(); }
    const store = new CronTaskStore(resolveCronPaths({ pilotHome: home, projectKey }));
    function launch(worker: string) {
      const env: NodeJS.ProcessEnv = { ...process.env, W5_GATEWAY_CLAIM_MODE: worker, W5_GATEWAY_CLAIM_HOME: home, TSX_DISABLE_CACHE: '1' };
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
    const winner = launch('winner'), loser = launch('loser');
    try {
      const ready = await Promise.all([winner.phase('ready'), loser.phase('ready')]);
      assert.notEqual(ready[0].pid, ready[1].pid);
      winner.child.send('go'); loser.child.send('go');
      const snapshots = await Promise.all([winner.phase('snapshot'), loser.phase('snapshot')]);
      assert.deepEqual(snapshots[0].task, snapshots[1].task); assert.equal(snapshots[0].task.revision, 0);
      winner.child.send('release-snapshot');
      const submitted = await winner.phase('submitted'); assert.equal(submitted.input.runId, 'run-winner');
      loser.child.send('release-snapshot'); const lost = await loser.phase('done'); await loser.finish();
      assert.equal(lost.submits, 0); assert.equal(lost.aborts, 0); assert.equal(lost.closes, 0); assert.equal(lost.created, 1);
      assert.equal(winner.messages.some(message => message.phase === 'done'), false);
      assert.equal((await store.getTask('original'))?.status, 'running'); assert.deepEqual(await store.listRuns(), []);
      winner.child.send('complete'); const won = await winner.phase('done'); await winner.finish();
      assert.equal(won.submits, 1); assert.equal(won.aborts, 0); assert.equal(won.closes, 1); assert.equal(won.created, 1);
      assert.equal(await store.getTask('original'), undefined);
      const runs = await store.listRuns(); assert.equal(runs.length, 1); assert.equal(runs[0].runId, 'run-winner');
      assert.equal(runs[0].outcome, 'completed');
      t.diagnostic(JSON.stringify({ pids: ready.map(value => value.pid), sameSnapshot: true, submits: [won.submits, lost.submits],
        loserShutdown: { aborts: lost.aborts, closes: lost.closes }, coldRuns: 1, coldOutcome: runs[0].outcome, workersExited: 2 }));
    } finally { await winner.cleanup(); await loser.cleanup(); }
  });
}
