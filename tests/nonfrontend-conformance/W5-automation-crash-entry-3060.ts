import assert from 'node:assert/strict';
import { appendFile, mkdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createCronRuntime } from '../../src/cron/runtime/CronRuntime.js';
import { defaultCronConfig } from '../../src/cron/config/parseCronConfig.js';
import { CronTaskStore } from '../../src/cron/storage/CronTaskStore.js';
import { resolveCronPaths } from '../../src/cron/storage/CronPaths.js';
import { createAlwaysOnRuntime } from '../../src/always-on/runtime/AlwaysOnRuntime.js';
import { defaultAlwaysOnConfig } from '../../src/always-on/config/parseAlwaysOnConfig.js';
import { createNativeAlwaysOnProjectStorageProvider } from '../../src/always-on/runtime/AlwaysOnProjectStorageProvider.js';

const [home, mode] = process.argv.slice(2), projectKey = join(home, 'project');
const paths = resolveCronPaths({ pilotHome: home, projectKey }), store = new CronTaskStore(paths);
const storage = createNativeAlwaysOnProjectStorageProvider().create({ pilotHome: home, projectKey });
let clock = new Date('2026-10-23T00:00:00Z'), sequence = 0;
const cron = createCronRuntime({ pilotHome: home, projectKey, config: defaultCronConfig(), now: () => clock,
  uuid: () => 'original-crash-' + ++sequence, skipToolCreation: true, logger: { info() {}, warn() {} } });
const ao = createAlwaysOnRuntime({ pilotHome: home, projectKey, config: defaultAlwaysOnConfig(), now: () => clock,
  uuid: () => 'original-apply', skipToolCreation: true, logger: { info() {}, warn() {} } });
const held = new Promise<void>(() => {});
const facade = { async *submitTurn(input: { runId?: string; sessionKey: string }) {
  assert.equal(mode, 'crash', 'Cold owner must never dispatch original effect');
  await appendFile(join(home, 'effects.jsonl'), JSON.stringify(input) + '\n');
  process.send?.({ type: 'entered', ...input }); await held;
}, async abortTurn() { assert.fail('No live abort expected'); }, async closeSession() {} };
cron.bindAgentGateway(facade); ao.bindAgentGateway(facade);
if (mode === 'crash') {
  await mkdir(projectKey, { recursive: true }); const workspace = join(storage.paths.snapshotsDir, 'original'); await mkdir(workspace, { recursive: true });
  await storage.cycleStore.create({ runId: 'seed', projectKey, strategy: 'snapshot-copy', cwd: workspace, metadata: {} }, 'seed', 'cycle', clock);
  const task = await cron.createTask({ message: 'Original actual crash run', schedule: { type: 'once', runAt: '2026-10-23T00:01:00Z' } });
  process.send?.({ type: 'task', task: task.task }); clock = new Date('2026-10-23T00:02:00Z');
  await cron.runTickOnce(); void ao.applyCycle({ projectKey, workCycleId: 'cycle', projectName: 'Original' });
  setInterval(() => {}, 1000);
} else {
  assert.equal(mode, 'recover');
  try {
    await cron.start(); await cron.runTickOnce(); const page = await cron.listTasks({ includeHistory: true });
    assert.equal(page.tasks.length, 1); assert.equal(page.tasks[0].status, 'result_unknown');
    assert.equal(page.recentRuns?.length, 1); assert.equal(page.recentRuns?.[0].runId, 'original-crash-2');
    assert.equal(page.recentRuns?.[0].outcome, 'result_unknown'); assert.equal(page.recentRuns?.[0].error?.code, 'cron_run_interrupted');
    assert.equal((await cron.runTaskNow({ taskId: page.tasks[0].taskId })).reason, 'already_running');
    const cycleBytes = await readFile(storage.paths.cycleIndexFile);
    assert.equal((await ao.applyCycle({ projectKey, workCycleId: 'cycle', projectName: 'Original' })).error?.code, 'result_unknown');
    assert.deepEqual(await readFile(storage.paths.cycleIndexFile), cycleBytes);
    const effectLines = (await readFile(join(home, 'effects.jsonl'), 'utf8')).trim().split('\n'); assert.equal(effectLines.length, 2);
    const history = await store.listRuns(); assert.equal(history.length, 1);
    process.send?.({ type: 'recovered', task: page.tasks[0], run: page.recentRuns![0], effects: effectLines.map(line => JSON.parse(line)),
      cycle: await storage.cycleStore.getRecord('cycle'), lock: JSON.parse(await readFile(storage.paths.discoveryLockFile, 'utf8')) });
  } finally { await cron.stop(); await ao.stop(); }
  process.disconnect?.();
}
