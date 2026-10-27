import assert from 'node:assert/strict';
import { mkdtemp } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { createCronManager } from '../../src/cron/runtime/CronManager.js';
import { createCronRuntime } from '../../src/cron/runtime/CronRuntime.js';
import { defaultCronConfig } from '../../src/cron/config/parseCronConfig.js';
import { createNativeCronProjectStorageProvider } from '../../src/cron/runtime/CronProjectStorageProvider.js';
import { SessionConfigOverrides } from '../../src/always-on/runtime/SessionConfigOverrides.js';

function barrier() {
  let release!: () => void;
  return { promise: new Promise<void>(resolve => { release = resolve; }), release: () => release() };
}

for (const mode of ['runtime', 'manager', 'tool'] as const) {
  test(`W5 Cron ${mode} stop retains original target before deferred dispatch`, async t => {
    assert.ok(process.env.W5_ARTIFACT_ROOT);
    const home = await mkdtemp(join(process.env.W5_ARTIFACT_ROOT, 'stop-input-'));
    const projectKey = join(home, 'project'), native = createNativeCronProjectStorageProvider();
    const storage = native.create({ pilotHome: home, projectKey }), overrides = new SessionConfigOverrides();
    const entered = barrier(), readEntered = barrier(), readRelease = barrier();
    const releases = new Map<string, ReturnType<typeof barrier>>();
    const submits: string[] = [], aborts: { sessionKey: string; runId?: string; reason?: string }[] = [], closes: string[] = [];
    let clock = new Date('2026-10-24T00:00:00Z'), ids = 0;
    const options = { config: { ...defaultCronConfig(), maxConcurrentRuns: 2 }, pilotHome: home,
      sessionOverrides: overrides, now: () => clock, uuid: () => 'task-' + ++ids,
      cronStorageProvider: { ...native, create: () => storage }, logger: { info() {}, warn() {} } };
    const runtime = mode === 'runtime' ? createCronRuntime({ ...options, projectKey, skipToolCreation: true }) : undefined;
    const manager = mode !== 'runtime' ? createCronManager(options) : undefined, owner = runtime ?? manager!;
    owner.bindAgentGateway({ async *submitTurn(input) {
      const finish = barrier(); releases.set(input.sessionKey, finish); submits.push(input.sessionKey);
      if (submits.length === 2) entered.release();
      await finish.promise;
      yield { type: 'turn_completed', usage: {}, resultType: 'aborted', finishReason: 'aborted' };
    }, async abortTurn(input) { aborts.push(input); releases.get(input.sessionKey)!.release(); },
    async closeSession(input) { closes.push(input.sessionKey); } });
    const first = (await owner.createTask({ projectKey, message: 'First recurring',
      schedule: { type: 'cron', expression: '* * * * *', timezone: 'UTC' } })).task;
    const second = (await owner.createTask({ projectKey, message: 'Second recurring',
      schedule: { type: 'cron', expression: '* * * * *', timezone: 'UTC' } })).task;
    clock = new Date('2026-10-24T00:01:00Z'); await owner.runTickOnce(); await entered.promise;
    const list = storage.taskStore.listTasks.bind(storage.taskStore); let reads = 0;
    if (mode === 'manager') storage.taskStore.listTasks = async () => {
      const tasks = await list(); if (++reads === 1) { readEntered.release(); await readRelease.promise; } return tasks;
    };
    const input = { taskId: first.taskId };
    const pending = mode === 'tool'
      ? manager!.getTools().find(tool => tool.name === 'cron_stop')!.execute(input, { cwd: projectKey } as never)
      : owner.stopTask(input);
    let controlAborts: typeof aborts = [], history: Awaited<ReturnType<typeof storage.taskStore.listRuns>> = [];
    try {
      if (mode === 'manager') await readEntered.promise;
      input.taskId = second.taskId; readRelease.release(); await pending;
      controlAborts = [...aborts]; history = await storage.taskStore.listRuns();
      assert.equal(history.length, 1); assert.equal(controlAborts.length, 1);
      assert.equal(history[0].outcome, 'stopped'); assert.equal(controlAborts[0].reason, undefined);
      assert.deepEqual([...submits].sort(), [first.sessionKey, second.sessionKey].sort());
      t.diagnostic(JSON.stringify({ mode, admittedTask: first.taskId, replacement: second.taskId,
        controlAborts, completedTask: history[0].taskId }));
    } finally {
      readRelease.release(); for (const finish of releases.values()) finish.release();
      await pending; await owner.stop();
    }
    assert.deepEqual(closes.sort(), [first.sessionKey, second.sessionKey].sort());
    assert.equal(overrides.get(first.sessionKey), undefined); assert.equal(overrides.get(second.sessionKey), undefined);
    assert.equal((await storage.taskStore.listRuns()).length, 2);
    assert.equal(controlAborts[0].sessionKey, first.sessionKey, 'Stop must cancel the originally admitted task');
    assert.equal(history[0].taskId, first.taskId);
  });
}
