import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { createCronRuntime } from '../../src/cron/runtime/CronRuntime.js';
import { defaultCronConfig } from '../../src/cron/config/parseCronConfig.js';
import { resolveCronPaths } from '../../src/cron/storage/CronPaths.js';
import { createStandaloneAlwaysOnControl } from '../../src/always-on/runtime/createApplyHandler.js';
import { createNativeAlwaysOnProjectStorageProvider } from '../../src/always-on/runtime/AlwaysOnProjectStorageProvider.js';
import { SessionConfigOverrides } from '../../src/always-on/runtime/SessionConfigOverrides.js';
import type { AlwaysOnEventStore } from '../../src/always-on/storage/AlwaysOnEventStore.js';
import { RuntimeEntityStore } from '../../src/agent/runtime/observation/EntityTracking.js';
import { createEntityQuery } from '../../src/composition/entityQuery.js';

test('W5 3730 native automation successful observer emits remain confirmed through held flush-only refusal with explicit query gap', async t => {
  assert.ok(process.env.W5_ARTIFACT_ROOT);
  for (const refusal of [new Error('original flush-only refusal'), undefined]) {
    const home: string = await mkdtemp(join(process.env.W5_ARTIFACT_ROOT, 'native-flush-refusal-'));
    const projectKey = join(home, 'project'); await mkdir(projectKey);
    let entered!: () => void, rejectFlush!: (reason?: unknown) => void;
    const enteredFlush = new Promise<void>(resolve => { entered = resolve; });
    const flushGate = new Promise<void>((_resolve, reject) => { rejectFlush = reject; });
    const delivered: unknown[] = []; let flushes = 0, submits = 0, closes = 0;
    const sink = new RuntimeEntityStore(16, { emit(record) { delivered.push(structuredClone(record)); },
      async flush() { flushes++; entered(); await flushGate; } });
    const cron = createCronRuntime({ pilotHome: home, projectKey, config: defaultCronConfig(), entityObservationSink: sink,
      skipToolCreation: true, logger: { info() {}, warn() {} } });
    const storage = createNativeAlwaysOnProjectStorageProvider().create({ pilotHome: home, projectKey });
    const workspace = join(storage.paths.snapshotsDir, 'original'); await mkdir(workspace, { recursive: true });
    await storage.cycleStore.create({ runId: 'seed', projectKey, strategy: 'snapshot-copy', cwd: workspace, metadata: {} }, 'seed', 'cycle', new Date());
    const overrides = new SessionConfigOverrides(); let runId = '', sessionId = '';
    const control = createStandaloneAlwaysOnControl({ pilotHome: home, sessionOverrides: overrides, entityObservationSink: sink,
      alwaysOnStorageProvider: { create: () => storage }, agentGateway: {
        async *submitTurn(input) { submits++; runId = input.runId; sessionId = input.sessionKey;
          yield { type: 'turn_completed', usage: {}, resultType: 'success', finishReason: 'completed' }; },
        async abortTurn() { assert.fail('No abort'); }, async closeSession(input) { closes++; assert.equal(input.sessionKey, sessionId); },
      } });
    cron.bindAgentGateway({ async *submitTurn() { assert.fail('Future task must not submit'); },
      async abortTurn() { assert.fail('No Cron abort'); }, async closeSession() { assert.fail('No Cron session'); } });
    try {
      const { task } = await cron.createTask({ projectKey, message: 'original', schedule: { type: 'once', runAt: '2099-01-01T00:00:00Z' } });
      const result = await control.applyCycle({ projectKey, workCycleId: 'cycle', projectName: 'Original' });
      await control.stop();
      assert.equal(result.error, undefined); assert.equal(task.revision, 0);
      assert.equal((await storage.cycleStore.getRecord('cycle'))?.status, 'active');
      assert.deepEqual((await (storage.eventStore as AlwaysOnEventStore).readEvents()).map(e => e.phase).sort(), ['apply_completed', 'apply_started']);
      assert.equal(overrides.get(sessionId), undefined); assert.equal(existsSync(storage.paths.discoveryLockFile), false);
      assert.deepEqual({ emits: delivered.length, flushes, submits, closes }, { emits: 2, flushes: 0, submits: 1, closes: 1 });
      const inputs = [{ projectId: projectKey, sessionId: task.sessionKey, entityType: 'cron.task', entityId: task.taskId },
        { projectId: projectKey, sessionId, entityType: 'always-on.phase', entityId: runId }];
      const query = createEntityQuery({ authorize: async input => ({ projectId: input.projectId!, sessionId: input.sessionId }),
        resolve: async scope => [sink.source(scope)] });
      const files = [resolveCronPaths({ pilotHome: home, projectKey }).tasksFile, storage.paths.cycleIndexFile, storage.paths.eventsFile];
      const snapshot = async () => Promise.all(files.map(async file => ({ bytes: await readFile(file), mtime: (await stat(file)).mtimeMs })));
      const before = await snapshot(), records = inputs.map(input => sink.query(input).records);
      const checkPages = async (failed: boolean) => {
        for (const [index, input] of inputs.entries()) {
          const page = await query({ ...input, sourceId: 'runtime-live', limit: 10 });
          assert.equal(page.records.length, 1); assert.equal(page.durability, 'memory');
          assert.equal(page.completeness, failed ? 'incomplete' : 'process_local');
          assert.equal(page.reasons.includes('downstream_failed'), failed);
          assert.ok(page.reasons.includes('memory_history_process_local'));
          assert.equal((page.records[0].data.entityChange as { phase: string }).phase, 'confirmed');
          assert.deepEqual(sink.query(input).records, records[index]);
        }
      };
      await checkPages(false);
      let settled = false;
      const flushing = sink.flush().then(() => { settled = true; });
      await enteredFlush; await new Promise<void>(resolve => setImmediate(resolve));
      assert.equal(settled, false); await checkPages(false); assert.deepEqual(await snapshot(), before);
      rejectFlush(refusal); await flushing; assert.equal(settled, true);
      await checkPages(true); await checkPages(true);
      assert.deepEqual(await snapshot(), before);
      assert.deepEqual(delivered, records.flat());
      assert.deepEqual({ emits: delivered.length, flushes, submits, closes }, { emits: 2, flushes: 1, submits: 1, closes: 1 });
      t.diagnostic(JSON.stringify({ rejection: refusal === undefined ? 'undefined' : 'Error', successfulEmits: 2,
        heldFlushPending: true, postRefusalGap: true, nativeBytesAndMtimesStable: true, replay: 0 }));
    } finally { rejectFlush(refusal); await control.stop(); await cron.stop(); }
  }
});
