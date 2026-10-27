import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { defaultCronConfig } from '../../src/cron/config/parseCronConfig.js';
import { createCronRuntime } from '../../src/cron/runtime/CronRuntime.js';
import { CronTaskStore } from '../../src/cron/storage/CronTaskStore.js';
import { resolveCronPaths } from '../../src/cron/storage/CronPaths.js';
import { SessionConfigOverrides, UNATTENDED_SESSION_EXCLUDED_TOOLS } from '../../src/always-on/runtime/SessionConfigOverrides.js';

const deferred = () => { let resolve!: () => void; const promise = new Promise<void>(done => { resolve = done; }); return { promise, resolve }; };

test('W5 native Cron unknown persisted mode survives public run-now child but actual Fire uses unattended policy', async t => {
  assert.ok(process.env.W5_ARTIFACT_ROOT);
  const home = await mkdtemp(join(process.env.W5_ARTIFACT_ROOT, 'cron-persisted-mode-')), projectKey = join(home, 'project');
  await mkdir(projectKey);
  const paths = resolveCronPaths({ pilotHome: home, projectKey }); await mkdir(paths.projectDir, { recursive: true });
  const now = new Date('2026-10-25T00:00:00Z');
  const parent = { schemaVersion: 1, taskId: 'original', message: 'Original task', status: 'scheduled',
    schedule: { type: 'once', runAt: '2099-01-01T00:00:00Z' }, sessionKey: 'cron:original', channelKey: 'cron', projectKey,
    originSessionKey: 'origin-session', originChannelKey: 'origin-channel', revision: 7, mode: 'future_mode',
    createdAt: now.toISOString(), updatedAt: now.toISOString(), nextRunAt: '2099-01-01T00:00:00Z' };
  const bytes = JSON.stringify({ schemaVersion: 1, tasks: [parent] }); await writeFile(paths.tasksFile, bytes);
  const mtime = (await stat(paths.tasksFile)).mtimeMs;
  const store = new CronTaskStore(paths), overrides = new SessionConfigOverrides();
  let identities = 0; const entered = deferred(), release = deferred(), finished = deferred();
  const submissions: unknown[] = [], closes: string[] = [], deliveries: unknown[] = [];
  const runtime = createCronRuntime({ config: defaultCronConfig(), pilotHome: home, projectKey, store,
    now: () => now, uuid: () => ['child-original', 'run-original'][identities++], sessionOverrides: overrides,
    skipToolCreation: true, logger: { info() {}, warn() {} }, onResultDelivery(input) { deliveries.push(input); } });
  runtime.bindAgentGateway({ async *submitTurn(input) {
    submissions.push(input);
    assert.deepEqual(overrides.get(input.sessionKey), { permissionMode: 'bypassPermissions', bypassAvailable: true,
      canPrompt: false, excludeTools: [...UNATTENDED_SESSION_EXCLUDED_TOOLS] });
    entered.resolve(); await release.promise;
    yield { type: 'turn_completed', usage: {}, resultType: 'success', finishReason: 'completed' };
  }, async abortTurn() { assert.fail('Release original turn before stop'); }, async closeSession(input) {
    closes.push(input.sessionKey); if (input.sessionKey === 'cron:child-original') finished.resolve();
  } });
  try {
    const listed = await runtime.listTasks(); assert.equal(listed.tasks[0].mode, 'future_mode');
    assert.equal(await readFile(paths.tasksFile, 'utf8'), bytes); assert.equal((await stat(paths.tasksFile)).mtimeMs, mtime);
    assert.deepEqual(await runtime.runTaskNow({ taskId: 'original', projectKey }), { started: true, taskId: 'child-original' });
    const child = await store.getTask('child-original'); assert.ok(child); assert.equal(child.mode, 'future_mode');
    assert.equal(child.originSessionKey, 'origin-session'); assert.equal(child.originChannelKey, 'origin-channel');
    assert.equal((await store.getTask('original'))?.revision, 7);
    await runtime.runTickOnce(); await entered.promise;
    assert.equal((await store.getTask('child-original'))?.status, 'running');
    assert.equal((await store.getTask('child-original'))?.mode, 'future_mode');
    assert.deepEqual(submissions, [{ sessionKey: 'cron:child-original', channelKey: 'cron', projectKey,
      message: 'Original task', mode: 'bypassPermissions', runId: 'run-original', timeoutMs: 3600000 }]);
    release.resolve(); await finished.promise;
    await new Promise(resolve => setImmediate(resolve));
    await runtime.stop();
    assert.equal(overrides.get('cron:child-original'), undefined);
    assert.equal(await store.getTask('child-original'), undefined);
    const cold = await new CronTaskStore(paths).getTask('original'); assert.equal(cold?.mode, 'future_mode'); assert.equal(cold?.revision, 7);
    const history = await new CronTaskStore(paths).listRuns(); assert.equal(history.length, 1);
    assert.deepEqual({ taskId: history[0].taskId, runId: history[0].runId, sessionKey: history[0].sessionKey, outcome: history[0].outcome },
      { taskId: 'child-original', runId: 'run-original', sessionKey: 'cron:child-original', outcome: 'completed' });
    assert.deepEqual(closes, ['cron:child-original', 'cron:original']); assert.equal(deliveries.length, 1); assert.equal(identities, 2);
    t.diagnostic(JSON.stringify({ persistedMode: 'future_mode', childMode: child.mode, submittedMode: 'bypassPermissions',
      parentRevision: cold.revision, historyOutcome: history[0].outcome, submissions: submissions.length, closes, businessEffects: 0 }));
  } finally { release.resolve(); await runtime.stop(); }
});
