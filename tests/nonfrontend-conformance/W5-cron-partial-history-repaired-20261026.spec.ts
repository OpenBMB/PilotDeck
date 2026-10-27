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

test('W5 Cron native partial history append refuses successors and exposes source gaps in public scoped and global query', async t => {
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
  // A fresh writer must not acknowledge a successor over the damaged tail.
  await assert.rejects(new CronTaskStore(storage.paths).appendRun(next), error => (error as { code?: string }).code === 'SOURCE_INCOMPLETE');
  const raw = await readFile(storage.paths.runHistoryFile, 'utf8'), mtime = (await stat(storage.paths.runHistoryFile)).mtimeMs;
  assert.equal(raw, JSON.stringify(original) + '\n' + prefix);
  await assert.rejects(new CronTaskStore(storage.paths).listRuns(), error => (error as { code?: string }).code === 'SOURCE_INCOMPLETE');
  const manager = createCronManager({ config: defaultCronConfig(), pilotHome: home,
    cronStorageProvider: { ...native, create(input) { creates++; assert.equal(input.projectKey, projectKey); return storage; } } });
  manager.bindAgentGateway({ async *submitTurn() { effects++; }, async abortTurn() { effects++; }, async closeSession() { effects++; } });
  try {
    for (const input of [{ projectKey, includeHistory: true }, { includeHistory: true }]) {
      await assert.rejects(manager.listTasks(input), error => {
        const gap = error as { code: string; source: string; completeness: string; reason: string };
        return gap.code === 'SOURCE_INCOMPLETE' && gap.source === storage.paths.runHistoryFile
          && gap.completeness === 'incomplete' && gap.reason === 'unterminated_tail';
      });
    }
    assert.equal(await readFile(storage.paths.runHistoryFile, 'utf8'), raw);
    assert.equal((await stat(storage.paths.runHistoryFile)).mtimeMs, mtime);
    await assert.rejects(storage.taskStore.appendRun(later), error => (error as { code?: string }).code === 'SOURCE_INCOMPLETE');
    assert.equal(await readFile(storage.paths.runHistoryFile, 'utf8'), raw);
    await manager.stop();
    assert.equal(creates, 1); assert.equal(effects, 0);
    t.diagnostic(JSON.stringify({ attempts, exactRefusal: true, successorAcknowledged: false, originalSourcePreserved: true,
      scopedAndGlobal: 'SOURCE_INCOMPLETE', queryRepairs: false, freshStoreAppendAfterFailure: false, creates, effects }));
  } finally { await manager.stop(); }
});
