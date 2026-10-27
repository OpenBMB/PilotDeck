import assert from 'node:assert/strict';
import { mkdtemp, readFile, writeFile, stat } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { AlwaysOnRunHistoryService } from '../../src/always-on/web/AlwaysOnRunHistoryService.js';
import { DiscoveryReportStore } from '../../src/always-on/storage/DiscoveryReportStore.js';
import { resolveAlwaysOnPaths } from '../../src/always-on/storage/AlwaysOnPaths.js';

test('W5 AO native history source refuses malformed and unterminated tails without hiding prior records or acknowledging successors', async () => {
  assert.ok(process.env.W5_ARTIFACT_ROOT);
  const home = await mkdtemp(join(process.env.W5_ARTIFACT_ROOT, 'ao-history-gap-')), projectKey = join(home, 'project');
  const paths = resolveAlwaysOnPaths({ pilotHome: home, projectKey });
  const report = new DiscoveryReportStore(paths);
  const service = new AlwaysOnRunHistoryService({ paths: { getAlwaysOnRoot: () => paths.projectDir },
    logs: { async getAlwaysOnRunLog() { return { content: '', truncated: false, size: 0 }; } } });
  const original = { runId: 'original', kind: 'plan', sourceId: 'plan', title: 'Original', status: 'completed', timestamp: '2026-10-26T00:00:00Z' };
  await service.appendRunEvent(projectKey, original);
  assert.deepEqual((await service.getRunHistory(projectKey)).runs.map(row => row.runId), ['original']);
  const prefix = await readFile(paths.runHistoryFile, 'utf8');
  for (const tail of ['{"partial', '{broken}\n']) {
    await writeFile(paths.runHistoryFile, prefix + tail);
    const bytes = await readFile(paths.runHistoryFile), mtime = (await stat(paths.runHistoryFile)).mtimeMs;
    const gap = (error: unknown) => {
      const value = error as { code: string; source: string; completeness: string };
      return value.code === 'SOURCE_INCOMPLETE' && value.source === paths.runHistoryFile && value.completeness === 'incomplete';
    };
    await assert.rejects(service.getRunHistory(projectKey), gap);
    await assert.rejects(service.getRunHistoryDetail(projectKey, 'original'), gap);
    await assert.rejects(service.appendRunEvent(projectKey, { ...original, runId: 'later' }), gap);
    await assert.rejects(report.appendHistory({ schemaVersion: 1, runId: 'native', startedAt: original.timestamp, outcome: 'failed' }), gap);
    assert.deepEqual(await readFile(paths.runHistoryFile), bytes);
    assert.equal((await stat(paths.runHistoryFile)).mtimeMs, mtime);
  }
});
