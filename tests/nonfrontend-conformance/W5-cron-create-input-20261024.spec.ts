import assert from 'node:assert/strict';
import { mkdtemp } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { defaultCronConfig } from '../../src/cron/config/parseCronConfig.js';
import { createCronRuntime } from '../../src/cron/runtime/CronRuntime.js';
import { createCronManager } from '../../src/cron/runtime/CronManager.js';
import { createNativeCronProjectStorageProvider } from '../../src/cron/runtime/CronProjectStorageProvider.js';
import type { CronCreateResult } from '../../src/cron/protocol/types.js';
import { SessionConfigOverrides } from '../../src/always-on/runtime/SessionConfigOverrides.js';

function barrier() {
  let release!: () => void;
  return { promise: new Promise<void>(resolve => { release = resolve; }), release: () => release() };
}

for (const mode of ['runtime', 'manager', 'tool'] as const) {
  test(`W5 Cron ${mode} create retains admitted scalar and nested schedule input`, async t => {
    assert.ok(process.env.W5_ARTIFACT_ROOT);
    const home = await mkdtemp(join(process.env.W5_ARTIFACT_ROOT, 'create-input-'));
    const projectKey = join(home, 'project'), lateProject = join(home, 'late-project');
    const native = createNativeCronProjectStorageProvider(), storage = native.create({ pilotHome: home, projectKey });
    const entered = barrier(), release = barrier(), overrides = new SessionConfigOverrides();
    const acquisitions: string[] = [], registrations: string[] = [], closes: string[] = [];
    let effects = 0;
    const provider = { ...native,
      create(input: Parameters<typeof native.create>[0]) { acquisitions.push(input.projectKey); return native.create(input); },
      async recordProjectKey(input: Parameters<typeof native.recordProjectKey>[0]) {
        registrations.push(input.projectKey); entered.release(); await release.promise;
        return native.recordProjectKey(input);
      } };
    const options = { pilotHome: home, config: defaultCronConfig(), sessionOverrides: overrides,
      uuid: () => 'original-create', cronStorageProvider: provider, logger: { info() {}, warn() {} } };
    const runtime = mode === 'runtime' ? createCronRuntime({ ...options, projectKey, skipToolCreation: true }) : undefined;
    const manager = mode !== 'runtime' ? createCronManager(options) : undefined;
    const owner = runtime ?? manager!;
    owner.bindAgentGateway({ async *submitTurn() { effects++; }, async abortTurn() { effects++; },
      async closeSession(input) { closes.push(input.sessionKey); } });
    const input = { projectKey, message: 'Original create', sessionKey: 'cli:original', channelKey: 'cli',
      schedule: { type: 'once' as const, runAt: '2099-01-01T00:00:00Z' } };
    const pending = mode === 'tool'
      ? manager!.getTools().find(tool => tool.name === 'cron_create')!.execute(input,
          { sessionId: 'cli:original', cwd: projectKey } as never).then(result => result.data as CronCreateResult)
      : owner.createTask(input);
    let saved: Awaited<ReturnType<typeof storage.taskStore.listTasks>> = [];
    try {
      if (mode !== 'runtime') await entered.promise;
      input.projectKey = lateProject; input.message = 'Later create'; input.sessionKey = 'cli:later';
      input.schedule.runAt = '2099-02-01T00:00:00Z';
      release.release();
      const result = await pending;
      saved = await storage.taskStore.listTasks();
      assert.equal(saved.length, 1); assert.equal(saved[0].taskId, result.task.taskId);
      assert.equal(saved[0].revision, 0); assert.equal(saved[0].status, 'scheduled');
      assert.equal((await native.create({ pilotHome: home, projectKey: lateProject }).taskStore.listTasks()).length, 0);
      assert.deepEqual(acquisitions, [projectKey]);
      assert.deepEqual(registrations, mode === 'runtime' ? [] : [projectKey]);
      assert.equal(effects, 0); assert.ok(overrides.get(saved[0].sessionKey));
      t.diagnostic(JSON.stringify({ mode, storageProject: projectKey, taskProject: saved[0].projectKey,
        message: saved[0].message, originSession: saved[0].originSessionKey,
        schedule: saved[0].schedule, effects, registeredProject: registrations[0] }));
    } finally { release.release(); await pending; await owner.stop(); }
    assert.equal(overrides.get(saved[0].sessionKey), undefined);
    assert.deepEqual(closes, [saved[0].sessionKey]);
    assert.deepEqual({ message: saved[0].message, projectKey: saved[0].projectKey,
      originSessionKey: saved[0].originSessionKey, schedule: saved[0].schedule },
    { message: 'Original create', projectKey, originSessionKey: 'cli:original',
      schedule: { type: 'once', runAt: '2099-01-01T00:00:00Z' } },
    'Create must retain the admitted command through deferred execution and project registration');
  });
}
