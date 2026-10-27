import assert from 'node:assert/strict';
import { mkdtemp } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { defaultCronConfig } from '../../src/cron/config/parseCronConfig.js';
import { createCronRuntime } from '../../src/cron/runtime/CronRuntime.js';
import { CronTaskStore } from '../../src/cron/storage/CronTaskStore.js';
import { resolveCronPaths } from '../../src/cron/storage/CronPaths.js';
import { SessionConfigOverrides } from '../../src/always-on/runtime/SessionConfigOverrides.js';

test('W5 repaired Cron committed create returns original task despite Error or undefined telemetry refusal', async () => {
  assert.ok(process.env.W5_ARTIFACT_ROOT);
  for (const reason of [new Error('original create telemetry refusal'), undefined]) {
    const home: string = await mkdtemp(join(process.env.W5_ARTIFACT_ROOT, 'telemetry-repair-'));
    const projectKey = join(home, 'project'), overrides = new SessionConfigOverrides();
    const store: CronTaskStore = new CronTaskStore(resolveCronPaths({ pilotHome: home, projectKey }));
    let telemetry = 0, effects = 0;
    const closes: string[] = [];
    const runtime = createCronRuntime({ pilotHome: home, projectKey, config: defaultCronConfig(), store,
      skipToolCreation: true, uuid: () => 'original', sessionOverrides: overrides,
      logger: { info() {}, warn() {} }, telemetry: { trackFeatureLoopStage() { telemetry++; throw reason; } } as never });
    runtime.bindAgentGateway({ async *submitTurn() { effects++; }, async abortTurn() { effects++; },
      async closeSession(input) { closes.push(input.sessionKey); } });
    try {
      const result = await runtime.createTask({ message: 'Original command',
        schedule: { type: 'once', runAt: '2099-01-01T00:00:00Z' } });
      const saved = await store.listTasks();
      assert.equal(saved.length, 1);
      assert.deepEqual(saved[0], { ...result.task, lastRunId: undefined });
      assert.equal(result.task.revision, 0); assert.equal(result.task.status, 'scheduled');
      assert.equal(telemetry, 1); assert.equal(effects, 0);
      assert.ok(overrides.get(result.task.sessionKey));
      await runtime.stop();
      assert.equal(overrides.get(result.task.sessionKey), undefined);
      assert.deepEqual(closes, [result.task.sessionKey]);
      assert.equal((await store.listTasks()).length, 1);
      assert.deepEqual(await store.listRuns(), []);
    } finally { await runtime.stop(); }
  }
});
