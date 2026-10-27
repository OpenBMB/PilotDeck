import assert from 'node:assert/strict';
import { fork } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
import test from 'node:test';
import { CronFire } from '../../dist/src/cron/runtime/CronFire.js';
import { CronRuntime } from '../../dist/src/cron/runtime/CronRuntime.js';
import { defaultCronConfig } from '../../dist/src/cron/config/parseCronConfig.js';
import { CronTaskStore } from '../../dist/src/cron/storage/CronTaskStore.js';
import { resolveCronPaths, cronRunEventsPath } from '../../dist/src/cron/storage/CronPaths.js';

const now = new Date('2026-10-27T00:00:00Z');
const mode = process.env.W5_RESIDUAL_MODE;
const open = home => new CronTaskStore(resolveCronPaths({ pilotHome: home, projectKey: join(home, 'project') }));
const deferred = () => {
  let resolve;
  const promise = new Promise(done => { resolve = done; });
  return { promise, resolve };
};
function fireFor(store, gateway) {
  const active = new Map();
  return new CronFire({ store, gateway, now: () => now, defaultTimezone: 'UTC', runTimeoutMs: 30000,
    logger: { info() {}, warn() {} }, registerActiveRun: run => active.set(run.runId, run),
    unregisterActiveRun: id => { const run = active.get(id); active.delete(id); return run; },
    getActiveRun: id => active.get(id), releaseTaskSession: async () => {} });
}
async function recover(home) {
  let effects = 0;
  const runtime = new CronRuntime({ config: defaultCronConfig(), pilotHome: home, projectKey: join(home, 'project'),
    now: () => now, skipToolCreation: true, logger: { info() {}, warn() {} } });
  runtime.bindAgentGateway({ async *submitTurn() { effects++; assert.fail('Recovery replayed effect'); },
    async abortTurn() { assert.fail('Recovery aborted an unowned turn'); }, async closeSession() {} });
  try { await runtime.start(); await runtime.runTickOnce(); } finally { await runtime.stop(); }
  return effects;
}
if (mode) {
  const home = process.env.W5_RESIDUAL_HOME, store = open(home);
  const go = once(process, 'message');
  process.send({ phase: 'ready' });
  await go;
  if (mode === 'recover') {
    process.send({ phase: 'done', effects: await recover(home) });
  } else {
    const snapshot = await store.getTask('original');
    if (mode === 'terminal-ack-loss') {
      const append = store.appendRun.bind(store);
      store.appendRun = async record => {
        await append(record);
        const release = once(process, 'message');
        process.send({ phase: 'terminal-written' });
        await release;
      };
    }
    const fire = fireFor(store, { async *submitTurn() {
      const release = once(process, 'message');
      process.send({ phase: 'submitted' });
      await release;
      yield { type: 'turn_completed', usage: {}, resultType: 'success', finishReason: 'completed' };
    } });
    await fire.runTask(snapshot, 'original-run');
    process.send({ phase: 'done' });
  }
  process.disconnect();
} else {
  assert.ok(process.env.W5_ARTIFACT_ROOT);
  async function setup() {
    const home = await mkdtemp(join(process.env.W5_ARTIFACT_ROOT, 'cron-finite-'));
    const store = open(home), projectKey = join(home, 'project');
    await store.putTask({ schemaVersion: 1, taskId: 'original', message: 'original', projectKey,
      schedule: { type: 'once', runAt: '2026-10-26T00:00:00Z' }, status: 'scheduled',
      sessionKey: 'cron:original', channelKey: 'cron', revision: 0, timezone: 'UTC',
      nextRunAt: '2026-10-26T00:00:00Z', createdAt: now.toISOString(), updatedAt: now.toISOString() });
    return { home, store, paths: resolveCronPaths({ pilotHome: home, projectKey }) };
  }
  function launch(home, workerMode) {
    const env = { ...process.env, W5_RESIDUAL_MODE: workerMode, W5_RESIDUAL_HOME: home };
    delete env.NODE_TEST_CONTEXT;
    const child = fork(fileURLToPath(import.meta.url), [], { env, execArgv: [], stdio: ['ignore', 'pipe', 'pipe', 'ipc'] });
    const messages = [], exit = once(child, 'exit');
    let output = '';
    child.on('message', message => messages.push(message));
    child.stdout.on('data', data => { output += data; });
    child.stderr.on('data', data => { output += data; });
    return { child, exit,
      async phase(wanted) {
        for (let attempt = 0; attempt < 1500; attempt++) {
          const result = messages.find(message => message.phase === wanted);
          if (result) return result;
          if (child.exitCode !== null || child.signalCode !== null) throw new Error(`Before ${wanted}: ${output}`);
          await delay(10);
        }
        throw new Error(`Timeout ${wanted}: ${output}`);
      },
      async finish() { assert.deepEqual(await exit, [0, null], output); },
      async cleanup() { if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL'); await exit; } };
  }
  for (const crash of ['before-terminal', 'terminal-ack-loss']) {
    test(`W5 compiled Cron live owner then ${crash} death admits two cold recovery processes without replay`, async () => {
      const { home, store, paths } = await setup();
      const owner = launch(home, crash), workers = [];
      try {
        await owner.phase('ready'); owner.child.send('go'); await owner.phase('submitted');
        assert.equal((await store.getTask('original')).status, 'running');
        assert.equal(await recover(home), 0);
        assert.equal((await store.getTask('original')).status, 'running', 'live owner was reclaimed');
        assert.equal((await store.listRuns()).length, 0);
        let history;
        if (crash === 'terminal-ack-loss') {
          owner.child.send('release'); await owner.phase('terminal-written');
          history = await readFile(paths.runHistoryFile);
          assert.equal((await store.listRuns())[0].outcome, 'completed');
        }
        owner.child.kill('SIGKILL'); assert.deepEqual(await owner.exit, [null, 'SIGKILL']);
        workers.push(launch(home, 'recover'), launch(home, 'recover'));
        await Promise.all(workers.map(worker => worker.phase('ready')));
        for (const worker of workers) worker.child.send('go');
        const results = await Promise.all(workers.map(worker => worker.phase('done')));
        assert.deepEqual(results.map(row => row.effects), [0, 0]);
        for (const worker of workers) await worker.finish();
        const cold = open(home), records = await cold.listRuns();
        assert.equal(records.length, 1); assert.equal(records[0].runId, 'original-run');
        if (crash === 'before-terminal') {
          assert.equal(records[0].outcome, 'result_unknown');
          assert.equal((await cold.getTask('original')).status, 'result_unknown');
        } else {
          assert.equal(records[0].outcome, 'completed');
          assert.equal(await cold.getTask('original'), undefined);
          assert.ok((await readFile(paths.runHistoryFile)).equals(history));
        }
        const before = await readFile(paths.tasksFile), beforeHistory = await readFile(paths.runHistoryFile);
        assert.equal(await recover(home), 0);
        assert.ok((await readFile(paths.tasksFile)).equals(before));
        assert.ok((await readFile(paths.runHistoryFile)).equals(beforeHistory));
        console.log(JSON.stringify({ crash, home, liveOwnerPreserved: true, coldProcesses: 2, terminalRows: 1, replay: 0 }));
      } finally { await owner.cleanup(); for (const worker of workers) await worker.cleanup(); }
    });
  }
  for (const timing of ['before-write', 'after-write']) {
    test(`W5 compiled Cron terminal ${timing} refusal preserves running until cold accounting recovery without resend`, async () => {
      const { home, store, paths } = await setup();
      const original = new Error(`selected terminal ${timing}`), append = store.appendRun.bind(store);
      let attempts = 0, sends = 0, deliveries = 0;
      store.appendRun = async record => {
        attempts++;
        if (timing === 'after-write') await append(record);
        throw original;
      };
      const active = new Map();
      const fire = new CronFire({ store, now: () => now, defaultTimezone: 'UTC', runTimeoutMs: 30000,
        logger: { info() {}, warn() {} }, registerActiveRun: run => active.set(run.runId, run),
        unregisterActiveRun: id => { const run = active.get(id); active.delete(id); return run; },
        getActiveRun: id => active.get(id), releaseTaskSession: async () => {},
        onResultDelivery: async () => { deliveries++; },
        gateway: { async *submitTurn() {
          sends++; yield { type: 'turn_completed', usage: {}, resultType: 'success', finishReason: 'completed' };
        } } });
      await assert.rejects(fire.runTask(await store.getTask('original'), 'original-run'), error => error === original);
      assert.equal(sends, 1); assert.equal(attempts, 1); assert.equal(deliveries, 0); assert.equal(active.size, 0);
      assert.equal((await store.getTask('original')).status, 'running');
      assert.equal((await store.listRuns()).length, timing === 'after-write' ? 1 : 0);
      assert.equal(await recover(home), 0);
      const records = await open(home).listRuns(); assert.equal(records.length, 1);
      assert.equal(records[0].outcome, timing === 'after-write' ? 'completed' : 'result_unknown');
      assert.equal((await open(home).getTask('original'))?.status, timing === 'after-write' ? undefined : 'result_unknown');
      const history = await readFile(paths.runHistoryFile);
      assert.equal(await recover(home), 0); assert.ok((await readFile(paths.runHistoryFile)).equals(history));
    });
    test(`W5 compiled Cron event ${timing} refusal records unknown once and cold start never repeats effect`, async () => {
      const { home, store, paths } = await setup();
      const original = new Error(`selected append ${timing}`), append = store.appendRunEvent.bind(store);
      let attempts = 0, sends = 0, completed = 0;
      store.appendRunEvent = async (...args) => {
        attempts++;
        if (timing === 'after-write') await append(...args);
        throw original;
      };
      const fire = fireFor(store, { async *submitTurn() {
        sends++; yield { type: 'assistant_text_delta', text: 'effect committed remotely' };
        completed++; yield { type: 'turn_completed', usage: {}, resultType: 'success' };
      } });
      await fire.runTask(await store.getTask('original'), 'original-run');
      assert.equal(sends, 1); assert.equal(attempts, 1); assert.equal(completed, 0);
      const records = await store.listRuns();
      assert.equal(records.length, 1); assert.equal(records[0].outcome, 'result_unknown');
      assert.equal(records[0].error.message, original.message);
      assert.equal((await store.getTask('original')).status, 'result_unknown');
      if (timing === 'after-write') assert.equal((await readFile(cronRunEventsPath(paths, 'original-run'), 'utf8')).trim().split('\n').length, 1);
      else await assert.rejects(readFile(cronRunEventsPath(paths, 'original-run')), { code: 'ENOENT' });
      assert.equal(await recover(home), 0);
      assert.equal((await open(home).listRuns()).length, 1);
    });
  }
}
