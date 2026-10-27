import assert from 'node:assert/strict';
import { fork } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
import test from 'node:test';
import { createCronRuntime } from '../../src/cron/runtime/CronRuntime.js';
import { defaultCronConfig } from '../../src/cron/config/parseCronConfig.js';
import { CronTaskStore } from '../../src/cron/storage/CronTaskStore.js';
import { resolveCronPaths } from '../../src/cron/storage/CronPaths.js';

const schedule = { type: 'once' as const, runAt: '2099-01-01T00:00:00Z' };
const workerMode = process.env.W5_LIVE_MODE;
if (workerMode) {
  const home = process.env.W5_LIVE_HOME!, projectKey = join(home, 'project');
  const store = new CronTaskStore(resolveCronPaths({ pilotHome: home, projectKey }));
  const runtime = createCronRuntime({ pilotHome: home, projectKey, config: defaultCronConfig(), store,
    uuid: () => `run-${process.pid}`, skipToolCreation: true });
  runtime.bindAgentGateway({
    async *submitTurn() {
      const release = once(process, 'message');
      process.send!({ phase: 'submitted', pid: process.pid });
      await release;
      yield { type: 'turn_completed', usage: {}, finishReason: 'completed' };
    },
    async abortTurn() { return { aborted: true }; },
    async closeSession(input: unknown) { process.send!({ phase: 'closed', input }); },
  } as never);
  const go = once(process, 'message');
  process.send!({ phase: 'ready', pid: process.pid });
  await go;
  if (workerMode === 'owner') {
    await runtime.start();
    await store.updateTask('original', task => ({ ...task, nextRunAt: '2020-01-01T00:00:00Z' }));
    await runtime.runTickOnce();
    while (runtime.getActiveRunCount() > 0 || await store.getTask('original')) await delay(10);
  } else {
    if (workerMode === 'migration') {
      const list = store.listTasks.bind(store);
      let first = true;
      store.listTasks = async () => {
        const tasks = await list();
        if (first) {
          first = false;
          const release = once(process, 'message');
          process.send!({ phase: 'snapshot' });
          await release;
        }
        return tasks;
      };
    }
    await runtime.start();
  }
  const stop = once(process, 'message');
  process.send!({ phase: 'done' });
  await stop;
  await runtime.stop();
  process.disconnect!();
} else {
  const root = process.env.W5_ARTIFACT_ROOT;
  assert.ok(root);
  async function setup(legacy = false) {
    const home = await mkdtemp(join(root!, 'live-owner-')), projectKey = join(home, 'project');
    const runtime = createCronRuntime({ pilotHome: home, projectKey, config: defaultCronConfig(),
      uuid: () => 'original', skipToolCreation: true });
    await runtime.createTask({ message: 'before', schedule }); await runtime.stop();
    const paths = resolveCronPaths({ pilotHome: home, projectKey }), store = new CronTaskStore(paths);
    if (legacy) await store.updateTask('original', task => ({ ...task, sessionKey: 'legacy-session', channelKey: 'legacy' }));
    return { home, paths, store };
  }
  function launch(home: string, mode: string, candidate = process.cwd()) {
    const env: NodeJS.ProcessEnv = { ...process.env, W5_LIVE_MODE: mode, W5_LIVE_HOME: home, TSX_DISABLE_CACHE: '1' };
    delete env.NODE_TEST_CONTEXT;
    const child = fork(join(candidate, 'tests/nonfrontend-conformance/W5-cron-live-owner.spec.ts'), [], {
      cwd: candidate, execArgv: ['--import', 'tsx'], stdio: ['ignore', 'pipe', 'pipe', 'ipc'], env });
    const messages: any[] = []; let output = '';
    child.on('message', message => messages.push(message));
    child.stdout!.on('data', data => { output += data; }); child.stderr!.on('data', data => { output += data; });
    const exited = once(child, 'exit');
    return { child, messages, exited,
      async phase(phase: string) {
        for (let count = 0; count < 1500; count++) {
          const found = messages.find(message => message.phase === phase);
          if (found) return found;
          assert.equal(child.exitCode, null, output); assert.equal(child.signalCode, null, output);
          await delay(10);
        }
        throw new Error(`Timed out at ${phase}: ${output}`);
      },
      async stop() { child.send('stop'); const [code, signal] = await exited; assert.equal(code, 0, output); assert.equal(signal, null); },
      async cleanup() { if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL'); await exited; },
    };
  }

  test('W5 new runtime startup preserves another process live run and does not close its session', async t => {
    const { home, store, paths } = await setup();
    const owner = launch(home, 'owner');
    let newcomer: ReturnType<typeof launch> | undefined;
    try {
      const first = await owner.phase('ready'); owner.child.send('go'); await owner.phase('submitted');
      const before = await readFile(paths.tasksFile, 'utf8');
      newcomer = launch(home, 'startup');
      const second = await newcomer.phase('ready'); assert.notEqual(first.pid, second.pid);
      newcomer.child.send('go'); await newcomer.phase('done');
      assert.equal(await readFile(paths.tasksFile, 'utf8'), before);
      assert.equal((await store.getTask('original'))?.status, 'running');
      assert.equal((await store.listRuns()).length, 0);
      assert.equal(newcomer.messages.filter(message => message.phase === 'closed').length, 0);
      await newcomer.stop();
      assert.equal(newcomer.messages.filter(message => message.phase === 'closed').length, 0);
      assert.equal((await store.getTask('original'))?.status, 'running');
      owner.child.send('complete'); await owner.phase('done');
      assert.equal(await store.getTask('original'), undefined);
      assert.equal((await store.listRuns()).length, 1);
      assert.equal((await store.listRuns())[0].outcome, 'completed');
      await owner.stop();
      t.diagnostic(JSON.stringify({ ownerPid: first.pid, startupPid: second.pid, activeRunPreserved: true }));
    } finally { await owner.cleanup(); await newcomer?.cleanup(); }
  });

  test('W5 startup after SIGKILL recovers the abandoned run once across two processes', async () => {
    const { home, store } = await setup();
    const owner = launch(home, 'owner'), a = launch(home, 'startup'), b = launch(home, 'startup');
    try {
      await owner.phase('ready'); owner.child.send('go'); await owner.phase('submitted');
      owner.child.kill('SIGKILL'); assert.deepEqual(await owner.exited, [null, 'SIGKILL']);
      await a.phase('ready'); await b.phase('ready'); a.child.send('go'); b.child.send('go');
      await a.phase('done'); await b.phase('done');
      assert.equal((await store.getTask('original'))?.status, 'result_unknown');
      assert.equal((await store.listRuns()).length, 1);
      assert.equal((await store.listRuns())[0].error?.code, 'cron_run_interrupted');
      await a.stop(); await b.stop();
    } finally { await owner.cleanup(); await a.cleanup(); await b.cleanup(); }
  });

  test('W5 legacy-session migration preserves a concurrent revision and never resurrects a deleted task', async () => {
    for (const deleted of [false, true]) {
      const { home, store } = await setup(true);
      const migration = launch(home, 'migration');
      try {
        await migration.phase('ready'); migration.child.send('go'); await migration.phase('snapshot');
        if (deleted) await store.deleteTask('original');
        else await store.updateTask('original', task => ({ ...task, message: 'concurrent-edit', revision: 1 }));
        migration.child.send('release'); await migration.phase('done');
        const task = await store.getTask('original');
        if (deleted) assert.equal(task, undefined);
        else { assert.equal(task?.message, 'concurrent-edit'); assert.equal(task?.revision, 2); assert.equal(task?.channelKey, 'cron'); }
        await migration.stop();
      } finally { await migration.cleanup(); }
    }
  });
}
