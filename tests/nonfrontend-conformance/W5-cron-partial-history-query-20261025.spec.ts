import assert from 'node:assert/strict';
import fs from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import { mkdtemp, readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { defaultCronConfig } from '../../src/cron/config/parseCronConfig.js';
import { createCronManager } from '../../src/cron/runtime/CronManager.js';
import { createNativeCronProjectStorageProvider } from '../../src/cron/runtime/CronProjectStorageProvider.js';
import { CronTaskStore } from '../../src/cron/storage/CronTaskStore.js';
import type { CronRunRecord } from '../../src/cron/protocol/types.js';

test('W5 Cron native partial history append hides acknowledged successor from public scoped and global query', async t => {
  assert.ok(process.env.W5_ARTIFACT_ROOT);
  const home = await mkdtemp(join(process.env.W5_ARTIFACT_ROOT, 'cron-partial-history-')), projectKey = join(home, 'project');
  const native = createNativeCronProjectStorageProvider(), storage = native.create({ pilotHome: home, projectKey });
  const record = (runId: string): CronRunRecord => ({ schemaVersion: 1, runId, taskId: 'task', sessionKey: 'original-session',
    projectKey, startedAt: '2026-10-25T00:00:00Z', finishedAt: '2026-10-25T00:00:01Z', outcome: 'completed' });
  const original = record('original'), next = record('acknowledged-next'), later = record('later');
  await storage.taskStore.appendRun(original);
  const append = fs.promises.appendFile, prefix = '{"schemaVersion":1,"runId":"partial';
  const refusal = Object.assign(new Error('original partial Cron history append refusal'), { code: 'EIO' });
  let attempts = 0, effects = 0, creates = 0;
  fs.promises.appendFile = (async (...args: Parameters<typeof fs.promises.appendFile>) => {
    if (String(args[0]) === storage.paths.runHistoryFile) { attempts++; await append(storage.paths.runHistoryFile, prefix); throw refusal; }
    return append(...args);
  }) as typeof fs.promises.appendFile;
  syncBuiltinESMExports();
  try { await assert.rejects(storage.taskStore.appendRun(record('failed')), error => error === refusal); }
  finally { fs.promises.appendFile = append; syncBuiltinESMExports(); }
  assert.equal(attempts, 1);
  // A fresh store acquiring the same native lock can append after the refusal.
  await new CronTaskStore(storage.paths).appendRun(next);
  const raw = await readFile(storage.paths.runHistoryFile, 'utf8'), mtime = (await stat(storage.paths.runHistoryFile)).mtimeMs;
  assert.equal(raw, JSON.stringify(original) + '\n' + prefix + JSON.stringify(next) + '\n');
  assert.deepEqual((await new CronTaskStore(storage.paths).listRuns()).map(run => run.runId), ['original']);
  const manager = createCronManager({ config: defaultCronConfig(), pilotHome: home,
    cronStorageProvider: { ...native, create(input) { creates++; assert.equal(input.projectKey, projectKey); return storage; } } });
  manager.bindAgentGateway({ async *submitTurn() { effects++; }, async abortTurn() { effects++; }, async closeSession() { effects++; } });
  try {
    for (const input of [{ projectKey, includeHistory: true }, { includeHistory: true }]) {
      const result = await manager.listTasks(input);
      assert.deepEqual(result.tasks, []); assert.deepEqual(result.recentRuns?.map(run => run.runId), ['original']);
    }
    assert.equal(await readFile(storage.paths.runHistoryFile, 'utf8'), raw);
    assert.equal((await stat(storage.paths.runHistoryFile)).mtimeMs, mtime);
    await storage.taskStore.appendRun(later);
    const after = await readFile(storage.paths.runHistoryFile, 'utf8'), afterMtime = (await stat(storage.paths.runHistoryFile)).mtimeMs;
    assert.equal(after, raw + JSON.stringify(later) + '\n');
    for (const input of [{ projectKey, includeHistory: true }, { includeHistory: true }]) {
      const result = await manager.listTasks(input);
      assert.deepEqual(result.recentRuns?.map(run => run.runId), ['later', 'original']);
      assert.equal(result.recentRuns?.some(run => run.runId === 'acknowledged-next'), false);
    }
    await manager.stop();
    assert.deepEqual((await new CronTaskStore(storage.paths).listRuns()).map(run => run.runId), ['later', 'original']);
    assert.equal(await readFile(storage.paths.runHistoryFile, 'utf8'), after);
    assert.equal((await stat(storage.paths.runHistoryFile)).mtimeMs, afterMtime);
    assert.equal(creates, 1); assert.equal(effects, 0);
    t.diagnostic(JSON.stringify({ attempts, exactRefusal: true, acknowledgedBytesPresent: true, acknowledgedRunReadable: false,
      scopedAndGlobal: ['later', 'original'], queryRepairs: false, freshStoreAppendAfterFailure: true, creates, effects }));
  } finally { await manager.stop(); }
});
