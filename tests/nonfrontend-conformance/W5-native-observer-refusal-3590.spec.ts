import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { createCronRuntime } from '../../src/cron/runtime/CronRuntime.js';
import { defaultCronConfig } from '../../src/cron/config/parseCronConfig.js';
import { resolveCronPaths } from '../../src/cron/storage/CronPaths.js';
import { CronTaskStore } from '../../src/cron/storage/CronTaskStore.js';
import { createStandaloneAlwaysOnControl } from '../../src/always-on/runtime/createApplyHandler.js';
import { createNativeAlwaysOnProjectStorageProvider } from '../../src/always-on/runtime/AlwaysOnProjectStorageProvider.js';
import { SessionConfigOverrides } from '../../src/always-on/runtime/SessionConfigOverrides.js';
import type { AlwaysOnEventStore } from '../../src/always-on/storage/AlwaysOnEventStore.js';
import { RuntimeEntityStore } from '../../src/agent/runtime/observation/EntityTracking.js';
import { createEntityQuery } from '../../src/composition/entityQuery.js';

test('W5 3590 native Cron and standalone apply retain durable receipts while downstream refusal stays an explicit query gap', async () => {
  assert.ok(process.env.W5_ARTIFACT_ROOT);
  const home = await mkdtemp(join(process.env.W5_ARTIFACT_ROOT, 'native-observer-refusal-')), projectKey = join(home, 'project');
  await mkdir(projectKey);
  const refusal = new Error('original downstream refusal'); let emits = 0, flushes = 0, submits = 0, closes = 0;
  const sink = new RuntimeEntityStore(16, { emit() { emits++; throw refusal; }, async flush() { flushes++; throw refusal; } });
  const cron = createCronRuntime({ pilotHome: home, projectKey, config: defaultCronConfig(), entityObservationSink: sink,
    skipToolCreation: true, logger: { info() {}, warn() {} } });
  const storage = createNativeAlwaysOnProjectStorageProvider().create({ pilotHome: home, projectKey });
  const workspace = join(storage.paths.snapshotsDir, 'original'); await mkdir(workspace, { recursive: true });
  await storage.cycleStore.create({ runId: 'seed', projectKey, strategy: 'snapshot-copy', cwd: workspace, metadata: {} }, 'seed', 'cycle', new Date());
  const overrides = new SessionConfigOverrides(); let applyRun = '', applySession = '';
  const control = createStandaloneAlwaysOnControl({ pilotHome: home, sessionOverrides: overrides, entityObservationSink: sink,
    alwaysOnStorageProvider: { create: () => storage }, agentGateway: {
      async *submitTurn(input) { submits++; applyRun = input.runId; applySession = input.sessionKey;
        yield { type: 'turn_completed', usage: {}, resultType: 'success', finishReason: 'completed' }; },
      async abortTurn() { assert.fail('No abort'); }, async closeSession(input) { closes++; assert.equal(input.sessionKey, applySession); },
    } });
  cron.bindAgentGateway({ async *submitTurn() { assert.fail('Future Cron task must not run'); }, async abortTurn() { assert.fail('No Cron abort'); },
    async closeSession() { assert.fail('No Cron session acquired'); } });
  try {
    const { task } = await cron.createTask({ projectKey, message: 'original', schedule: { type: 'once', runAt: '2099-01-01T00:00:00Z' } });
    assert.equal(task.revision, 0);
    const applied = await control.applyCycle({ projectKey, workCycleId: 'cycle', projectName: 'Original' });
    assert.equal(applied.error, undefined); assert.equal(applied.sessionKey, applySession);
    await control.stop();
    assert.equal((await storage.cycleStore.getRecord('cycle'))?.status, 'active');
    assert.equal((await new CronTaskStore(resolveCronPaths({ pilotHome: home, projectKey })).getTask(task.taskId))?.revision, 0);
    assert.deepEqual((await (storage.eventStore as AlwaysOnEventStore).readEvents()).map(e => e.phase).sort(), ['apply_completed', 'apply_started']);
    assert.equal(submits, 1); assert.equal(closes, 1); assert.equal(overrides.get(applySession), undefined);
    assert.equal(existsSync(storage.paths.discoveryLockFile), false); assert.equal(emits, 2);
    const inputs = [
      { projectId: projectKey, sessionId: task.sessionKey, entityType: 'cron.task', entityId: task.taskId },
      { projectId: projectKey, sessionId: applySession, entityType: 'always-on.phase', entityId: applyRun },
    ];
    const files = [resolveCronPaths({ pilotHome: home, projectKey }).tasksFile, storage.paths.cycleIndexFile, storage.paths.eventsFile];
    const snapshot = async () => Promise.all(files.map(async file => ({ bytes: await readFile(file, 'utf8'), mtime: (await stat(file)).mtimeMs })));
    const before = await snapshot(), records = inputs.map(input => sink.query(input).records);
    await sink.flush(); assert.equal(flushes, 1);
    const query = createEntityQuery({ authorize: async input => ({ projectId: input.projectId!, sessionId: input.sessionId }),
      resolve: async scope => [sink.source(scope)] });
    for (const [index, input] of inputs.entries()) {
      const page = await query({ ...input, sourceId: 'runtime-live', limit: 10 });
      assert.equal(page.records.length, 1); assert.equal(page.durability, 'memory'); assert.equal(page.completeness, 'incomplete');
      assert.ok(page.reasons.includes('downstream_failed')); assert.ok(page.reasons.includes('memory_history_process_local'));
      assert.equal((page.records[0].data.entityChange as { phase: string }).phase, 'confirmed');
      assert.deepEqual(sink.query(input).records, records[index]);
    }
    assert.deepEqual(await snapshot(), before); assert.equal(emits, 2); assert.equal(flushes, 1); assert.equal(submits, 1); assert.equal(closes, 1);
  } finally { await control.stop(); await cron.stop(); }
});
