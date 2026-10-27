import assert from 'node:assert/strict';
import { fork } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp } from 'node:fs/promises';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { defaultCronConfig } from '../../src/cron/config/parseCronConfig.js';
import { createCronRuntime } from '../../src/cron/runtime/CronRuntime.js';
import { resolveCronPaths } from '../../src/cron/storage/CronPaths.js';
import { CronTaskStore } from '../../src/cron/storage/CronTaskStore.js';

const schedule = { type: 'once' as const, runAt: '2099-01-01T00:00:00Z' };
const mode = process.env.W5_REMOTE_CONTROLS_MODE;
if (mode) {
  const home = process.env.W5_REMOTE_CONTROLS_HOME!, projectKey = join(home, 'project');
  const store = new CronTaskStore(resolveCronPaths({ pilotHome: home, projectKey }));
  const runtime = createCronRuntime({ pilotHome: home, projectKey, store,
    config: defaultCronConfig(), uuid: () => `run-${process.pid}`, skipToolCreation: true });
  runtime.bindAgentGateway({
    async *submitTurn() {
      assert.equal(mode, 'owner');
      const release = once(process, 'message');
      process.send!({ phase: 'submitted', pid: process.pid });
      await release;
      yield { type: 'turn_completed', usage: {}, finishReason: 'completed' };
    },
    async abortTurn(input: unknown) { process.send!({ phase: 'abort', input }); return { aborted: true }; },
    async closeSession(input: unknown) { process.send!({ phase: 'close', input }); },
  } as never);
  const go = once(process, 'message');
  process.send!({ phase: 'ready', pid: process.pid });
  await go;
  await runtime.start();
  if (mode === 'owner') {
    await store.updateTask('original', task => ({ ...task, nextRunAt: '2020-01-01T00:00:00Z' }));
    await runtime.runTickOnce();
    while (!(await store.listRuns()).some(run => run.runId === `run-${process.pid}`)
      || runtime.getActiveRunCount()) await delay(10);
  } else {
    const before = await store.getTask('original');
    const update = await runtime.updateTask({ projectKey, taskId: 'original', expectedRevision: before!.revision!,
      message: 'remote edit', schedule });
    const stop = await runtime.stopTask({ taskId: 'original', runId: before!.lastRunId });
    const afterStop = await store.getTask('original');
    assert.deepEqual(afterStop, before);
    const deletion = await runtime.deleteTask({ projectKey, taskId: 'original', stopRunning: true });
    process.send!({ phase: 'results', before, update, stop, afterStop, deletion });
  }
  const stop = once(process, 'message');
  process.send!({ phase: 'done' });
  await stop;
  await runtime.stop();
  process.disconnect!();
} else {
  function launch(home: string, workerMode: string) {
    const env: NodeJS.ProcessEnv = { ...process.env, W5_REMOTE_CONTROLS_HOME: home,
      W5_REMOTE_CONTROLS_MODE: workerMode, TSX_DISABLE_CACHE: '1' };
    delete env.NODE_TEST_CONTEXT;
    const child = fork(fileURLToPath(import.meta.url), [], { execArgv: ['--import', 'tsx'], env,
      stdio: ['ignore', 'pipe', 'pipe', 'ipc'] });
    const messages: any[] = [];
    let output = '';
    child.on('message', message => messages.push(message));
    child.stdout!.on('data', data => { output += data; });
    child.stderr!.on('data', data => { output += data; });
    const exit = once(child, 'exit');
    return { child, messages,
      async phase(wanted: string) {
        for (let attempt = 0; attempt < 1500; attempt++) {
          const message = messages.find(value => value.phase === wanted);
          if (message) return message;
          assert.equal(child.exitCode, null, output); assert.equal(child.signalCode, null, output);
          await delay(10);
        }
        throw new Error(`Worker timed out at ${wanted}: ${output}`);
      },
      async stop() { child.send('stop'); assert.deepEqual(await exit, [0, null], output); },
      async cleanup() { if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL'); await exit; },
    };
  }

  test('W5 remote Cron controls characterize live-owner update refusal and local-only stop before shared deletion', async t => {
    assert.ok(process.env.W5_ARTIFACT_ROOT);
    const home = await mkdtemp(join(process.env.W5_ARTIFACT_ROOT, 'remote-controls-'));
    const projectKey = join(home, 'project');
    const setup = createCronRuntime({ pilotHome: home, projectKey, config: defaultCronConfig(),
      uuid: () => 'original', skipToolCreation: true });
    await setup.createTask({ message: 'original message', schedule }); await setup.stop();
    const store = new CronTaskStore(resolveCronPaths({ pilotHome: home, projectKey }));
    const owner = launch(home, 'owner'), controls = launch(home, 'controls');
    try {
      const one = await owner.phase('ready'), two = await controls.phase('ready');
      assert.notEqual(one.pid, two.pid);
      owner.child.send('go'); await owner.phase('submitted');
      const running = await store.getTask('original');
      assert.equal(running?.status, 'running');
      const originalCloses = owner.messages.filter(message => message.phase === 'close');
      assert.equal(originalCloses.length, 1);
      assert.equal(originalCloses[0].input.reason, 'cron/unattended-policy-refresh');
      controls.child.send('go');
      const result = await controls.phase('results'); await controls.phase('done');
      assert.deepEqual(result.before, JSON.parse(JSON.stringify(running)));
      assert.deepEqual(result.update, { updated: false, reason: 'running' });
      assert.deepEqual(result.stop, { stopped: false, taskId: 'original', runId: running!.lastRunId });
      assert.deepEqual(result.afterStop, result.before);
      assert.deepEqual(result.deletion, { deleted: true });
      assert.equal(await store.getTask('original'), undefined);
      assert.equal((await store.listRuns()).length, 0);
      assert.equal(owner.messages.some(message => ['done', 'abort'].includes(message.phase)), false);
      assert.deepEqual(owner.messages.filter(message => message.phase === 'close'), originalCloses);
      assert.equal(controls.messages.filter(message => message.phase === 'close').length, 1);
      assert.equal(controls.messages.some(message => message.phase === 'abort'), false);
      await controls.stop();
      owner.child.send('complete'); await owner.phase('done'); await owner.stop();
      const history = await store.listRuns();
      assert.equal(history.length, 1); assert.equal(history[0].runId, running!.lastRunId);
      assert.equal(history[0].outcome, 'completed'); assert.equal(history[0].taskId, 'original');
      assert.equal(await store.getTask('original'), undefined);
      assert.equal(owner.messages.some(message => message.phase === 'abort'), false);
      assert.deepEqual(owner.messages.filter(message => message.phase === 'close'), originalCloses);
      t.diagnostic(JSON.stringify({ ownerPid: one.pid, controlPid: two.pid,
        remoteStop: result.stop, deletion: result.deletion, terminalOutcome: history[0].outcome,
        scope: 'Characterization; remote cancellation and physical session ownership are not accepted' }));
    } finally { await owner.cleanup(); await controls.cleanup(); }
  });
}
