import assert from 'node:assert/strict';
import { mkdtemp } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { defaultCronConfig } from '../../src/cron/config/parseCronConfig.js';
import { CronFire } from '../../src/cron/runtime/CronFire.js';
import { createCronRuntime } from '../../src/cron/runtime/CronRuntime.js';
import { resolveCronPaths } from '../../src/cron/storage/CronPaths.js';
import { CronTaskStore } from '../../src/cron/storage/CronTaskStore.js';
import { SessionConfigOverrides } from '../../src/always-on/runtime/SessionConfigOverrides.js';

function barrier() {
  let release!: () => void;
  return { promise: new Promise<void>(resolve => { release = resolve; }), release: () => release() };
}

for (const refuseDelivery of [false, true]) {
  test(`W5 Cron native delivery ${refuseDelivery ? 'refusal' : 'completion'} retains task ownership and stop drain after committed history`, async t => {
    assert.ok(process.env.W5_ARTIFACT_ROOT);
    const home = await mkdtemp(join(process.env.W5_ARTIFACT_ROOT, 'delivery-drain-'));
    const projectKey = join(home, 'project'), paths = resolveCronPaths({ pilotHome: home, projectKey });
    const store = new CronTaskStore(paths), overrides = new SessionConfigOverrides();
    const entered = barrier(), delivery = barrier(), failure = new Error('original advisory delivery refusal');
    const submissions: string[] = [], aborts: { runId?: string; sessionKey: string; reason?: string }[] = [];
    const closes: string[] = [], stages: string[] = [], warnings: string[] = [];
    let events = 0, deliveries = 0, deliveryOutcome: string | undefined, phaseInjection = false;
    const runtime = createCronRuntime({ pilotHome: home, projectKey, store, sessionOverrides: overrides,
      config: defaultCronConfig(), uuid: () => 'original-delivery', skipToolCreation: true,
      logger: { info() {}, warn(message) { warnings.push(message); } },
      telemetry: { trackFeatureLoopStage(input: { metadata: { phase: string } }) {
        if (!phaseInjection) return;
        stages.push(input.metadata.phase); throw new Error('original telemetry refusal');
      } } as never,
      onTurnEvent() { events++; throw new Error('original live observer refusal'); },
      async onResultDelivery(result) {
        deliveries++; deliveryOutcome = result.outcome; entered.release(); await delivery.promise;
        if (refuseDelivery) throw failure;
      } });
    runtime.bindAgentGateway({
      async *submitTurn(input: { runId: string }) {
        submissions.push(input.runId);
        yield { type: 'assistant_text_delta', text: 'Original saved result' };
        yield { type: 'turn_completed', usage: {}, finishReason: 'completed' };
      },
      async abortTurn(input: { runId?: string; sessionKey: string; reason?: string }) { aborts.push(input); return { aborted: false }; },
      async closeSession(input: { sessionKey: string }) { closes.push(input.sessionKey); },
    } as never);
    let stopping: Promise<void> | undefined;
    try {
      const { task } = await runtime.createTask({ message: 'Original',
        schedule: { type: 'once', runAt: '2099-01-01T00:00:00Z' } });
      await runtime.start(); closes.length = 0; phaseInjection = true;
      await store.updateTask(task.taskId, current => ({ ...current, nextRunAt: '2020-01-01T00:00:00Z' }));
      const original = (await store.getTask(task.taskId))!;
      await runtime.runTickOnce(); await entered.promise;
      const cold = new CronTaskStore(paths), history = await cold.listRuns();
      assert.equal(history.length, 1); assert.equal(history[0].outcome, 'completed');
      assert.equal(deliveryOutcome, 'completed'); assert.equal(deliveries, 1);
      assert.equal((await cold.getTask(task.taskId))?.status, 'running');
      assert.equal(runtime.getActiveRunCount(), 1); assert.ok(overrides.get(task.sessionKey));
      let contenderEffects = 0;
      const contender = new CronFire({ store: cold, gateway: { async *submitTurn() { contenderEffects++; } } as never,
        now: () => new Date(), defaultTimezone: 'UTC', runTimeoutMs: 30_000,
        registerActiveRun() { contenderEffects++; }, unregisterActiveRun: () => undefined,
        getActiveRun: () => undefined, releaseTaskSession: async () => { contenderEffects++; } });
      await contender.runTask(original, 'contender'); await contender.drain();
      assert.equal(contenderEffects, 0, 'Original native task lock spans result delivery');
      let stopped = false;
      stopping = runtime.stop().then(() => { stopped = true; });
      await new Promise(resolve => setImmediate(resolve));
      assert.equal(stopped, false); assert.deepEqual(closes, []);
      assert.deepEqual(aborts, [{ sessionKey: task.sessionKey, runId: 'original-delivery', reason: 'system:cron_shutdown' }]);
      await assert.rejects(runtime.deleteTask({ projectKey, taskId: task.taskId }), /draining|stopped/);
      delivery.release(); await stopping;
      assert.equal(await cold.getTask(task.taskId), undefined);
      assert.equal((await cold.listRuns()).length, 1);
      assert.equal(runtime.getActiveRunCount(), 0); assert.equal(overrides.get(task.sessionKey), undefined);
      assert.deepEqual(closes, [task.sessionKey]); assert.equal(events, 2); assert.equal(deliveries, 1);
      assert.deepEqual(stages, ['cron_started', 'cron_completed']);
      assert.deepEqual(submissions, ['original-delivery']);
      assert.ok(warnings.includes('cron turn event delivery failed'));
      let reacquired = false;
      await cold.withTaskExecutionLock(task.taskId, async () => { reacquired = true; });
      assert.equal(reacquired, true);
      t.diagnostic(JSON.stringify({ refuseDelivery, committedHistoryWhileDeliveryPending: 1,
        nativeRunningWhileDeliveryPending: true, contenderEffects, events, deliveries,
        phases: stages, historyAfterStop: 1, abortAcknowledged: false, closes: closes.length }));
    } finally { delivery.release(); await stopping; await runtime.stop(); }
  });
}
