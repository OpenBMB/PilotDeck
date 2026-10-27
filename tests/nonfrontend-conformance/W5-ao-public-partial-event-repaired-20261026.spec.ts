import assert from 'node:assert/strict';
import fs, { existsSync } from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import { mkdir, mkdtemp, readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { createStandaloneAlwaysOnControl } from '../../src/always-on/runtime/createApplyHandler.js';
import { createNativeAlwaysOnProjectStorageProvider } from '../../src/always-on/runtime/AlwaysOnProjectStorageProvider.js';
import { AlwaysOnEventStore } from '../../src/always-on/storage/AlwaysOnEventStore.js';
import { SessionConfigOverrides } from '../../src/always-on/runtime/SessionConfigOverrides.js';
import { RuntimeEntityStore } from '../../src/agent/runtime/observation/EntityTracking.js';
import { createEntityQuery } from '../../src/composition/entityQuery.js';
import type { AlwaysOnPhaseEvent } from '../../src/always-on/protocol/types.js';

test('W5 native public AO apply keeps advisory success but refuses corrupt source reads and successor append', async t => {
  assert.ok(process.env.W5_ARTIFACT_ROOT);
  const home = await mkdtemp(join(process.env.W5_ARTIFACT_ROOT, 'ao-public-partial-event-'));
  const projectKey = join(home, 'project'); await mkdir(projectKey);
  const storage = createNativeAlwaysOnProjectStorageProvider().create({ pilotHome: home, projectKey });
  const workspace = join(storage.paths.snapshotsDir, 'original'); await mkdir(workspace, { recursive: true });
  await storage.cycleStore.create({ runId: 'seed', projectKey, strategy: 'snapshot-copy', cwd: workspace,
    metadata: {} }, 'seed', 'cycle', new Date('2026-10-25T00:00:00Z'));
  const cycleBefore = await readFile(storage.paths.cycleIndexFile);
  const overrides = new SessionConfigOverrides(), sink = new RuntimeEntityStore();
  const gaps: unknown[] = [];
  const nativeAppend = fs.promises.appendFile;
  const refusal = Object.assign(new Error('controlled native partial event append'), { code: 'EIO' });
  const prefix = '{"schemaVersion":1,"eventId":"partial';
  let written!: () => void;
  const partialWritten = new Promise<void>(resolve => { written = resolve; });
  const attempts: AlwaysOnPhaseEvent[] = [], acknowledged: AlwaysOnPhaseEvent[] = [];
  let submits = 0, closes = 0, runId = '', sessionKey = '';
  fs.promises.appendFile = (async (...args: Parameters<typeof fs.promises.appendFile>) => {
    if (String(args[0]) !== storage.paths.eventsFile) return nativeAppend(...args);
    const event = JSON.parse(String(args[1])) as AlwaysOnPhaseEvent;
    attempts.push(event);
    if (event.phase === 'apply_started') {
      await nativeAppend(storage.paths.eventsFile, prefix);
      written();
      throw refusal;
    }
    await nativeAppend(...args);
    acknowledged.push(event);
  }) as typeof fs.promises.appendFile;
  syncBuiltinESMExports();
  const control = createStandaloneAlwaysOnControl({ pilotHome: home, sessionOverrides: overrides,
    entityObservationSink: { emit(record) { sink.emit(record); if (record.name === 'always-on.phase.source-incomplete') gaps.push(record); } }, alwaysOnStorageProvider: { create: () => storage },
    agentGateway: { async *submitTurn(input) {
      submits++; runId = input.runId; sessionKey = input.sessionKey;
      await partialWritten;
      yield { type: 'turn_completed', usage: {}, resultType: 'success', finishReason: 'completed' };
    }, async abortTurn() { assert.fail('No abort expected'); },
    async closeSession(input) { closes++; assert.equal(input.sessionKey, sessionKey); } },
  });
  try {
    const result = await control.applyCycle({ projectKey, workCycleId: 'cycle', projectName: 'Original' });
    await control.stop();
    assert.equal(result.error, undefined); assert.equal(result.sessionKey, sessionKey);
    assert.deepEqual(attempts.map(event => event.phase), ['apply_started']);
    assert.deepEqual(acknowledged.map(event => event.phase), []);
    assert.equal(new Set(attempts.map(event => event.runId)).size, 1);
    assert.equal(attempts[0].runId + '.apply', runId);
    assert.equal(new Set(attempts.map(event => event.eventId)).size, 1);
    assert.equal(submits, 1); assert.equal(closes, 1);
    assert.equal(overrides.get(sessionKey), undefined);
    assert.equal(existsSync(storage.paths.discoveryLockFile), false);
    assert.equal((await storage.cycleStore.getRecord('cycle'))?.status, 'active');
    assert.deepEqual(await readFile(storage.paths.cycleIndexFile), cycleBefore);
    const cycleMtime = (await stat(storage.paths.cycleIndexFile)).mtimeMs;
    const raw = await readFile(storage.paths.eventsFile, 'utf8'), mtime = (await stat(storage.paths.eventsFile)).mtimeMs;
    assert.equal(raw, prefix);
    const query = createEntityQuery({ authorize: async input => ({ projectId: input.projectId!, sessionId: input.sessionId }),
      resolve: async scope => [sink.source(scope)] });
    for (let attempt = 0; attempt < 2; attempt++) {
      await assert.rejects(new AlwaysOnEventStore(storage.paths).readEvents(), error => {
        const gap = error as { code: string; source: string; reason: string };
        return gap.code === 'SOURCE_INCOMPLETE' && gap.source === storage.paths.eventsFile && gap.reason === 'unterminated_tail';
      });
      assert.equal(gaps.length, 2);
      const page = await query({ projectId: projectKey, sessionId: sessionKey, sourceId: 'runtime-live',
        entityType: 'always-on.phase', entityId: runId });
      assert.equal(page.records.length, 1); assert.equal(page.completeness, 'process_local');
      assert.equal(page.durability, 'memory');
      assert.equal((page.records[0].data.entityChange as { phase: string }).phase, 'confirmed');
      assert.ok(page.reasons.includes('memory_history_process_local'));
      assert.equal(page.reasons.includes('downstream_failed'), false);
      assert.equal(await readFile(storage.paths.eventsFile, 'utf8'), raw);
      assert.equal((await stat(storage.paths.eventsFile)).mtimeMs, mtime);
      assert.deepEqual(await readFile(storage.paths.cycleIndexFile), cycleBefore);
      assert.equal((await stat(storage.paths.cycleIndexFile)).mtimeMs, cycleMtime);
    }
    assert.equal(attempts.length, 1); assert.equal(submits, 1); assert.equal(closes, 1);
    t.diagnostic(JSON.stringify({ publicSuccess: true, nativeAppendAttempts: 1, acknowledgedCompletion: false,
      acknowledgedCompletionReadable: false, sourceGapVisible: true, successorAppendRefused: true, liveConfirmed: true, liveCompleteness: 'process_local', automaticReplay: 0 }));
  } finally {
    written();
    await control.stop();
    fs.promises.appendFile = nativeAppend; syncBuiltinESMExports();
  }
});
