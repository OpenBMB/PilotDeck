import assert from 'node:assert/strict';
import { mkdtemp, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { CronRuntime } from '../../src/cron/runtime/CronRuntime.js';
import { parseCronConfig } from '../../src/cron/config/parseCronConfig.js';
import { CronTaskStore } from '../../src/cron/storage/CronTaskStore.js';
import { resolveCronPaths } from '../../src/cron/storage/CronPaths.js';

const root = process.env.W5_ARTIFACT_ROOT; assert.ok(root);
test('W5 1400 parsed disabled Cron runtime manual tick cannot dispatch original persisted due task', async t => {
  const home = await mkdtemp(join(root!, 'cron-disabled-tick-')), projectKey = join(home, 'project');
  const paths = resolveCronPaths({ pilotHome: home, projectKey }), store = new CronTaskStore(paths);
  const now = new Date('2026-10-23T00:00:00Z');
  await store.putTask({ schemaVersion: 1, taskId: 'disabled-due', message: 'Existing due task',
    schedule: { type: 'once', runAt: now.toISOString() }, status: 'scheduled', sessionKey: 'cron:disabled-due',
    channelKey: 'cron', projectKey, createdAt: now.toISOString(), updatedAt: now.toISOString(),
    nextRunAt: now.toISOString(), revision: 0 });
  const baseline = await readFile(paths.tasksFile, 'utf8');
  const config = parseCronConfig({ enabled: false }, [])!; assert.equal(config.enabled, false);
  const submits: string[] = [], closes: string[] = [];
  const runtime = new CronRuntime({ config, pilotHome: home, projectKey, store, now: () => now,
    uuid: () => 'disabled-run', skipToolCreation: true, logger: { info() {}, warn() {} } });
  runtime.bindAgentGateway({ async *submitTurn(input) {
    submits.push(input.runId!); yield { type: 'turn_completed', usage: {}, resultType: 'success', finishReason: 'completed' };
  }, async abortTurn() {}, async closeSession(input) { closes.push(input.sessionKey); } });
  try {
    await runtime.start();
    assert.equal(await readFile(paths.tasksFile, 'utf8'), baseline); assert.deepEqual(submits, []);
    await runtime.runTickOnce(); await runtime.stop();
    const tasks = await new CronTaskStore(paths).listTasks(), history = await new CronTaskStore(paths).listRuns();
    t.diagnostic(JSON.stringify({ submits, closes, remainingTasks: tasks.length, history: history.map(row => row.outcome) }));
    assert.deepEqual(submits, [], 'Parsed disabled runtime must not dispatch through public manual tick');
    assert.equal(await readFile(paths.tasksFile, 'utf8'), baseline); assert.deepEqual(history, []);
  } finally { await runtime.stop(); }
});
