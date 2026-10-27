import assert from 'node:assert/strict';
import { mkdtemp } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { defaultCronConfig } from '../../src/cron/config/parseCronConfig.js';
import { createCronRuntime } from '../../src/cron/runtime/CronRuntime.js';
import { resolveCronPaths } from '../../src/cron/storage/CronPaths.js';
import { CronTaskStore } from '../../src/cron/storage/CronTaskStore.js';
import { SessionConfigOverrides } from '../../src/always-on/runtime/SessionConfigOverrides.js';

test('W5 Cron committed create preserves its business result when telemetry refuses', async t => {
  assert.ok(process.env.W5_ARTIFACT_ROOT);
  const rejectedModes: string[] = [];
  for (const reason of [new Error('original create telemetry refusal'), undefined]) {
    const home = await mkdtemp(join(process.env.W5_ARTIFACT_ROOT, 'create-telemetry-'));
    const projectKey = join(home, 'project'), paths = resolveCronPaths({ pilotHome: home, projectKey });
    const overrides = new SessionConfigOverrides(), phases: string[] = [], closes: string[] = [];
    let refuse = true, ids = 0, effects = 0;
    const runtime = createCronRuntime({ pilotHome: home, projectKey, config: defaultCronConfig(),
      sessionOverrides: overrides, skipToolCreation: true, uuid: () => `created-${++ids}`,
      logger: { info() {}, warn() {} }, telemetry: {
        trackFeatureLoopStage(input: { metadata: { phase: string } }) {
          phases.push(input.metadata.phase); if (refuse) throw reason;
        },
      } as never });
    runtime.bindAgentGateway({ async *submitTurn() { effects++; }, async abortTurn() { effects++; },
      async closeSession(input: { sessionKey: string }) { closes.push(input.sessionKey); } } as never);
    const command = { message: 'Original command', schedule: { type: 'once' as const, runAt: '2099-01-01T00:00:00Z' } };
    try {
      let rejected = false, caught: unknown;
      try { await runtime.createTask(command); } catch (error) { rejected = true; caught = error; }
      assert.equal(rejected, true); assert.equal(caught, reason);
      rejectedModes.push(reason instanceof Error ? 'Error' : 'undefined');
      const cold = new CronTaskStore(paths), original = await cold.listTasks();
      assert.equal(original.length, 1); assert.equal(original[0].message, command.message);
      assert.equal(original[0].revision, 0); assert.equal(original[0].status, 'scheduled');
      assert.ok(overrides.get(original[0].sessionKey));
      assert.deepEqual(phases, ['task_created']); assert.deepEqual(closes, []); assert.equal(effects, 0);
      refuse = false;
      const retried = await runtime.createTask(command);
      const after = await cold.listTasks();
      assert.equal(after.length, 2); assert.notEqual(retried.task.taskId, original[0].taskId);
      assert.deepEqual(after.map(task => task.message), [command.message, command.message]);
      assert.deepEqual(phases, ['task_created', 'task_created']);
      await runtime.stop();
      assert.ok(after.every(task => overrides.get(task.sessionKey) === undefined));
      assert.deepEqual(closes.sort(), after.map(task => task.sessionKey).sort());
      assert.equal((await cold.listTasks()).length, 2); assert.equal((await cold.listRuns()).length, 0);
      assert.equal(effects, 0);
      t.diagnostic(JSON.stringify({ reason: reason instanceof Error ? 'Error' : 'undefined',
        createRejected: rejected, exactReason: caught === reason, persistedBeforeRetry: 1,
        persistedAfterExplicitRetry: 2, runHistory: 0, gatewayEffects: effects, closes: closes.length }));
    } finally { await runtime.stop(); }
  }
  assert.deepEqual(rejectedModes, [], 'Observation refusal must not replace an already committed create result');
});
