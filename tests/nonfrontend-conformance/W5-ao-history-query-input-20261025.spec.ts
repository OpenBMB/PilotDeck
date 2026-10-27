import assert from 'node:assert/strict';
import fs from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import { mkdir, mkdtemp, readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { resolveAlwaysOnPaths } from '../../src/always-on/storage/AlwaysOnPaths.js';
import { AlwaysOnRunHistoryService } from '../../src/always-on/web/AlwaysOnRunHistoryService.js';

const deferred = () => { let resolve!: () => void; const promise = new Promise<void>(done => { resolve = done; }); return { promise, resolve }; };

for (const boundary of ['limit', 'projectName'] as const) {
  test(`W5 AO public history query consumes caller ${boundary} mutation after held native read`, async t => {
    assert.ok(process.env.W5_ARTIFACT_ROOT);
    const home = await mkdtemp(join(process.env.W5_ARTIFACT_ROOT, 'ao-history-input-')), projectKey = join(home, 'project');
    await mkdir(projectKey);
    const paths = resolveAlwaysOnPaths({ pilotHome: home, projectKey }), calls: unknown[] = [];
    const service = new AlwaysOnRunHistoryService({ paths: { getAlwaysOnRoot(input) { assert.equal(input, projectKey); return paths.projectDir; } },
      logs: { async getAlwaysOnRunLog(root, runId) { calls.push({ log: [root, runId] }); return { content: '', truncated: false, size: 0 }; } },
      sessionMessages: { async getSessionMessages(projectName, sessionId, options) { calls.push({ projectName, sessionId, options }); return { messages: [] }; } } });
    for (const [runId, startedAt] of [['first', '2026-10-25T00:00:00Z'], ['second', '2026-10-25T00:00:01Z']]) {
      await service.appendRunEvent(projectKey, { runId, kind: 'plan', sourceId: 'original-plan', title: runId,
        status: 'completed', timestamp: startedAt, startedAt, sessionId: 'original-session', relativeTranscriptPath: 'original.jsonl' });
    }
    const before = { bytes: await readFile(paths.runHistoryFile), mtime: (await stat(paths.runHistoryFile)).mtimeMs };
    const entered = deferred(), release = deferred(), nativeRead = fs.promises.readFile;
    let reads = 0;
    fs.promises.readFile = (async (...args: Parameters<typeof fs.promises.readFile>) => {
      if (String(args[0]) === paths.runHistoryFile && ++reads === 1) { entered.resolve(); await release.promise; }
      return nativeRead(...args);
    }) as typeof fs.promises.readFile;
    syncBuiltinESMExports();
    const listOptions = { limit: 1 }, detailOptions = { projectName: 'original-project-name' };
    const pending = boundary === 'limit' ? service.getRunHistory(projectKey, listOptions) : service.getRunHistoryDetail(projectKey, 'second', detailOptions);
    const observed = Promise.allSettled([pending]);
    try {
      await entered.promise; assert.deepEqual(calls, []);
      if (boundary === 'limit') listOptions.limit = 2; else detailOptions.projectName = 'late-project-name';
      release.resolve(); const result = await pending;
      if (boundary === 'limit') {
        assert.ok('runs' in result); assert.deepEqual(result.runs.map(run => run.runId), ['second', 'first']);
        assert.deepEqual((await service.getRunHistory(projectKey, { limit: 1 })).runs.map(run => run.runId), ['second']);
        assert.deepEqual(calls, []);
      } else {
        assert.ok('runId' in result); assert.equal(result.runId, 'second');
        assert.deepEqual(calls, [{ projectName: 'late-project-name', sessionId: 'original-session', options: {
          limit: null, offset: 0, sessionKind: null, parentSessionId: undefined, relativeTranscriptPath: 'original.jsonl',
        } }, { log: [projectKey, 'second'] }]);
      }
      assert.deepEqual(await nativeRead(paths.runHistoryFile), before.bytes);
      assert.equal((await stat(paths.runHistoryFile)).mtimeMs, before.mtime);
      t.diagnostic(JSON.stringify({ boundary, heldStage: 'native readRecords readFile', callerMutationConsumed: true,
        lateListCount: boundary === 'limit' ? 2 : undefined, lateReaderProjectName: boundary === 'projectName' ? 'late-project-name' : undefined,
        originalRunSessionRetained: true, nativeRewrite: false, externalReaderEffects: 0 }));
    } finally { release.resolve(); await observed; fs.promises.readFile = nativeRead; syncBuiltinESMExports(); }
  });
}
