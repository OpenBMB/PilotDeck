import assert from 'node:assert/strict';
import fs from 'node:fs';
import { mkdir, mkdtemp, readFile, rename, rmdir, stat } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { resolveAlwaysOnPaths } from '../../src/always-on/storage/AlwaysOnPaths.js';
import { AlwaysOnRunHistoryService } from '../../src/always-on/web/AlwaysOnRunHistoryService.js';

async function snapshot(file: string) { return { bytes: await readFile(file), mtime: (await stat(file, { bigint: true })).mtimeNs }; }
async function fixture() {
  assert.ok(process.env.W5_ARTIFACT_ROOT);
  const home = await mkdtemp(join(process.env.W5_ARTIFACT_ROOT, 'ao-history-merge-refusal-'));
  const projectKey = join(home, 'project'), paths = resolveAlwaysOnPaths({ pilotHome: home, projectKey });
  let logReads = 0;
  const makeService = () => new AlwaysOnRunHistoryService({ paths: { getAlwaysOnRoot(root) { assert.equal(root, projectKey); return paths.projectDir; } },
    logs: { async getAlwaysOnRunLog() { logReads++; return { content: '', truncated: false, size: 0 }; } } });
  const completed = { runId: 'original-run', kind: 'plan', sourceId: 'original-plan', title: 'Original', status: 'completed',
    timestamp: '2026-10-25T03:00:02Z', startedAt: '2026-10-25T03:00:00Z', finishedAt: '2026-10-25T03:00:02Z',
    output: 'Original terminal output', metadata: { original: true } };
  await makeService().appendRunEvent(projectKey, completed);
  return { projectKey, paths, makeService, completed, logReads: () => logReads };
}

test('W5 AO public history merges duplicate terminal and older queued by append order then hides unknown only from list', async t => {
  const f = await fixture();
  const first = await f.makeService().getRunHistoryDetail(f.projectKey, 'original-run');
  assert.equal(first.status, 'completed'); assert.equal(first.outputLog, 'Original terminal output');
  await f.makeService().appendRunEvent(f.projectKey, f.completed);
  const duplicate = await f.makeService().getRunHistoryDetail(f.projectKey, 'original-run');
  assert.equal(duplicate.status, 'completed');
  assert.equal(duplicate.outputLog, 'Original terminal output\n\nOriginal terminal output');
  assert.equal((await f.makeService().getRunHistory(f.projectKey)).runs.length, 1);
  await f.makeService().appendRunEvent(f.projectKey, { ...f.completed, status: 'queued', timestamp: '2026-10-25T02:59:59Z',
    startedAt: undefined, finishedAt: undefined, output: undefined, metadata: { lateOld: true } });
  const regressed = await f.makeService().getRunHistoryDetail(f.projectKey, 'original-run');
  assert.equal(regressed.status, 'queued'); assert.equal(regressed.metadata.finishedAt, '2026-10-25T03:00:02.000Z');
  assert.equal(regressed.outputLog, duplicate.outputLog);
  assert.equal(regressed.metadata.original, true); assert.equal(regressed.metadata.lateOld, true);
  assert.equal((await f.makeService().getRunHistory(f.projectKey)).runs[0].status, 'queued');
  await f.makeService().appendRunEvent(f.projectKey, { ...f.completed, status: 'unknown', timestamp: '2026-10-25T03:00:03Z',
    output: undefined, finishedAt: undefined });
  const beforeQuery = await snapshot(f.paths.runHistoryFile);
  assert.deepEqual(await f.makeService().getRunHistory(f.projectKey), { runs: [] });
  const unknown = await f.makeService().getRunHistoryDetail(f.projectKey, 'original-run');
  assert.equal(unknown.status, 'unknown'); assert.equal(unknown.outputLog, duplicate.outputLog);
  assert.equal(unknown.metadata.finishedAt, '2026-10-25T03:00:02.000Z');
  assert.deepEqual(await snapshot(f.paths.runHistoryFile), beforeQuery);
  assert.equal(beforeQuery.bytes.toString().trim().split('\n').length, 4);
  t.diagnostic(JSON.stringify({ durableLines: 4, listRecordsBeforeUnknown: 1, duplicateTerminalOutputCopies: 2,
    olderQueuedRegressesStatus: true, terminalFinishedAtRetained: true, unknownListCount: 0, unknownDetailAvailable: true,
    queryRewrite: false, boundary: 'Actual history append/list/detail only;no Gateway business retry,delivery ordering contract or durable event-id dedup guarantee inferred' }));
});

test('W5 AO public history list and detail preserve native directory read refusal and exact undefined without fallback', async t => {
  const f = await fixture(), original = await snapshot(f.paths.runHistoryFile), backup = f.paths.runHistoryFile + '.fixture-backup';
  await rename(f.paths.runHistoryFile, backup); await mkdir(f.paths.runHistoryFile);
  try {
    await assert.rejects(f.makeService().getRunHistory(f.projectKey), { code: 'EISDIR' });
    await assert.rejects(f.makeService().getRunHistoryDetail(f.projectKey, 'original-run'), { code: 'EISDIR' });
    assert.equal(f.logReads(), 0); assert.deepEqual(await snapshot(backup), original);
  } finally { await rmdir(f.paths.runHistoryFile); await rename(backup, f.paths.runHistoryFile); }
  const nativeRead = fs.promises.readFile; let refusals = 0;
  fs.promises.readFile = (async (...args: Parameters<typeof fs.promises.readFile>) => {
    if (String(args[0]) === f.paths.runHistoryFile) { refusals++; throw undefined; }
    return nativeRead(...args);
  }) as typeof fs.promises.readFile;
  try {
    for (const query of [() => f.makeService().getRunHistory(f.projectKey), () => f.makeService().getRunHistoryDetail(f.projectKey, 'original-run')]) {
      const result = await query().then(() => ({ rejected: false, reason: null as unknown }), reason => ({ rejected: true, reason }));
      assert.equal(result.rejected, true); assert.equal(result.reason, undefined);
    }
    assert.equal(refusals, 2); assert.equal(f.logReads(), 0);
  } finally { fs.promises.readFile = nativeRead; }
  assert.deepEqual(await snapshot(f.paths.runHistoryFile), original);
  assert.deepEqual((await f.makeService().getRunHistory(f.projectKey)).runs.map(run => run.runId), ['original-run']);
  assert.equal((await f.makeService().getRunHistoryDetail(f.projectKey, 'original-run')).outputLog, 'Original terminal output');
  assert.equal(f.logReads(), 1); assert.deepEqual(await snapshot(f.paths.runHistoryFile), original);
  t.diagnostic(JSON.stringify({ nativeEisdirRefusals: 2, exactUndefinedRefusals: refusals, fallbackLogReadsDuringRefusals: 0,
    explicitRetryListAndDetail: true, originalBytesAndNsMtimeRetained: true, effects: 0 }));
});
