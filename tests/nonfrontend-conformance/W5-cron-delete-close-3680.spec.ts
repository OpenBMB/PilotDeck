import assert from 'node:assert/strict';
import { mkdir, mkdtemp, open, readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { CronRuntime } from '../../src/cron/runtime/CronRuntime.js';
import { defaultCronConfig } from '../../src/cron/config/parseCronConfig.js';
import { CronTaskStore } from '../../src/cron/storage/CronTaskStore.js';
import { SessionConfigOverrides } from '../../src/always-on/runtime/SessionConfigOverrides.js';
import { SessionRouter } from '../../src/gateway/SessionRouter.js';
import { InProcessGateway } from '../../src/gateway/client/InProcessGateway.js';
import { AgentHandle } from '../../src/agent/scope/AgentHandle.js';
import type { AgentSession } from '../../src/agent/session/AgentSession.js';

const gate = () => { let resolve!: () => void; const promise = new Promise<void>(done => { resolve = done; }); return { promise, resolve }; };
const tick = () => new Promise<void>(done => setImmediate(done));

test('W5 3680 native Cron delete and shutdown join actual Gateway close refusal without certifying descriptor release', async t => {
  assert.ok(process.env.W5_ARTIFACT_ROOT);
  for (const releasedBeforeFailure of [false, true]) {
    const home: string = await mkdtemp(join(process.env.W5_ARTIFACT_ROOT, 'cron-delete-close-')), projectKey = join(home, 'project'); await mkdir(projectKey);
    const descriptor = await open(join(home, 'owned-session-resource'), 'w+');
    const entered = gate(), release = gate(), original = new Error('original Cron session owner close refusal');
    let handle: AgentHandle | undefined, creates = 0, closes = 0, submits = 0;
    const router = new SessionRouter({ idleSweepIntervalMs: 0, createSession(context) {
      creates++;
      handle = new AgentHandle({ sessionId: context.sessionKey, async *submit() { submits++; assert.fail('future task deletion must not submit'); } } as unknown as AgentSession,
        { async onDispose() { closes++; entered.resolve(); await release.promise; if (releasedBeforeFailure) await descriptor.close(); throw original; } });
      return handle;
    } });
    const gateway = new InProcessGateway(router, { setSessionCwd() {} }), overrides = new SessionConfigOverrides();
    const runtime: CronRuntime = new CronRuntime({ config: defaultCronConfig(), pilotHome: home, projectKey, sessionOverrides: overrides,
      skipToolCreation: true, uuid: () => 'original-delete', now: () => new Date('2026-10-23T00:00:00Z'), logger: { info() {}, warn() {} } });
    runtime.bindAgentGateway(gateway);
    let deleting: ReturnType<typeof runtime.deleteTask> | undefined, stopping: Promise<void> | undefined;
    try {
      const { task } = await runtime.createTask({ projectKey, message: 'future original', schedule: { type: 'once', runAt: '2099-01-01T00:00:00Z' } });
      await router.getOrCreate({ sessionKey: task.sessionKey, channelKey: task.channelKey, projectKey });
      const cold: CronTaskStore = new CronTaskStore(runtime.paths); assert.equal((await cold.listTasks()).length, 1); assert.ok(overrides.get(task.sessionKey));
      let deleted = false, stopped = false;
      deleting = runtime.deleteTask({ taskId: task.taskId }); void deleting.then(() => { deleted = true; });
      await entered.promise; await tick();
      assert.deepEqual(await cold.listTasks(), []); assert.equal(overrides.get(task.sessionKey), undefined);
      assert.equal(handle?.state, 'draining'); assert.equal((await descriptor.stat()).isFile(), true); assert.equal(deleted, false);
      stopping = runtime.stop(); assert.equal(runtime.stop(), stopping); void stopping.then(() => { stopped = true; });
      await tick(); assert.equal(stopped, false); assert.equal(deleted, false);
      await assert.rejects(runtime.deleteTask({ taskId: task.taskId }), /draining or stopped/);
      release.resolve(); assert.deepEqual(await deleting, { deleted: true, stoppedRunId: undefined }); await stopping;
      assert.equal(stopped, true); assert.equal(handle?.state, 'dispose_failed'); assert.equal(router.cachedSessionCount(), 0);
      assert.deepEqual(await cold.listTasks(), []); assert.deepEqual(await cold.listRuns(), []);
      const bytes = await readFile(runtime.paths.tasksFile), mtime = (await stat(runtime.paths.tasksFile)).mtimeMs;
      await assert.rejects(router.getOrCreate({ sessionKey: task.sessionKey, channelKey: task.channelKey, projectKey }),
        error => error instanceof AggregateError && error.errors.includes(original));
      assert.deepEqual(await readFile(runtime.paths.tasksFile), bytes); assert.equal((await stat(runtime.paths.tasksFile)).mtimeMs, mtime);
      assert.equal(creates, 1); assert.equal(closes, 1); assert.equal(submits, 0);
      if (releasedBeforeFailure) await assert.rejects(descriptor.stat(), error => (error as NodeJS.ErrnoException).code === 'EBADF');
      else assert.equal((await descriptor.stat()).isFile(), true);
      t.diagnostic(JSON.stringify({ releasedBeforeFailure, deletionCommittedBeforeClose: true, stopWaitedOriginalClose: true,
        deletedReceipt: true, handleState: handle?.state, descriptorStillOpen: !releasedBeforeFailure, reacquisitionDenied: true }));
    } finally {
      release.resolve(); await Promise.allSettled([...(deleting ? [deleting] : []), ...(stopping ? [stopping] : [])]);
      await runtime.stop(); await gateway.disposeAsync(); await Promise.allSettled([router.shutdown()]); await descriptor.close();
    }
  }
});
