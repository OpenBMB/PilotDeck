import assert from 'node:assert/strict';
import { mkdtemp, readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { CronRuntime } from '../../src/cron/runtime/CronRuntime.js';
import { defaultCronConfig } from '../../src/cron/config/parseCronConfig.js';
import { CronTaskStore } from '../../src/cron/storage/CronTaskStore.js';
import { resolveCronPaths } from '../../src/cron/storage/CronPaths.js';
import { SessionConfigOverrides } from '../../src/always-on/runtime/SessionConfigOverrides.js';

const root = process.env.W5_ARTIFACT_ROOT; assert.ok(root);
const deferred = () => { let resolve!: () => void; const promise = new Promise<void>(done => { resolve = done; }); return { promise, resolve }; };
test('W5 4570 admitted native Cron delete keeps deletion and session cleanup on the same original task', async () => {
  const home = await mkdtemp(join(root!, 'cron-delete-input-')), projectKey = join(home, 'project');
  const paths = resolveCronPaths({ pilotHome: home, projectKey }), store = new CronTaskStore(paths), overrides = new SessionConfigOverrides();
  const entered = deferred(), release = deferred(), closes: string[] = []; let ids = 0, effects = 0;
  const runtime = new CronRuntime({ config: defaultCronConfig(), pilotHome: home, projectKey, store, sessionOverrides: overrides,
    now: () => new Date('2026-10-24T00:00:00Z'), uuid: () => 'task-' + ++ids, skipToolCreation: true, logger: { info() {}, warn() {} } });
  runtime.bindAgentGateway({ async *submitTurn() { effects++; assert.fail('No dispatch'); }, async abortTurn() { effects++; },
    async closeSession(input) { closes.push(input.sessionKey); } });
  const first = (await runtime.createTask({ message: 'Original', schedule: { type: 'once', runAt: '2099-01-01T00:00:00Z' } })).task;
  const second = (await runtime.createTask({ message: 'Other', schedule: { type: 'once', runAt: '2099-01-02T00:00:00Z' } })).task;
  const before = await readFile(paths.tasksFile), mtime = (await stat(paths.tasksFile)).mtimeMs;
  const nativeDelete = store.deleteTask.bind(store); const deletionIds: string[] = [];
  store.deleteTask = async taskId => { deletionIds.push(taskId); entered.resolve(); await release.promise; return nativeDelete(taskId); };
  const input = { taskId: first.taskId }, pending = runtime.deleteTask(input);
  let observed: { tasks: string[]; firstOverride: boolean; secondOverride: boolean; closes: string[] } | undefined;
  try {
    await entered.promise; assert.ok((await readFile(paths.tasksFile)).equals(before)); assert.equal((await stat(paths.tasksFile)).mtimeMs, mtime);
    input.taskId = second.taskId; release.resolve(); assert.deepEqual(await pending, { deleted: true, stoppedRunId: undefined });
    const tasks = await new CronTaskStore(paths).listTasks();
    assert.deepEqual(tasks.map(t => t.taskId), [second.taskId]); assert.deepEqual(deletionIds, [first.taskId]); assert.equal(effects, 0);
    observed = { tasks: tasks.map(t => t.taskId), firstOverride: Boolean(overrides.get(first.sessionKey)),
      secondOverride: Boolean(overrides.get(second.sessionKey)), closes: [...closes] };
    console.log(JSON.stringify({ admittedTask: first.taskId, replacement: input.taskId, ...observed, effects }));
  } finally { release.resolve(); await pending; await runtime.stop(); }
  assert.deepEqual(observed, { tasks: [second.taskId], firstOverride: false, secondOverride: true, closes: [first.sessionKey] },
    'A committed deletion must release only the deleted original session before owner stop');
});
