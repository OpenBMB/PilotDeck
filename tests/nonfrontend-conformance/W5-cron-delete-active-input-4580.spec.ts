import assert from 'node:assert/strict';
import { mkdtemp, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { CronRuntime } from '../../src/cron/runtime/CronRuntime.js';
import { defaultCronConfig } from '../../src/cron/config/parseCronConfig.js';
import { CronTaskStore } from '../../src/cron/storage/CronTaskStore.js';
import { resolveCronPaths } from '../../src/cron/storage/CronPaths.js';
import { SessionConfigOverrides } from '../../src/always-on/runtime/SessionConfigOverrides.js';

const root = process.env.W5_ARTIFACT_ROOT; assert.ok(root);
const deferred = () => { let resolve!: () => void; const promise = new Promise<void>(done => { resolve = done; }); return { promise, resolve }; };
test('W5 4580 native Cron delete stopRunning keeps original task through held abort and terminal settlement', async () => {
  const home = await mkdtemp(join(root!, 'cron-active-delete-input-')), projectKey = join(home, 'project');
  const paths = resolveCronPaths({ pilotHome: home, projectKey }), store = new CronTaskStore(paths), overrides = new SessionConfigOverrides();
  const executing = deferred(), finish = deferred(), aborting = deferred(), abortRelease = deferred();
  let clock = new Date('2026-10-24T00:00:00Z'), ids = 0;
  const submits: string[] = [], aborts: { sessionKey: string; runId?: string }[] = [], closes: string[] = [];
  const runtime = new CronRuntime({ config: defaultCronConfig(), pilotHome: home, projectKey, store, sessionOverrides: overrides,
    now: () => clock, uuid: () => 'task-' + ++ids, skipToolCreation: true, logger: { info() {}, warn() {} } });
  runtime.bindAgentGateway({ async *submitTurn(input) { submits.push(input.sessionKey); executing.resolve(); await finish.promise;
    yield { type: 'turn_completed', usage: {}, resultType: 'aborted', finishReason: 'aborted' };
  }, async abortTurn(input) { aborts.push(input); aborting.resolve(); await abortRelease.promise; },
    async closeSession(input) { closes.push(input.sessionKey); } });
  const first = (await runtime.createTask({ message: 'Recurring original', schedule: { type: 'cron', expression: '* * * * *', timezone: 'UTC' } })).task;
  const second = (await runtime.createTask({ message: 'Other future', schedule: { type: 'once', runAt: '2099-01-01T00:00:00Z' } })).task;
  clock = new Date('2026-10-24T00:01:00Z'); await runtime.runTickOnce(); await executing.promise;
  const input = { taskId: first.taskId, stopRunning: true }, pending = runtime.deleteTask(input);
  let observed: { tasks: string[]; firstOverride: boolean; secondOverride: boolean; closes: string[] } | undefined;
  try {
    await aborting.promise; const bytes = await readFile(paths.tasksFile);
    input.taskId = second.taskId; finish.resolve(); abortRelease.resolve();
    const result = await pending; assert.equal(result.deleted, true); assert.equal(result.stoppedRunId, 'task-3');
    assert.equal(runtime.getActiveRunCount(), 0); assert.deepEqual(submits, [first.sessionKey]);
    assert.deepEqual(aborts, [{ sessionKey: first.sessionKey, runId: 'task-3' }]);
    const tasks = await new CronTaskStore(paths).listTasks(), runs = await new CronTaskStore(paths).listRuns();
    assert.equal(runs.length, 1); assert.equal(runs[0]?.taskId, first.taskId); assert.equal(runs[0]?.outcome, 'stopped');
    assert.equal(JSON.parse(bytes.toString()).tasks.length, 2);
    observed = { tasks: tasks.map(t => t.taskId), firstOverride: Boolean(overrides.get(first.sessionKey)),
      secondOverride: Boolean(overrides.get(second.sessionKey)), closes: [...closes] };
    console.log(JSON.stringify({ admittedDelete: first.taskId, lateDelete: input.taskId, result, ...observed, originalRunOutcome: runs[0]?.outcome }));
  } finally { finish.resolve(); abortRelease.resolve(); await pending; await runtime.stop(); }
  assert.deepEqual(observed, { tasks: [second.taskId], firstOverride: false, secondOverride: true, closes: [first.sessionKey] },
    'Stopping an original run must not redirect deletion and cleanup to another task');
});
