import assert from 'node:assert/strict';
import { mkdtemp } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { defaultCronConfig } from '../../src/cron/config/parseCronConfig.js';
import { createCronRuntime } from '../../src/cron/runtime/CronRuntime.js';
import { resolveCronPaths } from '../../src/cron/storage/CronPaths.js';
import { CronTaskStore } from '../../src/cron/storage/CronTaskStore.js';
import { SessionConfigOverrides } from '../../src/always-on/runtime/SessionConfigOverrides.js';

function barrier() {
  let release!: () => void;
  return { promise: new Promise<void>(resolve => { release = resolve; }), release: () => release() };
}

for (const rejectLock of [false, true]) {
  test(`W5 Cron stop drains a pending native task claim through ${rejectLock ? 'original lock refusal' : 'original turn settlement'}`, async t => {
    assert.ok(process.env.W5_ARTIFACT_ROOT);
    const home = await mkdtemp(join(process.env.W5_ARTIFACT_ROOT, 'pending-claim-'));
    const projectKey = join(home, 'project');
    const store = new CronTaskStore(resolveCronPaths({ pilotHome: home, projectKey }));
    const sessionOverrides = new SessionConfigOverrides();
    const runtime = createCronRuntime({ pilotHome: home, projectKey, store, sessionOverrides,
      config: defaultCronConfig(), skipToolCreation: true, uuid: () => 'original',
      logger: { info() {}, warn() {} } });
    const entered = barrier(), acquire = barrier(), submitted = barrier(), complete = barrier();
    const failure = new Error('original native acquisition refusal');
    const calls: { submit: string[]; abort: string[]; close: string[] } = { submit: [], abort: [], close: [] };
    runtime.bindAgentGateway({
      async *submitTurn(input: { runId: string }) {
        calls.submit.push(input.runId); submitted.release(); await complete.promise;
        yield { type: 'turn_completed', usage: {}, finishReason: 'completed' };
      },
      async abortTurn(input: { runId: string }) { calls.abort.push(input.runId); return { aborted: true }; },
      async closeSession(input: { sessionKey: string }) { calls.close.push(input.sessionKey); },
    } as never);
    let stopping: Promise<void> | undefined;
    let stopped = false, stopFailure: unknown;
    try {
      const { task } = await runtime.createTask({ message: 'Original pending task',
        schedule: { type: 'once', runAt: '2099-01-01T00:00:00Z' } });
      await runtime.start(); calls.close.length = 0;
      await store.updateTask(task.taskId, current => ({ ...current, nextRunAt: '2020-01-01T00:00:00Z' }));
      const nativeLock = store.withTaskExecutionLock.bind(store);
      let holdNext = true;
      store.withTaskExecutionLock = async (taskId, operation) => {
        if (holdNext) {
          holdNext = false; entered.release(); await acquire.promise;
          if (rejectLock) throw failure;
        }
        return nativeLock(taskId, operation);
      };
      await runtime.runTickOnce(); await entered.promise;
      assert.equal(runtime.getActiveRunCount(), 0); assert.deepEqual(calls.submit, []);
      stopping = runtime.stop().then(() => { stopped = true; }, error => { stopFailure = error; stopped = true; });
      await new Promise(resolve => setImmediate(resolve));
      assert.equal(stopped, false, 'Stop must retain a claim absent from activeRuns');
      assert.deepEqual(calls.abort, []);
      await assert.rejects(runtime.runTaskNow({ projectKey, taskId: task.taskId }), /draining|stopped/);
      acquire.release();
      if (!rejectLock) {
        await submitted.promise;
        assert.equal(stopped, false, 'Stop must still wait for the admitted original turn');
        assert.equal(runtime.getActiveRunCount(), 1);
        assert.deepEqual(calls.abort, []);
        complete.release();
      }
      await stopping;
      const runs = await store.listRuns();
      assert.equal(runtime.getActiveRunCount(), 0);
      assert.equal(sessionOverrides.get(task.sessionKey), undefined);
      if (rejectLock) {
        assert.ok(stopFailure instanceof AggregateError);
        assert.deepEqual(stopFailure.errors, [failure]);
        assert.deepEqual(calls.submit, []); assert.deepEqual(runs, []);
        assert.equal((await store.getTask(task.taskId))?.status, 'scheduled');
      } else {
        assert.equal(stopFailure, undefined);
        assert.deepEqual(calls.submit, ['original']);
        assert.equal(runs.length, 1); assert.equal(runs[0].outcome, 'completed');
        assert.equal(await store.getTask(task.taskId), undefined);
      }
      assert.deepEqual(calls.close, [task.sessionKey]);
      await store.withTaskExecutionLock(task.taskId, async () => assert.equal(runtime.getActiveRunCount(), 0));
      t.diagnostic(JSON.stringify({ rejectLock, pendingAtStop: true, activeAtStop: 0,
        submits: calls.submit.length, aborts: calls.abort.length, closes: calls.close.length,
        history: runs.length, exactStopErrorInAggregate: stopFailure instanceof AggregateError && stopFailure.errors[0] === failure }));
    } finally {
      acquire.release(); complete.release();
      await stopping; await runtime.stop().catch(error => {
        if (!(rejectLock && error instanceof AggregateError && error.errors.length === 1 && error.errors[0] === failure)) throw error;
      });
    }
  });
}
