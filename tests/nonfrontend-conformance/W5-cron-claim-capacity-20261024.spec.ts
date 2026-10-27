import assert from 'node:assert/strict';
import { mkdtemp } from 'node:fs/promises';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import test from 'node:test';
import { defaultCronConfig } from '../../src/cron/config/parseCronConfig.js';
import { createCronRuntime } from '../../src/cron/runtime/CronRuntime.js';
import { resolveCronPaths } from '../../src/cron/storage/CronPaths.js';
import { CronTaskStore } from '../../src/cron/storage/CronTaskStore.js';

test('W5 native Cron task-lock acquisition preserves maxConcurrentRuns one within a single scheduler tick', async t => {
  assert.ok(process.env.W5_ARTIFACT_ROOT);
  const home = await mkdtemp(join(process.env.W5_ARTIFACT_ROOT, 'claim-capacity-'));
  const projectKey = join(home, 'project');
  const store = new CronTaskStore(resolveCronPaths({ pilotHome: home, projectKey }));
  let serial = 0, release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  const submitted: string[] = [];
  const runtime = createCronRuntime({ pilotHome: home, projectKey, store,
    config: { ...defaultCronConfig(), maxConcurrentRuns: 1 },
    uuid: () => `capacity-${++serial}`, skipToolCreation: true });
  runtime.bindAgentGateway({
    async *submitTurn(input: { runId: string }) {
      submitted.push(input.runId);
      await gate;
      yield { type: 'turn_completed', usage: {}, finishReason: 'completed' };
    },
    async abortTurn() { return { aborted: true }; },
    async closeSession() {},
  } as never);
  let observed: { submitted: number; active: number; running: number } | undefined;
  try {
    const tasks = [];
    for (let index = 0; index < 2; index++) {
      const { task } = await runtime.createTask({ message: `due ${index}`,
        schedule: { type: 'once', runAt: '2099-01-01T00:00:00Z' } });
      tasks.push(task);
    }
    await runtime.start();
    for (const task of tasks) await store.updateTask(task.taskId, current => ({ ...current, nextRunAt: '2020-01-01T00:00:00Z' }));
    await runtime.runTickOnce();
    for (let attempt = 0; attempt < 40 && submitted.length < 2; attempt++) await delay(10);
    observed = { submitted: submitted.length, active: runtime.getActiveRunCount(),
      running: (await store.listTasks()).filter(task => task.status === 'running').length };
  } finally {
    release();
    await runtime.stop();
  }
  t.diagnostic(JSON.stringify({ maxConcurrentRuns: 1, observed, terminalHistory: (await store.listRuns()).length }));
  assert.ok(observed!.submitted >= 1, 'Native scheduler must dispatch at least the first due task');
  assert.equal(observed!.submitted, 1, 'Pending native task-lock acquisition must reserve scheduler capacity');
  assert.equal(observed!.active, 1);
  assert.equal(observed!.running, 1);
});
