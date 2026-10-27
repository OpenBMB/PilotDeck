import assert from 'node:assert/strict';
import { mkdtemp } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { CronRuntime } from '../../src/cron/runtime/CronRuntime.js';
import { defaultCronConfig, parseCronConfig } from '../../src/cron/config/parseCronConfig.js';
import { CronTaskStore } from '../../src/cron/storage/CronTaskStore.js';
import { resolveCronPaths } from '../../src/cron/storage/CronPaths.js';
import { SessionConfigOverrides } from '../../src/always-on/runtime/SessionConfigOverrides.js';

const root = process.env.W5_ARTIFACT_ROOT; assert.ok(root);
const deferred = () => { let resolve!: () => void; const promise = new Promise<void>(done => { resolve = done; }); return { promise, resolve }; };

async function check(mode: 'stop' | 'delete') {
  const home = await mkdtemp(join(root!, 'cron-active-' + mode + '-')); const projectKey = join(home, 'project');
  const paths = resolveCronPaths({ pilotHome: home, projectKey }); const store = new CronTaskStore(paths);
  const overrides = new SessionConfigOverrides(); let clock = new Date('2026-10-23T00:00:00Z'), ids = 0;
  const executeEntered = deferred(), executeRelease = deferred(), abortEntered = deferred(), abortRelease = deferred(), closed = deferred();
  const aborts: { sessionKey: string; runId?: string; reason?: string }[] = [], closes: string[] = [];
  const runtime = new CronRuntime({ config: defaultCronConfig(), pilotHome: home, projectKey, store,
    sessionOverrides: overrides, now: () => clock, uuid: () => 'active-control-' + ++ids,
    skipToolCreation: true, logger: { info() {}, warn() {} } });
  runtime.bindAgentGateway({ async *submitTurn() {
    executeEntered.resolve(); await executeRelease.promise;
    yield { type: 'turn_completed', usage: {}, resultType: 'aborted', finishReason: 'aborted' };
  }, async abortTurn(input) {
    aborts.push(input);
    if (!input.reason) { abortEntered.resolve(); await abortRelease.promise; }
  }, async closeSession(input) { closes.push(input.sessionKey); closed.resolve(); } });
  const { task } = await runtime.createTask({ message: 'active control', schedule: { type: 'once', runAt: '2026-10-23T00:01:00Z' } });
  clock = new Date('2026-10-23T00:02:00Z'); await runtime.runTickOnce(); await executeEntered.promise;
  const pending = mode === 'stop' ? runtime.stopTask({ taskId: task.taskId }) : runtime.deleteTask({ taskId: task.taskId, stopRunning: true });
  try {
    await abortEntered.promise;
    let controlSettled = false; void pending.then(() => { controlSettled = true; });
    let stopped = false; const stopping = runtime.stop().then(() => { stopped = true; });
    executeRelease.resolve(); await closed.promise; await new Promise(resolve => setImmediate(resolve));
    assert.equal(runtime.getActiveRunCount(), 0); assert.equal(controlSettled, false);
    assert.equal(stopped, false, 'Shutdown must wait original admitted active control after its turn settles');
    assert.equal(overrides.get(task.sessionKey), undefined);
    assert.deepEqual(aborts, [{ sessionKey: task.sessionKey, runId: 'active-control-2' },
      { sessionKey: task.sessionKey, runId: 'active-control-2', reason: 'system:cron_shutdown' }]);
    abortRelease.resolve(); const result = await pending; await stopping;
    if (mode === 'stop') {
      assert.deepEqual(result, { stopped: true, taskId: task.taskId, runId: 'active-control-2', deletedOneTimeTask: true });
    } else {
      assert.deepEqual(result, { deleted: false, stoppedRunId: 'active-control-2' });
    }
    const cold = new CronTaskStore(paths); assert.deepEqual(await cold.listTasks(), []);
    const runs = await cold.listRuns(); assert.equal(runs.length, 1); assert.equal(runs[0].outcome, 'stopped');
    assert.deepEqual(closes, [task.sessionKey]);
    await assert.rejects(runtime.stopTask({ taskId: task.taskId }), /draining/);
  } finally { executeRelease.resolve(); abortRelease.resolve(); await pending; await runtime.stop(); }
}

test('W5 1200 Cron shutdown joins active public stopTask held abort after original turn settles', async () => { await check('stop'); });
test('W5 1200 Cron shutdown joins delete stopRunning held abort without nested admission refusal', async () => { await check('delete'); });

test('W5 1200 Cron parsed run timeout reaches exact original Gateway request and native history', async () => {
  const home = await mkdtemp(join(root!, 'cron-timeout-consumer-')); const projectKey = join(home, 'project');
  const diagnostics: Parameters<typeof parseCronConfig>[1] = [];
  const config = parseCronConfig({ runTimeoutMinutes: 3, timezone: 'Asia/Shanghai' }, diagnostics)!; assert.deepEqual(diagnostics, []);
  let clock = new Date('2026-10-23T00:00:00Z'), ids = 0;
  const store = new CronTaskStore(resolveCronPaths({ pilotHome: home, projectKey }));
  const entered = deferred(), release = deferred(); const submitted: unknown[] = [];
  const runtime = new CronRuntime({ config, pilotHome: home, projectKey, store, now: () => clock,
    uuid: () => 'timeout-' + ++ids, skipToolCreation: true, logger: { info() {}, warn() {} } });
  runtime.bindAgentGateway({ async *submitTurn(input) {
    submitted.push(input); entered.resolve(); await release.promise;
    yield { type: 'turn_completed', usage: {}, resultType: 'success', finishReason: 'completed' };
  }, async abortTurn() {}, async closeSession() {} });
  try {
    const { task } = await runtime.createTask({ message: 'original configured request', schedule: { type: 'once', runAt: '2026-10-23T00:01:00Z' } });
    clock = new Date('2026-10-23T00:02:00Z'); await runtime.runTickOnce(); await entered.promise;
    assert.deepEqual(submitted, [{ sessionKey: task.sessionKey, channelKey: 'cron', projectKey,
      message: task.message, mode: 'bypassPermissions', runId: 'timeout-2', timeoutMs: 180000 }]);
    assert.equal((await store.getTask(task.taskId))?.timezone, 'Asia/Shanghai');
    release.resolve(); await runtime.stop();
    const runs = await new CronTaskStore(runtime.paths).listRuns(); assert.equal(runs.length, 1);
    assert.equal(runs[0].taskId, task.taskId); assert.equal(runs[0].sessionKey, task.sessionKey);
    assert.equal(runs[0].runId, 'timeout-2'); assert.equal(runs[0].outcome, 'completed');
  } finally { release.resolve(); await runtime.stop(); }
});
