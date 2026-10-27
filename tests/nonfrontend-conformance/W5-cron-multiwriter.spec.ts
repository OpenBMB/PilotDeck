import assert from 'node:assert/strict';
import { fork } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, readFile, unlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
import test from 'node:test';
import { createCronRuntime } from '../../src/cron/runtime/CronRuntime.js';
import { CronFire } from '../../src/cron/runtime/CronFire.js';
import { defaultCronConfig } from '../../src/cron/config/parseCronConfig.js';
import { CronTaskStore } from '../../src/cron/storage/CronTaskStore.js';
import { cronRunEventsPath, resolveCronPaths } from '../../src/cron/storage/CronPaths.js';
import { migrateCronStores } from '../../src/cron/storage/CronStoreMigration.js';
import { withCronStoreLock } from '../../src/cron/storage/CronStoreLock.js';

const schedule = { type: 'once' as const, runAt: '2099-01-01T00:00:00Z' };
const mode = process.env.W5_MULTI_MODE;
if (mode) {
  const home = process.env.W5_MULTI_HOME!, projectKey = join(home, 'project');
  const paths = resolveCronPaths({ pilotHome: home, projectKey });
  const store = new CronTaskStore(paths);
  const snapshot = await store.getTask('original');
  const go = once(process, 'message');
  process.send!({ phase: 'ready', pid: process.pid });
  await go;
  if (mode === 'cas' || mode === 'hold') {
    if (mode === 'hold') {
      const internal = store as unknown as { writeTaskFile(file: unknown): Promise<void> };
      const write = internal.writeTaskFile.bind(internal);
      internal.writeTaskFile = async file => {
        const release = once(process, 'message');
        process.send!({ phase: 'held', pid: process.pid });
        await release;
        await write(file);
      };
    }
    const runtime = createCronRuntime({ pilotHome: home, projectKey, config: defaultCronConfig(), store, skipToolCreation: true });
    const result = await runtime.updateTask({ projectKey, taskId: 'original', expectedRevision: 0,
      message: mode, schedule });
    await runtime.stop();
    process.send!({ phase: 'done', result });
  } else if (mode === 'migration') {
    process.send!({ phase: 'started' });
    await migrateCronStores({ pilotHome: home });
    process.send!({ phase: 'done' });
  } else if (mode === 'mixed') {
    const name = process.env.W5_MULTI_NAME!;
    for (let index = 0; index < 6; index++) {
      const id = `${name}-${index}`, task = { ...snapshot!, taskId: id };
      await store.putTask(task);
      assert.equal(await store.replaceTask({ ...task, message: name }), true);
      await store.updateTask('original', task => ({ ...task, revision: task.revision! + 1 }));
      if (index % 2 === 0) assert.equal(await store.deleteTask(id), true);
      await store.appendRun({ schemaVersion: 1, runId: id, taskId: id, sessionKey: id, startedAt: new Date().toISOString() });
      await store.appendRunEvent('shared', { type: 'assistant_text_delta', text: `${id}:${'x'.repeat(80_000)}` });
    }
    process.send!({ phase: 'done' });
  } else if (mode === 'fire') {
    let submitted = 0;
    const fire = new CronFire({ store, now: () => new Date('2026-01-01T00:00:00Z'), defaultTimezone: 'UTC',
      runTimeoutMs: 30_000, registerActiveRun() {}, unregisterActiveRun: () => undefined,
      getActiveRun: () => undefined, releaseTaskSession: async () => {},
      gateway: { submitTurn: async function* () {
        submitted++;
        const release = once(process, 'message');
        process.send!({ phase: 'submitted' });
        await release;
        yield { type: 'turn_completed', usage: {}, finishReason: 'completed' };
      } } as never });
    await fire.runTask(snapshot!, `run-${process.pid}`);
    process.send!({ phase: 'done', submitted });
  }
  process.disconnect!();
} else {
  const root = process.env.W5_ARTIFACT_ROOT;
  assert.ok(root, 'W5_ARTIFACT_ROOT must point to isolated test storage');

  async function setup() {
    const home = await mkdtemp(join(root!, 'multiwriter-')), projectKey = join(home, 'project');
    const runtime = createCronRuntime({ pilotHome: home, projectKey, config: defaultCronConfig(),
      uuid: () => 'original', skipToolCreation: true });
    await runtime.createTask({ message: 'before', schedule });
    await runtime.stop();
    const paths = resolveCronPaths({ pilotHome: home, projectKey });
    return { home, projectKey, paths, store: new CronTaskStore(paths) };
  }

  function launch(home: string, workerMode: string, name = '') {
    const env: NodeJS.ProcessEnv = { ...process.env, W5_MULTI_HOME: home, W5_MULTI_MODE: workerMode,
      W5_MULTI_NAME: name, TSX_DISABLE_CACHE: '1' };
    delete env.NODE_TEST_CONTEXT;
    const child = fork(fileURLToPath(import.meta.url), [], { execArgv: ['--import', 'tsx'],
      stdio: ['ignore', 'pipe', 'pipe', 'ipc'], env });
    const messages: any[] = [];
    let output = '';
    child.stdout!.on('data', data => { output += data; });
    child.stderr!.on('data', data => { output += data; });
    child.on('message', message => messages.push(message));
    const exit = once(child, 'exit');
    async function phase(wanted: string) {
      for (let attempt = 0; attempt < 1500; attempt++) {
        const found = messages.find(message => message.phase === wanted);
        if (found) return found;
        if (child.exitCode !== null || child.signalCode !== null) throw new Error(`Worker exited before ${wanted}: ${output}`);
        await delay(10);
      }
      throw new Error(`Worker timed out at ${wanted}: ${output}`);
    }
    return { child, messages, exit, phase,
      async finish() { const [code, signal] = await exit; assert.equal(code, 0, output); assert.equal(signal, null); },
      async cleanup() { if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL'); await exit; } };
  }

  test('W5 real processes serialize revision checks and preserve a live owner', async t => {
    const { home, paths, store, projectKey } = await setup();
    const one = launch(home, 'hold'), two = launch(home, 'cas');
    try {
      const ready = await Promise.all([one.phase('ready'), two.phase('ready')]);
      assert.notEqual(ready[0].pid, ready[1].pid);
      one.child.send('go'); await one.phase('held');
      two.child.send('go');
      await assert.rejects(withCronStoreLock(paths.rootDir, async () => assert.fail('live lock stolen'), 100), /Timed out waiting/);
      assert.equal(two.messages.some(message => message.phase === 'done'), false);
      assert.equal((await store.getTask('original'))?.revision, 0);
      one.child.send('release');
      assert.equal((await one.phase('done')).result.updated, true);
      assert.deepEqual((await two.phase('done')).result, { updated: false, reason: 'conflict' });
      await one.finish(); await two.finish();
      const runtime = createCronRuntime({ pilotHome: home, projectKey, config: defaultCronConfig(), store, skipToolCreation: true });
      const result = await runtime.updateTask({ projectKey, taskId: 'original', expectedRevision: 1, message: 'next', schedule });
      await runtime.stop();
      assert.equal(result.updated, true);
      assert.equal((await store.getTask('original'))?.revision, 2);
      t.diagnostic(JSON.stringify({ pids: ready.map(value => value.pid), loser: 'conflict', finalRevision: 2 }));
    } finally { await one.cleanup(); await two.cleanup(); }
  });

  test('W5 killed owner, throwing callback and failed write release the store lock', async () => {
    const { home, store, paths } = await setup();
    const one = launch(home, 'hold'), two = launch(home, 'cas');
    try {
      await one.phase('ready'); await two.phase('ready');
      one.child.send('go'); await one.phase('held'); two.child.send('go');
      one.child.kill('SIGKILL');
      assert.deepEqual(await one.exit, [null, 'SIGKILL']);
      assert.equal((await two.phase('done')).result.updated, true); await two.finish();
      await assert.rejects(store.updateTask('original', () => { throw new Error('callback failed'); }), /callback failed/);
      const original = await readFile(paths.tasksFile, 'utf8');
      await writeFile(paths.tasksFile, 'invalid');
      await assert.rejects(store.deleteTask('original'), /JSON/);
      await writeFile(paths.tasksFile, original);
      const internal = store as unknown as { writeTaskFile(file: unknown): Promise<void> };
      const write = internal.writeTaskFile;
      internal.writeTaskFile = async () => { throw new Error('write failed'); };
      await assert.rejects(store.deleteTask('original'), /write failed/);
      internal.writeTaskFile = write;
      assert.equal(await new CronTaskStore(paths).deleteTask('original'), true);
    } finally { await one.cleanup(); await two.cleanup(); }
  });

  test('W5 independent mixed writers retain all task mutations and complete JSONL records', async () => {
    const { home, store, paths } = await setup();
    // No owner exists here; exercise simultaneous first creation of the lock database.
    await unlink(join(paths.rootDir, '.store-write-lock.sqlite'));
    const workers = ['a', 'b', 'c'].map(name => launch(home, 'mixed', name));
    try {
      await Promise.all(workers.map(worker => worker.phase('ready')));
      workers.forEach(worker => worker.child.send('go'));
      await Promise.all(workers.map(worker => worker.phase('done')));
      for (const worker of workers) await worker.finish();
      assert.equal((await store.getTask('original'))?.revision, 18);
      const tasks = await store.listTasks();
      assert.deepEqual(tasks.map(task => task.taskId).sort(), ['original', ...['a','b','c'].flatMap(name => [1,3,5].map(index => `${name}-${index}`))].sort());
      for (const task of tasks.filter(task => task.taskId !== 'original')) assert.equal(task.message, task.taskId[0]);
      assert.equal((await store.listRuns(100)).length, 18);
      const events = (await readFile(cronRunEventsPath(paths, 'shared'), 'utf8')).trimEnd().split('\n').map(line => JSON.parse(line));
      assert.equal(events.length, 18);
      assert.equal(new Set(events.map(event => event.event.text.split(':')[0])).size, 18);
      for (const event of events) assert.equal(event.event.text.split(':')[1].length, 80_000);
    } finally { for (const worker of workers) await worker.cleanup(); }
  });

  test('W5 migration waits for a native writer and retains its committed task', async () => {
    const { home, store } = await setup();
    const one = launch(home, 'hold'), migration = launch(home, 'migration');
    try {
      await one.phase('ready'); await migration.phase('ready');
      one.child.send('go'); await one.phase('held');
      migration.child.send('go'); await migration.phase('started');
      await delay(150);
      assert.equal(migration.messages.some(message => message.phase === 'done'), false);
      one.child.send('release');
      await one.phase('done'); await migration.phase('done');
      await one.finish(); await migration.finish();
      assert.equal((await store.getTask('original'))?.message, 'hold');
      assert.equal((await store.getTask('original'))?.revision, 1);
    } finally { await one.cleanup(); await migration.cleanup(); }
  });

  test('W5 two native CronFire processes claim the same snapshot only once', async () => {
    const { home, store } = await setup();
    const one = launch(home, 'fire'), two = launch(home, 'fire');
    try {
      await one.phase('ready'); await two.phase('ready');
      one.child.send('go'); await one.phase('submitted');
      two.child.send('go');
      assert.equal((await two.phase('done')).submitted, 0); await two.finish();
      assert.equal((await store.getTask('original'))?.status, 'running');
      one.child.send('release');
      assert.equal((await one.phase('done')).submitted, 1); await one.finish();
      assert.equal(await store.getTask('original'), undefined);
      assert.equal((await store.listRuns()).length, 1);
    } finally { await one.cleanup(); await two.cleanup(); }
  });
}
