import assert from 'node:assert/strict';
import fs from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import { mkdir, mkdtemp, readFile, readdir, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { migrateCronStores } from '../../src/cron/storage/CronStoreMigration.js';
import { resolveCronPaths } from '../../src/cron/storage/CronPaths.js';
import { CronTaskStore } from '../../src/cron/storage/CronTaskStore.js';

const root = process.env.W5_ARTIFACT_ROOT; assert.ok(root);
const timestamp = '2026-10-23T00:00:00Z';
for (const boundary of ['event-rename', 'completion-marker'] as const) {
  test(`W5 4420 Cron migration ${boundary} refusal releases lock and explicit cold retry retains original records`, async () => {
    const home = await mkdtemp(join(root!, 'cron-migration-refusal-')), projectKey = join(home, 'project');
    const paths = resolveCronPaths({ pilotHome: home, projectKey }), legacy = join(paths.rootDir, 'projects', 'legacy');
    const sourceTasks = join(legacy, 'tasks.json'), sourceRuns = join(legacy, 'run-history.jsonl');
    const sourceEvent = join(legacy, 'runs', 'original-run.events.jsonl'), targetEvent = join(paths.runsDir, 'original-run.events.jsonl');
    const marker = join(paths.rootDir, 'store-migration-v1.json'), lock = join(paths.rootDir, '.store-migration.lock');
    const task = { schemaVersion: 1, taskId: 'original-task', message: 'Original', projectKey, status: 'scheduled', revision: 4,
      schedule: { type: 'once', runAt: '2099-01-01T00:00:00Z' }, sessionKey: 'cron:original-task', channelKey: 'cli', createdAt: timestamp, updatedAt: timestamp };
    const run = { schemaVersion: 1, runId: 'original-run', taskId: task.taskId, projectKey, sessionKey: task.sessionKey,
      startedAt: timestamp, finishedAt: timestamp, outcome: 'completed' };
    const event = JSON.stringify({ schemaVersion: 1, runId: run.runId, event: { type: 'turn_started', runId: run.runId } }) + '\n';
    await mkdir(join(legacy, 'runs'), { recursive: true });
    await writeFile(sourceTasks, JSON.stringify({ schemaVersion: 1, tasks: [task] }) + '\n');
    await writeFile(sourceRuns, JSON.stringify(run) + '\n'); await writeFile(sourceEvent, event);
    const eventMtime = (await stat(sourceEvent)).mtimeMs, refusal = Object.assign(new Error('original migration ' + boundary + ' refusal'), { code: 'EIO' });
    const nativeRename = fs.promises.rename, nativeWrite = fs.promises.writeFile; let attempts = 0;
    fs.promises.rename = (async (...args: Parameters<typeof fs.promises.rename>) => {
      if (boundary === 'event-rename' && String(args[1]) === targetEvent) { attempts++; throw refusal; }
      return nativeRename(...args);
    }) as typeof fs.promises.rename;
    fs.promises.writeFile = (async (...args: Parameters<typeof fs.promises.writeFile>) => {
      if (boundary === 'completion-marker' && String(args[0]) === marker) { attempts++; throw refusal; }
      return nativeWrite(...args);
    }) as typeof fs.promises.writeFile;
    syncBuiltinESMExports();
    try {
      await assert.rejects(migrateCronStores({ pilotHome: home }), error => error === refusal);
      assert.equal(attempts, 1); assert.equal(fs.existsSync(lock), false); assert.equal(fs.existsSync(marker), false);
      const cold = new CronTaskStore(paths);
      assert.equal((await cold.listTasks())[0]?.taskId, task.taskId); assert.equal((await cold.listTasks())[0]?.revision, 4);
      assert.equal((await cold.listRuns())[0]?.runId, run.runId);
      if (boundary === 'event-rename') {
        assert.equal(await readFile(sourceEvent, 'utf8'), event); assert.equal((await stat(sourceEvent)).mtimeMs, eventMtime);
        assert.equal(fs.existsSync(targetEvent), false);
        assert.equal(JSON.parse(await readFile(sourceTasks, 'utf8')).tasks.length, 1);
        assert.equal((await readFile(sourceRuns, 'utf8')).trim().split('\n').length, 1);
        assert.equal((await readdir(paths.runsDir)).filter(f => f.endsWith('.tmp')).length, 1);
      } else {
        assert.equal(fs.existsSync(sourceEvent), false); assert.equal(await readFile(targetEvent, 'utf8'), event);
        assert.deepEqual(JSON.parse(await readFile(sourceTasks, 'utf8')).tasks, []); assert.equal(await readFile(sourceRuns, 'utf8'), '');
      }
      fs.promises.rename = nativeRename; fs.promises.writeFile = nativeWrite; syncBuiltinESMExports();
      await migrateCronStores({ pilotHome: home });
      assert.equal(JSON.parse(await readFile(marker, 'utf8')).version, 1); assert.equal(fs.existsSync(lock), false);
      assert.deepEqual(JSON.parse(await readFile(paths.tasksFile, 'utf8')).tasks, [task]);
      assert.deepEqual((await readFile(paths.runHistoryFile, 'utf8')).trim().split('\n').map(line => JSON.parse(line)), [run]);
      assert.equal(await readFile(targetEvent, 'utf8'), event); assert.equal(fs.existsSync(sourceEvent), false);
      assert.deepEqual(JSON.parse(await readFile(sourceTasks, 'utf8')).tasks, []); assert.equal(await readFile(sourceRuns, 'utf8'), '');
      await migrateCronStores({ pilotHome: home });
      assert.deepEqual(JSON.parse(await readFile(paths.tasksFile, 'utf8')).tasks, [task]);
      assert.equal((await new CronTaskStore(paths).listRuns()).length, 1); assert.equal(await readFile(targetEvent, 'utf8'), event);
      console.log(JSON.stringify({ boundary, attempts, exactReason: true, lockReleased: true, markerAfterRefusal: false,
        phase: boundary === 'event-rename' ? 'destination-staged-source-retained' : 'relocated-before-marker', explicitColdRetry: 'one-original-task-run-event' }));
    } finally { fs.promises.rename = nativeRename; fs.promises.writeFile = nativeWrite; syncBuiltinESMExports(); }
  });
}
