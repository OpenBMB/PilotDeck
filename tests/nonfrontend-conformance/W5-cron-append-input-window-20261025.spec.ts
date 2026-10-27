import assert from 'node:assert/strict';
import fs from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import { mkdtemp, readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { resolveCronPaths, cronRunEventsPath } from '../../src/cron/storage/CronPaths.js';
import { withCronStoreLock } from '../../src/cron/storage/CronStoreLock.js';
import { CronTaskStore } from '../../src/cron/storage/CronTaskStore.js';
import type { CronRunRecord } from '../../src/cron/protocol/types.js';
import type { GatewayEvent } from '../../src/gateway/protocol/types.js';

function gate() { let resolve!: () => void; return { promise: new Promise<void>(done => { resolve = done; }), resolve: () => resolve() }; }

test('W5 Cron native queued history and event appends serialize late caller input under original store lock', async t => {
  assert.ok(process.env.W5_ARTIFACT_ROOT);
  const home = await mkdtemp(join(process.env.W5_ARTIFACT_ROOT, 'cron-append-input-'));
  const projectKey = join(home, 'project'), paths = resolveCronPaths({ pilotHome: home, projectKey });
  const entered = gate(), release = gate();
  const owner = withCronStoreLock(paths.rootDir, async () => { entered.resolve(); await release.promise; });
  const ownerObserved = Promise.allSettled([owner]); await entered.promise;
  const record: CronRunRecord = { schemaVersion: 1, runId: 'original-parent', taskId: 'original-task',
    sessionKey: 'cron:original-task', projectKey, startedAt: '2026-10-25T03:00:00Z', outcome: 'failed',
    error: { code: 'original', message: 'Original' } };
  const event: GatewayEvent = { type: 'assistant_text_delta', runId: 'original-parent', text: 'Original' };
  const originalRecord = structuredClone(record), originalEvent = structuredClone(event);
  const admitted = gate(), nativeRealpath = fs.promises.realpath; let queuedPaths = 0;
  fs.promises.realpath = (async (...args: Parameters<typeof fs.promises.realpath>) => {
    const path = await nativeRealpath(...args);
    if (String(args[0]) === paths.rootDir && ++queuedPaths === 2) admitted.resolve();
    return path;
  }) as typeof fs.promises.realpath;
  syncBuiltinESMExports();
  const pending = [new CronTaskStore(paths).appendRun(record), new CronTaskStore(paths).appendRunEvent('original-parent', event)];
  const observed = Promise.allSettled(pending);
  try {
    await admitted.promise; await new Promise(done => setImmediate(done));
    assert.equal(fs.existsSync(paths.runHistoryFile), false);
    assert.equal(fs.existsSync(cronRunEventsPath(paths, 'original-parent')), false);
    record.runId = 'late-parent'; record.taskId = 'late-task'; record.sessionKey = 'cron:late-task';
    record.projectKey = join(home, 'other-project'); record.outcome = 'completed'; record.error!.message = 'Late';
    event.runId = 'late-parent'; event.text = 'Late text';
    release.resolve(); await owner; await Promise.all(pending);
    fs.promises.realpath = nativeRealpath; syncBuiltinESMExports();
    const historyBytes = await readFile(paths.runHistoryFile), eventFile = cronRunEventsPath(paths, 'original-parent');
    const eventBytes = await readFile(eventFile), historyMtime = (await stat(paths.runHistoryFile, { bigint: true })).mtimeNs;
    const eventMtime = (await stat(eventFile, { bigint: true })).mtimeNs;
    assert.deepEqual(JSON.parse(historyBytes.toString()), record); assert.notDeepEqual(record, originalRecord);
    assert.deepEqual(JSON.parse(eventBytes.toString()), { schemaVersion: 1, runId: 'original-parent', event });
    assert.notDeepEqual(event, originalEvent); assert.equal(fs.existsSync(cronRunEventsPath(paths, 'late-parent')), false);
    const cold = await new CronTaskStore(paths).listRuns(); assert.deepEqual(cold, [{ ...record, finishedAt: undefined }]);
    await withCronStoreLock(paths.rootDir, async () => undefined);
    assert.ok((await readFile(paths.runHistoryFile)).equals(historyBytes)); assert.ok((await readFile(eventFile)).equals(eventBytes));
    assert.equal((await stat(paths.runHistoryFile, { bigint: true })).mtimeNs, historyMtime);
    assert.equal((await stat(eventFile, { bigint: true })).mtimeNs, eventMtime);
    t.diagnostic(JSON.stringify({ queuedNativeLockAdmissions: queuedPaths, preReleaseWrites: 0, lateHistoryRunId: cold[0].runId,
      outerEventRunId: 'original-parent', nestedEventRunId: event.runId, destinationRetained: true,
      nativeLockReacquired: true, coldQueryPreservesBytesAndNsMtime: true,
      boundary: 'Original in-process SQLite store lock held;actual native append callers mutated before release. No actual CronFire event mutation,Gateway/wire authority bypass,new multi-process CAS or business effect claim' }));
  } finally {
    release.resolve(); await ownerObserved; await observed;
    fs.promises.realpath = nativeRealpath; syncBuiltinESMExports();
  }
});
